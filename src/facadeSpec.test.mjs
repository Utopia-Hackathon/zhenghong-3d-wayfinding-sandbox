import test from 'node:test';
import assert from 'node:assert/strict';
import { PODIUM, TOWER_FACADE, SHELL, MASSING_SPEC, CROWN, FINS, CITY,
         bayCount, towerVisibleHeight, towerRect, crownWedge, crownEdgeSegments,
         cityBlock } from './facadeSpec.js';
import { towerFootprints, massingTopY, PODIUM_HEIGHT, TOWERS } from './massing.js';

test('第 0 层纯重构：数值一个未变', () => {
  assert.equal(PODIUM_HEIGHT, 32);
  assert.deepEqual(TOWERS.map((t) => t.height), [132, 78]);
  assert.equal(PODIUM.columnPitch, 1.92);
  assert.equal(TOWER_FACADE.mullionPitch, 1.62);
  assert.equal(TOWER_FACADE.transomPitch, 2.95);
  assert.deepEqual(SHELL.facadeCanvas, [128, 64]);
});
test('bayCount 与 planFacade 的 Math.round(length/pitch) 同源', () => {
  assert.equal(bayCount(0, 1.92), 1);
  assert.equal(bayCount(1, 1.92), 1);
  assert.equal(bayCount(19.2, 1.92), 10);
  for (const L of [3, 7.5, 22, 40]) assert.equal(bayCount(L, 1.92), Math.max(1, Math.round(L / 1.92)));
});
test('towerVisibleHeight 与 addTowerFacade 同源', () => {
  assert.equal(towerVisibleHeight({ height: 132 }), 99.3);
  assert.equal(towerVisibleHeight({ height: 20 }), 0);
});
test('towerRect 与宿主 towerFootprints 完全一致，且塔楼不越裙房', () => {
  const B = { minX: -30, maxX: 30, minZ: -26, maxZ: 26, w: 60, d: 52 };
  for (let i = 0; i < TOWERS.length; i++) {
    const a = towerFootprints(B)[i], b = towerRect(MASSING_SPEC.towers[i], B);
    assert.deepEqual([a.x0, a.x1, a.z0, a.z1], [b.x0, b.x1, b.z0, b.z1]);
    assert.ok(a.x0 >= B.minX && a.x1 <= B.maxX && a.z0 >= B.minZ && a.z1 <= B.maxZ);
  }
  assert.equal(massingTopY(B), 132);
});

test('L1 斜切冠：楔形不自交、两塔反向、冠缘 4 边', () => {
  const B = { minX: -30, maxX: 30, minZ: -26, maxZ: 26, w: 60, d: 52 };
  const slopes = [];
  for (const [i, t] of MASSING_SPEC.towers.entries()) {
    const r = towerRect(t, B);
    const w = crownWedge(r, CROWN, i === 0 ? CROWN.mainSlant : CROWN.secondSlant);
    assert.equal(w.verts.length, 8);
    assert.equal(w.faces.length, 12);
    const base = w.verts[0][1];
    assert.ok(w.verts.slice(0, 4).every((v) => v[1] === base), '冠底必须水平');
    const tops = w.verts.slice(4).map((v) => v[1]);
    assert.ok(Math.min(...tops) > base, '斜切面不得穿到底面以下');
    assert.ok(Math.max(...tops) - Math.min(...tops) >= 3);
    assert.equal(crownEdgeSegments(r, CROWN, i === 0 ? 1 : -1).length, 4);
    slopes.push(tops[0] - tops[1]);
  }
  assert.ok(slopes[0] * slopes[1] < 0, '两塔斜切方向必须相反');
});
test('L1 细翼片不与宿主粗翼片共面', () => {
  assert.ok(FINS.offset < 0.15);
  assert.ok(FINS.height >= 0.06 && FINS.height < PODIUM.spandrelUpperH);
});
test('L3 城市天际线确定性、分层、不侵入场地', () => {
  const hs = [], rs = [], tiers = new Set();
  for (let i = 0; i < CITY.count; i++) {
    const b = cityBlock(i);
    assert.deepEqual(b, cityBlock(i));
    hs.push(b.h); rs.push(Math.hypot(b.x, b.z)); tiers.add(b.tier);
    assert.ok(b.setbackW <= Math.min(b.w, b.d));
  }
  assert.ok(Math.min(...rs) >= CITY.rMin - 1e-6);
  assert.ok(Math.max(...rs) <= CITY.rMax + 1e-6);
  assert.ok(Math.max(...hs) - Math.min(...hs) >= 30);
  assert.ok(tiers.size >= 3);
});
