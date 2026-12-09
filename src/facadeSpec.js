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

/* ══════════════════════════════════════════════════════════════
   L1 · 形态现实化参数（依据：docs/FACADE-REALISM-SOURCES.md 逐张判读）
   全部是「按实拍形态推定」的示意参数，不是测绘值，不参与点位/导航/验收判据。
   ══════════════════════════════════════════════════════════════ */

/** 斜切塔冠。实拍：主塔左上→右下斜切，次塔反向；模型原为平顶方盒。 */
export const CROWN = {
  overhang: 0.4,        // 外挑（m），与原 crown 的 w+0.8 一致
  skirt: 0.9,           // 冠座厚度（m），与原 crown 高 0.9 一致
  rise: 4.5,            // 冠顶高端相对塔身标高的抬升（m）
  drop: 4.2,            // 沿斜切轴的总落差（m）；须满足 rise-drop > -skirt，否则顶面穿到底面以下
  axis: 'x',            // 斜切沿 x 轴（东西向）；'x+' 表示 x 越大越低
  mainSlant: 1,         // 主塔：x 增大 → 顶面降低（左上→右下）
  secondSlant: -1,      // 次塔：反向
  edgeLightH: 0.16,     // 冠缘轮廓灯截面（m）
};

/** 裙房次级细横翼片：插在宿主 0.44m 粗翼片之间，形成「细密横条纹」层次。 */
export const FINS = {
  height: 0.09,         // 细翼片高（m）——刻意不做到 0.03 以下，远处会糊成噪点
  depth: 0.10,
  offset: 0.075,        // 比宿主 0.15 更靠内，避免共面 z-fighting
  levelsFromTop: 8,     // 覆盖 8 层
  pitch: 1,             // 每层 1 道
};

/** 入口门廊（依据 building-2.jpg：雨棚 + 旋转门 + 礼仪柱 + 大板石材铺装）。 */
export const ENTRANCE = {
  canopy: { w: 10.2, h: 0.34, d: 4.6, y: 4.55, out: 2.3 },
  revolving: { r: 1.55, h: 3.25, out: 1.05, blades: 4 },
  columns: { r: 0.24, h: 4.3, dx: 4.6, out: 1.9, count: 2 },
  canopyLight: { h: 0.07, w: 9.4 },
  paving: { cell: 3.2, dx0: -17, dx1: 17, dz0: 1.5, dz1: 13, seam: 0.035, y: 0.018 },
};

/**
 * 纯函数：斜切冠楔形体的 8 个顶点 + 12 个三角面索引。
 * 底面水平（y = height - skirt），顶面沿 axis 线性倾斜（y = height + rise - drop*u）。
 * 不 import three，Node 里可直接断言「不越轮廓 / 顶面单调 / 底顶不交叉」。
 *
 * @returns {{verts:number[][], faces:number[][], topY:(u:number)=>number}}
 */
export function crownWedge(rect, spec = CROWN, slant = CROWN.mainSlant) {
  const o = spec.overhang;
  const x0 = rect.x0 - o, x1 = rect.x1 + o;
  const z0 = rect.z0 - o, z1 = rect.z1 + o;
  const yBase = rect.height - spec.skirt;
  // u=0 → 高端；u=1 → 低端。slant=-1 时把 u 反过来，得到次塔的反向斜切。
  const topY = (u) => rect.height + spec.rise - spec.drop * (slant > 0 ? u : 1 - u);
  const uAt = (x) => spec.axis === 'z'
    ? (z1 - z0 ? (x - z0) / (z1 - z0) : 0)
    : (x1 - x0 ? (x - x0) / (x1 - x0) : 0);
  // 顶点顺序：底 0..3（x0z0, x1z0, x1z1, x0z1），顶 4..7 同序
  const verts = [
    [x0, yBase, z0], [x1, yBase, z0], [x1, yBase, z1], [x0, yBase, z1],
    [x0, topY(uAt(x0)), z0], [x1, topY(uAt(x1)), z0],
    [x1, topY(uAt(x1)), z1], [x0, topY(uAt(x0)), z1],
  ];
  // 若沿 z 斜切，顶面 y 应取 z 而不是 x —— 当前 spec.axis='x'，保留通用写法
  if (spec.axis === 'z') {
    verts[4][1] = topY(uAt(z0)); verts[5][1] = topY(uAt(z0));
    verts[6][1] = topY(uAt(z1)); verts[7][1] = topY(uAt(z1));
  }
  const faces = [
    [0, 2, 1], [0, 3, 2],           // 底
    [4, 5, 6], [4, 6, 7],           // 顶
    [0, 1, 5], [0, 5, 4],           // 南（z0）
    [1, 2, 6], [1, 6, 5],           // 东（x1）
    [2, 3, 7], [2, 7, 6],           // 北（z1）
    [3, 0, 4], [3, 4, 7],           // 西（x0）
  ];
  return { verts, faces, topY };
}

/** 斜切冠顶缘轮廓灯的四条边（每条返回两端点），供 InstancedMesh 细盒用。 */
export function crownEdgeSegments(rect, spec = CROWN, slant = CROWN.mainSlant) {
  const { verts } = crownWedge(rect, spec, slant);
  return [[verts[4], verts[5]], [verts[5], verts[6]],
          [verts[6], verts[7]], [verts[7], verts[4]]];
}

/* ══════════════════════════════════════════════════════════════
   L3 · 城市语境参数（商业化 / 美观）
   原 SITE/CITY 是 46 栋「半径 105~170 随机 + 高度 12~70 随机」的淡蓝方块，
   读不出城市界面。改为按方位分区（CBD 方向高、居住方向低）+ 距离环带 +
   顶部退台，夜景补少量亮窗。全部是远景剪影，不参与任何点位/导航/判据。
   ══════════════════════════════════════════════════════════════ */
export const CITY = {
  count: 62,
  rMin: 102, rMax: 188,
  // 方位分区：以 +x 东 / -z 北为 CBD 方向，基准高度更高
  cbdDir: [0.72, -0.69],
  hMin: 10, hBase: 26, hCbd: 44, hJitter: 16,
  ringBoost: 0.16,          // 越远略高，形成天际线层次
  wMin: 7, wJitter: 11,
  setbackRatio: 0.72,       // 顶部退台宽度比
  setbackH: 0.16,           // 退台高度占楼高比例
  windowCols: 3, windowRowsFrom: 0.28,
  windowPitchY: 3.1,
  litRatio: 0.24,           // 夜景点亮比例
  seed: 20261209,
};

/** 纯函数：确定性伪随机（与旧 SITE/CITY 用同一 LCG 形式，便于复现） */
export function cityRand(seed = CITY.seed) {
  let v = seed;
  return () => (v = (v * 16807) % 2147483647) / 2147483647;
}

/**
 * 纯函数：一栋远景楼的形态参数（纯数据，可 Node 断言高度/退台边界）。
 * @returns {{x,z,h,w,d,setbackH,setbackW,tier}}
 */
export function cityBlock(i, spec = CITY) {
  const rnd = cityRand(spec.seed + i * 7919);
  const a = (i / spec.count) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
  const r = spec.rMin + rnd() * (spec.rMax - spec.rMin);
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  // 与 CBD 方向的夹角余弦 → 越对齐越高
  const al = Math.cos(a) * spec.cbdDir[0] + Math.sin(a) * spec.cbdDir[1];
  const ring = (r - spec.rMin) / (spec.rMax - spec.rMin);
  const h = Math.max(spec.hMin, spec.hBase + spec.hCbd * Math.max(0, al)
    + spec.ringBoost * 100 * ring + (rnd() - 0.5) * spec.hJitter);
  const w = spec.wMin + rnd() * spec.wJitter;
  const d = spec.wMin + rnd() * spec.wJitter;
  return {
    x, z, h, w, d,
    setbackH: h * spec.setbackH,
    setbackW: Math.min(w, d) * spec.setbackRatio,
    tier: al > 0.45 ? 'cbd' : al > -0.1 ? 'mid' : 'low',
  };
}
