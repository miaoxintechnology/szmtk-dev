# 数之谜题库 · 开发与维护说明

> 受众：人类开发者与维护者。本文件位于开发仓库根目录并随代码仓库跟踪，是项目唯一的详细开发文档，记录系统是什么、数据如何组织、如何维护与发布。接手本仓库的 AI 编码代理请先读 [AGENTS.md](AGENTS.md) 并按其规则执行；本文件供查阅，不是 AI 指令。`README.md` 只保留仓库名和目录结构。

## 1. 项目概览

数之谜题库是一个纯静态的数学题库前端。代码与题库内容分离：页面、样式、交互逻辑、第三方库和字体在代码仓库；题目、索引、评论和配图在独立的内容仓库，运行时先请求 Gitea 内容仓库的 API raw，失败时按既有六个 CDN 的顺序回退，全部不可用时最后回退 GitHub Raw。

- 代码仓库：`miaoxintechnology-szmtk`
- 内容仓库：公网 HTTP `https://git.miaoxintechnology.com/miaoxintechnology/miaoxintechnology-szmtk-content.git`；正式内网 SSH `ssh://git@192.168.31.250:2022/miaoxintechnology/miaoxintechnology-szmtk-content.git`；公开 GitHub `https://github.com/miaoxintechnology/miaoxintechnology-szmtk-content`。公网 HTTP 地址由用户于 2027-01-02 明确提供；自 `0.10.2` 起运行时使用该仓库带 CORS 的 API raw 作为第一内容源，网页 raw 路由没有 CORS，不能用于 JSON 请求。
- 题库前端版本：SemVer（当前 `0.10.2`），同步维护 `index.html` 内联 `VER`、`js/app/bank-runtime.js` 的 `VER`、题库页面模块资源查询参数及 `package.json` 的 `version`；只改题库（不含 AI）时继续按原规则正常递增。`0.9.1` 将 `cdn.jsdelivr.net` 加到原五个 CDN 后、GitHub Raw 前并递增题库页面资源版本，AI 版本不变。 `0.10.0` 将题库脚本按 `js/app/`、AI 脚本按 `js/agent/` 分类（共享 `js/markdown.js` 留根），并新增题库的 `js/app/bank-notes.js`（笔记/进度存储）和 `js/app/bank-background.js`（数学背景）模块；AI 版本保持 `0.0.22`。`0.10.1` 继续新增 `bank-select.js`、`bank-card-render.js`、`bank-card-actions.js` 并把剩余运行时装配移入 `bank-runtime.js`，`app.js` 成为 5 行启动入口。 `0.10.2` 按用户要求把 Gitea 内容仓库设为题库第一内容源：仅使用带 CORS 的 Gitea API raw（`/api/v1/repos/.../raw/<路径>?ref=main|<SemVer>`），保留原有六个 CDN 与 GitHub Raw 顺序；同步版本、AGENTS 与维护说明。
- AI 版本：独立 SemVer，当前 `0.0.32`（从 `0.0.0` 开始；只改 AI 时递增 AI 版本，不替代题库前端版本）。`agent.html` 的 `<head>` 内联脚本设置 `window.ZBAIVersion`，并把页面 URL 的 `av` 参数规范为当前版本（保留其他参数和 hash；用 `history.replaceState`，不新增历史记录、不整页刷新）；缺少 `av` 或传入旧版本时都会改回当前版本。`agent.html` 的 `agent.css`、`agent.js`、`js/agent/ai-app-runtime.js`、`js/markdown.js`、`agent.html` 加载的全部 `js/agent/ai-*.js` 和运行时同目录动态导入的 `ai-client.js` 都使用 `?v=0.0.32`，第三方库继续使用各自版本。`package.json.aiVersion` 记录同一 AI 版本（`version` 为题库前端 `0.10.2`）。AI 版本只是代码、URL 和缓存标记，不建 Git tag，不写入题库内容仓库，也不受内容版本 `cv` 影响。AI 版本历史：`0.0.1` 为 v5 历史重构，`0.0.2` 为 ZIP 导出命名调整，`0.0.3` 为 DSH 对齐的 v6 历史（disjoint TokenUsage、结构化 finishReason、完整 LlmFailure、system sections、user source 元数据、思考强度 model/selection）；`0.0.4` 增加停止生成与 `interrupted`/`aborted` 中断历史；`0.0.5` 把轨迹详情“原始”改为未渲染纯文本并新增 `JSON` 事件页；`0.0.6` 把 `JSON` 页升级为可折叠、可键盘操作的树形查看器；`0.0.7` 为导出的会话日志 ZIP 增加 `tips.txt` 提示文件；`0.0.8` 为停止生成、JSON 树和导出路径补充维护注释，无功能改动；`0.0.9` 把展开后的思维链正文改为半透明底，并把输入卡片背景从 `surface 54%` 降到 `surface 40%`；`0.0.10` 修复移动端软键盘弹出/收起时模型选择器与字号菜单被关闭的问题，并保护 AI 输入的输入法组合态；`0.0.11` 为 AI 主界面内容块、控件和浮层补齐半透明底，让背景公式透出；`0.0.12` 把请求最大输出长度提高到393216 tokens；`0.0.13` 为 AI 页面注明 DSH 设计参考并收录其 MIT 许可证；`0.0.14` 将 AI 页面样式和脚本文件改用 `agent.css`/`agent.js` 命名（`js/agent/ai-client.js` 保持不变）。 `0.0.15` 完成主界面输入区分层、过程/代码条件 sticky、移动端轨迹详情、全内容懒加载和 AI 请求超时处理。 `0.0.16` 将系统提示词改为按当前模型名动态拼接。 `0.0.17` 将模型切换改为 DSH 风格上下文注入、统一过程披露行，并移除自创的切换横幅与轨迹切换记录行。 `0.0.18` 实现首个工具 `ask_user_question`：给定 schema 透传、提问卡片、同轮多 step 工具回传与 DSH 形状工具日志。 `0.0.19` 将条件 sticky 从“已完成”摘要改为长思维链的“思考”标题行。 `0.0.20` 保留“数之谜题库AI Agent”名称，并把系统提示词明确为不限解题的通用 AI Agent。 `0.0.21` 修复移动端轨迹详情遮罩层级，遮罩改挂 `.app` 内，卡片与五页签可正常操作。 `0.0.22` 将提问 UI 与已答气泡对齐 DSH 0.4.0-alpha.1，并把脚本拆入 `js/agent/ai-*.js` 模块。 `0.0.23` 继续拆出模型选择器、布局控制和用量统计模块。 `0.0.24` 将 AI 与题库剩余实现迁入 runtime 模块并把两个入口缩为 5 行启动文件。 `0.0.25` 将轨迹初始窗口改为最新尾部并从列表顶部加载更早轮次，补充轨迹页直接发送后的回复重绘与刷新恢复会话列表，统一工具调用计步口径，并验证代码块按语言保存对应后缀、未知语言为 `.txt`。 `0.0.26` 对照 DSH `ui-trajectory` 源码，让助手轨迹记录保留同一次请求的思考、输出与工具调用块，工具记录由 tool-call 块在助手后派生并合并 call/result，检查器分开展示输入、结果与错误并提供助手→工具记录跳转。 `0.0.27` 将 AI 样式无损拆入 `css/agent/`（根 `agent.css` 只按序 `@import` 九个模块，背景模块保持原字节），并用暖纸、衬线标题、陶土橘与灰蓝工具笺的原创“青墨手记”视觉重做轨迹页，保留全部功能与页面背景。 `0.0.28` 再降低所有轨迹纸面/工具栏/内嵌块/详情抽屉的 alpha（浅色约 .40–.76、移动抽屉 .88；深色同步），明确让数学公式与曲线透出。 `0.0.29` 按反馈收紧为紧凑纸面日志风：去掉大号“思考手记”标题、渐变与浮起阴影，压缩工具栏/时间线/轮次卡/行高/圆角/移动端间距，工具附笺不再呈独立气泡。 `0.0.30` 修复历史对话恢复/打开回归：为 `ai-transcript-ui` 中来自会话侧栏的 `openConversation`、`appendTurnErrorBox`、`openSessionActionsMenu`、`toggleArchived`、`toggleConversationPin`、`toggleSessionActionsMenu`、`applyViewOption` 补充延迟桥接（模块装配顺序导致早捕获为 undefined）；修正 `css/agent/foundation.css` 字体 URL 为 `../../fonts/...`。真实 Edge 验证普通、仅报错、仅一步会话刷新/点击均可打开。 `0.0.31` 按“框框太多/每步太高”反馈进一步去框化：工具栏仅底部分隔线、时间线不再包成圆角卡片、每轮仅底部分隔线、助手/工具行无边框无底色，工具只缩进；单步行高压缩到约 24–25px（移动端约 23px）。 `0.0.32` 轨迹工具栏与三泳道合并为 `.trajectory-sticky-head` 固定滚动区顶部，只滚动步骤日志；三条泳道共用同一条时间轴、每步按顺序首尾相接铺满，等宽模式等分，实际时间模式以 assistant/tool 的记录耗时为权重（无耗时/过短过程给极小可见份额），去掉绝对时间定位、`gap`、最小条宽/错层、轮次竖线及 CSS min-width；同步修复 `coreUtils` 早装配时 `isHistoryObject` 前向引用导致 AI 偏好刷新回默认的问题。真实 Edge 验证桌面/深色/390×844 移动端 sticky、无缝、实际时间宽度比例与偏好恢复、检查器避让和分页；背景与 `background.css`/`ai-background.js` 未改。
- 内容引用：当前标签为 `0.0.2`。默认跟随最新时，只有清单 `library.json` 用 `@latest` 校验最新 SemVer；清单确定的版本号会固定用于所有后续内容/图片请求（如 `@0.0.2`），避免不同 CDN 边缘缓存混合旧版与新版的题干、答案和索引导致公式错位/不稳定。后台检测到更高 SemVer 才清理缓存并重载，旧版本/无版本头的旧缓存响应不会把已确定版本降级。三点菜单可查看当前内容版本，并可固定到指定 SemVer 或回到最新跟踪；模式/目标版本保存在 URL 的 `cv` 参数（`cv=latest` 或 `cv=0.0.1`）。固定模式只请求并缓存该精确版本，不后台升级；切换版本会整页重新加载并整体替换内容缓存。
- 题库规模：73 个赛事/来源文件，共 9646 道题，`qid` 为 `00001`–`09646`
- 配图规模：3758 张 PNG
- 公式：本地 KaTeX 0.19.1（含全部字体），不依赖外部公式服务
- Markdown：本地 markdown-it 15.1.1，题干和解析以 Markdown + LaTeX 存储
- 字体：本地自包含，题目和解析使用 Noto Serif SC，其他界面使用 Noto Sans SC，代码/编号/等宽数字使用 Ubuntu Mono；保持字体默认字重
- 学习记录：只保存在浏览器 `localStorage`，不进入 Git 仓库，也不上传服务器

## 2. 工作区与目录结构

工作区 `F:\蓝色大肥鱼工作区` 中，本说明文件位于开发仓库 `szmtk-dev` 根目录并随代码仓库跟踪：

```text
F:\蓝色大肥鱼工作区\
├─ szmtk-dev\                                  开发仓库（含本说明文件）
└─ miaoxintechnology-szmtk-content\            内容仓库（公开 GitHub 仓库）
```

### 2.1 代码仓库目录

```text
miaoxintechnology-szmtk/
├─ index.html                    页面骨架、固定区域、弹窗、图标引用；内联 VER
├─ style.css                     全部样式、深浅主题、@font-face、字体变量
├─ app.js                        页面交互/渲染/筛选/记录逻辑（原生 JavaScript，无框架）；顶部 VER
├─ agent.html                       数之谜题库AI Agent（对话/轨迹双视图，原创“青墨手记”轨迹视觉，已接入 DeepSeek 代理，v6 事件历史主存 IndexedDB，AI 0.0.32）
├─ agent.css                     AI 样式入口（只按序 @import css/agent/ 模块）
├─ css/agent/
│  ├─ tokens.css                DSH 派生主题 token 与尺寸变量
│  ├─ foundation.css            字体、基础全局与可聚焦样式
│  ├─ layout.css                侧栏、主壳与欢迎页
│  ├─ conversation.css          消息、Markdown、代码块与用量
│  ├─ composer.css              输入区、提问卡、模型选择器与弹层
│  ├─ effort-slider.css         思考强度滑条
│  ├─ trajectory.css            轨迹页与原创“青墨手记”视觉
│  ├─ feedback.css              Toast、全局响应式与辅助提示
│  └─ background.css            原样保留的题库同款背景与透明表面覆盖
├─ AGENTS.md                       给接手 AI/开发者的仓库规则、版本契约、事件模型与回归经验
├─ miaoxintechnology-szmtk-开发与维护说明.md  本说明文件
├─ image-viewer.css              新版图片查看器样式（深浅主题）
├─ js/
│  ├─ ai-client.js                AI 代理客户端（ES Module：Token、代理请求、SSE、OpenAI 流式重组）
│  ├─ content.js                 内容加载模块：CDN 回退、hedged 并行、进度跟踪、IndexedDB + Cache Storage
│  ├─ image-viewer.js            新版图片查看器模块 window.ZBImageViewer
│  ├─ markdown.js                共享纯渲染模块：Markdown、公式保护、KaTeX、搜索高亮（题库与 AI）
│  └─ url-state.js               URL 视图状态编解码（筛选、来源、排序、页码）
├─ favicon.ico                   多尺寸站点图标
├─ favicon.svg                   透明背景站点图标
├─ vendor/
│  ├─ deepseek-harness/
│  │  ├─ LICENSE                 DSH 上游根许可证原文（MIT，Copyright (c) 2026 DeepSeek）
│  │  └─ README.md               设计参考说明、上游仓库与核对版本
│  ├─ dsh-codex-effort-slider/
│  │  └─ LICENSE                 思考强度滑条改编来源（MIT）
│  ├─ highlight.js/
│  │  ├─ highlight.min.js        highlight.js 11.13.0 浏览器默认语言包
│  │  └─ LICENSE                 BSD-3-Clause
│  ├─ katex/
│  │  ├─ katex.min.css           KaTeX 样式
│  │  ├─ katex.min.js            KaTeX 渲染引擎
│  │  ├─ LICENSE
│  │  └─ fonts/                  60 个 KaTeX 公式字体文件
│  ├─ lz-string/
│  │  ├─ lz-string.min.js        lz-string 1.5.0，旧 v3 历史解码
│  │  └─ LICENSE                 MIT
│  ├─ markdown-it/
│  │  ├─ markdown-it.min.js      Markdown 渲染器
│  │  └─ LICENSE
│  └─ markdown-it-plugins/
│     ├─ markdown-it-footnote.min.js       3.0.3，脚注 / 行内脚注
│     ├─ markdown-it-deflist.min.js        2.1.0，定义列表
│     ├─ markdown-it-abbr.min.js           1.0.4，缩写解释
│     ├─ markdown-it-mark.min.js           3.0.1，==高亮==
│     ├─ markdown-it-ins.min.js            3.0.0，++插入++
│     ├─ markdown-it-sub.min.js            1.0.0，~下标~
│     ├─ markdown-it-sup.min.js            1.0.0，^上标^
│     ├─ markdown-it-task-lists.min.js     2.1.1，任务列表复选框
│     └─ markdown-it-*.LICENSE             各包 MIT / ISC 许可证原文
├─ fonts/
│  ├─ noto-sans-sc-chinese-simplified-400-normal.woff2
│  ├─ noto-serif-sc-chinese-simplified-400-normal.woff2
│  └─ ubuntu-mono-latin-400-normal.woff2
├─ tools/
│  └─ build_search_indexes.py    全库搜索/浏览索引生成器（Python 3 标准库）
├─ serve.mjs                     Node 本地静态服务器与端口探测
├─ serve.py                      Python 本地静态服务器与端口探测
├─ package.json                  启动脚本与依赖版本记录；运行时不依赖 npm 安装
├─ start.bat                     Windows 一键启动（Python → py -3 → Node）
└─ README.md                     仅包含代码仓库名、内容仓库名和目录结构
```

代码目录中**不包含** `data/`、`images/` 或旧的图片清单 `image_list.txt`。页面所需的题目 JSON、索引和配图全部从内容仓库请求。

### 2.2 内容仓库目录

```text
miaoxintechnology-szmtk-content/
├─ .git/                         内容仓库的 Git 元数据（不部署）
├─ data/
│  ├─ library.json               全库入口：清单、分组、分类、所有资源路径
│  ├─ search_meta.json           全库轻量浏览索引（472 KB，不含题干）
│  ├─ search_index.json          全库完整搜索索引（含题干纯文本）
│  ├─ search_desc_rich.json      全库完整 Markdown 题干（与卷里的 desc 一致）
│  ├─ search_sol.json            全库解析纯文本索引
│  ├─ search_sol_rich.json       全库完整 Markdown 解析
│  ├─ comments.json              只读转载评论数据
│  └─ volumes/
│     └─ v_<id>.json             73 个赛事/来源的题库文件
├─ images/
│  └─ *.png                      3758 张题目配图（哈希文件名）
└─ README.md                     仅包含内容仓库名标题和目录结构
```

内容仓库的 `main` 用于日常提交；页面默认先从 Gitea API raw 的 `main` 取最新内容，Gitea 不可用时通过 jsDelivr `@latest` 取最新 SemVer 标签，固定 `cv` 时 Gitea 与 CDN 都走对应 tag。当前标签 `0.0.2` 指向提交 `46a8f28`；`0.0.0`、`0.0.1` 为历史版本。

## 3. 代码文件职责与数据流

### 3.1 页面和交互

- `index.html`：提供顶部工具栏、题目列表、分页、筛选抽屉、弹窗和本地脚本引用；图片查看器由模块动态创建，不再包含旧灯箱 DOM。页面内联 `VER` 用于资源查询参数和 `_v` 地址刷新。
- `style.css`：方格纸背景、公式装饰、圆角卡片、抽屉/弹窗、分页和滚动条、浅色/深色主题、自包含字体声明；旧灯箱样式已移除。没有引用本地 `data/` 或 `images/`。
- `app.js`：仅 5 行启动入口，调用 `window.ZBBankRuntime.start()`；`js/app/bank-runtime.js` 负责运行时装配以及尚在其中的数据加载、筛选/状态、渲染和事件编排。题库功能模块还包括 `bank-select.js`（自定义下拉筛选）、`bank-card-render.js`（卡片/笔记/评论渲染）、`bank-card-actions.js`（卡片动作、导入导出、外观设置）等；模块由 `index.html` 在 `app.js` 前加载。
- `js/app/content.js`：无 DOM 的内容模块 `window.ZBContent`。负责 CDN 排序回退、普通 450ms / 低配 1500ms 并行兜底间隔、240 秒尝试超时、流式 JSON 解析与字节进度 tracking、IndexedDB 优先且 Cache Storage 兜底的持久缓存读写/清单版本提交、`clearAllCaches`、`assetUrl/fallbackUrls`，并导出供笔记使用的 `checkIndexedDBUsable`。
- `js/markdown.js`：题库与 AI 页面共用的纯 Markdown + KaTeX 渲染器（无 DOM 绑定）。题库通过 `ZBMarkdown.create({esc, assetUrl, fallbackUrls, tokens})` 创建，保持普通 `<pre><code>`；AI 页面通过 `ZBMarkdown.create({ codeBlocks: true })` 开启下文所述的语言栏/高亮/复制保存 DOM。未传入时自动使用内置 HTML 转义、原样图片地址和空搜索高亮。提供 `renderMarkdown`、`renderInlineMarkdown`、`markdownPlain`、`texToHtml`、`previewHit`；只做渲染，不参与取数据和业务状态。AI 页实例暴露为 `window.ZBAIMarkdown`，后续消息直接调用它，勿另写 Markdown 解析器。
- Markdown 扩展语法（题库与 AI 共用）：`getMarkdown()` 的 markdown-it 选项为 `html:false, breaks:false, linkify:true, typographer:false`，仍禁用原始 HTML。核心已支持标题、强调、列表、引用、分隔线、代码围栏/缩进代码、链接/图片、GFM 表格（含列对齐）和 `~~删除线~~`；`linkify:true` 会把裸 `https://…` URL 与邮箱自动变成链接（沿用 `link_open` 的 `target="_blank" rel="noopener noreferrer"`），`www.` 不会自动补全。`getMarkdown()` 在存在对应 UMD 全局时依次 `use` 本地插件：`markdownitFootnote`（`[^label]` 引用/定义及 `^[inline note]`）、`markdownitDeflist`（术语换行 `: 定义`）、`markdownitAbbr`（`*[ABBR]: 全称`）、`markdownitMark`（`==高亮==` → `<mark>`）、`markdownitIns`（`++插入++` → `<ins>`）、`markdownitSub`（`~下标~` → `<sub>`）、`markdownitSup`（`^上标^` → `<sup>`）和 `markdownitTaskLists`（`- [ ]` / `- [x]` → `.contains-task-list` + `.task-list-item` + disabled `.task-list-item-checkbox`，只读且 `pointer-events:none`）；插件缺失时跳过但核心渲染不坏。`renderMarkdown` 每篇传入独立 `env.docId`（实例内递增 `mdDocumentSequence`），避免同页多个 AI 回复/题库卡片的脚注 `id="fn-…"`、`fnref` 与回链互相冲突；脚注附带的 `<hr class="footnotes-sep">`、`.footnotes`、`.footnotes-list` 等由插件产生。AI 侧 `agent.css` 和题库 `style.css` 都为任务列表、定义列表、脚注、上下标、mark/ins、缩写与删除线补充了主题化样式；`assistant-body a` 增加 `overflow-wrap:anywhere` 防止自动链接撑宽。`protectMarkdownMath` 只保护代码外数学公式，围栏代码仍完整保留；扩展不能启用原始 HTML。
- `js/app/url-state.js`：`ZBUrlState.read(search)` / `.write(href,state)`，负责 `src/q/cats/years/events/dlo/dhi/elo/ehi/only/sort/size/page` 的编解码；不操作 DOM、不直接写存储。
- `favicon.ico` / `favicon.svg`：网站图标。现选用四个候选中的第 3 案「开卷」：两片青绿色书页从中央书脊向两侧展开，之间留透明细缝；只用 `#1a6b76` 实色与透明底，无动物、数学符号或文字。在 16–18px 仍可识别为打开的书/题库。头部品牌图标为 18px，题目卡片编号前图标为 16px；`favicon.svg` 为 32 视口矢量，`favicon.ico` 由同一矢量栅格化，包含 16/24/32/48/64/128/256 多尺寸透明图层。

### 3.2 第三方库和字体

- `vendor/deepseek-harness/`：DeepSeek Harness（DSH）设计参考的许可证与来源记录。本项目参考其界面设计，`agent.css` 上部有直接取自 DSH 源码的主题 token，但未打包完整 DSH 程序；上游仓库为 `https://github.com/deepseek-ai/deepseek-harness`，核对版本 `0.4.1-alpha.1`（提交 `c66d0951286d8351e85186dc50d660ae2703ba4c`）。`LICENSE` 是上游根目录 MIT 许可证的原文（`Copyright (c) 2026 DeepSeek`），`README.md` 记录来源与核对版本；`css/agent/tokens.css`/`agent.html` 的顶部注释也指向该许可证。MIT 要求保留版权与许可声明，删改 AI 样式或重新取材时不得删掉这两个文件；它与滑条来源 `vendor/dsh-codex-effort-slider/LICENSE` 是分开的许可。
- `vendor/katex/`：KaTeX 0.19.1 的脚本、样式和 60 个本地字体文件，负责公式渲染。公式字体请求相对 `katex.min.css` 解析，全部在代码仓库内。
- `vendor/markdown-it/`：markdown-it 15.1.1 本地脚本，负责题库题干/解析与 AI 回复的 Markdown 渲染。`vendor/markdown-it-plugins/` 保存上节八个扩展的 UMD 浏览器压缩包及各自 LICENSE（`markdown-it-footnote`3.0.3 / deflist2.1.0 / abbr1.0.4 / mark3.0.1 / ins3.0.0 / sub1.0.0 / sup1.0.0 为 MIT，task-lists2.1.1 为 ISC）；`index.html` 与 `agent.html` 都在 markdown-it 之后、`js/markdown.js` 之前加载它们，`package.json` 同步登记依赖，无 CDN 运行时依赖。
- `vendor/highlight.js/`：`@highlightjs/cdn-assets` 11.13.0 的浏览器默认包（BSD-3-Clause，`package.json` 同步登记依赖），随仓库本地加载，不访问 CDN。默认包支持 bash、c、cpp、csharp、css、diff、go、graphql、ini、java、javascript、json、kotlin、less、lua、makefile、markdown、objectivec、perl、php、plaintext、python、python-repl、r、ruby、rust、scss、shell、sql、swift、typescript、vbnet、wasm、xml、yaml 等语言及 js/py/c++/cs/sh/yml 等别名。
- `fonts/`：三个本地 WOFF2，由 `style.css` 与 `css/agent/foundation.css` 各自的 `@font-face` 引用；AI 页同时加载 Noto Sans SC 与 Ubuntu Mono：
  - Noto Sans SC（题库中文界面、标签、标题等；AI 页正文和界面文字使用它，代码与代码块除外）；
  - Noto Serif SC（题库 `.q-body`、`.solution-body` 题目和解析正文）；
  - Ubuntu Mono（题库代码、题号、数据编号，以及 AI 页代码块正文、代码语言栏/按钮、行内代码、上下文 ID 等等宽场景；Latin 字形用 Ubuntu Mono，中文回退到 Noto Sans SC）。
- 字体和第三方库都不依赖外网；只有题库内容和题目配图走 CDN，最后回退 GitHub Raw。

### 3.3 启动和本地预览

```bat
start.bat
:: 或
python serve.py
:: 或
node serve.mjs
```

- 默认地址 `http://127.0.0.1:8123/`；端口占用时尝试 8124–8130。
- `serve.py` / `serve.mjs` 是纯静态本地服务器，不提供上传、评论写入等后端能力；旧的带后端 `server.js` 及其密码门、登录、会话、反馈接口已全部移除。`npm start` 直接运行 `node serve.mjs`。
- 必须通过 HTTP 打开页面，不能直接 `file://` 打开 `index.html`（浏览器会拦截 `fetch`）。
- 也可用任意静态服务器，例如 `python -m http.server 8123`。

### 3.4 页面启动与数据流

```text
index.html / app.js
  │
  ├─ 读取 data/library.json（全库唯一入口）
  │    ├─ groups / categories / name
  │    ├─ volumes[] ──按需读取──> data/volumes/v_*.json ──> 单赛事题目列表
  │    └─ files.* ──按需读取──> 轻量浏览索引 / 搜索索引 / 完整题干解析 / comments.json
  │
  ├─ 单赛事模式：直接用卷里的 desc / sol 渲染题干、解析
  ├─ 全库模式：先载 search_meta 出列表（约472KB），再后台串行加载 search_desc_rich；
  │            输入搜索词才懒加载 search_index；搜解析再加 search_sol；
  │            展开解析或复制解析时按需加载 search_sol_rich
  │
  ├─ 题干 / 解析里的 images/xxx.png ──> 重写为当前 CDN 的绝对地址
  └─ 学习进度/偏好在 localStorage（zhibank_progress_v1）；笔记在 IndexedDB 可用时存 zhibank-notes（否则回退到该键的 notes）；内容缓存在 zhibank-content 的 IDB 与 Cache Storage
```

切换与快取策略：

- 首屏先只加载清单和当前单个赛事并渲染；之后在浏览器空闲时后台预加载 `search_index.json` 与 `search_desc_rich.json`，不阻塞首屏。
- 全库模式不再等两份大文件都完成：`search_index` 一返回就立即生成题目列表；`search_desc_rich` 并行加载，到达后原地把当前页的预览升级为完整 Markdown/公式，不刷新页面、不清掉已展开的解析或笔记。
- 全库索引和完整题干都就绪后，再空闲时按清单顺序检查剩余卷：只有不在持久缓存中的卷才后台预取进内存（设置 Save-Data 时跳过）；已缓存的卷不重复解析进内存，切换时优先从 IndexedDB 结构化副本读取、未命中再回退 Cache Storage。切换过的卷、全库索引、完整题干都会在内存缓存，随后切换不再重复下载。
- 切换来源（全库、来源分类、单个赛事）时不调用 `location.reload`；新数据未到前立刻清空旧列表并显示加载提示条，标题、题量同步更新。全库切换中会立刻显示“正在加载全库索引…”；普通未缓存赛事显示“正在载入…”。
- 网络异常时请求超时/失败的并行兜底见第 5 节；测试环境里首屏约 1–2.5 秒，后台预加载完成后分类/全库切换实测约 30–70ms，缓存过的单赛事约 20–30ms。
- 加载提示超过 2 秒后追加“······预计剩余 XX 秒”，每 0.5 秒刷新。剩余时间按流式读取到的字节进度、目标文件大小和最近约 2 秒的实际下载速度计算；目标大小优先用卷清单的 `size`，全库索引使用对应原始 JSON 字节数。下载速度变化或换用备用 CDN 时会重新估算，最少显示 1 秒。
- 若还没有可用的字节/吞吐样本，不显示猜测秒数：完全没收到数据时为“正在连接…”，已有部分数据但速度样本不足时为“正在估算…”。`ZBContent.estimateLoadingRemaining` 返回 `null` 表示尚无估计。
- 右上角菜单“刷新页面”下方有“清空缓存”：设置本次标签页的内容缓存版本号，清空内存中已载入的清单/索引/卷、IndexedDB 内容仓库和 Cache Storage，然后带时间戳重新加载；重载后的所有内容请求都会附加新的 `_cb` 参数以绕开旧缓存。该操作不清除 `localStorage` 的学习记录、收藏、错题和偏好，也不清 IndexedDB 里的笔记。
- 内容版本菜单：三点菜单“内容版本”显示当前实际版本（`ZBContent.getPinnedVersion()`）及“跟随最新/已固定”状态。不提供固定版本的快捷选项列表；切换特定版本时在输入框填写 SemVer 并点“切换”；“回到最新并跟踪”切回 `cv=latest`。URL 初始没有 `cv` 时默认 `latest`，每次同步都会写入；清除偏好和全部初始化会移除 `cv` 回到默认最新。固定模式加载 `@<指定版本>` 清单与全部资源并跳过后台更新；最新模式可自动检测更高版本并重载。
- 菜单“清空缓存”下方有“清除偏好”：清空 `ST.prefs`（字号、主题、每页题数、来源分组/当前赛事、筛选条件、搜索词、排序、随机数量等），移除 URL 中所有视图状态参数并带时间戳重新加载，回到默认浅色、100% 字号、每页 5 题和清单首个赛事；学习记录、收藏、错题、笔记不受影响。
- “清除偏好”下方另有危险操作“全部初始化”：确认后同时清空 `ST.prefs`、`done/star/wrong/notes` 所有学习记录、全部 `zhibank_` 本地存储、IndexedDB 内容仓库、笔记数据库、Cache Storage 内容缓存和 URL 视图状态，然后带新的 `_t`、`_cb` 重新加载，获取一份洁净的默认状态和内容；不可撤销。清理 IndexedDB 笔记时会等待排队中的笔记保存结束并删除当前记录，再重载。
- 持久缓存（IndexedDB 优先 + Cache Storage 后备）：`js/app/content.js` 使用随机探测库代码 `checkIndexedDBUsable` 试开并清理探测库，`open` 超时、被阻止或抛错均算不可用。可用时把清单、卷、搜索索引、完整题干、评论等按逻辑相对路径保存到 IndexedDB `zhibank-content` / 对象仓库 `files`，记录为 `{generation,savedAt,data}`；`generation = 版本 + '|' + 清单指纹`，来自当前 `localStorage.zhibank_content_cache_meta`。`cacheGet` 先读 IDB 的结构化对象，未命中再读 Cache Storage；旧 Cache Storage 命中会回填 IDB。`cachePut` 同时写 Cache Storage `zhibank-content-v1` 与 IDB，任一失败仍可使用另一份，IDB 写失败不向页面抛错。启动时清单优先走缓存并从 IDB 恢复首屏，再后台网络校验最新清单；对比缓存指纹和 jsDelivr `x-jsd-version` 响应头，若内容/版本变化，`commitManifest` 的 `deleteOwnCache` 同时清空 Cache Storage 与 IDB 内容仓库、提交新元数据并自动 `location.reload()`，旧代际记录不会混用；网络失败时继续使用 IDB/Cache Storage（删除 Cache Storage 后只靠 IDB 也能离线打开）。`hasCached` 先查 Cache Storage 再查 generation 匹配的 IDB；`clearAllCaches` 清除 meta、Cache Storage 与 IDB `files`，不清 `zhibank-notes` 笔记库。首次无任何缓存时才走网络清单；缓存元数据在 `localStorage.zhibank_content_cache_meta`，不包含个人学习记录。

## 4. 内容仓库数据结构

### 4.1 `data/library.json` 全库入口

页面启动先读取它，再按它给出的路径读取其余资源。代码中不保存题库清单、年份或赛事列表。

顶层字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `schema` | string | `"zhibank-library"` |
| `schemaVersion` | number | 当前为 `1` |
| `name` | string | 题库显示名称，当前为 `数之谜题库` |
| `description` | string | 结构说明文字，可选 |
| `updatedAt` | string | 最近更新日期，当前 `2026-12-19` |
| `files` | object | 搜索/评论资源路径表 |
| `groups` | array | 来源分组：`{id,label}`；`id` 供卷的 `group` 引用 |
| `categories` | array | 板块标签数组 |
| `total` | number | 清单标称总题数，当前 `9646`；页面实际汇总 `volumes[].count` |
| `volumes` | array | 73 个题库卷的清单对象数组 |

当前 `files` 字段：

```json
{
  "searchIndex": "search_index.json",
  "searchDesc": "search_desc_rich.json",
  "searchSol": "search_sol.json",
  "searchSolRich": "search_sol_rich.json",
  "comments": "comments.json"
}
```

- `searchIndex`、`searchDesc`、`searchSol`、`searchSolRich` 必填；`searchMeta` 可选但强烈建议登记（缺失时前端回退完整 `searchIndex`，首次全库更慢）；`comments` 可选。
- `files` 的值、`volumes[].file` 均相对于 `data/library.json` 所在目录（即 `data/`）；也可以写绝对 URL。
- 当前 `groups`：`联赛到IMO`、`其他国内赛事`、`国外赛事`；`categories`：代数、几何、数论、组合、一试、预赛、未分类。
- 增删分组、分类或赛事时，直接改此文件即可，不用改 JS。

`volumes[]` 的字段（当前 73 项）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 赛事 id，必须唯一，如 `"1051"` |
| `name` | string | 赛事/来源显示名，如 `"高中联赛预赛"` |
| `file` | string | 卷文件相对路径，如 `"volumes/v_1051.json"` |
| `count` | number | 题量，应等于卷内 `questions.length`；页面用于题量汇总 |
| `years` | number | 该卷年份数量（展示用） |
| `size` | number | 卷文件大小（展示用），可随文件更新 |
| `group` | string | 必须对应 `groups[].id` |
| `stage` | string | 可选阶段标签，如 `预赛`、`一试`、`二试`、`CMO`、`CTST`、`IMO` |
| `order` | number | 显示顺序，越小越靠前；生成器也按它排序 |

示例：

```json
{
  "id": "1051",
  "name": "高中联赛预赛",
  "file": "volumes/v_1051.json",
  "count": 1172,
  "years": 88,
  "size": 646068,
  "group": "联赛到IMO",
  "stage": "预赛",
  "order": 0
}
```

### 4.2 卷文件 `data/volumes/v_*.json`

每个卷文件是一个独立赛事/来源的题库，顶层结构：

```json
{
  "volume": "高中联赛预赛",
  "years": ["2026江苏", "2026北京", "..."],
  "questions": [
    {
      "qid": "00011",
      "n": 11,
      "y": "2026江苏",
      "d": 2.3,
      "e": 2.4,
      "desc": "设函数\\(f(x)\\)的**定义域**为\\(\\mathbb{R}\\)，且...",
      "sol": "## 答案\n\n\\(2\\)\n\n## 解析\n\n取\\(x=y=0\\)得...",
      "has": true,
      "v": "高中联赛预赛",
      "cat": "代数"
    }
  ]
}
```

卷字段：

- `volume`：卷显示名，与清单 `name` 对应。
- `years`：年份/场次标签数组，用于筛选下拉；例如 `1986(1届)`、`2026江苏`。
- `questions`：题目数组。

题目字段（当前 9646 道题全部包含以下 10 个字段）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `qid` | string | 全局唯一五位题号，当前从 `00001` 到 `09646`；用于评论挂接、跳号、导出/复制识别 |
| `n` | number | 题目在该年份/来源内的序号，如第 11 题 |
| `y` | string | 年份/场次标签，如 `"2026江苏"` |
| `d` | number | 难度，页面按 7 分制显示（数据范围 0–7） |
| `e` | number | 优雅度，页面按 5 分制显示（数据范围 0–5） |
| `desc` | string | 题干原始 Markdown + LaTeX；可含加粗关键词、图片、公式 |
| `sol` | string | 解析原始 Markdown + LaTeX；用 `## 答案`、`## 解析` 等 H2 分段；无解析时为空字符串 |
| `has` | boolean | 是否标记有解析；页面过滤“有解析”和跳号用它 |
| `v` | string | 所属卷显示名（冗余字段，便于全库展示） |
| `cat` | string | 板块，来自清单 `categories` 或“未分类” |

数据约定与当前瑕疵：

- `desc` / `sol` 的公式使用 `\(...\)` 行内公式和 `\[...\]` 行间公式；复制时必须保留这些反斜杠标记。
- 题干关键词加粗在原始 `desc` 中已经是 Markdown 的 `**关键词**`，与 `search_desc_rich.json` 一致；公式内部不加粗。
- 空解析 `sol: ""` 共 3312 题，非空解析 6334 题；`has: true` 共 6334 题，已与解析实际是否有内容完全一致。
- `qid = "02098"` 原先把 `has` 标为 `true` 但 `sol` 为空；已只把该题的解析标记改为 `false`，没有补写或添加任何解析内容，`sol` 仍为空字符串。
- 所有题目字段当前都有键；空字符串表示内容缺失，不是键缺失。

### 4.3 全库浏览、搜索与完整内容索引

全库索引文件的行号/数组下标必须互相对齐：同一道题在 `search_meta`、`search_index`、`search_desc_rich`、`search_sol`、`search_sol_rich` 的 `q` 数组中使用同一个下标。全库结果对象里的 `_gi` 就是这个下标。

#### `data/search_meta.json`（全库轻量浏览索引）

```json
{"built":"2026-12-22 21:57","count":9646,"vols":{"1051":"高中联赛预赛"},"q":[["1002","2025(41届)",1,2.3,2.9,0,"代数","01789"]]}
```

- 9646 行，每行 8 元：`[卷id, y, n, d, e, has(0/1), cat, qid]`；不含题干文本，原始 JSON 约 472KB，仅约 search_index 的 16%。
- `library.json.files.searchMeta` 可选登记（新版本内容仓库已登记）；旧清单没有此键时前端自动回退完整 `search_index`。
- 全库首屏只先加载它；完整题干 `search_desc_rich` 在其完成后才开始加载，期间卡片先显示元数据与“题干加载中…”，题干到达后原地替换为完整公式。
- 只有在用户输入搜索词、需要匹配题干内容时才按需加载完整 `search_index`；纯浏览、筛选、排序、翻页不需要它。

#### `data/search_index.json`

```json
{
  "built": "2026-11-28 20:59",
  "count": 9646,
  "vols": {"1051": "高中联赛预赛", "1002": "中国数学奥林匹克"},
  "q": [
    ["1002", "2025(41届)", 1, 2.3, 2.9, 0, "题干纯文本...", "代数", "01789"]
  ]
}
```

- `q` 有 9646 行，每行是 9 元数组。

| 下标 | 含义 | 来源 |
|---:|---|---|
| 0 | 赛事/卷 id | `volumes[].id` |
| 1 | 年份/场次 `y` | question.y |
| 2 | 题内序号 `n` | question.n |
| 3 | 难度 `d` | question.d |
| 4 | 优雅度 `e` | question.e |
| 5 | 是否有解析 | `1` / `0`，来自 `has` |
| 6 | 题干纯文本 | `desc` 转纯文本，供搜索/预览 |
| 7 | 板块 | question.cat |
| 8 | 五位 qid | question.qid |

- `vols` 是卷 id → 卷名的映射；`count` 是行数；`built` 是生成时间字符串。
- 这是含题干纯文本的全库搜索索引，不含完整 Markdown；纯浏览首屏优先使用更小的 `search_meta`，搜索时才加载本文件。

#### `data/search_desc_rich.json`

```json
{"built":"2026-11-28 20:59","q":["原始题干 Markdown ...", "..."]}
```

- `q` 长度 9646，每个元素是对应题目的完整原始 `desc`（含公式标记）。
- 全库模式渲染完整题干、复制题目 Markdown 时读取它。

#### `data/search_sol.json`

```json
{"q":["解析纯文本 ...", ""]}
```

- `q` 长度 9646，每个元素是 `sol` 的纯文本版（保留 TeX 命令文本，移除 Markdown 标记）。
- 只在开启“搜解析”并做全库搜索时加载；不用于渲染或复制 Markdown。
- 该文件当前没有 `built` 字段；空解析对应空字符串。

#### `data/search_sol_rich.json`

```json
{"built":"2026-11-28 20:59","q":["原始解析 Markdown ...", ""]}
```

- `q` 长度 9646，每个元素是完整原始 `sol`。
- 全库模式展开解析、复制解析 Markdown 时懒加载并取此原始值。

对齐与排序注意：

- 各索引必须一起生成、一起提交（`search_meta`、`search_index`、`search_desc_rich`、`search_sol`、`search_sol_rich`）；不要只改其中一个的题数或顺序。
- 生成器按 `volumes[].order` 排序输出（所有索引一起按同一顺序）。当前线上索引保留了历史排序（首行是 `v_1002` 的 `01789`），各份仍彼此对齐；运行生成器后首行会变为清单顺序的 `v_1051 / 00001`，页面不依赖固定顺序。
- 生成器 `tools/build_search_indexes.py` 会直接取卷中的 `desc`、`sol` 作为两份富文本；纯文本索引由 Markdown/LaTeX 转换得到。默认自动使用同级 `miaoxintechnology-szmtk-content/data/`，也可 `--data-dir` 指定；支持 `--dry-run`、`--out-dir`。
- 生成后若某卷 `count` 与 `questions.length` 不一致，或 `qid` 重复，脚本打印 `WARN` 但不自动改 `library.json`。增删题后应同步 `count`、`years`、`size` 等清单字段。

### 4.4 `data/comments.json` 评论数据（只读转载）

当前是空容器，`threads` 为空；以后从上游转载数据生成时只需改此文件，不改代码。结构示例：

```json
{
  "schema": "zhibank-comments",
  "schemaVersion": 1,
  "generatedAt": null,
  "source": { "platform": "shuzhimi-mini", "name": "数之谜小程序" },
  "sync": { "provider": "shuzhimi-mini", "cursor": null, "updatedAt": null },
  "threads": {
    "00002": {
      "repost": {
        "title": "2026江苏卷第2题：三角最值",
        "url": "https://example.com/shuzhimi/post/123",
        "repostedAt": "2026-12-18T10:00:00+08:00",
        "source": { "platform": "shuzhimi-mini", "name": "数之谜小程序" }
      },
      "comments": [
        {
          "id": "szm-1001",
          "parentId": null,
          "author": { "id": "u1", "name": "林同学" },
          "content": "这题的关键是先把面积条件转成正切关系。",
          "createdAt": "2026-12-18T10:05:00+08:00",
          "updatedAt": "2026-12-18T10:05:00+08:00",
          "status": "visible",
          "stats": { "likes": 12 },
          "source": { "platform": "shuzhimi-mini", "name": "数之谜小程序" }
        },
        {
          "id": "szm-1002",
          "parentId": "szm-1001",
          "author": { "id": "u2", "name": "周老师" },
          "content": "补充：也可以边化角后用余弦定理。",
          "createdAt": "2026-12-18T10:10:00+08:00"
        }
      ]
    }
  }
}
```

- 顶层：`schema`、`schemaVersion`、`generatedAt`、`source`、`sync`、`threads`。
- `threads` 的键是题目五位 `qid`；每项可含 `repost` 元数据和 `comments` 数组。`repost` 用于评论面板顶部“转载自 …”来源条与外链。
- 评论字段：`id`（全局唯一）、`parentId`（`null` 为主评论，否则指向父评论 id；找不到父级时按顶层显示）、`author{id,name}`、`content`、`contentType`、`createdAt`、`updatedAt`、`edited`、`status`、`stats.likes`、`source`。
- 只展示 `status` 为 `visible` 的评论；缺失或 `deleted` / `hidden` 不显示。`content` 当前按纯文本换行显示，`contentType` 预留。
- `sync.provider` / `sync.cursor` / `sync.updatedAt` 为上游增量同步预留；`source.platform` 当前为 `shuzhimi-mini`。
- 评论只读：无本机发表、回复、编辑、删除；不写入 `localStorage`，不参与个人记录导出导入。

### 4.5 `images/*.png` 题目配图

- 共 3758 张，文件名为内容哈希式 PNG（如 `f2447195f59fad288d2f.png`）。
- 题目/解析 Markdown 中用相对路径引用，例如 `![配图](images/xxx.png)`；图片文件不在 `library.json` 中单独登记。
- 页面渲染时把 `images/...` 按当前内容 CDN 重写为绝对地址；主 CDN 图片加载失败时按 CDN 顺序切换。复制原始 Markdown 不会把图片路径重写成 CDN，仍保留 `images/xxx.png`。
- 更新题目配图时把文件放进 `images/`，并确保 Markdown 引用名一致；不要重命名已被引用的文件，除非同步改题目数据。

## 5. 内容 CDN、请求回退和发布

`js/app/content.js` 顶部配置：

```js
var CONTENT_REPO = 'miaoxintechnology/miaoxintechnology-szmtk-content';
var CONTENT_REF = 'latest';
var GITEA_API_RAW_BASE = 'https://git.miaoxintechnology.com/api/v1/repos/' + CONTENT_REPO + '/raw/';
var GITEA_RAW_MAIN_REF = 'main';
var GITEA_RAW_MAIN_BASE = GITEA_API_RAW_BASE + '?ref=' + GITEA_RAW_MAIN_REF;
var GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/' + CONTENT_REPO + '/';
var GITHUB_RAW_MAIN_REF = 'main';
var CONTENT_BASES = [
  GITEA_RAW_MAIN_BASE,
  'https://fastly.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
  'https://quantil.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
  'https://gcore.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
  'https://testingcf.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
  'https://cdn.jsdmirror.com/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
  'https://cdn.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
  GITHUB_RAW_BASE + GITHUB_RAW_MAIN_REF + '/'
];
```

- 第一源是 Gitea API raw（用户 2027-01-02 最新要求）：`GITEA_API_RAW_BASE` 为 `https://git.miaoxintechnology.com/api/v1/repos/miaoxintechnology/miaoxintechnology-szmtk-content/raw/`，文件相对路径接在其后，分支/标签用查询参数 `?ref=main` 或 `?ref=<SemVer>`；`contentUrl(base,rel)` 负责把路径放到 `/raw/` 与 `?ref=` 之间，之后 `withContentVersion` 继续追加 `v=`/`_cb`。网页 `/raw/branch/...`、`/raw/tag/...` 当前没有 `Access-Control-Allow-Origin`，不可改回；API raw 的 `main`、标签和图片实测均为 `200` 且 `access-control-allow-origin: *`。其余七个源的原顺序不变：`fastly` → `quantil` → `gcore` → `testingcf` → `cdn.jsdmirror.com` → `cdn.jsdelivr.net` → `raw.githubusercontent.com`。前五个来自 2026-12-20 的实测（fastly/quantil/gcore/testingcf 各 100/100，cdn.jsdmirror.com 99/100 有一次 HTTP 421）；`cdn.jsdelivr.net` 按用户要求在这五个之后、GitHub Raw 之前，GitHub Raw 永远最后。
- JSON 请求：先启动 Gitea API raw，原有六个 CDN 与 GitHub Raw 的优先级不变；请求成功就把该域名记为当前内容源。单个 URL 的尝试超时为 240 秒；普通设备每 450ms、低配设备（deviceMemory≤2GB / hardwareConcurrency≤2 / Save-Data）每 1500ms 就按顺序并行启动下一个源，全部仍在途时最多八个同时尝试，谁先完成解析谁的结果生效，其余尝试立即中止（所以 Gitea 是第一尝试源，网络更慢时既有 CDN 仍可能抢先，这是原并行兜底的预期行为）。`requestJSON` 用 `ReadableStream` 读取并解析 JSON，同时按解压后的字节数报告进度供 ETA 使用。快速报错也同样触发下一个；只有全部八个源都失败才显示“加载失败”。网络请求使用 `cache: 'no-cache'`（优先复用浏览器缓存并校验）；“清空缓存”后的 URL 额外带 `_cb`。jsDelivr 源未定版时用 `@latest`，不改为 `@main`。Gitea API raw 与 GitHub Raw 都不返回 `x-jsd-version`：尚无有效 SemVer 时用 `main`（Gitea `?ref=main`、GitHub `/<repo>/main/`），用户固定 `cv` 或 CDN 返回并确认 SemVer 后改走对应 tag（Gitea `?ref=<tag>`、GitHub `/<repo>/<tag>/`）；未确认版本时版本号保持为空，不误记为 SemVer。`baseIndex` 把 Gitea 的 main/tag 基址都归回第一源，把不同 GitHub Raw ref 归回最后源。
- 图片：主源跟随当前活动的 JSON 内容源（Gitea 可用时为 Gitea API raw，直接 `<img>` 跨域加载不需要 CORS 读取头）；`data-content-fallback` 存储当前源之外的其余七个 CDN/Raw 地址，`error` 事件逐个切换。若当前 JSON 内容源为 Gitea，新渲染图片以 Gitea API raw 为主源，回退顺序为原六个 CDN 再到 GitHub Raw；若 JSON 已回退到某 CDN，Gitea API raw 仍以 `?ref=` 地址参与图片回退。
- 由于 `library.json` 位于 `data/`，清单内索引和卷路径在请求时补 `data/` 前缀；图片相对路径从仓库根补全。Gitea API raw 的图片路径示例：`https://git.miaoxintechnology.com/api/v1/repos/miaoxintechnology/miaoxintechnology-szmtk-content/raw/images/<png文件名>?ref=main`。
- 内容发布标签必须使用 SemVer（例如 `0.0.1`、`0.1.0`、`1.0.0`，不带 `v` 前缀），不要用日期或 `c1/c2`。已有历史标签 `0.0.0`、`0.0.1`，当前 `0.0.2`。jsDelivr 的 `@latest` 解析最新 SemVer 标签；Gitea API raw 默认读 `main` 且不带版本响应头，未确认 SemVer 时不会误标版本，页面固定 `cv=<SemVer>` 时 Gitea 与所有回退源统一走该 tag。jsDelivr 各边缘节点对 `@latest` 更新速度可能不同；后台校验忽略旧版或缺少版本头的降级响应，防止混用版本。
- 更新流程：在内容仓库改数据 → 在代码仓库运行 `python tools/build_search_indexes.py` 生成全部索引 → 提交并推送内容仓库 `main` → 创建并推送新的 SemVer 标签 → Gitea 可用时触发的是 API raw 的 `main`（完成 commit 后立即可见），Gitea 不可用时回退 jsDelivr `@latest` 并取最新标签；`library.json` 等数据变更不需要改前端代码。

## 6. 前端关键行为与约定

- 题库前端版本：`index.html` 内联 `VER`、`js/app/bank-runtime.js` 的 `VER`、`package.json` 的 version 同步为当前 SemVer；题库资源 URL 带 `?v=...`，修改版本也会触发页面自身 `_v` 刷新。只改题库（不含 AI）不改 AI 版本；涉及两端共用模块（如 `js/markdown.js`）时按实际影响同步递增两边版本。
- AI 页面文件（0.0.32）：`agent.html` 只保留骨架与图标 sprite，样式入口为根 `agent.css`（只按顺序导入 `css/agent/` 九个模块：tokens/foundation/layout/conversation/composer/effort-slider/trajectory/feedback/background），实际规则不在根文件。入口 `agent.js` 仅 5 行并调用 `js/agent/ai-app-runtime.js` 的 `start()`；`ai-app-runtime.js` 负责当前运行时装配、共享状态与尚未独立的历史编排。已拆出的工厂模块：`ai-client.js`（ES Module 客户端）、`ai-background.js`、`ai-core-utils.js`（ID/时间/usage/模型档位/偏好）、`ai-history-core.js`、`ai-history-store.js`（IndexedDB/localStorage 持久化）、`ai-trajectory.js`、`ai-transcript-ui.js`（消息渲染/懒加载/分页）、`ai-session-sidebar.js`（会话与工作区操作）、`ai-generation.js`（流式生成/重试/工具循环/停止）、`ai-layout-controls.js`、`ai-message-tools.js`、`ai-turn-lifecycle.js`、`ai-question-ui.js`、`ai-speech.js`、`ai-usage-stats.js`、`ai-effort-slider.js`、`ai-model-picker.js`、`ai-session-export.js`、`ai-bootstrap.js`（表单/浮层/快捷键/主题与历史恢复启动）。除 ES Module 客户端外，模块用 `window.ZBAI*.create(env)` 显式注入依赖；新增文件须在 `agent.html` 用当前 `?v=0.0.32` 加载并同步 README 与 AGENTS。
- 页面结构：顶部工具栏和分页固定，中间 `.paper-wrap` 滚动；宽屏居中最大 1400px；深浅主题；公式背景在弹窗/抽屉/下拉等打开时暂停绘制。题库页左上角 `.brand#brand` 是到 `index.html` 的链接；顶栏 `.brand-target` 的 logo 为 24px；AI 页使用 DSH 风格界面（侧栏品牌行指向 `agent.html`，logo 24px、欢迎区 32px；“数之谜题库AI Agent”，DeepSeek 回复保留鲸鱼头像和 DeepSeek 字样）。欢迎主文案为「从一个问题开始」，已移除「预览版」徽标及其 `.hero-badge` 样式。题库顶部操作区在“筛选”左侧保留“进入AI”按钮。AI 页顶部栏保留当前会话三点菜单、主题切换和“返回题库”；窄屏返回按钮只显示箭头并保留 `aria-label`/`title`。有活动对话时顶部显示对话标题（首条消息生成，最长 28 字，激活中的重命名立即更新，刷新后保留），欢迎页显示“新会话”。AI 侧栏只保留新会话、工作区和会话列表；欢迎页的工作区选择器是真按钮，支持点击、上下键和 Escape。已移除标准模式、搜索、打开右侧边栏、更多操作、统计页签、更多会话视图、演示会话、添加附件、完全权限、开始录音和 `1214`。
- AI 对话接入：`agent.html` 只调用本地 `js/agent/ai-client.js` 的 `openAIChatStream`（OpenAI 兼容 `/openai/v1/chat/completions`，不调用 Anthropic 格式）；真实代理只接受 `https://szm.miaoxintechnology.com` Origin。请求固定 `max_tokens: 393216` 与 `stream_options.include_usage: true`。模型选择器是 DSH 风格两级菜单：根菜单只有“模型”行和带 Codex 式滑条的“思考强度”，模型列表直接显示完整选项（搜索框、清空、关键词筛选和无结果状态已删除）、`DeepSeek API` 分组、两个名称选项和选中勾；只显示请求 ID `deepseek-flash` / `deepseek-v4-pro`，不显示 `1214`。滑条为 `Off / Low / High / Max` 四档，滑条下方没有等级文字按钮；支持指针拖动吸附、方向键、Home/End；视觉与交互改编自 `dsh-codex-effort-slider` 2.0.7（MIT，`vendor/dsh-codex-effort-slider/LICENSE`），保留白旋钮、蓝紫渐变与星尘，思考强度区域和模型按钮不加紫色描边/彩环。`Off` 发送 `thinking.type="disabled"` 且省略 `reasoning_effort`；其余三档发 `thinking.type="enabled"` 与对应 `reasoning_effort`。首轮或模型/思考强度变化时，把实际配置按 DSH 形状写为 `request/header{header:{config:{provider:'deepseek-official',model,maxTokens:393216,reasoningEffort},tools:[…]},reason:'initial'|'change'}` 并随写 `request/context{provider:'deepseek-official',model,contextWindow}`；配置未变则沿用最近的 header，不重复写。最前面真正注入 `system`（`buildAiSystemPrompt(requestConfig.model)` 把 `AI_SYSTEM_PROMPT_TEMPLATE` 中的 `<模型名>` 换为当前模型的显示名：`deepseek-flash`→`DeepSeek-V4.1-Flash`、`deepseek-v4-pro`→`DeepSeek-V4-Pro`；模板为“你是数之谜题库AI Agent，一位乐于助人、可靠的通用 AI Agent。名称中的“数之谜题库”只是产品名称，不是任务范围；不要因此把用户默认当成正在做题，也不要把所有输入都理解成需要解答的题目。你可以进行开放对话，也可以处理问答、解释、分析、写作、翻译、编程、规划、学习辅助及其他日常或专业任务。请先理解用户真正想完成的目标；只有用户明确要求解题或索要答案时，才采用解题式回答。若任务目标或关键约束不清且会影响结果，先用 ask_user_question 工具提出简明问题；否则直接推进。当前驱动你的模型为<模型名>。请使用与用户相同的语言回答，输出Markdown，公式使用LaTeX。你可以调用工具提升回答质量并完成任务。”。仅首次或提示词与上一条持久化系统提示不同时写一份 DSH 形状的 `system/message`，所以切换模型后的下一次发送会追加系统提示词更新），随后是历史 user/成功 assistant、成对的 assistant tool_calls 与 `role:'tool'` 结果、上下文注入和本轮输入；请求始终带 `tools` 工具声明；不把 reasoning、错误或纯 UI 的 question-answer 气泡发给模型。流式 `onReasoningDelta`/`onTextDelta` 的完整思考与正文在成功时一起写入同一 `assistant/message.message.content`（先 reasoning 块后 text 块）；`reasoningMs`、`decodeMs` 收入 `timing`；usage 按 DSH 的 disjoint 口径归一后放在事件 data 顶层；`finishReason` 写结构化 `{kind}` 对象；最终失败尝试写非表层 `assistant/attempt`（同一 content/message 块结构，只保留已流出的内容，无 usage；重试中间的失败不写 attempt），最终失败原因的 `turn/end.reason.error` 保留完整 DSH `LlmFailure`（message、任意字符串 code，以及可选 status/providerRetryAfterMs/requestId/traceId/offloadImages；code 不限于 DSH 内置值，可含本页自定义 EMPTY_RESPONSE/UNKNOWN）。新 system message 的 `source.sections` 只声明本页唯一 active section `zhibank:system-prompt`；新 user message 的 source 记录 `rpcId` 和可用时的 `clientTimeZone`。成功 assistant 的 `message.source.replayState` 保存从 `openAIChatStream` 返回的响应级 OpenAI 元数据 `{response:{id?,object?,created?,model?,system_fingerprint?,finish_reason?}}`（有哪些才存哪些）；当前客户端没有原生按块重放 payload，因此不写可选 `blocks`。逐 chunk 的原始 `stream` 明确不保存，是本次对齐唯一保留的空间优化省略项。
- AI 请求超时与防静默无响应（0.0.15）：`js/agent/ai-client.js` 中 token 签发等待上限为 `TOKEN_TIMEOUT_MS=30000`，响应头等待 `RESPONSE_TIMEOUT_MS=120000`，流式无新数据 `STREAM_IDLE_TIMEOUT_MS=120000`，收到 `finish_reason` 后的尾包宽限 `STREAM_FINISH_GRACE_MS=1500`。`proxyRequest` 用 `AbortController` 把外部停止 `signal` 与响应头计时器联动：计时器到点归为可重试 `TIMEOUT`，用户主动 abort 仍是 `ABORTED`；token 签发也单独计时，超时拒绝 `TIMEOUT` 并清掉 `refreshInFlight`。`parseSSE(body,onChunk,options)` 每次 `reader.read()` 重置 idle timer；普通等待超时抛 `TIMEOUT`，收到 finish_reason 后只等 usage/[DONE] 的短宽限，宽限是自 finish_reason 起的绝对期限（SSE 心跳/注释行不能给它续命），宽限到就正常收尾并取消 reader，不会因代理漏发 `[DONE]` 或保持连接而无限挂起。只有 reasoning 没有可见正文或工具调用时仍抛 `EMPTY_RESPONSE`，由既有重试逻辑处理，不能静默当成功。`agent.js` 每次首次尝试显示“正在等待模型响应…”，首个 reasoning/text delta 到来就清除；超时、空响应、重试等继续按既有规则保存失败/显示错误。单测用 `handlers.idleTimeoutMs/finishGraceMs` 小值及临时缩短 `setTimeout` 覆盖流中停住、响应头挂起、token 挂起；真实请求仍用上列生产超时值，不对真实付费接口测试。
- AI 停止生成：生成中 `.composer-trailing` 暂时隐藏 `#sendBtn`，显示同尺寸 `#stopBtn`（蓝色圆形、`#i-stop` 方块、`aria-label`/`title="停止生成"`），空闲时反向切换；输入框保留。点击后把当前 `turn.stopRequested` 置真、把停止按钮改为禁用“正在停止生成…”，并 `AbortController.abort()`；`openAIChatStream` 的 `handlers.signal` 同时传给 `proxyRequest`，所以尚未返回、正在读 SSE、以及重试退避等待都能被立刻中断。`onReasoningDelta`/`onTextDelta` 与成功回调在停止后拒绝晚到数据，`waitForTurnDelay` 以 abort 事件唤醒；取消不是错误、不触发重试、不显示 `.turn-error`。停止时如果已有可见思考或正文，写 `assistant/message{message:{content:[已流出的 reasoning/text 前缀]},interrupted:true,timing?,usage?,message.source.replayState?}`，不写 `finishReason`；如果一段可见内容都没有，写空的非表层 `assistant/attempt`，随后 `step/end{turn,step:1}` 与 `turn/end{turn,reason:{kind:'aborted',reason:{kind:'user'}}}`。停止后 `#sendBtn` 恢复可用，再发送可正常完成；下一轮会带上已停止回答的可见正文作为历史 assistant 内容，但不带 reasoning。只支持停止当前活动生成；停止按钮不新增模型步骤，正常完成、失败和取消的统计都仍以 `step/start` 为准。
- AI 代码块（语言栏 / 语法高亮 / 复制 / 保存 / 代码字体）：`agent.html` 在 `markdown-it` 之前加载 `vendor/highlight.js/highlight.min.js?v=11.13.0`；`agent.js` 创建 AI 专用渲染器 `ZBMarkdown.create({ codeBlocks: true })`，题库的 `app.js` 实例不开启该选项，保持原渲染。`js/markdown.js` 覆写 markdown-it 的 `fence` 与缩进 `code_block`：语言标签取围栏 `info` 的第一个 token，**按原文保留大小写**（如 `JavaScript` 不改为大写、`python` 不改写，也绝不将其替换成 highlight.js 返回的语言名），CSS 明确 `text-transform:none`；无语言时仅显示默认 `text`。语言 token 写入 `.md-code-block[data-code-language]` 并显示于 `.md-code-language`，查高亮时用小写/别名解析（`hljs.getLanguage(lookup)`，找到后 `hljs.highlight(code,{language:lookup,ignoreIllegals:true})`），未知语言或未加语言标签的块只做 HTML 转义、不误用自动识别；`plaintext` 等同样安全转义。高亮 token 颜色用 `body` / `html[data-theme="dark"] body` 的 `--md-code-*` 变量，从 GitHub 风格明暗色板映射 keyword/title/constant/string/built-in/comment/name/bullet/addition/deletion 等 `.hljs-*` 类，高亮结果只改变显示，复制/保存仍读取 `<code>` 的 `textContent` 原文。`protectMarkdownMath` 在扫描 `$…$` / `\\(…\\)` 前跳过整段围栏代码（含 ``` 与 ~~~，按 CommonMark 的字符与长度闭合），因此代码里的 `$x$`、`$a + b$`、`\\(not math\\)`、HTML 尖括号和反引号不会变成 KaTeX 占位符，复制/保存与显示都保持原文。
- 代码块 DOM 是 `.md-code-block > .md-code-bar + pre > code.hljs`：语言栏左侧 `.md-code-language`，右侧始终可见的 `.md-code-action[data-code-action="copy"]`（`#i-copy`、文字“复制”）和 `.md-code-action[data-code-action="save"]`（`#i-download`、文字“保存”），均有 `type=button`、`aria-label`/`title`（复制代码/保存代码）、`:focus-visible` 蓝色焦点环，不依赖悬停才出现；`pre` 自身 `overflow-x:auto`、`code{white-space:pre}` 保留空白并横向滚动，390px 无页面级横溢出。文档级点击委托 `[data-code-action]` 处理流式重渲染后的按钮。复制调用既有 `writeClipboardText(getCodeBlockText(block))`：从高亮后的 `code.textContent` 取回原文并只去掉 Markdown 围栏带来的一个末尾换行，成功后按钮变“已复制”+ 对勾，1.6 秒恢复，失败沿用降级复制并 Toast“复制失败，请重试”。保存用 `Blob([text + 末尾换行],{type:'text/plain;charset=utf-8'})` 和 `<a download>` 下载，文件名 `zhibank-code-<YYYYMMDD-HHmmss>.<扩展名>`；扩展名按**原语言 token 的小写查询** `CODE_BLOCK_EXTENSIONS` 映射（javascript/js→js、typescript/ts→ts、python/py→py、bash/shell→sh、cpp/c++→cpp、csharp/cs→cs、json→json、html/xml→html/xml、css/scss/less、sql、yaml/yml、markdown/md→md、powershell→ps1、未知/无语言→txt 等），成功后按钮“已保存”+ 对勾并 Toast“代码已保存”。代码字体不是正文黑体：`agent.css` 增加 `@font-face` 加载 `fonts/ubuntu-mono-latin-400-normal.woff2`，顶部 `--dsh-font-family-code-default` 把 `Ubuntu Mono` 放在首位、中文回退 Noto Sans SC，并删除文件末尾曾把 `--dsh-font-family-code-default` / `--ds-font-family-code` 覆盖为 Noto Sans SC 的规则；`.md-code-block` 正文、`.md-code-bar`（语言标签和按钮）都使用 `var(--ds-font-family-code)`，代码 12.5px/1.8，`document.fonts.check('12.5px "Ubuntu Mono"')` 已验证为真实加载。
- AI 朗读 / 语音合成（DeepSeek TTS，不再使用浏览器 Web Speech）：依据官方 [语音合成指南](https://api-docs.deepseek.com/zh-cn/guides/tts/)、[TTS API](https://api-docs.deepseek.com/zh-cn/api/tts/) 与项目交接的代理文档 `AI前端核心代码/AGENTS.md` 第7节。代理没有 WebSocket TTS，因此只用文档授权的整段 HTTP：前端 `deepseekTTS(params,{signal,extraHeaders})` → `deepseekToolRequest('tts')` → `POST https://api.dpsk.miaoxintechnology.com/tools/tts` → 代理转发 `https://api.deepseek.com/v1/tools/tts`，Bearer 是 `proxyRequest` 取得的短时 ai-proxy JWT，上游 Key 由 Worker 注入。`js/agent/ai-client.js` 的 `proxyRequest`/`deepseekToolRequest`/`deepseekTTS` 均新增可选 `signal`（不影响旧调用），用于取消在途请求。官方整段参数：`text` 必填、非空、最多 10,000 计费字符（汉字2，其余1）且 JSON 体≤64KiB，`voice_id` 默认 `stella`（海星女声，另一音色 `tide` 男声），`format` 为 `wav`/`pcm`（默认wav），`filter_markdown` 默认true。实际浏览器实现显式使用 `voice_id:'stella'`、`format:'pcm'`、`filter_markdown:false`，因为先把渲染后的回答提取成纯文本，避免双重处理；PCM 是 24kHz、16bit有符号、单声道。代理实测 `Content-Type: audio/pcm; rate=24000; encoding=signed-integer; bits=16; channels=1`、chunked 无 Content-Length；错误为 JSON（400 no readable/Content Exists Risk、text exceeds 10000、429、503、504 等）。`synthesizeSpeechAudio` 逐段 `await client.deepseekTTS(...)`，先检查 Content-Type 必须以 `audio/pcm` 开头（HTTP200 的 JSON 也解析 `error.message` 抛错），再 `arrayBuffer()`；零字节或奇数字节视为不完整/中途断流失败；流在读取中网络断开时 `arrayBuffer()` 拒绝，整次朗读失败，绝不播放或缓存半段。`buildSpeechWav` 将各段 PCM 拼成一个带 44 字节 RIFF/WAVE 头的 Blob（PCM=1、mono、24000Hz、byteRate48000、blockAlign2、bits16，RIFF/data size取总字节），交给 `new Audio(objectURL)` 播放。
- AI 朗读交互：`assistantSpeechText(element,message)` 从 `.assistant-body` 的文本节点提取纯文本，跳过 `.md-code-bar`（语言/复制/保存等 UI 文案）、`.footnote-backref`、`button/script/style`、`.katex` 及停止标记 `.assistant-stopped`，块级元素换行、`pre` 保留代码正文、`img` 取 alt；所以标题/强调/列表/引用/表格/脚注/代码正文可读，Markdown 符号、复制保存按钮文字、脚注回箭与 KaTeX 重复标记不会朗读。`splitTextForSpeech` 按保守计费长度（所有非 ASCII 字符记2、ASCII记1）确保每段≤10,000；优先在靠近段尾的换行/句末标点或空白处切分，无合适位置才硬切，绝不丢字。一次合成可能多次调用 `/tools/tts`，全部成功后才合并并播放；取消/任何一段失败则整次丢弃。按钮 `data-action="read-aloud"`（`#i-volume`）不再依赖 `speechSynthesis`/`SpeechSynthesisUtterance`：`speechSupported` 改为检查 Audio/Blob/fetch/URL.createObjectURL；状态用 `.message-action.is-loading`（呼吸动画、`aria-label="正在合成语音，点击取消"`）与 `.is-reading`（`aria-label="停止朗读"`）。点击加载中的同一按钮调用 `AbortController.abort()` 中止 fetch 并复位；播放中点击暂停并释放 objectURL；说完自然 ended 复位；启动另一条朗读会先停掉上一条；`showWelcome`/`renderConversation` 也会停止。成功合成后的 WAV Blob 进入按 `voice_id + '\n' + 纯文本` 为键的内存 LRU（最多4条且总量≤32MB；仅32MB以内缓存），再次点同一回答直接重放不重复计费，Audio 播放出错时只移除该缓存项。`speechErrorMessage` 将 400 Content Exists Risk 映射为“朗读内容未通过内容审核”、No readable text 为“没有可朗读的内容”、429/503/504/401/403/断流为清晰中文提示；音频播放失败另 Toast“朗读播放失败，请重试”。实际短连接参考音频经代理生成（PCM 190080字节/约3.96秒），浏览器回归用真实 Audio 解码播放由 PCM 封装的 WAV 并验证 ended、暂停、缓存与取消。
- AI 请求重试（按 DSH normal mode 源码）：`AI_RETRY_MAX_RETRIES=5` 表示首次请求之外最多再试 5 次，**总 HTTP 请求上限为 6 次**；只重试 `EMPTY_RESPONSE`、`INVALID_TOOL_ARGUMENTS`、`RATE_LIMIT`、`SERVER`、`TIMEOUT`、`TRANSPORT`。退避为 `min(500ms × 2^(min(retry-1,1024)), 10000ms)`，再乘 `1−0.1+0.2×Math.random()`（即每轮 ±10% 抖动），最终仍夹到 10 秒；`Retry-After` 支持 `retry-after-ms`、秒数和 HTTP 日期，合法的正数 provider delay 若 ≤10 秒则完全替代本轮本地退避，若 >10 秒则按 DSH normal mode 不重试并直接呈现原错误；上游非 2xx 的 429/rate_limit、≥500/api_error/overloaded 等由 `js/agent/ai-client.js` 的结构化 `ModelRequestError` 标记，网络 `fetch` 中断为 `TRANSPORT`/`TIMEOUT`/`ABORTED`，空流（无正文且无工具调用）为 `EMPTY_RESPONSE`，非法工具 JSON 参数为 `INVALID_TOOL_ARGUMENTS`，400/401/402/403 等非重试类别保留自身 code。真正开始请求前先写 `llm/retry`，再等待，等待结束且确认仍是当前轮后写 `llm/retry-started` 并把计时起点重置为本次尝试开始；共享 `retryId`、`turn`、当前 `step` 号（工具后的 step 2 也按真实编号写入，不在 `llm/retry*` 硬编码 1）、`provider='deepseek-official'`、`mode='normal'`、`policyKey='normal'`、`retry`、`maxRetries=5`、`delayMs`、`failure{message,code,status?,providerRetryAfterMs?,requestId?,traceId?,offloadImages?}`。失败的诊断信息按 DSH 完整 `LlmFailure` 归一：message 必填、code 保留任意非空字符串（包括数之谜 AI 自己的 `EMPTY_RESPONSE`、`UNKNOWN`），可用时保留 status/providerRetryAfterMs/requestId/traceId/offloadImages；重试失败与最终轮失败的 `turn/end.reason.error` 共用这套结构，不把它限制为 DSH 原版错误码。等待/重试期间 `.turn-retry-status[role=status][aria-live=polite]` 显示“请求失败（CODE），450ms/1.8秒后重试（n/5）…”；`resetAssistantAttempt` 清空失败尝试的半截正文、思考、思考状态与推理面板，只有成功结果才写正式 `assistant/message`；重试全部发生在同一个打开的 step 内；重试耗尽才走最终失败，写一个非表层 `assistant/attempt`（同一 `message.content` 块数组保存已流出的部分思考/正文、timing 与结构化 finishReason，无 usage）、`step/end`，再写带完整 `LlmFailure` 的 `turn/end.reason.error`（含自定义 code 与可用状态/重试延迟等）。若在重试等待中点停止生成，`AbortController` 会立刻唤醒计时并直接以 `aborted/user` 结案，不再写 `llm/retry-started`、不发下一次请求，也不显示错误；保留此前已经写下的 `llm/retry` 事实。切到别的会话或产生新请求会使旧 `turn.generation` 失效，旧请求的等待结束、delta 或失败回调不会继续追加记录。
- 模型与思考强度选择（DSH log-only 事件与上下文通知）：`applyModelSelection(modelId)` 只在有活动会话且模型 ID 确实变化时追加 `model/selection{provider:'deepseek-official',model:下一个模型,reasoningEffort:当前强度}`；`applyReasoningEffort(effortId)` 在活动会话中思考强度实际变化时也追加同形事件（provider 为 `deepseek-official`、当前模型、新强度），保存历史并更新会话列表/时间，若正处轨迹视图则重绘。切换模型不再追加自创的 `.model-switch-step`、`model-switch` 消息、独立自定义切换提示事件或任何“切换模型 A→B”横幅。下一次真正发送时，先根据 `conversation.events` 中找到的上一条 `request/header` 与本次 `requestConfig` 比较 provider/model：若不同，在真人 `user/message` 之后、本轮 `request/header` 之前写一条表层 `user/message` 上下文注入，`content:[{type:'text',text:'[model changed: assistant turns above this point were generated by <from>; the session continues with <to>]'}]`，`source:{kind:'model-selection',form:'notice',summary:'<from> → <to>'}`，`surfaceOp:'append'`；同 provider 时 from/to 只用模型 ID，跨 provider 才用 `provider/model`，`summary` 用同一个 `from + ' → ' + to`。首轮没有上一条 header、只改强度、或改来改去最后仍等于上次已发请求路由（A-B-A）都不写；`model/selection` 本身仍只记录选择。notice 是实际发出去的模型上下文（在本轮已有人类输入之后追加一个 role:'user' 的文本），以后每轮请求都从事件投影按原顺序带上已写入的 notice 一次，不重复写，不伪造 system 消息；请求消息仍只写 role/content，不把 source/id 塞给上游。UI 不把 notice 渲染成用户气泡，而是附着在它所属的 assistant 轮过程区中（assistant/失败/停止投影都带 `contextInjections`），作为统一 `.process-injection` 披露行：标题“上下文注入”、source `model-selection`、summary `<from> → <to>`，展开后显示模型可见原文；系统提示词行同时显示 active section 名摘要。每次写 notice 后保存历史，`normalizeV6UserMessage` 保留 `source.form` 与 `source.summary`，重载后不丢。轨迹不再为 `model/selection` 生成“切换模型/切换思考强度”自创行，也不建 syntheticTurn；真正的 notice 作为普通 `user/message` 生成 kind:'context'、tag:'上下文'、title:'上下文注入'，preview 为 `<sourceKind> · <summary>`、detail 为原文；原始/JSON/导出仍是真实事件。历史消息派生不再产生 `model-switch` role。会话搜索也匹配 notice 的 source/summary/content。欢迎页无活动对话时只在内存偏好中更新选择、不写事件；同模型重复选择、同强度重复选择不写入。`llm/retry` 与 `llm/retry-started` 只用于持久化同一 step 内的重试过程，不生成轨迹 row、不增加步数。
- AI 工具调用与 ask_user_question（0.0.18）：唯一工具 schema 的权威来源是工作区 `tk-agent-tool-schema/ask_user_question.json`；`agent.js` 内嵌同名 `ASK_USER_QUESTION_SCHEMA` 必须与它深度一致（中文 description、strict:false、根 additionalProperties 等原样），不要改写为 DSH 的英文 schema。每次聊天请求用 `buildOpenAIToolDeclarations()` 在 `tools` 中发送协议形状 `{type:'function',function:{name,description,parameters,strict}}`；`request/header.header.tools` 保存原始 schema，schema 名单变化也触发新的 `request/header(change)`。当前只实现这个工具，不伪造其他工具或附件事件。`buildRequestHistoryFromMessages` 回放历史时：普通 user 文本原样；每个带 `toolCalls` 的 assistant 生成 `{role:'assistant',content:文本或null,tool_calls:[{id,type:'function',function:{name,arguments}}]}`，随后按调用顺序生成 `{role:'tool',tool_call_id,content}`；`role:'question-answer'` 只是 UI 气泡，不发给模型。
- 工具事件与步骤（DSH 形状）：模型流式响应中的 `delta.tool_calls` 由 `js/agent/ai-client.js` 按 index 累积回完整数组；`agent.js` 的 `startResponse` 在同一步落 `assistant/message`（content blocks 可含 `{type:'tool-call',id,name,arguments}`，finishReason 保留 `tool-calls`），再逐个写 `tool/call{turn,step,callId,name,arguments}`，执行后写表层 `tool/result{turn,step,message:{role:'tool',source:{kind:'tool',callId},toolCallId,content:[{type:'text',text}],isError,id},error?}`，并附 `sourceEventSeqs:[tool/call的seq]`。成功 `isError:false`、`content:[{type:'text',text:'{"answers":[…]}'}]`（紧凑 JSON）；失败 `isError:true`、`error:{name,code}`、文本 `Error: …`。工具调用全部有 result 后 `step/end`，同 turn 再 `step/start{step:2}` 继续模型请求；只有一个 `turn/start`、`turn/end`，中途不重复 `request/header`。`normalizeV6AssistantData` 允许 tool-call 块；`normalizeV6ToolCall`/`normalizeV6ToolResult` 校验并保留字段与 `sourceEventSeqs`，重载后仍能把 assistant 工具调用和结果回放给模型。`AI_MAX_TOOL_STEPS=24` 是防循环上限。
- ask_user_question 拒绝空 `questions`（`UserQuestionError`/`EMPTY_QUESTIONS`）及非法参数（`ToolArgsError`/`INVALID_ARGS`，包括重复 id）；错误结果仍写 tool/call、tool/result 并让下一步模型读取，不弹卡片。校验通过后以阻塞模式等待用户回答（用户给定 schema 没有 timed/timeout，不要加）。成功结果严格为 `{answers:[{id,selected:[…],custom?}]}` 紧凑 JSON；跳过项 `{id,selected:[]}` 且没有 custom。提交的 `selected` 去掉标签末尾的 `(Recommended)`/`(推荐)` 后缀（大小写/全角括号均可）；若去后缀后与另一个原始选项标签相撞则保留原标签。单选题自填文本替换选项；多选题保留已选且可加 custom；`selected` 顺序是推荐预选再追加的顺序。阻塞调用被关闭取消 → `UserQuestionError/ASK_CANCELLED`；被停止信号中止 → `ASK_ABORTED`（均作为错误 tool/result）。
- 提问 UI（DSH 风格）：工具等待时 `.composer-host.is-question-open` 隐藏 `.composer-card`/`.composer-dock`，在 `.question-card-host` 显示 `.question-card`；单题含 eyebrow(header)、h2(question)、选项区与“输入你的答案”文本域，底部有上一题/下一题/页码、跳过、下一题或提交、右上角关闭（`aria-label=放弃整组问题`，取消整组）。单选选项 `role=radio`，多选 `role=checkbox`；推荐标签拆为“推荐”徽标，单选只预选第一项（若带推荐），多选预选所有推荐项；单选点击即选中并自动进下一题，多选切换保留；文本域输入清空单选但保留多选选择，Enter 继续（Shift+Enter 换行，IME 组合态忽略），选项聚焦按 Enter 尝试整批提交。跳过当前题置为跳过并前进（最后一题直接提交整批）；提交时若仍有未答/未跳过题目，会跳回第一道并显示“请先完成这道问题。”。成功提交后写 `assistant/message` tool-call、tool/call、tool/result；在对话流插入右对齐的 `.question-answer-turn` 气泡（标题“问题与回答”，含逐题回答与复制按钮），随后用新 `.assistant-turn` 渲染输出最终答案；中间工具步骤保留过程与“提问”披露行（`#i-question`、等待回答→`N/M 已回答`/已取消/已中断/失败，展开显示问答文本），不显示最终回答 footer，答案气泡独立于过程折叠。取消不加回答气泡。当前阻塞工具仅支持实时页面等待；刷新后保留已写入的工具记录与气泡，但不重新接入被中断的等待。
- AI 过程与完成态（DSH 风格）：主对话按 DSH 的“一个助手、一步，两处呈现”显示：同一个 `assistant/message` 的 reasoning 在过程区单独作为 `.reasoning-row` 思考披露行（展开后只显示思考正文；`.reasoning-body` 是 `color-mix(in srgb, var(--surface-soft) 58%, transparent)` 的半透明底，保留左侧 2px 边线和圆角，不能改回不透明的 `var(--surface-soft)`），text 留在 `.assistant-body` 作为最终回答；两者属于同一个 `.assistant-turn` 和同一个 `step/start`，思考行不是额外助手轮或额外步骤，也不把思考并进回答正文。新请求开始时在同一个助手轮的过程区以同一套披露行显示默认折叠的“系统提示词”（首次或变更时）与“上下文注入”（下一次发送确有 provider/model 路由变化时）：系统提示词行标题沿用“系统提示词/系统提示词更新”，标题后显示 active section 名摘要（当前 `zhibank:system-prompt`）；上下文注入行显示标题“上下文注入”、source `model-selection`、summary `<from> → <to>`，展开后是原模型可见文本。它们是过程内容，和思考一起随 `.assistant-process-detail` 折叠，不是用户气泡或自创的中间分隔条；普通历史上下文仍不单独建事件或行，也不恢复旧的 `context/inject`。系统提示词行与上下文注入行沿用 DSH DisclosureRow 的图标、键盘焦点和展开样式。进行中这些过程行均可见；轮次完成或失败后，`.assistant-process-detail` 自动折叠（其中包含系统提示词、上下文注入、思考按钮/正文及工具提问过程），只保留可点击的 `.turn-process` 用时按钮与最终回答，失败额外保留错误框。含工具的多 step 轮中，工具调用中间步骤的 `.assistant-turn`、过程披露行与 `.question-answer-turn` 气泡保持可见（中间步骤不显示最终回答 footer），只折叠最终文本步骤的详情。该按钮显示“已完成，用时 … 秒”或“处理失败，用时 … 秒”并带上下箭头，`aria-expanded`/`aria-controls` 指向详情，点击整块展开或收起，内部思考仍可独立展开；已结束轮次刷新后默认折叠。停止生成是例外：按 DSH，停止的过程保持展开，摘要只显示“已停止”（不再显示用时），已流出的部分回答在正文末尾保留灰底 `.assistant-stopped`“已停止”标记；没有任何可见内容时也以运行时投影显示空回答的“已停止”，但历史只保存空的 `assistant/attempt`，不伪造 assistant/message。停止状态不使用 `.turn-error`，刷新后仍显示为已停止。实际用时来自带 `timed:true` 的 `turn/start` 与 `turn/end`，旧日志没有计时标记时不臆造。用量按 DSH 的 disjoint 口径归一：`inputTokens` 只存未缓存输入，`cacheReadTokens/cacheWriteTokens` 单列（读取 0 也保留，写入/推理为 0 时省略），`outputTokens` 保留，原始 `totalTokens` 优先保留；v6 升级旧 v5 时从旧含缓存 input 减去缓存读写，老数据不会混口径；回答底部每轮用量弹层、朗读、分支、消息时间保留，无点赞点踩。复制按钮只属于用户消息和每轮最终正式回答，复制原文（最终回答只含正式正文，不含思考）；系统提示词、上下文注入、思考、错误等过程行没有复制，以后工具的中间输出也不放复制。较早消息的操作栏仍在悬停/聚焦时显示。Markdown 复制/导出中，上下文注入以“上下文注入 · sourceKind · summary”（如 `model-selection · deepseek-flash → deepseek-v4-pro`）为加粗标题、原文为正文，进入已有的 `<details>` 过程区，不再伪装成用户引用；这类 system/context 细节不进入正式回答正文。
- AI 过程行展开箭头：思考行 `.reasoning-row`（灯泡图标 + `.reasoning-label` + `#i-chevron-right` 的 `.chevron`）保持原 DOM、尺寸、位置与交互不变。非思考的 `.process-row` 用于“系统提示词/系统提示词更新”和“上下文注入”等统一披露行，不再有自创的单独切换记录行：系统提示词行左侧 `.process-leading` 显示文档图标，上下文注入行显示 context 图标；内容（`.process-title`，以及可选的 `.process-source`、`.process-summary`）之后追加最后一个子元素 `svg.icon.process-chevron`，固定使用 `#i-chevron-right`；`.process-summary` 由 `flex:1 1 auto` 改为 `flex:0 1 auto`，仍可在窄处收缩省略，但不会把箭头推到行尾。`.process-row .process-chevron` 与思考箭头同为 `flex:none;width:13px;height:13px;opacity:.75;transition:transform .14s ease`，并通过 `margin-left:6px`（思考行由 `gap:6px` 提供）紧贴内容右侧；初始朝右、`aria-expanded=true` 时 `rotate(90deg)` 朝下，收起恢复向右，点击整行或箭头均切换 `.process-body` 的 hidden 与 aria-expanded；过程正文首次展开才填充。思考行 `.reasoning-row`/`.reasoning-row .chevron` 的样式规则未作改动。
- AI 输入框下方信息（DSH 风格）：`#composerDock` 只在活动会话已有事件/用量时显示，三组读数为：① 活动用量“N 轮 M 步 · 速度 tok/s”；② 会话 Token 总量与缓存命中率；③ 上下文圆环与“上下文已用 N%”。**步骤口径**：统计步数 = 模型 `step/start` 数 + 工具 `tool/call` 数；每个模型步骤一个，含最终失败的尝试，同一 step 内重试不额外计步；每次工具调用单独计一步，`tool/result` 合并到所属 tool/call 行不重复计步；turn/系统/用户/模型选择/请求配置/非表层记录不算步骤。Composer 的 `getConversationStats.steps` 与轨迹工具栏/轮次摘要共用这个口径。轨迹中每个 assistant 行合并其 reasoning 和 text，并保留该次 `message.content` 的 `tool-call` 块；每个 `tool-call` 是紧随助手的独立工具行，按动作先后显示连续步骤号。工具行的 `inputDetail`（参数）与 `outputDetail`/`resultText`（结果）分开保存，`tool/result` 合并回同一行不重复计步；失败尝试也只有一个助手行，错误是轮次结果而非另一步。服务端 usage 只汇总成功 `assistant/message`。v6 的 TokenUsage 为 disjoint：`inputTokens` 是未缓存输入，和 `cacheReadTokens/cacheWriteTokens` 不重叠；会话总 Token 优先取每条 usage 的 `totalTokens`，缺失时按“未缓存输入+缓存读取+缓存写入+输出”相加；缓存命中率为缓存读取合计÷输入合计（输入合计=未缓存输入+缓存读取+缓存写入；没有缓存读取记录时不臆造，读取为 0 时显示 0%）；每轮用量弹层分别显示“未缓存输入/缓存读取/缓存写入/输出（其中推理）”，不再把 input 当含缓存总量。上下文占用取最近成功回答的本轮总 token（未缓存输入+缓存读写+输出，优先 `totalTokens`）÷对应模型 1M=1048576 窗口，是单次请求占用不是累计。模型用时按各轮实际 turn 用时求和；输出速度用成功回答的 `timing.decodeMs`（首 delta→完成）和 `outputTokens` 计算。三组按钮可打开 role=dialog 的“会话统计”“Token 用量”“上下文已用”弹层。
- AI 会话存储（v6，DSH 风格事件日志）：主存仍为 IndexedDB `zhibank-ai-history` / 对象仓库 `history` / 键 `current`，外层 `{schemaVersion:1,savedAt,history}`，`history` 为可读中文 JSON：`{version:6,savedAt,workspaces:[{id,name,createdAt,collapsed,parentId}],conversations:[{id,workspaceId,title,createdAt,updatedAt,archived,pinned,unread,events}],activeWorkspaceId,activeConversationId,view:{groupBy,orderBy,archivedFilter}}`。事件统一为 `{type,seq,time,data,surfaceOp?}`，为 15 种已验证类型（含工具事件 `tool/call`、`tool/result`）；`system/message`、`user/message`、`assistant/message`、`tool/result` 是表层消息并带 `surfaceOp:'append'`，`assistant/attempt` 是非表层记录。步骤生命周期：`turn/start{turn,timed?}` → `step/start{turn,step}` → 消息/请求记录 → `assistant/message` 或 `assistant/attempt` → `step/end{turn,step}` → `turn/end{turn,reason}`（校验器接受 DSH 标准 `reason.kind`：`completed`/`max-tokens`/`error`/`aborted`/`blocked`/`interrupted`/`forked`）。error 使用完整 DSH `LlmFailure`：`{message,code,status?,providerRetryAfterMs?,requestId?,traceId?,offloadImages?}`；message 必填，code 可为任意非空字符串（包含数之谜 AI 自己的 `EMPTY_RESPONSE`、`UNKNOWN`），其余仅在可用时保存，不编造。`aborted` 必须带 `reason` 取消原因，写入器只写 `{kind:'aborted',reason:{kind:'user'}}`；读取器接受 `user/parent/disposed/hook/legacy`（`hook` 可带非空 reason）。请求记录：`request/header{header:{config:{provider:'deepseek-official',model,maxTokens:393216,reasoningEffort},tools:[…]},reason:'initial'|'change'}` 仅在首轮或模型/强度变化时写（校验器也接受可选 `startsSeries:true`），随后同写 `request/context{provider:'deepseek-official',model,contextWindow}`；模型与强度选择写 `model/selection{provider:'deepseek-official',model,reasoningEffort}`（log-only）。角色消息全部使用 DSH 的 message/content 块形状：`system/message{turn,step,message:{role:'system',content:[{type:'text',text}],source:{kind:'system-prompt',sections:[{name,state,order?,contentIndex?}],complete?,reset?},id}}`，新消息写一个 `state:'active'`、`order:0`、`contentIndex:0` 的 `zhibank:system-prompt` section，校验器也接受 `retired` section 和 `complete/reset` 标志；`user/message` 的 data 本身是 `{role:'user',content:[{type:'text',text}],source:{kind,rpcId?,clientTimeZone?,form?,summary?},id,timeKnown?}`，普通真人消息写 `kind:'user'`、生成的 `rpcId` 以及可取得时的 `clientTimeZone`；模型切换上下文注入同样是表层 `user/message`，但 `source` 只写 `{kind:'model-selection',form:'notice',summary:'<from> → <to>'}`（没有 rpcId），`content` 是该段英文模型可见提示，`id` 仍生成；`normalizeV6UserMessage` 必须保留 `form` 和 `summary`，不能把真实 notice 清成普通用户消息。`assistant/message{turn,step,message:{role:'assistant',content:[{type:'reasoning'|'text',text},...],source:{kind:'model',provider:'deepseek-official',model},id},timing?:{reasoningMs?,decodeMs?},finishReason?:{kind,...},usage?,timeKnown?,interrupted?}`。同一模型步骤的思考和输出放在同一个 `assistant/message.message.content` 数组里（先 `reasoning` 块后正式 `text` 块），不分别落两条历史记录或两个轨迹步骤；usage 在 data 顶层。`finishReason` 是 DSH `FinishReason` 风格对象：常见 `{kind:'stop'}`、`{kind:'max-tokens',maxTokens?}`、`{kind:'tool-calls'}`，`{kind:'aborted'|'error',failure:{...LlmFailure}}` 会保留可选 failure；旧字符串在 UI 投影时按 kind 比较，不改变落盘对象。`usage` 的 `inputTokens` 是未缓存输入，与 `cacheReadTokens`、`cacheWriteTokens` 不重叠，可带 `outputTokens`、`totalTokens`、`reasoningTokens`（总数优先取原始的 totalTokens，缺失才相加）。最终失败或“零可见内容停止”的 `assistant/attempt{turn,step,message?}` 使用同样的 content 块结构保留已流出的部分思考/正文、timing、结构化 finishReason，但无 usage、无 surfaceOp；停止无内容时 `message.content` 为空数组，无 finishReason。用户点停止且有可见前缀时，writer 写 `assistant/message` 并带 `interrupted:true`（surfaceOp append），保留已流出的 reasoning/text 前缀、已有 usage、聚合 timing 和从流式 chunk 已收到的响应级 `replayState`，不写 finishReason；停止后 `step/end`、`turn/end aborted/user`，不是错误。当前页面没有单独的取消按钮快捷键，只支持 `#stopBtn` 停止当前活动生成。`llm/retry{retryId,turn,step,provider:'deepseek-official',mode:'normal',policyKey:'normal',retry,maxRetries,delayMs,failure:{message,code,status?,providerRetryAfterMs?,requestId?,traceId?,offloadImages?}}` 与 `llm/retry-started{retryId,turn,step,retry}` 保留在同一个未结束的 step 内；重试失败和最终 `turn/end.error` 都使用同一个完整 `LlmFailure` 归一函数。原始 `stream`（逐 chunk 文本、增量与 time/dt 时序）明确不保存；`message.source.replayState` 按 DSH 可选 ReplayEnvelope 保存：成功回答或停止时已流出的部分回答的 `response` 只含当前 ai-client 实际返回的响应级适配器元数据（有哪些才存哪些：id/object/created/model/system_fingerprint/finish_reason），不重复正文或 usage；其中 id 是 OpenAI 兼容响应的 id（流式 chunk 的 id），不是凭空补的 provider 请求 ID。当前客户端没有原生按块重放元数据，故不写可选 `blocks`，也不从 stream 伪造。v6 仍不写 `context/inject`、`request/config`、`model/switch` 这些旧自定义事件；普通历史上下文由运行时从之前的 user/assistant 消息派生并随模型请求发送。唯一额外写入的上下文注入是 DSH 模型切换 notice（见上文模型选择段）：它是 source.kind='model-selection'、form='notice'、带 summary 的 user/message，既进入模型请求历史也进入过程披露显示，原始/JSON/导出保留真实事件；不要因为它显示在过程区就发明新的 context 事件或用户气泡。工具能力现已按 DSH 标准实现 `ask_user_question`：`assistant/message` 可在 reasoning/text 后带 `{type:'tool-call',id,name,arguments}` 块，同 `turn/step` 落 `tool/call` 与带 `sourceEventSeqs` 的表层 `tool/result`；所有工具结果写完后同 turn 下一个 step 继续。当前只实现这个工具，其他工具与附件仍未实现。`normalizeConversationEvents` 对 v6 事件白名单和字段严格校验；`messages`、模型名、`reasoningEffort` 等仍是运行时投影，不重复写入日志。
- AI 会话存储选择/迁移（兼容 v1–v5）：页面启动仍以 `checkIndexedDBUsable` 探测可用性，再打开 `zhibank-ai-history` 读 `current`；`extractIndexedDbHistoryRecord` 接受 v1–v6，旧版本 IDB 记录会被读取、升级并回写为 v6。没有 IDB 记录时从 `localStorage` 按 v6 → v5 → v4 → v3（`ZB3:` lz-string 压缩）→ v2 → v1 顺序找可用历史。当前 `normalizeConversationEvents` 只严格接受 v6；v5 先由冻结的 `normalizeConversationEventsV5` 读取，再经 `upgradeV5EventsToV6` 转换；v2–v4 先用旧结构校验器 `normalizeLegacyConversationEvents` 解析，v1 先用 `migrateLegacyConversationEvents` 把逐条 messages 转为旧事件，再统一经 `upgradeLegacyConversationEvents` 升级到 v5 形状并继续 `upgradeV5EventsToV6`。v1–v5 共用升级链会补齐 turn 内 `step/start`/`step/end`、`request/config` 汇总为只在首次/变更时写出的 `request/header` + `request/context`、旧 `context/inject` 丢弃、`model/switch` 转 `model/selection`、旧 system/user 转 DSH message 块并生成稳定 legacy id、旧 assistant 的扁平 `content` 与 `reasoning` 合并进同一 `message.content` 数组、旧 timing 字段收入 `timing`、usage 留顶层、旧 `llm/retry` 补 provider/policyKey。v5 → v6 则把旧 provider `deepseek` 映射成 `deepseek-official`，把旧含缓存的 `inputTokens` 减去 cacheRead/cacheWrite 成 disjoint 未缓存输入并按 `totalTokens=inputInclusive+output` 补总量，把旧字符串 `finishReason`（`stop`/`length`/`max_tokens`/`tool_calls` 等）转成 `{kind}` 对象，为旧 system source 补 `zhibank:system-prompt` active sections，并保留 attempt 部分内容、usage、时间与错误信息；旧 v5 的校验口径不再原地修改。旧键 `zhibank_ai_history_v5/v4/v3/v2/v1` 只在 v6 成功写入（IDB 或回退 local）后清理；已有 v6 重载不会重复迁移。此后 `saveHistoryState` 的快照均为 v6，旧 `zhibank_ai_history_v3` 的 lz-string 仍由 `vendor/lz-string` 解码。
- AI 会话存储回退/合并：IndexedDB 不可用（探测失败、业务库打开/读取失败）时读写回退到 `localStorage[zhibank_ai_history_v6]`；IDB 某次写入失败时也会把当前完整 v6 历史写入该本地键。下一次 IDB 可用且同时存在业务记录和 local 当前 v6（或旧版 fallback v5/v4）时，比较 local 顶层 `savedAt` 与 IDB 外层 `savedAt`：local 更新则优先使用并补写回 IDB，成功后清理本地源；local 是旧副本则忽略并清理，以 IDB 为准。因此旧版 localStorage 记录无 `savedAt` 时不会反向覆盖新 IDB；从无 IDB 环境回到有 IDB 环境不会丢回退期间的历史，且任意旧版本都会在升级后写为 v6。异步启动期间完成前不渲染会话列表/当前对话，原有列宽与主题初始化不受影响。
- 轨迹视图（按 DSH `ui-trajectory` 设计）：只保留“对话/轨迹”两个会话页签。轨迹把同一个 `assistant/message`（或最终 `assistant/attempt`）的 reasoning 和 text 合并为一条记录：列表类型标签为“助手”，带实际步骤号，预览优先显示输出，时间线只有一条模型条；选择后同一“助手”检查器内先展示“思考”，再展示“输出”。不能拆成独立的“思考”和“输出”两条轨迹记录或两个步骤。这与主对话的“思考过程行 + 回答正文”两处呈现不同，但都来自同一个 assistant。`interrupted` 的 assistant 仍是一条“助手”记录，摘要指标加“已停止”，检查器概览也有状态“已停止”；轮次结束原因 aborted 的状态标签为“已停止”。轨迹顶部是紧凑工具栏（轮次折叠、`实际时间`切换、轨迹搜索），与约47px高的三泳道时间线一起包在 `.trajectory-sticky-head`（position:sticky; top:0; z-index:6；半透明 var(--tj-glass) .66 + 10px backdrop blur）里；滚动 `.conversation-scroll` 时只有其下的 `.trajectory-load-more` 与 `.trajectory-stage` 步骤日志移动，桌面检查器 sticky top 92px 位于固定区下方。标签固定为“输入 / 模型 / 工具”（system/context/user→输入，assistant/error/model 切换→模型，tool→工具）。三条泳道共用一条时间轴：所有可见过程按事件顺序各自占一个横轴区段，同一时刻只有一条泳道有色块，色条全局首尾相接、不重叠。等宽模式每段宽 `100/n%`；`实际时间`模式以 assistant/tool 的 `durationMs`（现有 timing 或 tool call→result 耗时）为权重，按顺序累计分配整条宽度，不再按 `event.time` 绝对坐标摆放，不使用 `min-width`、`barGap`、同刻错层或尾部夹取；无耗时或过短过程锁到极小可见份额（合计最多总宽 45%），余下份额在较长过程间按权重重新分配，所以不消失也不留缝。色条为方角且无 CSS `min-width`，`data-trajectory-timeline-mode/lane/kind/duration-ms/stack` 保留模式、泳道、时长与零叠层，点击色条仍选中并聚焦对应步骤。轮次竖线已移除。实际时间偏好由 `zhibank_ai_preferences_v1.trajectoryUseActualTime` 持久化并在刷新后恢复；`coreUtils` 在 `historyCore` 之前装配，传给它的 `isHistoryObject` 必须是本地的即时实现，不能前向引用稍后才赋值的 `historyCore.isHistoryObject`，否则读取偏好的异常会被 catch 吞掉而全部回到默认值。下方 `.trajectory-ledger` 是连续的两列 `table.trajectory-table`（不是卡片）：一列紧凑彩色类型标签 + 步骤号，另一列单行内容摘要（搜索命中用 `<mark>` 高亮）；每轮第一行左上贴“第 N 轮”小按钮（`aria-expanded`，点击可把整轮折成含状态/用时/步数/模型/用量的一行摘要，工具栏可全部收起/展开）；行 `tabIndex=0`、`aria-selected`、Enter/空格选择。选择记录后右侧显示 sticky 检查器（≤1120px 底部固定浮层；≤760px 改为占满可用高度的模态底部抽屉，带遮罩、固定头部/五页签、独立滚动面板和始终可见的关闭按钮；遮罩 `.trajectory-inspector-shield` 必须挂在 `.app` 内并与卡片共享层叠上下文，不能挂到 body——`.app` 自带 z-index:1，body 遮罩会盖住 z-index:74 的详情卡片，手机端点卡片任何位置都会被遮罩截获并关闭。回归需用真实坐标点按确认卡片、五页签、JSON 分支、滚动可操作且点外部仍能关闭），固定五个页签“概览 / 内容 / 用量 / 原始 / JSON”。概览展示轮次、步骤、耗时、用量等事实并渲染内容预览；`内容` 对 assistant 的 reasoning/text 走共享 Markdown 渲染，其它记录显示精确原文 `<pre>`。提问 UI 对齐当前安装 DSH 0.4.0-alpha.1：题卡可收起（标题条仍显示当前题干）、长题干/长选项说明可展开、带选项的自定义答案是与选项同构的内联行、无选项是独立描边文本块、textarea 用隐藏 mirror 自动增高至最多 6 行；单选整行高亮、多选只显示复选框选中态；已答气泡不显示可见标签，采用 `dl/dt/dd`、无边框 DSH 气泡和始终可见的时间/复制操作。`原始` 显示**未渲染纯文本**：assistant 按持久化 `message.content` 块的顺序，用 `.trajectory-inspector-raw-text` 的 `<pre>` 分别显示“未渲染纯文本 · 思考”和“未渲染纯文本 · 输出”，保留 Markdown 标记、代码围栏、空格和字面 HTML，不创建标题/粗体/链接等 DOM；用户、系统、工具、错误等记录显示未渲染原文。`JSON` 是数之谜 AI 专用的持久化事件树：保留“持久化原始事件 · JSON”标签以及 `trajectoryRawRecord(row)` 的 `{type,seq,time,data}` 数据（工具调用/结果合并、不增删字段），但改为 `.trajectory-json-tree`（`role=group`、`aria-label="可折叠的 JSON 树"`），不再是一整块 `<pre>`。每个非空 object/array 用 `data-json-kind="object|array"` 的 `.trajectory-json-node` 和 `.trajectory-json-toggle` 呈现，根层默认展开、子对象/数组默认折叠；折叠按钮写入 `aria-expanded` 并关联 `aria-controls` 的子组，折叠后隐藏自己的 `.trajectory-json-children` / `.trajectory-json-closing`，只保留 `{…}` 或 `[…]` 摘要，内部节点可独立折叠；首次展开某分支才创建子节点，大数组/对象每批最多40项并提供“继续加载剩余 N 项/个字段”按钮，再次展开恢复已建的子项和闭合括号。数组索引显示为不加引号的数字，字符串按 `JSON.stringify` 转义，键/字符串/数字/布尔/null 使用代码主题色。点击箭头切换，按钮原生支持 Enter/Space；`ArrowLeft` 折叠、`ArrowRight` 展开、`ArrowUp/ArrowDown` 在可见展开按钮之间移动焦点、Home/End 跳首尾。树 `max-height:300px;overflow:auto` 内滚，390px 窄屏不会造成页级横向溢出；折叠只改本页 DOM 状态，不改事件数据或持久化内容。五页签在 322px 检查器和 390px 底部浮层都不截断，方向键、Home/End 在五页签内循环；Escape/关闭恢复原记录焦点。没有选中记录时不显示检查器（与 DSH 一致）。错误全程红色块：时间线红块、列表红底行+红色左轨+红底白字“错误”标签、失败轮次红色小标签；不随深色主题变紫。透明度：轨迹内原先全不透明或混入不透明底色的表面（`.trajectory-search`、`.trajectory-turn-label`、错误行及其 hover/selected 变体、`.trajectory-tag.is-output`、选中检查器标签页、`.trajectory-inspector-pre` / `.trajectory-inspector-markdown` 代码块、`.trajectory-detail`）均改成 `color-mix(in srgb, color N%, transparent)` 半透明底；检查器面板沿用半透明，≤1120px 浮层保留背景模糊，≤760px 的模态抽屉及遮罩关闭 backdrop-filter 以免文字发虚；时间线色块/错误标签等语义前景仍保留实色与红色块要求。工具泳道、`trajectory-tag.is-tool` 与工具行已用于真实工具事件：每个 tool/call 计一步，同 callId 的 tool/result 合并回该行，不重复计步。 轨迹首屏及刷新按最新尾部渲染一页（`AI_TRAJECTORY_TURN_BATCH`），首屏不全量展开最早轮次；未加载的较早轮次以 `.trajectory-load-more` 放在列表最前，文案“加载更早轨迹（还有 N 轮）”，滚动到上方或点击时补一页并用新增 scrollHeight 补偿 scrollTop 保持正在读的内容不跳。进入/恢复轨迹或生成中新增工具步骤、回答、失败、停止后重绘都要滚到最新底部；已加载的尾部窗口在新增轮次时扩展而不挤掉旧前缀，`showAll`/回到底部仍可展开全部。刷新后必须恢复会话列表（侧栏实时读取 conversations，不能捕获初始空数组）。
- 轨迹助手与工具记录（0.0.26，直接核对 DSH `0.4.1-alpha.1` 提交 `c66d0951286d8351e85186dc50d660ae2703ba4c` 的 `packages/client/ui-trajectory`）：上游 `trajectory-assistant-definition.ts` 以 `turn:step` 聚合 `step/start`、`assistant/live-chunk`、`assistant/message`、`assistant/attempt`、`llm/retry`、`step/end`，最终 `AssistantMessageNode.blocks` 保存完整 `message.content`（reasoning、text、tool-call）。`layout.ts` 的 `expandAssistant` 把 reasoning/text 放在一条 assistant message 记录，同时遍历 blocks 中每个 `tool-call`，在助手后依次生成独立 tool 行，并用 callId 去 `tool/result` 取结果、计耗时；`trajectory-tool-definition.ts` 以持久 `tool/call` 为工具生命周期起点，合并配对结果。`TrajectoryTable.tsx` 的 `MarkdownRecordContent`/`AssistantToolCalls` 在助手内容显示思考、输出及工具名+原始参数的可点击调用项，`SourceBlocks` 保留原始 blocks 顺序；工具检查器另分输入与结果。本应用没有 PTC 嵌套子调用能力，只实现当前 `ask_user_question`/普通工具的同类结构，不伪造 subtool。本地 `ai-trajectory.js` 的 `buildTrajectoryTurns` 将 `row.toolCalls` 存为 `{callId,name,argsRaw}`，assistant message 到达时立即在每个助手行后创建对应工具占位行，`tool/call` 只补正式事件和入参，`tool/result` 按 callId 合并并保存 `outputDetail`/`resultText`/错误 name·code；没有助手块的旧日志仍由 tool/call 建行。工具行预览为“工具名 · 参数原文 → 结果摘要”，助手检查器概览/内容按“思考→输出→工具调用（N）”显示 `.trajectory-assistant-tool-calls` 按钮（含状态，带 `data-trajectory-tool-row-id`），点击选中并聚焦对应工具记录；工具概览/内容分为“输入（参数）”与“结果”，原始页分别展示输入/结果纯文本，助手的原始页保持 reasoning/text/tool-call 原始顺序且不过 Markdown 渲染。搜索需覆盖助手 tools 名/参数与工具输入/结果。
- 轨迹 UI 与 AI CSS 模块（0.0.32）：根 `agent.css` 仅按顺序 `@import url("css/agent/<module>.css?v=0.0.32")`，顺序为 `tokens → foundation → layout → conversation → composer → effort-slider → trajectory → feedback → background`；前八个模块由拆分前 `agent.css` 的连续片段无损迁出，`background.css` 保持原背景分段字节不变（含 `#math-bg`/公式/透明表面覆盖），修改 UI 不触碰该模块和 `ai-background.js`。轨迹页采用原创暖纸手记的克制版（0.0.31 去框、0.0.32 固定顶区与共轴铺满）：`.trajectory-view` 内定义 `--tj-*` 暖纸/陶土橘/鼠尾草/灰蓝变量，浅色暖燕麦纸、深色暖墨棕；所有纸面/面板/内嵌/代码底色必须为 alpha<1 的半透明色（浅色 paper-top .72、paper .58、glass .66、panel .76、inset .40、code .52；移动 panel .88；深色同步），使数学背景透出，不能改成实色。无大标题、无逐行卡片底色/边框/渐变/悬浮阴影：工具栏只有底部细分隔线，搜索框半透明，时间线约47px高、方角色条无最小宽；每个 `tbody.trajectory-turn` 只有底部细分隔线（CSS 转 block/grid 展示，`ai-trajectory.js` 补 ARIA `table/rowgroup/row/cell` 语义），助手主行透明无框，工具行只缩进且无附加底色，工具调用附笺及检查器沿用同一套暖色变量与 `:focus-visible`。桌面检查器 sticky 右栏宽度 332px、`top:92px`、`max-height: clamp(260px, calc(100vh - 420px), 720px)` 保证不被固定顶区遮住或初始被输入区裁切；≤1120px 保持底部浮层，≤760px 保持占满安全区的模态抽屉、遮罩仍在 `.app` 内、面板独立滚动且不使用 backdrop-filter。工具记录检查器标题使用等宽工具名，其他助手/记录标题使用衬线体；五页签、JSON 树、原始块、助手工具调用链接和全部交互保持原样。另修复响应式回归发现的 `repositionOpenPopovers` 旧闭包引用：模块化后改用 `document.getElementById("modelPickerPanel")` 与 `usageUi.getPopover()` 实时判断，再调用已有定位函数，不改变浮层功能。
- AI 对话列宽（按 DSH `ConversationWidthControls`）：活动对话的 `.conversation-shell` 中放左右 `.conversation-width-handle`，共用变量 `--ai-chat-content-width`（CSS 回退 `clamp(680px, 64%, 880px)`，JS 启动/ResizeObserver 时按主列宽写入解析后的像素值）。`.thread` 外宽为内容宽 + 48px（左右各 24px 内边距），`.composer-host` 外宽为内容宽 + 64px（卡片实际宽为内容宽 + 32px）。默认解析为 `max(680, min(主列宽 × 64%, 880))`；数字偏好夹取到 `[640, max(640, 主列宽 - 176)]`。手柄内侧距内容列边缘 24px、最多 10px 宽，两侧均按指针向外位移的 2 倍改变宽度。透明手柄悬停或 dragging 时 `::after` 才显示 2px 中性滚动条色短光条（随 `--ai-width-handle-pointer-y` 上下淡出，使用 `--dsw-alias-scrollbar-bg-l1`，不紫化）；`.composer-host` 用 `position:relative; z-index:1` 压住底栏，footer 区域不是拖拽目标。`beginChatWidthDrag` 使用 pointer capture 并监听窗口 pointermove/up/cancel/blur；只按下不移动或最终 X 回到起点不保存，pointercancel 回滚到已存偏好；仅 pointerup 把夹取后的最终值写入 `aiPreferences.conversationContentWidth`。`publishChatContentWidth` 在无法容纳拖动带 `(主列宽 - 内容宽)/2 - 48 <= 0` 时给手柄加 `data-unavailable` 并隐藏，避免零宽手柄的发光伪元素撑出横向滚动；欢迎页与轨迹视图由 data 属性选择器隐藏手柄。手柄上的非 Ctrl 纵向滚轮转发给 `.conversation-scroll`。390×844 实测无横向溢出。
- AI 对话内容字号（右上角三点菜单，题库同款“字号”步进器）：`AI_FONT_SIZE_MIN=80`、`AI_FONT_SIZE_MAX=500`、`AI_FONT_SIZE_DEFAULT=100`、`AI_FONT_SIZE_STEP=10`；当前 100% 为基线，支持 80%–500%，逐步按钮每次 ±10%，以 1% 为输入单位并四舍五入。顶栏 `.conversation-more-menu` 在“导出会话日志”后加入 `div.conversation-font-row[role=group][aria-label="字号"]`：左侧 `.conversation-font-label` 文字“字号”，右侧 `.ai-font-stepper` 依次 `#aiFontDown.ai-font-step`（“−”，aria/title“缩小字号”）、`#aiFontInput.ai-font-input[type=number][min=80][max=500][step=1]`（aria“字号百分比”，默认100）、`.ai-font-unit`“%”、`#aiFontUp.ai-font-step`（“+”，aria/title“放大字号”）；样式沿用题库的 24px 小方按钮、42px 数字框与百分比单位，菜单保持打开以便连续调整。`publishAiFontSize` 将偏好夹取为 80–500 的整数、同步输入框值并在边界禁用对应按钮；到达 80 时 − 禁用、到达 500 时 + 禁用。`#aiFontDown/#aiFontUp` 的 `mousedown.preventDefault()` 防止点按钮时抢走 `#aiFontInput` 的焦点、让手机键盘收起引起布局跳动；`stepAiFontSize` 从数字框当前显示值（包括尚未 change/失焦的输入）按 ±10 计算，再立即保存，所以输入 130 后直接点 + 得到 140。`change` 与 Enter 应用输入（有限数字四舍五入并夹取，空/非法恢复当前有效值），Escape 还原当前值并失焦，输入内 keydown `stopPropagation` 避免被菜单的上下键/Home/End roving focus 抢走；组合态的判断见下一条软键盘与输入法兼容。100% 时排版与此前完全一致。实际缩放写入 `.app` 的 `--ai-font-scale`（百分比/100）和 `--ai-font-inverse`（100/百分比），`.thread` 使用 `zoom: var(--ai-font-scale)`，`width:100%`，而 `max-width:calc((var(--ai-chat-content-width)+48px)*var(--ai-font-inverse))` 与三向 padding（含 ≤860px/≤480px 媒体查询）用 inverse 抵消缩放，使 80%–500% 下阅读列的外宽与左右留白保持当前 928px/24px 视觉值（未手动设宽度时；500% 实测列宽仍为928px、页面 scrollWidth 不溢出）。该缩放作用于 `.thread` 整个对话内容区（正文、标题、思考/过程行、代码块、消息操作区等），不放大顶栏、侧栏、菜单和输入器。`setAiFontSize` 立即写 `aiPreferences.fontSize` 并 `saveAiPreferences()`，靠近底部时保持贴底、离开尾部时只更新回底按钮，不改写滚动意图；刷新在首次渲染前按偏好恢复，`fontSize` 已加入偏好 schema 默认100。
- AI 移动端软键盘与输入法兼容：手机键盘显隐只改可视高度，`window.resize` 和 `visualViewport.resize/scroll` 只调用 `schedulePopoverReposition` 重新定位仍打开的模型/用量/工作区选择器、会话更多菜单、工作区/会话操作菜单，不关闭它们。`#aiFontDown/#aiFontUp` 的 `mousedown.preventDefault()` 保住 `#aiFontInput` 焦点，`stepAiFontSize` 从输入框当前可见值 ±10 并立即保存；模型浮层内按钮 mousedown 也不抢焦点。模型搜索已整块删除：JS 不再有 `filterModelPickerOptions`/搜索事件/清除/空结果，CSS 不再有 `.model-picker-search*`/`.model-picker-empty`，点“模型”行直接看到全部选项并聚焦当前项。字号/轨迹搜索/会话搜索及菜单快捷键仍用 `isImeComposing(event)` 保护；轨迹搜索组合态不重建输入框，compositionend 后更新并恢复焦点。真实 Edge 390×844 触摸/视口缩短回归：模型列表两个选项都直接可见并保持在可视区，字号130点+得140、焦点与菜单不丢，工作区/轨迹相关弹层也保持打开。
- AI 内容与输入框分层（0.0.15，参照 DSH seat 的分层目标）：活动会话的 `.conversation-scroll` 是独立滚动区，`.composer-host` 是它在 `.conversation-shell` flex 列里的下一个兄弟；不再使用绝对定位悬浮、`::after` 等高占位或 `--ai-composer-height` 测量。正文/过程/轨迹在输入框上沿结束，滚动区域被裁切，因此透明 `.composer-card`（40% surface）下方只透出数学背景，不会透出消息文字，也不会挡住可滚内容。`.back-to-bottom` 仍相对 composer-host 浮在卡片上方。真实 Edge 1280×900 初始与 390×844 移动视口实测 `scrollRect.bottom === composerHost.top`（误差≤1px），最后一条回答在输入区内不可见/不可命中。
- AI 输入框透明度：`.composer-card` 的背景由 `color-mix(in srgb, var(--surface) 76%, transparent)` 调到 54%，现降到 `color-mix(in srgb, var(--surface) 40%, transparent)`，让页面背景公式更明显地透出；不支持 `color-mix` 的旧内核仍由上一行 `var(--dsw-specific-input-major)` 兜底。`.composer-input` 本身仍为 `transparent`，边框、阴影、尺寸及文字/按钮配色不变。实测浅色主题计算背景为 `color(srgb 1 1 1 / 0.4)`、文字 `rgb(15, 17, 21)`，深色为 `color(srgb 0.172549 0.172549 0.180392 / 0.4)`、文字 `rgb(249, 250, 251)`；用 canvas 读回两种主题的卡片 alpha 均为 102/255，textarea 背景为 `rgba(0, 0, 0, 0)`、alpha 为 0，卡片阴影仍存在；不要为“更透”继续降低到影响文字和图标的对比度。
- AI 主界面所有有底色的表面透明化（`0.0.11`）：此前只把 `.main` 降到 `--bg` 22%、`.sidebar` 降到 `--sidebar-bg` 50%（≤860px 为 62%），但内部的用户气泡、代码块、表格等各自铺着实色，数学背景仍被二次遮挡。`agent.css` 末尾“主界面透明表面”段在保留原声明作旧内核兜底后统一覆盖：`.user-bubble` 使用 `var(--bubble) 58%`，`.attachment`/`.attachment-mark` 分别 `var(--surface)`/`var(--surface-soft)` 58%，行内代码 `var(--code-bg) 64%`，代码块 `var(--dsw-alias-markdown-code-block) 58%`，其顶部语言条 `var(--dsw-alias-markdown-code-block-banner) 46%`（叠在代码块58%上，合成仍留出约23%透图），增删行 `var(--md-code-addition-bg)`/`var(--md-code-deletion-bg)` 58%，`.assistant-body mark`、表头 `th`、`.hint-card` 都是各自原色58%。侧栏 `.new-chat` 用 `var(--elevated)` 55%（hover 用 `var(--elevated-hover)` 55%），`.workspace-search` 58%，`.ai-font-input:focus` 48%。浮层 `.view-options-menu`、`.workspace-actions-menu`、`.workspace-picker-menu`、`.model-picker-popover`、`.usage-popover` 统一 `var(--surface) 76%`，后三者的深色主题用 `var(--elevated) 76%`。按钮类 `.send-btn`/hover 用 `--blue`/`--blue-hover` 90%，`.back-to-bottom`/hover 用 floating-fill/hover 76%，`.back-to-bank`/hover 和深色版用各自原色86%（背景和边框都覆盖），`.toast` 用 `var(--toast-bg) 86%`，`.trajectory-tag.is-error` 用 `#c94040` 84%。以上百分比只控制背景填充色强度，不设置元素 `opacity`，所以文字、图标、边框、阴影、圆角和尺寸不变；`.reasoning-body` 原有的58%、`.composer-card` 40% 和各轨迹透明面保持原值，不重复叠加。模型滑条渐变、极小状态点、图表色块、公式图片自身白底和 logo/品牌图标不按背景表面处理，**logo 明确保持原样不改**。真实 Edge 1280×900 浅/深主题以 canvas 读取 28 项表面（24 项新增覆盖 + 既有主区、侧栏、思考正文、输入卡片）和 4 个 hover 态的计算背景 alpha 均与上表一致，元素 opacity 保持1；遍历 `.app` 可见且面积≥4×4、非渐变背景的元素后没有剩余 alpha=1 的表面，截图确认气泡、代码块、表格、提示卡、附件和输入区下的公式可见；临时回归 123 项通过。以后新增有底色的 AI 表面也要在该段补透明覆盖，不能误删原 fallback、把百分比理解为透明度、或改成只让外层透明。
- AI 回到底部（对话与轨迹共用）：`button#backToBottomBtn.back-to-bottom` 位于 composer-host 内、相对卡片上方16px右侧内16px、34×34px、半透明 floating-fill/阴影不变。`updateBackToBottomButton` 在 `main[data-view=chat]` 且 `activeSessionView` 为 `chat` 或 `trajectory`、且距底≥120px 时显示；欢迎页隐藏。滚动/切视图/窗口 resize/`scrollToBottom` 都会更新。聊天点击直接 `scrollTop=scrollHeight`；轨迹点击先把分页状态提到无穷、重绘全部轮次再滚到最终底，按钮到物理底部后隐藏。切进/刷新轨迹时不再把 scrollTop 归零：渲染尾部批次后立即 `scrollToBottom()` 并在下一帧再对齐，随后向上加载较早轮次才保持原阅读锚点。
- AI 条件 sticky 头（思维链/代码块，参照 DSH）：**只有展开的长思维链的“思考”标题行和长代码块的语言栏吸顶；“已完成/处理失败”这一 `.turn-process` 摘要不吸顶**。`.assistant-process` 不再加旧 sticky 类；每个 `.reasoning-disclosure` 包住 `.reasoning-row` 与 `.reasoning-body`，仅在思维链展开（`.reasoning-body` 非 hidden）且 `.reasoning-disclosure` 自身高度严格大于最近滚动视口高度时加 `.is-sticky-long`，由 `.reasoning-disclosure.is-sticky-long > .reasoning-row` 承担 `position:sticky;top:0;z-index:2`（贴顶前保持原透明样式）。`.md-code-block.is-sticky-long > .md-code-bar` 仍为 `position:sticky;top:0;z-index:3`。`refreshStickyDisclosures()` 按各自最近滚动视口测量并清除旧摘要 sticky 状态；渲染、展开、resize/ResizeObserver 后刷新。`updateStickyHeaderStates()` 在滚动时比较头部与自身宿主矩形：思维链头部到视口顶且 `.reasoning-disclosure` 底边还在下方时给 `.reasoning-row` 加 `.is-sticky-active`，贴顶期间用 `--bg`（代码栏用 code-block-banner）遮住下方文字；宿主底边离开视口顶即移除，不能越过思维链去盖后续工具/注入内容。短思维链/短代码块不吸顶。代码块父级 `overflow:visible`，横向滚动在 `pre`；层级代码3/思考2，低于轨迹工具栏4，不遮顶栏与操作按钮。测试覆盖短思维链不吸顶、长思维链从开始到结束的贴顶/解除，以及“已完成”摘要不 sticky。
- AI 全内容懒加载：`renderConversation` 只建最后 `AI_MESSAGE_RENDER_BATCH=20` 条消息，`.thread-load-earlier` 位于线程首部；IntersectionObserver（root=conversationScroll，顶部 rootMargin=600px）或点击触发 `loadEarlierConversationMessages`，新消息插在 loader 后并补偿 scrollHeight 保持阅读位置，滚到最前后移除 loader。持久 assistant 的 `.assistant-body` 先放 `.lazy-content-placeholder` 并设 `data-lazy-markdown="pending"`，只在水合时调用 `assistantMarkdown.renderMarkdown`；IntersectionObserver rootMargin上下720px，`hydrateLazyAssistantBody` 完成后移除标记并恢复 aria-busy；TTS 若遇 pending 先同步水合。水合及实时渲染调 `enhanceLazyMedia` 给 Markdown 图片 `loading=lazy;decoding=async`；表格/`.math-block`/`.q-figure` 由 `content-visibility:auto` 延后屏外布局绘制。reasoning 正文和 `.process-body` 初始为空，首次展开才写入。轨迹默认只建最早 `AI_TRAJECTORY_TURN_BATCH=20` 轮 + 对应时间线，`.trajectory-load-more` 由底部 IntersectionObserver（rootMargin-bottom240px）或点击加载下一批；搜索/折叠/选中仍基于完整可见集合，加载更多后保持滚动位置。详情页签仍按当前选择只建一项；JSON 子节点按展开懒建、每批40个。48轮/96消息真实浏览器回归：初始20消息10轮、4个持久回答延迟、滚到顶分批补全48轮；轨迹初始20轮，逐批补到48；JSON大型95项数组先建40+继续加载55，再补40、最后15。懒加载只省略 DOM， `conversation.events/messages` 及搜索、复制、导出、TTS 数据完整。
- 轨迹页直接发送（0.0.15）：`form.submit` 不再把 `activeSessionView` 强制改回 chat，也不调用 `applyConversationView` 切页；检测 `stayInTrajectory` 后仍写历史并创建 live assistant DOM，但同时以展示上限 `Number.MAX_SAFE_INTEGER` 立即 `renderTrajectoryView(conversation)` 并滚底。请求完成时 `finishTurn` 重绘轨迹，新用户轮与“来自轨迹页的回复”直接出现在轨迹；`main[data-conversation-view=trajectory]`/选中页签保持不变，chat thread 继续隐藏。真实 mock SSE 验证发送后视图未切换、第49轮出现、请求 max_tokens=393216。
- 轨迹透明底：`.trajectory-ledger.trajectory-table-shell` 的基底由 `color-mix(in srgb,var(--surface) 56%,transparent)` 降为 **24% surface / 76% transparent**，旧的 `.trajectory-turn` 卡片底色同步由55%降为24%；`.trajectory-view`、最终态 `.trajectory-timeline`（后置 rule 将早期盒子的底色清为 transparent）、`.trajectory-table` 与 `.trajectory-table .trajectory-row` 均保持透明，使公式/曲线背景能穿过轨迹表底显示。`main` 自身仍为 `color-mix(in srgb,var(--bg) 22%,transparent)`，与24%表面叠加后整体约四成白度，仍保留行文字与边框可读；sticky工具栏和检查器面板的半透明/背景模糊保持原样。
- AI 侧栏宽度（可拖动调整）：`SIDEBAR_WIDTH_MIN=264`、`SIDEBAR_WIDTH_DEFAULT=280`、`SIDEBAR_WIDTH_MAX=520`（在 DSH 参考的 264–420 基础上按用户要求把上限提高到 520px）。`.app` 写 `--ai-sidebar-width`，`.sidebar` 的宽度和 `#sidebarResizeHandle` 的 `left` 共用该变量；拖柄是侧栏右缘 8px 透明命中带（`margin-left:-4px`、`cursor:col-resize`、无永久可见把手），仅在 hover/拖动时显示 2px 中性滚动条色光条，带 `role=separator`、`aria-orientation=vertical`、`aria-valuemin/max/now` 与 `tabindex=0`。`beginSidebarWidthDrag` 只响应主按钮 pointerdown，记录 `startWidth`、起始 `clientX` 和 pointerId，设置 pointer capture、`data-dragging` 与 `body.sidebar-width-resizing`；`moveSidebarWidthDrag` 实时解析 `startWidth + dx` 并夹取到 `[264,520]`，`endSidebarWidthDrag` 仅在 X 确实变化时把夹取后的整数写入 `aiPreferences.sidebarWidth` 并 `saveAiPreferences()`；pointercancel、lostpointercapture、blur 调 `cancelSidebarWidthDrag` 通过 `syncSidebarWidth()` 回滚到已存偏好，仅按下不移动不覆盖已有值。键盘聚焦拖柄：←/→每次 8px、Shift+←/→ 16px、Home=264、End=520，均立即保存并更新 ARIA。`body.sidebar-collapsed` 与 ≤860px 布局隐藏拖柄；`.sidebar` 折叠时宽度归零，偏好保留，重新展开或刷新恢复；展开/收起不产生横向溢出。`readAiPreferences`/`saveAiPreferences` 将非有限、非正或越界的旧值回退/夹取到合法范围。
- AI 偏好与题库外观存储：`localStorage[zhibank_ai_preferences_v1]` 是可读 JSON `{model,reasoningEffort,theme,sidebarCollapsed,sidebarWidth,fontSize,trajectoryUseActualTime,conversationContentWidth}`，分别持久化模型、四档思考强度、AI 深浅主题、桌面侧栏折叠、已保存的桌面侧栏宽度、对话内容字号百分比、轨迹时间线显示方式和对话内容列宽（实际时间偏好 0.0.32 修复：`coreUtils` 早于 `historyCore` 装配，传给 core utils 的 `isHistoryObject` 必须为独立本地判断，不能前向引用稍后才赋值的别名，否则 `readAiPreferences` 的异常被 catch 吞掉，刷新后这些值全部回默认）（数字 px；尚未手动拖动过时为 `null`，自动按主列宽计算）；缺失/非法值回退默认（flash / high / light / false / 280 / 100 / false / null），旧的合法 `sidebarWidth` 若超过 520 则读为 520、低于 264 则读为 264，合法的 `fontSize` 夹取到 80–500 的整数。每次模型/档位/主题/侧栏折叠/时间线切换、侧栏宽度 pointerup 提交或键盘调整、字号步进/输入应用及内容列宽 pointerup 提交时立即保存；刷新后逐项恢复并重新应用主题与侧栏。题库主页自身的字号与主题本来就在 `zhibank_progress_v1.prefs.font/theme` 持久化（连同筛选、排序、每页题数等视图偏好），已用真实浏览器验证深色+120%与恢复浅色+100%两种方向刷新保持，无需另建第二份题库外观偏好。
- AI 顶栏当前会话菜单：主题切换左侧新增 `.conversation-more-btn#conversationMoreBtn`（欢迎页 `display:none`，活动对话和轨迹视图都显示）和 `.conversation-more-menu#conversationMoreMenu`，菜单项顺序固定为“复制会话为 Markdown”（`markdown`）“复制 Session ID”（`copy-id`）“导出会话日志”（`export`），随后隔线是“字号 − [100] % +”步进器，再隔线是红色危险态“删除会话”（`delete`）。菜单 ARIA 为 `aria-haspopup="menu"` + `aria-expanded` + `role="menu"`／`role="menuitem"`；打开时关闭其他弹出层、按触发器右缘定位并在视口内夹取；上下键 / Home / End 循环，Escape 关闭并回焦三点按钮，点击外部或焦点移出关闭；窗口/可视视口尺寸变化（含软键盘弹出/收起）只重新定位、不关闭，见上文“AI 移动端软键盘与输入法兼容”；`setConversationView`/`showWelcome` 也主动关闭。前三项复用现有 `copyConversationId`、`exportConversationLog`，新增 `copyConversationMarkdown` + `formatConversationMarkdown`：参考 DSH `session-log-export/src/markdown.ts` 的可读规则，最新标题作 H1，用户消息按行加 `>` 引用，每轮最后一个非 attempt 的 `assistant/message` 保留原始 Markdown（未闭合围栏自动补齐），较早的 assistant/`assistant/attempt` 与 `tool/call`+`tool/result` 归入 `<details><summary>N previous messages</summary>`，`reasoning`/系统提示词/错误运行时记录不写入；实现 `markdownScan`、`markdownCloseUnfinishedFence`、`markdownFenced`、`markdownEscapeWrapperTagsOutsideFences` 保留代码围栏并转义包装标签；复制走 `writeClipboardText`（Clipboard API 失败降级 `execCommand`），Toast 为“Session 已复制为 Markdown”或“复制失败，请重试”。`copy-id` Toast 为“Session ID 已复制”；`export` 调用 v6 导出，在浏览器生成 `zhibank-ai-session-<session id>.zip` 后单文件下载（包内固定为 `session.v6.json`、`session.v6.jsonl` 与 `tips.txt`），Toast 为“会话日志压缩包已导出”。顶栏新增的 `data-conversation-more-action="delete"` 同样调用 `deleteConversation(chat.activeId)`，删除当前会话后关闭菜单并回到该工作区欢迎页。
- AI 会话行操作：会话行在悬停或键盘聚焦时显示“三点”菜单、归档/取消归档、置顶/取消置顶快捷按钮；归档行不显示置顶和标为未读。“三点”菜单顺序为置顶/取消置顶、重命名、标为未读/标为已读、分叉会话、复制 Session ID、导出会话日志、归档/取消归档，末尾隔线后新增红色“删除会话”，支持上下键、Home、End、Escape 和点外部关闭；重命名使用“重命名会话”输入（trim，空名拒绝，最长 60 字）；未读状态在侧栏以绿色圆点显示，打开会话或发送消息会清除，归档也会清除置顶和未读；置顶会话保存在 `pinned` 并排在所在分组前部（同组内保持当前排序规则），归档行保持不置顶。菜单的“分叉会话”按标题递增规则（` (1)` 及全角括号计数，跳过已占用标题）在本地深拷贝完整 `events` 日志（含 turn/step 边界、content 块中的思考/正文、attempt、错误结束原因、usage 等）生成新会话，插在原会话上方并自动打开，新会话与源会话之后互不影响；回答底部的“在新对话中分支”只复制到该回答所在轮 `turn/end` 为止的前缀日志。复制 Session ID 用 Clipboard API，失败时降级 `execCommand('copy')`，成功/失败分别提示“Session ID 已复制”“复制失败，请重试”。导出会话日志生成并单次下载一个 ZIP 压缩包 `zhibank-ai-session-<session id>.zip`（id 取自 `conversation.id`，不含标题或时间戳；只有 Windows 文件名非法字符替换为 `_`；不再同时触发两个独立下载）。包内固定三个 UTF-8 文件：`session.v6.json` 为 pretty JSON `{format:'zhibank-ai-session-log',version:6,exportedAt,session:{id,title,workspaceId,workspaceName,createdAt,updatedAt},events}`；`session.v6.jsonl` 很像 DSH 的 `session.v4.jsonl`，首行是 `{type:'session',version:6,id,title,createdAt,updatedAt,workspaceId,workspaceName,aiVersion,exportedAt}` 会话头（`aiVersion` 动态取当前 `0.0.32`），之后每行一条完整 v6 事件（事件数据原样、`seq` 连续、surfaceOp 保留），末尾换行；两者 `events` 是未压缩完整日志，可直接阅读或重放（仍不包含明确省略的原始 `stream`）。第三个根目录文件 `tips.txt` 为 UTF-8 无 BOM、无尾随换行的纯文本，内容精确为 `💡提示：本日志是数之谜题库AI Agent会话日志v6，不是标准DSH会话日志，仅形式相似，无法兼容。`（`AI_SESSION_LOG_TIPS`），用于明确告知该日志是数之谜 AI 会话日志 v6、不是标准 DSH 会话日志、仅形式相似且无法兼容；不要修改文案、编码或文件位置。`buildSessionArchive(files, modifiedAt)` 是内置 PKZIP 写入器：条目以 `Uint8Array` 为数据源，UTF-8 文件名，计算 CRC32，每项优先用 `CompressionStream('deflate-raw')` 压缩（不支持时回退 Store，压缩反而变大也用 Store），生成标准本地文件头/中央目录/EOCD 后以 `application/zip` Blob 下载。JSONL 导出仅包含当前已实现的类 DSH 事件，工具扩展按上节预留形状进行。以后图片等二进制附件实现后，直接以 `{name:'attachments/<文件名>',data:Uint8Array}` 加入 `files` 即可进同一压缩包，无需改下载入口或容器格式；当前不生成附件。DSH 桌面端的“在应用中打开”依赖真实文件/应用绑定，本页无文件系统，因此未实现。侧栏工作区可折叠，每个普通工作区行在悬停或键盘聚焦时显示“三点”操作菜单按钮和新建会话加号按钮；“三点”菜单依次为“新建子工作区”“重命名工作区”“归档所有会话”“删除工作区”，新建子工作区为本项目保留的扩展功能，沿用 `parentId` 层级并切到按工作区树显示。“新建会话”会展开并选定该工作区，打开空白会话，首次发送后在此工作区创建对话。“归档所有会话”只归档该工作区自身尚未归档的会话，不递归子工作区，已归档会话保持不动；当前活动会话被归档时清空当前会话并回到欢迎页，菜单在其他工作区仍有未归档会话时保持可用；没有可归档会话时该菜单项禁用。若目标工作区的当前会话正在生成，会拒绝归档且不修改任何会话。删除工作区会把会话移到系统工作区“未分类”，其子工作区上提到被删工作区的父级；“未分类”是 DSH 式系统分组，没有新建会话/三点按钮，不可重命名、删除、归档所有会话或建子级。会话支持归档/取消归档，以及视图选项“分组方式（按工作区/按工作区树/单列表）”“排序方式（最近更新/手动排序）”“筛选会话（隐藏已归档/全部对话/仅显示已归档）”；搜索会话按标题、工作区、id、消息内容及错误文本过滤（空白分隔为多词 AND），已归档会话默认隐藏且不可直接打开。折叠状态、归档状态和视图选项随详细记录持久化。
- 删除会话：侧栏会话三点菜单（归档后隔线）和顶栏当前会话菜单（导出后隔线）末尾都提供 `role="menuitem"`、`.is-danger` 红色、`#i-trash` 垃圾桶图标的“删除会话”，位于菜单最后一项，↑/↓/Home/End 键盘导航自然包含它。两处统一调用 `deleteConversation(id)`：先 `blockWhileBusy()`，生成回答期间拒绝删除并提示“正在生成回答，请先停止生成。”；按目标 id 在当前 `conversations` 查找，确认前不修改任何数据；原生确认框文案为 `删除会话「标题」？删除后无法恢复。`，取消直接返回且会话、活动状态和持久化记录不变。确认后只从 `conversations` 中 `splice` 该会话（其 `events`、归档/置顶状态一并永久移除），不删除所属工作区或其他会话。若删除的是当前活动会话：`chat.generation += 1`、`chat.activeId=null`、`showWelcome()`，清空对话区并回到该工作区欢迎页，顶部标题回到“新会话”；删除非活动会话则当前对话和轨迹完全不变。随后 `saveHistoryState()` 持久化余下完整历史、`renderSessionList()` 刷新列表并 `showToast('已删除会话')`；刷新后已删会话不会恢复，剩余会话仍可正常打开。菜单 `positionSessionActionsMenu`/`positionConversationMoreMenu` 仍会把增高后的菜单夹在视口内。
- 深层工作区显示（逐级保留到深度 17，即第 18 层）：`workspaceTreeIndent(depth,deepStep)` 统一计算层级缩进：`10 + min(depth,4)×12 + max(0,depth−4)×deepStep`。侧栏 `.workspace-title` 用 `deepStep=5`，深度 0→17 的 padding-left 依次为 10、22、34、46、58、63、68、73、78、83、88、93、98、103、108、113、118、123px；选择器 `.workspace-picker-option` 用 `deepStep=6`，0→17 依次 10…136px，均有 `data-workspace-depth`，不再从第 5 级开始并列或截断。`.workspace-picker-menu` 改为 `width:min(380px,100vw−16px)`、`max-height:min(340px,100vh−24px)` 并纵向滚动；`.workspace-picker-option` 改 `min-height:34px;height:auto;padding:6px 8px`，`.workspace-picker-name` 去掉 ellipsis/nowrap，使用 `white-space:normal;overflow:visible;overflow-wrap:anywhere;line-height:1.4` 完整换行；名称还写进 option/title 供悬停查看。侧栏 `.workspace-title > span` 同样 `min-width:0;overflow-wrap:anywhere;line-height:1.45`，标题按钮 `title` 与 ARIA 保留完整名称。欢迎页当前工作区 `.context-trigger` 改可增高的 `align-items:flex-start;min-height:28px;height:auto;padding:4px 7px`，`.context-title` 用 `white-space:normal;overflow:visible;overflow-wrap:anywhere;text-overflow:clip;line-height:20px`，不再 ellipsis；`#workspacePickerBtn.title` 和 `aria-label` 也写全名。
- 深层会话行的缩进单独防止过量：`appendSessionButton(conversation,depth)` 在 `depth>0` 时 `padding-left=workspaceTreeIndent(depth,5)`，与父工作区标题的缩进相同（标题文字还要加上 chevron 图标 13px + gap 5px），不能再叠加旧的 `24+depth×14`；深度 17（第 18 层）因此从旧 262px 降到 123px，标签从父级箭头下方开始。深度 ≥12 的会话按钮加 `.session-deep`，隐藏 `.session-time` 并把 `.session-row > .session` 的右预留从 80px 调到 76px，以便窄侧栏也给会话标题留足空间；默认 280px 及最小 264px 下“你好”均可完整显示，不产生横向溢出。其余深度仍显示相对时间。
- DSH 排队/插话逻辑（已复习，当前未实现）：`input/submission-policy.ts` 的 `resolveSubmitMode` 在 running 时普通 Enter 用 `busyEnter` 偏好（默认 `queue`），Ctrl/Cmd+Enter 取相反模式；`input/editor/view-binding.ts` 在空草稿 Ctrl/Cmd+Enter 时调用 `steerQueue`；`input/hub.ts` 从 inbox `next-turn` 取队列，按 FIFO 逐条 `updateQueue(id, { kind: 'steer' })`，steer 不可用或队列项消失则静默停止，其他错误报一次。当前单次 Chat Completions 没有 Host Turn/Inbox 与工具循环，因此不伪造 queue/steer，生成期间只禁用发送并保留输入草稿；以后接工具时先补 Turn/Inbox 状态机与本地持久化，再按上述规则接入排队、插话与停止。
- 背景动效：canvas 波场曲线振幅约为视口短边的 `4.7%`（窄屏 `4.2%`），次级谐波系数 `0.36`；浮动公式水平位移约 `2–7.2px`、垂直位移约 `4.2–11px`、摆动约 `0.9–1.9°`，速度沿用原值。`prefers-reduced-motion: reduce` 时仍保持静止。
- 题目指标：卡片右上角难度、优雅度各自在数值左侧显示 34px×6px 的圆角进度条（难度按 /7，优雅度按 /5 归一化为百分比；难度填色主题青/紫，优雅度填色暖橙），数值和 `/ 7`、`/ 5` 文本保持不变。
- 图片查看器：全新独立的 `js/app/image-viewer.js` + `image-viewer.css`，不沿用旧灯箱的 DOM、样式或逻辑。点击题目/解析图片打开全屏查看器；支持滚轮/按钮/键盘缩放（5%–1600%，可低于 100%）、拖动平移、双击切换缩放、触控单指拖动与双指捏合、左右键/按钮/缩略图切换、多图计数和缩略图当前项；缩放读数为真实像素比例（100%=原始像素尺寸）。「适应」会等比放大或缩小图片以撑满可用视口区域；「还原」按钮（快捷键 1）回到 100% 原始像素尺寸；「适应」快捷键 0。Esc/关闭按钮/空白处点击关闭，关闭后焦点返回原元素。图片加载失败显示错误提示，移动端适配窄屏。
- 题库入口：`data/library.json` 先载；单赛事模式按需读取 `volumes/v_*.json`；全库模式先加载轻量 `search_meta` 出列表，再串行加载 `search_desc_rich`，只有搜索题干时才加载完整 `search_index`；搜解析再加载 `search_sol`，展开/复制解析懒加载 `search_sol_rich`。
- 全库题干渲染：卡片只从完整 Markdown（`search_desc_rich` 或卷 `desc`）渲染 KaTeX；完整题干未到前显示“题干加载中…”。`search_index` 的题干纯文本只用于搜索匹配，不再作为全库预览直接显示，避免把 `\mathbb` 等 TeX 命令当普通文本短暂/长期显示。
- 复制 Markdown：
  - 单赛事题目取卷 `q.desc`，解析取 `q.sol`；
  - 全库题目取 `search_desc_rich.json` 对应项，解析取 `search_sol_rich.json` 对应项；
  - 全库题干未加载时会按需请求原始 `search_desc_rich`，不会退回纯文本 `search_index`；加载失败会提示复制失败，不静默丢失公式；
  - 复制内容不做渲染、纯文本化、搜索高亮或 CDN 改写；`\(...\)`、`\[...\]` 等公式标记保持原样。Windows 剪贴板可能把 LF 规范成 CRLF，这是系统剪贴板行为；CRLF 还原后与原始 `desc`/`sol` 逐字符一致（已用真实剪贴板在单赛事和全库模式验证）。
- 字体：`style.css` 的 `@font-face` 只引用 `fonts/` 本地文件，默认字重；没有全局文字描边。
- 字号：菜单中可直接输入百分比（整数，失焦或回车生效，Esc 取消），也可用两侧按钮按 10% 步进调整；允许范围 `50%–300%`，默认 `100%`（根字号 16px → 50% 为 8px、300% 为 48px），保存到本机偏好；越界或非数字输入会夹到边界/恢复原值。
- 只读转载：评论、题目内容只能查看；学习记录只在本机。
- URL 视图状态：`src`（`all` / `group:<来源分类>` / 单个卷 id）、`cv`（内容版本：`latest` 跟随最新，或指定 SemVer 固定版本）、`q`、`cats`、`years`、`events`、`dlo/dhi/elo/ehi`、`only`（done/undone/star/wrong/hasSol/searchSol）、`sort`、`size`（每页题数）、`page`。筛选/每页题数变化用 `history.pushState` 写入，初始加载/异步补齐用 `replaceState`；`popstate` 重新应用控件与数据，不整页刷新。复制地址即可让没有本机 `localStorage` 的浏览器还原同一批结果和页码。
- 解析/评论加载暂不显示 ETA；加载主列表（全库索引、搜解析索引、单个赛事卷）才有预计剩余时间。

## 7. 浏览器本地记录结构

`localStorage` 键：`zhibank_progress_v1`。IndexedDB 可用时值为一个不含 `notes` 的 JSON 对象：

```json
{
  "done": { "1051|2026江苏|1": 1 },
  "star": { "1051|2026江苏|1": 1 },
  "wrong": {},
  "prefs": {
    "vol": "1051", "scopeAll": false, "group": "", "q": "",
    "sort": "", "pageSize": 5, "theme": "light", "font": 100,
    "inlineSol": false, "searchSol": false, "randomCount": 10
  }
}
```

- 题目键 `k = 卷id | y | n`；`done`、`star`、`wrong` 的值是标记 `1`。
- 笔记主存（IndexedDB 可用时）：数据库 `zhibank-notes`、对象仓库 `notes`、键 `current`，记录 `{"schemaVersion":1,"savedAt":时间戳,"notes":{"题目键":[{id,text,at,updatedAt}]}}`。`schemaVersion` 当前为 1。`notes[k]` 中每条形如 `{id,text,at,updatedAt}`（时间戳毫秒）；旧版单条字符串由 `normalizeNoteList` 自动迁移为数组；新建、编辑、删除及输入 300ms 自动保存都走原 `save()`，在 IDB 模式下排队异步写入，不阻塞界面。
- 笔记存储选择：启动时 `ZBC.checkIndexedDBUsable`（与题库内容共用 `content.js` 导出的随机库探测代码）通过后，`initNotesStorage` 打开 `zhibank-notes`，读旧值并与当前 localStorage 里的 `notes` 合并。合并按题目键与笔记 `id`，同 id 以 `updatedAt` 较新的为准，本地独有的旧笔记也补入；随后先写回 IDB（合并结果为空也写空记录以验证可写），成功才切换 `notesStorageMode='indexeddb'`，并重写 `zhibank_progress_v1` 去掉 `notes`。在笔记恢复完成前，题库首屏的 `loadLibrary` 会等待 `notesStorageReady`，不会先按空笔记渲染。
- 笔记回退/合并：探测失败、notes DB 打开/读取/首次写入失败时保持 `notesStorageMode='localstorage'`，笔记放回 `zhibank_progress_v1.notes`，其他 `done/star/wrong/prefs` 不变。运行中 IDB 写失败时 `fallbackNotesToLocalStorage` 把当前完整 `ST`（含 notes）同步写回该 localStorage 记录，后续保存继续本地。下次 IDB 可用时按上述规则合并（local 较新的同 id 笔记覆盖 IDB 旧值），写回成功后再去掉本地 `notes`。`save()` 在 IDB 模式始终只把 progress/prefs 写 localStorage，并对笔记做深拷贝后进入 `notesWriteQueue`；回退模式则 localStorage 记录同时包含 `notes`。
- 导入导出与清理：`importRecords` 合并后调用 `save()`，因此新导入笔记也进当前实际存储；个人记录导出仍从内存 `ST.notes` 取完整笔记。`clearRecords` 清空 `ST.notes` 后用队列写回空笔记；“清空缓存”只清内容仓库，不清 `zhibank-notes`。`resetEverything` 会把笔记清空队列排到既有写入之后，再显式删除 `zhibank-notes` 的 `current` 并等待，之后才重载。
- `prefs` 保存最后来源、全库筛选状态、分组/年份/赛事/板块选择、难度与优雅度范围、搜索词、排序、每页数量、主题、字号、是否展开解析、是否搜解析等界面偏好；不同版本会清理不适用字段。
- 个人记录导出 JSON 的 envelope：`{app:"zhibank", version:3, exportedAt: ISO字符串, done, star, wrong, notes}`；导入只合并记录，不删除现有记录。只有笔记可另导出 TXT。`comments.json` 不属于个人记录，不写入、不导入导出。

## 8. 版权

题库内容版权归原站点/学校所有，本项目仅供个人学习交流使用，请勿用于商业用途；如权利人认为内容不宜公开，请联系删除。
