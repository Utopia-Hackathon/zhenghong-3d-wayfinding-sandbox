// 可见性契约 · L0 纯数据真源（不 import three、不碰 DOM、不接线）
//
// 缺陷背景：打开「找店匹配演示」→ frameCrowd() → ensureInteriorView() → shellCut=true
// → setShellCut() 在总览下把 facade / massing / roof 一起隐藏，四墙留下；
// 而 TOWER_WINDOWS（亮窗）与 ARCH/CROWN_*（斜切冠）挂在独立的 SHOWCASE_DETAILS
// 组下，不随 massing 隐藏 → 画面出现「空中飘着亮窗格 + 两片塔冠」。
// 同一问题在搜索跳店、扶梯试乘、同层试走等所有调用 ensureInteriorView() 的链路复现。
//
// 根因不是某一行 visible 写错，而是**没有统一的显隐所有权**：
//   planApp.applyShellCut()   管 roof / facade / massing / 裁剪平面
//   setInteriorRoofView()    只管 plan-roof 一个对象
//   crowdMatching.setOpen()  管 actors / routeRoot
//   showcase.attach()        管细节组的楼层显隐
// 本文件把「每种状态下谁该可见」收敛成一张表。
//
// L0 只落盘：**没有任何运行时模块 import 它**，画面与构建产物逐字节不变。
// L1/L4 接线时，所有 setVisible / applyShellCut / setOpen 一律先读本表，
// 不再各自改 .visible。当前线上飘窗格仍存在，本表定义的是「修完应该是什么样」。

/** 值域：true 显示 / false 隐藏 / 'follow-massing' 跟随塔楼体量组 */
export const VISIBILITY_KEYS = Object.freeze([
  'roof',          // 屋顶盖板（plan-roof 单个对象）
  'walls',         // 四面外墙
  'facade',        // 程序化幕墙 / 分格
  'massing',       // 双塔体量
  'towerWindows',  // 塔楼亮窗（必须跟随 massing）
  'crowns',        // 斜切冠与冠缘灯（必须跟随 massing）
  'interiorLayer', // 可选室内扩展层
  'actors',        // 找店顾客小人
  'routeLine',     // 固定观察顾客跨层路线
]);

export const STATES = Object.freeze(['overview', 'floor', 'interior', 'cut', 'crowd']);

/**
 * 目标态矩阵。设计要点：
 * - crowd（找店演示）：只掀 roof 盖板，四墙 / 双塔 / 幕墙 / 亮窗 / 冠部全部保留
 *   → 「飘窗格」从契约上被消灭；A13-1 四面墙闭合仍成立
 * - interior（室内展示）：同上，只掀盖板；室内层可见
 * - overview（默认交付态）：屋顶全覆盖，室内层与小人不可见（范围边界不变）
 * - floor（单层）：外墙裁剪仍由宿主 setShellCut 的 clipping plane 负责；
 *   本表只约束「不该整组消失」的对象——massing 跟随宿主裁剪，但不单独隐藏
 * - cut（手动剖切）：用户显式要看内部，允许隐藏 facade/massing，但亮窗与冠部
 *   必须 follow-massing，不能独自留在空中
 */
export const VISIBILITY_MATRIX = Object.freeze({
  overview: Object.freeze({
    roof: true, walls: true, facade: true, massing: true,
    towerWindows: 'follow-massing', crowns: 'follow-massing',
    interiorLayer: false, actors: false, routeLine: false,
  }),
  floor: Object.freeze({
    roof: true, walls: true, facade: true, massing: true,
    towerWindows: 'follow-massing', crowns: 'follow-massing',
    interiorLayer: false, actors: false, routeLine: false,
  }),
  interior: Object.freeze({
    roof: false, walls: true, facade: true, massing: true,
    towerWindows: 'follow-massing', crowns: 'follow-massing',
    interiorLayer: true, actors: false, routeLine: false,
  }),
  cut: Object.freeze({
    roof: false, walls: true, facade: false, massing: false,
    towerWindows: 'follow-massing', crowns: 'follow-massing',
    interiorLayer: false, actors: false, routeLine: false,
  }),
  crowd: Object.freeze({
    roof: false, walls: true, facade: true, massing: true,
    towerWindows: 'follow-massing', crowns: 'follow-massing',
    interiorLayer: false, actors: true, routeLine: true,
  }),
});

/** 纯函数：取某状态的目标显隐表（返回冻结副本的引用，调用方不得改） */
export function visibilityFor(state) {
  if (!VISIBILITY_MATRIX[state]) return null;
  return VISIBILITY_MATRIX[state];
}

/**
 * 纯函数：解析单个构件的最终可见性。
 * 'follow-massing' 必须等 massing 的布尔值，任何状态下都不允许亮窗/冠部独自可见。
 */
export function resolveVisibility(state, key, massingVisibleFallback = true) {
  const row = visibilityFor(state);
  if (!row || !(key in row)) return null;
  const v = row[key];
  if (v === 'follow-massing') {
    const parent = row.massing;
    return typeof parent === 'boolean' ? parent : Boolean(massingVisibleFallback);
  }
  return v;
}

/** 纯函数：自检矩阵完整性（供单测与 L1 接线门禁调用） */
export function validateContract() {
  const problems = [];
  for (const state of STATES) {
    const row = VISIBILITY_MATRIX[state];
    if (!row) { problems.push(`缺少状态 ${state}`); continue; }
    for (const key of VISIBILITY_KEYS) {
      if (!(key in row)) problems.push(`${state} 缺少构件 ${key}`);
      else if (row[key] !== true && row[key] !== false && row[key] !== 'follow-massing')
        problems.push(`${state}.${key} 值非法：${row[key]}`);
    }
  }
  // A13 红线：默认态屋顶全覆盖、四墙闭合
  if (VISIBILITY_MATRIX.overview.roof !== true) problems.push('默认态屋顶未全覆盖（A13-2）');
  if (VISIBILITY_MATRIX.overview.walls !== true) problems.push('默认态四墙未闭合（A13-1）');
  // 飘窗格红线：任何状态下亮窗/冠部都必须跟随 massing
  for (const state of STATES) {
    if (VISIBILITY_MATRIX[state].towerWindows !== 'follow-massing') problems.push(`${state} 亮窗未跟随塔楼体量`);
    if (VISIBILITY_MATRIX[state].crowns !== 'follow-massing') problems.push(`${state} 冠部未跟随塔楼体量`);
  }
  // 找店演示：只掀盖板，不剖整栋
  if (VISIBILITY_MATRIX.crowd.massing !== true || VISIBILITY_MATRIX.crowd.walls !== true)
    problems.push('crowd 状态剖切了整栋楼（飘窗格根因）');
  if (VISIBILITY_MATRIX.crowd.roof !== false) problems.push('crowd 状态未掀屋顶盖板');
  return Object.freeze(problems);
}
