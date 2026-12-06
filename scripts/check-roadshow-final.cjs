const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// playwright 不是本项目依赖（CI 不跑本脚本）。本机复跑前需：
//   npm i -D playwright && npx playwright install chromium
// 或用 CHROME_PATH 指向已安装的 Chrome/Chromium。
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('[skip] 未安装 playwright。复跑请先执行：npm i -D playwright && npx playwright install chromium');
  process.exit(0);
}

const url = process.env.ROADSHOW_URL || 'http://127.0.0.1:4174/index.html';
// 证据目录默认落在仓库内（跨平台），可用环境变量覆盖。
const evidenceRoot = process.env.ROADSHOW_EVIDENCE_DIR || path.resolve(__dirname, '../docs/evidence/roadshow-final');

(async () => {
  fs.mkdirSync(evidenceRoot, { recursive: true });
  const launchOpts = { headless: true, args: ['--no-proxy-server'] };
  if (process.env.CHROME_PATH) launchOpts.executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch(launchOpts);
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__guide && window.__manualTour), null, { timeout: 30000 });

    await page.locator('#search-input').fill('太二');
    await page.locator('#search-btn').click();
    await page.waitForTimeout(700);
    await page.locator('#manual-route-btn').click();
    await page.waitForTimeout(700);

    const started = await page.evaluate(() => ({
      status: window.__manualTour.getStatus(),
      trace: window.__manualTour.getTrace(),
      viewButton: document.getElementById('view-btn').textContent,
      routeButton: document.getElementById('manual-route-btn').textContent,
      panel: document.getElementById('panel').innerHTML,
    }));
    assert.equal(started.status.active, true);
    assert.equal(started.status.currentFloor, 'f1');
    assert.equal(started.status.targetFloor, 'f8');
    assert.ok(started.status.steps >= 5, `expected at least 5 transfers, got ${started.status.steps}`);
    assert.equal(started.routeButton, '停止手动路线');
    assert.equal(started.viewButton, '切换到总览');
    await page.screenshot({ path: `${evidenceRoot}/01-first-person-start.png` });

    for (let step = 0; step < started.status.steps; step += 1) {
      const before = await page.evaluate(() => window.__manualTour.getStatus());
      assert.ok(before.nextFrom, `missing next transfer before step ${step}`);
      await page.evaluate(({ x, y, z }) => {
        const camera = window.__scene3d.camera;
        camera.position.set(x, y, z);
      }, before.nextFrom);
      await page.keyboard.press('KeyE');
      await page.waitForFunction(() => window.__manualTour.getStatus().riding, null, { timeout: 5000 });
      await page.screenshot({ path: `${evidenceRoot}/ride-${String(step + 1).padStart(2, '0')}.png` });
      await page.waitForFunction((expected) => {
        const status = window.__manualTour.getStatus();
        return !status.riding && status.completedTransfers >= expected;
      }, step + 1, { timeout: 60000 });
      const landed = await page.evaluate(() => window.__manualTour.getStatus());
      assert.ok(landed.completedTransfers > before.completedTransfers, `transfer ${step + 1} did not advance`);
      assert.ok(landed.currentFloor !== before.currentFloor, `transfer ${step + 1} did not change floor`);
    }

    const landed = await page.evaluate(() => window.__manualTour.getStatus());
    assert.equal(landed.currentFloor, 'f8');
    assert.equal(landed.completedTransfers, landed.steps);
    await page.evaluate(({ x, y, z }) => {
      const camera = window.__scene3d.camera;
      camera.position.set(x, y, z);
    }, landed.target);
    await page.waitForFunction(() => !window.__manualTour.getStatus()?.active, null, { timeout: 5000 });
    await page.screenshot({ path: `${evidenceRoot}/03-store-door.png` });

    await page.locator('#search-input').fill('太二');
    await page.locator('#search-btn').click();
    await page.waitForTimeout(700);
    await page.locator('#manual-route-btn').click();
    await page.waitForTimeout(500);
    const restarted = await page.evaluate(() => window.__manualTour.getStatus());
    assert.equal(restarted.active, true);

    const pose = await page.evaluate(() => ({
      floor: document.querySelector('#floor-bar button.active')?.dataset.floor,
      camera: window.__scene3d.camera.position.toArray(),
    }));
    await page.locator('#view-btn').click();
    await page.waitForTimeout(700);
    const overview = await page.evaluate(() => ({
      active: document.querySelector('#floor-bar button.active')?.dataset.floor,
      viewButton: document.getElementById('view-btn').textContent,
      trace: window.__manualTour.getTrace().length,
    }));
    assert.equal(overview.active, 'all');
    assert.equal(overview.viewButton, '切换到第一人称');
    assert.ok(overview.trace > 0);
    await page.screenshot({ path: `${evidenceRoot}/04-overview-route.png` });

    await page.locator('#view-btn').click();
    await page.waitForTimeout(700);
    const restored = await page.evaluate((floor) => ({
      active: document.querySelector('#floor-bar button.active')?.dataset.floor,
      distance: Math.hypot(
        window.__scene3d.camera.position.x - floor.camera[0],
        window.__scene3d.camera.position.z - floor.camera[2],
      ),
    }), pose);
    assert.equal(restored.active, 'f1');
    assert.ok(restored.distance < 0.02, `manual pose moved by ${restored.distance}`);

    assert.deepEqual(errors, [], JSON.stringify(errors));
    const evidence = { url, started, landed, overview, restored, errors };
    fs.writeFileSync(`${evidenceRoot}/roadshow-final-browser.json`, JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({
      started: { currentFloor: started.status.currentFloor, targetFloor: started.status.targetFloor, steps: started.status.steps },
      landed,
      overview,
      restored,
      errors,
    }, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
