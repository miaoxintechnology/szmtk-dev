# 数之谜题库：给接手 AI 的开发规则

本文件是给接手 `szmtk-dev` 仓库的 AI 编码代理阅读和执行的操作规则，优先级高于一般实现偏好。人类开发者请读[开发与维护说明](miaoxintechnology-szmtk-开发与维护说明.md)；这份说明是事实与维护手册，不是给 AI 的逐条命令。开始修改前先读完本文件，再按需查阅维护说明中的细节。请用中文和用户沟通。

## 1. 先看现状，不要覆盖别人的工作

- 开始和结束都用 `git status --short --branch` 检查工作区。这里经常有用户或其他 AI 尚未提交的改动，不要 `reset --hard`、`checkout --` 或顺手重排无关文件。
- 只提交用户明确要求提交的内容；提交前看 `git diff --stat`、`git diff --check`，提交消息沿用简洁中文，例如 `增强 AI 页面代码块、扩展排版与语音朗读`。
- `README.md` 只保留仓库名、内容仓库地址和目录结构，不放功能说明、操作手册或宣传文案。新增/移动根目录文件时只在目录树补一行。
- 详细行为、数据格式、发布流程和维护经验写在本仓库根目录的 `miaoxintechnology-szmtk-开发与维护说明.md`，不要把这些长段落搬回 README。
- 用户只让改题库时不要顺手改 AI 的版本或行为；只让改 AI 时也不要顺手改题库版本。实现范围外但发现的问题，先报告再决定是否改。

## 2. 项目边界

- 纯静态前端，无构建步骤、无后端、无框架。`node serve.mjs`、`python serve.py` 或 `start.bat` 只起本地静态服务器（默认 `http://127.0.0.1:8123/`，端口冲突递增到 8130）。
- 第三方库和字体全部放本地 `vendor/`、`fonts/`，许可证随目录保存；AI 页参考 DeepSeek Harness（DSH）的界面设计，上游 MIT 许可证与来源说明固定保存在 `vendor/deepseek-harness/LICENSE` 和同目录 `README.md`，不能删除或只写口头致谢；不要新增运行时公共 CDN、远程字体或“先 npm install 才能打开”的依赖。`package.json` 主要记录版本/启动脚本，浏览器运行不依赖安装 npm 包。
- 代码仓库是 `miaoxintechnology/szmtk-dev`；题库数据在同级 `miaoxintechnology-szmtk-content` 仓库。不要把题库数据搬进代码仓库。
- `agent.html` 只放页面骨架和 SVG 图标，`ai.js` 放 AI 交互，`ai.css` 放 AI 样式；不要把大段内联脚本/样式重新塞回 HTML。题库页的 `app.js` / `index.html` 与 AI 页要分开改，除非明确是在改共享模块。

## 3. 两套版本，各管各的

| 对象 | 权威位置 | 规则 |
|---|---|---|
| 题库前端版本 | `index.html`、`app.js` 的 `VER`、`package.json.version`；当前 `0.9.1` | 只改题库（不含 AI）时按原 SemVer 规则正常递增，并更新题库页资源和 `_v`。 |
| AI 版本 | `agent.html` 内联脚本的 `version` / `window.ZBAIVersion`、`package.json.aiVersion`；当前 `0.0.13`（起始 `0.0.0`） | 只改 AI 时递增，同时更新 `ai.css`、`ai.js`、`js/markdown.js` 的 `?v=` 以及 `agent.html` 的 `av` 规范目标。不要改题库 `VER`。 |
| AI 会话历史格式 | `ai.js` 的 `HISTORY_VERSION`、`HISTORY_KEY`；当前 `6`、`zhibank_ai_history_v6` | 结构不兼容地变化时递增版本并保留旧版本读取/迁移；禁止原地改变已发布版本的字段语义（当前为 v6）。 |
| 题库内容版本 | 同级内容仓库的 SemVer Git tag；页面用 `cv=latest` 或 `cv=<SemVer>` | 只改题库内容时在内容仓库提交、打 SemVer tag；不需要为此改代码仓库版本。 |

版本规则来自用户明确要求：

- **AI 不用 Git tag，也不用题库内容标签。** AI 版本只存在于代码、URL 的 `av=<当前版本>` 参数和资源缓存查询串中。
- 打开 AI 页时，缺失或旧的 `av` 会被 `<head>` 中的同步脚本用 `history.replaceState` 改回当前版本；保留其他 query 和 hash，不新增历史、不刷新。
- 共用模块（尤其 `js/markdown.js`）同时影响两端时，按实际影响同步递增两边版本；只是改题库而完全没碰 AI 时保持 AI 版本。
- 改 AI 后若忘记递增版本，用户会认为缓存/版本标记错误。当前 AI 版本是 `0.0.13`（`0.0.1` 为 v5 历史重构，`0.0.2` 为 ZIP 导出命名调整，`0.0.3` 为 DSH 对齐的 v6 历史，`0.0.4` 为停止生成与中断历史，`0.0.5` 为轨迹详情“原始”纯文本与“JSON”分页，`0.0.6` 为可折叠 JSON 树，`0.0.7` 为导出日志增加 `tips.txt`，`0.0.8` 为停止生成/JSON 树/导出路径补维护注释，`0.0.9` 为展开的思维链正文和输入卡片降低背景不透明度，`0.0.10` 为移动端软键盘与输入法兼容修复，`0.0.11` 为 AI 主界面内容块、控件和浮层补齐半透明底，`0.0.12` 为请求最大输出长度提高到393216 tokens，`0.0.13` 为 AI 页面注明 DSH 设计参考并收录上游 MIT 许可证）。

## 4. 题库内容、CDN 与域名

- 内容加载入口 `js/content.js`，`CONTENT_REPO = miaoxintechnology/miaoxintechnology-szmtk-content`。清单 `data/library.json` 的 `@latest` 只用于解析最新 SemVer；确定版本后后续请求固定到精确版本，切勿混用不同版本缓存。
- `CONTENT_BASES` 顺序是严格的：`fastly.jsdelivr.net` → `quantil.jsdelivr.net` → `gcore.jsdelivr.net` → `testingcf.jsdelivr.net` → `cdn.jsdmirror.com` → `cdn.jsdelivr.net` → `raw.githubusercontent.com`。**GitHub Raw 永远最后**，且它不是 jsDelivr：路径是 `<repo>/<ref>/...`，没有 `@latest`、也不返回 `x-jsd-version`。`pinnedBases()` 在已知 SemVer 时用该 tag，否则用 `main`；`baseIndex()` 必须能把不同的 Raw ref 归回同一个索引。
- 用户最新明确要求：`cdn.jsdelivr.net` 要排在前五个 CDN 之后、GitHub Raw 之前，作为第六个 CDN／倒数第二个回退源；不要把它挪到前面或删除。前五个源保留原实测顺序；调整 CDN 顺序/地址要同步 `CONTENT_BASES`、`pinnedBases`、图片 `fallbackUrls`、版本、域名单和维护说明。
- 前端生产来源是 `https://szm.miaoxintechnology.com`；AI 鉴权/代理只走 `auth.dpsk.miaoxintechnology.com/token` 和 `api.dpsk.miaoxintechnology.com`，由 `js/ai-client.js` 统一封装。代理只接受已登记的页面 Origin（当前还有两个 `.pages.dev` 白名单来源）。
- 上游是 `api.deepseek.com`，只由代理 Worker 访问；**永远不要把 API Key 写进前端、仓库、日志或提交里**。域名总表在工作区 `../涉及域名.txt`，新增/删除外部依赖时同步它和维护说明。
- 本地 `tools/build_search_indexes.py` 生成内容索引；内容改动/发布流程见维护说明第 5 节。没有用户要求不要改题库数据或替用户打 tag。

## 5. AI 功能边界

- AI 页只调用 `js/ai-client.js` 导出的接口。流式聊天是 `openAIChatStream` → 代理 `/openai/v1/chat/completions`；不要把 `fetch` 地址/鉴权逻辑散落到 `ai.js`，也不要绕过代理直连上游。
- 代理请求失败、重试、退避和 `Retry-After` 已经实现；normal 模式最多首次 + 5 次重试。重试只属于同一个 step，切会话/新请求会让旧 `turn.generation` 失效，旧回调不得再写历史。
- 生成中可点 `#stopBtn`（`aria-label`/`title`“停止生成”）取消：它中止当前 `AbortController`，也唤醒正在等待的重试计时；若已有可见 reasoning/text 前缀，冻结为 `assistant/message{...,interrupted:true}`，否则写空的 `assistant/attempt`，然后 `step/end` 与 `turn/end{reason:{kind:'aborted',reason:{kind:'user'}}}`。停止不是错误、不重试、不弹 `.turn-error`；停止后再次发送必须正常，且下一轮模型历史只带已停止回答的可见正文，不带其 reasoning。`openAIChatStream` 的 `handlers.signal` 必须传给 `proxyRequest`。
- 朗读使用 DeepSeek TTS（`deepseekTTS` → 代理 `/tools/tts` → 上游 `https://api.deepseek.com/v1/tools/tts`），不是浏览器 `speechSynthesis`。参数：`voice_id:'stella'`、`format:'pcm'`、`filter_markdown:false`；输入是已渲染回答提取的纯文本；24 kHz/16-bit/单声道 PCM 封装 WAV。超过 10,000 计费字符要分段、按 4 条/32 MB LRU 缓存；取消用 `AbortSignal`。不要恢复 Web Speech 或把工具按钮文案读出来。
- TTS 的“朗读”只读最终正式回答；停止生成留下的部分回答仍可朗读/复制其可见正文，但必须跳过 `.assistant-stopped` 这个 UI 标记。复制/TTS 只取正式正文，不包含 reasoning、错误、系统提示词或中间工具输出。分支/分叉要保留会话原始完整 `events`（包括 reasoning、attempt、usage、错误等）。
- 以下交互是用户逐项验收过的存量功能，重构时不能无意改回：本地代码高亮、代码语言原样大小写、Ubuntu Mono 代码字体、八个 Markdown 扩展、滚动条延伸到底部且输入区悬浮覆盖、输入卡片背景 `surface 40%`（`.composer-input` 本身透明）、回到底部按钮、AI 字体缩放 80%–500%、可拖动侧栏/内容宽度。改相关代码后至少做一次真实浏览器回归。
- AI 主界面透明表面：除了原本透明的正文容器，所有有底色的内容块、控件和弹层也要用 `color-mix(..., transparent)`，不能只让 `.main`/`.sidebar` 透明后又在内部铺实色。`ai.css` 末尾的“主界面透明表面”段是统一覆盖：用户气泡、附件、行内代码/代码块与顶部语言条、增删行、表头、提示卡、mark、侧栏新会话/搜索/字号聚焦、各菜单/模型/用量浮层、发送/回到底部/返回题库、Toast、错误标签及悬停态都要保持 alpha < 1。百分比是原色保留量，不是给元素设 `opacity`；原声明留作旧内核兜底。模型滑条渐变、极小状态点、公式图片白底和 logo/品牌图标属于控件或媒体自身，不作为背景表面处理，**用户明确要求 logo 保持原样**。改完用真实浏览器的 canvas 读取 `backgroundColor` 的 alpha，浅深主题分别核对，并检查悬停态。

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
  request/header (首次或配置变更时，随后 request/context)
  llm/retry / llm/retry-started (同一 step 内，可多次)
  assistant/message (成功)  或  assistant/attempt (最终失败，非表层)
  step/end{turn,step}
turn/end{turn,reason}
```

- `seq` 从 0 连续递增，`time` 是毫秒时间戳，`data` 为纯 JSON。`surfaceOp:'append'` 只加在 `system/message`、`user/message`、`assistant/message`。`assistant/attempt`、重试、模型选择、请求记录都不是表层消息。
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
- `request/header`：`{header:{config:{provider:'deepseek-official',model,maxTokens:393216,reasoningEffort}},reason:'initial'|'change'}`，仅首轮或模型/强度变化时写；随后 `request/context{provider:'deepseek-official',model,contextWindow}`。配置未变就沿用，不重复记流水账。
- `model/selection{provider:'deepseek-official',model,reasoningEffort}` 是 log-only 的模型/思考强度选择记录：换模型或只改思考强度都写；不要再写旧 `model/switch`。当前模型由历史中的 header/context/selection 投影得到；只改强度时主对话不显示“切换模型”提示，轨迹显示“切换思考强度”，下一轮会同时体现在 `request/header.reason:'change'`。
- `system/message{turn,step,message:{role:'system',content:[{type:'text',text}],source:{kind:'system-prompt',sections:[{name,state:'active',order,contentIndex}]},id}}`（每个 active section 指向对应 text block，v6 必填；可用 retired/complete/reset）；`user/message` 的 `data` 本身就是 `{role:'user',content:[{type:'text',text}],source:{kind:'user',rpcId,clientTimeZone?,form?},id}`，新消息写 `rpcId` 和可取得时的 `clientTimeZone`；不要恢复扁平的 `data.text` / `data.content:string` 写入。
- `llm/retry`：`{retryId,turn,step,provider:'deepseek-official',mode:'normal',policyKey:'normal',retry,maxRetries,delayMs,failure}`，`failure` 是 `LlmFailure`（`message`、`code` 任意数之谜/DSH 错误码；可选 `status/providerRetryAfterMs/requestId/traceId/offloadImages`），`turn/end.reason.error` 也用同一结构；`llm/retry-started{retryId,turn,step,retry}`。它们在同一个未关闭的 step 内。
- **DSH 没有单独的 `context/inject` 事件**。历史上下文在运行时从之前的 user/assistant 消息派生并随请求发送，不作为独立事件或 UI 过程步骤；不要再写 `context/inject`，也不要恢复“上下文注入 · N 条历史消息”行。旧的 `request/config`、`model/switch` 只允许出现在 v1–v4 迁移读取代码里。
- 目前未实现工具/附件采集，**不要伪造工具或图片事件**。以后加工具时沿用 DSH 形状：`assistant/message.message.content` 加 `{type:'tool-call',id,name,arguments}`，同一 `turn/step` 写 `tool/call{turn,step,callId,name,arguments}` 与 `tool/result{turn,step,message:{role:'tool',toolCallId,content:[…],isError,source:{kind:'tool',callId},id},error?}`；工具中间输出的复制/TTS 仍按“只取最终正式正文”的原则处理。

### 迁移与校验（兼容旧版本）

- 当前 `normalizeConversationEvents` 只严格接受 v6；v5 先经 `normalizeConversationEventsV5`，再 `upgradeV5EventsToV6`。v2–v4 先用 `normalizeLegacyConversationEvents`，v1 先用 `migrateLegacyConversationEvents`，再统一 `upgradeLegacyConversationEvents` → `upgradeV5EventsToV6`。读取顺序：v6 → v5 → v4 → v3（`ZB3:` lz-string）→ v2 → v1；旧 IndexedDB 记录（v1–v5）也会被接受、升级并回写 v6。
- v5 → v6 映射：provider `deepseek` → `deepseek-official`；旧 usage 的含缓存 `inputTokens` 减去 cacheRead/cacheWrite 成 disjoint 未缓存输入并补 `totalTokens=inputInclusive+output`；旧字符串 `finishReason`（`length` 等）→ `{kind:'max-tokens'}` 等对象；旧 system source 补 sections（`zhibank:system-prompt`）；保留旧 timing/timeKnown/message id。v1–v4 先映射：`request/config` → `request/header` + `request/context`（仅首/变更）；`context/inject` 丢弃；`model/switch` → `model/selection`；扁平 assistant content/reasoning → 同一 `message.content` 数组；每轮补 `step/start`、`step/end` 和稳定 legacy message id；旧重试补 `provider/policyKey`。
- 旧键 `zhibank_ai_history_v5/v4/v3/v2/v1` 只有在 v6 写入成功后才删除。不要在迁移中丢 `attempt` 的部分内容、usage、时间/错误信息，也不要改变已 v6 记录的 id/seq/字段。
- 改 schema 时按“读旧 → 转新 → 严格校验 → 写新 → 再读稳定”的方式做回归。`ai.js` 无公开测试钩子，通常用真实浏览器 + 临时 HTTP 服务/模拟代理检查 `localStorage`、IndexedDB 和 UI；测试脚本放工作区 `_tmp_*`，完成后删除干净。
- 测试启动时要等异步历史恢复结束再提交消息（空会话列表出现 `.session-empty` 或旧会话已渲染）。查看 IndexedDB 时先查 `indexedDB.databases()` 再 `open`，否则可能抢在应用前建出无 object store 的空库，把应用逼到 localStorage fallback。

## 7. UI、统计与导出

- 轨迹中每个 `assistant/message`（或最终 `assistant/attempt`）是一个实际 DSH step 的合并行：标签“助手”，同一行/检查器里同时显示 reasoning 和 text，不能再拆回“思考行 + 输出行”。`stepNumber` 只给实际 step 行；system/user/model/error 是关联说明行，默认不算步。
- 轨迹详情检查器固定五个页签：`概览 / 内容 / 用量 / 原始 / JSON`。`内容`（及概览预览）继续对 assistant 的 reasoning/text 走共享 Markdown 渲染；“原始”只显示未渲染纯文本，用 `<pre class="trajectory-inspector-pre trajectory-inspector-raw-text">` 的 `textContent` 展示，assistant 按持久化 `message.content` 块的原顺序分别显示“未渲染纯文本 · 思考/输出”，保留 `**`、`#`、反引号、代码围栏和字面 HTML，不能走 Markdown 渲染；其它记录显示其未渲染原文。`JSON` 页是数之谜 AI 专用的持久化事件视图，继续以 `trajectoryRawRecord(row)` 的 `{type,seq,time,data}` 为数据源（工具调用仍按 callId 合并 result，不增删 `surfaceOp`），用 `.trajectory-json-tree` 可折叠树呈现，不再用 `<pre>` 文本块。每个非空 object/array 对应 `.trajectory-json-node` 和一个 `.trajectory-json-toggle[aria-expanded][aria-controls]`，默认全部展开；折叠隐藏自己的 `.trajectory-json-children` 与 `.trajectory-json-closing`，行内只显示 `{…}` 或 `[…]`，内部节点可独立折叠且不改数据。数组索引不加引号，字符串用 `JSON.stringify` 转义，键/字符串/数字/布尔/null 按主题色区分；支持按钮原生 Enter/Space、`ArrowLeft` 折叠、`ArrowRight` 展开、`ArrowUp/ArrowDown` 在可见节点间移动焦点、Home/End。树自身 `max-height:300px` 且 `overflow:auto`（大对象内滚，窄屏不造成页面横向溢出），不能恢复为静态 JSON 文本框。
- 主对话仍保留 DSH 的“一个助手、一步，两处呈现”：同一个 assistant 的 reasoning 在过程区单独显示为 `.reasoning-row`（可展开，只放思考），text 留在 `.assistant-body` 作为最终回答，两者不能混成一段正文；reasoning 行不是单独的 assistant turn、不创建额外 `step/start`，也不增加统计步数。展开后的 `.reasoning-body` 必须用 `color-mix(in srgb, var(--surface-soft) 58%, transparent)` 的半透明底，保留左侧 2px 边线和圆角，让页面数学背景透出来；不能改回不透明的 `var(--surface-soft)`。只有轨迹页把同一 assistant 的 reasoning 和 text 合并到一张“助手”记录；不要因为轨迹合并就把主对话的思考行删掉或合并进回答。
- `step/start` 的数量就是统计步数；`llm/retry*`、model selection、请求配置、system/user 不另计步。正常完成、重试成功、重试耗尽失败、停止生成各占一个 step；错误是 turn 的结果，不是额外 step。
- 主对话中的 reason 面板按需展开：完成后思考正文是懒填充的，点“.reasoning-row”才显示；`.assistant-process-detail` 默认折叠。停止的过程保持可见（DSH 对 stopped 不折叠）：停止部分回答在正文末尾显示 `.assistant-stopped`“已停止”，过程摘要 `.turn-process-label` 为“已停止”；刷新后的停止显示从 v6 `interrupted` 或 aborted 结束原因投影，即使没持久化 assistant/message 也要在界面上可识别，不能用 `.turn-error` 冒充失败。改 UI 后同时检查鼠标点击、ARIA `aria-expanded`/`hidden`、键盘可达，以及刷新后从 v6 投影恢复。
- 移动端软键盘/输入法兼容：`window.resize` 和 `visualViewport.resize/scroll` 只能调用 `schedulePopoverReposition`，下一帧按当前视口重新定位已打开的 `modelPickerPopover`、`usagePopover`、`workspacePickerMenu`、`conversationMoreMenu`、`workspaceActionsMenu`、`sessionActionsMenu`，不能像旧实现那样直接关闭。手机键盘弹出/收起只改变可视高度，旧 resize 关闭会让模型选择器点开即消失、字号菜单在调整时消失；关闭仍只由点外部、Esc、选择动作或切换会话/视图触发。`#aiFontDown/#aiFontUp` 的 `mousedown.preventDefault()` 保住 `#aiFontInput` 的焦点，`stepAiFontSize` 从输入框当前数字（含尚未 change 的值）±10 并立即保存，输入框 Enter/Esc 的原行为保留。模型浮层内按钮的 mousedown 也不抢搜索框焦点，使触屏选项点击不会被键盘收起打断。所有输入和菜单快捷键先判断 `isImeComposing(event)`（`event.isComposing || event.keyCode === 229`），组合输入中的 Enter/Esc/方向键交给输入法；模型搜索与轨迹搜索在 composition 期间不筛选、不重建输入框，compositionend 后用提交文本更新，轨迹搜索重绘后还要恢复焦点和光标。
- 生成中发送按钮（`#sendBtn`）隐藏，主按钮换成同尺寸的 `#stopBtn`（蓝色圆形、`#i-stop` 方块，`aria-label`/`title`“停止生成”）；点击后先置 `turn.stopRequested` 并禁用为“正在停止生成…”，再 `AbortController.abort()`。停止请求或重试等待后，流式 `onReasoningDelta`/`onTextDelta` 必须拒绝旧增量，取消不得产生 `llm/retry`，重试等待必须用可被 abort 唤醒的计时；结案后恢复输入和 `#sendBtn`。
- 导出“会话日志”必须保持为**一个 ZIP 文件**（一个浏览器下载），不是多个下载：外层文件名必须是 `zhibank-ai-session-<session id>.zip`（用 `conversation.id`，不含标题/时间戳；非法文件名字符才替换为 `_`），内部固定为 `session.v6.json`（pretty payload `{format:'zhibank-ai-session-log',version:6,exportedAt,session:{…},events}`）、`session.v6.jsonl` 与根目录 `tips.txt`。`tips.txt` 是 UTF-8 无 BOM、无尾随换行的纯文本，内容必须精确为 `💡提示：本日志是数之谜题库AI Agent会话日志v6，不是标准DSH会话日志，仅形式相似，无法兼容。`（`AI_SESSION_LOG_TIPS`），提醒这不是标准 DSH 会话日志、仅形式相似且无法兼容；不要改文案、加前缀或扩展名。`buildSessionArchive(files, modifiedAt)` 是内置 PKZIP 写入器：UTF-8 文件名、CRC32、每项优先 `CompressionStream('deflate-raw')`、不支持或压缩后更大时回退 Store。不要无故换成外部 zip 库。
- JSONL 第一行必须是 `{type:'session',version:6,id,title,createdAt,updatedAt,workspaceId,workspaceName,aiVersion,exportedAt}`，其后每行一条持久化 v6 事件，`seq` 连续、`surfaceOp` 原样、末尾换行。改事件 schema 时 JSON、JSONL 必须同时更新。
- 未来图片/二进制附件以 `{name:'attachments/<filename>',data:Uint8Array}` 加入 `buildSessionArchive` 的 files；ZIP 已按任意字节设计。不要把二进制转字符串/塞进 JSON，也不要改回多文件下载。

## 8. 代码与测试经验

- 原生 JavaScript，维持各文件现有风格（多数为 IIFE + `var` + 显式 DOM 操作）；不要临时引入框架/打包器。新第三方代码必须本地化、附 LICENSE，并记录到 `package.json` 和维护说明；能用现有本地库就不要新依赖。
- 编辑前读文件。优先小范围补丁，不要整文件重排。Windows 下工具输出可能受默认代码页影响，中文读写/输出用 UTF-8（Node/Python 默认更稳，PowerShell 注意编码）。
- 最低验证：`node --check ai.js`、`node --check js/ai-client.js`、`node --check js/content.js`、`node --check js/markdown.js`（按改动选择），`git diff --check`，以及改过的文本文件无尾随空格。JSON/ZIP 用 `JSON.parse`、Python `zipfile` 或等价方式验证完整性（CRC、解压后大小、JSON↔JSONL events 一致）。
- 现有仓库没有常驻测试框架。复杂改动做临时真实浏览器回归（headless Edge/Chromium + CDP 或等价），优先用 Node/Python 起本地静态服务。涉及 AI 流式时要 mock 代理和 Token（预置有效形状的 sessionStorage token），不要用真实付费请求；涉及 TTS 要 mock `/tools/tts` 并在 `Audio` 解码层面验证 WAV/PCM。
- AI 回归必须覆盖：新请求写入事件 schema；旧 v1/v2/v3/v4 localStorage 与旧 IndexedDB 迁移；刷新后幂等；真实 UI 的思考和输出；重试/最终失败；模型切换；停止生成（有前缀→interrupted assistant/message、零内容→空 assistant/attempt、重试等待中停止→不发下一次请求、刷新与继续发送）；轨迹详情“原始”保留未渲染 Markdown、“JSON”树根/内部对象与数组可独立折叠展开且不丢数据；Markdown/复制导出；导出归档真实可解压且根目录 `tips.txt` 文案/编码精确。注意：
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
