#!/usr/bin/env node
/**
 * 室内空间层 × 宿主平面 · 穿模防回归门禁（纯 Node 标准库，零依赖）
 *
 * 复现 planScene.js 的 planToWorld / align / 逐层中庭口径，把 interior.js 的
 * 面片逐一对照宿主真实实体店铺体块，确保融合后：
 *   嵌实体 = 0 / 楼外 = 0 / 跨层 = 0 / 双套门头 = 0 / B1 穿 1F = 0
 *   采光顶整体位于屋顶之上
 *
 * 用法： node scripts/check-interior-overlap.mjs
 * 退出码：0 全过；1 有冲突（CI 门禁 / PR 必跑项）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildHostContext, fitInteriorData, checkInteriorOverlap,
} from '../src/showcase/interiorFit.js';
import { ZH_INTERIOR_FLOORS, ZH_INTERIOR_B1 } from '../src/showcase/interior.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLOORS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'];

function readJson(p) { return JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')); }

const plans = FLOORS.map((floor) => ({
  floor,
  plan: readJson(`data/plans/${floor}/plan.json`),
}));
const align = readJson('data/plans/CALIBRATION.json').floors;
const ctx = buildHostContext(plans, align);

const problems = [];
const results = [];

for (const [name, data] of [['FLOORS', ZH_INTERIOR_FLOORS], ['B1', ZH_INTERIOR_B1]]) {
  const before = checkInteriorOverlap(data, ctx);
  const { data: fitted, stats } = fitInteriorData(data, ctx, { roofTopY: ctx.topY });
  const after = checkInteriorOverlap(fitted, ctx);
  results.push({ name, before, after, stats });

  for (const k of ['solid', 'outside', 'cross', 'dup', 'b1Above']) {
    if (after[k] !== 0) problems.push(`${name}: 融合后仍有 ${k}=${after[k]}`);
  }
  if (after.clean + Object.values(after).filter((v) => typeof v === 'number').reduce((a, b) => a + b, 0) - after.total !== 0) {
    // 仅作完整性提示，不作为失败条件
  }
  if (stats.kept === 0) problems.push(`${name}: 融合后 0 个面片，室内层被清空`);

  // 采光顶必须整体位于屋顶之上（roof.position.y = topY + 0.06）
  const roofFaces = fitted.faces.filter((f) => f.g === 'streetroof');
  if (roofFaces.length) {
    let minY = Infinity;
    for (const f of roofFaces) for (const q of f.p) minY = Math.min(minY, q[1]);
    if (minY < ctx.topY + 0.5) {
      problems.push(`${name}: 采光顶最低点 y=${minY.toFixed(2)} 未高于屋顶 ${ctx.topY + 0.06}`);
    }
    results[results.length - 1].streetRoofMinY = Number(minY.toFixed(2));
  }
}

console.log('=== 室内层 × 宿主平面 融合检查 ===');
console.log(`宿主轮廓 bbox: x[${Math.min(...ctx.hull.map(p => p[0])).toFixed(1)}, ${Math.max(...ctx.hull.map(p => p[0])).toFixed(1)}]`
  + ` z[${Math.min(...ctx.hull.map(p => p[1])).toFixed(1)}, ${Math.max(...ctx.hull.map(p => p[1])).toFixed(1)}]`
  + ` | 屋顶 y=${ctx.topY + 0.06}`);
for (const r of results) {
  const b = r.before, a = r.after, s = r.stats;
  console.log(`\n[${r.name}]`);
  console.log(`  原始 faces=${b.total}  嵌实体=${b.solid} 楼外=${b.outside} 跨层=${b.cross}`
    + ` 双套门头=${b.dup} B1穿1F=${b.b1Above}`);
  console.log(`  融合 faces=${a.clean}  (剔除 嵌实体=${s.solid} 楼外=${s.outside}`
    + ` 跨层=${s.cross} 门头=${s.dup} B1=${s.b1Above})`);
  console.log(`  lines ${s.lines}→${s.linesKept} | labels ${s.labels}→${s.labelsKept}`
    + (r.streetRoofMinY !== undefined ? ` | 采光顶最低 y=${r.streetRoofMinY}` : ''));
  console.log(`  融合后冲突: 嵌实体=${a.solid} 楼外=${a.outside} 跨层=${a.cross}`
    + ` 门头=${a.dup} B1=${a.b1Above}`);
}

if (problems.length) {
  console.error(`\n[FAIL] ${problems.length} 项：`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log('\n[OK] 室内层与宿主平面无穿模 / 无越界 / 无双套门头 / 采光顶在屋顶之上');
