window.__ModuleLoader__.load({
  id: "dsh-float-shelf",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    var STORAGE_KEY = "dsh.float-shelf.v1";
    var POS_KEY = "dsh.float-shelf.pos.v1";
    var HIGHLIGHT_NAME = "dsh-float-shelf-hit";
    var MAX_ITEMS = 500;
    var MAX_TEXT = 2000;
    var MAX_SEGMENTS = 40;
    var BALL_SIZE = 44;
    var BALL_PEEK = 14;
    var EDGE_SNAP = 18;
    var EDGE_MARGIN = 8;
    var DEFAULT_RIGHT = 20;
    var DEFAULT_BOTTOM = 172;
    var REVEAL_GUARD_MS = 650;

    function readItems() {
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        var arr = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(arr)) return [];
        return arr.filter(function (x) {
          return x && typeof x.id === "string" && typeof x.sessionId === "string" && typeof x.text === "string";
        });
      } catch (e) {
        return [];
      }
    }

    function writeItems(items) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch (e) {}
    }

    function readPos() {
      try {
        var raw = localStorage.getItem(POS_KEY);
        var p = raw ? JSON.parse(raw) : null;
        if (!p || typeof p !== "object") return null;
        return {
          x: typeof p.x === "number" && isFinite(p.x) ? p.x : null,
          y: typeof p.y === "number" && isFinite(p.y) ? p.y : null,
          dock: p.dock === "left" || p.dock === "right" ? p.dock : null
        };
      } catch (e) {
        return null;
      }
    }

    function writePos(pos) {
      try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (e) {}
    }

    function clamp(value, min, max) {
      if (max < min) return min;
      return Math.min(Math.max(value, min), max);
    }

    function norm(text) {
      return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    }

    function cleanMarkdown(text) {
      return text
        .replace(/^#{1,6}\s*/, "")
        .replace(/^>\s?/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+[.)]\s+/, "")
        .replace(/[*`~]+/g, " ")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
    }

    // Selection text can carry Markdown markers ("## heading", "**bold**") while the
    // rendered DOM has none. A selection may also span several rows, so its opening is
    // the part that lives in the row where the selection started.
    function clippedKeys(text) {
      var raw = norm(text);
      var cleaned = cleanMarkdown(raw);
      var keys = [];
      function add(value) {
        var v = norm(value);
        if (!v) return;
        if (keys.indexOf(v) === -1) keys.push(v);
        var compact = v.replace(/\s+/g, "");
        if (compact && keys.indexOf(compact) === -1) keys.push(compact);
      }
      [cleaned, raw].forEach(function (base) {
        if (!base) return;
        add(base);
        [80, 48, 32, 22, 14, 9].forEach(function (length) {
          if (base.length > length) add(base.slice(0, length));
        });
      });
      if (raw.length > 4) {
        add(raw.slice(1));
        add(cleanMarkdown(raw.slice(1)));
      }
      return keys.sort(function (a, b) { return b.length - a.length; });
    }

    function matchScore(row, keys) {
      var text = norm(row.textContent);
      var compact = text.replace(/\s+/g, "");
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (!key) continue;
        if (text.indexOf(key) !== -1) return key.length + 1000;
        var compactKey = key.replace(/\s+/g, "");
        if (compactKey && compact.indexOf(compactKey) !== -1) return key.length;
      }
      return 0;
    }

    function pickBest(rows, keys) {
      var best = null;
      var bestScore = 0;
      for (var i = 0; i < rows.length; i++) {
        var score = matchScore(rows[i], keys);
        if (score > bestScore) { best = rows[i]; bestScore = score; }
      }
      return best;
    }

    function pickBestFromBottom(rows, keys) {
      var best = null;
      var bestScore = 0;
      for (var i = rows.length - 1; i >= 0; i--) {
        var score = matchScore(rows[i], keys);
        if (score > bestScore) { best = rows[i]; bestScore = score; }
      }
      return best;
    }

    // Text nodes' collapsed and whitespace-free forms with position maps, so keys and
    // captured offsets can both be turned back into highlightable DOM Ranges.
    function buildTextMap(root) {
      var doc = root.ownerDocument;
      var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var chars = [];
      var map = [];
      var compact = [];
      var cmap = [];
      var previousWasSpace = false;
      for (var node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        var data = node.data;
        for (var offset = 0; offset < data.length; offset++) {
          var ch = data[offset];
          if (/\s/.test(ch)) {
            if (previousWasSpace) continue;
            chars.push(" ");
            map.push({ node: node, offset: offset });
            previousWasSpace = true;
          } else {
            chars.push(ch);
            map.push({ node: node, offset: offset });
            compact.push(ch);
            cmap.push({ node: node, offset: offset });
            previousWasSpace = false;
          }
        }
      }
      return { normText: chars.join(""), map: map, compactText: compact.join(""), cmap: cmap };
    }

    function rangeFromMap(root, map, start, end) {
      var first = map[start];
      var last = map[end];
      if (!first || !last) return null;
      try {
        var range = root.ownerDocument.createRange();
        range.setStart(first.node, first.offset);
        range.setEnd(last.node, last.offset + 1);
        return range;
      } catch (e) {
        return null;
      }
    }

    function locateRange(root, keys) {
      if (!root || !keys || keys.length === 0) return null;
      var textMap = buildTextMap(root);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (!key) continue;
        var at = textMap.normText.indexOf(key);
        if (at !== -1) {
          var direct = rangeFromMap(root, textMap.map, at, at + key.length - 1);
          if (direct) return direct;
        }
        var compactKey = key.replace(/\s+/g, "");
        if (compactKey) {
          var compactAt = textMap.compactText.indexOf(compactKey);
          if (compactAt !== -1) {
            var compactRange = rangeFromMap(root, textMap.cmap, compactAt, compactAt + compactKey.length - 1);
            if (compactRange) return compactRange;
          }
        }
      }
      return null;
    }

    function currentSessionId() {
      try {
        var active = document.activeElement;
        if (active && active.closest) {
          var own = active.closest("[data-conversation-session]");
          if (own && own.getClientRects().length > 0) return own.getAttribute("data-conversation-session");
        }
        var all = Array.from(document.querySelectorAll("[data-conversation-session]"));
        var visible = all.filter(function (el) { return el.getClientRects().length > 0; });
        var pick = visible.length ? visible[visible.length - 1] : all[all.length - 1];
        return pick ? pick.getAttribute("data-conversation-session") : null;
      } catch (e) {
        return null;
      }
    }

    function visibleScopeOf(sid) {
      try {
        var all = Array.from(document.querySelectorAll("[data-conversation-session]"));
        var visible = all.filter(function (el) {
          return el.getAttribute("data-conversation-session") === sid && el.getClientRects().length > 0;
        });
        return visible.length ? visible[visible.length - 1] : null;
      } catch (e) {
        return null;
      }
    }

    function findScope(sid) {
      try {
        var all = Array.from(document.querySelectorAll("[data-conversation-session]"));
        var same = all.filter(function (el) { return el.getAttribute("data-conversation-session") === sid; });
        var visible = same.filter(function (el) { return el.getClientRects().length > 0; });
        return visible.length ? visible[visible.length - 1] : (same.length ? same[same.length - 1] : null);
      } catch (e) {
        return null;
      }
    }

    function apply(ctx) {
      ctx.effect(function () {
        var host = document.createElement("div");
        host.id = "dsh-float-shelf-host";
        host.dataset.dshFloatShelf = "5";
        host.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none;";
        var shadow = host.attachShadow({ mode: "open" });

        shadow.innerHTML = `
          <style>
            :host { all: initial; }
            [hidden] { display: none !important; }
            .root { position: absolute; inset: 0; pointer-events: none; font-family: "Microsoft YaHei", "Segoe UI", sans-serif; font-size: 13px; line-height: 1.4; color: #e8eaed; }
            .ball { position: fixed; left: 0; top: 0; z-index: 3; width: 44px; height: 44px; padding: 0; box-sizing: border-box; border-radius: 50%;
              border: 1px solid rgba(255,255,255,.22); background: radial-gradient(circle at 30% 25%, #4c8df6, #1f4ca8);
              color: #fff; font-size: 20px; cursor: grab; display: flex; align-items: center; justify-content: center;
              box-shadow: 0 4px 16px rgba(0,0,0,.45); pointer-events: auto; touch-action: none; user-select: none;
              transition: left .18s ease, top .18s ease, box-shadow .18s ease, filter .18s ease, opacity .18s ease; }
            .ball:hover { filter: brightness(1.12); }
            .ball.dragging { cursor: grabbing; transition: none; filter: brightness(1.12); box-shadow: 0 8px 26px rgba(0,0,0,.55); }
            .ball.peek { opacity: .88; }
            .ball:focus-visible { outline: 2px solid #9cc0ff; outline-offset: 2px; }
            .count { position: absolute; top: -5px; right: -5px; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box;
              border-radius: 9px; background: #ffb020; color: #231a00; font-size: 11px; line-height: 18px; font-weight: 700; }
            .pick { position: fixed; left: 0; top: 0; z-index: 4; border: 0; border-radius: 999px;
              padding: 8px 12px; background: #2f6feb; color: #fff; font-size: 12px; cursor: pointer; white-space: nowrap;
              box-shadow: 0 4px 14px rgba(0,0,0,.4); pointer-events: auto; }
            .pick:hover { background: #3f7cf2; }
            .panel { position: fixed; left: 0; top: 0; z-index: 1; width: 330px; max-width: calc(100vw - 24px); overflow-y: auto; overflow-x: hidden;
              box-sizing: border-box; background: #1b2029; border: 1px solid rgba(255,255,255,.16); border-radius: 12px;
              box-shadow: 0 12px 32px rgba(0,0,0,.55); padding: 8px; pointer-events: auto; overscroll-behavior: contain; }
            .phead { display: flex; justify-content: space-between; align-items: baseline; padding: 2px 4px 4px; }
            .ptitle { font-size: 13px; font-weight: 700; }
            .pnote { font-size: 11px; color: #8f98a8; }
            .hint { font-size: 11px; color: #8f98a8; padding: 0 4px 4px; }
            .list { display: flex; flex-direction: column; gap: 4px; }
            .group { margin-bottom: 7px; }
            .group:last-child { margin-bottom: 0; }
            .group-head { display: flex; align-items: center; gap: 6px; padding: 4px 5px; margin-bottom: 2px; border-bottom: 1px solid rgba(255,255,255,.07); }
            .group-title { flex: 1; min-width: 0; font-size: 11.5px; font-weight: 600; color: #c7d0df; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .group-now { flex: none; font-size: 10px; line-height: 14px; padding: 1px 5px; border-radius: 6px; background: rgba(76,141,246,.22); color: #9cc0ff; }
            .group-count { flex: none; font-size: 10.5px; color: #8f98a8; }
            .item { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; box-sizing: border-box;
              text-align: left; background: transparent; border: 0; border-radius: 8px; padding: 7px 8px; cursor: pointer; color: #e8eaed; }
            .item:hover { background: rgba(255,255,255,.08); }
            .item-text { font-size: 12.5px; line-height: 1.45; white-space: normal; word-break: break-word; }
            .item-time { font-size: 10.5px; color: #8f98a8; }
            .empty { font-size: 12px; color: #93a0b3; padding: 8px 6px 10px; line-height: 1.7; }
            .toast { position: fixed; left: 0; top: 0; z-index: 6; padding: 6px 10px; border-radius: 8px; white-space: nowrap;
              background: rgba(20,24,32,.96); border: 1px solid rgba(255,255,255,.16); color: #e8eaed; font-size: 12px;
              box-shadow: 0 4px 14px rgba(0,0,0,.4); pointer-events: none; }
          </style>
          <div class="root">
            <div class="toast" hidden></div>
            <button type="button" class="pick" hidden>＋ 收纳所选</button>
            <button type="button" class="ball" aria-label="打开悬浮收纳球" title="悬浮收纳球（可拖动）">
              <span aria-hidden="true">📌</span><span class="count" hidden></span>
            </button>
            <div class="panel" hidden role="dialog" aria-label="已收纳的内容">
              <div class="phead"><span class="ptitle">收纳内容</span><span class="pnote">全部对话</span></div>
              <div class="hint">左键跳转 · 右键放弃收纳</div>
              <div class="list"></div>
            </div>
          </div>
        `;

        var ball = shadow.querySelector(".ball");
        var pickBtn = shadow.querySelector(".pick");
        var countEl = shadow.querySelector(".count");
        var panel = shadow.querySelector(".panel");
        var listEl = shadow.querySelector(".list");
        var titleEl = shadow.querySelector(".ptitle");
        var hintEl = shadow.querySelector(".hint");
        var toast = shadow.querySelector(".toast");

        document.body.appendChild(host);

        var highlightStyle = document.createElement("style");
        highlightStyle.dataset.dshFloatShelf = "highlight";
        highlightStyle.textContent = "::highlight(" + HIGHLIGHT_NAME + "){background-color: rgba(255,196,0,.35);}";
        document.head.appendChild(highlightStyle);

        var items = readItems();
        var pending = null;
        var panelOpen = false;
        var lastSession = currentSessionId();
        var selTimer = 0;
        var toastTimer = 0;
        var highlightClearTimer = 0;
        var sessionTimer = 0;
        var sessionRefreshTimer = 0;
        var sessionsUnsub = null;
        var landingTimers = [];
        var landingListeners = [];
        var landingToken = 0;
        var landingActive = false;
        var revealGuardAt = 0;
        var ballPos = { x: 0, y: 0 };
        var dockSide = null;
        var ballHover = false;
        var dockExpanded = false;
        var dragState = null;
        var lastPointerToggleAt = 0;

        // ---------------------------------------------------------------- geometry

        function maxBallLeft() {
          return Math.max(EDGE_MARGIN, window.innerWidth - BALL_SIZE - EDGE_MARGIN);
        }

        function maxBallTop() {
          return Math.max(EDGE_MARGIN, window.innerHeight - BALL_SIZE - EDGE_MARGIN);
        }

        function loadGeometry() {
          var saved = readPos();
          var w = window.innerWidth;
          var h = window.innerHeight;
          var x = saved && typeof saved.x === "number" ? saved.x : w - DEFAULT_RIGHT - BALL_SIZE;
          var y = saved && typeof saved.y === "number" ? saved.y : h - DEFAULT_BOTTOM - BALL_SIZE;
          ballPos.y = clamp(y, EDGE_MARGIN, Math.max(EDGE_MARGIN, h - BALL_SIZE - EDGE_MARGIN));
          if (saved && saved.dock) {
            dockSide = saved.dock;
            ballPos.x = dockSide === "left" ? EDGE_MARGIN : Math.max(EDGE_MARGIN, w - BALL_SIZE - EDGE_MARGIN);
          } else {
            dockSide = null;
            ballPos.x = clamp(x, EDGE_MARGIN, Math.max(EDGE_MARGIN, w - BALL_SIZE - EDGE_MARGIN));
          }
          dockExpanded = false;
        }

        function saveGeometry() {
          writePos({ x: Math.round(ballPos.x), y: Math.round(ballPos.y), dock: dockSide });
        }

        function ballIsDockedCollapsed() {
          if (!dockSide) return false;
          if (dockExpanded || ballHover || panelOpen || pending) return false;
          if (dragState && dragState.moved) return false;
          return true;
        }

        function ballDisplayLeft() {
          if (!dockSide) return ballPos.x;
          var base = dockSide === "left" ? EDGE_MARGIN : Math.max(EDGE_MARGIN, window.innerWidth - BALL_SIZE - EDGE_MARGIN);
          if (!ballIsDockedCollapsed()) return base;
          return dockSide === "left" ? base - (BALL_SIZE - BALL_PEEK) : base + (BALL_SIZE - BALL_PEEK);
        }

        function layoutFloating() {
          var vw = window.innerWidth;
          var vh = window.innerHeight;
          var left = ballDisplayLeft();
          var top = clamp(ballPos.y, EDGE_MARGIN, Math.max(EDGE_MARGIN, vh - BALL_SIZE - EDGE_MARGIN));
          var cx = left + BALL_SIZE / 2;

          if (!pickBtn.hidden) {
            var pw = pickBtn.offsetWidth || 96;
            var ph = pickBtn.offsetHeight || 32;
            var pl = cx > vw / 2 ? left - pw - 10 : left + BALL_SIZE + 10;
            pl = clamp(pl, 8, Math.max(8, vw - pw - 8));
            var pt = clamp(top + (BALL_SIZE - ph) / 2, 8, Math.max(8, vh - ph - 8));
            pickBtn.style.left = Math.round(pl) + "px";
            pickBtn.style.top = Math.round(pt) + "px";
          }

          var panelRect = null;
          if (!panel.hidden) {
            var gap = 10;
            var margin = 10;
            var natural = panel.scrollHeight || 0;
            var cap = Math.max(120, Math.min(420, vh * 0.62));
            // Leave room for the panel's own border so a fitted panel never shows a scrollbar.
            var want = Math.min(Math.max(120, natural + 4), cap);
            var aboveAvail = top - gap - margin;
            var belowAvail = vh - (top + BALL_SIZE) - gap - margin;
            var placeBelow = belowAvail > aboveAvail;
            var avail = Math.max(0, placeBelow ? belowAvail : aboveAvail);
            var maxH = Math.max(80, Math.min(want, avail));
            panel.style.maxHeight = Math.floor(maxH) + "px";
            var panelW = panel.offsetWidth || Math.min(330, vw - 20);
            var panelH = panel.offsetHeight || Math.min(natural, maxH);
            var panelTop = placeBelow ? (top + BALL_SIZE + gap) : (top - gap - panelH);
            panelTop = clamp(panelTop, margin, Math.max(margin, vh - panelH - margin));
            var panelLeft = cx < vw / 2 ? left : (left + BALL_SIZE - panelW);
            panelLeft = clamp(panelLeft, margin, Math.max(margin, vw - panelW - margin));
            panel.style.left = Math.round(panelLeft) + "px";
            panel.style.top = Math.round(panelTop) + "px";
            panelRect = { left: panelLeft, top: panelTop, width: panelW, height: panelH };
          }

          if (!toast.hidden) {
            var tw = toast.offsetWidth || 80;
            var th = toast.offsetHeight || 28;
            var tl;
            var tt;
            if (panelRect) {
              tl = clamp(panelRect.left + (panelRect.width - tw) / 2, 8, Math.max(8, vw - tw - 8));
              tt = panelRect.top - th - 8;
              if (tt < 8) tt = panelRect.top + panelRect.height + 8;
              if (tt + th > vh - 8) tt = 8;
            } else {
              tt = top - th - 10;
              if (tt < 8) tt = top + BALL_SIZE + 10;
              tl = cx > vw / 2 ? (left + BALL_SIZE - tw) : left;
            }
            tl = clamp(tl, 8, Math.max(8, vw - tw - 8));
            tt = clamp(tt, 8, Math.max(8, vh - th - 8));
            toast.style.left = Math.round(tl) + "px";
            toast.style.top = Math.round(tt) + "px";
          }
        }

        function applyBallPos() {
          var left = ballDisplayLeft();
          var top = clamp(ballPos.y, EDGE_MARGIN, maxBallTop());
          ball.style.left = Math.round(left) + "px";
          ball.style.top = Math.round(top) + "px";
          ball.classList.toggle("peek", ballIsDockedCollapsed());
          layoutFloating();
        }

        function settleBall() {
          if (dockSide && !ballHover && !panelOpen && !pending && !(dragState && dragState.moved)) dockExpanded = false;
          applyBallPos();
        }

        function flash(text) {
          toast.textContent = text;
          toast.hidden = false;
          clearTimeout(toastTimer);
          toastTimer = setTimeout(function () { toast.hidden = true; toastTimer = 0; }, 2200);
          layoutFloating();
        }

        // ---------------------------------------------------------------- drag

        function onBallPointerDown(event) {
          if (event.button !== 0) return;
          var rect = ball.getBoundingClientRect();
          dragState = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            offX: event.clientX - rect.left,
            offY: event.clientY - rect.top,
            moved: false
          };
          try { ball.setPointerCapture(event.pointerId); } catch (e) {}
          event.preventDefault();
        }

        function onBallPointerMove(event) {
          if (!dragState || event.pointerId !== dragState.pointerId) return;
          var dx = event.clientX - dragState.startX;
          var dy = event.clientY - dragState.startY;
          if (!dragState.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
          if (!dragState.moved) {
            dragState.moved = true;
            ball.classList.add("dragging");
            ballHover = true;
            dockSide = null;
            dockExpanded = true;
            if (panelOpen) { panelOpen = false; render(); }
          }
          ballPos.x = clamp(event.clientX - dragState.offX, 0, Math.max(0, window.innerWidth - BALL_SIZE));
          ballPos.y = clamp(event.clientY - dragState.offY, 0, Math.max(0, window.innerHeight - BALL_SIZE));
          applyBallPos();
          event.preventDefault();
        }

        function finishDrag() {
          ball.classList.remove("dragging");
          dragState = null;
          ballPos.y = clamp(ballPos.y, EDGE_MARGIN, maxBallTop());
          var w = window.innerWidth;
          if (ballPos.x <= EDGE_SNAP) {
            dockSide = "left";
            ballPos.x = EDGE_MARGIN;
          } else if (ballPos.x + BALL_SIZE >= w - EDGE_SNAP) {
            dockSide = "right";
            ballPos.x = Math.max(EDGE_MARGIN, w - BALL_SIZE - EDGE_MARGIN);
          } else {
            dockSide = null;
            ballPos.x = clamp(ballPos.x, EDGE_MARGIN, maxBallLeft());
          }
          dockExpanded = !!dockSide;
          applyBallPos();
          saveGeometry();
        }

        function onBallPointerUp(event) {
          if (!dragState || event.pointerId !== dragState.pointerId) return;
          var moved = dragState.moved;
          try { ball.releasePointerCapture(event.pointerId); } catch (e) {}
          if (moved) {
            // A pointer drag still produces a trailing click; do not treat it as a toggle.
            lastPointerToggleAt = Date.now();
            finishDrag();
          } else {
            dragState = null;
            lastPointerToggleAt = Date.now();
            togglePanel();
          }
          event.preventDefault();
        }

        function onBallPointerCancel(event) {
          if (!dragState || event.pointerId !== dragState.pointerId) return;
          var moved = dragState.moved;
          try { ball.releasePointerCapture(event.pointerId); } catch (e) {}
          if (moved) { lastPointerToggleAt = Date.now(); finishDrag(); }
          else { dragState = null; lastPointerToggleAt = Date.now(); }
        }

        function onBallPointerEnter() {
          ballHover = true;
          if (dockSide) { dockExpanded = true; applyBallPos(); }
        }

        function onBallPointerLeave() {
          ballHover = false;
          if (dockSide) settleBall();
        }

        function onBallClick(event) {
          if (Date.now() - lastPointerToggleAt < 500) return;
          event.preventDefault();
          event.stopPropagation();
          togglePanel();
        }

        function onWindowResize() {
          ballPos.y = clamp(ballPos.y, EDGE_MARGIN, maxBallTop());
          if (dockSide) {
            ballPos.x = dockSide === "left" ? EDGE_MARGIN : Math.max(EDGE_MARGIN, window.innerWidth - BALL_SIZE - EDGE_MARGIN);
          } else {
            ballPos.x = clamp(ballPos.x, EDGE_MARGIN, maxBallLeft());
          }
          applyBallPos();
          saveGeometry();
        }

        // ---------------------------------------------------------------- helpers

        function paintRanges(ranges) {
          if (!ranges || ranges.length === 0) return false;
          if (typeof CSS === "undefined" || typeof Highlight !== "function" || !CSS.highlights) return false;
          try {
            CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
            return true;
          } catch (e) {
            try { CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(ranges[0])); return true; } catch (e2) { return false; }
          }
        }

        function clearHighlight() {
          try { if (CSS && CSS.highlights) CSS.highlights.delete(HIGHLIGHT_NAME); } catch (e) {}
        }

        function flashOutline(el) {
          if (!el || typeof el.animate !== "function") return;
          try {
            el.animate(
              [
                { outline: "2px solid #ffcf40", outlineOffset: "3px" },
                { outline: "2px solid transparent", outlineOffset: "3px" }
              ],
              { duration: 2200, easing: "ease-out" }
            );
          } catch (e) {}
        }

        function excerptOf(text) {
          var t = norm(text);
          if (!t) return "（空白内容）";
          return t.length > 64 ? t.slice(0, 64) + "…" : t;
        }

        function fmtTime(ms) {
          try {
            var d = new Date(ms);
            function p(n) { return n < 10 ? "0" + n : "" + n; }
            return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
          } catch (e) { return ""; }
        }

        function sleep(ms) {
          return new Promise(function (resolve) { setTimeout(resolve, ms); });
        }

        function getService(name) {
          try { if (typeof ctx.get === "function") { var service = ctx.get(name); if (service) return service; } } catch (e) {}
          try { return ctx[name] || null; } catch (e2) { return null; }
        }

        function sessionsService() {
          return getService("sessions");
        }

        function sessionCatalog() {
          try {
            var sessions = sessionsService();
            var list = sessions && sessions.list;
            if (list && typeof list.getSnapshot === "function") return list.getSnapshot();
          } catch (e) {}
          return null;
        }

        function sessionInfo(sid) {
          var title = null;
          var cwd = null;
          var known = false;
          var list = sessionCatalog();
          var row = list && list.byId ? list.byId[sid] : null;
          if (row) {
            known = true;
            title = row.displayTitle || row.title || null;
            cwd = row.cwd || null;
          }
          if (!title) {
            for (var i = 0; i < items.length; i++) {
              if (items[i].sessionId === sid && items[i].sessionTitle) {
                title = items[i].sessionTitle;
                if (!cwd) cwd = items[i].sessionCwd || null;
                break;
              }
            }
          }
          if (!title && sid === currentSessionId()) {
            var docTitle = String(document.title || "").replace(/\s*[—\-]\s*DeepSeek Harness\s*$/, "").trim();
            if (docTitle) title = docTitle;
          }
          if (!title) {
            var shortId = sid ? String(sid).replace(/^session-/, "").slice(0, 8) : "";
            title = shortId ? "对话 " + shortId : "未命名对话";
          }
          return { title: title, cwd: cwd, known: known };
        }

        function groupedItems() {
          var current = currentSessionId();
          var map = {};
          var order = [];
          for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var sid = item.sessionId;
            if (!map[sid]) {
              map[sid] = { sid: sid, items: [], latest: 0 };
              order.push(sid);
            }
            map[sid].items.push(item);
            if ((item.createdAt || 0) > map[sid].latest) map[sid].latest = item.createdAt || 0;
          }
          var groups = order.map(function (sid) {
            var g = map[sid];
            g.items.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
            g.info = sessionInfo(sid);
            g.isCurrent = sid === current;
            return g;
          });
          groups.sort(function (a, b) {
            if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
            return b.latest - a.latest;
          });
          return groups;
        }

        // ---------------------------------------------------------------- rows & folds

        function narrowRows(rows, attr, value) {
          if (!value) return rows;
          var hit = rows.filter(function (row) { return row.getAttribute(attr) === value; });
          return hit.length ? hit : rows;
        }

        function rowVisible(row) {
          try { return row.getClientRects().length > 0 && row.getBoundingClientRect().height > 0; } catch (e) { return false; }
        }

        function findRowLike(spec) {
          var scope = findScope(spec.sessionId) || document;
          var all = [];
          try { all = Array.from(scope.querySelectorAll("[data-chat-node-key]")); } catch (e) { all = []; }
          var keys = clippedKeys(spec.text || "");
          var turn = spec.turn != null && spec.turn !== "" ? String(spec.turn) : null;
          var group = spec.groupPart || null;
          var kind = spec.kind || null;
          // One assistant step is split into several rows (reasoning / response / tools)
          // that share a data-chat-node-key. Narrow them to the stored part.
          var same = all.filter(function (row) {
            return !!spec.nodeKey && row.getAttribute("data-chat-node-key") === spec.nodeKey;
          });
          same = narrowRows(same, "data-chat-group-part", group);
          same = narrowRows(same, "data-chat-flow-kind", kind);
          same = narrowRows(same, "data-chat-turn", turn);
          var matched = pickBest(same, keys);
          if (matched) return matched;
          if (same.length && (group || kind)) return same.find(rowVisible) || same[0];
          // The node key is gone, or an older stored item has no part info: match the text.
          var wide = all;
          if (turn) {
            var sameTurn = wide.filter(function (row) { return row.getAttribute("data-chat-turn") === turn; });
            if (sameTurn.length) wide = sameTurn;
          }
          wide = narrowRows(wide, "data-chat-group-part", group);
          wide = narrowRows(wide, "data-chat-flow-kind", kind);
          matched = pickBestFromBottom(wide, keys);
          if (matched) return matched;
          return same.find(rowVisible) || same[0] || null;
        }

        function findNode(item) {
          return findRowLike({
            sessionId: item.sessionId,
            nodeKey: item.nodeKey,
            groupPart: item.groupPart,
            kind: item.kind,
            turn: item.turn,
            text: item.text
          });
        }

        function groupOwnHeaderButton(group) {
          var buttons = group.querySelectorAll("button[data-process-activity]");
          for (var i = 0; i < buttons.length; i++) {
            try {
              if (buttons[i].closest("[data-step-process], [data-chat-group-key]") === group) return buttons[i];
            } catch (e) {}
          }
          return null;
        }

        function revealControlsFor(row) {
          var controls = [];
          var node = row;
          while (node && node !== document.body) {
            if (node.tagName === "DETAILS" && node.open === false) {
              controls.push({ kind: "details", el: node });
            }
            try {
              if (node.matches && node.matches("[data-step-process], [data-chat-group-key]")) {
                var button = groupOwnHeaderButton(node);
                if (button && button.getAttribute("aria-expanded") === "false") controls.push({ kind: "button", el: button });
              }
            } catch (e) {}
            node = node.parentElement;
          }
          return controls;
        }

        function needsReveal(row) {
          if (!row) return false;
          try {
            if (row.closest("[data-turn-process-hidden]")) return true;
            if (revealControlsFor(row).length > 0) return true;
          } catch (e) {}
          return !rowVisible(row);
        }

        function revealTarget(row) {
          var controls = revealControlsFor(row);
          if (controls.length === 0) return false;
          var changed = false;
          for (var i = 0; i < controls.length; i++) {
            try {
              if (controls[i].kind === "details") {
                if (controls[i].el.open === false) { controls[i].el.open = true; changed = true; }
              } else {
                controls[i].el.click();
                changed = true;
              }
            } catch (e) {}
          }
          return changed;
        }

        // ---------------------------------------------------------------- highlight ranges

        function rangeForSegment(row, seg) {
          var textMap = buildTextMap(row);
          if (!textMap.normText) return null;
          var expected = norm(seg.text || "");
          var start = typeof seg.start === "number" ? seg.start : -1;
          var end = typeof seg.end === "number" ? seg.end : -1;
          if (start >= 0 && end >= start && end < textMap.normText.length) {
            var got = norm(textMap.normText.slice(start, end + 1));
            if (!expected || got === expected || (expected.length > 8 && got.indexOf(expected.slice(0, 12)) === 0)) {
              var range = rangeFromMap(row, textMap.map, start, end);
              if (range) return range;
            }
          }
          return locateRange(row, clippedKeys(seg.text || ""));
        }

        function buildHighlight(item) {
          var segs = Array.isArray(item.segments) ? item.segments : [];
          var rows = [];
          var ranges = [];
          var anchorRow = null;
          var anchorRange = null;
          for (var i = 0; i < segs.length; i++) {
            var seg = segs[i];
            var row = findRowLike({
              sessionId: item.sessionId,
              nodeKey: seg.nodeKey,
              groupPart: seg.groupPart,
              kind: seg.kind,
              turn: seg.turn,
              text: seg.text
            });
            if (!row) continue;
            if (rows.indexOf(row) === -1) rows.push(row);
            var range = rangeForSegment(row, seg);
            if (range) {
              ranges.push(range);
              if (!anchorRow) { anchorRow = row; anchorRange = range; }
            } else if (!anchorRow) {
              anchorRow = row;
            }
          }
          if (!anchorRow) {
            var fallbackRow = findNode(item);
            if (fallbackRow) {
              rows = [fallbackRow];
              anchorRow = fallbackRow;
              var fallbackRange = locateRange(fallbackRow, clippedKeys(item.text));
              if (fallbackRange) { ranges.push(fallbackRange); anchorRange = fallbackRange; }
            }
          }
          return { rows: rows, ranges: ranges, anchorRow: anchorRow, anchorRange: anchorRange };
        }

        function rectOfRange(range) {
          try {
            var box = range.getBoundingClientRect();
            if (box && box.height > 0 && box.width > 0) return box;
          } catch (e) {}
          return null;
        }

        function unionOfRects(rects) {
          if (!rects.length) return null;
          var top = Infinity;
          var bottom = -Infinity;
          var left = Infinity;
          var right = -Infinity;
          for (var i = 0; i < rects.length; i++) {
            var r = rects[i];
            if (r.top < top) top = r.top;
            if (r.bottom > bottom) bottom = r.bottom;
            if (r.left < left) left = r.left;
            if (r.right > right) right = r.right;
          }
          return { top: top, bottom: bottom, left: left, right: right, width: right - left, height: bottom - top };
        }

        function measureFocus(built) {
          var rects = [];
          if (built && built.ranges) {
            for (var i = 0; i < built.ranges.length; i++) {
              var rangeRect = rectOfRange(built.ranges[i]);
              if (rangeRect) rects.push(rangeRect);
            }
          }
          if (!rects.length && built && built.rows) {
            for (var j = 0; j < built.rows.length; j++) {
              try {
                var rowRect = built.rows[j].getBoundingClientRect();
                if (rowRect && rowRect.height > 0) rects.push(rowRect);
              } catch (e) {}
            }
          }
          return unionOfRects(rects);
        }

        function focusRectForPort(built, port) {
          var union = measureFocus(built);
          if (!union) {
            var row = built && (built.anchorRow || (built.rows && built.rows[0]));
            if (row) {
              try { var rowRect = row.getBoundingClientRect(); if (rowRect && rowRect.height > 0) return rowRect; } catch (e) {}
            }
            return null;
          }
          if (port && union.height > port.clientHeight * 0.65) {
            // A long passage: land on its first highlighted segment instead of shrinking the whole block.
            if (built.anchorRange) {
              var first = rectOfRange(built.anchorRange);
              if (first) return first;
            }
            if (built.anchorRow) {
              try { var anchorRect = built.anchorRow.getBoundingClientRect(); if (anchorRect && anchorRect.height > 0) return anchorRect; } catch (e) {}
            }
          }
          return union;
        }

        function scrollPortsFor(row) {
          var ports = [];
          var node = row.parentElement;
          while (node && node !== document.body && node !== document.documentElement) {
            try {
              var overflow = getComputedStyle(node).overflowY;
              if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight + 2 && ports.indexOf(node) === -1) ports.push(node);
            } catch (e) {}
            node = node.parentElement;
          }
          return ports;
        }

        function mainConversationScroller(row) {
          try {
            var scroller = row.closest("[data-conversation-scroll]");
            if (scroller) return scroller;
          } catch (e) {}
          var ports = scrollPortsFor(row);
          return ports.length ? ports[ports.length - 1] : null;
        }

        function centerAcrossPorts(built, anchorRow) {
          if (!anchorRow) return;
          var ports = scrollPortsFor(anchorRow);
          if (ports.length === 0) {
            try { anchorRow.scrollIntoView({ block: "center", behavior: "auto" }); } catch (e) {}
            return;
          }
          for (var i = 0; i < ports.length; i++) {
            var port = ports[i];
            var rect = focusRectForPort(built, port);
            if (!rect) continue;
            var box = port.getBoundingClientRect();
            var delta = (rect.top - box.top) - Math.max(0, (port.clientHeight - rect.height) / 2);
            if (Math.abs(delta) < 1) continue;
            var before = port.scrollTop;
            var target = Math.max(0, before + delta);
            try { port.scrollTop = target; } catch (e) {}
            if (Math.abs(port.scrollTop - before) < 0.5 && Math.abs(delta) > 2) {
              try { port.scrollTo({ top: target, behavior: "auto" }); } catch (e2) {}
            }
          }
        }

        function centerRowLegacy(row, keys) {
          var scroller = mainConversationScroller(row);
          var range = null;
          try { range = locateRange(row, keys); } catch (e) {}
          var rect = range ? rectOfRange(range) : null;
          if (!rect) {
            try { rect = row.getBoundingClientRect(); } catch (e) { rect = null; }
          }
          if (!rect || !scroller) {
            try { row.scrollIntoView({ block: "center", behavior: "auto" }); } catch (e) {}
            return;
          }
          var box = scroller.getBoundingClientRect();
          var delta = (rect.top - box.top) - Math.max(0, (scroller.clientHeight - rect.height) / 2);
          if (Math.abs(delta) >= 1) scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
        }

        // ---------------------------------------------------------------- capture

        function captureSegments(selection, conv) {
          var segments = [];
          var range = null;
          try { range = selection.getRangeAt(0); } catch (e) { return segments; }
          if (!range || typeof range.comparePoint !== "function") return segments;
          var rows = [];
          try { rows = Array.from(conv.querySelectorAll("[data-chat-node-key]")); } catch (e) { return segments; }
          var total = 0;
          for (var i = 0; i < rows.length && segments.length < MAX_SEGMENTS; i++) {
            var row = rows[i];
            var hit = false;
            try { hit = range.intersectsNode(row); } catch (e) { hit = false; }
            if (!hit) continue;
            var textMap = buildTextMap(row);
            if (!textMap.normText) continue;
            var startIdx = -1;
            var endIdx = -1;
            for (var j = 0; j < textMap.map.length; j++) {
              var point = textMap.map[j];
              var dataLen = point.node.data ? point.node.data.length : 0;
              if (point.offset >= dataLen) continue;
              var fromStart = -1;
              var toEnd = 1;
              try {
                fromStart = range.comparePoint(point.node, point.offset);
                toEnd = range.comparePoint(point.node, Math.min(point.offset + 1, dataLen));
              } catch (e) { continue; }
              if (fromStart >= 0 && toEnd <= 0) {
                if (startIdx < 0) startIdx = j;
                endIdx = j;
              }
            }
            if (startIdx < 0) continue;
            while (startIdx <= endIdx && textMap.normText[startIdx] === " ") startIdx += 1;
            while (endIdx >= startIdx && textMap.normText[endIdx] === " ") endIdx -= 1;
            if (endIdx < startIdx) continue;
            var segText = textMap.normText.slice(startIdx, endIdx + 1);
            if (!segText) continue;
            segments.push({
              nodeKey: row.getAttribute("data-chat-node-key") || null,
              groupPart: row.getAttribute("data-chat-group-part") || null,
              kind: row.getAttribute("data-chat-flow-kind") || null,
              turn: row.getAttribute("data-chat-turn") || null,
              start: startIdx,
              end: endIdx,
              text: segText.slice(0, 500)
            });
            total += (endIdx - startIdx + 1);
            if (total > MAX_TEXT + 400) break;
          }
          return segments;
        }

        function eventOfEntry(entry) {
          return entry && entry.type === "event" && entry.event ? entry.event : null;
        }

        function messageOfEvent(event) {
          var data = event && event.data;
          if (!data || typeof data !== "object") return null;
          if (data.message && typeof data.message === "object") return data.message;
          if (typeof data.id === "string" && Array.isArray(data.content)) return data;
          return null;
        }

        function textOfMessage(message) {
          if (!message || !Array.isArray(message.content)) return "";
          var parts = [];
          for (var i = 0; i < message.content.length; i++) {
            var block = message.content[i];
            if (block && block.type === "text" && typeof block.text === "string" && block.text.trim()) parts.push(block.text.trim());
          }
          return parts.join("\n");
        }

        // Record a durable anchor: the turn number plus the event seq of the matching
        // message (or the turn's start event), so a later jump can page straight there.
        function resolveAnchorSeq(sid, turn, text) {
          var entries = [];
          try {
            var sessions = sessionsService();
            var binding = sessions && typeof sessions.binding === "function" ? sessions.binding(sid) : null;
            var snapshot = binding && binding.eventSource && typeof binding.eventSource.getSnapshot === "function" ? binding.eventSource.getSnapshot() : null;
            entries = snapshot && Array.isArray(snapshot.entries) ? snapshot.entries : [];
          } catch (e) { entries = []; }
          if (entries.length === 0) return null;
          var turnNum = turn != null && turn !== "" ? Number(turn) : NaN;
          var events = [];
          var startSeq = null;
          var endSeq = null;
          for (var i = 0; i < entries.length; i++) {
            var ev = eventOfEntry(entries[i]);
            if (!ev) continue;
            events.push(ev);
            if (!isNaN(turnNum) && ev.data && ev.data.turn === turnNum) {
              if (ev.type === "turn/start" && typeof ev.seq === "number") startSeq = ev.seq;
              if (ev.type === "turn/end" && typeof ev.seq === "number") endSeq = ev.seq;
            }
          }
          var keys = clippedKeys(text || "");
          var bestSeq = null;
          var bestScore = 0;
          for (var j = 0; j < events.length; j++) {
            var event = events[j];
            if (event.type !== "assistant/message" && event.type !== "user/message") continue;
            var inTurn = true;
            if (!isNaN(turnNum)) {
              if (event.data && typeof event.data.turn === "number") inTurn = event.data.turn === turnNum;
              else if (startSeq !== null || endSeq !== null) inTurn = (startSeq === null || event.seq >= startSeq) && (endSeq === null || event.seq <= endSeq);
              else inTurn = false;
            }
            if (!inTurn) continue;
            var message = messageOfEvent(event);
            if (!message) continue;
            var messageText = textOfMessage(message);
            if (!messageText) continue;
            var score = matchScore({ textContent: messageText }, keys);
            if (score > bestScore) {
              bestScore = score;
              bestSeq = typeof event.seq === "number" ? event.seq : null;
            }
          }
          if (typeof bestSeq === "number") return bestSeq;
          if (typeof startSeq === "number") return startSeq;
          var minSeq = null;
          for (var k = 0; k < events.length; k++) {
            var itemEvent = events[k];
            if (!isNaN(turnNum) && itemEvent.data && typeof itemEvent.data.turn === "number" && itemEvent.data.turn === turnNum && typeof itemEvent.seq === "number") {
              if (minSeq === null || itemEvent.seq < minSeq) minSeq = itemEvent.seq;
            }
          }
          return minSeq;
        }

        function captureSelection() {
          var sel;
          try { sel = window.getSelection(); } catch (e) { sel = null; }
          if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
            if (pending) { pending = null; render(); }
            return;
          }
          var text = sel.toString().replace(/\r\n?/g, "\n").trim();
          if (!text) { if (pending) { pending = null; render(); } return; }
          var anchor = sel.anchorNode;
          var el = anchor && anchor.nodeType === 1 ? anchor : (anchor && anchor.parentElement ? anchor.parentElement : null);
          if (!el || !el.closest) return;
          if (el.closest('[contenteditable="true"]')) return;
          var message = el.closest("[data-chat-node-key]");
          var conv = el.closest("[data-conversation-session]");
          if (!message || !conv) { if (pending) { pending = null; render(); } return; }
          var sid = conv.getAttribute("data-conversation-session");
          var truncated = text.slice(0, MAX_TEXT);
          var segments = [];
          try { segments = captureSegments(sel, conv); } catch (e) { segments = []; }
          var meta = sessionInfo(sid);
          var turn = message.getAttribute("data-chat-turn") || null;
          var seq = null;
          try { seq = resolveAnchorSeq(sid, turn, truncated); } catch (e) { seq = null; }
          pending = {
            text: truncated,
            sessionId: sid,
            nodeKey: message.getAttribute("data-chat-node-key") || null,
            groupPart: message.getAttribute("data-chat-group-part") || null,
            kind: message.getAttribute("data-chat-flow-kind") || null,
            turn: turn,
            seq: typeof seq === "number" ? seq : null,
            sessionTitle: meta.title || null,
            sessionCwd: meta.cwd || null,
            segments: segments
          };
          render();
        }

        function scheduleCapture() {
          clearTimeout(selTimer);
          selTimer = setTimeout(captureSelection, 40);
        }

        // ---------------------------------------------------------------- landing

        var syntheticPointer = false;

        function hasFollowingTail() {
          try { return document.querySelector("[data-chat-following-tail]") !== null; } catch (e) { return false; }
        }

        // Mirror the host's own reader gesture so its tail-follow lets go before we move.
        function pauseTailFollow(scroller) {
          if (!scroller || !hasFollowingTail()) return false;
          try {
            if (typeof window.PointerEvent === "function") {
              syntheticPointer = true;
              try {
                scroller.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true }));
              } finally {
                syntheticPointer = false;
              }
              return true;
            }
          } catch (e) { syntheticPointer = false; }
          return false;
        }

        function clearLanding() {
          for (var i = 0; i < landingTimers.length; i++) clearTimeout(landingTimers[i]);
          landingTimers = [];
          for (var j = 0; j < landingListeners.length; j++) document.removeEventListener(landingListeners[j].type, landingListeners[j].fn, true);
          landingListeners = [];
          landingActive = false;
        }

        function armLandingStop() {
          ["wheel", "touchstart", "keydown", "pointerdown", "mousedown"].forEach(function (type) {
            var fn = function (event) {
              if (syntheticPointer) return;
              if (event && event.composedPath && event.composedPath().indexOf(host) !== -1) return;
              landingActive = false;
            };
            document.addEventListener(type, fn, true);
            landingListeners.push({ type: type, fn: fn });
          });
        }

        // Land on the saved passage, keep it centred while the host settles (late reflow,
        // tail follow, history prepends), and repaint all highlighted segments as needed.
        function startLanding(item, seedRow) {
          clearLanding();
          var token = ++landingToken;
          landingActive = true;
          revealGuardAt = 0;
          var seed = seedRow || null;

          function pass(index) {
            if (!landingActive || token !== landingToken) return;
            var built = buildHighlight(item);
            var anchorRow = built.anchorRow || (seed && seed.isConnected ? seed : null) || findNode(item);
            if (!anchorRow) return;
            seed = anchorRow;
            var checkRows = built.rows.slice();
            if (checkRows.indexOf(anchorRow) === -1) checkRows.push(anchorRow);
            if (index > 0 && Date.now() - revealGuardAt >= REVEAL_GUARD_MS) {
              var clicked = false;
              for (var r = 0; r < checkRows.length; r++) {
                if (needsReveal(checkRows[r]) && revealTarget(checkRows[r])) clicked = true;
              }
              if (clicked) revealGuardAt = Date.now();
            }
            var scroller = mainConversationScroller(anchorRow);
            if (scroller) pauseTailFollow(scroller);
            var focus = focusRectForPort(built, scroller);
            if (focus && scroller) {
              var box = scroller.getBoundingClientRect();
              var delta = (focus.top - box.top) - Math.max(0, (scroller.clientHeight - focus.height) / 2);
              var tolerance = index === 0 ? 1 : (index < 3 ? 12 : 24);
              if (index === 0 || Math.abs(delta) > tolerance) centerAcrossPorts(built, anchorRow);
            } else if (index === 0) {
              centerAcrossPorts(built, anchorRow);
            }
            if (built.ranges.length > 0) {
              if (!paintRanges(built.ranges)) flashOutline(anchorRow);
            } else {
              flashOutline(anchorRow);
            }
          }

          pass(0);
          try { var sel = window.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges(); } catch (e) {}
          armLandingStop();
          [120, 320, 650, 1000, 1500, 2200, 3000].forEach(function (delay, index) {
            landingTimers.push(setTimeout(function () { pass(index + 1); }, delay));
          });
          landingTimers.push(setTimeout(function () {
            if (token !== landingToken) return;
            landingActive = false;
            for (var i = 0; i < landingListeners.length; i++) document.removeEventListener(landingListeners[i].type, landingListeners[i].fn, true);
            landingListeners = [];
          }, 3300));
          clearTimeout(highlightClearTimer);
          highlightClearTimer = setTimeout(clearHighlight, 6500);
        }

        async function revealAll(item, seedRow) {
          var clickedButtons = [];
          for (var round = 0; round < 4; round++) {
            var targets = [];
            var segs = Array.isArray(item.segments) ? item.segments : [];
            for (var i = 0; i < segs.length; i++) {
              var row = findRowLike({
                sessionId: item.sessionId,
                nodeKey: segs[i].nodeKey,
                groupPart: segs[i].groupPart,
                kind: segs[i].kind,
                turn: segs[i].turn,
                text: segs[i].text
              });
              if (row && targets.indexOf(row) === -1) targets.push(row);
            }
            if (seedRow && targets.indexOf(seedRow) === -1) targets.push(seedRow);
            var changed = false;
            for (var j = 0; j < targets.length; j++) {
              if (!needsReveal(targets[j])) continue;
              var controls = revealControlsFor(targets[j]);
              for (var k = 0; k < controls.length; k++) {
                var control = controls[k];
                if (control.kind === "details") {
                  if (control.el.open === false) { control.el.open = true; changed = true; }
                } else if (clickedButtons.indexOf(control.el) === -1) {
                  clickedButtons.push(control.el);
                  try { control.el.click(); changed = true; } catch (e) {}
                }
              }
            }
            if (!changed) break;
            await sleep(380);
          }
        }

        // ---------------------------------------------------------------- sessions

        async function waitForConversation(sid, timeout) {
          var started = Date.now();
          while (Date.now() - started < timeout) {
            var scope = visibleScopeOf(sid);
            if (scope && scope.querySelectorAll("[data-chat-node-key]").length > 0) {
              await sleep(160);
              return true;
            }
            await sleep(120);
          }
          return !!visibleScopeOf(sid);
        }

        async function switchToSession(sid) {
          var ui = getService("uiWorkspace");
          if (!ui || typeof ui.openSession !== "function") return false;
          try { ui.openSession(sid); } catch (e) { return false; }
          var started = Date.now();
          while (Date.now() - started < 12000) {
            if (visibleScopeOf(sid) && currentSessionId() === sid) return true;
            await sleep(120);
          }
          return false;
        }

        async function ensureNode(item) {
          var node = findNode(item);
          if (node) return node;
          var sessions = sessionsService();
          var started = Date.now();
          var pages = 0;
          var usedThrough = false;
          while (!node && Date.now() - started < 25000) {
            var session = null;
            try {
              var binding = sessions && typeof sessions.binding === "function" ? sessions.binding(item.sessionId) : null;
              session = binding && binding.session;
            } catch (e) { session = null; }
            if (!session) { await sleep(200); continue; }
            if (!usedThrough && typeof item.seq === "number" && typeof session.loadThrough === "function") {
              usedThrough = true;
              flash("正在加载历史…");
              try { await session.loadThrough(item.seq); } catch (e) {}
              await sleep(320);
              node = findNode(item);
              if (node) break;
            }
            var snapshot = typeof session.getSnapshot === "function" ? session.getSnapshot() : null;
            if (!snapshot) { await sleep(200); continue; }
            if (snapshot.hasMore === false) {
              await sleep(250);
              node = findNode(item);
              break;
            }
            if (pages >= 120) break;
            pages += 1;
            if (pages === 1 || pages % 5 === 0) flash(pages === 1 ? "正在加载历史…" : "正在加载历史…（第 " + pages + " 页）");
            try { await session.loadOlder(); } catch (e) { await sleep(220); }
            await sleep(180);
            node = findNode(item);
          }
          return node;
        }

        function jumpTo(item) {
          return (async function () {
            panelOpen = false;
            pending = null;
            try { var sel = window.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges(); } catch (e) {}
            render();
            settleBall();

            var sid = item.sessionId;
            if (!visibleScopeOf(sid) || currentSessionId() !== sid) {
              flash("正在切换到原对话…");
              var switched = await switchToSession(sid);
              if (!switched) { flash("找不到原对话"); return; }
              lastSession = sid;
              await waitForConversation(sid, 12000);
              lastSession = currentSessionId() || sid;
            }

            var node = findNode(item);
            if (!node) node = await ensureNode(item);
            if (!node) { flash("没找到原位置"); return; }
            // Stored targets may have been folded after their turn finished: open their groups first.
            await revealAll(item, node);
            node = findNode(item) || node;
            startLanding(item, node);
          })();
        }

        // ---------------------------------------------------------------- panel

        function clearList() {
          while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
        }

        function buildItem(item) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "item";
          var txt = document.createElement("span");
          txt.className = "item-text";
          txt.textContent = excerptOf(item.text);
          var tm = document.createElement("span");
          tm.className = "item-time";
          tm.textContent = fmtTime(item.createdAt);
          btn.appendChild(txt);
          btn.appendChild(tm);
          btn.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            void jumpTo(item);
          });
          btn.addEventListener("contextmenu", function (event) {
            event.preventDefault();
            event.stopPropagation();
            items = items.filter(function (x) { return x.id !== item.id; });
            writeItems(items);
            render();
            flash("已放弃收纳");
          });
          return btn;
        }

        function renderPanel() {
          panel.hidden = !panelOpen;
          if (!panelOpen) return;
          var groups = groupedItems();
          var total = 0;
          for (var i = 0; i < groups.length; i++) total += groups[i].items.length;
          titleEl.textContent = "收纳内容 · " + total + " 条";
          clearList();
          if (groups.length === 0) {
            var empty = document.createElement("div");
            empty.className = "empty";
            empty.textContent = "还没有收纳内容。在正文中选中文字，然后点击悬浮球旁的「＋ 收纳所选」。";
            listEl.appendChild(empty);
            hintEl.hidden = true;
            return;
          }
          hintEl.hidden = false;
          groups.forEach(function (group) {
            var groupEl = document.createElement("div");
            groupEl.className = "group";
            var head = document.createElement("div");
            head.className = "group-head";
            var title = document.createElement("span");
            title.className = "group-title";
            title.textContent = group.info.title;
            title.title = group.info.title + (group.info.cwd ? "\n工作区：" + group.info.cwd : "");
            head.appendChild(title);
            if (group.isCurrent) {
              var now = document.createElement("span");
              now.className = "group-now";
              now.textContent = "当前";
              head.appendChild(now);
            }
            var count = document.createElement("span");
            count.className = "group-count";
            count.textContent = group.items.length + " 条";
            head.appendChild(count);
            groupEl.appendChild(head);
            var list = document.createElement("div");
            list.className = "list";
            group.items.forEach(function (item) { list.appendChild(buildItem(item)); });
            groupEl.appendChild(list);
            listEl.appendChild(groupEl);
          });
        }

        function render() {
          var count = items.length;
          countEl.hidden = count === 0;
          countEl.textContent = count > 99 ? "99+" : String(count);
          pickBtn.hidden = !pending;
          if (panelOpen) renderPanel();
          else panel.hidden = true;
          applyBallPos();
        }

        function togglePanel() {
          if (panelOpen) {
            panelOpen = false;
            render();
            settleBall();
            return;
          }
          panelOpen = true;
          dockExpanded = true;
          render();
        }

        // ---------------------------------------------------------------- events

        function onPointerDown(event) {
          if (event.composedPath && event.composedPath().indexOf(host) !== -1) return;
          if (panelOpen) {
            panelOpen = false;
            render();
            settleBall();
          }
        }

        function onKeyDown(event) {
          if (event.key === "Escape" && panelOpen) {
            panelOpen = false;
            render();
            settleBall();
          }
        }

        function bindSessionCatalog() {
          try {
            var sessions = sessionsService();
            var list = sessions && sessions.list;
            if (list && typeof list.subscribe === "function") {
              sessionsUnsub = list.subscribe(function () {
                if (!panelOpen) return;
                clearTimeout(sessionRefreshTimer);
                sessionRefreshTimer = setTimeout(function () {
                  if (panelOpen) { renderPanel(); applyBallPos(); }
                }, 120);
              });
            }
          } catch (e) {}
        }

        ball.addEventListener("pointerdown", onBallPointerDown);
        ball.addEventListener("click", onBallClick);
        ball.addEventListener("pointerenter", onBallPointerEnter);
        ball.addEventListener("pointerleave", onBallPointerLeave);
        window.addEventListener("pointermove", onBallPointerMove, true);
        window.addEventListener("pointerup", onBallPointerUp, true);
        window.addEventListener("pointercancel", onBallPointerCancel, true);
        window.addEventListener("resize", onWindowResize);

        pickBtn.addEventListener("pointerdown", function (event) { event.preventDefault(); });
        pickBtn.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          if (!pending) return;
          var item = {
            id: "fs_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8),
            sessionId: pending.sessionId,
            nodeKey: pending.nodeKey,
            groupPart: pending.groupPart || null,
            kind: pending.kind || null,
            turn: pending.turn || null,
            seq: typeof pending.seq === "number" ? pending.seq : null,
            sessionTitle: pending.sessionTitle || null,
            sessionCwd: pending.sessionCwd || null,
            segments: Array.isArray(pending.segments) ? pending.segments : [],
            text: pending.text,
            createdAt: Date.now()
          };
          items.push(item);
          if (items.length > MAX_ITEMS) items = items.slice(items.length - MAX_ITEMS);
          writeItems(items);
          pending = null;
          try { var s = window.getSelection(); if (s && s.removeAllRanges) s.removeAllRanges(); } catch (e) {}
          panelOpen = false;
          render();
          settleBall();
          flash("已收纳 · 点小球查看");
        });

        document.addEventListener("mouseup", scheduleCapture, true);
        document.addEventListener("keyup", scheduleCapture, true);
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("keydown", onKeyDown, true);

        sessionTimer = setInterval(function () {
          var sid = currentSessionId();
          if (sid !== lastSession) {
            lastSession = sid;
            pending = null;
            panelOpen = false;
            clearLanding();
            clearHighlight();
            render();
          }
        }, 900);

        loadGeometry();
        bindSessionCatalog();
        render();

        return function dispose() {
          clearTimeout(selTimer);
          clearTimeout(toastTimer);
          clearTimeout(highlightClearTimer);
          clearTimeout(sessionRefreshTimer);
          clearLanding();
          clearInterval(sessionTimer);
          if (typeof sessionsUnsub === "function") { try { sessionsUnsub(); } catch (e) {} }
          dragState = null;
          document.removeEventListener("mouseup", scheduleCapture, true);
          document.removeEventListener("keyup", scheduleCapture, true);
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("keydown", onKeyDown, true);
          window.removeEventListener("pointermove", onBallPointerMove, true);
          window.removeEventListener("pointerup", onBallPointerUp, true);
          window.removeEventListener("pointercancel", onBallPointerCancel, true);
          window.removeEventListener("resize", onWindowResize);
          clearHighlight();
          highlightStyle.remove();
          host.remove();
        };
      }, "float-shelf: UI");
    }

    exports.apply = apply;
    exports.inject = ["sessions"];
    exports.name = "float-shelf";
    return module.exports;
  }
});
