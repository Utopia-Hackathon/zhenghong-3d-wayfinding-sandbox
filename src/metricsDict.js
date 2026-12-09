// 经营指标字典 · L0 纯数据真源（不 import three、不碰 DOM、不接线）
//
// 为什么要有这个文件：同一屏上曾出现两套互不引用的数字——
//   看板：流失率 56.1% / n=41 / 空桌率 2%（单店 120 分钟统计窗口）
//   找店：25/50、36/50、已入座/等位/路上/离场（全楼 6 店 53 分钟切片）
// 名称、分母、单位、口径标签散在 dashboard.js / crowdMatchingPanel.js / advisor.js 里，
// 任一处改文案其余不跟着变。本文件把「这个数是什么」收敛成一张表。
//
// L0 只落盘：没有任何运行时模块 import 它，因此画面与构建产物逐字节不变。
// L3 起看板与找店面板从本字典取标签与口径脚注；字典不改变引擎计算逻辑。

/** 口径域：同屏出现两套数字时必须同时显示 scopeNote，不得互相冒充 */
export const SCOPES = Object.freeze({
  dashboard: Object.freeze({
    id: 'dashboard',
    label: '单店经营看板',
    window: '120 分钟统计窗口',
    sample: 'n = 41（入座 + 流失），另有 7 人仍在排队未计入',
    note: '合成演示数据 · 在这组模拟参数下',
  }),
  crowd: Object.freeze({
    id: 'crowd',
    label: '全楼找店切片',
    window: '53 分钟模拟时间轴',
    sample: '50 组同种子顾客 / 6 家模型门店',
    note: '合成演示参数 · 不代表现场客流或经营预测',
  }),
});

/** 唯一主指标声明：只有 lossRate 是主指标，其余一律辅助观察 */
export const PRIMARY_METRIC_ID = 'lossRate';

const M = (id, label, formula, unit, scope, extra = {}) => Object.freeze({
  id, label, formula, unit, scope,
  simulation: true,           // 全仓硬规则：一律标注模拟
  display: 'tabular',         // 数字等宽，商业化呈现
  ...extra,
});

export const METRICS = Object.freeze([
  M('lossRate', '顾客流失率',
    '流失人数 ÷（入座人数 + 流失人数）', '%', 'dashboard',
    { primary: true, caveat: 'n<30 判样本不足，不给结论；不得表述为「为正弘城降低了流失率」' }),
  M('n', '统计样本 n',
    '入座人数 + 流失人数（窗口内已产生结局）', '组', 'dashboard',
    { caveat: '右删失显式处理：窗口末仍在排队的人不计入分母' }),
  M('censored', '仍在排队（右删失）',
    '窗口末未产生结局的客组', '人', 'dashboard',
    { caveat: '只展示，不参与主指标分母' }),
  M('deltaLossRate', '改造前后差',
    '启用后流失率 − 启用前流失率', 'pp', 'dashboard',
    { caveat: '仅为假设推演差值，非真实收益' }),
  M('skipOutRate', '跳号率', '跳号人数 ÷ 叫号人数', '%', 'dashboard', { auxiliary: true }),
  M('idleTableRatio', '空桌率（桌位利用率旁证）',
    '空置桌位时间 ÷ 可服务桌位时间', '%', 'dashboard',
    { auxiliary: true, note: 'F06：目前仅作为规则建议的 evidence chip，尚无独立指标卡' }),
  M('avgWait', '平均等待', '入座客组等待时长均值', '分钟', 'dashboard', { auxiliary: true }),
  M('reflowSuccess', '回捞成功率', '回捞成功人数 ÷ 过号人数', '%', 'dashboard', { auxiliary: true }),
  M('tableUtilization', '桌位利用率',
    '实际占用桌位时间 ÷ 可服务桌位时间', '%', 'dashboard',
    { auxiliary: true, note: '痛点单列为辅助观察指标；不改变预赛主指标口径' }),

  M('successes', '按时且预算内入座',
    '两模式中满足预算与可用时间且最终入座的客组', '组', 'crowd',
    { note: '分母为已结案 50 组；未结束客组不计入' }),
  M('successRate', '成功占比',
    '按时且预算内入座 ÷ 已结案客组', '%', 'crowd',
    { caveat: '只在这组模拟参数下成立，不对外称「效率提升」' }),
  M('avgToTable', '平均到桌', '入座客组到桌耗时均值', '分钟', 'crowd', { auxiliary: true }),
  M('seated', '已入座', '时间轴上已产生入座结局的客组', '组', 'crowd', { auxiliary: true }),
  M('waiting', '等位', '已到店、尚未结案的客组', '组', 'crowd',
    { auxiliary: true, note: '实测从 t≈10.25 分钟才出现，峰值 10 组；L4 提供「跳到排队时刻」' }),
  M('traveling', '路上', '尚未到店的客组', '组', 'crowd', { auxiliary: true }),
  M('left', '离场', '等位失败或预算/时间不满足而离场的客组', '组', 'crowd', { auxiliary: true }),
  M('declined', '出发前无匹配', '决策时无可行门店、未出发的客组', '组', 'crowd',
    { auxiliary: true, note: '信息门控产物：有工具模式 9 组 / 凭经验模式 0 组' }),
]);

const BY_ID = new Map(METRICS.map((m) => [m.id, m]));

/** 纯函数：按 id 取指标定义，未知 id 返回 null（禁止静默编造） */
export function getMetric(id) {
  return BY_ID.get(String(id)) || null;
}

/** 纯函数：同屏两套指标时的口径脚注 */
export function scopeNote(...scopeIds) {
  const ids = [...new Set(scopeIds)].filter((id) => SCOPES[id]);
  if (ids.length < 2) return SCOPES[ids[0]]?.note || '';
  return ids.map((id) => `${SCOPES[id].label}：${SCOPES[id].window} · ${SCOPES[id].sample}`).join('；')
    + '。两组数字口径不同，不得互相引用或合并。';
}

/** 纯函数：F03 硬要求三项文案（公式 / n / 模拟标识）集中在这里 */
export function f03RequiredLabels() {
  const loss = getMetric('lossRate'), n = getMetric('n');
  return Object.freeze([
    `流失率 = ${loss.formula}`,
    `样本 ${n.label} = …（其中另有 … 人仍在排队，未计入）`,
    '模拟数据 · 非真实经营',
  ]);
}

/** 纯函数：某口径域下的全部指标（供 L3 面板渲染与门禁使用） */
export function metricsByScope(scope) {
  if (!SCOPES[scope]) return [];
  return METRICS.filter((m) => m.scope === scope);
}
