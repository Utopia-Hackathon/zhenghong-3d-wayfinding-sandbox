import test from 'node:test';
import assert from 'node:assert/strict';
import { PODIUM, TOWER_FACADE, SHELL, MASSING_SPEC, bayCount, towerVisibleHeight, towerRect } from './facadeSpec.js';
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
