// 功能状态门禁 · L0
// 校验 docs/FEATURE_STATUS.md 作为唯一真源是否自洽、是否与源码和三份文档矛盾。
// 只校验「记录一致性」，不判定功能好坏，也不改任何验收判定。
import fs from 'node:fs';
import path from 'node:path';

const STATUS = new Set(['已交付', '部分交付', '已落盘', '规划中']);
const problems = [];
const passed = [];
const ok = (cond, msg) => { if (cond) passed.push(msg); else problems.push(msg); };
const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => fs.existsSync(p);

// ── ① 解析唯一真源表格 ──────────────────────────────────────────────
const doc = 'docs/FEATURE_STATUS.md';
ok(exists(doc), `${doc} 存在`);
if (!exists(doc)) { report(); process.exit(1); }
const text = read(doc);
ok(text.includes('## 状态枚举') && text.includes('## 变更纪律'), '真源含状态枚举与变更纪律');
ok(text.includes('状态 ≠ 验收判定'), '真源保留「状态不等于验收判定」边界');

const rows = [];
for (const line of text.split('\n')) {
  if (!line.startsWith('|')) continue;
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  if (cells.length !== 6) continue;
  if (cells[0] === 'ID' || /^-+$/.test(cells[0])) continue;
  const clean = (s) => s.replace(/^`|`$/g, '').trim();
  const sources = [...cells[3].matchAll(/`([^`]+)`/g)]
    .map((m) => m[1]).filter((p) => /\.(js|mjs|json|yml|html|css)$/.test(p));
  rows.push({
    id: cells[0], module: cells[1], status: clean(cells[2]),
    sources, evidence: cells[4], boundary: cells[5],
  });
}
ok(rows.length >= 15, `真源登记表行数 ≥ 15（实际 ${rows.length}）`);
const ids = new Set();
for (const r of rows) {
  ok(!ids.has(r.id), `ID 不重复：${r.id}`);
  ids.add(r.id);
  ok(STATUS.has(r.status), `${r.id} 状态合法（${r.status}）`);
  if (r.status === '已交付' || r.status === '部分交付') {
    ok(r.sources.length > 0, `${r.id} ${r.status} 必须登记源码`);
    ok(r.evidence !== '—' && r.evidence.length > 0, `${r.id} ${r.status} 必须登记实测证据`);
  }
  for (const p of r.sources) {
    ok(!p.includes('..') && !path.isAbsolute(p), `${r.id} 源码路径不得越出仓库：${p}`);
    ok(exists(p), `${r.id} 登记的源码存在：${p}`);
  }
  if (r.status === '规划中') ok(r.sources.length === 0, `${r.id} 规划中不应登记已存在源码`);
}

// ── ② 反向覆盖：关键模块不得被写成「规划中」或漏登记 ──────────────────
const MUST_REGISTER = [
  'src/planApp.js', 'src/dashboard.js', 'src/advisor.js',
  'src/crowdMatchingPanel.js', 'src/crowdMatchingActors.js', 'src/engine/crowdMatching.js',
  'src/metricsDict.js', 'src/visibilityContract.js', 'src/design/tokens.js',
  'scripts/check-feature-status.mjs',
];
const allSources = new Set(rows.flatMap((r) => r.sources));
for (const p of MUST_REGISTER) {
  const hit = rows.find((r) => r.sources.includes(p));
  ok(!!hit, `关键模块已登记：${p}`);
  if (hit) ok(hit.status !== '规划中', `关键模块状态不是「规划中」：${p} → ${hit.status}`);
}
ok(allSources.size >= 20, `真源覆盖源码文件 ≥ 20（实际 ${allSources.size}）`);

// ── ③ L0 零接线：纯真源不得改变运行时画面 ────────────────────────────
const L0_MODULES = ['metricsDict', 'visibilityContract', 'design/tokens'];
const entryFiles = ['src/planApp.js', 'src/main.js', 'src/planMain.js', 'src/dashboard.js', 'src/crowdMatchingPanel.js'];
for (const f of entryFiles) {
  if (!exists(f)) continue;
  const s = read(f);
  for (const m of L0_MODULES) ok(!s.includes(m), `${f} 尚未接入 ${m}（L0 零画面改动）`);
}
ok(!read('index.html').includes('design-system.css'), 'index.html 尚未引入 design-system.css');

// 全 src 扫描：除单测与真源自身，不得有运行时 import
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.js') || e.name.endsWith('.mjs')) out.push(p);
  }
  return out;
}
const runtimeImports = [];
for (const f of walk('src')) {
  if (f.includes('.test.') || L0_MODULES.some((m) => f.includes(m.replace('design/', '')) || f.includes(m))) continue;
  const s = read(f);
  for (const m of L0_MODULES) if (s.includes(`./${m}.js`) || s.includes(`/${m}.js`)) runtimeImports.push(`${f} → ${m}`);
}
ok(runtimeImports.length === 0, `无运行时模块提前接线（${runtimeImports.join(', ') || '0 处'}）`);

// ── ④ 三份文档只能引用真源，不得各自维护矛盾进度 ─────────────────────
const docsToCheck = ['README.md', 'docs/WORK_DESC.md', 'docs/PAIN_POINT.md'];
for (const f of docsToCheck) {
  ok(exists(f), `${f} 存在`);
  if (exists(f)) ok(read(f).includes('FEATURE_STATUS.md'), `${f} 引用唯一真源`);
}

const pain = exists('docs/PAIN_POINT.md') ? read('docs/PAIN_POINT.md') : '';
const snapshotAt = pain.indexOf('历史快照');
const currentAt = pain.indexOf('当前状态');
ok(snapshotAt >= 0, 'PAIN_POINT 保留「历史快照」标记（不篡改预赛提交原文）');
ok(currentAt >= 0 && currentAt < snapshotAt, 'PAIN_POINT 当前状态区块位于历史快照之前');
const currentBlock = currentAt >= 0 ? pain.slice(currentAt, snapshotAt) : '';
for (const kw of ['顾客动线可视化', '两遍对比', '信息门控', '桌位利用率']) {
  ok(currentBlock.includes(kw), `PAIN_POINT 当前状态覆盖「${kw}」`);
}
ok(/已实现|部分实现/.test(currentBlock), 'PAIN_POINT 当前状态不再把四项全写成「尚未实现」');
ok(!currentBlock.includes('尚未实现、不作为已交付功能'), 'PAIN_POINT 当前状态无旧否定断言');

const wd = exists('docs/WORK_DESC.md') ? read('docs/WORK_DESC.md') : '';
ok(!wd.includes('12-03 功能冻结时'), 'WORK_DESC 不再以历史冻结时点作唯一判定指针');
ok(wd.includes('找店匹配'), 'WORK_DESC 补登记找店切片');

const rm = exists('README.md') ? read('README.md') : '';
ok(!rm.includes('以上为规划方向，尚未实现、不作为已交付功能'), 'README 无「尚未实现」旧断言');
ok(rm.includes('功能交付状态'), 'README 索引含功能交付状态入口');

// ── ⑤ CI 契约 job ───────────────────────────────────────────────────
const wf = exists('.github/workflows/check.yml') ? read('.github/workflows/check.yml') : '';
ok(wf.includes('check-feature-status.mjs'), 'CI 已纳入状态门禁');
ok(/contracts:/.test(wf), 'CI 存在第六个 contracts job');
ok(wf.includes('metricsDict.test.mjs') && wf.includes('visibilityContract.test.mjs') && wf.includes('tokens.test.mjs'),
  'CI 跑 L0 三组单测');

report();
function report() {
  console.log(`功能状态门禁：${passed.length} PASS / ${problems.length} FAIL`);
  for (const p of problems) console.log(`  FAIL  ${p}`);
  if (!problems.length) console.log('  [OK] 唯一真源自洽 · 关键模块无漏登记 · L0 零接线 · 三份文档零矛盾');
}
process.exit(problems.length ? 1 : 0);
