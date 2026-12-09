import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  METRICS, SCOPES, PRIMARY_METRIC_ID, getMetric, scopeNote,
  f03RequiredLabels, metricsByScope,
} from './metricsDict.js';

test('唯一主指标：只有 lossRate，且口径来自 METRICS_DEF', () => {
  assert.equal(PRIMARY_METRIC_ID, 'lossRate');
  const primaries = METRICS.filter((m) => m.primary === true);
  assert.equal(primaries.length, 1);
  assert.equal(primaries[0].id, 'lossRate');
  const def = fs.readFileSync('docs/METRICS_DEF.md', 'utf8');
  assert.match(def, /流失率\s*=\s*流失人数\s*÷\s*\(入座人数\s*\+\s*流失人数\)/);
  assert.match(primaries[0].formula, /流失人数/);
  assert.match(primaries[0].formula, /入座人数/);
});

test('全仓硬规则：每个指标都标注模拟，且 scope 合法', () => {
  assert.ok(METRICS.length >= 15);
  const ids = new Set();
  for (const m of METRICS) {
    assert.ok(!ids.has(m.id), `指标 id 重复 ${m.id}`);
    ids.add(m.id);
    assert.equal(m.simulation, true, `${m.id} 未标注模拟数据`);
    assert.ok(SCOPES[m.scope], `${m.id} 口径域非法`);
    assert.equal(m.display, 'tabular');
    assert.ok(m.label && m.formula && m.unit, `${m.id} 缺少名称/公式/单位`);
  }
});

test('getMetric 未知 id 返回 null，不静默编造', () => {
  assert.equal(getMetric('lossRate').label, '顾客流失率');
  assert.equal(getMetric('__not_exist__'), null);
  assert.equal(getMetric(undefined), null);
});

test('同屏两套指标：scopeNote 必须声明口径不同且不得合并', () => {
  const note = scopeNote('dashboard', 'crowd');
  assert.match(note, /单店经营看板/);
  assert.match(note, /全楼找店切片/);
  assert.match(note, /口径不同/);
  assert.match(note, /不得互相引用或合并/);
  assert.match(scopeNote('dashboard'), /模拟/);
  assert.equal(scopeNote(), '');
});

test('F03 三项硬要求：公式 / n / 模拟标识集中可测', () => {
  const labels = f03RequiredLabels();
  assert.equal(labels.length, 3);
  assert.match(labels[0], /流失率 =/);
  assert.match(labels[1], /样本/);
  assert.match(labels[1], /仍在排队/);
  assert.match(labels[2], /模拟数据/);
  assert.match(labels[2], /非真实经营/);
});

test('按口径域取指标：两套数字不串域', () => {
  const dash = metricsByScope('dashboard'), crowd = metricsByScope('crowd');
  assert.ok(dash.length > 0 && crowd.length > 0);
  assert.ok(dash.every((m) => m.scope === 'dashboard'));
  assert.ok(crowd.every((m) => m.scope === 'crowd'));
  assert.deepEqual(metricsByScope('__bad__'), []);
  assert.ok(dash.some((m) => m.id === 'lossRate'));
  assert.ok(crowd.some((m) => m.id === 'successRate'));
  assert.ok(!crowd.some((m) => m.id === 'lossRate'));
});

test('桌位利用率只作辅助观察，不改预赛主口径', () => {
  const t = getMetric('tableUtilization');
  assert.equal(t.auxiliary, true);
  assert.match(t.note, /不改变预赛主指标口径/);
  assert.equal(getMetric('idleTableRatio').primary, undefined);
});
