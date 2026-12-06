import './crowdMatching.css';
import {
  CROWD_DEMO_ASSUMPTIONS,
  createCrowdMatchingComparison,
} from './engine/crowdMatching.js';
import {
  buildCrowdMatchingTracks,
  createCrowdMatchingActors,
  CROWD_STORE_COLORS,
} from './crowdMatchingActors.js';

const MODES = Object.freeze({
  matching: {
    label: '预算 × 时间匹配',
    description: '把人均预算、跨层步行与乘梯时间、当前预计等位一起纳入推荐；超预算或来不及的店会明确排除。',
  },
  experience: {
    label: '凭经验直接选',
    description: '客人先看熟悉品牌、品类和楼层；完整预算与预计等位不可见，只能到店后再承担结果。',
  },
});

function percent(value, digits = 0) {
  return value === null || value === undefined ? '—' : `${(value * 100).toFixed(digits)}%`;
}

function minutes(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)} 分钟` : '—';
}

function floorLabel(floor) {
  return String(floor).toUpperCase();
}

function candidateVerdict(option, mode) {
  if (mode === 'experience') return '未纳入决策';
  if (option.eligible) return '匹配';
  return option.exclusionReasons[0] || '不适合';
}

export function createCrowdMatchingPanel({ root, button, model, geometry, frame }) {
  const engineStores = geometry.stores.map((store) => ({
    id: store.id,
    name: store.name,
    floor: store.floor,
    cuisine: store.cuisine,
    avgSpend: store.demoAvgSpend,
    travelMinutes: store.travelMinutes,
    walkMinutes: store.walkMinutes,
    verticalMinutes: store.verticalMinutes,
    startMinutes: store.startMinutes,
    endMinutes: store.endMinutes,
  }));
  const comparison = createCrowdMatchingComparison(engineStores);
  const runs = Object.freeze({
    matching: comparison.matching,
    experience: comparison.experience,
  });
  const tracksByMode = Object.fromEntries(Object.entries(runs)
    .map(([mode, run]) => [mode, buildCrowdMatchingTracks(run)]));
  const primaryObservedId = 'G-19';
  const actors = createCrowdMatchingActors({
    model,
    stores: geometry.stores,
    primaryObservedId,
    capacity: runs.matching.people.length,
  });
  const storesById = new Map(geometry.stores.map((store) => [store.id, store]));
  const colorsById = new Map(geometry.stores.map((store, index) => [
    store.id,
    CROWD_STORE_COLORS[index % CROWD_STORE_COLORS.length],
  ]));
  const decisionsByMode = Object.fromEntries(Object.entries(runs).map(([mode, run]) => [
    mode,
    new Map(run.events.filter(({ type }) => type === 'chosen' || type === 'declined')
      .map((event) => [event.personId, event])),
  ]));
  let mode = 'matching';
  let currentTime = 0;
  let playing = false;
  let drawnTick = -1;
  let lastState = null;
  const completed = new Set();

  root.innerHTML = `
    <section class="cm-hero">
      <div class="cm-kicker">正弘城 · 餐饮找店实验</div>
      <h2 id="f8-crowd-title">先算清，再出发</h2>
      <p>从 1F 大门到目标门店，把预算、步行、乘梯和等位放进同一笔时间账。</p>
      <div class="cm-brief">
        <span><b>6</b> 家模型门店</span>
        <span><b>50</b> 组同一批顾客</span>
        <span><b>6–8F</b> 跨层空间</span>
      </div>
      <p class="cm-assumption">人均价格、客流与等位均为合成演示参数；入口和部分垂直交通为 model-fit。</p>
    </section>
    <div class="cm-heading">
      <span class="cm-mode-caption">选择一种信息条件</span>
      <button type="button" data-cm-action="close">退出演示</button>
    </div>
    <div class="cm-modes" role="group" aria-label="顾客选店方式">
      <button type="button" data-cm-mode="matching">${MODES.matching.label}</button>
      <button type="button" data-cm-mode="experience">${MODES.experience.label}</button>
    </div>
    <p class="cm-note cm-mode-description" data-cm-mode-description></p>

    <section class="cm-guest" aria-label="固定观察顾客">
      <div class="cm-guest-head">
        <div>
          <span class="cm-eyebrow">固定观察 · 结果产生前按种子选中</span>
          <strong>${primaryObservedId}</strong>
        </div>
        <span class="cm-status" data-cm-guest-status>准备进店</span>
      </div>
      <div class="cm-profile" data-cm-profile></div>
      <p class="cm-recommendation" data-cm-recommendation></p>
    </section>

    <div class="cm-controls">
      <button type="button" data-cm-action="play">播放</button>
      <button type="button" data-cm-action="reset">重置</button>
      <button type="button" data-cm-action="finish">跳到结果</button>
      <button type="button" data-cm-action="frame">全楼总览</button>
      <output class="cm-time" aria-label="模拟时间" data-cm-time></output>
    </div>
    <input type="range" step="0.1" min="0" value="0" aria-label="模拟播放进度" />

    <div class="cm-live" aria-live="polite">
      <div class="cm-live-metrics">
        <span><b data-cm-count="seated">0</b> 已入座</span>
        <span><b data-cm-count="waiting">0</b> 等位</span>
        <span><b data-cm-count="traveling">0</b> 路上</span>
        <span><b data-cm-count="left">0</b> 离场</span>
      </div>
      <p data-cm-current></p>
    </div>

    <section class="cm-candidates" aria-labelledby="cm-candidates-title">
      <div class="cm-section-title">
        <div>
          <span class="cm-eyebrow">观察顾客看到什么</span>
          <h3 id="cm-candidates-title">候选门店</h3>
        </div>
        <span class="cm-candidate-summary" data-cm-candidate-summary></span>
      </div>
      <div class="cm-table-head" aria-hidden="true">
        <span>门店</span><span>总路程</span><span>预计等位</span><span>判断</span>
      </div>
      <div class="cm-candidate-rows"></div>
    </section>

    <section class="cm-result" data-cm-result hidden>
      <div class="cm-section-title">
        <div>
          <span class="cm-eyebrow">同一批人、桌位和随机种子</span>
          <h3>结果只改“信息条件”</h3>
        </div>
      </div>
      <div class="cm-result-grid"></div>
      <p class="cm-result-note" data-cm-result-note></p>
    </section>

    <details class="cm-boundary">
      <summary>数据边界与算法口径</summary>
      <p>路径、门点和跨层设备来自当前 3D 模型；入口与部分垂直交通仍标为 model-fit。人均消费、客流、耐心和桌位是明确标识的合成演示参数，不代表现场菜单或经营预测。</p>
      <p>顾客画像由固定种子生成；选店由可解释规则评分，行走路线来自现有导航图。这里不做不可复现的“行走 AI”训练。</p>
    </details>`;

  const query = (selector) => root.querySelector(selector);
  const seek = query('input[type="range"]');
  const timeOutput = query('[data-cm-time]');
  const playButton = query('[data-cm-action="play"]');
  const modeDescription = query('[data-cm-mode-description]');
  const profile = query('[data-cm-profile]');
  const recommendation = query('[data-cm-recommendation]');
  const guestStatus = query('[data-cm-guest-status]');
  const current = query('[data-cm-current]');
  const candidateRows = query('.cm-candidate-rows');
  const candidateSummary = query('[data-cm-candidate-summary]');
  const result = query('[data-cm-result]');
  const resultGrid = query('.cm-result-grid');
  const resultNote = query('[data-cm-result-note]');
  const countNodes = Object.fromEntries([...root.querySelectorAll('[data-cm-count]')]
    .map((node) => [node.dataset.cmCount, node]));
  const rowNodes = new Map();

  for (const store of geometry.stores) {
    const row = document.createElement('div');
    row.className = 'cm-candidate-row';
    row.dataset.storeId = store.id;
    row.innerHTML = '<span class="cm-store"></span><span data-field="route"></span>'
      + '<span data-field="wait"></span><span data-field="verdict"></span>';
    const name = row.querySelector('.cm-store');
    const dot = document.createElement('i');
    dot.style.backgroundColor = colorsById.get(store.id);
    const text = document.createElement('span');
    text.innerHTML = `<b>${store.name}</b><small>${floorLabel(store.floor)} · ${store.cuisine} · 演示 ¥${store.demoAvgSpend}/人</small>`;
    name.append(dot, text);
    candidateRows.append(row);
    rowNodes.set(store.id, row);
  }

  function observerDecision(runMode, time) {
    const decision = decisionsByMode[runMode].get(primaryObservedId);
    return decision && time >= decision.t ? decision : null;
  }

  function selectedOption(decision) {
    if (!decision || decision.type === 'declined') return null;
    return decision.options.find(({ storeId }) => storeId === decision.storeId) || null;
  }

  function paintGuest(runMode, time, observedTrack) {
    const decision = observerDecision(runMode, time);
    if (!decision) {
      profile.innerHTML = '<span>从 1F 模型入口进入</span><span>正在读取店铺信息</span>';
      recommendation.textContent = '顾客尚未作出选择。';
      guestStatus.textContent = '准备进店';
      return;
    }
    const person = runs[runMode].people.find(({ personId }) => personId === primaryObservedId);
    profile.innerHTML = `
      <span><b>${person.partySize} 人</b> 同行</span>
      <span><b>¥${person.budget}/人</b> 预算</span>
      <span><b>${person.availableMinutes} 分钟</b> 可用</span>
      <span>想吃 <b>${person.desiredCuisine}</b></span>`;
    if (decision.type === 'declined') {
      recommendation.textContent = '系统没有找到同时满足预算和可用时间的门店，顾客在出发前放弃。';
      guestStatus.textContent = '无合适选择';
      return;
    }
    const option = selectedOption(decision);
    const store = storesById.get(decision.storeId);
    const projectedWait = decision.projectedWaitMinutes;
    const reason = runMode === 'matching'
      ? `按预算与总耗时筛出 ${decision.options.filter(({ eligible }) => eligible).length} 个候选，推荐 ${store.name}：${option.walkMinutes.toFixed(1)} 分钟步行、${option.verticalMinutes.toFixed(1)} 分钟乘梯、预计等位 ${projectedWait ?? '—'} 分钟。`
      : `凭品牌熟悉度和楼层感选择 ${store.name}；完整预计等位与预算是否可行没有进入决策。`;
    recommendation.textContent = reason;
    if (time < observedTrack?.startEndAt) guestStatus.textContent = '走向垂直交通';
    else if (time < observedTrack?.arrivalAt) guestStatus.textContent = `前往 ${floorLabel(store.floor)}`;
    else if (time < observedTrack?.settledAt) guestStatus.textContent = '已取号 · 等位中';
    else if (observedTrack?.status === 'seated') guestStatus.textContent = '已入座';
    else if (observedTrack?.status === 'lost') guestStatus.textContent = '超时离场';
    else guestStatus.textContent = '行程进行中';
  }

  function paintCandidates(runMode, time) {
    const decision = observerDecision(runMode, time);
    for (const store of geometry.stores) {
      const row = rowNodes.get(store.id);
      if (!decision || decision.type === 'declined') {
        row.dataset.verdict = 'pending';
        row.dataset.selected = 'false';
        row.querySelector('[data-field="route"]').textContent = `${minutes(store.travelMinutes)}`;
        row.querySelector('[data-field="wait"]').textContent = '待读取';
        row.querySelector('[data-field="verdict"]').textContent = '—';
        continue;
      }
      const option = decision.options.find(({ storeId }) => storeId === store.id);
      const selected = decision.storeId === store.id;
      row.dataset.selected = String(selected);
      row.dataset.verdict = runMode === 'matching'
        ? (option.eligible ? 'match' : 'exclude')
        : (selected ? 'selected' : 'neutral');
      row.querySelector('[data-field="route"]').textContent =
        `${minutes(option.travelMinutes)} · ${floorLabel(option.floor)}`;
      row.querySelector('[data-field="wait"]').textContent = runMode === 'matching'
        ? (Number.isFinite(option.visibleWaitMinutes) ? minutes(option.visibleWaitMinutes) : '不适配')
        : '不可见';
      row.querySelector('[data-field="verdict"]').textContent =
        decision.storeId === store.id ? '已选择' : candidateVerdict(option, runMode);
    }
    if (!decision) {
      candidateSummary.textContent = '等待顾客进入选店点';
    } else if (decision.type === 'declined') {
      candidateSummary.textContent = '0 个完整匹配';
    } else {
      candidateSummary.textContent = runMode === 'matching'
        ? `${decision.options.filter(({ eligible }) => eligible).length} / ${decision.options.length} 通过硬条件`
        : '未读取全楼预计等位';
    }
  }

  function paintLive(runMode, tracks, time) {
    const queues = new Map(geometry.stores.map(({ id }) => [id, []]));
    let seated = 0;
    let left = 0;
    let traveling = 0;
    for (const track of tracks) {
      if (time >= track.settledAt) {
        if (track.status === 'seated') seated += 1;
        else left += 1;
      } else if (time >= track.arrivalAt) queues.get(track.storeId)?.push(track.id);
      else traveling += 1;
    }
    const byArrival = new Map(tracks.map((track) => [track.id, track.arrivalAt]));
    for (const queue of queues.values()) queue.sort((a, b) => byArrival.get(a) - byArrival.get(b));
    actors.update(tracks, queues, time);
    const waiting = [...queues.values()].reduce((sum, queue) => sum + queue.length, 0);
    const declined = runs[runMode].events.filter(({ type, t }) =>
      type === 'declined' && t <= time).length;
    const notEntered = Math.max(
      0,
      runs[runMode].people.length - seated - left - waiting - traveling - declined,
    );
    countNodes.seated.textContent = String(seated);
    countNodes.waiting.textContent = String(waiting);
    countNodes.traveling.textContent = String(traveling);
    countNodes.left.textContent = String(left);
    current.textContent = `1F 入口开始计时 · ${notEntered} 组尚未进店 · ${declined} 组出发前放弃`
      + (time >= runs[runMode].endTime ? ' · 本轮已结束' : '');
    return { queues, seated, waiting, traveling, left };
  }

  function renderResult(runMode) {
    const currentDone = completed.has(runMode) && currentTime >= runs[runMode].endTime;
    const becameVisible = currentDone && result.hidden;
    result.hidden = !currentDone;
    if (!currentDone) return;
    const modes = completed.has('matching') && completed.has('experience')
      ? ['experience', 'matching']
      : [runMode];
    resultGrid.innerHTML = modes.map((id) => {
      const metrics = runs[id].metrics;
      return `
        <article data-result-mode="${id}">
          <span>${MODES[id].label}</span>
          <strong>${metrics.successes} / ${metrics.resolved}</strong>
          <small>按时且预算内</small>
          <dl>
            <div><dt>成功占比</dt><dd>${percent(metrics.successRate, 0)}</dd></div>
            <div><dt>平均到桌</dt><dd>${minutes(metrics.averageToSeat)}</dd></div>
            <div><dt>离场</dt><dd>${metrics.lost} 组</dd></div>
            <div><dt>出发前无匹配</dt><dd>${metrics.declined} 组</dd></div>
          </dl>
        </article>`;
    }).join('');
    resultNote.textContent = modes.length === 2
      ? `分母均为已结案的 ${runs.experience.metrics.resolved} 组；“成功”指在预算内，并在顾客可用时间结束前入座。`
      : `本轮分母为已结案的 ${runs[runMode].metrics.resolved} 组。再播放另一模式后可进行同口径对照。`;
    if (becameVisible) {
      requestAnimationFrame(() => result.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    }
  }

  function paint(force = false) {
    const run = runs[mode];
    const tracks = tracksByMode[mode];
    const observedTrack = tracks.find(({ id }) => id === primaryObservedId);
    const live = paintLive(mode, tracks, currentTime);
    paintGuest(mode, currentTime, observedTrack);
    paintCandidates(mode, currentTime);
    const tick = Math.floor(currentTime * 10);
    if (!force && drawnTick === tick && currentTime < run.endTime) return;
    drawnTick = tick;
    timeOutput.textContent = `${currentTime.toFixed(1)} / ${run.endTime} 分钟`;
    seek.value = String(currentTime);
    if (currentTime >= run.endTime) completed.add(mode);
    else completed.delete(mode);
    renderResult(mode);
    lastState = {
      mode,
      time: currentTime,
      endTime: run.endTime,
      playing,
      completed: [...completed],
      observedPersonId: primaryObservedId,
      observedDecision: observerDecision(mode, currentTime),
      outcome: live,
      resultVisible: !result.hidden,
      result: run.metrics,
      assumptions: CROWD_DEMO_ASSUMPTIONS,
    };
  }

  function changePlayback(value) {
    playing = value;
    playButton.textContent = value ? '暂停' : '播放';
  }

  function jump(time) {
    changePlayback(false);
    currentTime = Math.min(runs[mode].endTime, Math.max(0, time));
    if (currentTime < runs[mode].endTime) completed.delete(mode);
    paint(true);
  }

  function selectMode(nextMode) {
    if (!(nextMode in runs)) throw new RangeError('未知的选店信息条件');
    mode = nextMode;
    seek.max = String(runs[mode].endTime);
    for (const option of root.querySelectorAll('[data-cm-mode]')) {
      option.setAttribute('aria-pressed', String(option.dataset.cmMode === mode));
    }
    modeDescription.textContent = MODES[mode].description;
    jump(0);
    root.scrollTop = 0;
  }

  function setOpen(open) {
    root.hidden = !open;
    actors.setVisible(open);
    button.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('f8-crowd-open', open);
    if (open) paint(true);
    else changePlayback(false);
  }

  playButton.addEventListener('click', () => {
    if (playing) {
      changePlayback(false);
      return;
    }
    if (currentTime >= runs[mode].endTime) jump(0);
    changePlayback(true);
  });
  query('[data-cm-action="reset"]').addEventListener('click', () => {
    jump(0);
    root.scrollTop = 0;
  });
  query('[data-cm-action="finish"]').addEventListener('click', () => jump(runs[mode].endTime));
  query('[data-cm-action="frame"]').addEventListener('click', frame);
  query('[data-cm-action="close"]').addEventListener('click', () => {
    setOpen(false);
    button.focus();
  });
  root.querySelectorAll('[data-cm-mode]').forEach((option) => {
    option.addEventListener('click', () => selectMode(option.dataset.cmMode));
  });
  seek.addEventListener('input', () => jump(Number(seek.value)));
  selectMode(mode);

  return {
    setOpen,
    isOpen: () => !root.hidden,
    getSnapshot: () => lastState && {
      ...lastState,
      completed: [...lastState.completed],
      outcome: { ...lastState.outcome },
      result: { ...lastState.result },
    },
    setTime(value) {
      if (!Number.isFinite(value)) throw new TypeError('演示时间需要是有限分钟数');
      jump(value);
      return lastState;
    },
    setMode(nextMode) {
      selectMode(nextMode);
      return lastState;
    },
    getMetrics: () => Object.fromEntries(Object.entries(runs).map(([id, run]) => [
      id,
      {
        ...run.metrics,
        storeSeated: { ...run.metrics.storeSeated },
      },
    ])),
    update(dt) {
      if (root.hidden || !playing) return;
      const endTime = runs[mode].endTime;
      currentTime = Math.min(endTime, currentTime + dt * endTime / 38);
      if (currentTime >= endTime) changePlayback(false);
      paint();
    },
  };
}
