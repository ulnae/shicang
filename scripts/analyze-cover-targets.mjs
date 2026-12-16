/**
 * 分析「上次生成」改动过的作品集合，锁定剩余待覆盖的诗词目标。
 * 对比 ff65ea5（补全前）与当前 HEAD 的 notes/appreciation 差异。
 * 用「文件相对路径 + 作品索引」唯一定位，避开重复 id 冲突。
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
    else if (e.name.endsWith('.mjs') && e.name !== '_meta.mjs' && e.name !== 'corpus.mjs') out.push(rel)
  }
  return out
}

function parse(content) {
  const i = content.indexOf('export default')
  if (i < 0) throw new Error('无 export default')
  let s = content.slice(i + 'export default'.length).trim()
  if (s.endsWith(';')) s = s.slice(0, -1).trim()
  return JSON.parse(s)
}

const files = listDataFiles(DATA)
const keyOf = (rel, idx) => `${rel}|${idx}`
const curMap = new Map()
const oldMap = new Map()

for (const rel of files) {
  const cur = parse(fs.readFileSync(path.join(DATA, rel), 'utf8'))
  let old = null
  try {
    old = parse(execSync(`git show ${OLD_REF}:docs/.vitepress/data/${rel}`, {
      encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore']
    }))
  } catch { /* 新文件：全部视为改动 */ }

  ;(cur.works || []).forEach((w, i) => {
    curMap.set(keyOf(rel, i), {
      rel, index: i, id: w.id, title: w.title,
      poetName: cur.name || '', genre: w.genre || '',
      isClassics: rel.startsWith('classics/'),
      notes: w.notes, appreciation: w.appreciation, text: w.text
    })
  })
  if (old) {
    ;(old.works || []).forEach((w, i) => {
      oldMap.set(keyOf(rel, i), { notes: w.notes, appreciation: w.appreciation })
    })
  }
}

const eq = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || [])
let poetryTotal = 0, poetryChanged = 0, classicsTotal = 0, classicsChanged = 0
const targets = []

for (const [key, cur] of curMap) {
  const old = oldMap.get(key)
  const changed = !old || !eq(old.notes, cur.notes) || !eq(old.appreciation, cur.appreciation)
  if (cur.isClassics) {
    classicsTotal++
    if (changed) classicsChanged++
  } else {
    poetryTotal++
    if (changed) poetryChanged++
    else targets.push({
      rel: cur.rel, index: cur.index, id: cur.id, title: cur.title,
      poetName: cur.poetName, genre: cur.genre, text: cur.text,
      textLen: (cur.text || []).join('').length,
      noteCount: (cur.notes || []).length,
      appCount: (cur.appreciation || []).length
    })
  }
}

console.log(JSON.stringify({ poetryTotal, poetryChanged, poetryRemaining: targets.length, classicsTotal, classicsChanged }, null, 2))

// 剩余目标分析
const lens = targets.map((t) => t.textLen).sort((a, b) => a - b)
const pct = (p) => lens[Math.floor((lens.length - 1) * p)]
console.log('原文长度: min', lens[0], '| 中位', pct(0.5), '| 90分位', pct(0.9), '| max', lens[lens.length - 1])
const noNotes = targets.filter((t) => !t.noteCount).length
const noApp = targets.filter((t) => !t.appCount).length
console.log('剩余目标中: 无注释', noNotes, '| 无赏析', noApp)

fs.writeFileSync(path.join(ROOT, 'scripts/.cover-targets.json'), JSON.stringify(targets, null, 2), 'utf8')
console.log('目标已写入 scripts/.cover-targets.json')
