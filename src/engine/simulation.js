import { getMetrics } from './metrics.js';

export function createSimulation({ tables: tableSpecs, arrivals: initialArrivals, recallDelay }, policy = 'matching') {
  let time = 0;
  let nextArrival = 0;
  const arrivals = [...initialArrivals];
  const events = [];
  const entered = new Set();
  const waiting = new Map();
  const tables = tableSpecs.map((spec) => ({ ...spec, busy: null, busyPeriods: [] }));
  const tablesById = new Map(tables.map((table) => [table.id, table]));
  const byCapacity = [...tables].sort((left, right) => left.seats - right.seats);

  function occupy(table, until) {
    table.busy = { start: time, end: until };
    table.busyPeriods.push(table.busy);
  }

  function emit(type, person, reason, tableId, extra = {}) {
    const event = { t: time, type, personId: person.personId, reason, ...extra };
    if (tableId !== undefined) event.tableId = tableId;
    if (person.storeId !== undefined) event.storeId = person.storeId;
    events.push(Object.freeze(event));
  }

  function queueArrivals() {
    while (arrivals[nextArrival]?.t <= time) {
      const person = arrivals[nextArrival++];
      if (entered.has(person.personId)) {
        emit('queued', person, '重复取号，保留首次记录');
        continue;
      }
      entered.add(person.personId);
      let earliestTable = Infinity;
      for (const table of tables) {
        if (table.storeId !== person.storeId || table.seats < person.partySize) continue;
        earliestTable = Math.min(earliestTable, table.busy?.end ?? time);
      }
      const estimatedWait = Number.isFinite(earliestTable) ? Math.ceil(earliestTable - time) : null;
      const reason = estimatedWait === null ? '到店取号，当前没有适配桌型'
        : `到店取号，适配桌预计最早 ${estimatedWait} 分钟可用`;
      emit('queued', person, reason, undefined, { partySize: person.partySize, estimatedWait });
      waiting.set(person.personId, {
        ...person, expiresAt: time + person.patience, away: false, recall: null, recovered: false,
      });
    }
  }

  function updateWaiting() {
    for (const person of waiting.values()) {
      if (person.expiresAt <= time) {
        waiting.delete(person.personId);
        emit('lost', person, '等待达到容忍时长，顾客离开');
      } else if (person.recall?.t <= time) {
        const reason = person.away ? '过号顾客已返回，恢复桌型匹配' : '跳号达到回捞时限，保留原排位继续匹配';
        emit('reflowed', person, reason, person.recall.tableId);
        person.away = false;
        person.recall = null;
        person.recovered = true;
      }
    }
  }

  function skip(person, table, reason) {
    emit('skipped', person, reason, table.id);
    if (policy === 'matching' && (person.away || (!person.recall && !person.recovered))) {
      person.recall = { t: time + recallDelay, tableId: table.id };
    }
  }

  function waitingForStore(storeId) {
    return [...waiting.values()].filter((person) => !person.away && person.storeId === storeId);
  }

  function matchingIndex(queue, seats) {
    return policy === 'fifo' ? (queue[0]?.partySize <= seats ? 0 : -1)
      : queue.findIndex((person) => person.partySize <= seats);
  }

  function seatNext(table) {
    while (!table.busy) {
      const queue = waitingForStore(table.storeId);
      const index = matchingIndex(queue, table.seats);
      if (index < 0) return;

      for (const person of queue.slice(0, index)) {
        skip(person, table, `桌型不匹配（${person.partySize} 人，空桌仅 ${table.seats} 座）`);
      }
      const person = queue[index];
      emit('called', person, `叫号：${person.partySize} 人可使用 ${table.seats} 人桌`, table.id);
      if (person.noShow) {
        person.noShow = false;
        person.away = true;
        skip(person, table, '叫号时顾客暂时不在场', table.id);
        continue;
      }

      waiting.delete(person.personId);
      occupy(table, time + person.dineMinutes);
      emit('seated', person, '顾客已应答并入座', table.id);
    }
  }

  function advanceTo(target) {
    while (true) {
      let next = arrivals[nextArrival]?.t ?? Infinity;
      for (const table of tables) next = Math.min(next, table.busy?.end ?? Infinity);
      for (const person of waiting.values()) {
        next = Math.min(next, person.expiresAt, person.recall?.t ?? Infinity);
      }
      if (next > target) break;

      time = next;
      for (const table of tables) {
        if (table.busy?.end <= time) table.busy = null;
      }
      updateWaiting();
      queueArrivals();
      for (const table of byCapacity) seatNext(table);
    }
    time = target;
  }

  function releaseTable(id) {
    const table = tablesById.get(id);
    if (!table) return false;
    if (table.busy) {
      table.busy.end = time;
      table.busy = null;
    }
    seatNext(table);
    return true;
  }

  // Crowd decisions happen before reaching a restaurant. Insert the agreed
  // arrival into the same queue of future events as preassigned arrivals.
  function scheduleArrival(person) {
    if (!Number.isFinite(person.t) || person.t < time) {
      throw new RangeError('到店时间需要是当前或将来的有限分钟数');
    }
    let index = arrivals.length;
    while (index > nextArrival && arrivals[index - 1].t > person.t) index -= 1;
    arrivals.splice(index, 0, person);
  }

  function queueSnapshot(storeId, partySize, arrivalTime = time) {
    const queue = waitingForStore(storeId);
    let projected = [...queue];
    const tableTimes = byCapacity.filter((table) => table.storeId === storeId).map((table) => ({
      seats: table.seats,
      availableAt: table.busy?.end ?? time,
    }));
    const compatible = tableTimes.some((table) => table.seats >= partySize);
    if (!compatible) return { queueLength: queue.length, estimatedWait: null };

    // Replay today's waiting groups into released tables, with no prediction
    // of later arrivals or recalls. Ties use the live engine's table order.
    const candidate = { partySize, dineMinutes: 0, expiresAt: Infinity };
    let t = time;
    for (;;) {
      projected = projected.filter((person) => person.expiresAt > t);
      if (t === arrivalTime) projected.push(candidate);
      for (const table of tableTimes) {
        if (table.availableAt > t) continue;
        const index = matchingIndex(projected, table.seats);
        if (index < 0) continue;
        const [person] = projected.splice(index, 1);
        if (person === candidate) return { queueLength: queue.length, estimatedWait: t - arrivalTime };
        table.availableAt = t + person.dineMinutes;
      }
      const next = Math.min(
        arrivalTime > t ? arrivalTime : Infinity,
        ...tableTimes.map((table) => table.availableAt > t ? table.availableAt : Infinity),
        ...projected.map((person) => person.expiresAt),
      );
      if (!Number.isFinite(next)) return { queueLength: queue.length, estimatedWait: null };
      t = next;
    }
  }

  for (const table of tables) {
    if (table.availableAt > 0) occupy(table, table.availableAt);
  }
  advanceTo(0);

  return {
    tables,
    events,
    get time() { return time; },
    advanceTo,
    releaseTable,
    scheduleArrival,
    queueSnapshot,
    getMetrics: (windowMinutes) => getMetrics(events, tables, time, windowMinutes),
  };
}
