import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VISIBILITY_KEYS, STATES, VISIBILITY_MATRIX,
  visibilityFor, resolveVisibility, validateContract,
} from './visibilityContract.js';

test('契约自检零问题：五种状态 × 九个构件全有定义', () => {
  assert.deepEqual([...validateContract()], []);
  assert.equal(STATES.length, 5);
  assert.equal(VISIBILITY_KEYS.length, 9);
  for (const state of STATES) {
    assert.equal(Object.keys(visibilityFor(state)).length, VISIBILITY_KEYS.length);
    for (const key of VISIBILITY_KEYS) assert.ok(key in visibilityFor(state));
  }
});

test('A13 红线：默认态屋顶全覆盖 + 四墙闭合 + 室内层关闭', () => {
  const o = visibilityFor('overview');
  assert.equal(o.roof, true);
  assert.equal(o.walls, true);
  assert.equal(o.interiorLayer, false);
  assert.equal(o.actors, false);
  assert.equal(o.routeLine, false);
});

test('飘窗格根因被堵：亮窗/冠部任何状态都跟随 massing', () => {
  for (const state of STATES) {
    const row = visibilityFor(state);
    assert.equal(row.towerWindows, 'follow-massing');
    assert.equal(row.crowns, 'follow-massing');
  }
  assert.equal(resolveVisibility('crowd', 'towerWindows'), true);
  assert.equal(resolveVisibility('crowd', 'crowns'), true);
  assert.equal(resolveVisibility('cut', 'towerWindows'), false, '剖切态亮窗必须一起消失');
  assert.equal(resolveVisibility('cut', 'crowns'), false);
});

test('找店演示态：只掀屋顶盖板，不剖整栋楼', () => {
  const c = visibilityFor('crowd');
  assert.equal(c.roof, false);
  assert.equal(c.walls, true);
  assert.equal(c.facade, true);
  assert.equal(c.massing, true);
  assert.equal(c.actors, true);
  assert.equal(c.routeLine, true);
  assert.equal(c.interiorLayer, false, '找店演示不叠加室内扩展层');
});

test('室内展示态：只掀盖板，室内层可见，塔楼保留', () => {
  const i = visibilityFor('interior');
  assert.equal(i.roof, false);
  assert.equal(i.massing, true);
  assert.equal(i.interiorLayer, true);
  assert.equal(i.actors, false);
});

test('单层态不整组隐藏塔楼；裁剪仍由宿主 clipping plane 负责', () => {
  const f = visibilityFor('floor');
  assert.equal(f.massing, true);
  assert.equal(f.facade, true);
  assert.equal(f.roof, true);
  assert.equal(resolveVisibility('floor', 'towerWindows'), true);
});

test('未知状态/构件返回 null，不静默 fallback 成可见', () => {
  assert.equal(visibilityFor('__bad__'), null);
  assert.equal(resolveVisibility('__bad__', 'roof'), null);
  assert.equal(resolveVisibility('crowd', '__bad__'), null);
  assert.equal(resolveVisibility('crowd', 'roof', false), false);
});

test('矩阵冻结：调用方不能就地改写目标态', () => {
  assert.ok(Object.isFrozen(VISIBILITY_MATRIX));
  assert.ok(Object.isFrozen(VISIBILITY_MATRIX.crowd));
  assert.throws(() => { 'use strict'; VISIBILITY_MATRIX.crowd.roof = true; }, TypeError);
});
