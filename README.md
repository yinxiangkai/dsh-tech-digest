# 技术速览（dsh-tech-digest）

DSH 左侧栏插件：按你配置的信息源和关注方向定时抓取内容，用你选择的模型打分精排，取前十条写成中文概述；每条都可以清洗成 Markdown，存到你指定的本地目录。

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## 它解决什么

- 不用每天手动刷 vLLM / SGLang / NVIDIA / 魔搭 / arXiv / Hacker News / GitHub。
- 抓取、去重、时效过滤、模型精排、中文概述、未读提醒都在一个面板里完成。
- 看中的内容一键存成本地 Markdown，全文 + 标签 + 摘要 + 原文链接，方便进 Obsidian 等笔记库。

## 安装

### 从 GitHub 源码安装

```sh
dsh plugin --profile web add github:yinxiangkai/dsh-tech-digest
```



### 从 npm 安装（发布后）

```sh
dsh plugin --profile web add dsh-tech-digest
```

安装后刷新 DSH Web 页面，左侧栏出现「技术速览」。首次打开先到「设置」选模型、保存目录、推送周期；「信息源」「方向」按需调整，点右上角「立即生成」跑第一期。

## 功能

- **信息源可配**：RSS / Atom（含 arXiv）、GitHub Releases、GitHub Trending（搜索 API）、Hacker News、魔搭社区。预置 vLLM、SGLang、NVIDIA、魔搭、arXiv、HN、GitHub，全部可增删改、禁用、设权重、单独测试。
- **方向可配**：名称 + 1–5 权重 + 可选关键词；模型按方向打 0–100 分并给理由与标签。
- **定时**：每天 / 工作日 / 每周指定几天 + 时间 + IANA 时区；DSH 运行期间到点后台生成，没开时下次启动补跑最近一次。
- **页面内推送**：生成完成后最新一期出现在面板，侧栏图标出现未读圆点；不发聊天消息、不打扰会话。
- **十条速览**：默认最多 10 条、单源最多 3 条、30 天内推过的不再推；每条含分数、推荐理由、标签、2–3 句概述、3 个要点、一句「为什么值得看」。
- **存为 Markdown**：文件名和目录由你填；Readability 提取 + Turndown 转 Markdown，frontmatter 带 tags / score / summary / points / url；抓不到正文时保存摘要和原文链接并标注。

## 能力分类

- 一级：**工作流与自动化**（`workflow`）
- 二级：**定时与触发**

## 兼容与运行要求

- DSH `0.2.2-rc.5`（Web profile）。
- Node.js >= 20。
- 已在 Linux + DSH Web 验证；Host 侧依赖 `luxon`、`rss-parser`、`linkedom`、`@mozilla/readability`、`turndown`。
- 需要网络访问：各信息源、GitHub API、模型 provider（通过 DSH `ctx.llm`）。

## 权限与外部服务

- 读取你配置的公开信息源 URL（http/https）。
- 调用 DSH 已配置的模型 provider 做精排和概述（不额外保存凭据）。
- 写入你指定的本地目录，生成 `.md` 文件。
- 插件 API 复用 DSH 登录 Cookie，并校验同源、JSON 与 `x-dsh-digest: 1` 头。
- 不上传内容到除模型 provider 之外的服务。

## 真实输出（样例）

某期生成的 10 条之一：

```text
96 分 · vLLM Releases · v0.34.0
vLLM v0.34.0 是一个大版本：共 1,061 个 commit、412 位贡献者（其中 120 位新人），
新增 10 个模型。最值得注意的变化是「可扩展 KV cache」默认开启……
要点：默认按 warmup 后剩余显存分配 KV cache / Model Runner V1 移除，V2 成唯一 GPU runner /
默认 block size 改为 64，需 huggingface hub 2.0.0
标签：vLLM、KV cache、推理引擎、GPU、v0.34.0
```

保存出的 Markdown 头部：

```yaml
---
title: "v0.34.0"
source: "vLLM Releases"
url: "https://github.com/vllm-project/vllm/releases/tag/v0.34.0"
score: 96
tags:
  - "vLLM"
  - "KV cache"
  - "推理引擎"
summary: "……"
fullText: true
---
```

## 结构

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host：JSON API、定时器、生成/保存流程 |
| `lib/store.js` | 设置、信息源、方向、状态、digest、已保存记录 |
| `lib/sources.js` | RSS/Atom、GitHub、HN、魔搭适配器与去重/预筛 |
| `lib/llm.js` | 模型列表、精排与摘要调用、JSON 解析 |
| `lib/digest.js` | 一次生成的完整流水线 |
| `lib/markdown.js` | 全文提取、清洗、frontmatter、写文件 |
| `lib/schedule.js` | 时区下的下次运行时间 |
| `src/client/` | 面板 UI（React，esbuild 打包进 `client.js`） |
| `docs/DETAIL.md` | 插件市场详情页文档 |

## 开发

```sh
npm install
npm run build     # 生成 client.js
npm test          # 单元测试，不联网
```

## 已知限制

- GitHub Trending 没有公开 API，这里用 GitHub 搜索 API 取「最近 7 天创建、stars 较多」的仓库近似。
- 魔搭社区公开接口一次只返回一页且更新不频繁。
- 纯前端渲染或有反爬的网页可能抓不到正文，此时只保存摘要；论文在 arXiv / ar5iv 没有 HTML 全文时同样保存摘要。
- 不下载图片、不解析 PDF、不做登录源；Markdown 图片仍为远程链接。
- 页面内推送没有系统通知，不打开面板只能看到侧栏未读圆点。
- 排序与概述由模型生成，可能误判；原文链接始终保留。

## 数据

- 插件数据：`$DSH_HOME/plugin-data/dsh-tech-digest/`（settings / sources / topics / state / digests）。
- 保存的 Markdown：你指定的目录。

## 许可证

MIT。见 [LICENSE](LICENSE)。
