/**
 * 历代诗文语料总入口：扫描 data/ 下的目录结构，装配成页面生成与导航所需的数据。
 *
 * 目录约定（新增内容只需按此放文件，无需改代码）：
 *   data/dynasties/<朝代>/_meta.mjs    朝代元信息 { order, id, name, years, slogan, intro }
 *   data/dynasties/<朝代>/<作者>.mjs    一位作者 { order, id, name, zi, hao, years, title, tags, bio, works }
 *   data/classics/_meta.mjs            典籍板块元信息（结构同朝代）
 *   data/classics/<分类>/_meta.mjs      典籍分类 { order, id, name }
 *   data/classics/<分类>/<书名>.mjs     一部典籍 { order, ...同作者结构 }
 *
 * 字段约定：
 *   order   同一文件夹内的展示顺序，缺省排在最后
 *   works:  { id, title, genre, text[], notes[], appreciation[], layout? }
 *           text[]:         原文，一个元素一行（诗词）或一段（散文，见 layout）
 *           notes[]:        注释条目，每条一项（渲染为无序列表）
 *           appreciation[]: 赏析段落，每段一项（渲染为独立段落）
 *           layout: 'prose' → text 一个元素一段（散文）
 *           缺省            → text 一个元素一行（诗词）
 *
 * 原文主要依据公开中文古诗文数据库（github.com/chinese-poetry/chinese-poetry）
 * 及通行整理本核对；生平和赏析为本站编写。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const META_FILE = '_meta.mjs'
const LAST = Number.MAX_SAFE_INTEGER

// 数据目录在两种运行环境下位置不同：
// - 直接运行脚本（node scripts/*.mjs）时，import.meta.url 指向本文件所在的 data/；
// - VitePress 加载 config.mts 时会把配置打包到 docs/.vitepress/ 下的临时文件，
//   import.meta.url 指向那里，数据目录在其下的 data/。
function resolveDataDir() {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = [here, path.join(here, 'data')]
  for (let dir = process.cwd(), parent; dir !== parent; parent = dir, dir = path.dirname(dir)) {
    candidates.push(path.join(dir, 'docs', '.vitepress', 'data'))
  }
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, 'dynasties')))
  if (!found) throw new Error(`找不到数据目录，已尝试：\n${candidates.join('\n')}`)
  return found
}

const DATA_DIR = resolveDataDir()

const loadModule = async (file) => (await import(pathToFileURL(file).href)).default

function subDirs(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
}

function entryFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.mjs') && e.name !== META_FILE)
    .map((e) => e.name)
}

const withoutOrder = ({ order, ...rest }) => rest

// 读取目录下全部条目（不含 _meta.mjs），按 order 升序、同序按 id 排。
async function loadEntries(dir) {
  const entries = []
  for (const name of entryFiles(dir)) entries.push(await loadModule(path.join(dir, name)))
  entries.sort((a, b) => (a.order ?? LAST) - (b.order ?? LAST) || String(a.id).localeCompare(String(b.id)))
  return entries.map(withoutOrder)
}

// 读取一个「朝代」文件夹：_meta.mjs + 作者文件。
async function loadDynasty(dir) {
  const meta = await loadModule(path.join(dir, META_FILE))
  return { order: meta.order, value: { ...withoutOrder(meta), poets: await loadEntries(dir) } }
}

// 读取典籍：板块 _meta.mjs + 各分类文件夹（分类 _meta.mjs + 典籍文件），按分类顺序拼接。
async function loadClassics(root) {
  const meta = await loadModule(path.join(root, META_FILE))
  const categories = []
  for (const name of subDirs(root)) {
    const dir = path.join(root, name)
    const cat = await loadModule(path.join(dir, META_FILE))
    categories.push({ order: cat.order, value: await loadEntries(dir) })
  }
  categories.sort((a, b) => (a.order ?? LAST) - (b.order ?? LAST))
  return { order: meta.order, value: { ...withoutOrder(meta), poets: categories.flatMap((c) => c.value) } }
}

const sections = []
for (const name of subDirs(path.join(DATA_DIR, 'dynasties'))) {
  sections.push(await loadDynasty(path.join(DATA_DIR, 'dynasties', name)))
}
sections.push(await loadClassics(path.join(DATA_DIR, 'classics')))
sections.sort((a, b) => (a.order ?? LAST) - (b.order ?? LAST))

/** 典籍板块的 id（用于区分诗人与典籍的统计口径、页面渲染）。 */
export const CLASSICS_ID = 'jingji'

/** 全部板块（9 个朝代 + 典籍），每项 { id, name, years, slogan, intro, poets[] }。 */
export const dynasties = sections.map((s) => s.value)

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
