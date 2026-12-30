# 帕秋莉书签 · Patchouli Bookmarks

> DSH 里的悬浮魔法书：把对话中的位置收进书页，想回去时一键跳回。

一个纯客户端的 DeepSeek Harness（DSH）插件。选中对话正文中的任意文字，点击悬浮球旁的「＋ 收纳所选」，就把这段内容的位置存进一颗可拖动的魔法书悬浮球。点开悬浮球是一本按会话分页的魔法书：左右双页、滚轮翻页、页眉显示所属会话；重要条目可以通过右键菜单置顶，删除的内容会进入最近删除记录，可随时恢复。

> 插件界面目前为中文；英文名称用于插件市场展示。

## 界面预览

![魔法书主界面与右键菜单](docs/screenshots/home.png)

![删除记录页](docs/screenshots/delete-records.png)

![留白页](docs/screenshots/end-page.png)

## 功能

- **划词收纳**：选中正文文字后，悬浮球旁出现「＋ 收纳所选」，支持单行和跨多行选区。
- **魔法书面板**：双页书页布局，按会话分页。每页顶部有会话名、横线和页码；同会话内容超过一页时自动续到下一页并重复页眉；每页默认 4 条，随窗口尺寸自适应。
- **滚轮翻页**：鼠标停在书页内，滚轮向下翻到下一组左右页、向上翻回上一组；翻页带过渡动画，第一页 / 最后一页会给出提示。
- **置顶与排序**：右键条目弹出菜单，选择「置顶」可把条目移到整本书最前；已置顶条目显示「已置顶」标记。选择「取消置顶」只去掉标记，**条目保持当前位置与顺序不变**。连续置顶多条即可排出顺序，再次置顶会重新回到最前。
- **右键菜单删除**：删除和置顶合并在右键菜单里，不再通过右键直接删除，避免误删；菜单含「置顶 / 取消置顶」和「删除」。
- **最近删除记录**：点击书页右上角的加号进入删除记录页（页签变为减号），保留最近 10 条删除记录，超过 10 条时最早的永久清除；点击记录或「恢复 ↺」可恢复到收纳。点击减号返回首页。
- **留白页**：末尾不足一页时显示「见底啦——」与「——期待你再收录——」。
- **悬浮球**：像素魔法书图标；可拖动并记住位置；靠近屏幕左右边缘自动吸附并半隐藏，鼠标移上去展开；悬停有柔光，拖动有阴影反馈；鼠标指针样式跟随系统主题。
- **跨会话跳回**：条目记录所属会话；点击其他会话的收藏会自动切换会话并定位。
- **精准跳回**：记录消息节点、行内分段、`turn` 与 `seq`；跳转时自动展开折叠块、按需向上加载历史、滚动到目标并高亮全部选中分段。
- **本地存储**：收藏、置顶信息、删除记录与悬浮球位置都保存在当前 DSH 客户端的 `localStorage`，不上传、不联网。

## 兼容性

- 在 **DSH Desktop 0.4.0-rc.1**（Windows）上开发并测试。
- `package.json` 声明 `engines.dsh: "^0.4.0-rc.1"`，因此仅会在 0.4.x 系列加载。
- 无第三方依赖、无构建步骤、无 Host 端代码或 HTTP 路由。

## 安装

### 从 GitHub 安装（推荐）

在 DSH 中打开「插件 → 添加插件」，按界面提示填入本仓库地址；或在终端执行（把 `desktop` 换成你的 profile 名）：

```powershell
dsh plugin --profile desktop add github:aomu-korei/dsh-Patchouli_Bookmarks
```

也可以指定版本标签：`github:aomu-korei/dsh-Patchouli_Bookmarks#v0.2.0`。

### 从本地目录安装（开发）

1. 克隆本仓库到任意目录。
2. 在 DSH 的「插件 → 添加插件」里选择该目录，或执行：

   ```powershell
   dsh plugin --profile desktop add "<本地目录>"
   ```

3. 安装/启用后在对话界面右侧即可看到悬浮球。

> 安装或更新后如果界面没有出现新版本，请完全退出并重新打开 DSH（仅刷新页面不一定能重新加载客户端插件）。

## 使用

1. 在任意对话的正文里**选中一段文字**。
2. 悬浮球旁会冒出 **「＋ 收纳所选」**，点击它。
3. 球上会出现数字徽标；**点击悬浮球**，展开魔法书。左右两页同时显示，滚轮翻页。
4. **左键点击条目**：跳转到原对话的原文位置并高亮；跨会话时会自动切换。
5. **右键点击条目**：弹出菜单，选择「置顶 / 取消置顶」或「删除」。置顶条目会移到最前；取消置顶后位置不变；删除后进入最近删除记录。
6. **点击右上角加号 / 减号**：进入 / 离开「删除记录」页。记录页里点击某条或「恢复 ↺」可恢复到收纳首页。
7. 按住悬浮球可拖动；拖到屏幕左右边缘会吸附并自动半隐藏，鼠标靠近时展开。

## 数据与隐私

- 收藏内容：`localStorage["dsh.float-shelf.v1"]`（含可选的 `pinned`、`pinnedAt` 排序字段）
- 最近删除记录：`localStorage["dsh.float-shelf.trash.v1"]`（最多 10 条，新的在前）
- 悬浮球位置：`localStorage["dsh.float-shelf.pos.v1"]`
- 插件不发起网络请求，不读取其他应用数据，也不会把对话内容写入日志或发送到任何服务器。
- 清除该 DSH 客户端的数据（或卸载 profile）会同时清除这些收藏与删除记录。

## 已知限制

- 目前仅适配深色界面悬浮球与书页外框；浅色主题的悬浮球配色还在计划中。
- 只支持对话正文中的文字（输入框、文件预览等区域不参与收纳）。
- 界面文案目前只有中文。
- 插件依赖 DSH 0.4 的会话 DOM 结构与公开客户端服务（会话切换、历史加载）；升级到 DSH 0.5 前需要重新适配。
- 删除记录只保留最近 10 条；被挤出的记录会永久删除，无法恢复，目前没有「清空删除记录」入口。
- 悬停页签的光晕需要对鼠标悬停或键盘聚焦才触发。
- 非常长的历史在首次跳转时可能需要向上加载页面；如果原消息已被编辑或删除，可能找不到原位置。

## 项目结构

```text
.
├─ client.js                 # 全部功能实现（纯浏览器端）
├─ index.js                  # Host 入口（空实现）
├─ package.json              # 插件清单与 DSH 元数据
├─ cordis.patch.yml          # 插件加载注册
├─ screenshots.json          # 插件市场截图清单
├─ locale/                   # 中英文标题与简介
├─ assets/                   # 悬浮球图标、正常书页与删除记录页背景
├─ docs/screenshots/         # README 与插件市场截图
├─ icon.svg                  # 插件图标
├─ README.md
├─ CHANGELOG.md
└─ LICENSE
```

## 开发

无需安装依赖或构建：

```powershell
node --check client.js    # 语法检查
npm pack --dry-run        # 检查发布包文件
```

修改后重新加载 DSH（或在本地开发 profile 中重载插件）即可预览。

## 类似项目

- [dsh-plugin-favorites](https://github.com/vera-hlh/dsh-plugin-favorites) — 收藏回复、整轮对话、选中文字与文件并跳回。
- [dsh-quote-cards](https://github.com/lieang-git/dsh-quote-cards) — 选中文字收藏为卡片、按对话筛选并跳回原文。
- [dsh-pins-fixtool](https://github.com/ylw-ux/dsh-pins-fixtool) — 把划选段落固定到右侧栏并跳回原文。

本项目的差异点是把「划词收纳 + 可拖动魔法书悬浮球 + 按会话分页的双页书 + 滚轮翻页 + 置顶排序 + 最近删除记录 + 多段高亮跳转」组合在一起；如果你只需要更全面的收藏管理，也可以看看上面这些插件。

## English

**Patchouli Bookmarks** is a client-only floating magic book for DeepSeek Harness (DSH). Select text in a conversation, click the pill next to the floating book to save its position, then open the book to browse bookmarks by session across two-page spreads. Scroll the mouse wheel to turn pages; each page repeats its session title and header rule. Right-click an item for a menu with pin / unpin and delete: pinned items move to the front, while unpinning keeps the current order. Deleted items go to a 10-entry recent-deletions book opened from the plus tab (minus returns home), where they can be restored. Click an item to jump back and highlight the saved passage (including multi-row selections). Data, pins, trash and ball position stay in `localStorage`; the plugin makes no network requests and has no host-side routes. Tested on DSH Desktop 0.4.0-rc.1 (Windows); declared compatible with `^0.4.0-rc.1`. The in-app UI is currently Chinese-only.

## License

[MIT](LICENSE) © 2026 aomu-korei
