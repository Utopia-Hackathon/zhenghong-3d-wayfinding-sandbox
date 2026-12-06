import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CROWD_OBSERVED_PERSON_IDS,
  createCrowdMatchingComparison,
} from './crowdMatching.js';

const stores = [
  { id: 'f6-1', name: '六层店', floor: 'f6', cuisine: '烧烤', avgSpend: 75, travelMinutes: 1.1 },
  { id: 'f7-1', name: '七层店', floor: 'f7', cuisine: '日式简餐', avgSpend: 58, travelMinutes: 1.3 },
  { id: 'f8-1', name: '八层甲', floor: 'f8', cuisine: '酸菜鱼', avgSpend: 78, travelMinutes: 1.5 },
  { id: 'f8-2', name: '八层乙', floor: 'f8', cuisine: '金陵菜', avgSpend: 65, travelMinutes: 1.8 },
];

test('同批客人、桌位和到店顺序可确定性重放', () => {
  const comparison = createCrowdMatchingComparison(stores, { partyCount: 36 });
  assert.deepEqual(createCrowdMatchingComparison(stores, { partyCount: 36 }), comparison);
  assert.equal(comparison.experience.people, comparison.matching.people);
  assert.equal(comparison.experience.tables, comparison.matching.tables);
  assert.deepEqual(comparison.experience.observedPersonIds, CROWD_OBSERVED_PERSON_IDS);
  const experienceDecisions = comparison.experience.events.filter(({ type }) =>
    type === 'chosen' || type === 'declined');
  const matchingDecisions = comparison.matching.events.filter(({ type }) =>
    type === 'chosen' || type === 'declined');
  assert.deepEqual(
    experienceDecisions.map(({ personId, t }) => [personId, t]),
    matchingDecisions.map(({ personId, t }) => [personId, t]),
  );
});

test('匹配模式只从预算和时间均可行的候选中选择', () => {
  const comparison = createCrowdMatchingComparison(stores, { partyCount: 50 });
  const decisions = comparison.matching.events.filter(({ type }) => type === 'chosen');
  assert.ok(decisions.length > 0);
  for (const decision of decisions) {
    const selected = decision.options.find(({ storeId }) => storeId === decision.storeId);
    assert.equal(selected.eligible, true);
    assert.equal(selected.withinBudget, true);
    assert.equal(selected.withinAvailableMinutes, true);
    assert.ok(Number.isFinite(selected.visibleWaitMinutes));
    assert.ok(decision.arriveAt > decision.t);
  }
});

test('经验模式不知道完整预计排队与预算可行性', () => {
  const comparison = createCrowdMatchingComparison(stores, { partyCount: 50 });
  const decisions = comparison.experience.events.filter(({ type }) => type === 'chosen');
  assert.ok(decisions.length > 0);
  assert.ok(decisions.every(({ options }) => options.every((option) => option.visibleWaitMinutes === null)));
  assert.ok(decisions.some(({ options }) => options.some(({ eligible }) => !eligible)));
});

test('结果分子分母闭合且包含按时、预算内成功口径', () => {
  const comparison = createCrowdMatchingComparison(stores, { partyCount: 50 });
  for (const run of [comparison.experience, comparison.matching]) {
    const { metrics } = run;
    assert.equal(metrics.partyCount, 50);
    assert.equal(metrics.resolved, metrics.seated + metrics.lost + metrics.declined);
    assert.equal(metrics.censored, metrics.partyCount - metrics.resolved);
    assert.ok(metrics.successes <= metrics.seated);
    assert.equal(metrics.successRate, metrics.successes / metrics.resolved);
  }
});
