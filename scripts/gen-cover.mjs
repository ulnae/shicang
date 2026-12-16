/**
 * 覆盖式生成：对 .cover-targets.json 中列出的 554 篇诗词，重新生成注释与赏析，
 * 并【强制替换】原有 notes/appreciation（与只补空的 gen-poetry-batch 不同）。
 *
 * 定位用「文件相对路径 rel + 作品索引 index」，避开全库 23 个重复 id 冲突。
 * 断点续跑：进度按 key=rel|index 记录，失败单独记录。
 *
 * 用法：
 *   node scripts/gen-cover.mjs --concurrency 3 --batch 20
 *   node scripts/gen-cover.mjs --offset 100 --limit 50       # 切片
 *   node scripts/gen-cover.mjs --reset                        # 清空进度重跑
 *   node scripts/gen-cover.mjs --retry-failures               # 只重跑上批失败项
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk'

const ROOT = process.cwd()
const DATA = path.resolve('docs/.vitepress/data')
const TARGETS = path.resolve('scripts/.cover-targets.json')
const PROGRESS = path.resolve('scripts/.gen-cover-progress.json')
const FAILURES = path.resolve('scripts/.gen-cover-failures.json')
const ENDPOINT = 'https://shicang-poetry.app.workbuddy.host'
const PUBKEY = 'wbpk_P16R0UmOXzL48UsGeFOg4w_DWgM8PL5yLk8LZgI3YP6pHsWt8SnQdNn'

const argv = process.argv.slice(2)
const arg = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def }
const has = (name) => argv.includes(name)

const model = arg('--model', 'hy4flash-free')
const concurrency = parseInt(arg('--concurrency', '3'), 10)
const batchSize = parseInt(arg('--batch', '20'), 10)
const retry = parseInt(arg('--retry', '2'), 10)
const offset = parseInt(arg('--offset', '0'), 10)
const limit = parseInt(arg('--limit', '0'), 10)
const reset = has('--reset')
const retryFailures = has('--retry-failures')

const cloud = createWorkBuddyCloud({ endpoint: ENDPOINT, publishableKey: PUBKEY })
const keyOf = (w) => `${w.rel}|${w.index}`

let allTargets = JSON.parse(fs.readFileSync(TARGETS, 'utf8'))

// 断点续跑
let done = new Set()
if (!reset && fs.existsSync(PROGRESS)) {
  try { done = new Set(JSON.parse(fs.readFileSync(PROGRESS, 'utf8'))) } catch { done = new Set() }
}

if (retryFailures) {
  const fails = fs.existsSync(FAILURES) ? JSON.parse(fs.readFileSync(FAILURES, 'utf8')) : []
  const failKeys = new Set(fails.map((f) => f.key))
  allTargets = allTargets.filter((w) => failKeys.has(keyOf(w)))
  done = new Set() // 失败项允许重试，清空本次 done 过滤
} else {
  if (offset > 0) allTargets = allTargets.slice(offset)
  if (limit > 0) allTargets = allTargets.slice(0, limit)
}

const before = allTargets.length
const targets = allTargets.filter((w) => !done.has(keyOf(w)))
console.error(`目标 ${before} 篇，已完成 ${done.size} 篇，本次待生成 ${targets.length} 篇 | 模型 ${model} 并发 ${concurrency} 批大小 ${batchSize} | 超时 ${process.env.GEN_TIMEOUT || 90000}ms`)

const SYSTEM = `你是中国古典文学研究专家，为古诗文赏析网站撰写注释与赏析。要求：
1. 注释针对原文中的字词、典故、地名、制度等，每条一条，格式「词：解释」，简洁准确（20-60字），不要空泛套话。
2. 赏析为若干自然段，每段聚焦一个方面（背景、章法、情感、手法、名句等），有具体文本依据，文风清雅，不堆砌辞藻。
3. 尊重原文，不臆造事实；不确定的字词不强行解释。
4. 只输出一个 JSON 对象，形如 {"notes":["...","..."],"appreciation":["段落1","段落2"]}，不要输出任何其他文字或 Markdown 代码块标记。`

function buildPrompt(w) {
  const text = (w.text || []).join('\n')
  const genreLine = w.genre ? `\n体裁：${w.genre}` : ''
  return `请为下面这篇文学作品撰写注释与赏析。
篇名：${w.title}${genreLine}
作者：${w.poetName}

原文：
${text}

请按系统要求输出 JSON（notes 注释数组、appreciation 赏析数组）。`
}

function parseJSON(text) {
  let s = text.trim()
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a < 0 || b < 0) throw new Error('无 JSON 对象')
  const obj = JSON.parse(s.slice(a, b + 1))
  if (!Array.isArray(obj.notes) || !Array.isArray(obj.appreciation)) throw new Error('字段缺失')
  obj.notes = obj.notes.map((x) => String(x).trim()).filter(Boolean)
  obj.appreciation = obj.appreciation.map((x) => String(x).trim()).filter(Boolean)
  if (!obj.notes.length || !obj.appreciation.length) throw new Error('注释或赏析为空')
  return obj
}

const GEN_TIMEOUT_MS = parseInt(process.env.GEN_TIMEOUT || '90000', 10)

async function generateOnce(w) {
  let answer = ''
  for await (const chunk of cloud.llm.chat.completions.create({
    model,
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: buildPrompt(w) }],
    stream: true,
    temperature: 0.7,
  })) {
    const d = chunk.choices?.[0]?.delta?.content
    if (d) answer += d
  }
  return parseJSON(answer)
}

async function generate(w) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('生成超时')), GEN_TIMEOUT_MS)
  })
  try {
    return await Promise.race([generateOnce(w), timeout])
  } finally {
    clearTimeout(timer)
  }
}

async function generateWithRetry(w) {
  let last
  for (let i = 0; i <= retry; i++) {
    try { return { ok: true, data: await generate(w) } }
    catch (e) { last = e; if (i < retry) await new Promise((r) => setTimeout(r, 800 * (i + 1))) }
  }
  return { ok: false, error: last?.message || String(last) }
}

async function pool(items, fn, n) {
  const res = new Array(items.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++
      try { res[idx] = await fn(items[idx]) }
      catch (e) { res[idx] = { ok: false, error: e?.message || String(e) } }
    }
  }))
  return res
}

async function writeBack(payloads) {
  // payloads: [{ rel, index, notes, appreciation }]，按文件分组，按 index 定位强制替换
  const byFile = new Map()
  for (const p of payloads) {
    if (!byFile.has(p.rel)) byFile.set(p.rel, new Map())
    byFile.get(p.rel).set(p.index, p)
  }
  for (const [rel, map] of byFile) {
    const file = path.join(DATA, rel)
    const obj = (await import(pathToFileURL(file).href + `?t=${Date.now()}`)).default
    for (const [indexStr, g] of map) {
      const idx = Number(indexStr)
      const w = (obj.works || [])[idx]
      if (!w) { console.error('索引越界', rel, idx); continue }
      w.notes = g.notes
      w.appreciation = g.appreciation
    }
    fs.writeFileSync(file, `export default ${JSON.stringify(obj, null, 2)}\n`, 'utf8')
  }
}

let okTotal = 0, failTotal = 0
const failures = []
for (let i = 0; i < targets.length; i += batchSize) {
  const chunk = targets.slice(i, i + batchSize)
  const results = await pool(chunk, generateWithRetry, concurrency)
  const okPayload = []
  for (let j = 0; j < chunk.length; j++) {
    if (results[j].ok) {
      const w = chunk[j]
      okPayload.push({ rel: w.rel, index: w.index, id: w.id, title: w.title, ...results[j].data }); okTotal++
    } else {
      failTotal++
      failures.push({ key: keyOf(chunk[j]), id: chunk[j].id, title: chunk[j].title, error: results[j].error })
    }
  }
  if (okPayload.length) await writeBack(okPayload)
  for (const p of okPayload) done.add(`${p.rel}|${p.index}`)
  fs.writeFileSync(PROGRESS, JSON.stringify([...done]), 'utf8')
  if (failures.length) fs.writeFileSync(FAILURES, JSON.stringify(failures, null, 2), 'utf8')
  console.error(`进度 ${Math.min(i + batchSize, targets.length)}/${targets.length} | 成功 ${okTotal} 失败 ${failTotal}`)
}

console.error(`完成：成功 ${okTotal}，失败 ${failTotal}`)
if (failures.length) {
  fs.writeFileSync(FAILURES, JSON.stringify(failures, null, 2), 'utf8')
  for (const f of failures.slice(0, 20)) console.error('  失败:', f.title, '|', String(f.error).slice(0, 100))
}
