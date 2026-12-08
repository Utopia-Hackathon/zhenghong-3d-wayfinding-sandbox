/* 多中庭 / 次中庭示意扶梯（v5）
 *
 * 证据（仓库内现场素材，非网上新找）：
 *   public/assets/zhenghongcheng/floor-guides/floor-guide-{1..8}f.jpg
 *   —— 8 张逐层导览牌高清实拍（官方导视）。逐层蓝色「扶梯」图标 3–6 部，
 *      多个椭圆中庭周边均标有扶梯；5F 导览牌可见多组扶梯与多个椭圆开洞。
 *   公开资料（天霸设计 / 搜狐开业一周年）另确认两部跨层飞天梯 4F→6F、6F→8F。
 *   详见 docs/SECONDARY-ATRIUM-ESCALATORS.md 与 docs/VERTICAL-TRANSPORT-SOURCES.md。
 *
 * 真实性边界（必须一起带过去）：
 *   - 导览牌是示意图，只能给「中庭周边有扶梯」的形态关系，量不出米制坐标。
 *     本层是**示意级展示构件**，不是现场实测、不是点位数据。
 *   - 不写 data/plans/NAVIGATION.json、不注册 transportDevices / escalatorPreviews、
 *     不进 stores.json、不参与 guide.js 导航。宿主 9 组现场记录扶梯原样保留。
 *   - 默认态完全不加载；仅 ?scinterior=1 / all 展示态出现。
 *   - 主中庭跳过（宿主已有两组真飞天梯 + 多组真扶梯，v4 示意构件也集中于此），
 *     只在次中庭 / 其它较大开洞补，避免再次出现「两套扶梯重影」。
 *   - 自动避开宿主真扶梯（用 model.escalatorPreviews 的 track 中点做 3D 距离检查）。
 */
import {
  pointInPolygon, bboxOf, polyArea, polyOverlaps,
} from './interiorFit.js';

export const GUIDE_EVIDENCE = 'public/assets/zhenghongcheng/floor-guides/floor-guide-{1..8}f.jpg';
export const ESC_GRADE = '示意级 · 据逐层导览牌扶梯图标推定形态，非现场实测坐标';

const MIN_HOLE_AREA = 85;       // m²，低于此视为走廊 / 小采光井，不放扶梯
const MAX_PER_FLOOR = 4;        // 每层最多 4 个中庭（主 + 3 次）
const MIN_TRACK_GAP = 4.2;      // m，与宿主真扶梯中点的最小间距
const RUN = 6.0;                // m，示意扶梯水平投影长度
const WIDTH = 2.24;             // m，与宿主扶梯同宽

function centerOf(poly) {
  let x = 0, z = 0;
  for (const p of poly) { x += p[0]; z += p[1]; }
  return [x / poly.length, z / poly.length];
}

/** 宿主真扶梯的世界坐标中点（来自 planEscalators.js 写入的 escalatorPreviews）。 */
function hostTracks(model) {
  const out = [];
  for (const p of model?.escalatorPreviews || []) {
    const t = p.track;
    if (!Array.isArray(t) || t.length < 2) continue;
    const a = t[0], b = t[1];
    if (!a || !b) continue;
    out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  return out;
}

/**
 * 纯数据规划：返回每层每个非主中庭洞口的一组示意扶梯端点。
 * 不依赖 THREE，Node 门禁可直接 import 做几何校验。
 */
export function planAtriumEscalators(model) {
  const tracks = hostTracks(model);
  const pairs = [];
  const stats = { floors: 0, holes: 0, skippedPrimary: 0, skippedNearHost: 0,
    skippedOutside: 0, placed: 0, hostTracks: tracks.length };

  for (const f of model?.floors || []) {
    stats.floors++;
    const seen = [];
    const holes = [];
    for (const a of f.atriums || []) {
      if (!a.poly || a.poly.length < 3) continue;
      const c = centerOf(a.poly);
      seen.push(c);
      holes.push({ poly: a.poly, primary: !!a.primary, id: a.id || 'atrium' });
    }
    for (const p of f.holesPoly || []) {
      if (!p || p.length < 3 || polyArea(p) < MIN_HOLE_AREA) continue;
      const c = centerOf(p);
      if (seen.some((s) => Math.hypot(s[0] - c[0], s[1] - c[1]) < 3.0)) continue;
      seen.push(c);
      holes.push({ poly: p, primary: false, id: 'void' });
    }

    let perFloor = 0;
    for (const h of holes) {
      if (perFloor >= MAX_PER_FLOOR) break;
      stats.holes++;
      if (h.primary) { stats.skippedPrimary++; continue; }   // 主中庭不补，已有真飞天梯

      const bb = bboxOf(h.poly);
      const w = bb.x1 - bb.x0, d = bb.z1 - bb.z0;
      const alongX = w >= d;
      const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
      const y0 = (f.y ?? 0) + 0.15, y1 = (f.y ?? 0) + 3.85;
      // 端点自适应：窄洞口逐步缩短水平投影，保证两端都落在开洞内，绝不压到店铺实体。
      let a = null, b = null;
      let L = Math.min(RUN, Math.max(3.2, (alongX ? w : d) * 0.5));
      for (let k = 0; k < 5; k++) {
        const dx = alongX ? L / 2 : 0, dz = alongX ? 0 : L / 2;
        const ca = [cx - dx, y0, cz - dz], cb = [cx + dx, y1, cz + dz];
        if (pointInPolygon(ca[0], ca[2], h.poly) && pointInPolygon(cb[0], cb[2], h.poly)) {
          a = ca; b = cb; break;
        }
        L *= 0.78;
      }
      if (!a || !b || L < 2.2) { stats.skippedOutside++; continue; }
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      if (tracks.some((t) => Math.hypot(t[0] - mid[0], t[1] - mid[1], t[2] - mid[2]) < MIN_TRACK_GAP)) {
        stats.skippedNearHost++; continue;
      }
      pairs.push({ floor: f.id, holeId: h.id, a, b, width: WIDTH, mid, poly: h.poly });
      perFloor++;
      stats.placed++;
    }
  }
  return { pairs, stats };
}

/** 与宿主 unit 实体的精确相交检查（供门禁调用）。 */
export function checkAgainstUnits(pair, ctx) {
  const f = ctx.floors.find((x) => x.id === pair.floor);
  if (!f) return { clean: false, why: 'noFloor' };
  const seg = [[pair.a[0], pair.a[2]], [pair.b[0], pair.b[2]]];
  for (const u of f.units) {
    if (polyOverlaps(seg, u.poly)) return { clean: false, why: 'solid:' + (u.id || '') };
  }
  return { clean: true };
}

/** 生成 THREE 几何：每个中庭一组上下行双扶梯，按层挂 userData.floor。 */
export function buildAtriumEscalators(THREE, model) {
  const { pairs, stats } = planAtriumEscalators(model);
  const root = new THREE.Group();
  root.name = 'ZH_INT_ATRIUM_ESC';
  root.userData = {
    source: 'floor-guide', verified: false, grade: ESC_GRADE,
    evidence: GUIDE_EVIDENCE, stats,
    note: '不写 NAVIGATION.json / 不注册导航节点 / 默认态不加载',
  };

  const tread = new THREE.MeshStandardMaterial({ color: 0x34383c, roughness: 0.8, metalness: 0.1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x7d8388, roughness: 0.34, metalness: 0.65 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xb3ced4, roughness: 0.16, transparent: true, opacity: 0.25, depthWrite: false,
    side: THREE.DoubleSide,
  });
  const handrail = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.54, metalness: 0.4 });
  const edgeLight = new THREE.MeshStandardMaterial({
    color: 0xffd08a, emissive: 0xffb765, emissiveIntensity: 0.65,
    roughness: 0.4, metalness: 0.1,
  });

  const box = (w, h, l) => new THREE.BoxGeometry(w, h, l);
  const place = (parent, geo, mat, a, b, offset, lift, name) => {
    const A = new THREE.Vector3(a[0], a[1], a[2]);
    const B = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = B.clone().sub(A);
    const len = dir.length();
    const across = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const up = new THREE.Vector3().crossVectors(dir.clone(), across).normalize();
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(A).lerp(B, 0.5);
    m.position.addScaledVector(across, offset);
    m.position.y += lift;
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, dir.clone().normalize()));
    m.name = name;
    m.userData = { floor: parent.userData.floor, source: 'floor-guide', verified: false };
    parent.add(m);
    return m;
  };

  for (const p of pairs) {
    const g = new THREE.Group();
    g.name = 'ATRIUM_ESC/' + p.floor + '/' + p.holeId;
    g.userData = { floor: p.floor, source: 'floor-guide', verified: false, grade: ESC_GRADE };
    const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]);
    const half = p.width / 4;
    for (const side of [-1, 1]) {
      const o = side * half;
      place(g, box(p.width / 2 - 0.10, 0.18, len + 0.02), tread, p.a, p.b, o, 0, 'ESC/TREAD');
      place(g, box(0.05, 0.85, len + 0.02), glass, p.a, p.b, o - p.width / 4, 0.46, 'ESC/GLASS_L');
      place(g, box(0.05, 0.85, len + 0.02), glass, p.a, p.b, o + p.width / 4, 0.46, 'ESC/GLASS_R');
      place(g, box(0.075, 0.07, len + 0.02), handrail, p.a, p.b, o - p.width / 4, 0.91, 'ESC/RAIL_L');
      place(g, box(0.075, 0.07, len + 0.02), handrail, p.a, p.b, o + p.width / 4, 0.91, 'ESC/RAIL_R');
      place(g, box(p.width / 2, 0.10, len + 0.02), steel, p.a, p.b, o, -0.14, 'ESC/BODY');
      place(g, box(0.055, 0.045, len + 0.02), edgeLight, p.a, p.b, o - p.width / 4, 0.98, 'ESC/EDGE_L');
      place(g, box(0.055, 0.045, len + 0.02), edgeLight, p.a, p.b, o + p.width / 4, 0.98, 'ESC/EDGE_R');
    }
    root.add(g);
  }
  return { root, pairs, stats };
}
