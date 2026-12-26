# miaoxintechnology-szmtk

内容仓库：`miaoxintechnology/miaoxintechnology-szmtk-content`

## 目录结构

```text
index.html                    页面骨架
style.css                     样式
app.js                        交互逻辑
ai.html                       数之谜题库AI Agent（DSH 风格，已接入 DeepSeek 代理；会话历史存 localStorage）
image-viewer.css              新版图片查看器样式
js/
  ai-client.js                AI 代理客户端（ES Module，固定走 OpenAI 兼容格式）
  content.js                  内容加载、CDN 回退、进度统计、持久缓存
  image-viewer.js             新版图片查看器（缩放、平移、缩略图）
  markdown.js                 共享 Markdown / KaTeX 渲染器（题库与 AI）
  url-state.js                URL 视图状态编解码
favicon.ico                   站点图标
favicon.svg                   备用站点图标
vendor/
  katex/                      KaTeX 公式引擎及字体
  markdown-it/                Markdown 渲染器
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
README.md                     本文件
```
