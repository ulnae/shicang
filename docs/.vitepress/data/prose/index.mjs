/**
 * 教材散文补充数据（按朝代分组，注入 corpus.mjs 的对应朝代）。
 *
 * 收录范围：小学 / 初中 / 高中 / 大学语文教材中的经典散文，
 * 含古代文言散文与现代白话散文。散文条目沿用「作者 → 作品」结构，
 * 通过 tags 标注学段（小学/初中/高中/大学），不新增顶层分类。
 *
 * 原文依据通行教材与公开整理本核对；注释、赏析为本站编写。
 */
import xianqin from './xianqin.mjs'
import hanwei from './hanwei.mjs'
import tang from './tang.mjs'
import song from './song.mjs'
import ming from './ming.mjs'
import qing from './qing.mjs'
import jindai from './jindai.mjs'
import jindai2 from './jindai2.mjs'

// 近代散文分两批文件，通过合并到同一 dynastyId（jindai）注入。
export default [xianqin, hanwei, tang, song, ming, qing, jindai, jindai2]
