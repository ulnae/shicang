import { defineConfig } from 'vitepress'
import process from 'node:process'
import { dynasties, stats, poetPath, workPath } from './data/corpus.mjs'

// 顶部导航：每个朝代一个菜单项，悬浮展开该朝代全部诗人
const dynastyNav = dynasties.map((d) => ({
  text: d.name,
  items: d.poets.map((p) => ({
    text: p.name,
    link: poetPath(d.id, p.id),
    desc: p.title
  }))
}))

// 每位诗人独立侧边栏：首项为「简介」，其后为全部作品；分组直接用诗人名
const poetSidebar = {}
for (const d of dynasties) {
  for (const p of d.poets) {
    poetSidebar[`/poetry/${d.id}/${p.id}/`] = [
      {
        text: p.name,
        items: [
          { text: '主页', link: poetPath(d.id, p.id) },
          { text: '简介', link: `/poetry/${d.id}/${p.id}/biography` }
        ]
      },
      {
        text: '作品',
        items: p.works.map((w) => ({
          text: w.title,
          link: workPath(d.id, p.id, w.id)
        }))
      }
    ]
  }
  // 朝代总览页侧边栏
  poetSidebar[`/poetry/${d.id}/`] = [
    {
      text: d.name,
      items: d.poets.map((p) => ({
        text: p.name,
        link: poetPath(d.id, p.id)
      }))
    }
  ]
}

// GitHub Pages 项目站点路径为 /<仓库名>/，通过环境变量注入。
// 本地开发不设置 BASE_PATH，默认根路径 '/'。
// 部署时 Actions 传入 BASE_PATH=/<仓库名>/（带首尾斜杠）。
// 若使用自定义域名或 <用户名>.github.io 用户站点，将 BASE_PATH 设为 '/' 即可。
const rawBase = process.env.BASE_PATH
const base =
  rawBase && rawBase !== '/'
    ? `/${rawBase.replace(/^\/+|\/+$/g, '')}/`
    : '/'

// 本地搜索索引分段：VitePress 默认会把每页全文（含典籍正文、注释、赏析）
// 编入索引，本站点产物约 22MB / 309 万字，点击搜索时主线程反序列化造成卡顿。
// 这里按页面类型裁剪，保留真正需要全文检索的内容：
//   · 诗词作品页：保留「原文」正文，注释 / 赏析不索引
//   · 典籍作品页：仅索引标题（正文数百万字不做全文检索）
// 其余页面沿用默认分段逻辑。
function splitSearchSections(path: string, html: string) {
  const isClassic = path.replace(/\\/g, '/').includes('/jingji/')
  const headingRegex = /<h(\d*).*?>(.*?<a.*? href="#.*?".*?>.*?<\/a>)<\/h\1>/gi
  const headingContentRegex = /(.*?)<a.*? href="#(.*?)".*?>.*?<\/a>/i
  const stripTags = (s: string) => s.replace(/<[^>]*>/g, '')

  const result = html.split(headingRegex)
  result.shift()
  const sections: { anchor: string; titles: string[]; text: string }[] = []
  let parentTitles: string[] = []

  for (let i = 0; i < result.length; i += 3) {
    const level = parseInt(result[i]) - 1
    const m = headingContentRegex.exec(result[i + 1])
    const title = stripTags(m?.[1] ?? '').trim()
    const anchor = m?.[2] ?? ''
    const content = result[i + 2]
    if (!title || !content) continue

    // 典籍页仅保留 h1 标题段（作品名 + 作者信息），正文/注释/赏析全部跳过
    if (isClassic && level > 0) continue
    // 诗词页的注释、赏析不进索引
    if (title === '注释' || title === '赏析') continue

    let titles = parentTitles.slice(0, level)
    titles[level] = title
    titles = titles.filter(Boolean)
    sections.push({ anchor, titles, text: stripTags(content) })

    if (level === 0) parentTitles = [title]
    else parentTitles[level] = title
  }
  return sections
}

export default defineConfig({
  // 构建缓存目录：可用 VP_CACHE_DIR 环境变量指向全新目录，
  // 避免 VitePress 启动时批量清理旧缓存触发本机安全删除钩子拦截
  cacheDir: process.env.VP_CACHE_DIR || undefined,
  // 把全站页面 hash map（约 275KB）抽成独立 chunk 共享，
  // 不再内联进每个 HTML（否则 4174 页 × 688KB → 产物 3.4GB，构建写盘极慢）
  metaChunk: true,
  // 本机 6 核 CPU，默认并发 64 过高（争抢 CPU/内存、上下文切换开销大）
  buildConcurrency: 8,
  base,
  title: '诗藏',
  description: `收录${stats.dynastyCount}个分类、${stats.poetCount}位作者、${stats.workCount}篇作品，按朝代与分类系统整理。`,
  lang: 'zh-CN',
  lastUpdated: false,
  cleanUrls: true,
  head: [
    // 图标路径需带 base 前缀：部署到 GH Pages 项目站点（/shicang/）时，
    // 若写成 /favicon.svg 会错误地请求站点根目录，导致 404。
    ['link', { rel: 'icon', href: `${base}favicon-32.png`, sizes: '32x32' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }],
    ['meta', { name: 'theme-color', content: '#3c8772' }],
    ['meta', { name: 'keywords', content: '诗词,古诗,唐诗,宋词,元曲,诗人,文学,古典文学' }],
    // Logo 为透明底黑色图形（明月波纹），暗色模式下导航栏同为深色，需反色为白色图形；
    // favicon.svg 内置 prefers-color-scheme 媒体查询，标签页图标无需此处理
    [
      'style',
      {},
      '.dark img[src$="logo.svg"]{filter:invert(1)}'
    ]
  ],

  themeConfig: {
    logo: '/logo.svg',
    siteTitle: '诗藏',

    nav: [
      { text: '首页', link: '/' },
      ...dynastyNav,
      { text: '收录分析', link: '/散文收录缺口分析' },
      { text: '关于', link: '/about' }
    ],

    sidebar: {
      '/poetry/': [
        { text: '总览', link: '/poetry/' },
        {
          text: '朝代',
          items: dynasties.map((d) => ({ text: d.name, link: `/poetry/${d.id}/` }))
        }
      ],
      ...poetSidebar
    },

    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    search: {
      provider: 'local',
      options: {
        translations: { button: { buttonText: '搜索诗词', buttonAriaLabel: '搜索' } },
        // 官方分段钩子：控制哪些内容进入索引。fields 保持默认三字段不动，
        // 避免重演「只留标题、正文检索失效」的问题。
        miniSearch: { _splitIntoSections: splitSearchSections }
      }
    },
    footer: {
      message: '诗藏 · 历代诗文',
      copyright: 'Copyright © 2026 诗藏'
    }
  }
})
