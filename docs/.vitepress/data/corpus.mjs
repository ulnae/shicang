/**
 * 历代诗词曲语料总入口
 * 数据字段说明：
 *   dynasty: { id, name, years, slogan, intro, poets[] }
 *   poet:    { id, name, zi, hao, years, title, tags[], bio[], works[] }
 *   work:    { id, title, genre, text[], notes, appreciation }
 *
 * 原文主要依据公开中文古诗文数据库（github.com/chinese-poetry/chinese-poetry）
 * 及通行整理本核对；生平和赏析为本站编写。
 */

import xianqin from './dynasties/xianqin.mjs'
import hanwei from './dynasties/hanwei.mjs'
import tang from './dynasties/tang.mjs'
import wudai from './dynasties/wudai.mjs'
import song from './dynasties/song.mjs'
import yuan from './dynasties/yuan.mjs'
import ming from './dynasties/ming.mjs'
import qing from './dynasties/qing.mjs'
import jindai from './dynasties/jindai.mjs'
import jingji from './dynasties/classics/index.mjs'
import proseBlocks from './prose/index.mjs'

// 教材散文补充：按作者融入对应朝代。
// 已有作者（按 id 或 name 匹配）追加其散文作品；新作者则新建条目。
// 这样导航、侧边栏、搜索、作品页全部沿用「朝代 → 作者 → 作品」体系，无需改动生成脚本。
//
// 排版约定：散文的 text 数组「一个元素 = 一个段落」，不留空字符串分隔；
// 合并时统一打上 layout: 'prose'，由生成脚本按段渲染（段间空行）。
// 诗词仍旧「一个元素 = 一行」，行间硬换行，两者互不影响。
function mergeProse(base, blocks) {
  const asProse = (works) => works.map((w) => ({ ...w, layout: 'prose' }))
  // 同一朝代可能拆成多个数据文件（如近代散文分两批），需累积而非覆盖。
  const byDynasty = new Map()
  for (const b of blocks) {
    const list = byDynasty.get(b.dynastyId) || []
    list.push(...b.poets)
    byDynasty.set(b.dynastyId, list)
  }
  return base.map((d) => {
    const extra = byDynasty.get(d.id)
    if (!extra || !extra.length) return d
    const poets = d.poets.map((p) => ({ ...p, works: [...p.works] }))
    for (const ep of extra) {
      const existing = poets.find((p) => p.id === ep.id || p.name === ep.name)
      if (existing) {
        const ids = new Set(existing.works.map((w) => w.id))
        for (const w of asProse(ep.works)) if (!ids.has(w.id)) existing.works.push(w)
      } else {
        poets.push({ ...ep, works: asProse(ep.works) })
      }
    }
    return { ...d, poets }
  })
}

// 先秦数据已统一为单文件 xianqin.mjs，节选均已处理为全文。
export const dynasties = mergeProse(
  [
    xianqin,
    hanwei,
    tang,
    wudai,
    song,
    yuan,
    ming,
    qing,
    jindai,
    jingji
  ],
  proseBlocks
)

export const allPoets = dynasties.flatMap((d) =>
  d.poets.map((p) => ({ ...p, dynastyId: d.id, dynastyName: d.name }))
)

export const allWorks = allPoets.flatMap((p) =>
  p.works.map((w) => ({
    ...w,
    poetId: p.id,
    poetName: p.name,
    dynastyId: p.dynastyId,
    dynastyName: p.dynastyName
  }))
)

export function getDynasty(id) {
  return dynasties.find((d) => d.id === id)
}

export function getPoet(dynastyId, poetId) {
  return getDynasty(dynastyId)?.poets.find((p) => p.id === poetId)
}

export function poetPath(dynastyId, poetId) {
  return `/poetry/${dynastyId}/${poetId}/`
}

export function workPath(dynastyId, poetId, workId) {
  return `/poetry/${dynastyId}/${poetId}/${workId}`
}

export const stats = {
  dynastyCount: dynasties.length,
  poetCount: allPoets.length,
  workCount: allWorks.length
}
