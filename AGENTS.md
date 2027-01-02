# 数之谜题库：给接手 AI 的开发规则

本文件是给接手 `szmtk-dev` 仓库的 AI 编码代理阅读和执行的操作规则，优先级高于一般实现偏好。人类开发者请读[开发与维护说明](miaoxintechnology-szmtk-开发与维护说明.md)；这份说明是事实与维护手册，不是给 AI 的逐条命令。开始修改前先读完本文件，再按需查阅维护说明中的细节。请用中文和用户沟通。


## 提交推送铁律

- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。
- 不要随便提交推送。

## 1. 先看现状，不要覆盖别人的工作

- 开始和结束都用 `git status --short --branch` 检查工作区。这里经常有用户或其他 AI 尚未提交的改动，不要 `reset --hard`、`checkout --` 或顺手重排无关文件。
- 只提交用户明确要求提交的内容；提交前看 `git diff --stat`、`git diff --check`，提交消息沿用简洁中文，例如 `增强 AI 页面代码块、扩展排版与语音朗读`。
- **不要随便提交或推送。** `commit`、`push` 都不是保存进度的手段：没有用户对本轮最终交付的明确授权，就只在本地修改并验证；不要把每个拆分阶段、每个版本递增或每轮检查点单独提交/推送。用户明确要求“最终提交推送”时，也必须等全部任务完成、浏览器回归和文档/版本同步都做完后，只做一次最终提交，再推送这一次（除非用户另有明确的提交/推送授权）。不确定是否已获授权时先问用户。
- **一次完成多个任务时先建立目标。** 用户一次给出多个相互关联的实现、修复或验证项时，开始动手前用 `create_goal` 建立持久目标，在 objective 中写全所有交付项；过程中持续做实际工作并在每轮核对目标，只有全部实现、回归通过并完成要求的文档/版本/交付后才把目标标为完成。单个简单任务不必创建目标；不要用创建目标代替取得明确的提交/推送授权。
- `README.md` 只保留仓库名、内容仓库地址和目录结构，不放功能说明、操作手册或宣传文案。新增/移动根目录文件时只在目录树补一行。
- 详细行为、数据格式、发布流程和维护经验写在本仓库根目录的 `miaoxintechnology-szmtk-开发与维护说明.md`，不要把这些长段落搬回 README。
- 用户只让改题库时不要顺手改 AI 的版本或行为；只让改 AI 时也不要顺手改题库版本。实现范围外但发现的问题，先报告再决定是否改。

## 2. 项目边界

- 纯静态前端，无构建步骤、无后端、无框架。`node serve.mjs`、`python serve.py` 或 `start.bat` 只起本地静态服务器（默认 `http://127.0.0.1:8123/`，端口冲突递增到 8130）。
- 第三方库和字体全部放本地 `vendor/`、`fonts/`，许可证随目录保存；AI 页参考 DeepSeek Harness（DSH）的界面设计，上游 MIT 许可证与来源说明固定保存在 `vendor/deepseek-harness/LICENSE` 和同目录 `README.md`，不能删除或只写口头致谢；不要新增运行时公共 CDN、远程字体或“先 npm install 才能打开”的依赖。`package.json` 主要记录版本/启动脚本，浏览器运行不依赖安装 npm 包。
- 代码仓库是 `miaoxintechnology/szmtk-dev`；题库数据在同级 `miaoxintechnology-szmtk-content` 仓库。不要把题库数据搬进代码仓库。
- `agent.html` 只放页面骨架、图标和脚本加载；`agent.js` 是极简启动入口（只调用 `js/agent/ai-app-runtime.js` 的 `start()`），`agent.css` 是 AI 样式入口（只按顺序 `@import ./css/agent/` 模块，不承载规则），实际样式模块放 `css/agent/`。不要把大段内联脚本/样式塞回 HTML，也不要把已拆出的独立职责重新堆回入口。题库页的 `app.js` / `index.html` 与 AI 页要分开改，除非明确是在改共享模块。
- AI 脚本模块（0.0.22）：`agent.html` 在 `agent.js` 前依次加载 `js/agent/ai-*.js`。`ai-background.js` 是独立数学背景动画；`ai-history-core.js` 是 v1–v6 归一化/迁移/校验/请求投影工厂；`ai-trajectory.js` 持有轨迹状态并负责数据投影、时间线、表格、五页签检查器；`ai-question-ui.js` 负责 `ask_user_question` 校验、题卡、过程行和问答气泡；`ai-speech.js` 负责 TTS/PCM/WAV/缓存；`ai-effort-slider.js` 负责思考强度滑条；`ai-session-export.js` 负责 Markdown/JSONL/ZIP 纯数据生成。 `ai-layout-controls.js` 负责列宽/侧栏/字号控制，`ai-model-picker.js` 负责模型与思考强度菜单，`ai-usage-stats.js` 负责用量/上下文统计与页脚。模块通过 `window.ZBAI*.create(env)` 显式注入 DOM、历史函数、偏好/状态回调，禁止偷依赖外层闭包变量；新增文件要在 `agent.html` 用当前 AI `?v=` 加载并同步 README/维护说明。
- 题库脚本模块（0.10.0）：`index.html` 在 `app.js` 前加载 `js/app/content.js`、`js/markdown.js`、`js/app/url-state.js`、`js/app/image-viewer.js`、`js/app/bank-notes.js`、`js/app/bank-background.js`。题库专用模块统一在 `js/app/`，AI 专用模块统一在 `js/agent/`，两端共用的 `js/markdown.js` 留在 `js/` 根。`app.js` 只做 5 行极简启动（调用 `js/app/bank-runtime.js` 的 `start()`），运行时装配在 `bank-runtime.js`；题库的笔记/进度 IndexedDB+localStorage 存储和管理背景动画已分别拆入 `js/app/bank-notes.js`、`js/app/bank-background.js`。题库版本递增时同步更新 `index.html` 内联 `VER`、全部题库资源 `?v=`、`js/app/bank-runtime.js` 的 `VER` 与 `package.json.version`（AI `aiVersion` 不动）。
- AI CSS 模块（0.0.27）：`agent.html` 只加载根 `agent.css`；根文件只保留带 `?v=` 的 `@import`，层叠顺序固定为 `css/agent/tokens.css`（DSH 派生主题 token）、`foundation.css`（字体/基础全局）、`layout.css`（侧栏/主壳/欢迎页）、`conversation.css`（消息/Markdown/代码块）、`composer.css`（输入区/提问卡/模型选择器/用量弹层）、`effort-slider.css`（思考滑条）、`trajectory.css`（轨迹页及原创“青墨手记”视觉）、`feedback.css`（提示/Toast/全局响应式）、`background.css`（题库同款背景与透明表面覆盖，逐字节保留拆分前背景分段）。不要破坏这个顺序、不要把选择器重新堆回根文件。`background.css` 与 `js/agent/ai-background.js` 属于“不要动背景”的范围，未经明确要求不得改；轨迹功能回归使用真实浏览器检查背景颜色与 `#math-bg` 子元素不变。轨迹视觉采用暖纸、衬线标题、陶土橘与灰蓝工具笺的原创编辑式界面，所有暖纸表面必须使用 alpha<1 的半透明色让数学背景可见，不是复制 DSH 外观；只改视觉与界面语义时可调整 `trajectory.css` 和 `ai-trajectory.js` 的 UI 属性，不改投影、步数、分页、发送/停止等行为。
- 0.0.24 / 0.10.1 模块化现状：AI 入口 `agent.js` 与题库入口 `app.js` 均只保留启动调用（5 行），具体装配分别在 `js/agent/ai-app-runtime.js`、`js/app/bank-runtime.js`。AI 另有 `ai-core-utils.js`、`ai-history-store.js`、`ai-message-tools.js`、`ai-turn-lifecycle.js`、`ai-transcript-ui.js`、`ai-generation.js`、`ai-session-sidebar.js`、`ai-bootstrap.js` 等工厂模块；题库另有 `bank-select.js`、`bank-card-render.js`、`bank-card-actions.js`。后续继续把 runtime 中尚未独立的状态/筛选/渲染职责拆到 `js/agent/`、`js/app/`，不要把实现堆回入口。

## 3. 两套版本，各管各的

| 对象 | 权威位置 | 规则 |
|---|---|---|
| 题库前端版本 | `index.html` 内联 `VER`、`js/app/bank-runtime.js` 的 `VER`、`package.json.version`；当前 `0.10.2` | 只改题库（不含 AI）时按原 SemVer 规则正常递增，并更新题库页资源和 `_v`。 |
| AI 版本 | `agent.html` 内联脚本的 `version` / `window.ZBAIVersion`、`package.json.aiVersion`；当前 `0.0.32`（起始 `0.0.0`） | 只改 AI 时递增，同时更新根 `agent.css` 与 `agent.html` 加载的 `agent.css`、`agent.js`、`js/agent/ai-app-runtime.js`、`js/markdown.js`、全部 `js/agent/ai-*.js` 的 `?v=`，以及根 `agent.css` 内导入的全部 `css/agent/*.css?v=` 当前版本 以及 `agent.html` 的 `av` 规范目标。不要改题库 `VER`。 |
| AI 会话历史格式 | `js/agent/ai-app-runtime.js` 的 `HISTORY_VERSION`、`HISTORY_KEY`；当前 `6`、`zhibank_ai_history_v6` | 结构不兼容地变化时递增版本并保留旧版本读取/迁移；禁止原地改变已发布版本的字段语义（当前为 v6）。 |
| 题库内容版本 | 同级内容仓库的 SemVer Git tag；页面用 `cv=latest` 或 `cv=<SemVer>` | 只改题库内容时在内容仓库提交、打 SemVer tag；不需要为此改代码仓库版本。 |

版本规则来自用户明确要求：

- **AI 不用 Git tag，也不用题库内容标签。** AI 版本只存在于代码、URL 的 `av=<当前版本>` 参数和资源缓存查询串中。
- 打开 AI 页时，缺失或旧的 `av` 会被 `<head>` 中的同步脚本用 `history.replaceState` 改回当前版本；保留其他 query 和 hash，不新增历史、不刷新。
- 共用模块（尤其 `js/markdown.js`）同时影响两端时，按实际影响同步递增两边版本；只是改题库而完全没碰 AI 时保持 AI 版本。
- 改 AI 后若忘记递增版本，用户会认为缓存/版本标记错误。当前 AI 版本是 `0.0.32`（`0.0.1` 为 v5 历史重构，`0.0.2` 为 ZIP 导出命名调整，`0.0.3` 为 DSH 对齐的 v6 历史，`0.0.4` 为停止生成与中断历史，`0.0.5` 为轨迹详情“原始”纯文本与“JSON”分页，`0.0.6` 为可折叠 JSON 树，`0.0.7` 为导出日志增加 `tips.txt`，`0.0.8` 为停止生成/JSON 树/导出路径补维护注释，`0.0.9` 为展开的思维链正文和输入卡片降低背景不透明度，`0.0.10` 为移动端软键盘与输入法兼容修复，`0.0.11` 为 AI 主界面内容块、控件和浮层补齐半透明底，`0.0.12` 为请求最大输出长度提高到393216 tokens，`0.0.13` 为 AI 页面注明 DSH 设计参考并收录上游 MIT 许可证，`0.0.14` 为 AI 页样式与脚本改用 `agent.css`/`agent.js` 命名，`js/agent/ai-client.js` 仍沿用原名，`0.0.15` 完善主界面分层、条件 sticky、移动端轨迹详情、全内容懒加载和请求超时处理，`0.0.16` 按当前模型拼接系统提示词，`0.0.17` 将模型切换改为 DSH 风格上下文注入并统一过程披露，`0.0.18` 实现首个工具 `ask_user_question`、DSH 形状工具记录和提问卡片，`0.0.19` 把条件 sticky 从“已完成”摘要改为长思维链的“思考”标题行，`0.0.20` 将系统提示词明确为保留原名称的通用 AI Agent 定位，`0.0.21` 修复移动端轨迹详情遮罩拦截卡片操作，`0.0.22` 对齐 DSH 0.4.0-alpha.1 提问 UI 并把脚本拆成 js/agent/ai-* 模块，`0.0.23` 继续拆出模型选择、布局控制与用量统计模块，`0.0.24` 继续拆出核心工具/偏好、消息工具、历史持久化、轮次生命周期、转录/侧栏、生成循环与启动事件，两个入口都缩为 5 行启动文件，`0.0.25` 将轨迹改为底部初始锚定并从顶部加载更早轮次，新增工具调用计步、轨迹页发送后的最新回复重绘、刷新恢复会话列表，并确认代码块按语言保存后缀、未知语言为 txt；`0.0.26` 对照 DSH 源码重构轨迹助手/工具记录：助手保留并展示同一次请求的思考、输出和工具调用链接，工具记录由助手 tool-call 块派生并补齐独立输入/结果与错误细节；`0.0.27` 把 AI CSS 无损拆入 `css/agent/` 九个按序导入的模块，并以暖纸/衬线/陶土橘/灰蓝工具笺的原创“青墨手记”视觉重做轨迹页（背景与功能不变）；`0.0.28` 降低轨迹所有纸面/边框容器/抽屉的 alpha（浅色卡片约 .58–.72、工具栏 .66、抽屉 .76/移动 .88，深色同步，均 <1），让数学背景透出；`0.0.29` 将轨迹改为更克制紧凑的纸面日志视觉（删大标题/渐变/悬浮阴影，压缩圆角、间距、行高、字号及移动端密度）。 `0.0.30` 修复历史恢复：`transcript-ui` 对 `openConversation`/`appendTurnErrorBox` 等会话侧栏延迟回调全部改为运行时桥接，刷新后可恢复并打开含仅报错、仅一步的最小历史；并修正拆分后 `foundation.css` 的字体相对路径。 `0.0.31` 继续去框化：轮次/助手/工具改为连续纸面日志（仅细分隔线，无逐行卡片底色和边框），移动端同步压缩行高到约 23–25px。 `0.0.32` 轨迹工具栏与三条泳道合并为 `.trajectory-sticky-head` 固定滚动区顶部，只滚动步骤日志；三条泳道共用一条时间轴、所有过程按顺序首尾相接（等宽或按有记录耗时的权重），实际时间去掉绝对时间定位、`gap`、最小条宽/错层/轮次竖线，无耗时过程保留极小可见份额；并修复 `coreUtils` 早装配时 `isHistoryObject` 前向引用导致 AI 偏好刷新回默认的回归，实际时间等偏好恢复持久化。

## 4. 题库内容、CDN 与域名

- 内容加载入口 `js/app/content.js`，`CONTENT_REPO = miaoxintechnology/miaoxintechnology-szmtk-content`。默认 `latest` 先从 Gitea API raw 的 `main` 取清单（其响应不带 SemVer 头时版本保持为空，不误标）；jsDelivr 的 `@latest` 回退源用于解析最新 SemVer，用户固定 `cv` 或 CDN 确认版本后，后续请求固定到精确 tag，切勿混用不同版本缓存。
- Gitea 内容仓库（用户 2027-01-02 指定为**题库第一内容源**）：公网 HTTP 仓库地址 `https://git.miaoxintechnology.com/miaoxintechnology/miaoxintechnology-szmtk-content.git`；运行时只使用带 CORS 的 API raw 基址 `https://git.miaoxintechnology.com/api/v1/repos/miaoxintechnology/miaoxintechnology-szmtk-content/raw/`。文件相对路径紧接 `/raw/`（如 `/raw/data/library.json`），默认 `?ref=main`，明确固定/已确认 SemVer 时 `?ref=<tag>`。网页 `/raw/branch/...`、`/raw/tag/...` 当前没有 `Access-Control-Allow-Origin`，不要改回网页 raw。正式内网 SSH 仍是 `ssh://git@192.168.31.250:2022/miaoxintechnology/miaoxintechnology-szmtk-content.git`，公开 GitHub 仍是 `https://github.com/miaoxintechnology/miaoxintechnology-szmtk-content`。
- `CONTENT_BASES` 顺序是严格的：`Gitea API raw` → `fastly.jsdelivr.net` → `quantil.jsdelivr.net` → `gcore.jsdelivr.net` → `testingcf.jsdelivr.net` → `cdn.jsdmirror.com` → `cdn.jsdelivr.net` → `raw.githubusercontent.com`。**Gitea API raw 第一、GitHub Raw 永远最后**。Gitea API raw 与 GitHub Raw 都不是 jsDelivr：Gitea 用 `contentUrl(base,rel)` 把相对路径放到 `/raw/` 后并保留 `?ref=main|<SemVer>`；GitHub 路径是 `<repo>/<ref>/...`，无 `@latest`；二者都不返回 `x-jsd-version`。`pinnedBases()` 在已知 SemVer 时用该 tag，否则用 `main`；`baseIndex()` 必须把 Gitea 的 main/tag 基址都归回第一源、把不同 GitHub Raw ref 归回最后源。
- 用户最新明确要求（2027-01-02）：Gitea 内容仓库作为题库第一内容源且必须走 API raw；原有回退链的实测优先级保留——前五个源（`fastly` → `quantil` → `gcore` → `testingcf` → `cdn.jsdmirror.com`）保留原顺序，`cdn.jsdelivr.net` 仍是它们之后的第六个 CDN、GitHub Raw 之前，`raw.githubusercontent.com` 永远最后。不要因为 Gitea 排第一就删除、提前或打乱旧回退顺序；调整顺序要同步 `CONTENT_BASES`、`pinnedBases`、`baseIndex`、`contentUrl`、图片 `fallbackUrls`、版本和维护说明。
- 前端生产来源是 `https://szm.miaoxintechnology.com`；AI 鉴权/代理只走 `auth.dpsk.miaoxintechnology.com/token` 和 `api.dpsk.miaoxintechnology.com`，由 `js/agent/ai-client.js` 统一封装。代理只接受已登记的页面 Origin（当前还有两个 `.pages.dev` 白名单来源）。
- 上游是 `api.deepseek.com`，只由代理 Worker 访问；**永远不要把 API Key 写进前端、仓库、日志或提交里**。域名总表在工作区 `../涉及域名.txt`，新增/删除外部依赖时同步它和维护说明。
- 本地 `tools/build_search_indexes.py` 生成内容索引；内容改动/发布流程见维护说明第 5 节。没有用户要求不要改题库数据或替用户打 tag。

## 5. AI 功能边界

- AI 页只调用 `js/agent/ai-client.js` 导出的接口。流式聊天是 `openAIChatStream` → 代理 `/openai/v1/chat/completions`；不要把 `fetch` 地址/鉴权逻辑散落到 `agent.js`，也不要绕过代理直连上游。
- 代理请求失败、重试、退避和 `Retry-After` 已经实现；normal 模式最多首次 + 5 次重试。重试只属于同一个 step，切会话/新请求会让旧 `turn.generation` 失效，旧回调不得再写历史。
- 生成中可点 `#stopBtn`（`aria-label`/`title`“停止生成”）取消：它中止当前 `AbortController`，也唤醒正在等待的重试计时；若已有可见 reasoning/text 前缀，冻结为 `assistant/message{...,interrupted:true}`，否则写空的 `assistant/attempt`，然后 `step/end` 与 `turn/end{reason:{kind:'aborted',reason:{kind:'user'}}}`。停止不是错误、不重试、不弹 `.turn-error`；停止后再次发送必须正常，且下一轮模型历史只带已停止回答的可见正文，不带其 reasoning。`openAIChatStream` 的 `handlers.signal` 必须传给 `proxyRequest`。
- 朗读使用 DeepSeek TTS（`deepseekTTS` → 代理 `/tools/tts` → 上游 `https://api.deepseek.com/v1/tools/tts`），不是浏览器 `speechSynthesis`。参数：`voice_id:'stella'`、`format:'pcm'`、`filter_markdown:false`；输入是已渲染回答提取的纯文本；24 kHz/16-bit/单声道 PCM 封装 WAV。超过 10,000 计费字符要分段、按 4 条/32 MB LRU 缓存；取消用 `AbortSignal`。不要恢复 Web Speech 或把工具按钮文案读出来。
- TTS 的“朗读”只读最终正式回答；停止生成留下的部分回答仍可朗读/复制其可见正文，但必须跳过 `.assistant-stopped` 这个 UI 标记。复制/TTS 只取正式正文，不包含 reasoning、错误、系统提示词或中间工具输出。分支/分叉要保留会话原始完整 `events`（包括 reasoning、attempt、usage、错误等）。
- 以下交互是用户逐项验收过的存量功能，重构时不能无意改回：本地代码高亮、代码语言原样大小写、Ubuntu Mono 代码字体、八个 Markdown 扩展、输入卡片背景 `surface 40%`（`.composer-input` 本身透明）且正文滚动区在输入框上沿结束、回到底部按钮（对话和轨迹视图）、AI 字体缩放 80%–500%、可拖动侧栏/内容宽度。改相关代码后至少做一次真实浏览器回归。
- AI 主界面分层与条件 sticky：`.conversation-scroll` 是独立滚动区，`.composer-host` 是它后面的 flex 兄弟，绝不能再改成绝对定位悬浮覆盖或用尾部留白假装分层。这样正文/过程/轨迹在输入框上沿结束，透明输入框只透出数学背景，不透出下方文字。**吸顶的是展开后的思维链“思考”行，不是“已完成/处理失败”这一过程摘要**：`.turn-process` 绝不能 `position:sticky`，也不能给 `.assistant-process` 加旧 `.is-sticky-long` 类；每个 `.reasoning-disclosure` 包住 `.reasoning-row`（思考）和 `.reasoning-body`，仅当该条思维链已展开（`.reasoning-body` 非 hidden）且该 wrapper 自身高度严格大于最近滚动视口高度时加 `.reasoning-disclosure.is-sticky-long`，由 `.reasoning-disclosure.is-sticky-long > .reasoning-row` 承担 `position:sticky;top:0;z-index:2`。短思维链或未展开时保持普通文档流；长代码块继续用 `.md-code-block.is-sticky-long > .md-code-bar`（z-index:3），两者不能混淆。JS 的 `refreshStickyDisclosures` 在渲染、展开、resize/ResizeObserver 后重算，并清掉历史 `.assistant-process.is-sticky-long`/`.turn-process.is-sticky-active` 状态；`updateStickyHeaderStates` 在滚动时比较 sticky 头与自身宿主：到达滚动区顶部且 `.reasoning-disclosure` 的底边仍在下方时给 `.reasoning-row` 加 `.is-sticky-active`，贴顶期间用 `--bg` 遮罩；思维链宿主底边离开视口顶即解除，不能继续盖住后面的工具/注入行。代码块必须 `overflow:visible`（横向滚动在 `pre`），层级为代码栏3/思考行2，不能盖住轨迹工具栏或顶栏。sticky 以 DSH 的 `CodeBlock.module.css`、`ReasoningRow.module.css` 为参照，但用户要求只在长内容上生效，且过程摘要不吸顶。
- AI 内容懒加载：主对话 `renderConversation` 先只渲染最后 `AI_MESSAGE_RENDER_BATCH=20` 条消息，顶部 `.thread-load-earlier` 由 IntersectionObserver 或点击加载更早20条，插在加载按钮后面并补偿 `scrollHeight` 维持位置；已渲染的持久 assistant 正文先显示 `.lazy-content-placeholder`，`data-lazy-markdown="pending"`，用 `IntersectionObserver`（root 为 `.conversation-scroll`，上下 rootMargin 720px）近屏才调用 `assistantMarkdown.renderMarkdown` 并把图片设 `loading=lazy;decoding=async`；TTS 若遇到未水合正文要先 `hydrateLazyAssistantBody`。轨迹默认只渲染最早 `AI_TRAJECTORY_TURN_BATCH=20` 轮和对应时间线，底部 `.trajectory-load-more` 自动/点击加载下一批；切换进轨迹先把 scrollTop 归零再渲染，避免旧聊天位置触发预加载。轨迹详情只在选中后建，页签只建当前内容；JSON 树根层默认展开、子对象/数组默认折叠，展开时才创建子节点，大容器每批 `TRAJECTORY_JSON_CHILD_BATCH=40` 并有 `.trajectory-json-load-more` 继续加载；折叠只切 hidden/class，不重建已建分支。Assistant 正文、轨迹 Markdown 中的图片用原生 lazy；表格、`.math-block`、`.q-figure` 加 `content-visibility:auto` 延后屏外布局绘制；过程正文和 reasoning 首次展开才填文本。懒加载只延迟 DOM/渲染，不改变 `conversation.events/messages`、搜索、复制、导出、轨迹原始/JSON 数据。
- 轨迹交互和移动端：`.trajectory-inspector` 在≤760px 是占满视口的模态底部抽屉（`.trajectory-inspector-shield` 作遮罩、body `.trajectory-inspector-open` 锁滚动）；遮罩必须 append 到 `.app` 内，与详情卡片共享 `.app` 的层叠上下文，才能让 z-index:74 的卡片真正压住 z-index:73 的遮罩。**绝不能把遮罩挂到 `body`**：`.app` 自带 z-index:1 会形成独立层叠上下文，body 下的遮罩会盖住整张卡片，手机上点卡片/页签/正文都会被遮罩截获并立即关闭。头部/五页签固定、`.trajectory-inspector-panel` 独立滚动、关闭按钮始终在界内；≤1120px 仍有底部固定浮层。回到底部按钮在 chat 和 trajectory 两种 `activeSessionView` 都显示并滚到真正底部；轨迹点击时补齐全部分页。轨迹首次进入、刷新恢复或新增内容后以最新尾部为滚动锚点；首屏只显示尾部批次，未加载的更早轮次在列表最上方显示“加载更早轨迹（还有 N 轮）”，不得改回从最早轮次向后加入口。轨迹页 `form.submit` 不重置 `activeSessionView`，发送后直接 `renderTrajectoryView` 并滚到底；工具步骤、回答完成、失败或停止时由生成模块的 `refreshTrajectoryAfterChange` 重绘并保持尾部。模型选择器已彻底删除搜索框/清空/筛选/空结果和对应 CSS/JS，根菜单的“模型”行直接打开两个模型选项；仍保留思考强度滑条。字号与浮层的 `mousedown.preventDefault`、IME 组合态保护保持不变；移动端软键盘只重定位不关闭。
- AI 系统提示词：`agent.js` 的 `AI_SYSTEM_PROMPT_TEMPLATE` 固定为“你是数之谜题库AI Agent，一位乐于助人、可靠的通用 AI Agent。名称中的“数之谜题库”只是产品名称，不是任务范围；不要因此把用户默认当成正在做题，也不要把所有输入都理解成需要解答的题目。你可以进行开放对话，也可以处理问答、解释、分析、写作、翻译、编程、规划、学习辅助及其他日常或专业任务。请先理解用户真正想完成的目标；只有用户明确要求解题或索要答案时，才采用解题式回答。若任务目标或关键约束不清且会影响结果，先用 ask_user_question 工具提出简明问题；否则直接推进。当前驱动你的模型为<模型名>。请使用与用户相同的语言回答，输出Markdown，公式使用LaTeX。你可以调用工具提升回答质量并完成任务。”；`buildAiSystemPrompt(modelId)` 只把 `<模型名>` 换成当前模型显示名（`deepseek-flash`→`DeepSeek-V4.1-Flash`，`deepseek-v4-pro`→`DeepSeek-V4-Pro`），不要改其余标点或文案。每轮 `requestMessages[0]` 必须使用按本次 `requestConfig.model` 生成的提示；`system/message` 仅在首轮或与上一条持久化系统提示不同时写，因此切换模型后的下一次发送会写一条“系统提示词更新”。不能恢复旧静态 `你是一个乐于助人的助手`，也不能漏写模型名。过程区的系统提示词行在“系统提示词/系统提示词更新”标题后显示 active section 名摘要（当前 `zhibank:system-prompt`），与上下文注入共用 `.process-injection` / `.process-row` 的统一披露组件，正文展开才填充。
- AI 主界面透明表面：除了原本透明的正文容器，所有有底色的内容块、控件和弹层也要用 `color-mix(..., transparent)`，不能只让 `.main`/`.sidebar` 透明后又在内部铺实色。`css/agent/background.css`（根 `agent.css` 最后导入）的“主界面透明表面”段是统一覆盖：用户气泡、附件、行内代码/代码块与顶部语言条、增删行、表头、提示卡、mark、侧栏新会话/搜索/字号聚焦、各菜单/模型/用量浮层、发送/回到底部/返回题库、Toast、错误标签及悬停态都要保持 alpha < 1。百分比是原色保留量，不是给元素设 `opacity`；原声明留作旧内核兜底。模型滑条渐变、极小状态点、公式图片白底和 logo/品牌图标属于控件或媒体自身，不作为背景表面处理，**用户明确要求 logo 保持原样**。改完用真实浏览器的 canvas 读取 `backgroundColor` 的 alpha，浅深主题分别核对，并检查悬停态。

## 6. AI 会话历史 v6（类 DSH，必须遵守）

持久化以事件日志为唯一事实来源，`conversation.messages` 只是运行时投影。当前主存是 IndexedDB `zhibank-ai-history/history/current` 的 `{schemaVersion:1,savedAt,history}`；`history.version` 为 6。IDB 不可用或写失败才回退 `localStorage['zhibank_ai_history_v6']`。

设计参照真实 DSH：工作区 `../deepseek-harness/packages/core/session/src/types.ts` 的 `SessionEventMap`、`../deepseek-harness/packages/core/agent-loop/src/agent.ts` 的写入顺序，以及用户提供的 `dsh-session-*.jsonl` 样例。这里只借鉴其事件契约，不把 DSH 未落地的本页工具/任务功能伪装成已实现。

### 事件信封与顺序

```text
{ type, seq, time, data, surfaceOp? }
turn/start{turn,timed?}
  step/start{turn,step}
  system/message (首次/变更时)
  user/message
  user/message (仅 provider/model 相对上次 header 变化时：source.kind=model-selection、form=notice、summary 的上下文注入；随后才写 header)
  request/header (首次或配置/工具列表变更时，随后 request/context)
  llm/retry / llm/retry-started (同一 step 内，可多次)
  assistant/message (成功，可含 reasoning/text/tool-call；可能仅是工具步骤)
  tool/call{...}；tool/result{...} (仅工具步骤，结果仍是表层消息)
  step/end{turn,step}
  step/start{turn,step+1} … (同一 turn 在工具结果后继续下一个模型 step，可重复)
  ...
turn/end{turn,reason}
```

- `seq` 从 0 连续递增，`time` 是毫秒时间戳，`data` 为纯 JSON。`surfaceOp:'append'` 加在 `system/message`、`user/message`、`assistant/message`、`tool/result`。`assistant/attempt`、重试、模型选择、请求记录都不是表层消息。
- **思考和输出放在同一条 `assistant/message`**，不要拆成两个事件或两个轨迹步骤：

```js
data = {
  turn: 3,
  step: 1,
  message: {
    role: 'assistant',
    id: 'msg-...',
    source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-flash' },
    content: [
      { type: 'reasoning', text: '……' },
      { type: 'text', text: '……' }
    ]
  },
  timing: { reasoningMs: 1200, decodeMs: 3200 },
  finishReason: { kind: 'stop' },
  usage: { inputTokens: 80, outputTokens: 30, totalTokens: 130, cacheReadTokens: 20 }
}
```

  `reasoning`/`text` 块只放非空内容并保持出现顺序；`usage` 只在成功事件的 data 顶层；`assistant/attempt` 用同样的 `message.content` 保留失败前已输出的部分内容，但无 usage、无 `surfaceOp`。**v6 明确省略 DSH 的原始 `stream`（逐 chunk 时序，空间大）；其他适用的 DSH 结构尽量对齐**：`finishReason` 是 `{kind:'stop'|'max-tokens'|'tool-calls'|'aborted'|'error'|…}`，`usage` 是 DSH 的 disjoint TokenUsage（`inputTokens` 只算未缓存，`cacheReadTokens/cacheWriteTokens` 另计，`totalTokens` 保留），provider 用 `deepseek-official`。成功 assistant 可在 `message.source.replayState` 保存 DSH 可选 ReplayEnvelope 的 response 级响应元数据（当前来自 `openAIChatStream` 的 `id/object/created/model/system_fingerprint/finish_reason`，有哪些才存哪些）；当前客户端没有原生按块重放数据，不写可选 `blocks`，也不从 stream 反推。停止生成时若有已显示的 reasoning/text 前缀，写 `assistant/message.interrupted:true`，保留当时已收到的 usage/replayState 和聚合 timing，但不写 finishReason；若没有任何可见块，只写空的 `assistant/attempt`。`turn/end.reason` 读取时接受 DSH 标准种类 `completed/max-tokens/error/aborted/blocked/interrupted/forked`；`aborted` 必须带 `reason` 取消原因（`user/parent/disposed/hook/legacy`），本页用户 Stop 写 `{kind:'aborted',reason:{kind:'user'}}`。`timing`、`timeKnown` 是本页扩展。
- `request/header`：`{header:{config:{provider:'deepseek-official',model,maxTokens:393216,reasoningEffort},tools:[…]},reason:'initial'|'change'}`，仅在首轮、模型/强度变化或工具声明列表变化时写；`header.tools` 保存 `ASK_USER_QUESTION_SCHEMA` 的原始对象（含 `type/name/strict/description/parameters`），旧日志缺 `tools` 仍可读。随后 `request/context{provider:'deepseek-official',model,contextWindow}`。配置未变就沿用，不重复记流水账；工具后的下一步只写 `step/start`，不再重复 header。
- `model/selection{provider:'deepseek-official',model,reasoningEffort}` 是 log-only 的模型/思考强度选择记录：换模型或只改思考强度都写；不要再写旧 `model/switch`。模型切换本身不再往主对话追加自创的“切换模型 A→B”分隔条或 `model-switch` 消息，也不写独立的自定义切换提示事件。下一次真正发送时，如果所选 provider/model 与上一条 `request/header` 不同，就在该轮真人 `user/message` 之后、`request/header` 之前追加一条 DSH 形状的上下文注入 `user/message`：`content:[{type:'text',text:'[model changed: assistant turns above this point were generated by <from>; the session continues with <to>]'}]`，`source:{kind:'model-selection',form:'notice',summary:'<from> → <to>'}`，`id` 用 `newId('msg')`、`surfaceOp:'append'`；同 provider 的 from/to 只写模型 ID，跨 provider 才写 `provider/model`（照 DSH `routeLabel`）。首轮没有上一条 header、只改思考强度、切换后未发送又切回与原 header 相同路由，都不写 notice；notice 一旦写入就保留，后续请求把历史 notice 当作 `role:'user'` 的上下文消息按原顺序重发一次，但 UI 不显示为用户气泡。轨迹不再为 `model/selection` 造“切换模型/切换思考强度”行；实际 notice 以 kind `context` 的“上下文注入”行显示 source/summary，原始/JSON/导出保留真实事件。`normalizeV6UserMessage` 必须保留 `source.summary`（以及 form）；重载后 notice 仍能显示来源和摘要。
- `system/message{turn,step,message:{role:'system',content:[{type:'text',text}],source:{kind:'system-prompt',sections:[{name,state:'active',order,contentIndex}]},id}}`（每个 active section 指向对应 text block，v6 必填；可用 retired/complete/reset）；`user/message` 的 `data` 本身就是 `{role:'user',content:[{type:'text',text}],source:{kind:'user',rpcId,clientTimeZone?,form?,summary?},id}`，新消息写 `rpcId` 和可取得时的 `clientTimeZone`；不要恢复扁平的 `data.text` / `data.content:string` 写入。
- `llm/retry`：`{retryId,turn,step,provider:'deepseek-official',mode:'normal',policyKey:'normal',retry,maxRetries,delayMs,failure}`，`failure` 是 `LlmFailure`（`message`、`code` 任意数之谜/DSH 错误码；可选 `status/providerRetryAfterMs/requestId/traceId/offloadImages`），`turn/end.reason.error` 也用同一结构；`llm/retry-started{retryId,turn,step,retry}`。它们在同一个未关闭的 step 内。
- **DSH 没有单独的 `context/inject` 事件**。普通历史上下文在运行时从之前的 user/assistant 消息派生并随请求发送，不作为独立事件，不要再写 `context/inject`，也不要恢复旧的“上下文注入 · N 条历史消息”行。当前会写的上下文注入是上面的 DSH 模型切换 notice：它是表层 `user/message`（`source.kind:'model-selection'`、`form:'notice'`、`summary`），在过程区用与系统提示词相同的披露行组件显示——标题“上下文注入”，后接 source `model-selection` 和 summary `<from> → <to>`，展开正文是该 user/message 的原始模型可见文本；不要为它新增自定义事件、用户气泡或“切换模型 A→B”横幅。旧的 `request/config`、`model/switch` 只允许出现在 v1–v4 迁移读取代码里。
- **首个工具 `ask_user_question`（用户 schema 权威）**：`tk-agent-tool-schema/ask_user_question.json` 是参数 schema 与描述的权威来源；`agent.js` 的 `ASK_USER_QUESTION_SCHEMA` 必须与它深度一致（含原文、`additionalProperties`、required、`strict:false`），不要照 DSH 的英文 schema 改写。发给 OpenAI 兼容接口时用 `buildOpenAIToolDeclarations()` 做协议包裹 `{type:'function',function:{name,description,parameters,strict}}`，字段值逐字来自该 schema；请求体的 `tools` 每次发送，`request/header.header.tools` 记录原始 schema 以便重放。当前只实现了这一个工具，其他工具和附件采集未实现，不要伪造。
- **工具循环与日志（DSH 形状）**：纯文本轮仍是一个 step。模型返回 `tool_calls` 时，当前 step 的 `assistant/message.message.content` 保存 `{type:'reasoning',text}`、可选 `{type:'text',text}` 和 `{type:'tool-call',id,name,arguments}`（`arguments` 是模型给的原始 JSON 字符串）；随后同一 `turn/step` 逐个写 `tool/call{turn,step,callId,name,arguments}`，执行工具、写表层 `tool/result{turn,step,message:{role:'tool',source:{kind:'tool',callId},toolCallId,content:[{type:'text',text}],isError,id},error?}`。成功时 `isError:false`，`content` 是紧凑 JSON 结果文本；失败时 `isError:true` 且 `error:{name,code,reason?}`，文本以 `Error: ` 开头。`tool/result` 必须 `surfaceOp:'append'` 并带 `sourceEventSeqs:[对应tool/call的seq]`；`normalizeV6ToolCall`/`normalizeV6ToolResult` 必须保留这些字段。所有调用都有结果后写 `step/end`，再写同一 turn 的下一个 `step/start`（通常 step 2）并发送；同一个 turn 只有一个 `turn/start` 和一个 `turn/end`，中途不重复 `request/header`。工具只影响同轮后续 step，不另计 turn；越界保护 `AI_MAX_TOOL_STEPS=24`。
- **ask_user_question 的阻塞语义与回答（用户 schema，不实现 timed/timeout）**：此工具 schema 只有 `questions`，没有 `timeout`、`detail`、`intent`；每个问题 `id/question` 必填，`header/options/multi_select` 可选，`options[].label` 必填、`description` 可选。运行时严格校验（空 questions → `UserQuestionError`/`EMPTY_QUESTIONS`，其他非法参数 → `ToolArgsError`/`INVALID_ARGS`），校验失败不弹卡片，写 `tool/result` 错误并让模型在下一步读取。校验通过后弹出卡片阻塞等待；成功结果是 `{answers:[{id,selected:[…],custom?}]}` 的紧凑 JSON，跳过项是 `{id,selected:[]}`（省略 custom）。Web 卡片提交时，把选项标签末尾的 `(Recommended)/(推荐)`（支持全角括号、大小写不敏感）去掉后作为 `selected` 值；若去掉后会与同题另一个原始 label 冲突则保留原标签。推荐项规则同 DSH：单选仅第一项为推荐时预选，多选预选所有推荐项。单选题点选后自动前进，自定义文本替换单选；多选保留已选并可与自定义同时提交；Enter 在文本域继续流程（Shift+Enter 换行），IME 组合期间不提交。卡片支持上一题/下一题、跳过、提交/下一题、关闭取消整组。取消阻塞调用写 `UserQuestionError`/`ASK_CANCELLED`，停止导致中止写 `ASK_ABORTED`；两者都是 `error` tool/result。
- **问答气泡与过程行**：成功回答的 `tool/result` 只在 UI 投影成独立的 `role:'question-answer'` 气泡（内容是问题、所选标签、自定义和“已跳过”，带复制操作；不会发给模型）；生成请求历史时不能把它当 user message，只能把 assistant 的 `tool_calls` 与 `role:'tool'` 结果回放。工具步骤的过程区显示同一套 `.process-injection/.process-row` 披露行：图标 `#i-question`、标题“提问”、摘要“等待回答” → `N/M 已回答` / “已取消” / “已中断” / “失败”，展开显示逐题回答文本。提问 UI 对齐当前安装的 DSH 0.4.0-alpha.1 `QuestionComposer` / `QuestionReplyView`：题卡保留 eyebrow + 题干 + 详情 Markdown；右上同时有 24px 的“收起问题卡片”和“放弃整组问题”按钮，收起态只留可看到当前题干的标题条（h2 两行截断），再次展开保留当前题与草稿。题干超过三行、选项说明超过两行时用 DSH 的滚动驱动裁切和右下展开按钮（按钮带 `aria-expanded`，不误触选项）；支持选项说明与题干独立展开。单选只给整行 selected 背景并默认预选推荐项；多选用 14px 复选框，不得给多选行加 selected 背景。带选项时自定义答案是与选项同构的内联行（多选带复选框、单选带铅笔），无选项时为 64px 最小高度的独立文本块；textarea `rows=1` 用隐藏 mirror 自动增高，最多 6 行后内部滚动。footer 按钮为 DSH 36px/14px/圆角 12 的 outline/primary，分页保留上一题/下一题/跳过。已答气泡不显示“问题与回答”文字标签（只留 aria-label），用 `dl/dt/dd`、DSH 用户气泡半径/内边距/无边框、问题 header 与题干分行、项间 12px 无分割线、答案直接显示不预置“回答：”，时间和复制操作始终可见。卡片使用 DSH footer/输入行为，待答时临时占用 composer（`.composer-host.is-question-open` 隐藏 `.composer-card`/`.composer-dock`，`.question-card-host` 显示），回答或取消后恢复；卡片与答案样式必须继续遵守主界面的半透明表面规则。

### 迁移与校验（兼容旧版本）

- 当前 `normalizeConversationEvents` 只严格接受 v6；v5 先经 `normalizeConversationEventsV5`，再 `upgradeV5EventsToV6`。v2–v4 先用 `normalizeLegacyConversationEvents`，v1 先用 `migrateLegacyConversationEvents`，再统一 `upgradeLegacyConversationEvents` → `upgradeV5EventsToV6`。读取顺序：v6 → v5 → v4 → v3（`ZB3:` lz-string）→ v2 → v1；旧 IndexedDB 记录（v1–v5）也会被接受、升级并回写 v6。
- v5 → v6 映射：provider `deepseek` → `deepseek-official`；旧 usage 的含缓存 `inputTokens` 减去 cacheRead/cacheWrite 成 disjoint 未缓存输入并补 `totalTokens=inputInclusive+output`；旧字符串 `finishReason`（`length` 等）→ `{kind:'max-tokens'}` 等对象；旧 system source 补 sections（`zhibank:system-prompt`）；保留旧 timing/timeKnown/message id。v1–v4 先映射：`request/config` → `request/header` + `request/context`（仅首/变更）；`context/inject` 丢弃；`model/switch` → `model/selection`；扁平 assistant content/reasoning → 同一 `message.content` 数组；每轮补 `step/start`、`step/end` 和稳定 legacy message id；旧重试补 `provider/policyKey`。
- 旧键 `zhibank_ai_history_v5/v4/v3/v2/v1` 只有在 v6 写入成功后才删除。不要在迁移中丢 `attempt` 的部分内容、usage、时间/错误信息，也不要改变已 v6 记录的 id/seq/字段。
- 改 schema 时按“读旧 → 转新 → 严格校验 → 写新 → 再读稳定”的方式做回归。`agent.js` 无公开测试钩子，通常用真实浏览器 + 临时 HTTP 服务/模拟代理检查 `localStorage`、IndexedDB 和 UI；测试脚本放工作区 `_tmp_*`，完成后删除干净。
- 测试启动时要等异步历史恢复结束再提交消息（空会话列表出现 `.session-empty` 或旧会话已渲染）。查看 IndexedDB 时先查 `indexedDB.databases()` 再 `open`，否则可能抢在应用前建出无 object store 的空库，把应用逼到 localStorage fallback。

## 7. UI、统计与导出

- 轨迹中每个 `assistant/message`（或最终 `assistant/attempt`）是一个合并的“助手”行，同一行/检查器里同时显示 reasoning 和 text，不能再拆回“思考行 + 输出行”。同时每次工具调用（`tool/call`）也是独立计步行“工具”，工具结果合并回该行，不重复计步。每轮内所有计步行（助手 + 工具）按出现顺序从 1 连续编号；`tool/call` 创建时带 `countsAsStep`，最终循环统一分配显示步骤号。system/user/model/error/context 是关联说明行，不计步。修改轨迹行/步数时必须同时核对 `buildTrajectoryTurns`、轨迹工具栏与轮次摘要，不能只改其中一个。
- 轨迹详情检查器固定五个页签：`概览 / 内容 / 用量 / 原始 / JSON`。`内容`（及概览预览）继续对 assistant 的 reasoning/text 走共享 Markdown 渲染；“原始”只显示未渲染纯文本，用 `<pre class="trajectory-inspector-pre trajectory-inspector-raw-text">` 的 `textContent` 展示，assistant 按持久化 `message.content` 块的原顺序分别显示“未渲染纯文本 · 思考/输出/工具调用”；工具记录的原始页分别显示“未渲染纯文本 · 输入（参数）/结果”，保留 `**`、`#`、反引号、代码围栏和字面 HTML，不能走 Markdown 渲染；其它记录显示其未渲染原文。`JSON` 页是数之谜 AI 专用的持久化事件视图，继续以 `trajectoryRawRecord(row)` 的 `{type,seq,time,data}` 为数据源（工具调用仍按 callId 合并 result，不增删 `surfaceOp`），用 `.trajectory-json-tree` 可折叠树呈现，不再用 `<pre>` 文本块。每个非空 object/array 对应 `.trajectory-json-node` 和一个 `.trajectory-json-toggle[aria-expanded][aria-controls]`，根层默认展开、子节点默认折叠；折叠隐藏自己的 `.trajectory-json-children` 与 `.trajectory-json-closing`，行内只显示 `{…}` 或 `[…]`，内部节点可独立折叠且不改数据。子节点在首次展开时才创建，大容器每批40项并提供“继续加载剩余 N 项/个字段”按钮。数组索引不加引号，字符串用 `JSON.stringify` 转义，键/字符串/数字/布尔/null 按主题色区分；支持按钮原生 Enter/Space、`ArrowLeft` 折叠、`ArrowRight` 展开、`ArrowUp/ArrowDown` 在可见节点间移动焦点、Home/End。树自身 `max-height:300px` 且 `overflow:auto`（大对象内滚，窄屏不造成页面横向溢出），不能恢复为静态 JSON 文本框。
- 主对话仍保留 DSH 的“一个助手、一步，两处呈现”：同一个 assistant 的 reasoning 在过程区单独显示为 `.reasoning-row`（可展开，只放思考），text 留在 `.assistant-body` 作为最终回答，两者不能混成一段正文；reasoning 行不是单独的 assistant turn、不创建额外 `step/start`，也不增加统计步数。展开后的 `.reasoning-body` 必须用 `color-mix(in srgb, var(--surface-soft) 58%, transparent)` 的半透明底，保留左侧 2px 边线和圆角，让页面数学背景透出来；不能改回不透明的 `var(--surface-soft)`。只有轨迹页把同一 assistant 的 reasoning 和 text 合并到一张“助手”记录；不要因为轨迹合并就把主对话的思考行删掉或合并进回答。
- 统一统计步数口径为“模型 `step/start` 数 + `tool/call` 数”：`getConversationStats.steps` 用于 composer 的“N 轮 M 步”，轨迹工具栏/每轮摘要用于助手与工具计步行的总数，两者必须一致。一次 `tool/call{callId}` 只计一步，`tool/result` 合并到同行不重复计步；若将来调整口径，先改 `ai-usage-stats.js` 与 `ai-trajectory.js` 并写清文档。`llm/retry*`、model selection、请求配置、`step/end`、system/user 不另计步；正常完成、重试成功、重试耗尽失败、停止生成各占一个 step；错误是 turn 的结果，不是额外 step。代码块保存继续使用 `js/agent/ai-message-tools.js` 的 `CODE_BLOCK_EXTENSIONS` 按小写语言 token 取扩展名，未知语言/无语言回退 `.txt`。
- 主对话中的 reason 面板按需展开：完成后思考正文是懒填充的，点“.reasoning-row”才显示；`.assistant-process-detail` 默认折叠。停止的过程保持可见（DSH 对 stopped 不折叠）：停止部分回答在正文末尾显示 `.assistant-stopped`“已停止”，过程摘要 `.turn-process-label` 为“已停止”；刷新后的停止显示从 v6 `interrupted` 或 aborted 结束原因投影，即使没持久化 assistant/message 也要在界面上可识别，不能用 `.turn-error` 冒充失败。改 UI 后同时检查鼠标点击、ARIA `aria-expanded`/`hidden`、键盘可达，以及刷新后从 v6 投影恢复。
- 移动端软键盘/输入法兼容：`window.resize` 和 `visualViewport.resize/scroll` 只调用 `schedulePopoverReposition` 重新定位仍打开的模型选择器、用量/工作区/会话更多/工作区操作/会话操作菜单，不关闭它们；关闭仍由点外部、Escape、选中动作或切换会话/视图触发。`#aiFontDown/#aiFontUp` 的 `mousedown.preventDefault()` 保住 `#aiFontInput` 焦点，`stepAiFontSize` 从输入框当前可见值 ±10 并保存。模型浮层内按钮 mousedown 不抢焦点；模型搜索已整体删除，不再有搜索输入框、清空、筛选或空状态。字号/轨迹/会话搜索等输入以及 document 级菜单快捷键先用 `isImeComposing(event)`（`event.isComposing || event.keyCode === 229`）排除输入法组合态；轨迹搜索在组合期间不重绘，compositionend 后提交文本并恢复焦点/光标。真实 Edge 390×844 触摸回归覆盖视口缩短/恢复：删除搜索后的模型选择器/列表和字号菜单保持打开并留在视口，字号输入130点+得140且焦点不丢；模型列表两个选项都直接可见。
- 生成中发送按钮（`#sendBtn`）隐藏，主按钮换成同尺寸的 `#stopBtn`（蓝色圆形、`#i-stop` 方块，`aria-label`/`title`“停止生成”）；点击后先置 `turn.stopRequested` 并禁用为“正在停止生成…”，再 `AbortController.abort()`。停止请求或重试等待后，流式 `onReasoningDelta`/`onTextDelta` 必须拒绝旧增量，取消不得产生 `llm/retry`，重试等待必须用可被 abort 唤醒的计时；结案后恢复输入和 `#sendBtn`。
- 导出“会话日志”必须保持为**一个 ZIP 文件**（一个浏览器下载），不是多个下载：外层文件名必须是 `zhibank-ai-session-<session id>.zip`（用 `conversation.id`，不含标题/时间戳；非法文件名字符才替换为 `_`），内部固定为 `session.v6.json`（pretty payload `{format:'zhibank-ai-session-log',version:6,exportedAt,session:{…},events}`）、`session.v6.jsonl` 与根目录 `tips.txt`。`tips.txt` 是 UTF-8 无 BOM、无尾随换行的纯文本，内容必须精确为 `💡提示：本日志是数之谜题库AI Agent会话日志v6，不是标准DSH会话日志，仅形式相似，无法兼容。`（`AI_SESSION_LOG_TIPS`），提醒这不是标准 DSH 会话日志、仅形式相似且无法兼容；不要改文案、加前缀或扩展名。`buildSessionArchive(files, modifiedAt)` 是内置 PKZIP 写入器：UTF-8 文件名、CRC32、每项优先 `CompressionStream('deflate-raw')`、不支持或压缩后更大时回退 Store。不要无故换成外部 zip 库。
- JSONL 第一行必须是 `{type:'session',version:6,id,title,createdAt,updatedAt,workspaceId,workspaceName,aiVersion,exportedAt}`，其后每行一条持久化 v6 事件，`seq` 连续、`surfaceOp` 原样、末尾换行。改事件 schema 时 JSON、JSONL 必须同时更新。
- 未来图片/二进制附件以 `{name:'attachments/<filename>',data:Uint8Array}` 加入 `buildSessionArchive` 的 files；ZIP 已按任意字节设计。不要把二进制转字符串/塞进 JSON，也不要改回多文件下载。

- 历史恢复/打开回归（0.0.30）：拆模块后若工厂 `create(env)` 早于另一模块装配，任何来自后者的回调不能按值捕获（会得到 `undefined`，表现为列表能显示但点击报 `openConversation is not a function`，只有报错时还可能报 `appendTurnErrorBox is not a function`）；必须用运行期延迟桥接并在真实刷新后点击验证。最小验证至少包含：发送后 IndexedDB 有 v6 记录；刷新恢复当前标题与已渲染消息；点击侧栏现有会话能打开；仅含 error 的会话和仅一个 step 的会话都能从列表/刷新打开。CSS 模块移动目录后所有 `url(...)` 必须按新文件位置重算相对路径（`css/agent/foundation.css` 的字体应为 `../../fonts/...`）。

## 8. 代码与测试经验

- 原生 JavaScript，维持各文件现有风格（多数为 IIFE + `var` + 显式 DOM 操作）；不要临时引入框架/打包器。新第三方代码必须本地化、附 LICENSE，并记录到 `package.json` 和维护说明；能用现有本地库就不要新依赖。
- 编辑前读文件。优先小范围补丁，不要整文件重排。Windows 下工具输出可能受默认代码页影响，中文读写/输出用 UTF-8（Node/Python 默认更稳，PowerShell 注意编码）。
- 最低验证：`node --check agent.js`、`node --check js/agent/ai-client.js`、`node --check js/app/content.js`、`node --check js/markdown.js`（按改动选择），`git diff --check`，以及改过的文本文件无尾随空格。JSON/ZIP 用 `JSON.parse`、Python `zipfile` 或等价方式验证完整性（CRC、解压后大小、JSON↔JSONL events 一致）。
- 现有仓库没有常驻测试框架。复杂改动做临时真实浏览器回归（headless Edge/Chromium + CDP 或等价），优先用 Node/Python 起本地静态服务。**用户明确允许以后测试直接发真实请求**：AI 相关回归可以走真实代理、真实模型流式响应和真实 TTS，不再强制 mock fetch/SSE 或预置假 Token；真实请求用于验证端到端行为，不要用 mock 结果冒充真实请求结论，并记录所用模型和实际结果。不要将 API Key、代理 Token 或私密会话写进测试日志、截图或提交。为了稳定复现超时、断流、空响应、重试等待、取消、心跳或异常结束等分支，仍可临时 mock `fetch`/SSE/TTS 或使用可控计时器；也可用真实请求覆盖对应的正常路径。
- AI 回归必须覆盖：新请求写入事件 schema；旧 v1/v2/v3/v4 localStorage 与旧 IndexedDB 迁移；刷新后幂等；真实 UI 的思考和输出；重试/最终失败；模型切换上下文注入（首轮/仅改强度/A-B-A 不写 notice，真实换路由的下一步请求在真人输入后写带 source.form='notice' 的 user/message，同模型后续重放一次不重复、旧 notice 保留；重载后 summary/正文仍在；过程行与轨迹只显示实际 notice，不出现自创切换横幅）；停止生成（有前缀→interrupted assistant/message、零内容→空 assistant/attempt、重试等待中停止→不发下一次请求、刷新与继续发送）；ask_user_question 工具（提供的 schema 精确透传；流式多段 tool_calls 拼接；推荐项预选/去后缀、单选自动前进、多选+自定义、跳过、分页与取消；`assistant/message` 的 `tool-call` 块、`tool/call`、`tool/result` 的 callId 配对与 sourceEventSeqs；同轮 step 2 的 assistant/tool/user 请求历史；取消/非法参数错误结果；重载后 JSON 中 summary/工具结果与气泡恢复）；轨迹详情“原始”保留未渲染 Markdown、“JSON”树根/内部对象与数组可独立折叠展开且不丢数据；390×844 移动端轨迹用真实坐标点按覆盖列表行/时间线/搜索/轮次收起展开/实际时间切换、详情卡片与遮罩的真实命中关系、五页签切换、内容滚动、JSON 分支展开、关闭按钮/点外部关闭，并确认桌面 inline sticky 布局不变；Markdown/复制导出；导出归档真实可解压且根目录 `tips.txt` 文案/编码精确。注意：
  - `waitFor` 等待页面/恢复完成不能只看 DOM 标签已存在（脚本还没跑完）；用历史渲染或 `.session-empty` 等状态。
  - `assistant/message` 的正文是异步流式追加；完成后 `.reasoning-body` 可能仍隐藏且内容为空，点 `.reasoning-row` 才懒填充，不能因此判定数据丢失。
  - 下载测试不能只检查点击；应拿到实际文件并用解压库验证。临时 `profile/`、下载包、日志、截图都放 `_tmp_*`，结束后按绝对路径确认删除，并在 status 确认无残留。
- 改功能后跑相关回归；不要只凭 `node --check` 声称功能可用。报告时写清已验证什么、哪些没验证（例如网络不可达的域名不能声称实测连通）。

## 9. 文档同步清单

改动涉及下列内容时，同步更新本仓库根目录的维护说明（必要时也更新本文件）：

- 页面行为/布局/快捷键/菜单/统计口径；
- API 地址、代理/上游、域名清单、TTS/搜索/OCR/ASR 等工具接口；
- `package.json` 依赖、第三方 vendor 文件及许可证；
- 历史事件类型、字段、版本、迁移、缓存键、导出格式；
- 版本号与 URL 参数规则。

如果经验与上面的规则冲突，以用户最新明确要求为准，并把新规则补进本文件和维护说明，避免下一个接手者重复踩坑。
