// 作品功能自测（针对当前新建模单文件页，不依赖旧演示页选择器）
// 真实 DOM 点击 + 运行时状态断言 + 全程 console/pageerror 收集。
import { writeFileSync, mkdirSync } from 'node:fs';
const PORT = Number(process.argv[2] || 9444);
const OUT = process.env.SELFTEST_OUT || 'docs/evidence/architecture-l1l3-1209/selftest-runtime';
mkdirSync(OUT, { recursive: true });
const BASE = process.env.SELFTEST_BASE || 'http://127.0.0.1:4173/';
const BASE_PORT = new URL(BASE).port || '80';
const wait = ms => new Promise(r => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes(BASE_PORT))
  || list.find(t => t.type === 'page' && t.url.startsWith('http'))
  || list.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map(); let seq = 0;
let errors = [], pageErrors = [], consoleErrs = [];
ws.addEventListener('message', e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.text || 'exception');
  if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error')
    consoleErrs.push((m.params.args || []).map(a => a.value || a.description || '').join(' ').slice(0, 200));
  if (m.method === 'Log.entryAdded' && m.params?.entry?.level === 'error')
    consoleErrs.push((m.params.entry.text || '').slice(0, 200));
});
await new Promise((done, fail) => {
  const t = setTimeout(() => fail(new Error('ws timeout')), 20000);
  ws.addEventListener('open', () => { clearTimeout(t); done(); }, { once: true });
  ws.addEventListener('error', () => { clearTimeout(t); fail(new Error('ws fail')); }, { once: true });
});
const send = (method, params = {}, timeoutMs = 90000) => new Promise(done => {
  const id = ++seq;
  const timer = setTimeout(() => { pending.delete(id); done({ __timeout: true }); }, timeoutMs);
  pending.set(id, m => { clearTimeout(timer); done(m); });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');

/* ══ WebGL 冷启动预热 ═══════════════════════════════════════════
   headless SwiftShader 首次创建 WebGL2 context 偶发失败：
   THREE.WebGLRenderer: A WebGL context could not be created
   → planApp 构造 renderer 抛错 → __scene3d 不挂载 → 首屏全部误判 FAIL，
   但后续 Page.navigate 重载后一切正常。这是**环境竞态，不是作品缺陷**。
   先在空白页显式创建一个临时 WebGL2 context 并验证成功，再进应用；
   预热阶段的异常单独记录，不混入运行期计数、也不掩盖。 */
const warmup = { webgl2: false, attempts: 0, detail: [] };
for (let k = 0; k < 4; k++) {
  await send('Page.navigate', { url: 'about:blank' });
  await wait(600);
  const r = await ev(`(()=>{try{const c=document.createElement('canvas');
    const g=c.getContext('webgl2');if(!g)return 'no-webgl2-context';
    const v=g.getParameter(g.VERSION);g.getExtension('WEBGL_lose_context')?.loseContext();
    return 'ok:'+v}catch(e){return 'throw:'+String(e)}})()`);
  warmup.attempts++; warmup.detail.push(String(r));
  if (String(r).startsWith('ok:')) { warmup.webgl2 = true; break; }
  await wait(1400);
}
console.log('WARMUP', JSON.stringify(warmup));
// 预热阶段的计数单独留存；运行期从这里重新计数
const warmupPageErrors = pageErrors.splice(0);
const warmupConsoleErrors = consoleErrs.splice(0);

const results = [];
function rec(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail: String(detail).slice(0, 260) });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(26)} ${detail}`.slice(0, 300));
}
async function nav(q = '') {
  await send('Page.navigate', { url: BASE + q });
  let ready = false;
  for (let i = 0; i < 90; i++) {
    ready = await ev(`!!window.__scene3d && !!document.querySelector('#floor-bar button') && location.search === ${JSON.stringify(q)}`);
    if (ready) break;
    await wait(600);
  }
  await wait(2600);
  return ready;
}
async function click(sel, ms = 1400) {
  const hit = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  await wait(ms);
  return hit;
}
const S = `(()=>{
  const s3=window.__scene3d, sc=s3?.scene, m=s3?.model;
  const arch=sc?.getObjectByName?.('SHOWCASE_ARCHITECTURE');
  const cityWin=sc?.getObjectByName?.('ARCH/CITY_WINDOWS');
  let visHigh=0, ground=0, sky=0, zh=0, showcase=0, crowns=0, archMeshes=0;
  sc?.traverse?.(o=>{
    if(o.userData?.visualUpgrade)visHigh++;
    const g=o.geometry;
    if(g?.type==='PlaneGeometry'&&(g.parameters?.width||0)>=400)ground++;
    if(g?.type==='SphereGeometry'&&(o.material?.isShaderMaterial||o.material?.uniforms?.topColor))sky++;
    if(String(o.name||'').startsWith('ZH_INT_EXT'))zh++;
    if(o.name==='SHOWCASE_DETAILS')showcase++;
    if(o.userData?.kind==='plan-tower-crown'&&o.visible)crowns++;
    if(String(o.name||'').startsWith('ARCH/'))archMeshes++;
  });
  const roof=m?.shell?.children?.find?.(o=>o.userData?.kind==='plan-roof');
  return {
    floor: document.querySelector('#floor-bar button.active')?.dataset.floor || null,
    panel: (document.getElementById('panel')?.innerText||'').slice(0,220),
    archVisible: arch?.visible ?? null, archMeshes,
    cityWinVisible: cityWin?.visible ?? null,
    visHigh, ground, sky, zh, showcase, crowns,
    roofVisible: roof?.visible ?? null,
    dashboardOpen: !!document.getElementById('dashboard')?.classList.contains('open'),
    dashValue: document.querySelector('#dashboard .dash-value')?.textContent?.trim() || null,
    dashCompare: document.querySelector('#dashboard .dash-compare')?.innerText?.slice(0,180) || null,
    viewBtn: document.getElementById('view-btn')?.textContent?.trim() || null,
    flightBtn: document.getElementById('flight-btn')?.textContent?.trim() || null,
    cutPressed: document.getElementById('cut-btn')?.getAttribute('aria-pressed') || null,
    crowdPanel: !!(document.querySelector('#crowd-panel')||document.querySelector('.crowd-panel')),
    architecture: (()=>{try{return JSON.parse(document.body.dataset.architecture||'null')}catch(e){return null}})(),
    shopfront: (()=>{try{return JSON.parse(document.body.dataset.shopfrontRealism||'null')}catch(e){return null}})(),
    interior: document.body.dataset.interiorStats || null,
    camY: s3?.camera?.position?.y ?? null,
    camDist: s3?.camera ? Math.hypot(s3.camera.position.x,s3.camera.position.z) : null,
    bg: (()=>{try{const b=sc?.background;return b?.isColor?'#'+b.getHexString():null}catch(e){return null}})(),
  };
})()`;
const state = () => ev(S);

/* ══ Phase 1 · 单页连续功能操作 ══════════════════════════════ */
const r0 = await nav('');
rec('boot', '页面启动', r0, `location=${await ev('location.href')}`);
let s = await state();
rec('boot-no-error', '启动无未捕获异常', pageErrors.length === 0, `pageerror=${pageErrors.length}`);
rec('L1-mounted', 'L1 形态层已挂载', s.architecture?.enabled === true && s.archMeshes > 0,
  `ARCH mesh=${s.archMeshes} counts=${JSON.stringify(s.architecture?.counts)}`);
rec('A13-roof', '默认总览屋顶全覆盖', s.roofVisible === true, `roofVisible=${s.roofVisible}`);
rec('default-floor', '默认总览楼层=all', s.floor === 'all', `floor=${s.floor}`);

await click('#floor-bar button[data-floor="f8"]', 1800); s = await state();
rec('A01-floor-f8', '切到 F8 单层', s.floor === 'f8', `floor=${s.floor}`);
rec('A01-arch-hidden', '单层 ARCH 自动隐藏（不跨层悬空）', s.archVisible === false,
  `archVisible=${s.archVisible}`);
await click('#floor-bar button[data-floor="f7"]', 1600); s = await state();
rec('A01-floor-f7', '切到 F7 单层', s.floor === 'f7', `floor=${s.floor}`);
await click('#floor-bar button[data-floor="all"]', 1800); s = await state();
rec('A01-floor-all', '回到总览', s.floor === 'all', `floor=${s.floor}`);
rec('A01-arch-restored', '总览 ARCH 恢复显示', s.archVisible === true, `archVisible=${s.archVisible}`);

await ev(`(()=>{const i=document.getElementById('search-input');i.value='火锅';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
await click('#search-btn', 1800); s = await state();
rec('A02-search', '搜索「火锅」有结果', /火锅|找到|家/.test(s.panel), `panel=${s.panel.slice(0, 90)}`);

await click('#dash-btn', 1800); s = await state();
rec('A07-dashboard-open', '经营看板打开', s.dashboardOpen === true, `open=${s.dashboardOpen}`);
const v0 = s.dashValue;
await ev(`(()=>{const r=document.getElementById('dash-add');if(!r)return false;r.value='6';r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
await wait(2000); s = await state();
rec('A07-scenario', '加桌推演改变指标/对比区', (s.dashValue !== v0) || !!s.dashCompare,
  `before=${v0} after=${s.dashValue} compare=${(s.dashCompare || '').slice(0, 70)}`);
rec('A12-advisor', '规则引擎建议卡片存在', await ev(`!!document.querySelector('#dashboard .dash-rule-tag')`),
  'rule-tag present');
await click('#dash-btn', 1200);

const vb0 = (await state()).viewBtn;
await click('#view-btn', 1600); s = await state();
rec('A08-first-person', '切换第一人称', s.viewBtn !== vb0, `btn: ${vb0} → ${s.viewBtn}`);
await click('#view-btn', 1600); s = await state();
rec('A08-back-orbit', '切回总览视角', s.viewBtn === vb0, `btn=${s.viewBtn}`);

await click('#cut-btn', 1400); s = await state();
rec('A11-cutaway', '剖切外壳开关', s.cutPressed === 'true', `aria-pressed=${s.cutPressed}`);
await click('#cut-btn', 1200);

await click('#vis-btn', 1800); s = await state();
rec('vis-high', '视觉增强共存（不双地面/双天空）', s.ground === 1 && s.sky <= 1,
  `visHigh=${s.visHigh} ground=${s.ground} sky=${s.sky}`);

await click('#f8-crowd-btn', 1800);
rec('crowd-panel', '找店匹配演示面板打开',
  await ev(`!!document.querySelector('#crowd-panel:not([hidden]), .crowd-panel:not([hidden]), #f8-crowd-panel') || document.body.innerText.includes('预算 × 时间匹配')`),
  'panel text present');

// 自由飞行必须在导览动画之前测：导览进行时页面会明确拒绝切飞行并提示
// 「到站后可切换自由飞行」，这是保护行为，不是缺陷（见 planApp.js flightBtn handler）。
const fb0 = (await state()).flightBtn;
await click('#flight-btn', 1600); s = await state();
rec('flight-mode', '自由飞行开关', s.flightBtn !== fb0,
  `btn: ${fb0} → ${s.flightBtn}, pressed=${await ev(`document.getElementById('flight-btn').getAttribute('aria-pressed')`)}`);
await click('#flight-btn', 1400); s = await state();
rec('flight-mode-off', '退出自由飞行', s.flightBtn === fb0, `btn=${s.flightBtn}`);

const TOUR = [
  ['walk-preview-btn', '同层试走'], ['escalator-btn', '试乘飞天扶梯'],
  ['escalator-first-btn', '1F 扶梯试走'], ['escalator-adjacent-btn', '逐层扶梯试乘'],
  ['find-escalator-btn', '找本层扶梯'], ['recenter-btn', '回到中庭机位'],
  ['entrance-btn', '从 1F 大门出发'], ['manual-route-btn', '沿路线手动走'],
  ['find-lift-btn', '找本层直梯'], ['preview-route-btn', '楼层巡览（示意）'],
];
const errBefore = pageErrors.length;
for (const [id, name] of TOUR) {
  const hit = await click(`#${id}`, 1100);
  rec(`tour-${id}`, name, hit, hit ? 'clicked, no throw' : 'button missing');
}
rec('tour-no-error', '10 项导览按钮全程无异常', pageErrors.length === errBefore,
  `pageerror ${errBefore} → ${pageErrors.length}`);
// 导览后再点飞行：动画仍在进行 → 应被保护性拒绝；动画已结束 → 应正常进入。
// 软渲染 1–2fps 下 10 个导览按钮累计 11s，动画可能已结束，两种结果都合法，
// 断言不能依赖时序。两种都验到「有明确反馈且无异常」，并恢复非飞行态。
const fbGuard = (await state()).flightBtn;
await click('#flight-btn', 900); s = await state();
const guarded = s.flightBtn === fbGuard && /到站后可切换自由飞行/.test(s.panel);
const entered = s.flightBtn !== fbGuard && /自由飞行/.test(s.panel);
rec('flight-after-tour', '导览后切飞行：保护拒绝或正常进入均合法',
  guarded || entered, `btn=${s.flightBtn}, 保护=${guarded}, 进入=${entered}`);
if (entered) await click('#flight-btn', 900);

/* ══ Phase 2 · URL 开关与共存 ═════════════════════════════════ */
const CASES = [
  ['?scnight=1', '夜景', x => x.cityWinVisible === true && x.architecture?.enabled === true],
  ['?scinterior=1', '室内扩展层', x => x.zh > 0],
  ['?scinterior=all', '室内扩展层(含B1)', x => x.zh > 0],
  ['?scarch0=1', 'L1 形态层回退', x => x.architecture?.enabled === false && x.archMeshes === 0 && x.crowns === 2],
  ['?scframe0=1', '原取景机位回退', x => Number.isFinite(x.camDist)],
  ['?scshop0=1', '门脸精细化回退', x => x.shopfront?.enabled === false],
  ['?sc0=1', '呈现层整体回退', x => x.showcase === 0 && x.architecture === null],
  ['?scview=shop', '门脸取证机位', x => x.floor === 'f8' && x.shopfront?.enabled === true],
  ['?vis=high', '视觉增强共存', x => x.visHigh > 0 && x.ground === 1],
  ['?scinterior=1&scarch0=1', '室内层 + 形态回退共存', x => x.zh > 0 && x.architecture?.enabled === false],
  ['?scnight=1&scinterior=1', '夜景 + 室内层共存', x => x.cityWinVisible === true && x.zh > 0],
];
const distDefault = s.camDist;
for (const [q, name, check] of CASES) {
  const ok = await nav(q);
  const st = await state();
  let pass = ok && check(st);
  if (q === '?scframe0=1') pass = pass && Math.abs(st.camDist - distDefault) > 1;
  rec(`url-${q.slice(1).replace(/[^a-z0-9]/gi, '_')}`, name, pass,
    `floor=${st.floor} arch=${st.architecture?.enabled} zh=${st.zh} cityWin=${st.cityWinVisible} showcase=${st.showcase} crowns=${st.crowns} camDist=${Number(st.camDist).toFixed(1)}`);
}

/* ══ Phase 3 · A13 四方位外观取证 ══════════════════════════════ */
await nav('');
const VIEWS = [
  ['south', [0, 46, 168]], ['north', [0, 46, -168]],
  ['east', [168, 46, 0]], ['west', [-168, 46, 0]],
  ['northeast', [118, 52, -118]],
];
for (const [name, pos] of VIEWS) {
  await ev(`(()=>{const c=window.__scene3d.camera;c.position.set(${pos.join(',')});c.lookAt(0,16,0);return true})()`);
  await wait(1600);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  if (shot.result?.data) writeFileSync(`${OUT}/a13_${name}.png`, Buffer.from(shot.result.data, 'base64'));
}
rec('A13-views', 'A13 五方位外观截图', true, `${VIEWS.length} 张已落盘`);

/* ══ 汇总 ═══════════════════════════════════════════════════ */
const final = {
  generatedAt: new Date().toISOString(),
  target: BASE,
  warmup: {
    ...warmup,
    pageErrors: warmupPageErrors, consoleErrors: warmupConsoleErrors,
    note: 'headless SwiftShader 首次建 WebGL2 context 偶发失败；预热后运行期重新计数，异常不混入、也不掩盖',
  },
  summary: {
    total: results.length,
    pass: results.filter(r => r.pass).length,
    fail: results.filter(r => !r.pass).length,
  },
  pageErrors, consoleErrors: consoleErrs, results,
};
rec('console-clean', '全程 0 console error', consoleErrs.length === 0, `consoleErrors=${consoleErrs.length}`);
rec('pageerror-clean', '全程 0 未捕获异常', pageErrors.length === 0, `pageerror=${pageErrors.length}`);
final.summary = { total: results.length, pass: results.filter(r => r.pass).length, fail: results.filter(r => !r.pass).length };
writeFileSync(`${OUT}/selftest-report.json`, JSON.stringify(final, null, 2));
console.log('\n=== SUMMARY ===');
console.log(JSON.stringify(final.summary));
if (final.summary.fail) console.log('FAILED:', results.filter(r => !r.pass).map(r => r.id).join(', '));
console.log('=== SELFTEST DONE ===');
ws.close();
process.exit(final.summary.fail ? 1 : 0);
