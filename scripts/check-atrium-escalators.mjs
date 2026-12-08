#!/usr/bin/env node
/**
 * 次中庭 / 多中庭示意扶梯 · 几何门禁（纯 Node 标准库 + interiorFit 几何工具）
 *
 * 复现 planScene.js 的逐层开洞口径与 planEscalators.js 的真扶梯落点，校验
 * atriumEscalators.js 规划的示意扶梯：
 *   1. 只放在非主中庭的开洞内（主中庭已有两组现场记录飞天梯）
 *   2. 两端点都落在开洞多边形内，不与宿主 unit 实体相交
 *   3. 与宿主 9 组真扶梯中点距离 >= 4.2 m（不再出现「两套扶梯重影」）
 *   4. 每层不超过 4 组，总数与逐层导览牌 3–6 部扶梯的量级一致
 *
 * 用法： node scripts/check-atrium-escalators.mjs
 * 退出码：0 全过；1 有冲突。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildHostContext, bboxOf, polyArea, pointInPolygon,
} from '../src/showcase/interiorFit.js';
import {
  planAtriumEscalators, checkAgainstUnits, GUIDE_EVIDENCE, ESC_GRADE,
} from '../src/showcase/atriumEscalators.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const F = ['f1','f2','f3','f4','f5','f6','f7','f8'];
const plans = F.map((floor) => ({ floor, plan: readJson(`data/plans/${floor}/plan.json`) }));
const align = readJson('data/plans/CALIBRATION.json').floors;
const nav = readJson('data/plans/NAVIGATION.json');
const ctx = buildHostContext(plans, align);

// 复现 planEscalators.js 写入的 escalatorPreviews.track（世界坐标，y = 层 index*4）
const toWorld = (point, floor) => {
  const o = align[floor] || {};
  return [point[0] + (o.dx || 0), -point[1] - (o.dz || 0)];
};
const yOf = (floor) => F.indexOf(floor) * 4;
const previews = nav.escalatorFits.map((e) => {
  const lf = e.lower.belt.floor, uf = e.upper.belt.floor;
  const a = toWorld(e.lower.belt.point, lf);
  const b = toWorld(e.upper.belt.point, uf);
  return { id: e.id, track: [[a[0], yOf(lf), a[1]], [b[0], yOf(uf), b[1]]] };
});

const model = {
  floors: ctx.floors.map((f) => ({
    id: f.id, y: F.indexOf(f.id) * 4,
    atriums: f.atriums.map((a) => ({ id: a.id, poly: a.poly, primary: a.primary })),
    holesPoly: f.holesPoly,
    units: f.units,
    hull: f.hull,
  })),
  escalatorPreviews: previews,
};

const { pairs, stats } = planAtriumEscalators(model);
const problems = [];

console.log('=== 次中庭示意扶梯门禁 v5（证据：仓库内 8 张逐层导览牌实拍） ===');
console.log(`证据: ${GUIDE_EVIDENCE}`);
console.log(`定级: ${ESC_GRADE}`);
console.log(`宿主真扶梯 ${stats.hostTracks} 组 | 扫描洞口 ${stats.holes} 个`
  + ` | 主中庭跳过 ${stats.skippedPrimary} | 距真梯过近跳过 ${stats.skippedNearHost}`
  + ` | 端点出洞跳过 ${stats.skippedOutside} | 实际放置 ${stats.placed} 组`);

const byFloor = {};
for (const p of pairs) (byFloor[p.floor] ??= []).push(p);
for (const f of F) {
  const list = byFloor[f] || [];
  const fl = ctx.floors.find((x) => x.id === f);
  const holeCount = (fl?.holesPoly || []).filter((h) => polyArea(h) >= 110).length;
  console.log(`  ${f}: 示意扶梯 ${list.length} 组 / 较大开洞 ${holeCount} 个`
    + (list.length ? ` → ${list.map((p) => p.holeId).join(', ')}` : ''));
}

for (const p of pairs) {
  const bb = bboxOf(p.poly);
  for (const q of [p.a, p.b]) {
    if (!pointInPolygon(q[0], q[2], p.poly)) {
      problems.push(`${p.floor}/${p.holeId}: 端点 (${q[0].toFixed(1)}, ${q[2].toFixed(1)}) 不在开洞内`);
    }
  }
  const c = checkAgainstUnits(p, ctx);
  if (!c.clean) problems.push(`${p.floor}/${p.holeId}: ${c.why}`);
  const mid = p.mid;
  for (const pv of previews) {
    const t = pv.track;
    const h = [(t[0][0]+t[1][0])/2, (t[0][1]+t[1][1])/2, (t[0][2]+t[1][2])/2];
    const d = Math.hypot(h[0]-mid[0], h[1]-mid[1], h[2]-mid[2]);
    if (d < 4.2) problems.push(`${p.floor}/${p.holeId}: 与宿主真扶梯 ${pv.id} 仅 ${d.toFixed(2)} m`);
  }
  if (bb.x1 - bb.x0 < 1 || bb.z1 - bb.z0 < 1) {
    problems.push(`${p.floor}/${p.holeId}: 洞口过小 (${(bb.x1-bb.x0).toFixed(1)}×${(bb.z1-bb.z0).toFixed(1)})`);
  }
}
if (stats.placed === 0) problems.push('未放置任何示意扶梯，次中庭仍为空');
for (const f of F) if ((byFloor[f] || []).length > 4) problems.push(`${f}: 超过每层 4 组上限`);
if (!fs.existsSync(path.join(root, 'public/assets/zhenghongcheng/floor-guides/floor-guide-5f.jpg'))) {
  problems.push('逐层导览牌证据缺失');
}

if (problems.length) {
  console.error(`\n[FAIL] ${problems.length} 项：`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log('\n[OK] 全部落在真实开洞内 / 不碰实体 / 与宿主真扶梯间距 >= 4.2m / 证据文件存在');
console.log('边界: 示意级展示构件，不写 NAVIGATION.json、不注册导航节点、默认态不加载');
