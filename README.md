# 诗溯 · 历代诗词曲

> 溯诗之源，览千年文脉。按朝代与作者系统整理的历代诗词曲在线阅读站。

**在线访问**：<https://ulnae.github.io/shisu/>

目前收录 **9 个朝代 + 典籍**、**255 位诗人与 65 部典籍**（合计 320 位作者条目）、**3519 篇作品**，涵盖先秦风骚、汉魏古诗、唐宋诗词、金元曲、明清及近现代旧体诗，以及经史子集诸部典籍。每篇作品均附原文、注释与赏析，诗人和典籍设有专栏页与背景介绍。

## 收录概览

| 板块 | 年代 | 诗人 / 典籍 | 作品 |
| --- | --- | ---: | ---: |
| [先秦](https://ulnae.github.io/shisu/poetry/xianqin/) | 远古 — 前 221 年 | 20 位 | 388 篇 |
| [汉魏六朝](https://ulnae.github.io/shisu/poetry/hanwei/) | 前 206 — 589 年 | 38 位 | 93 篇 |
| [唐](https://ulnae.github.io/shisu/poetry/tang/) | 618 — 907 年 | 62 位 | 213 篇 |
| [五代](https://ulnae.github.io/shisu/poetry/wudai/) | 907 — 979 年 | 5 位 | 10 篇 |
| [宋](https://ulnae.github.io/shisu/poetry/song/) | 960 — 1279 年 | 49 位 | 153 篇 |
| [元](https://ulnae.github.io/shisu/poetry/yuan/) | 1271 — 1368 年 | 16 位 | 22 篇 |
| [明](https://ulnae.github.io/shisu/poetry/ming/) | 1368 — 1644 年 | 18 位 | 23 篇 |
| [清](https://ulnae.github.io/shisu/poetry/qing/) | 1636 — 1912 年 | 19 位 | 32 篇 |
| [近代](https://ulnae.github.io/shisu/poetry/jindai/) | 1840 — 1949 年 | 28 位 | 39 篇 |
| [典籍](https://ulnae.github.io/shisu/poetry/jingji/) | 上古 — 明清 | 65 部 | 2546 篇 |
| **合计** | — | **255 位 + 65 部**（320 条目） | **3519 篇** |

> 数据由 `docs/.vitepress/data/corpus.mjs` 实时统计，新增语料后会自动同步到站点描述与总览页；本表为静态快照，改动数据时请一并更新。

## 功能特性

- **朝代导航**：顶部导航按朝代分组，悬浮展开该朝代全部诗人；另设「典籍」入口
- **诗人 / 典籍专栏**：每位诗人或每部典籍独立页面，含背景介绍与全部作品，配专属侧边栏
- **全文搜索**：VitePress 本地搜索（基于 MiniSearch），支持标题与正文检索，无需后端
- **评论互动**：基于 giscus（GitHub Discussions）的评论区，仅作品页显示
- **明暗主题**：自动跟随系统偏好，logo 与评论组件同步切换配色
- **简体中文**：作品正文与标题统一为简体

## 技术栈

| 组件 | 说明 |
| --- | --- |
| [VitePress](https://vitepress.dev) 1.6.4 | 静态站点框架，数据驱动页面生成；本地搜索基于 MiniSearch |
| Vue 3 / TypeScript | 默认主题扩展与评论组件（`@giscus/vue`） |
| opentype.js | 生成站点 logo（`scripts/generate-logo.mjs`，离线一次性工具） |
| GitHub Pages + Actions | 静态托管与自动构建发布，base 路径由工作流注入 |

## 快速开始

```bash
npm install
npm run dev        # 本地开发，http://localhost:5173
```

### 构建

```bash
npm run gen:data   # 修改语料数据后先重新生成页面
npm run build      # 构建到 docs/.vitepress/dist
```

```bash
# 本机（Windows）构建示例：换个输出目录，避开删除钩子清理 dist
npm run build -- --outDir .vitepress/dist_local
```

> 注意：
> - 部署到 GitHub Pages 项目站点时需设置 `BASE_PATH=/shisu/`，本地开发可不设置；完整步骤见 [DEPLOY.md](DEPLOY.md)。
> - Windows 下建议在 PowerShell 中执行构建（盘符大小写问题会导致 VitePress 渲染报错）；若本机安全删除钩子拦截缓存清理，可通过 `VP_CACHE_DIR` 指向全新缓存目录。

### 数据维护

诗词数据以「每朝代一个 `.mjs` 文件」的形式存放在 `docs/.vitepress/data/dynasties/`，由 `corpus.mjs` 聚合；典籍数据单独放在 `dynasties/classics/` 下，按儒家、诸子、史传、文论、思想、蒙学等分类组织。修改数据后需重新生成页面：

```bash
npm run gen:data   # 根据数据文件生成诗人专辑、作品等 Markdown 页面
npm run build      # 重新构建
```

日常只需维护结构化语料数据（`dynasties/` 下的 `.mjs`），页面由 `generate-pages.mjs` 全量生成。注意它只生成 `docs/poetry/` 下的页面，`index.md`、`about.md` 与本文件需手工维护。

## 项目结构

```
├── docs/
│   ├── .env                  # giscus 评论配置（VITE_GISCUS_* 环境变量）
│   ├── .vitepress/
│   │   ├── config.mts        # 站点配置（导航、侧边栏、主题扩展）
│   │   ├── data/             # 语料数据
│   │   │   ├── corpus.mjs    #   聚合入口与统计
│   │   │   └── dynasties/    #   各朝代 .mjs + classics/ 典籍数据
│   │   ├── cache/            # VitePress 构建缓存（可由 VP_CACHE_DIR 改址）
│   │   └── theme/            # 默认主题扩展 + giscus 评论组件
│   ├── public/               # 静态资源（logo、favicon）
│   ├── poetry/               # 诗词与典籍页面（由 scripts/generate-pages.mjs 产出）
│   ├── index.md              # 首页（手工维护）
│   └── about.md              # 关于页（手工维护）
├── scripts/                  # 页面生成工具（gen:data / logo）
├── giscus.json               # giscus 来源白名单（限制仅本站可加载评论区）
├── DEPLOY.md                 # 部署说明
└── package.json
```

## 评论系统配置

评论基于 [giscus](https://giscus.app/zh-CN)，评论数据存储于 [GitHub Discussions](https://github.com/ulnae/shisu/discussions)。站点侧配置在 `docs/.env`（`VITE_GISCUS_*` 前缀，构建时内联），仓库侧要求：

1. 仓库为公开并已开启 Discussions 功能
2. 已安装 [giscus App](https://github.com/apps/giscus) 并授权本仓库
3. 根目录 `giscus.json` 限制仅 `https://ulnae.github.io` 与本地开发端口可加载评论区

评论按页面路径（pathname）映射到 General 分类下的讨论，访客可匿名评论或通过 GitHub 授权后评论。

## 内容与致谢

- 作品原文主要依据公开中文古诗文数据库 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry) 与通行整理本核对，部分参考[古诗文网](https://www.gushiwen.cn/)；统一为简体中文
- 诗人生平、注释与赏析为本站编写整理
- [VitePress](https://github.com/vuejs/vitepress) · [giscus](https://github.com/giscus/giscus)
