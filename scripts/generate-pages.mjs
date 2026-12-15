/**
 * 根据 docs/.vitepress/data 中的结构化语料生成全站 Markdown 页面。
 *
 * 页面布局：
 *   docs/poetry/index.md                     总览
 *   docs/poetry/<板块>/index.md              朝代（或典籍）首页
 *   docs/poetry/<板块>/<作者>/index.md        作者主页
 *   docs/poetry/<板块>/<作者>/biography.md    作者简介
 *   docs/poetry/<板块>/<作者>/<作品>.md       作品详情
 *
 * 运行：node scripts/generate-pages.mjs
 * 进度条：默认开启单行刷新（纯 ASCII、定宽，避免终端折行刷屏）；GEN_PROGRESS=off 可关闭。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dynasties, stats, CLASSICS_ID } from '../docs/.vitepress/data/corpus.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// ---------------------------------------------------------------- 写入器

const PAGE_COUNT =
  1 + dynasties.length + dynasties.reduce((n, d) => n + d.poets.reduce((m, p) => m + 2 + p.works.length, 0), 0)

function createWriter(total) {
  const BAR_WIDTH = 20
  const enabled = (process.env.GEN_PROGRESS || 'on') !== 'off'
  let written = 0
  let lastPercent = -1
  let shown = false

  const render = () => {
    written++
    if (!enabled) return
    const percent = Math.floor((written / total) * 100)
    if (percent === lastPercent && written !== total) return
    lastPercent = percent
    const filled = Math.round((percent / 100) * BAR_WIDTH)
    const bar = '='.repeat(filled) + '-'.repeat(BAR_WIDTH - filled)
    process.stdout.write(`\r[${bar}] ${String(percent).padStart(3)}% ${written}/${total}`)
    shown = true
  }

  return {
    write(rel, content) {
      const abs = path.join(ROOT, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, content, 'utf8')
      render()
    },
    done() {
      if (shown) process.stdout.write('\n')
      return written
    }
  }
}

// ---------------------------------------------------------------- Markdown 工具

/** 转义正文中的方括号，避免被解析为 Markdown 链接。 */
const esc = (s = '') => String(s).replace(/\[/g, '\\[').replace(/\]/g, '\\]')

/** 把数组字段（注释 / 赏析）规整为去空行的字符串数组；兼容遗留的换行字符串。 */
function toLines(value) {
  if (Array.isArray(value)) return value.map((s) => String(s ?? '').trim()).filter(Boolean)
  if (typeof value === 'string') {
    return value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

/** 注释数组 → Markdown 无序列表，每条一项。 */
function renderNotes(notes) {
  return toLines(notes)
    .map((item) => `- ${esc(item)}`)
    .join('\n')
}

/** 赏析数组 → 多个 Markdown 段落（段间空行），每段独立 <p>，阅读更透气。 */
function renderParagraphs(list) {
  return toLines(list).map((para) => esc(para)).join('\n\n')
}

/** 作品原文 → 正文段落。两种版式由作品上的 layout 字段决定：
 *  - prose：一个元素 = 一段，段间空行；
 *  - 诗词（缺省）：一个元素 = 一行，行内两空格硬换行；空字符串元素作分阕，阕间空行分段。 */
function renderText(work) {
  const lines = Array.isArray(work.text) ? work.text.map((s) => String(s ?? '').trim()) : []
  if (work.layout === 'prose') return lines.filter(Boolean).map(esc).join('\n\n')

  const stanzas = []
  let current = []
  for (const line of lines) {
    if (!line) {
      if (current.length) stanzas.push(current)
      current = []
      continue
    }
    current.push(esc(line))
  }
  if (current.length) stanzas.push(current)
  return stanzas.map((stanza) => stanza.join('  \n')).join('\n\n')
}

const section = (title, body, level = 2) => (body ? `${'#'.repeat(level)} ${title}\n\n${body}` : '')

// ---------------------------------------------------------------- 页面模板

function overviewPage() {
  const classics = dynasties.find((d) => d.id === CLASSICS_ID)
  const classicCount = classics?.poets.length ?? 0
  const poetCount = stats.poetCount - classicCount
  const dynastyCount = stats.dynastyCount - 1

  const rows = dynasties
    .map((d) => `| [${d.name}](/poetry/${d.id}/) | ${d.years} | ${d.slogan} | ${d.poets.length} ${d.id === CLASSICS_ID ? '部' : '位'} |`)
    .join('\n')

  return `# 历代诗文总览

::: tip 阅读指引
顶部导航按**朝代与典籍**划分，将鼠标悬浮在分类上即可展开其下的全部作者。点击作者进入其内容页，左侧侧边栏第一项为「简介」，其后依次列出全部作品。
:::

## 分类索引

| 分类 | 年代 | 主题 | 收录条目 |
| --- | --- | --- | --- |
${rows}

## 数据规模

本站当前收录 **${dynastyCount} 个朝代 + 典籍**，共 **${poetCount} 位诗人与 ${classicCount} 部典籍**（合计 ${stats.poetCount} 位作者条目）、**${stats.workCount} 篇作品**。
`
}

function dynastyPage(d) {
  const poetRows = d.poets
    .map((p) => `| [${p.name}](/poetry/${d.id}/${p.id}/) | ${p.title} | ${p.years} | ${p.works.length} 篇 |`)
    .join('\n')

  // 选读：前 3 位作者的首篇作品，摘录首段作为引子
  const picks = d.poets
    .slice(0, 3)
    .map((p) => {
      const w = p.works[0]
      if (!w) return ''
      return `- **[${w.title}](/poetry/${d.id}/${p.id}/${w.id})** —— ${p.name}：${esc(w.text[0] || '')}`
    })
    .filter(Boolean)
    .join('\n')

  return `# ${d.name}

> ${d.slogan}

${d.intro}

## 本朝诗人

| 诗人 | 称号 | 生卒 | 收录作品 |
| --- | --- | --- | --- |
${poetRows}

## 选读

${picks}
`
}

function poetPage(d, p) {
  const alias = `${p.zi || '—'}${p.hao && p.hao !== p.zi ? ' · ' + p.hao : ''}`

  return `# ${p.name}

| 字号 | 生卒 | 称号 |
| --- | --- | --- |
| ${alias} | ${p.years} | ${p.title} |

> **标签**：${p.tags.join(' · ')}

${p.bio[0]}

::: info 了解更多
左侧侧边栏第一项 **「简介」** 为详细生平介绍，其后为本站收录的全部作品。
:::
`
}

function biographyPage(d, p) {
  return `# 简介

> ${p.title} ｜ ${p.years} ｜ ${p.tags.join(' · ')}

${p.bio.map((para) => esc(para)).join('\n\n')}

---

[← 返回 ${p.name} 主页](./index.md)
`
}

function workPage(d, p, w) {
  const body = [
    section('原文', renderText(w)),
    section('注释', renderNotes(w.notes), 3),
    section('赏析', renderParagraphs(w.appreciation), 3)
  ]
    .filter(Boolean)
    .join('\n\n')

  return `# ${w.title}

> **作者**：[${p.name}](./index.md) ｜ **朝代**：[${d.name}](/poetry/${d.id}/) ｜ **体裁**：${w.genre}

${body}

---

[← 返回 ${p.name} 主页](./index.md) ｜ [简介](./biography.md)
`
}

// ---------------------------------------------------------------- 主流程

const out = createWriter(PAGE_COUNT)

out.write('docs/poetry/index.md', overviewPage())

for (const d of dynasties) {
  out.write(`docs/poetry/${d.id}/index.md`, dynastyPage(d))

  for (const p of d.poets) {
    const base = `docs/poetry/${d.id}/${p.id}`

    out.write(`${base}/index.md`, poetPage(d, p))
    out.write(`${base}/biography.md`, biographyPage(d, p))

    for (const w of p.works) {
      out.write(`${base}/${w.id}.md`, workPage(d, p, w))
    }
  }
}

const written = out.done()
console.log(
  `生成完成：共写入 ${written} 个文件（${stats.dynastyCount} 个朝代、${stats.poetCount} 位作者、${stats.workCount} 篇作品）。`
)
