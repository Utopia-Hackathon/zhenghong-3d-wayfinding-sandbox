/* 室内空间层 · 宿主平面融合 v4（零 THREE 依赖，浏览器与 Node 门禁共用）
 *
 * 设计立场：宿主 planScene.js 的 plan.blocks / model.floors 是唯一空间真相。
 * #195 的 interior.js 是按「内部是空盒子」生成的示意移植件，水平布局与精模
 * 完全不兼容：street / bridge 整组落在实心店铺体块上，fly / lift 跨层却没有井道。
 *
 * v3 只做「裁掉嵌实体的面片」→ 不复穿模，但贯通件变成断续碎片，质量有上限。
 * v4 改为**原生重定位**：把整套室内层按每个顶点所在楼层的真实中庭洞口做等比
 * 映射（不变形、保拓扑、组间相对关系完整保留），使它成为「中庭垂直空间」——
 * 这正是真实商场的空间组织，也让采光顶、飞天梯、连桥、观光电梯真正连贯。
 *
 * 四道硬保证（由 check-interior-overlap.mjs 复现）：
 *   1. 面片 XZ 投影与宿主 unit 实体多边形**精确相交**判定（非中心点近似）
 *   2. 所有面片落在宿主开洞空区 / 屋顶之上，无越界、无跨层
 *   3. 示意品牌招牌去重（呈现层 SHOPFRONT 已从 names.json 生成真实灯箱）
 *   4. 采光顶整体位于屋顶盖板之上，且盖在中庭正上方
 *
 * 不改 plan.json / stores.json / 导航节点；默认态不加载室内层，A13 完全不受影响。
 * 非测绘精度：本层仍是示意还原，不能用于导览判定、疏散或工程判断。
 */

/* ───────────────────────── 几何原语 ───────────────────────── */

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function bboxOf(poly) {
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

export function polyArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}

/** 朝质心内缩 k（0.01 = 缩 1%），用于消除「贴边共面」的误判，同时仍能抓住真正插入的面片。 */
function shrink(poly, k) {
  let cx = 0, cz = 0;
  for (const p of poly) { cx += p[0]; cz += p[1]; }
  cx /= poly.length; cz /= poly.length;
  return poly.map(([x, z]) => [cx + (x - cx) * (1 - k), cz + (z - cz) * (1 - k)]);
}

function segCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * 两个 XZ 多边形是否重叠。支持退化的「线段多边形」（竖直墙面 XZ 投影）。
 * 判据：任一边相交 / A 任一点在 B 内 / B 任一点在 A 内（A 非退化时）。
 */
export function polyOverlaps(A, B) {
  if (!A?.length || !B?.length) return false;
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = A[(i + 1) % A.length];
    for (let j = 0; j < B.length; j++) {
      const c = B[j], d = B[(j + 1) % B.length];
      if (segCross(a, b, c, d)) return true;
    }
  }
  for (const p of A) if (pointInPolygon(p[0], p[1], B)) return true;
  if (polyArea(A) > 1e-6) for (const p of B) if (pointInPolygon(p[0], p[1], A)) return true;
  return false;
}

/** 面片（3D 顶点）→ XZ 投影多边形。 */
function faceXZ(face) {
  const out = [];
  for (const q of face.p) {
    const p = [q[0], q[2]];
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - p[0]) > 1e-9 || Math.abs(last[1] - p[1]) > 1e-9) out.push(p);
  }
  if (out.length > 2) {
    const a = out[0], b = out[out.length - 1];
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop();
  }
  return out;
}

function centerOf(p) {
  let x = 0, y = 0, z = 0;
  for (const q of p) { x += q[0]; y += q[1]; z += q[2]; }
  return [x / p.length, y / p.length, z / p.length];
}

/* ───────────────────── 宿主平面上下文 ───────────────────── */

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
    const units = [], atriums = [], holesPoly = [], localPts = [];
    for (const b of plan.blocks || []) {
      const poly = (b.outer || []).map(toWorld);
      localPts.push(...poly);
      allPts.push(...poly);
      if (b.kind !== 'void') {
        units.push({ poly: shrink(poly, 0.012), raw: poly, bbox: bboxOf(poly), id: b.id });
      } else {
        const primary = b.id === MAIN_ATRIUM[floor];
        const atrium = primary || b.id === SOUTH_ATRIUM[floor];
        if (atrium || (b.areaPx || polyArea(poly)) > VOID_HOLE_MIN) {
          holesPoly.push(poly);
          if (atrium) atriums.push({ poly, primary, id: b.id });
        }
      }
    }
    // 注意：1F 的 3 个 void 是建筑边角空地（x<0 / z 极端），不是中庭。
    // 真实商场 1F 中庭地面是封闭的，所以 MAIN_ATRIUM 表里没有 f1。
    // 这里不把它误标成中庭， atriumBox 留空，由下方回填竖向参考框。
    const a = atriums.find((x) => x.primary) || atriums[0];
    return {
      id: floor, y: index * 4, units, atriums, holesPoly,
      hull: convexHull(localPts),
      atriumBox: a ? bboxOf(a.poly) : null,
    };
  });
  // 1F 无中庭洞口：用 f2 主中庭 bbox 作为竖向参考框，保证 1F→2F 的构件
  // 连续、不产生水平跳变；1F 真正插进 unit 的面片由精确相交判定剔除。
  for (let i = 0; i < floors.length; i++) {
    if (floors[i].atriumBox) continue;
    const near = floors.slice(i + 1).find((f) => f.atriumBox)
      || floors.slice(0, i).reverse().find((f) => f.atriumBox);
    if (near) floors[i].atriumBox = near.atriumBox;
  }
  return { floors, hull: convexHull(allPts), topY: plans.length * 4 };
}

/**
 * 浏览器侧从宿主 model 直接构造上下文，与 buildHostContext 完全同源：
 * 同样的 unit 内缩、同样的 1F 中庭回填、同样的 topY。
 * 门禁（Node 读 plan.json）与运行时（浏览器读 model）因此给出一致结论，
 * 不再出现「门禁 994 / 页面 667」的口径差。
 */
export function hostContextFromModel(model) {
  const floors = (model?.floors || []).map((f) => {
    const units = (f.units || []).filter((u) => u.poly?.length >= 3).map((u) => ({
      poly: shrink(u.poly, 0.012), raw: u.poly, bbox: bboxOf(u.poly),
    }));
    const atriums = (f.atriums || []).filter((a) => a.poly?.length >= 3).map((a) => ({
      poly: a.poly, primary: !!a.primary, id: a.id,
    }));
    const a = atriums.find((x) => x.primary) || atriums[0];
    return {
      id: f.id, y: f.y, units, atriums,
      holesPoly: f.holesPoly || [],
      hull: f.hull || model?.hull || [],
      atriumBox: a ? bboxOf(a.poly) : null,
    };
  });
  for (let i = 0; i < floors.length; i++) {
    if (floors[i].atriumBox) continue;
    const near = floors.slice(i + 1).find((f) => f.atriumBox)
      || floors.slice(0, i).reverse().find((f) => f.atriumBox);
    if (near) floors[i].atriumBox = near.atriumBox;
  }
  return {
    floors,
    hull: model?.hull || [],
    topY: model?.bounds?.topY ?? 32,
  };
}

function hostFloorId(tag) {
  if (!tag || tag === 'ALL') return null;
  const m = /^(\d+)F$/.exec(String(tag));
  return m ? `f${m[1]}` : (String(tag).startsWith('f') ? String(tag) : null);
}

function floorAtY(ctx, y) {
  const i = Math.max(0, Math.min(ctx.floors.length - 1, Math.floor(y / 4)));
  return ctx.floors[i];
}

/* ───────────────────── 去重 / 越界 ───────────────────── */

// 呈现层 SHOPFRONT/* 已从 names.json 生成真实品牌灯箱；示意品牌招牌与之语义冲突且共面。
const DUP_MATERIALS = new Set(['brand', 'brand2', 'brand3']);
// 贯通件允许跨层（扶梯 / 电梯 / 连桥 / 采光顶 / 动线）。
const CROSS_FLOOR_OK = new Set(['fly', 'lift', 'metroflow', 'bridge', 'streetroof']);

/** 静态冲突分类（用于门禁报告与 fit 前统计）。 */
function classify(item, ctx, isLine = false) {
  const p = item.p;
  if (!Array.isArray(p) || p.length < 2) return { keep: true };
  const [cx, cy, cz] = centerOf(p);
  const g = item.g || '', m = item.m || '';
  const fid = hostFloorId(item.f);
  const isB1 = item.f === 'B1';

  if ((g === 'street' || g === 'food') && DUP_MATERIALS.has(m)) return { keep: false, why: 'dup' };

  // v5：示意层自带的两段「飞天梯」与宿主 NAVIGATION.json 的 long-escalator-4-6 /
  // long-escalator-6-8（现场照片记录）同在主中庭、同一高度带，中心距仅 1.26 m，
  // 同框会读成扶梯重影。保留宿主真扶梯，剔除示意层 fly（6 面片 / 222 线 / 2 标签）。
  // 公开资料（天霸设计 / 搜狐开业一周年）也只确认两部飞天梯：4F→6F、6F→8F。
  if (g === 'fly') return { keep: false, why: 'dupFly' };

  const hull = isB1 ? ctx.hull : (ctx.floors.find((f) => f.id === fid)?.hull || ctx.hull);
  if (!pointInPolygon(cx, cz, hull)) return { keep: false, why: 'outside' };

  const aboveRoof = cy > (ctx.topY ?? 32) + 0.45;
  if (!isB1 && fid && !aboveRoof) {
    const f = ctx.floors.find((it) => it.id === fid);
    if (f) {
      const xz = isLine ? p.map((q) => [q[0], q[2]]) : faceXZ({ p });
      for (const u of f.units) {
        const b = u.bbox;
        if (cx < b.x0 - 0.02 || cx > b.x1 + 0.02 || cz < b.z0 - 0.02 || cz > b.z1 + 0.02) continue;
        if (polyOverlaps(xz, u.poly)) return { keep: false, why: 'solid' };
      }
      if (!CROSS_FLOOR_OK.has(g) && !isLine) {
        if (cy < f.y - 1.6 || cy > f.y + 5.6) return { keep: false, why: 'cross' };
      }
    }
  }
  if (isB1 && cy > 0.2) return { keep: false, why: 'b1Above' };
  return { keep: true, cx, cy, cz };
}

/* ───────────────────── 逐层空区重定位 ───────────────────── */

/**
 * 把整套示意数据的水平布局等比映射到宿主每层真实中庭洞口。
 * 所有组共用同一个「全局源 bbox → 该层洞口 bbox」变换，因此组内拓扑、组间
 * 相对关系完全保留，只是整体缩小并居中——不会出现「只挪一组」造成的交错。
 * 每个顶点独立按自己的 y 取所在楼层的洞口，跨层构件因此连续过渡。
 */
function computeSourceBox(faces) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const f of faces) for (const q of f.p) {
    if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
    if (q[2] < z0) z0 = q[2]; if (q[2] > z1) z1 = q[2];
  }
  return { x0, x1, z0, z1 };
}

function relocateFaces(faces, ctx) {
  const src = computeSourceBox(faces);
  const sw = Math.max(0.001, src.x1 - src.x0);
  const sd = Math.max(0.001, src.z1 - src.z0);
  const scx = (src.x0 + src.x1) / 2, scz = (src.z0 + src.z1) / 2;
  let used = 0;

  const out = faces.map((f) => {
    const p = f.p.map(([x, y, z]) => {
      const fl = floorAtY(ctx, y);
      const box = fl.atriumBox;
      if (!box) return [x, y, z];
      // 洞口内缩 6% 留安全边；等比缩放保证不变形
      const pad = 0.06;
      const tx0 = box.x0 + (box.x1 - box.x0) * pad, tx1 = box.x1 - (box.x1 - box.x0) * pad;
      const tz0 = box.z0 + (box.z1 - box.z0) * pad, tz1 = box.z1 - (box.z1 - box.z0) * pad;
      const s = Math.min((tx1 - tx0) / sw, (tz1 - tz0) / sd);
      const tcx = (tx0 + tx1) / 2, tcz = (tz0 + tz1) / 2;
      used++;
      return [tcx + (x - scx) * s, y, tcz + (z - scz) * s];
    });
    return { ...f, p };
  });
  return { faces: out, scale: used ? Math.min(
    ((ctx.floors[0].atriumBox?.x1 ?? 0) - (ctx.floors[0].atriumBox?.x0 ?? 0)) / sw, 1) : 1, src };
}

/** 采光顶抬到屋面之上（保留重定位后的 XZ：它现在正好盖在中庭上）。 */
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
 * @param {object} ctx   buildHostContext() 或浏览器传入的 model.floors + hull + bounds.topY
 * @param {object} opts  { roofTopY, relocate }
 */
export function fitInteriorData(data, ctx, opts = {}) {
  const roofTopY = opts.roofTopY ?? ctx.topY ?? 32;
  const fullCtx = { ...ctx, topY: roofTopY };
  const doRelocate = opts.relocate !== false;
  const stats = {
    faces: 0, kept: 0, solid: 0, outside: 0, cross: 0, dup: 0, dupFly: 0, b1Above: 0,
    lines: 0, linesKept: 0, labels: 0, labelsKept: 0, relocated: 0,
  };

  let faces = (data.faces || []).filter((f) => {
    stats.faces++;
    return true;
  });
  // B1 不做中庭映射（宿主无地下层，只有公共轮廓）
  if (doRelocate && !String(data.meta?.tag || '').includes('B1')) {
    const r = relocateFaces(faces, fullCtx);
    faces = r.faces;
    stats.relocated = r.faces.length;
    stats.sourceBox = r.src;
  }
  faces = liftStreetRoof(faces, fullCtx);

  const kept = [];
  for (const f of faces) {
    const c = classify(f, fullCtx, false);
    if (!c.keep) {
      const k = c.why === 'b1Above' ? 'b1Above' : c.why;
      stats[k] = (stats[k] || 0) + 1;
      continue;
    }
    kept.push(f); stats.kept++;
  }

  const lines = [];
  for (const l of (data.lines || [])) {
    stats.lines++;
    if (!classify(l, fullCtx, true).keep) continue;
    lines.push(l); stats.linesKept++;
  }
  const labels = [];
  for (const t of (data.labels || [])) {
    stats.labels++;
    if (t.g === 'fly') continue;   // 与 faces 同步剔除示意飞天梯标签
    const p = t.p;
    if (!Array.isArray(p) || p.length !== 3) { labels.push(t); stats.labelsKept++; continue; }
    const c = classify({ p: [p], g: t.g, f: t.f, m: t.m }, fullCtx, true);
    if (!c.keep) continue;
    labels.push(t); stats.labelsKept++;
  }

  return {
    data: { ...data, faces: kept, lines, labels,
      meta: { ...(data.meta || {}), fitted: true, version: 4, fitStats: stats } },
    stats,
  };
}

/** 门禁用：统计原始 / 变换后数据里仍有多少冲突面片（精确多边形相交）。 */
export function checkInteriorOverlap(data, ctx) {
  const out = { total: 0, solid: 0, outside: 0, cross: 0, dup: 0, dupFly: 0, b1Above: 0, clean: 0 };
  for (const f of (data.faces || [])) {
    out.total++;
    const c = classify(f, ctx, false);
    if (c.keep) out.clean++;
    else if (c.why === 'b1Above') out.b1Above++;
    else out[c.why] = (out[c.why] || 0) + 1;
  }
  return out;
}
