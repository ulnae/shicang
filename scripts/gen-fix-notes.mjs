/**
 * 替换先秦 331 篇的占位注释（"出自《…》…注释与赏析从略"），保留已生成的赏析。
 * 按「文件 + 作品索引」定位，避开重复 id 冲突。带超时、重试、断点续跑。
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk'

const DATA = path.resolve('docs/.vitepress/data')
const PROGRESS = path.resolve('scripts/.gen-fix-notes-progress.json')
const ENDPOINT = 'https://shicang-poetry.app.workbuddy.host'
const PUBKEY = 'wbpk_P16R0UmOXzL48UsGeFOg4w_DWgM8PL5yLk8LZgI3YP6pHsWt8SnQdNn'
const GEN_TIMEOUT = parseInt(process.env.GEN_TIMEOUT || '120000', 10)

const cloud = createWorkBuddyCloud({ endpoint: ENDPOINT, publishableKey: PUBKEY })
const isPlaceholder = (w) => Array.isArray(w.notes) && w.notes.length > 0 && w.notes.some((n) => /从略|据公开|数据库整理/.test(n))

const SYSTEM = `你是中国古典文学研究专家，通晓训诂，为古诗文赏析网站撰写注释。要求：
1. 针对原文中的字词、典故、地名、器物、制度等逐条注释，每条一条，格式「词：解释」，简洁准确（15-50字）。
2. 要覆盖原文中真正需要解释的关键词，不要写"出自某书""注释从略"这类空话。
3. 尊重原文，不臆造事实；不确定的字词不强行解释。
4. 只输出一个 JSON 对象，形如 {"notes":["词：解释","词：解释"],"appreciation":[]}，notes 非空，appreciation 固定为空数组，不要输出任何其他文字或 Markdown 代码块标记。`

// 扫描：只选先秦占位注释作品
const jobs = []
for (const cat of fs.readdirSync(path.join(DATA, 'dynasties'))) {
  const dir = path.join(DATA, 'dynasties', cat)
  if (!fs.statSync(dir).isDirectory()) continue
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.mjs') || f === '_meta.mjs') continue
    const file = path.join(dir, f)
    const obj = (await import(pathToFileURL(file).href)).default
    for (let i = 0; i < (obj.works || []).length; i++) {
      const w = obj.works[i]
      // 直接按占位注释特征筛选（作者文件里没有 dynastyId 字段，仅先秦作品用此类占位注释）
      if (isPlaceholder(w)) {
        jobs.push({ file, index: i, title: w.title, poetName: w.poetName })
      }
    }
  }
}

let done = new Set()
if (fs.existsSync(PROGRESS)) { try { done = new Set(JSON.parse(fs.readFileSync(PROGRESS, 'utf8'))) } catch {} }
const key = (j) => `${path.relative(DATA, j.file)}#${j.index}`
const pending = jobs.filter((j) => !done.has(key(j)))
console.error(`占位注释作品 ${jobs.length}，已完成 ${done.size}，本次待生成 ${pending.length}`)

async function generateOnce(job) {
  const src = (await import(pathToFileURL(job.file).href + `?src=${Date.now()}`)).default
  const w = src.works[job.index]
  let text = (w.text || []).join('\n')
  if (text.length > 2500) text = text.slice(0, 2500)
  const prompt = `请为下面这篇古诗文撰写字词注释。
篇名：${w.title}${w.genre ? '\n体裁：' + w.genre : ''}
作者：${w.poetName}

原文：
${text}

请按系统要求输出 JSON：{"notes":["词：解释",...],"appreciation":[]}，只写针对原文具体字词的注释，少则三五条，多则十几条，不要写出处说明或套话。`
  let answer = ''
  for await (const chunk of cloud.llm.chat.completions.create({
    model: 'hy4flash-free',
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }],
    stream: true, temperature: 0.7,
  })) {
    const d = chunk.choices?.[0]?.delta?.content
    if (d) answer += d
  }
  let s = answer.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a < 0 || b < 0) throw new Error('无 JSON')
  const obj = JSON.parse(s.slice(a, b + 1))
  if (!Array.isArray(obj.notes)) throw new Error('notes 缺失')
  obj.notes = obj.notes.map((x) => String(x).trim()).filter(Boolean)
  if (!obj.notes.length) throw new Error('notes 为空')
  return obj
}

async function generate(job) {
  let timer
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('生成超时')), GEN_TIMEOUT) })
  try { return await Promise.race([generateOnce(job), timeout]) } finally { clearTimeout(timer) }
}
async function genWithRetry(job) {
  let last
  for (let i = 0; i <= 3; i++) {
    try { return { ok: true, data: await generate(job) } }
    catch (e) { last = e; if (i < 3) await new Promise((r) => setTimeout(r, 800 * (i + 1))) }
  }
  return { ok: false, error: last?.message || String(last) }
}
async function pool(items, fn, n) {
  const res = new Array(items.length); let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const idx = i++; try { res[idx] = await fn(items[idx]) } catch (e) { res[idx] = { ok: false, error: String(e) } } }
  }))
  return res
}

const BATCH = 20
let okTotal = 0, failTotal = 0
const failures = []
for (let i = 0; i < pending.length; i += BATCH) {
  const chunk = pending.slice(i, i + BATCH)
  const results = await pool(chunk, genWithRetry, 4)
  const byFile = new Map()
  for (let j = 0; j < chunk.length; j++) {
    const job = chunk[j], r = results[j]
    if (!r.ok) { failTotal++; failures.push({ ...job, error: r.error }); continue }
    if (!byFile.has(job.file)) byFile.set(job.file, [])
    byFile.get(job.file).push({ index: job.index, notes: r.data.notes })
    okTotal++
  }
  for (const [file, list] of byFile) {
    const obj = (await import(pathToFileURL(file).href + `?t=${Date.now()}`)).default
    for (const { index, notes } of list) obj.works[index].notes = notes
    fs.writeFileSync(file, `export default ${JSON.stringify(obj, null, 2)}\n`, 'utf8')
  }
  for (let j = 0; j < chunk.length; j++) if (results[j].ok) done.add(key(chunk[j]))
  fs.writeFileSync(PROGRESS, JSON.stringify([...done]), 'utf8')
  console.error(`进度 ${Math.min(i + BATCH, pending.length)}/${pending.length} | 成功 ${okTotal} 失败 ${failTotal}`)
}
console.error(`完成：成功 ${okTotal} 失败 ${failTotal}`)
if (failures.length) {
  fs.writeFileSync(path.resolve('scripts/.gen-fix-notes-failures.json'), JSON.stringify(failures, null, 2), 'utf8')
  for (const f of failures) console.error('  失败:', f.title, f.poetName, '|', String(f.error).slice(0, 60))
}
