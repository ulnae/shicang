# 诗藏 · 历代诗文

> 溯诗之源，览千年文脉。按朝代与作者系统整理的历代诗文在线阅读站。

**在线访问**：<https://ulnae.github.io/shicang/>

目前收录 **9 个朝代 + 典籍**、**281 位诗人与 65 部典籍**（合计 346 位作者条目）、**3580 篇作品**，涵盖先秦风骚、汉魏古诗、唐宋诗词、金元曲、明清及近现代旧体诗、历代散文，以及经史子集诸部典籍。每篇作品均附原文、注释与赏析，诗人和典籍设有专栏页与背景介绍。

## 收录概览

| 板块 | 年代 | 诗人 / 典籍 | 作品 |
| --- | --- | ---: | ---: |
| [先秦](https://ulnae.github.io/shicang/poetry/xianqin/) | 远古 — 前 221 年 | 24 位 | 401 篇 |
| [汉魏六朝](https://ulnae.github.io/shicang/poetry/hanwei/) | 前 206 — 589 年 | 43 位 | 99 篇 |
| [唐](https://ulnae.github.io/shicang/poetry/tang/) | 618 — 907 年 | 62 位 | 219 篇 |
| [五代](https://ulnae.github.io/shicang/poetry/wudai/) | 907 — 979 年 | 5 位 | 10 篇 |
| [宋](https://ulnae.github.io/shicang/poetry/song/) | 960 — 1279 年 | 51 位 | 161 篇 |
| [元](https://ulnae.github.io/shicang/poetry/yuan/) | 1271 — 1368 年 | 16 位 | 22 篇 |
| [明](https://ulnae.github.io/shicang/poetry/ming/) | 1368 — 1644 年 | 21 位 | 27 篇 |
| [清](https://ulnae.github.io/shicang/poetry/qing/) | 1636 — 1912 年 | 20 位 | 34 篇 |
| [近代](https://ulnae.github.io/shicang/poetry/jindai/) | 1840 — 1949 年 | 39 位 | 61 篇 |
| [典籍](https://ulnae.github.io/shicang/poetry/jingji/) | 上古 — 明清 | 65 部 | 2546 篇 |
| **合计** | — | **281 位 + 65 部**（346 条目） | **3580 篇** |

> 数据由 `docs/.vitepress/data/corpus.mjs` 实时统计，新增语料后会自动同步到站点描述与总览页；本表为静态快照，改动数据时请一并更新。

## 功能特性

- **朝代导航**：顶部导航按朝代分组，悬浮展开该朝代全部诗人；另设「典籍」入口
- **诗人 / 典籍专栏**：每位诗人或每部典籍独立页面，含背景介绍与全部作品，配专属侧边栏
- **本地搜索**：VitePress + MiniSearch，无需后端、无需联网；支持诗人 / 典籍 / 作品标题检索与**诗词正文全文检索**（典籍正文不建索引以保证响应速度）
- **评论互动**：基于 giscus（GitHub Discussions）的评论区，仅作品页显示
- **明暗主题**：自动跟随系统偏好，logo 与评论组件同步切换配色
- **简体中文**：作品正文与标题统一为简体

## 技术栈

| 组件 | 说明 |
| --- | --- |
| [VitePress](https://vitepress.dev) 1.6.4 | 静态站点框架，数据驱动页面生成；本地搜索基于 MiniSearch |
| Vue 3 / TypeScript | 默认主题扩展与评论组件（`@giscus/vue`） |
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
> - 部署到 GitHub Pages 项目站点时需设置 `BASE_PATH=/shicang/`，本地开发可不设置；完整步骤见 [DEPLOY.md](DEPLOY.md)。
> - Windows 下建议在 PowerShell 中执行构建（盘符大小写问题会导致 VitePress 渲染报错）；若本机安全删除钩子拦截缓存清理，可通过 `VP_CACHE_DIR` 指向全新缓存目录。

### 数据维护

语料按「一类一个目录，一条一个文件」组织在 `docs/.vitepress/data/` 下，由 `corpus.mjs` 扫描装配，新增作者/典籍只需按约定放文件，无需改代码：

```
docs/.vitepress/data/
├── corpus.mjs                  # 加载入口、索引与统计（不含内容）
├── dynasties/                  # 朝代板块
│   ├── tang/
│   │   ├── _meta.mjs           # 朝代元信息：order / id / name / years / slogan / intro
│   │   ├── li-bai.mjs          # 作者：order + 生平 + works；文件名即 URL 中的作者 id
│   │   └── ...
│   └── ...（xianqin / hanwei / wudai / song / yuan / ming / qing / jindai）
└── classics/                   # 典籍板块（独立于朝代，按分类组织）
    ├── _meta.mjs               # 板块元信息（id = jingji）
    ├── rujia/                  # 儒家经典：_meta.mjs + 每部典籍一个文件（文件名即书的 id）
    ├── zhuzi/  sixiang/  mengxue/  shizhuan/  wenlun/
```

- **排序**：同目录内按各条目的 `order` 字段升序，缺省排在最后；板块顺序同样由 `_meta.mjs` 的 `order` 决定（朝代 1–9，典籍 10）。
- **典籍为何不按朝代归类**：65 部书成书年代横跨先秦至清，其中《素书》《三十六计》《名贤集》《黄帝四经》等约十部年代存疑或跨代；且现有「儒家经典 / 先秦诸子 / 历代思想 / 蒙学 / 史传 / 文论」分类与朝代强交叉（蒙学跨南朝到清、历代思想跨汉到清），按朝代拆分会打散这些集合，也会让「本朝诗人」列表混入典籍。故保留典籍独立板块，仅把目录结构对齐为「分类目录 / 典籍文件」。
- **排版约定**：作品带 `layout: 'prose'` 表示 `text` 一个元素一个段落（散文，段间留白）；缺省表示一个元素一行（诗词，行间硬换行）；诗词中 `text` 的空字符串表示分阕。

修改数据后需重新生成页面：

```bash
npm run gen:data   # 根据数据文件生成诗人专辑、作品等 Markdown 页面
npm run build      # 重新构建
```

日常只需维护 `data/` 下的 `.mjs` 数据文件，页面由 `generate-pages.mjs` 全量生成。注意它只生成 `docs/poetry/` 下的页面，`index.md`、`about.md` 与本文件需手工维护。

## 项目结构

```
├── docs/
│   ├── .env                  # giscus 评论配置（VITE_GISCUS_* 环境变量）
│   ├── .vitepress/
│   │   ├── config.mts        # 站点配置（导航、侧边栏、主题扩展）
│   │   ├── data/             # 语料数据
│   │   │   ├── corpus.mjs    #   加载入口与统计
│   │   │   ├── dynasties/    #   各朝代目录（每作者一个文件）
│   │   │   └── classics/     #   典籍目录（每分类一个目录，每书一个文件）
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

评论基于 [giscus](https://giscus.app/zh-CN)，评论数据存储于 [GitHub Discussions](https://github.com/ulnae/shicang/discussions)。站点侧配置在 `docs/.env`（`VITE_GISCUS_*` 前缀，构建时内联），仓库侧要求：

1. 仓库为公开并已开启 Discussions 功能
2. 已安装 [giscus App](https://github.com/apps/giscus) 并授权本仓库
3. 根目录 `giscus.json` 限制仅 `https://ulnae.github.io` 与本地开发端口可加载评论区

评论按页面路径（pathname）映射到 General 分类下的讨论，访客可匿名评论或通过 GitHub 授权后评论。

## 内容与致谢

- 作品原文主要依据公开中文古诗文数据库 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry) 与通行整理本核对，部分参考[古诗文网](https://www.gushiwen.cn/)；统一为简体中文
- 诗人生平、注释与赏析为本站编写整理
- [VitePress](https://github.com/vuejs/vitepress) · [giscus](https://github.com/giscus/giscus)
