/**
 * 根据 docs/.vitepress/data 中的结构化语料生成 Markdown 页面。
 * 运行：node scripts/generate-pages.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dynasties, stats } from '../docs/.vitepress/data/corpus.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

// ---------- 进度显示 ----------
// 预先统计本次要写入的文件总数：
//   总览页 1 + 各朝代首页 N + 每位作者（主页 + 生平）2 页 + 每篇作品 1 页
const totalFiles =
  1 +
  dynasties.length +
  dynasties.reduce(
    (sum, d) => sum + d.poets.reduce((n, p) => n + 2 + p.works.length, 0),
    0
  )
const BAR_WIDTH = 20
let writtenCount = 0
let lastPercent = -1
let progressShown = false

// 进度模式：默认单行覆盖；设 GEN_PROGRESS=off 可关闭中间进度（仅保留结束汇总）。
//
// 关键：进度行刻意只用 ASCII 且宽度固定（约 30 列）。
// 之前的版本含中文「生成中」和 █░ 方块——这些在终端里占 2 列，加上长路径后
// 实际显示宽度远超终端列宽，触发自动折行；而 \r 只能回到「折行后的物理行」行首，
// 于是每刷新一次就多占一行，越堆越多（表现为刷屏）。纯 ASCII 短行不会折行，\r 即可稳定覆盖。
function renderProgress() {
  writtenCount++
  const percent = Math.floor((writtenCount / totalFiles) * 100)
  // 仅在百分比变化时刷新，避免每个文件都写 stdout（约 4000 次无谓 I/O）
  if (percent === lastPercent && writtenCount !== totalFiles) return
  lastPercent = percent

  const mode = process.env.GEN_PROGRESS || 'on'
  if (mode === 'off') return

  const filled = Math.round((percent / 100) * BAR_WIDTH)
  const bar = '='.repeat(filled) + '-'.repeat(BAR_WIDTH - filled)
  const line = `[${bar}] ${String(percent).padStart(3)}% ${writtenCount}/${totalFiles}`

  // \r 回到行首覆盖同一行；行宽固定且远小于终端宽度，不会折行
  process.stdout.write('\r' + line)
  progressShown = true
}

function write(rel, content) {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content, 'utf8')
  renderProgress()
}

function esc(s = '') {
  // 避免正文中的方括号被误解析为 Markdown 链接
  return String(s).replace(/\[/g, '\\[').replace(/\]/g, '\\]')
}

// 把以 \n 分隔的多行文本渲染成独立行：每行行尾加两空格形成 Markdown 硬换行（<br>）。
// 用于注释——一条注释一行，行间紧凑。空内容返回空串，供上层跳过整段。
// 注意 VitePress 默认 breaks=false，单个 \n 会被折叠为空格，故必须显式加行尾双空格。
function escLines(text) {
  if (text == null || !String(text).trim()) return ''
  return String(text)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => esc(line) + '  ')
    .join('\n')
    .trimEnd()
}

// 把以 \n 分隔的多段文本渲染成多个 Markdown 段落（段间空行 → 多个 <p>，段间留白）。
// 用于赏析——每段是独立文章段落，比硬换行更透气。空内容同样返回空串。
function escParagraphs(text) {
  if (text == null || !String(text).trim()) return ''
  return String(text)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => esc(line))
    .join('\n\n')
}

// ---------- 诗歌总览 ----------
// 典籍（id=jingji）单列一档：作者条目总数 = 各朝代诗人 + 典籍部数。
const classics = dynasties.find((d) => d.id === 'jingji')
const classicCount = classics?.poets.length ?? 0
const poetCount = stats.poetCount - classicCount
const dynastyCount = stats.dynastyCount - 1

write(
  'docs/poetry/index.md',
  `# 历代诗文总览

::: tip 阅读指引
顶部导航按**朝代与典籍**划分，将鼠标悬浮在分类上即可展开其下的全部作者。点击作者进入其内容页，左侧侧边栏第一项为「简介」，其后依次列出全部作品。
:::

## 分类索引

| 分类 | 年代 | 主题 | 收录条目 |
| --- | --- | --- | --- |
${dynasties
  .map(
    (d) =>
      `| [${d.name}](/poetry/${d.id}/) | ${d.years} | ${d.slogan} | ${d.poets.length} ${d.id === 'jingji' ? '部' : '位'} |`
  )
  .join('\n')}

## 数据规模

本站当前收录 **${dynastyCount} 个朝代 + 典籍**，共 **${poetCount} 位诗人与 ${classicCount} 部典籍**（合计 ${stats.poetCount} 位作者条目）、**${stats.workCount} 篇作品**。
`
)

// ---------- 朝代首页 ----------
for (const d of dynasties) {
  const poetRows = d.poets
    .map(
      (p) =>
        `| [${p.name}](/poetry/${d.id}/${p.id}/) | ${p.title} | ${p.years} | ${p.works.length} 篇 |`
    )
    .join('\n')

  write(
    `docs/poetry/${d.id}/index.md`,
    `# ${d.name}

> ${d.slogan}

${d.intro}

## 本朝诗人

| 诗人 | 称号 | 生卒 | 收录作品 |
| --- | --- | --- | --- |
${poetRows}

## 选读

${d.poets
  .slice(0, 3)
  .map((p) => {
    const w = p.works[0]
    if (!w) return ''
    return `- **[${w.title}](/poetry/${d.id}/${p.id}/${w.id})** —— ${p.name}：${esc(w.text[0] || '')}`
  })
  .filter(Boolean)
  .join('\n')}
`
  )
}

// ---------- 诗人内容页 / 生平页 / 作品页 ----------
for (const d of dynasties) {
  for (const p of d.poets) {
    const base = `poetry/${d.id}/${p.id}`

    // 诗人内容页（入口）
    write(
      `docs/${base}/index.md`,
      `# ${p.name}

| 字号 | 生卒 | 称号 |
| --- | --- | --- |
| ${p.zi || '—'}${p.hao && p.hao !== p.zi ? ' · ' + p.hao : ''} | ${p.years} | ${p.title} |

> **标签**：${p.tags.join(' · ')}

${p.bio[0]}

::: info 了解更多
左侧侧边栏第一项 **「简介」** 为详细生平介绍，其后为本站收录的全部作品。
:::
`
    )

    // 诗人生平页
    write(
      `docs/${base}/biography.md`,
      `# 简介

> ${p.title} ｜ ${p.years} ｜ ${p.tags.join(' · ')}

${p.bio.map((para) => esc(para)).join('\n\n')}

---

[← 返回 ${p.name} 主页](./index.md)
`
    )

    // 作品详情页
    for (const w of p.works) {
      // 两种版式，按作品上的 layout 字段区分：
      // - 散文（layout: 'prose'）：一个元素 = 一个段落，段间插入独立 '>' 形成空行，
      //   渲染为多个 <p>，段落之间有正常留白。数据里不再需要空字符串占位。
      // - 诗词：一个元素 = 一行，行尾两空格硬换行（<br>）；text 中的 '' 作段间隔。
      const lines =
        w.layout === 'prose'
          ? w.text.map((para) => `> ${esc(para)}`).join('\n>\n')
          : w.text
              .map((line, i, arr) => {
                if (!line) return '>'
                const nextIsLine = Boolean(arr[i + 1])
                return `> ${esc(line)}${nextIsLine ? '  ' : ''}`
              })
              .join('\n')
      // 注释、赏析各自独立判断：内容为空则连标题一起跳过，不留空标题。
      const notes = escLines(w.notes)
      const appreciation = escParagraphs(w.appreciation)
      const notesSection = notes ? `\n## 注释\n\n${notes}\n` : ''
      const appreciationSection = appreciation
        ? `\n## 赏析\n\n${appreciation}\n`
        : ''
      write(
        `docs/${base}/${w.id}.md`,
        `# ${w.title}

> **作者**：[${p.name}](./index.md) ｜ **朝代**：[${d.name}](/poetry/${d.id}/) ｜ **体裁**：${w.genre}

${lines}
${notesSection}${appreciationSection}
---

[← 返回 ${p.name} 主页](./index.md) ｜ [简介](./biography.md)
`
      )
    }
  }
}

if (progressShown) process.stdout.write('\n')
console.log(
  `生成完成：共写入 ${writtenCount} 个文件（${stats.dynastyCount} 个朝代、${stats.poetCount} 位作者、${stats.workCount} 篇作品）。`
)
