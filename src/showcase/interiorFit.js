/* 室内空间层 · 宿主平面融合（零 THREE 依赖，浏览器与 Node 门禁共用）
 *
 * 背景：#195 的 interior.js 是按「商场内部是空盒子」生成的示意移植件，而宿主
 * planScene.js 在同一位置是实心楼板 + 3.7m 店铺体块，且逐层中庭洞口形状各不相同。
 * 直接叠加的结果是大量面片嵌进实体、采光顶穿屋面、B1 跑到楼外。
 *
 * 本模块把「宿主真实平面」当作唯一空间真相，在挂载时做一次纯数据变换：
 *   1. 剔除落在宿主 unit 实体店铺体块内的面片（否则就是穿模）
 *   2. 剔除外轮廓之外、明显跨层的面片
 *   3. 去掉与呈现层 SHOPFRONT 重复的第二套门脸 / 店招（保留地面、栏板、连桥）
 *   4. 采光顶抬到屋顶之上，并按 8F 主中庭的真实多边形重新对位
 *   5. B1 裁回轮廓内、压回 y ≤ 0
 *   6. 每个面片的 s（防共面微缩放）在 buildInterior 中真正生效
 *
 * 不改 plan.json / stores.json / 导航节点；默认态不加载室内层，A13 完全不受影响。
 * 非测绘精度：本层仍是示意还原，不能用于导览判定、疏散或工程判断。
 */

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function bboxOf(poly) {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

export function convexHull(points) {
  const pts = [...new Map(points.map((p) => [`${p[0].toFixed(4)},${p[1].toFixed(4)}`, p])).values()]
    .sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const p of pts) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

function polyArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}

/* Node 门禁用：从各楼层的 plan.json 复现宿主平面，不需要浏览器 / THREE。
 * 与 planScene.js 的 planToWorld / align / MAIN_ATRIUM / SOUTH_ATRIUM 口径一致。 */
const MAIN_ATRIUM = { f2: 'w001', f3: 'w001', f4: 'w002', f5: 'w003', f6: 'w002', f7: 'w002', f8: 'w001' };
const SOUTH_ATRIUM = { f2: 'w004', f3: 'w005', f4: 'w005', f5: 'w006', f6: 'w009', f7: 'w005', f8: 'w002' };
const VOID_HOLE_MIN = 60;

export function buildHostContext(plans, align = null) {
  const allPts = [];
  const floors = plans.map(({ floor, plan }, index) => {
    const off = align?.[floor] || {};
    const dx = off.dx || 0;
    const dz = off.dz || 0;
    const toWorld = ([px, py]) => [px + dx, -py - dz];
    const units = [];
    const atriums = [];
    const holesPoly = [];
    const localPts = [];
    for (const b of plan.blocks || []) {
      const poly = (b.outer || []).map(toWorld);
      localPts.push(...poly);
      allPts.push(...poly);
      if (b.kind !== 'void') {
        units.push({ poly, bbox: bboxOf(poly), id: b.id });
      } else {
        const primary = b.id === MAIN_ATRIUM[floor];
        const atrium = primary || b.id === SOUTH_ATRIUM[floor];
        if (atrium || (b.areaPx || polyArea(poly)) > VOID_HOLE_MIN) {
          holesPoly.push(poly);
          if (atrium) atriums.push({ poly, primary, id: b.id });
        }
      }
    }
    return { id: floor, y: index * 4, units, atriums, holesPoly, hull: convexHull(localPts) };
  });
  return {
    floors,
    hull: convexHull(allPts),
    topY: plans.length * 4,
  };
}

function hostFloorId(tag) {
  if (!tag || tag === 'ALL') return null;
  const m = /^(\d+)F$/.exec(String(tag));
  return m ? `f${m[1]}` : (String(tag).startsWith('f') ? String(tag) : null);
}

// 呈现层 SHOPFRONT/* 已从 names.json 生成真实品牌灯箱；室内层的示意品牌招牌
// 与之语义冲突且共面，必须去重。街面玻璃门脸 / 地面 / 栏板保留（它们不与
// 呈现层门头共面：呈现层沿真实店铺边界，室内层沿步行街两侧）。
const DUP_MATERIALS = new Set(['brand', 'brand2', 'brand3']);
// 贯通件本身允许跨层（扶梯 / 电梯 / 连桥 / 采光顶），不做跨层剔除。
const CROSS_FLOOR_OK = new Set(['fly', 'lift', 'metroflow', 'bridge', 'streetroof']);

function centerOf(p) {
  let x = 0, y = 0, z = 0;
  for (const q of p) { x += q[0]; y += q[1]; z += q[2]; }
  return [x / p.length, y / p.length, z / p.length];
}

function classify(item, ctx, isLine) {
  const p = item.p;
  if (!Array.isArray(p) || p.length < 2) return { keep: true };
  const [cx, cy, cz] = centerOf(p);
  const g = item.g || '';
  const m = item.m || '';
  const fid = hostFloorId(item.f);
  const isB1 = item.f === 'B1';

  // ① 双套门头：呈现层已按真实平面生成，室内层不再重复
  if ((g === 'street' || g === 'food') && DUP_MATERIALS.has(m)) return { keep: false, why: 'dup' };

  // ② 楼外
  const hull = isB1 ? ctx.hull : (ctx.floors.find((f) => f.id === fid)?.hull || ctx.hull);
  if (!pointInPolygon(cx, cz, hull)) return { keep: false, why: 'outside' };

  // ③ 嵌进实体店铺体块（B1 无宿主实体层，跳过）
  // 抬升到屋顶之上的采光顶等屋面构件，y 已高于 8F 店铺顶面，不可能嵌实体。
  const aboveRoof = cy > (ctx.topY ?? 32) + 0.45;
  if (!isB1 && fid && !aboveRoof) {
    const f = ctx.floors.find((it) => it.id === fid);
    if (f) {
      for (const u of f.units) {
        const b = u.bbox;
        if (cx < b.x0 - 0.01 || cx > b.x1 + 0.01 || cz < b.z0 - 0.01 || cz > b.z1 + 0.01) continue;
        if (pointInPolygon(cx, cz, u.poly)) return { keep: false, why: 'solid' };
      }
      // ④ 明显跨层（贯通件豁免）
      if (!CROSS_FLOOR_OK.has(g) && !isLine) {
        const y0 = f.y, y1 = f.y + 4;
        if (cy < y0 - 1.6 || cy > y1 + 1.6) return { keep: false, why: 'cross' };
      }
    }
  }

  // ⑤ B1 穿进 1F：压回地面以下，而不是让它悬在楼板里
  if (isB1 && cy > 0.2) return { keep: false, why: 'b1-above' };

  return { keep: true, cx, cy, cz };
}

/* 采光顶：原数据 y=32.0–33.04 与宿主屋顶盖板 y=32.06 共面穿插。
 * 整体抬到屋面之上 0.72m，读作「屋顶长条天窗」，保留其在步行街正上方的
 * 原始 XZ（映射别处反而会脱离街道语义）。抬升后高于 8F 店铺顶面，不再嵌实体。 */
function liftStreetRoof(faces, ctx) {
  const roof = faces.filter((f) => f.g === 'streetroof');
  if (!roof.length) return faces;
  let y0 = Infinity;
  for (const f of roof) for (const q of f.p) y0 = Math.min(y0, q[1]);
  const dy = (ctx.topY + 0.78) - y0;
  return faces.map((f) => f.g === 'streetroof'
    ? { ...f, p: f.p.map(([x, y, z]) => [x, y + dy, z]) }
    : f);
}

/**
 * 变换室内层数据；返回 { data, stats }。
 * @param {object} data  ZH_INTERIOR_FLOORS / ZH_INTERIOR_B1
 * @param {object} ctx   buildHostContext() 或浏览器传入的 model.floors + model.hull + bounds.topY
 * @param {object} opts  { roofTopY }
 */
export function fitInteriorData(data, ctx, opts = {}) {
  const roofTopY = opts.roofTopY ?? ctx.topY ?? 32;
  const fullCtx = { ...ctx, topY: roofTopY };
  const stats = { faces: 0, kept: 0, solid: 0, outside: 0, cross: 0, dup: 0, b1Above: 0,
    lines: 0, linesKept: 0, labels: 0, labelsKept: 0 };

  const faces = [];
  for (const f of (data.faces || [])) {
    stats.faces++;
    const c = classify(f, fullCtx, false);
    if (!c.keep) { stats[c.why === 'b1-above' ? 'b1Above' : c.why]++; continue; }
    faces.push(f); stats.kept++;
  }
  const fittedFaces = liftStreetRoof(faces, fullCtx);

  const lines = [];
  for (const l of (data.lines || [])) {
    stats.lines++;
    const c = classify(l, fullCtx, true);
    if (!c.keep) continue;
    lines.push(l); stats.linesKept++;
  }
  const labels = [];
  for (const t of (data.labels || [])) {
    stats.labels++;
    const p = t.p;
    if (!Array.isArray(p) || p.length !== 3) { labels.push(t); stats.labelsKept++; continue; }
    const c = classify({ p: [p], g: t.g, f: t.f, m: t.m }, fullCtx, true);
    if (!c.keep) continue;
    labels.push(t); stats.labelsKept++;
  }

  return {
    data: { ...data, faces: fittedFaces, lines, labels,
      meta: { ...(data.meta || {}), fitted: true, fitStats: stats } },
    stats,
  };
}

/** 门禁用：统计原始 / 变换后数据里仍有多少冲突面片。 */
export function checkInteriorOverlap(data, ctx) {
  const out = { total: 0, solid: 0, outside: 0, cross: 0, dup: 0, b1Above: 0, clean: 0 };
  for (const f of (data.faces || [])) {
    out.total++;
    const c = classify(f, ctx, false);
    if (c.keep) out.clean++;
    else if (c.why === 'b1-above') out.b1Above++;
    else out[c.why]++;
  }
  return out;
}
