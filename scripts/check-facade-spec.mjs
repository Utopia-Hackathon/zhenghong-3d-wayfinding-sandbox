// 外观参数门禁：确保「现实」有依据、「工程」有边界，且不碰 A13 已判通过的几何。
import { PODIUM, TOWER_FACADE, SHELL, MASSING_SPEC, CROWN, FINS, ENTRANCE, CITY,
         bayCount, towerVisibleHeight, towerRect, crownWedge, crownEdgeSegments,
         cityBlock, EVIDENCE_LEVEL } from '../src/facadeSpec.js';
import { TOWERS, PODIUM_HEIGHT, towerFootprints, massingTopY } from '../src/massing.js';
import fs from 'node:fs';

const problems = [];
const ok = (c, msg) => { if (!c) problems.push(msg); };

// ① 参数收敛：三处渲染模块不得再硬编码旧模数
const HARDCODE = {
  'src/planFacade.js': [/1\.92/, /1\.62/, /2\.95/],
  'src/shell.js': [/const WALL_T = 0\.3/, /const PARAPET_H = 1\.2/, /c\.width = 128/],
  'src/massing.js': [/export const PODIUM_HEIGHT = 32/],
};
for (const [f, pats] of Object.entries(HARDCODE)) {
  const s = fs.readFileSync(f, 'utf8');
  for (const p of pats) ok(!p.test(s), `${f} 仍有未收敛硬编码 ${p}`);
}
// 且必须真的 import 真源
for (const f of ['src/planFacade.js', 'src/shell.js', 'src/massing.js']) {
  ok(/facadeSpec\.js/.test(fs.readFileSync(f, 'utf8')), `${f} 未引用 facadeSpec.js`);
}

// ② 数值零变化（第 0 层是纯重构，不许夹带形态修正）
ok(PODIUM_HEIGHT === 32, '裙房高被改动');
ok(TOWERS.length === 2 && TOWERS[0].height === 132 && TOWERS[1].height === 78, '塔楼体量被改动');
ok(PODIUM.columnPitch === 1.92 && TOWER_FACADE.mullionPitch === 1.62 && TOWER_FACADE.transomPitch === 2.95, '立面模数被改动');
ok(SHELL.facadeCanvas[0] === 128 && SHELL.facadeCanvas[1] === 64, '外墙分带纹理被改动');

// ③ 纯函数行为边界
ok(bayCount(0, 1.92) === 1, 'bayCount 零长度未兜底');
ok(bayCount(19.2, 1.92) === 10, 'bayCount 与 planFacade 口径不一致');
ok(towerVisibleHeight({ height: 132 }) === 132 - 32 - 0.7, '塔楼可见高度口径不一致');
const B = { minX: -30, maxX: 30, minZ: -26, maxZ: 26, w: 60, d: 52 };
const rects = towerFootprints(B);
const fromSpec = MASSING_SPEC.towers.map((t) => towerRect(t, B));
ok(JSON.stringify(rects.map(({ x0, x1, z0, z1 }) => [x0, x1, z0, z1])) ===
   JSON.stringify(fromSpec.map(({ x0, x1, z0, z1 }) => [x0, x1, z0, z1])), 'towerRect 与宿主 towerFootprints 不一致');
ok(massingTopY(B) === 132, '取景上限被改动');
// 塔楼必须落在裙房轮廓内（A13 外观完整性）
for (const r of rects) ok(r.x0 >= B.minX && r.x1 <= B.maxX && r.z0 >= B.minZ && r.z1 <= B.maxZ, `${r.id} 越出裙房轮廓`);

// ④ 真实性红线：不许把示意参数写成实测
ok(EVIDENCE_LEVEL['diagram-only'].includes('示意'), '依据等级定义缺失');
const spec = fs.readFileSync('src/facadeSpec.js', 'utf8');
ok(spec.includes('不是实测标高'), '塔楼高度未标注为示意');
ok(spec.includes('不据此推断实楼层数'), '横梁节距未标注不推断层数');
const card = 'docs/FACADE-REALISM-SOURCES.md';
ok(fs.existsSync(card), '缺少实拍依据卡');
if (fs.existsSync(card)) {
  const c = fs.readFileSync(card, 'utf8');
  ok(c.includes('读不出'), '依据卡未列出「读不出」项');
  ok(c.includes('口径冲突'), '依据卡未登记公开资料与实拍的口径冲突');
  ok(!/185\s*m\s*\/\s*180\s*m\s*双塔已采用/.test(c), '依据卡擅自宣称采用了未核实高度');
}

// ⑤ L1 斜切冠：楔形不得自交、不得越出塔楼轮廓加外挑、两塔斜向相反
const B2 = { minX: -30, maxX: 30, minZ: -26, maxZ: 26, w: 60, d: 52 };
const crownTops = [];
MASSING_SPEC.towers.forEach((t, i) => {
  const r = towerRect(t, B2);
  const w = crownWedge(r, CROWN, i === 0 ? CROWN.mainSlant : CROWN.secondSlant);
  const base = w.verts[0][1];
  const tops = w.verts.slice(4).map((v) => v[1]);
  ok(w.verts.length === 8 && w.faces.length === 12, `${t.id} 楔形顶点/面数不对`);
  ok(w.verts.slice(0, 4).every((v) => v[1] === base), `${t.id} 冠底面不水平`);
  ok(Math.min(...tops) > base, `${t.id} 斜切面穿到底面以下（自交）`);
  ok(Math.max(...tops) - Math.min(...tops) >= 3, `${t.id} 斜切落差太小，形态读不出来`);
  ok(crownEdgeSegments(r, CROWN, i === 0 ? 1 : -1).length === 4, `${t.id} 冠缘灯边数不对`);
  // 不外挑过头：相对塔楼矩形最多 CROWN.overhang
  for (const v of w.verts) {
    ok(v[0] >= r.x0 - CROWN.overhang - 1e-6 && v[0] <= r.x1 + CROWN.overhang + 1e-6,
       `${t.id} 楔形 x 越界`);
    ok(v[2] >= r.z0 - CROWN.overhang - 1e-6 && v[2] <= r.z1 + CROWN.overhang + 1e-6,
       `${t.id} 楔形 z 越界`);
  }
  crownTops.push(tops[0] - tops[1]);
});
ok(crownTops[0] * crownTops[1] < 0, '两塔斜切方向未相反（实拍是一正一反）');

// ⑥ L1 细翼片：不能与宿主粗翼片共面、不能细到远处糊成噪点
ok(FINS.height >= 0.06, '细翼片过细，远处会糊成噪点（shell.js 已记录该教训）');
ok(FINS.offset < 0.15, '细翼片 offset 未内收，会与宿主 0.15 粗翼片共面');
ok(FINS.height < PODIUM.spandrelUpperH, '细翼片不应比宿主粗翼片还厚');

// ⑦ L3 城市：确定性、高度分层、不侵入场地主体
let hMin = Infinity, hMax = -Infinity, rMin = Infinity, rMax = 0;
const tiers = {};
for (let i = 0; i < CITY.count; i++) {
  const b = cityBlock(i);
  ok(JSON.stringify(b) === JSON.stringify(cityBlock(i)), `cityBlock(${i}) 不确定`);
  ok(b.h >= CITY.hMin && b.setbackH > 0 && b.setbackW > 0, `cityBlock(${i}) 形态越界`);
  ok(b.setbackW <= Math.min(b.w, b.d), `cityBlock(${i}) 退台比楼还宽`);
  hMin = Math.min(hMin, b.h); hMax = Math.max(hMax, b.h);
  const r = Math.hypot(b.x, b.z); rMin = Math.min(rMin, r); rMax = Math.max(rMax, r);
  tiers[b.tier] = (tiers[b.tier] || 0) + 1;
}
ok(rMin >= CITY.rMin - 1e-6, '城市楼群侵入场地主体（半径过小）');
ok(rMax <= CITY.rMax + 1e-6, '城市楼群越过远景范围');
ok(hMax - hMin >= 30, '城市天际线没有高度分层');
ok(Object.keys(tiers).length >= 3, '城市方位分区未形成 cbd/mid/low 三级');
ok(ENTRANCE.paving.dz0 > 0, '入口铺装未落在门外');
console.log(`  L1/L3：楔形 2 座（落差 ${CROWN.drop}m、方向相反）/ 细翼片 ${FINS.height}m 内收 ${FINS.offset}m / 城市 ${CITY.count} 栋 高 ${hMin.toFixed(1)}~${hMax.toFixed(1)}m 分区 ${JSON.stringify(tiers)}`);

if (problems.length) { console.error('FAIL'); problems.forEach((p) => console.error(' -', p)); process.exit(1); }
console.log('[OK] 外观参数单一真源：4 处硬编码已收敛 / 数值零变化 / 纯函数与宿主同源 / 塔楼不越轮廓');
console.log('边界：L0 纯重构零回归；L1/L3 只叠加 allOnly 新几何，不改宿主墙体/屋顶/点位/导航；塔楼 132/78m 仍标「体量示意」，A13 口径不受影响。');
