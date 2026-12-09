// 整体建模 L1 · 形态现实化（叠加层，可一键回退）
//
// 依据：docs/FACADE-REALISM-SOURCES.md 对 6 张 official 实拍的逐张判读。
//   building-1.jpg → 双向斜切塔冠、白色细密横翼片
//   building-2.jpg → 入口金属雨棚 + 旋转门 + 礼仪柱 + 大板石材铺装
//
// 设计纪律（与 L0 一脉相承）：
//  1. 只叠加新几何，**不改宿主任何源码文件**；形态参数全部来自 facadeSpec.js；
//  2. 全部 allOnly（只在总览显示），单层视图由 setDetailFloor 自动隐藏，不跨层悬空；
//  3. InstancedMesh 合批，带统一命名前缀 ARCH/，不与宿主分组冲突；
//  4. `?scarch0=1` 不挂载本层并恢复宿主原平顶冠，A/B 与紧急回退都可用；
//  5. 不写 stores.json / NAVIGATION.json、不注册导航节点、不改 A13 的墙体与屋顶。
import * as THREE from 'three';
import { CROWN, FINS, ENTRANCE, PODIUM, CITY, cityBlock,
         crownWedge, crownEdgeSegments } from '../facadeSpec.js';
import { ENTRANCES } from '../building.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 16);

function inst(group, geo, mat, list, name) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const o = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(1, 0, 0);
  list.forEach((t, i) => {
    o.position.set(t.p[0], t.p[1], t.p[2]);
    o.scale.set(t.s[0], t.s[1], t.s[2]);
    if (t.q) { q.copy(t.q); o.quaternion.copy(q); }
    else o.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    o.updateMatrix(); m.setMatrixAt(i, o.matrix);
  });
  m.instanceMatrix.needsUpdate = true;
  m.name = name; m.userData.group = 'showcase-architecture';
  group.add(m);
  return m;
}

/** 把线段 p1→p2 变成一根细盒（用来沿斜切冠顶缘走一圈轮廓灯）。 */
function edgeBox(p1, p2, h) {
  const a = new THREE.Vector3(...p1), b = new THREE.Vector3(...p2);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
  return { p: a.add(b).multiplyScalar(0.5).toArray(), s: [len, h, h], q };
}

/* ── 1. 斜切塔冠 ────────────────────────────────────────────────── */
function buildCrowns(g, model, M) {
  const lights = [];
  let wedges = 0;
  const towers = model.towers || [];
  towers.forEach((t, i) => {
    const slant = i === 0 ? CROWN.mainSlant : CROWN.secondSlant;
    const { verts, faces } = crownWedge(t, CROWN, slant);
    const pos = [], idx = [];
    for (const v of verts) pos.push(v[0], v[1], v[2]);
    for (const f of faces) idx.push(f[0], f[1], f[2]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, M.tower);
    mesh.name = `ARCH/CROWN_${t.id}`;
    mesh.userData.kind = 'showcase-crown';
    g.add(mesh); wedges++;
    for (const [a, b] of crownEdgeSegments(t, CROWN, slant)) {
      lights.push(edgeBox(a, b, CROWN.edgeLightH));
    }
  });
  inst(g, BOX, M.ledCool, lights, 'ARCH/CROWN_EDGE_LIGHT');
  return { wedges, edges: lights.length };
}

/* ── 2. 裙房次级细横翼片 ─────────────────────────────────────────── */
/** 与 planFacade.edgeBox 同源：轮廓逆时针，右法线朝外；offset 比宿主更靠内 → 形成进退。 */
function finEdge(a, b, y, offset) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const L = Math.hypot(dx, dz);
  if (L < 1e-6) return null;
  return {
    p: [(a[0] + b[0]) / 2 + dz / L * offset, y, (a[1] + b[1]) / 2 - dx / L * offset],
    s: [L, FINS.height, FINS.depth], ry: Math.atan2(-dz, dx),
  };
}
function buildFins(g, model, M) {
  const hull = model.hull || [];
  const list = [];
  const levels = Math.min(FINS.levelsFromTop, model.floors.length);
  for (let lv = 1; lv <= levels; lv++) {
    // 宿主粗翼片中心在 lv*4 - 0.22（高 0.44）；细翼片放在它下方 0.14m，留 0.1m 空隙不共面
    const y = lv * 4 - PODIUM.spandrelUpperH - 0.14;
    for (let i = 0; i < hull.length; i++) {
      const e = finEdge(hull[i], hull[(i + 1) % hull.length], y, FINS.offset);
      if (e) list.push(e);
    }
  }
  inst(g, BOX, M.ledge, list, 'ARCH/FINS');
  return list.length;
}

/* ── 3. 入口门廊 ─────────────────────────────────────────────────── */
function buildEntrance(g, model, M) {
  const ent = ENTRANCES.find((e) => e.facing === 's') || ENTRANCES[0];
  if (!ent) return { canopy: 0, columns: 0, paving: 0 };
  const sgn = 1;                       // facing 's' → 朝世界 +z 外
  const cz = ent.z + ENTRANCE.canopy.out * sgn;
  const cy = ENTRANCE.canopy.y;

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(ENTRANCE.canopy.w, ENTRANCE.canopy.h, ENTRANCE.canopy.d), M.ledge);
  canopy.position.set(ent.x, cy, cz);
  canopy.name = 'ARCH/ENTRANCE_CANOPY';
  g.add(canopy);

  const strips = [{
    p: [ent.x, cy - ENTRANCE.canopy.h / 2 - 0.04, cz + ENTRANCE.canopy.d / 2 - 0.12],
    s: [ENTRANCE.canopyLight.w, ENTRANCE.canopyLight.h, 0.09],
  }];
  inst(g, BOX, M.ledWarm, strips, 'ARCH/ENTRANCE_CANOPY_LIGHT');

  // 旋转门：玻璃圆筒 + 中轴 + 4 片门扇，放在门洞外侧（不嵌入墙体，A13 墙闭合不受影响）
  const dz = ent.z + ENTRANCE.revolving.out * sgn;
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(ENTRANCE.revolving.r, ENTRANCE.revolving.r,
      ENTRANCE.revolving.h, 24, 1, true), M.railGlass);
  drum.position.set(ent.x, ENTRANCE.revolving.h / 2, dz);
  drum.name = 'ARCH/ENTRANCE_REVOLVING';
  g.add(drum);
  const blades = [], axles = [];
  for (let i = 0; i < ENTRANCE.revolving.blades; i++) {
    const a = i * Math.PI / ENTRANCE.revolving.blades;
    blades.push({
      p: [ent.x + Math.cos(a) * ENTRANCE.revolving.r / 2,
          ENTRANCE.revolving.h / 2,
          dz + Math.sin(a) * ENTRANCE.revolving.r / 2],
      s: [ENTRANCE.revolving.r, ENTRANCE.revolving.h - 0.12, 0.045], ry: -a,
    });
  }
  axles.push({ p: [ent.x, ENTRANCE.revolving.h / 2, dz], s: [0.09, ENTRANCE.revolving.h, 0.09] });
  inst(g, BOX, M.railGlass, blades, 'ARCH/ENTRANCE_BLADES');
  inst(g, CYL, M.darkMetal, axles, 'ARCH/ENTRANCE_AXLE');

  const cols = [];
  for (let i = 0; i < ENTRANCE.columns.count; i++) {
    const sx = i === 0 ? -1 : 1;
    cols.push({
      p: [ent.x + sx * ENTRANCE.columns.dx, ENTRANCE.columns.h / 2,
          ent.z + ENTRANCE.columns.out * sgn],
      s: [ENTRANCE.columns.r, ENTRANCE.columns.h, ENTRANCE.columns.r],
    });
  }
  inst(g, CYL, M.ledge, cols, 'ARCH/ENTRANCE_COLUMNS');

  // 大板石材铺装：只画分格缝（薄盒），不盖掉宿主广场贴图，避免共面 z-fighting
  const P = ENTRANCE.paving, seams = [];
  const x0 = ent.x + P.dx0, x1 = ent.x + P.dx1;
  const z0 = ent.z + P.dz0, z1 = ent.z + P.dz1;
  for (let z = z0; z <= z1 + 1e-6; z += P.cell) {
    seams.push({ p: [(x0 + x1) / 2, P.y, z], s: [x1 - x0, 0.012, P.seam] });
  }
  for (let x = x0; x <= x1 + 1e-6; x += P.cell) {
    seams.push({ p: [x, P.y, (z0 + z1) / 2], s: [P.seam, 0.012, z1 - z0] });
  }
  inst(g, BOX, M.darkMetal, seams, 'ARCH/PAVING_SEAMS');
  return { canopy: 1, columns: cols.length, paving: seams.length };
}

/* ── 4. L3 城市天际线分层 ──────────────────────────────────────── */
function buildCity(g, M) {
  const bodies = [], setbacks = [], windows = [];
  for (let i = 0; i < CITY.count; i++) {
    const b = cityBlock(i);
    bodies.push({ p: [b.x, b.h / 2, b.z], s: [b.w, b.h, b.d] });
    setbacks.push({
      p: [b.x, b.h + b.setbackH / 2, b.z],
      s: [b.setbackW, b.setbackH, b.setbackW],
    });
    // 亮窗只贴在朝场景中心的一面；日间整组隐藏，夜景才点亮（attach.setMode 控制）
    const inward = Math.hypot(b.x, b.z);
    const nx = -b.x / inward, nz = -b.z / inward;
    const rows = Math.max(1, Math.floor((b.h * (1 - CITY.windowRowsFrom)) / CITY.windowPitchY));
    for (let c = 0; c < CITY.windowCols; c++) {
      for (let r = 0; r < rows; r++) {
        if (((i * 31 + c * 7 + r * 13) % 100) / 100 > CITY.litRatio) continue;
        const off = (c - (CITY.windowCols - 1) / 2) * (Math.min(b.w, b.d) / (CITY.windowCols + 0.5));
        // 沿楼面切向偏移（与法向正交）
        const tx = -nz, tz = nx;
        const yy = b.h * CITY.windowRowsFrom + (r + 0.5) * CITY.windowPitchY;
        if (yy >= b.h - 0.4) continue;
        windows.push({
          p: [b.x + nx * (b.w / 2 + 0.06) + tx * off, yy,
              b.z + nz * (b.d / 2 + 0.06) + tz * off],
          s: [0.9, 1.5, 0.06], ry: Math.atan2(nx, nz),
        });
      }
    }
  }
  inst(g, BOX, M.city, bodies, 'ARCH/CITY_BODIES');
  inst(g, BOX, M.city, setbacks, 'ARCH/CITY_SETBACKS');
  const win = inst(g, BOX, M.window, windows, 'ARCH/CITY_WINDOWS');
  if (win) win.visible = false;                   // 日间不亮，夜景由 setMode 打开
  return { bodies: bodies.length, windows: windows.length };
}

/**
 * 构建 L1（形态）+ L3（城市语境）叠加层。
 * @returns {{root:THREE.Group, savedHidden:Array, counts:object}}
 */
export function buildArchitecture(model, M) {
  const root = new THREE.Group();
  root.name = 'SHOWCASE_ARCHITECTURE';
  root.userData.allOnly = true;         // setDetailFloor：单层自动隐藏，不跨层悬空

  // 记录并隐藏宿主原平顶冠 / 原随机城市方块（detach 时精确恢复）
  const savedHidden = [];
  model.massing?.traverse((o) => {
    if (o.userData?.kind === 'plan-tower-crown') {
      savedHidden.push({ o, visible: o.visible });
      o.visible = false;
    }
  });

  const g = new THREE.Group(); g.name = 'ARCH'; root.add(g);
  const crowns = buildCrowns(g, model, M);
  const fins = buildFins(g, model, M);
  const entrance = buildEntrance(g, model, M);
  const city = buildCity(g, M);
  return { root, savedHidden, counts: { ...crowns, fins, ...entrance, ...city } };
}

/** 回退：恢复宿主原平顶冠（root 本身由 attach.detach 一并移除）。 */
export function restoreHidden(savedHidden) {
  for (const { o, visible } of savedHidden) o.visible = visible;
}
