/**
 * 定向修复：为仍缺注释/赏析的诗词作品补生成，按「文件 + 作品索引」定位，避开重复 id 冲突。
 * 带超时、重试、断点续跑。生成要求 notes/appreciation 两项都非空。
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk'

const DATA = path.resolve('docs/.vitepress/data')
const PROGRESS = path.resolve('scripts/.gen-fix-progress.json')
const ENDPOINT = 'https://shicang-poetry.app.workbuddy.host'
const PUBKEY = 'wbpk_P16R0UmOXzL48UsGeFOg4w_DWgM8PL5yLk8LZgI3YP6pHsWt8SnQdNn'
const GEN_TIMEOUT = parseInt(process.env.GEN_TIMEOUT || '180000', 10)

const cloud = createWorkBuddyCloud({ endpoint: ENDPOINT, publishableKey: PUBKEY })
const isEmpty = (a) => !Array.isArray(a) || a.length === 0 || a.every((x) => !String(x).trim())

const SYSTEM = `你是中国古典文学研究专家，为古诗文赏析网站撰写注释与赏析。要求：
1. 注释针对原文中的字词、典故、地名、制度等，每条一条，格式「词：解释」，简洁准确（20-60字），不要空泛套话；至少给出 5 条以上针对具体字词的注释。
2. 赏析为若干自然段，每段聚焦一个方面（背景、章法、情感、手法、名句等），有具体文本依据，文风清雅，不堆砌辞藻。
3. 尊重原文，不臆造事实；不确定的字词不强行解释。
4. 只输出一个 JSON 对象，形如 {"notes":["...","..."],"appreciation":["段落1","段落2"]}，notes 和 appreciation 都必须非空，不要输出任何其他文字或 Markdown 代码块标记。`

// 扫描所有数据文件，收集缺失作品（按文件+索引定位）
const jobs = []
for (const base of ['dynasties', 'classics']) {
  for (const cat of fs.readdirSync(path.join(DATA, base))) {
    const dir = path.join(DATA, base, cat)
    if (!fs.statSync(dir).isDirectory()) continue
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.mjs') || f === '_meta.mjs') continue
      const file = path.join(dir, f)
      const obj = (await import(pathToFileURL(file).href)).default
      for (let i = 0; i < (obj.works || []).length; i++) {
        const w = obj.works[i]
        // 只处理诗词（非典籍板块），且注释或赏析缺失
        if (base === 'classics') continue
        if (isEmpty(w.notes) || isEmpty(w.appreciation)) {
          jobs.push({ file, index: i, title: w.title, poetName: w.poetName, dynastyName: w.dynastyName })
        }
      }
    }
  }
}

let done = new Set()
if (fs.existsSync(PROGRESS)) {
  try { done = new Set(JSON.parse(fs.readFileSync(PROGRESS, 'utf8'))) } catch {}
}
const key = (j) => `${path.relative(DATA, j.file)}#${j.index}`
const pending = jobs.filter((j) => !done.has(key(j)))
console.error(`缺失作品 ${jobs.length}，已完成 ${done.size}，本次待生成 ${pending.length}`)

async function generateOnce(job) {
  const src = (await import(pathToFileURL(job.file).href + `?src=${Date.now()}`)).default
  const w = src.works[job.index]
  let text = (w.text || []).join('\n')
  if (text.length > 3000) text = text.slice(0, 3000) + '\n……（原文过长，以下略）'
  const prompt = `请为下面这篇文学作品撰写注释与赏析。
篇名：${w.title}${w.genre ? '\n体裁：' + w.genre : ''}
作者：${w.poetName}

原文：
${text}

请按系统要求输出 JSON（notes 注释数组、appreciation 赏析数组），两项都必须非空。`
  let answer = ''
  for await (const chunk of cloud.llm.chat.completions.create({
    model: 'hy4flash-free',
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }],
    stream: true,
    temperature: 0.7,
  })) {
    const d = chunk.choices?.[0]?.delta?.content
    if (d) answer += d
  }
  let s = answer.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a < 0 || b < 0) throw new Error('无 JSON')
  const obj = JSON.parse(s.slice(a, b + 1))
  if (!Array.isArray(obj.notes) || !Array.isArray(obj.appreciation)) throw new Error('字段缺失')
  obj.notes = obj.notes.map((x) => String(x).trim()).filter(Boolean)
  obj.appreciation = obj.appreciation.map((x) => String(x).trim()).filter(Boolean)
  if (!obj.notes.length || !obj.appreciation.length) throw new Error('注释或赏析为空')
  return obj
}

async function generate(job) {
  let timer
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('生成超时')), GEN_TIMEOUT) })
  try { return await Promise.race([generateOnce(job), timeout]) }
  finally { clearTimeout(timer) }
}

async function genWithRetry(job) {
  let last
  for (let i = 0; i <= 3; i++) {
    try { return { ok: true, data: await generate(job) } }
    catch (e) { last = e; if (i < 3) await new Promise((r) => setTimeout(r, 1000 * (i + 1))) }
  }
  return { ok: false, error: last?.message || String(last) }
}

async function pool(items, fn, n) {
  const res = new Array(items.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const idx = i++; try { res[idx] = await fn(items[idx]) } catch (e) { res[idx] = { ok: false, error: String(e) } } }
  }))
  return res
}

// 分批：按文件分组写回
const BATCH = 12
let okTotal = 0, failTotal = 0
const failures = []
for (let i = 0; i < pending.length; i += BATCH) {
  const chunk = pending.slice(i, i + BATCH)
  const results = await pool(chunk, genWithRetry, 2)
  const byFile = new Map()
  for (let j = 0; j < chunk.length; j++) {
    const job = chunk[j], r = results[j]
    if (!r.ok) { failTotal++; failures.push({ ...job, error: r.error }); continue }
    if (!byFile.has(job.file)) byFile.set(job.file, [])
    byFile.get(job.file).push({ index: job.index, data: r.data })
    okTotal++
  }
  for (const [file, list] of byFile) {
    const obj = (await import(pathToFileURL(file).href + `?t=${Date.now()}`)).default
    for (const { index, data } of list) {
      const w = obj.works[index]
      if (isEmpty(w.notes)) w.notes = data.notes
      if (isEmpty(w.appreciation)) w.appreciation = data.appreciation
    }
    fs.writeFileSync(file, `export default ${JSON.stringify(obj, null, 2)}\n`, 'utf8')
  }
  for (let j = 0; j < chunk.length; j++) if (results[j].ok) done.add(key(chunk[j]))
  fs.writeFileSync(PROGRESS, JSON.stringify([...done]), 'utf8')
  console.error(`进度 ${Math.min(i + BATCH, pending.length)}/${pending.length} | 成功 ${okTotal} 失败 ${failTotal}`)
}
console.error(`完成：成功 ${okTotal} 失败 ${failTotal}`)
if (failures.length) {
  fs.writeFileSync(path.resolve('scripts/.gen-fix-failures.json'), JSON.stringify(failures, null, 2), 'utf8')
  for (const f of failures) console.error('  失败:', f.title, f.poetName, '|', String(f.error).slice(0, 60))
}
