// 典籍大类：按分类拆分，每本书一个文件，详见各子目录。
import cat0 from './rujia/index.mjs'
import cat1 from './zhuzi/index.mjs'
import cat2 from './sixiang/index.mjs'
import cat3 from './mengxue/index.mjs'
import cat4 from './shizhuan/index.mjs'
import cat5 from './wenlun/index.mjs'

export default {
  id: "jingji",
  name: "典籍",
  years: "上古 — 明清",
  slogan: "经史子集，百家争鸣",
  intro: "四书五经与诸子百家的思想原典。儒家经典、先秦诸子、历代思想、蒙学格言、史传文论——按书分卷，据古诗文网古籍频道收录原文。",
  poets: [
  ...cat0,
  ...cat1,
  ...cat2,
  ...cat3,
  ...cat4,
  ...cat5
  ],
}
