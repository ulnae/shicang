/**
 * 验证 554 篇覆盖结果：
 * 1. 生成前后 notes/appreciation 全部发生变化（即目标都被替换）
 * 2. 所有作品 notes/appreciation 非空
 * 3. 全库占位注释/赏析残留
 * 4. 生成后诗词不应再有"未改动"作品（对比 ff65ea5，应全部变化）
 */
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const ROOT = process.cwd()
const DATA = path.join(ROOT, 'docs/.vitepress/data')
const OLD_REF = 'ff65ea5'

function listDataFiles(dir, base = '') {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...listDataFiles(path.join(dir, e.name), rel))
    else if (e.name.endsWith('.mjs') && !['_meta.mjs', 'corpus.mjs'].includes(e.name)) out.push(rel)
  }
  return out
}
function parse(content) {
  const i = content.indexOf('export default')
  let s = content.slice(i + 'export default'.length).trim()
  if (s.endsWith(';')) s = s.slice(0, -1).trim()
  return JSON.parse(s)
}
const eq = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || [])

const files = listDataFiles(DATA)
let poetryTotal = 0, poetryUnchanged = 0, classicsChanged = 0
let emptyNotes = 0, emptyApp = 0
const placeholderPattern = /出自《|注释与赏析从略|《[^》]+》篇名。/
let placeholderHits = 0
const keyOf = (rel, i) => `${rel}|${i}`
const oldMap = new Map()

for (const rel of files) {
  const cur = parse(fs.readFileSync(path.join(DATA, rel), 'utf8'))
  let old = null
  try { old = parse(execSync(`git show ${OLD_REF}:docs/.vitepress/data/${rel}`, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })) } catch {}
  if (old) (old.works || []).forEach((w, i) => oldMap.set(keyOf(rel, i), w))

  ;(cur.works || []).forEach((w, i) => {
    const isClassics = rel.startsWith('classics/')
    const o = oldMap.get(keyOf(rel, i))
    const changed = !o || !eq(o.notes, w.notes) || !eq(o.appreciation, w.appreciation)
    if (isClassics) { if (changed) classicsChanged++ }
    else {
      poetryTotal++
      if (!changed) poetryUnchanged++
    }
    if (!Array.isArray(w.notes) || !w.notes.length) emptyNotes++
    if (!Array.isArray(w.appreciation) || !w.appreciation.length) emptyApp++
    for (const n of w.notes || []) if (placeholderPattern.test(String(n))) placeholderHits++
    for (const a of w.appreciation || []) if (placeholderPattern.test(String(a))) placeholderHits++
  })
}

console.log(JSON.stringify({
  poetryTotal,
  poetryUnchangedAfterCover: poetryUnchanged,
  classicsChangedShouldBeZero: classicsChanged,
  emptyNotesShouldBeZero: emptyNotes,
  emptyAppShouldBeZero: emptyApp,
  placeholderHits
}, null, 2))
