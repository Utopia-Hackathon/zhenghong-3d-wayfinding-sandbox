import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildCrowdMatchingGeometry } from './crowdMatchingGeometry.js';
import { addPlanEntrance } from './planEntrance.js';
import { addPlanEscalators } from './planEscalators.js';
import { addPlanLifts } from './planLifts.js';
import { buildPlanFloors, isWalkable } from './planScene.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const align = read('../data/plans/CALIBRATION.json').floors;
const navigation = read('../data/plans/NAVIGATION.json');

function modelAndPlans() {
  const plans = [];
  for (let index = 1; index <= 8; index += 1) {
    const floor = `f${index}`;
    plans.push({
      floor,
      plan: read(`../data/plans/${floor}/plan.json`),
      names: read(`../data/plans/${floor}/names.json`).blocks,
    });
  }
  const model = buildPlanFloors(plans, { align });
  addPlanEscalators(model, align, navigation.escalatorFits || []);
  addPlanEntrance(model, navigation.entranceFits);
  addPlanLifts(model, align, navigation.liftFits);
  return { model, plans };
}

test('六家店均可从 F1 模型入口连通，并带真实跨层时间', () => {
  const { model, plans } = modelAndPlans();
  const geometry = buildCrowdMatchingGeometry(model, plans, align, navigation);
  assert.equal(geometry.stores.length, 6);
  assert.equal(new Set(geometry.stores.map(({ floor }) => floor)).size, 3);
  for (const store of geometry.stores) {
    assert.equal(store.startRoute[0].floor, 'f1');
    assert.equal(store.endRoute.at(-1).floor, store.floor);
    assert.ok(store.travelMinutes > 0);
    assert.ok(store.verticalMinutes > 0);
    assert.ok(store.alternatives.some(({ kind }) => kind === 'escalator'));
    assert.ok(store.queue.length >= 3);
    assert.equal(isWalkable(model, store.floor, store.door.x, store.door.z), true);
  }
});
