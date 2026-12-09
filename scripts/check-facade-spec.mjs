// 外观参数门禁：确保「现实」有依据、「工程」有边界，且不碰 A13 已判通过的几何。
import { PODIUM, TOWER_FACADE, SHELL, MASSING_SPEC, bayCount, towerVisibleHeight, towerRect, EVIDENCE_LEVEL } from '../src/facadeSpec.js';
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

if (problems.length) { console.error('FAIL'); problems.forEach((p) => console.error(' -', p)); process.exit(1); }
console.log('[OK] 外观参数单一真源：4 处硬编码已收敛 / 数值零变化 / 纯函数与宿主同源 / 塔楼不越轮廓');
console.log('边界：第 0 层为纯重构，不改任何渲染几何，A13 四项判据不受影响；塔楼 132/78m 仍标「体量示意」。');
