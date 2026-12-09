// 建筑外皮参数单一真源（工程化地基 · 第 0 层）。
//
// 为什么要有这个文件：此前「这栋楼外皮长什么样」散在四处、互相不知情——
//   planFacade.js  1.92 / 1.62 / 2.95 等模数硬编码
//   shell.js       128×64 Canvas 假窗带 + WALL_T / PARAPET_H 硬编码
//   massing.js     32m 裙房高 + 塔楼归一化 u/v + 132/78m 高度
//   details.js     TOWER_WINDOWS / SITE 另有一套节距
// 任何一处改了，另外三处不会跟着变，A/B 也无从证明「行为没变」。
//
// 本文件是**纯数据 + 纯函数，不 import three**，可在 Node 里直接跑单测与门禁。
// 第 0 层只做参数收敛：**所有数值原样搬过来，一个都不改**，因此渲染行为零变化，
// A13（四面墙闭合 / 屋顶全覆盖 / 无穿透 / 1–5F 不可点）不受影响。
// 后续层的形态修正都先改这里，再由门禁断言边界，避免拍脑袋改几何。

/** 裙房外皮（planFacade.buildPodiumFacade 同源） */
export const PODIUM = {
  columnPitch: 1.92,      // 落地层玻璃分格柱距（m）
  paneGapMin: 0.045,      // 分格最小缝（m）
  paneGapMax: 0.24,       // 分格最大缝（m）
  lowLevels: 2,           // 落地玻璃覆盖层数
  spandrelLowH: 0.2,      // 低区层间带高（m）
  spandrelUpperH: 0.44,   // 上部白色横翼片高（m）
  spandrelLowD: 0.22,
  spandrelUpperD: 0.43,
  baseDepth: 0.16,
  glassDepth: 0.08,
  crownH: 0.24,           // 顶部收边
};

/** 塔楼幕墙（planFacade.addTowerFacade 同源） */
export const TOWER_FACADE = {
  mullionPitch: 1.62,     // 竖梃节距（m）
  transomPitch: 2.95,     // 横梁节距（m）——只定节距，不据此推断实楼层数
  mullionDepth: 0.11,
  transomDepth: 0.11,
  majorTransomEvery: 4,
};

/** 外墙壳体（shell.js 同源；Canvas 是程序化分带，不是现场照片贴图） */
export const SHELL = {
  wallT: 0.3,
  parapetH: 1.2,
  doorDepth: 0.6,
  facadeCanvas: [128, 64],  // 一个纹理单元 = 一层楼，刻意画粗避免远处糊成噪点
  facadeRepeatPitch: 6,     // 贴图 repeat 按 width/6 取整
  glassBandRatio: 0.4,      // 窗带占一层高度比例
  mullionEveryPx: 64,
};

/** 塔楼体量（massing.js 同源）。高度是**体量示意**，不是实测标高。 */
export const MASSING_SPEC = {
  podiumHeight: 32,        // 8 层 × 4m
  towers: [
    { id: 'tower-a', label: '主塔（蓝玻璃，示意）', u0: 0.12, v0: 0.10, u1: 0.42, v1: 0.40, height: 132, tone: 'glass' },
    { id: 'tower-b', label: '次塔（蓝玻璃，示意）', u0: 0.55, v0: 0.02, u1: 0.73, v1: 0.24, height: 78, tone: 'glass' },
  ],
};

/**
 * 纯函数：塔楼可见高度（屋顶以上），供竖梃/横梁行数与 A13 取景共用。
 * 与 massing.js 的 towerFootprints 口径一致，不写死米数。
 */
export function towerVisibleHeight(tower, podiumHeight = MASSING_SPEC.podiumHeight) {
  return Math.max(0, tower.height - podiumHeight - 0.7);
}

/** 纯函数：一段立面的分格数（与 planFacade 的 Math.round(length/pitch) 同源） */
export function bayCount(length, pitch) {
  return Math.max(1, Math.round(length / pitch));
}

/** 纯函数：归一化体量 → 世界矩形（与 massing.towerFootprints 同源） */
export function towerRect(t, bounds) {
  const w = bounds.maxX - bounds.minX, d = bounds.maxZ - bounds.minZ;
  return {
    id: t.id,
    x0: bounds.minX + w * Math.min(t.u0, t.u1),
    x1: bounds.minX + w * Math.max(t.u0, t.u1),
    z0: bounds.minZ + d * Math.min(t.v0, t.v1),
    z1: bounds.minZ + d * Math.max(t.v0, t.v1),
    height: t.height,
  };
}

/** 依据等级：任何形态参数都必须标清是「实拍可读」还是「示意推定」，不许混。 */
export const EVIDENCE_LEVEL = {
  'photo-readable': '实拍可直接读出（形态/配色/相对比例）',
  'public-figure':  '公开资料数字，但与实拍可能冲突，须标注不擅自采用',
  'diagram-only':   '示意推定，无测绘依据，不参与点位/导航/验收判据',
};
