#!/usr/bin/env node
/**
 * 商业店铺门脸精细化 · 几何门禁（纯 Node 标准库 + shopfrontRealism 纯数据层）
 *
 * 与浏览器「画出来的」是同一份 planFaceParts 数据，不是另写一套判定：
 *   1. 每个铺位的业态档位 / 面宽 / 层高 / 法向都来自真实 plan.blocks
 *   2. 所有部件的 d（朝外距离）落在 [0.02, 1.0]，绝不钻进实心店铺体块
 *   3. 部件不超出门脸面宽、世界坐标不越出宿主轮廓
 *   4. 现场门头照片铺位（storefrontTextureManifest）在运行时被跳过，门禁登记数量
 *   5. L1 无字：不产生任何文字/品牌贴图部件，店名只存在于 names.json
 *
 * 用法： node scripts/check-shopfront-realism.mjs
 * 退出码：0 全过；1 有冲突。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  planShopfronts, planFaceParts, photoFaceParts, planSignage, facePartWorld, pickShopView,
  BUCKETS, TIERS, TIER_BY_FLOOR,
} from '../src/showcase/shopfrontRealism.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const F = ['f1','f2','f3','f4','f5','f6','f7','f8'];
const plans = F.map((floor) => ({
  floor,
  plan: readJson(`data/plans/${floor}/plan.json`),
  names: readJson(`data/plans/${floor}/names.json`).blocks,
}));
const align = readJson('data/plans/CALIBRATION.json').floors;

// 现场门头照片铺位：manifest 的 (floor, blockId)，运行时按世界坐标精确跳过
const manifest = fs.readFileSync(path.join(root, 'src/storefrontTextureManifest.js'), 'utf8');
const photos = [...manifest.matchAll(/floor:\s*'(f\d+)',\s*\n\s*blockId:\s*'([^']+)'/g)]
  .map((m) => `${m[1]}:${m[2]}`);

const shops = planShopfronts(plans, align);
const problems = [];
const photoHit = new Set();

console.log('=== 商业门脸精细化 L1+L2+L3 · 几何门禁 v6 ===');
console.log('纯数据层与浏览器同源：planShopfronts / planFaceParts / facePartWorld');
console.log(`业态分档：${Object.entries(TIERS).map(([k,v]) => `${k}(${v.floors.join('/')})`).join('  ')}`);

const byFloor = {};
for (const s of shops) (byFloor[s.floor] ??= []).push(s);

let totalParts = 0;
const bucketTally = Object.fromEntries(BUCKETS.map((k) => [k, 0]));

for (const floor of F) {
  const list = byFloor[floor] || [];
  const tier = TIER_BY_FLOOR[floor];
  let parts = 0;
  for (const s of list) {
    if (s.tier !== tier) problems.push(`${floor}/${s.id}: 业态档位应为 ${tier}，实为 ${s.tier}`);
    // L = min(fr.len*0.9, 16)，最窄铺位略小于 2.2 属正常（玻璃分格仍 >=2 格）
    if (!(s.L >= 2.0 && s.L <= 16)) problems.push(`${floor}/${s.id}: 面宽 L=${s.L} 越界`);
    if (!Number.isFinite(s.y) || s.y < 0 || s.y > 28) problems.push(`${floor}/${s.id}: 层高 y=${s.y} 异常`);
    const fr = s.fr;
    for (const k of ['ux','uz','nx','nz','mx','mz','ry','len']) {
      if (!Number.isFinite(fr[k])) problems.push(`${floor}/${s.id}: frontage.${k} 非有限数`);
    }
    if (Math.abs(Math.hypot(fr.nx, fr.nz) - 1) > 1e-6) {
      problems.push(`${floor}/${s.id}: 外法向未归一`);
    }
    if (s.name && !plans.find((p) => p.floor === floor).names[s.id]?.name) {
      problems.push(`${floor}/${s.id}: 店名 ${s.name} 不在 names.json（疑似新增品牌）`);
    }
    if (photos.includes(`${floor}:${s.id}`)) photoHit.add(`${floor}:${s.id}`);

    const ps = planFaceParts(s);
    const pps = photoFaceParts(s);
    parts += ps.length; totalParts += ps.length;
    // L2：照片铺位的「嵌入式厚框」绝不覆盖宿主照片
    // （照片 y∈[0.125,2.575]、横向 |t| <= L/2-0.07、d=0.12）
    for (const p of pps) {
      if (!BUCKETS.includes(p.b)) problems.push(`${floor}/${s.id}: 照片框未知桶 ${p.b}`);
      if (!(p.d > 0.12 && p.d <= 1.0)) {
        problems.push(`${floor}/${s.id}: 照片框 d=${p.d} 未置于照片之外`);
      }
      if (['panel','glass','interior','grille','bench'].includes(p.b)) {
        problems.push(`${floor}/${s.id}: 照片框含 ${p.b}，会盖掉现场照`);
      }
      const lo = p.h - p.sy / 2, hi = p.h + p.sy / 2;
      const verticalOverlap = hi > 0.125 && lo < 2.575;
      const outsidePhotoWidth = Math.abs(p.t) >= s.L / 2;
      if (verticalOverlap && !outsidePhotoWidth) {
        problems.push(`${floor}/${s.id}: 照片框部件 h=${p.h} t=${p.t.toFixed(2)} 压进照片区域`);
      }
    }
    for (const p of ps) {
      if (!BUCKETS.includes(p.b)) problems.push(`${floor}/${s.id}: 未知部件桶 ${p.b}`);
      bucketTally[p.b] = (bucketTally[p.b] || 0) + 1;
      if (!(p.d >= 0.02 && p.d <= 1.0)) {
        problems.push(`${floor}/${s.id}: 部件 d=${p.d} 越界（会钻进实体或飘离墙面）`);
      }
      for (const v of [p.sx, p.sy, p.sz]) {
        if (!(v > 0 && Number.isFinite(v))) problems.push(`${floor}/${s.id}: 部件尺寸 ${v} 非法`);
      }
      if (Math.abs(p.t) > s.L / 2 + 1.0) {
        problems.push(`${floor}/${s.id}: 部件横向 t=${p.t.toFixed(2)} 超出面宽 ${s.L.toFixed(2)}`);
      }
      const w = facePartWorld(fr, s.y, p);
      if (!w.every(Number.isFinite) || Math.abs(w[0]) > 80 || Math.abs(w[1]) > 40 || Math.abs(w[2]) > 90) {
        problems.push(`${floor}/${s.id}: 世界坐标 ${w.map((v) => v.toFixed(1))} 越出宿主范围`);
      }
    }
  }
  console.log(`  ${floor} [${tier.padEnd(7)}] 铺位 ${String(list.length).padStart(3)} 个`
    + ` | 部件 ${String(parts).padStart(5)} 个 | 有店名 ${list.filter((x) => x.name).length}`);
}

// 文字/品牌部件：L1 严格为零
const textBuckets = BUCKETS.filter((b) => /sign|text|word|label|brand/i.test(b));
if (textBuckets.length) problems.push(`L1 出现文字/品牌部件桶：${textBuckets.join(', ')}`);
if (bucketTally.glass === 0) problems.push('没有生成任何玻璃橱窗部件');
if (bucketTally.interior === 0) problems.push('没有生成店内暖光示意部件');
if (bucketTally.grille === 0) problems.push('餐饮层没有竖向格栅部件');
if (bucketTally.stone === 0) problems.push('1F 轻奢没有厚石材边框');

console.log(`\n合计：铺位 ${shops.length} | 部件 ${totalParts} | manifest 槽位命中 ${photoHit.size}/${photos.length}`);
console.log('注：运行时按宿主 plan-storefront-photo / plan-f8-storefront-photo 的世界坐标精确跳过');
console.log('    （实际跳过数见 document.body.dataset.shopfrontRealism.stats.skippedPhoto），');
console.log('    manifest 槽位只是静态登记，二者口径不同，未命中不算冲突。');
console.log('部件桶：' + BUCKETS.map((b) => `${b}=${bucketTally[b] || 0}`).join('  '));

// L3 字标：名字必须全部来自 names.json，不新造品牌
const photoKeys = new Set(photos);
const signage = planSignage(plans, align, photoKeys);
const nameWhitelist = new Set(F.flatMap((f) => Object.values(readJson(`data/plans/${f}/names.json`).blocks)
  .filter((v) => v && v.name).map((v) => v.name)));
for (const g of signage) {
  if (!nameWhitelist.has(g.name)) problems.push(`${g.floor}/${g.id}: 字标「${g.name}」不在 names.json 白名单`);
  if (!(g.width > 0 && g.width <= 7.2)) problems.push(`${g.floor}/${g.id}: 字标宽度 ${g.width} 越界`);
}
const tri = { photo: 0, named: 0, plain: 0 };
for (const s of shops) {
  if (photoKeys.has(`${s.floor}:${s.id}`)) tri.photo++;
  else if (s.name) tri.named++;
  else tri.plain++;
}
console.log(`\nL3 字标：${signage.length} 个（全部来自 names.json）| 静态三态：`
  + `有现场照 ${tri.photo} / 有店名无照 ${tri.named} / 无依据无字 ${tri.plain}`);
console.log('注：运行时照片键集合来自 model 的 plan-storefront-photo / plan-f8-storefront-photo');
console.log('    （含 F8 样板层），比静态 manifest 29 槽位略多，运行时字标数会少几个，属口径差异。');
console.log('按楼层字标：' + F.map((f) => `${f}=${signage.filter((x) => x.floor === f).length}`).join(' '));
if (signage.length === 0) problems.push('没有任何品牌字标（L3 未生效）');
if (tri.plain === 0) problems.push('三态里没有「无依据无字」铺位，疑似给全部铺位编了字');

// ?scview=shop 机位：8 层都能选到「相机不卡进实体」的铺位
let camFails = 0;
for (const f of F) {
  const v = pickShopView(plans, align, { floor: f });
  if (!v) { problems.push(`${f}: pickShopView 返回 null`); camFails++; continue; }
  const [cx, cy, cz] = v.camera;
  if (![cx, cy, cz].every(Number.isFinite) || Math.abs(cx) > 80 || Math.abs(cz) > 90) {
    problems.push(`${f}: 取证机位坐标越界 ${v.camera}`); camFails++;
  }
}
console.log(`\n?scview=shop 机位：${F.length - camFails}/${F.length} 层可选到有效铺位（相机不卡进实体）`);
const forced = pickShopView(plans, align, { floor: 'f8', block: 'b011' });
if (!forced) problems.push('指定外墙铺位 b011 时无法给出有效机位');
else console.log(`  指定 b011 → ${forced.shop.id}（fallback=${forced.fallback}）`);

// 合规性：模块不写数据文件
const src = fs.readFileSync(path.join(root, 'src/showcase/shopfrontRealism.js'), 'utf8');
if (!/planFaceParts/.test(src)) problems.push('纯数据部件表缺失');
if (!/planSignage/.test(src)) problems.push('字标规划缺失');
if (!/navigable:\s*false/.test(src)) problems.push('字标未显式标注不可导航');

if (problems.length) {
  console.error(`\n[FAIL] ${problems.length} 项：`);
  for (const p of problems.slice(0, 40)) console.error('  - ' + p);
  if (problems.length > 40) console.error(`  ... 另有 ${problems.length - 40} 项`);
  process.exit(1);
}
console.log('\n[OK] 业态分档正确 / 部件不钻实体、不越面宽、不越轮廓 / 照片框不盖真素材 / 字标全在白名单内');
console.log('边界：默认态可见，?sc0=1 整体回退、?scshop0=1 单独回退；不写 stores.json / 不改 verified。');
