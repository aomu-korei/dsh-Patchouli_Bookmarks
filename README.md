# 帕秋莉书签 · Patchouli Bookmarks

> DSH 里的悬浮收纳球：把对话中的位置收起来，想回去时一键跳回。

一个纯客户端的 DeepSeek Harness（DSH）插件。选中对话正文中的任意文字，点击悬浮球旁的「＋ 收纳所选」，就把这段内容的位置存进一颗可拖动的悬浮球。再点悬浮球，会按对话分组列出所有收藏；点击条目即可跳回原对话原文并高亮，右键放弃收纳。

> 插件界面目前为中文；英文名称用于插件市场展示。

## 功能

- **划词收纳**：选中正文文字后，悬浮球旁出现「＋ 收纳所选」，支持单行和跨多行选区。
- **悬浮球**：可拖动到任意位置并记住位置；靠近屏幕左右边缘会自动吸附并半隐藏，鼠标移上去展开。
- **跨对话**：面板按对话分组展示所有收藏，显示标题与条数；点击其他对话的收藏会自动切换会话并定位。
- **精准跳回**：记录消息节点、行内分段、`turn` 与 `seq`；跳转时自动展开折叠块、按需向上加载历史、滚动到目标并高亮全部选中分段。
- **右键放弃**：在列表中右键条目即可移除。
- **本地存储**：数据和悬浮球位置保存在当前 DSH 客户端的 `localStorage`，不上传、不联网。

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

也可以指定版本标签：`github:aomu-korei/dsh-Patchouli_Bookmarks#v0.1.0`。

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
3. 球上会出现数字徽标；**点击悬浮球**，展开当前所有收藏（按对话分组）。
4. **左键点击条目**：跳转到原对话的原文位置并高亮；跨对话时会自动切换会话。
5. **右键点击条目**：放弃这条收纳。
6. 按住悬浮球可拖动；拖到屏幕左右边缘会吸附并自动半隐藏，鼠标靠近时展开。

## 数据与隐私

- 收藏内容：`localStorage["dsh.float-shelf.v1"]`
- 悬浮球位置：`localStorage["dsh.float-shelf.pos.v1"]`
- 插件不发起网络请求，不读取其他应用数据，也不会把对话内容写入日志或发送到任何服务器。
- 清除该 DSH 客户端的数据（或卸载 profile）会同时清除这些收藏。

## 已知限制

- 目前仅适配深色界面样式，浅色主题的配色还在计划中。
- 只支持对话正文中的文字（输入框、文件预览等区域不参与收纳）。
- 界面文案目前只有中文。
- 插件依赖 DSH 0.4 的会话 DOM 结构与公开客户端服务（会话切换、历史加载）；升级到 DSH 0.5 前需要重新适配。
- 右键放弃暂不支持撤销。
- 非常长的历史在首次跳转时可能需要向上加载页面；如果原消息已被编辑或删除，可能找不到原位置。

## 项目结构

```text
.
├─ client.js          # 全部功能实现（纯浏览器端）
├─ index.js           # Host 入口（空实现）
├─ package.json       # 插件清单与 DSH 元数据
├─ cordis.patch.yml   # 插件加载注册
├─ locale/            # 中英文标题与简介
├─ icon.svg           # 插件图标
├─ README.md
├─ CHANGELOG.md
└─ LICENSE
```

## 开发

无需安装依赖或构建：

```powershell
node --check client.js    # 语法检查
```

修改后重新加载 DSH（或在本地开发 profile 中重载插件）即可预览。

## 类似项目

- [dsh-plugin-favorites](https://github.com/vera-hlh/dsh-plugin-favorites) — 收藏回复、整轮对话、选中文字与文件并跳回。
- [dsh-quote-cards](https://github.com/lieang-git/dsh-quote-cards) — 选中文字收藏为卡片、按对话筛选并跳回原文。
- [dsh-pins-fixtool](https://github.com/ylw-ux/dsh-pins-fixtool) — 把划选段落固定到右侧栏并跳回原文。

本项目的差异点是把「划词收纳 + 可拖动悬浮球 + 按对话分组的面板 + 多段高亮跳转」组合在一起；如果你只需要更全面的收藏管理，也可以看看上面这些插件。

## English

**Patchouli Bookmarks** is a client-only floating bookmark shelf for DeepSeek Harness (DSH). Select text in a conversation, click the pill next to the floating ball to save its position, open the ball to browse bookmarks grouped by conversation, and click an item to jump back and highlight the saved passage (including multi-row selections). Drag the ball anywhere or dock it to a screen edge; right-click an item to remove it. Data and ball position stay in `localStorage`; the plugin makes no network requests and has no host-side routes. Tested on DSH Desktop 0.4.0-rc.1 (Windows); declared compatible with `^0.4.0-rc.1`. The in-app UI is currently Chinese-only.

## License

[MIT](LICENSE) © 2026 aomu-korei
