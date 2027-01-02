# miaoxintechnology-szmtk

内容仓库：`https://git.miaoxintechnology.com/miaoxintechnology/miaoxintechnology-szmtk-content.git`

## 目录结构

```text
index.html                    页面骨架
style.css                     样式
app.js                        题库页面极简启动入口（仅调用 js/app/bank-runtime.js）
agent.html                    数之谜题库AI Agent（对话 / 轨迹双视图；轨迹为原创“青墨手记”视觉；模型与四档思考强度；可读 v6 session log，可导出 ZIP）
agent.css                        AI 页面样式入口（仅按顺序 @import ./css/agent/ 模块）
agent.js                         AI 页面极简启动入口（仅调用 js/agent/ai-app-runtime.js）
image-viewer.css              新版图片查看器样式
css/
  agent/
    tokens.css                DSH 派生主题 token 与字体/尺寸变量
    foundation.css            字体、基础全局与通用可聚焦样式
    layout.css                侧栏、主壳与欢迎页布局
    conversation.css          消息、Markdown、代码块与用量样式
    composer.css              输入区、提问卡、模型选择器与弹出层
    effort-slider.css         思考强度滑条
    trajectory.css            轨迹页与原创“青墨手记”视觉
    feedback.css              Toast、全局响应式与辅助提示
    background.css            不可随意改动的题库同款背景与透明表面覆盖
js/
  markdown.js                 共享 Markdown / KaTeX 渲染器（题库与 AI）
  agent/
    ai-app-runtime.js          AI 运行时装配：启动顺序、模块依赖注入与共享状态
    ai-client.js              AI 代理客户端（ES Module，固定走 OpenAI 兼容格式）
    ai-background.js          AI 数学背景动画
    ai-bootstrap.js           发送表单、主题/侧栏、浮层与快捷键绑定、历史恢复启动
    ai-core-utils.js          ID/标题/时间、usage 归一、模型档位与偏好读写
    ai-effort-slider.js       DSH 风格思考强度滑条
    ai-history-core.js        v1–v6 历史归一化、迁移、校验与请求投影
    ai-generation.js          模型流式生成、重试、工具循环与停止处理
    ai-layout-controls.js     对话宽度/侧栏宽度/AI 字号控制
    ai-model-picker.js        模型选择器与思考强度滑条装配
    ai-message-tools.js        消息时间、复制动作、代码块操作与格式化
    ai-history-store.js        IndexedDB/localStorage 历史持久化与迁移
    ai-turn-lifecycle.js       轮次错误/失败/停止记录与收尾
    ai-question-ui.js         ask_user_question 卡片与问答气泡（对齐 DSH）
    ai-session-export.js      Markdown / JSONL 导出与 ZIP 归档
    ai-session-sidebar.js     会话/工作区侧栏、列表操作、分叉与导出入口
    ai-speech.js              TTS 朗读、PCM/WAV 封装与音频缓存
    ai-trajectory.js          轨迹数据投影、时间线、表格与五页签检查器
    ai-transcript-ui.js       对话记录渲染、懒加载与分页
    ai-usage-stats.js         用量/上下文统计、回答页脚与统计弹层
  app/
    bank-background.js        题库数学背景动画
    bank-card-actions.js      卡片复制/解析/标记操作、记录导入导出、字体与主题设置
    bank-card-render.js       题库卡片、笔记编辑与评论渲染
    bank-notes.js             题库笔记与进度本地存储
    bank-runtime.js           题库运行时装配：数据、筛选、渲染与事件编排
    bank-select.js            统一自定义下拉框
    content.js                内容加载、CDN 回退、进度统计、IndexedDB + Cache Storage 持久缓存
    image-viewer.js           新版图片查看器（缩放、平移、缩略图）
    url-state.js              URL 视图状态编解码
favicon.ico                   站点图标
favicon.svg                   备用站点图标
vendor/
  deepseek-harness/           DeepSeek Harness（DSH）界面设计参考与上游 MIT 许可证（不打包 DSH 源码）
  dsh-codex-effort-slider/    DSH Codex 式思考强度滑条的改编来源（MIT，许可证见目录内 LICENSE）
  highlight.js/               highlight.js 11.13.0（BSD-3-Clause），AI 页代码块语法高亮
  katex/                      KaTeX 公式引擎及字体
  lz-string/                  lz-string 1.5.0（MIT），仅用于解码旧 v3 压缩日志并迁移到可读的 v6
  markdown-it/                Markdown 渲染器
  markdown-it-plugins/        脚注、定义列表、缩写、上下标、高亮、插入与任务列表扩展（各自许可证随文件提供）
fonts/
  noto-sans-sc-chinese-simplified-400-normal.woff2
  noto-serif-sc-chinese-simplified-400-normal.woff2
  ubuntu-mono-latin-400-normal.woff2
tools/
  build_search_indexes.py     搜索索引生成器
package.json                  启动脚本与依赖版本
serve.py                      本地服务器（Python）
serve.mjs                     本地服务器（Node.js）
start.bat                     Windows 启动脚本
AGENTS.md                     给接手 AI 的强制开发规则与操作经验
miaoxintechnology-szmtk-开发与维护说明.md  给人类开发者的详细开发与维护说明
README.md                     本文件
```
