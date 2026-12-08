#!/usr/bin/env node
/**
 * 室内空间层 × 宿主平面 · 穿模防回归门禁 v4（纯 Node 标准库，零依赖）
 *
 * 复现 planScene.js 的 planToWorld / align / 逐层中庭口径，把 interior.js 的
 * 面片逐一对照宿主真实实体店铺体块，确保融合后：
 *   嵌实体 = 0（面片 XZ 与 unit 多边形精确相交判定，非中心点近似）
 *   楼外 = 0 / 跨层 = 0 / 双套门头 = 0 / B1 穿 1F = 0
 *   落在宿主开洞空区 / 屋顶之上 = 100%
 *   采光顶整体位于屋顶之上，且水平落在 8F 主中庭内
 *
 * 用法： node scripts/check-interior-overlap.mjs
 * 退出码：0 全过；1 有冲突（CI 门禁 / PR 必跑项）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildHostContext, fitInteriorData, checkInteriorOverlap,
  pointInPolygon, bboxOf,
} from '../src/showcase/interiorFit.js';
import { ZH_INTERIOR_FLOORS, ZH_INTERIOR_B1 } from '../src/showcase/interior.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLOORS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'];
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const plans = FLOORS.map((floor) => ({ floor, plan: readJson(`data/plans/${floor}/plan.json`) }));
const align = readJson('data/plans/CALIBRATION.json').floors;
const ctx = buildHostContext(plans, align);
const topY = ctx.topY;

/** 判定一个面片是否落在宿主开洞空区（或屋顶之上）。
 *  用各层主中庭 bbox 的并集：跨层构件两端顶点可能按各自 y 映射到不同楼层，
 *  按单层判定会把这类正常构件误报。真正「不碰实体」由精确相交判定保证。 */
const ALL_BOX = (() => {
  const bs = ctx.floors.map((f) => f.atriumBox).filter(Boolean);
  return {
    x0: Math.min(...bs.map((b) => b.x0)), x1: Math.max(...bs.map((b) => b.x1)),
    z0: Math.min(...bs.map((b) => b.z0)), z1: Math.max(...bs.map((b) => b.z1)),
  };
})();
function inVoidOrAboveRoof(face) {
  let cy = 0, cx = 0, cz = 0;
  for (const q of face.p) { cx += q[0]; cy += q[1]; cz += q[2]; }
  const n = face.p.length;
  cy /= n; cx /= n; cz /= n;
  if (cy > topY + 0.45) return true;           // 屋顶之上的采光顶等
  const pad = 0.6;
  return cx >= ALL_BOX.x0 - pad && cx <= ALL_BOX.x1 + pad
    && cz >= ALL_BOX.z0 - pad && cz <= ALL_BOX.z1 + pad;
}

const problems = [];
const results = [];

for (const [name, data, relocate] of [
  ['FLOORS', ZH_INTERIOR_FLOORS, true],
  ['B1', ZH_INTERIOR_B1, false],
]) {
  const before = checkInteriorOverlap(data, ctx);
  const { data: fitted, stats } = fitInteriorData(data, ctx, { roofTopY: topY, relocate });
  const after = checkInteriorOverlap(fitted, ctx);
  const placed = relocate ? fitted.faces.filter(inVoidOrAboveRoof).length : null;
  const misplaced = relocate ? fitted.faces.length - placed : 0;
  const r = { name, before, after, stats, placed, misplaced, relocate };
  results.push(r);

  for (const k of ['solid', 'outside', 'cross', 'dup', 'b1Above']) {
    if (after[k] !== 0) problems.push(`${name}: 融合后仍有 ${k}=${after[k]}`);
  }
  if (stats.kept === 0) problems.push(`${name}: 融合后 0 个面片，室内层被清空`);
  if (relocate && misplaced > 0) {
    problems.push(`${name}: ${misplaced} 个面片未落在宿主开洞空区 / 屋顶之上`);
  }

  const roofFaces = fitted.faces.filter((f) => f.g === 'streetroof');
  if (roofFaces.length) {
    let minY = Infinity;
    const xs = [], zs = [];
    for (const f of roofFaces) for (const q of f.p) {
      minY = Math.min(minY, q[1]); xs.push(q[0]); zs.push(q[2]);
    }
    if (minY < topY + 0.5) problems.push(`${name}: 采光顶最低点 y=${minY.toFixed(2)} 未高于屋顶`);
    const f8 = ctx.floors[ctx.floors.length - 1];
    const b = f8.atriumBox;
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    if (b && (cx < b.x0 - 2 || cx > b.x1 + 2 || cz < b.z0 - 2 || cz > b.z1 + 2)) {
      problems.push(`${name}: 采光顶中心 (${cx.toFixed(1)}, ${cz.toFixed(1)}) 偏离 8F 主中庭`);
    }
    r.streetRoofMinY = Number(minY.toFixed(2));
    r.streetRoofCenter = [Number(cx.toFixed(1)), Number(cz.toFixed(1))];
  }
}

console.log('=== 室内层 × 宿主平面 融合检查 v4（精确多边形相交） ===');
console.log(`宿主 bbox x[${Math.min(...ctx.hull.map(p => p[0])).toFixed(1)}, ${Math.max(...ctx.hull.map(p => p[0])).toFixed(1)}]`
  + ` z[${Math.min(...ctx.hull.map(p => p[1])).toFixed(1)}, ${Math.max(...ctx.hull.map(p => p[1])).toFixed(1)}]`
  + ` | 屋顶 y=${topY + 0.06}`);
for (const f of ctx.floors) {
  const b = f.atriumBox;
  console.log(`  ${f.id}: units=${String(f.units.length).padStart(2)} holes=${f.holesPoly.length}`
    + ` atrium=${b ? `x[${b.x0.toFixed(1)},${b.x1.toFixed(1)}] z[${b.z0.toFixed(1)},${b.z1.toFixed(1)}]` : 'none'}`);
}
for (const r of results) {
  const b = r.before, a = r.after, s = r.stats;
  console.log(`\n[${r.name}]${r.stats.relocated ? ' 逐层空区重定位' : ' 仅裁切'}`);
  console.log(`  原始 faces=${b.total} 嵌实体=${b.solid} 楼外=${b.outside} 跨层=${b.cross}`
    + ` 双套门头=${b.dup} B1穿1F=${b.b1Above}`);
  console.log(`  融合 faces=${a.clean} 剔除(嵌实体=${s.solid} 楼外=${s.outside} 跨层=${s.cross}`
    + ` 门头=${s.dup} 重复飞天梯=${s.dupFly} B1=${s.b1Above})`);
  console.log(`  lines ${s.lines}→${s.linesKept} | labels ${s.labels}→${s.labelsKept}`
    + (r.relocate ? ` | 落入空区 ${r.placed}/${r.after.clean}` : ' | 空区判据 n/a（B1 无宿主平面）'));
  console.log(`  融合后冲突: 嵌实体=${a.solid} 楼外=${a.outside} 跨层=${a.cross}`
    + ` 门头=${a.dup} B1=${a.b1Above} | 已删示意飞天梯=${s.dupFly}`);
  if (r.streetRoofMinY !== undefined) {
    console.log(`  采光顶: 最低 y=${r.streetRoofMinY} 中心=(${r.streetRoofCenter.join(', ')})`);
  }
}

if (problems.length) {
  console.error(`\n[FAIL] ${problems.length} 项：`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log('\n[OK] 精确相交判定无穿模 / 无越界 / 无双套门头 / 全部落在空区 / 采光顶在屋顶之上');
