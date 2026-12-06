import { createSimulation } from './simulation.js';

export const CROWD_MATCHING_SEED = 2026120702;
export const CROWD_PARTY_COUNT = 50;
export const CROWD_OBSERVED_PERSON_IDS = Object.freeze(['G-07', 'G-19', 'G-34']);

// These are explicitly synthetic demo assumptions. They are not claims about
// current mall prices, demand, table turnover, or operator policy.
export const CROWD_DEMO_ASSUMPTIONS = Object.freeze({
  budgetBands: Object.freeze([50, 80, 120]),
  availableMinutes: Object.freeze([35, 45, 60, 75, 90]),
  walkSpeedMetresPerMinute: 60,
  recallDelayMinutes: 4,
});

const TABLE_SEATS = [2, 2, 2, 4, 4, 4, 6, 8];
const WAIT_WEIGHT = 0.9;
const PREFERENCE_WEIGHT = 1.8;
const FLOOR_VISIBILITY_PENALTY = 0.9;

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

function normalizeStores(stores) {
  const normalized = stores.map((store) => {
    const required = ['id', 'name', 'floor', 'cuisine', 'avgSpend', 'travelMinutes'];
    for (const key of required) {
      if (store[key] === undefined || store[key] === null || store[key] === '') {
        throw new RangeError(`找店匹配门店缺少字段：${key}`);
      }
    }
    if (!Number.isFinite(store.avgSpend) || store.avgSpend <= 0 ||
        !Number.isFinite(store.travelMinutes) || store.travelMinutes < 0) {
      throw new RangeError('门店预算和总到店时间必须是有效非负数');
    }
    return Object.freeze({
      id: store.id,
      name: store.name,
      floor: String(store.floor).toLowerCase(),
      cuisine: store.cuisine,
      avgSpend: store.avgSpend,
      travelMinutes: Math.max(0.1, store.travelMinutes),
      walkMinutes: Math.max(0, store.walkMinutes ?? store.travelMinutes),
      verticalMinutes: Math.max(0, store.verticalMinutes ?? 0),
      startMinutes: Math.max(0, store.startMinutes ?? Math.max(0, store.walkMinutes ?? 0) / 2),
      endMinutes: Math.max(0, store.endMinutes ?? Math.max(0, store.walkMinutes ?? 0) / 2),
    });
  });
  if (normalized.length < 4 || new Set(normalized.map(({ id }) => id)).size !== normalized.length) {
    throw new RangeError('找店匹配至少需要四家不同门店');
  }
  return normalized;
}

function createInputs(stores, options) {
  const random = seededRandom(options.seed);
  const people = [];
  const cuisines = [...new Set(stores.map(({ cuisine }) => cuisine))];
  const floorIds = [...new Set(stores.map(({ floor }) => floor))].sort();
  let t = 0;
  for (let index = 0; index < options.partyCount; index += 1) {
    const preferredStore = pick(stores, random);
    const desiredCuisine = random() < 0.78 ? preferredStore.cuisine : pick(cuisines, random);
    const preferences = Object.fromEntries(stores.map((store) => [
      store.id,
      (store.id === preferredStore.id ? 4.2 + 3.4 * random() : 0.7 + 2.2 * random()) +
        (store.cuisine === desiredCuisine ? 2.2 : 0),
    ]));
    people.push(Object.freeze({
      personId: `G-${String(index + 1).padStart(2, '0')}`,
      t,
      preferredStoreId: preferredStore.id,
      desiredCuisine,
      preferences: Object.freeze(preferences),
      partySize: 1 + Math.floor(random() * 6),
      budget: pick(options.budgetBands, random),
      availableMinutes: pick(options.availableMinutes, random),
      patience: 8 + Math.floor(random() * 16),
      dineMinutes: 18 + Math.floor(random() * 18),
      nearestFloor: floorIds[Math.floor(random() * Math.min(2, floorIds.length))],
    }));
    t += 0.22 + random() * 0.34;
  }

  const tables = stores.flatMap((store, storeIndex) => TABLE_SEATS.map((seats, tableIndex) => Object.freeze({
    id: `${store.id}/table-${tableIndex + 1}`,
    storeId: store.id,
    seats,
    availableAt: tableIndex % 3 === 0 && storeIndex % 2 === 0
      ? 3 + Math.floor(random() * 10)
      : 0,
  })));
  const lastArrival = Math.max(...people.map(({ t: arrival }) => arrival)) +
    Math.max(...stores.map(({ travelMinutes }) => travelMinutes));
  const endTime = Math.ceil(lastArrival + Math.max(...people.map(({ patience }) => patience)) + 8);
  return {
    stores,
    people: Object.freeze(people),
    tables: Object.freeze(tables),
    endTime,
  };
}

function optionFor(person, store, simulation, mode) {
  const snapshot = simulation.queueSnapshot(store.id, person.partySize, person.t + store.travelMinutes);
  const projectedWait = snapshot.estimatedWait;
  const projectedSeatMinutes = store.travelMinutes + (projectedWait ?? Number.POSITIVE_INFINITY);
  const withinBudget = store.avgSpend <= person.budget;
  const withinAvailableMinutes = projectedSeatMinutes + person.dineMinutes <= person.availableMinutes;
  const matchesCuisine = store.cuisine === person.desiredCuisine;
  const preference = person.preferences[store.id];
  const exclusionReasons = [];
  if (!withinBudget) exclusionReasons.push('超出预算');
  if (projectedWait === null) exclusionReasons.push('没有适配桌型');
  else if (!withinAvailableMinutes) exclusionReasons.push('总耗时超过可用时间');

  const experienceScore = preference +
    (matchesCuisine ? 1 : 0) -
    FLOOR_VISIBILITY_PENALTY * Math.max(0, Number(store.floor.slice(1)) - 6) -
    0.15 * store.travelMinutes;
  const matchingScore = PREFERENCE_WEIGHT * preference +
    (matchesCuisine ? 1.4 : 0) -
    WAIT_WEIGHT * (projectedWait ?? 30) +
    0.045 * (person.availableMinutes - projectedSeatMinutes - person.dineMinutes);
  return {
    storeId: store.id,
    name: store.name,
    floor: store.floor,
    cuisine: store.cuisine,
    avgSpend: store.avgSpend,
    travelMinutes: store.travelMinutes,
    walkMinutes: store.walkMinutes,
    verticalMinutes: store.verticalMinutes,
    startMinutes: store.startMinutes,
    endMinutes: store.endMinutes,
    preference,
    visibleQueueLength: mode === 'matching' ? snapshot.queueLength : null,
    visibleWaitMinutes: mode === 'matching' ? projectedWait : null,
    projectedWaitMinutes: projectedWait,
    projectedSeatMinutes,
    withinBudget,
    withinAvailableMinutes,
    matchesCuisine,
    eligible: withinBudget && withinAvailableMinutes && projectedWait !== null,
    exclusionReasons: Object.freeze(exclusionReasons),
    score: mode === 'experience' ? experienceScore : matchingScore,
  };
}

function chooseStore(person, stores, simulation, mode) {
  const options = stores.map((store) => optionFor(person, store, simulation, mode));
  let candidates = options;
  if (mode === 'matching') {
    const eligible = options.filter(({ eligible }) => eligible);
    if (eligible.length) candidates = eligible;
    else return {
      type: 'declined',
      t: person.t,
      personId: person.personId,
      reason: '预算与可用时间内没有合适门店',
      options,
    };
  }
  const selected = candidates.reduce((best, option) => option.score > best.score ? option : best);
  return {
    type: 'chosen',
    t: person.t,
    personId: person.personId,
    storeId: selected.storeId,
    preferredStoreId: person.preferredStoreId,
    partySize: person.partySize,
    budget: person.budget,
    availableMinutes: person.availableMinutes,
    dineMinutes: person.dineMinutes,
    patience: person.patience,
    travelMinutes: selected.travelMinutes,
    walkMinutes: selected.walkMinutes,
    verticalMinutes: selected.verticalMinutes,
    startMinutes: selected.startMinutes,
    endMinutes: selected.endMinutes,
    projectedWaitMinutes: selected.projectedWaitMinutes,
    projectedSeatMinutes: selected.projectedSeatMinutes,
    arriveAt: person.t + selected.travelMinutes,
    options,
  };
}

function summarize(inputs, events, mode) {
  const decisions = new Map(events.filter(({ type }) => type === 'chosen')
    .map((event) => [event.personId, event]));
  const seated = new Map();
  let lost = 0;
  let declined = 0;
  let totalBudgetOverrun = 0;
  let totalProjectedWait = 0;
  const options = new Map(inputs.stores.map(({ id }) => [id, 0]));

  for (const event of events) {
    if (event.type === 'declined') {
      declined += 1;
      continue;
    }
    if (event.type !== 'seated' && event.type !== 'lost') continue;
    const decision = decisions.get(event.personId);
    if (!decision) continue;
    const option = decision.options.find(({ storeId }) => storeId === event.storeId);
    if (event.type === 'seated') {
      seated.set(event.personId, {
        event,
        decision,
        option,
        toSeatMinutes: event.t - decision.t,
      });
      options.set(event.storeId, options.get(event.storeId) + 1);
    } else {
      lost += 1;
    }
    totalBudgetOverrun += Math.max(0, option.avgSpend - decision.budget);
    totalProjectedWait += Math.max(0, decision.projectedWaitMinutes ?? 0);
  }

  const seatedRows = [...seated.values()];
  const successes = seatedRows.filter(({ decision, option, toSeatMinutes }) =>
    option.withinBudget && toSeatMinutes + decision.dineMinutes <= decision.availableMinutes);
  const resolved = seatedRows.length + lost + declined;
  const averageToSeat = seatedRows.length
    ? seatedRows.reduce((sum, { toSeatMinutes }) => sum + toSeatMinutes, 0) / seatedRows.length
    : null;
  const averageProjectedWait = decisions.size ? totalProjectedWait / decisions.size : null;
  return Object.freeze({
    mode,
    partyCount: inputs.people.length,
    seated: seatedRows.length,
    lost,
    declined,
    censored: inputs.people.length - seatedRows.length - lost - declined,
    resolved,
    successes: successes.length,
    successRate: resolved ? successes.length / resolved : null,
    abandonmentRate: resolved ? lost / resolved : null,
    averageToSeat,
    averageProjectedWait,
    averageBudgetOverrun: decisions.size ? totalBudgetOverrun / decisions.size : null,
    storeSeated: Object.fromEntries(options),
  });
}

function replay(inputs, mode, options) {
  const simulation = createSimulation({
    tables: inputs.tables,
    arrivals: [],
    recallDelay: options.recallDelayMinutes,
  });
  const events = [];
  let cursor = 0;

  function advanceTo(t) {
    simulation.advanceTo(t);
    events.push(...simulation.events.slice(cursor));
    cursor = simulation.events.length;
  }

  for (const person of inputs.people) {
    advanceTo(person.t);
    const decision = chooseStore(person, inputs.stores, simulation, mode);
    events.push(Object.freeze(decision));
    if (decision.type === 'chosen') {
      simulation.scheduleArrival({
        ...person,
        storeId: decision.storeId,
        t: decision.arriveAt,
      });
    }
  }
  advanceTo(inputs.endTime);
  return Object.freeze({
    mode,
    people: inputs.people,
    stores: inputs.stores,
    tables: inputs.tables,
    events,
    endTime: inputs.endTime,
    observedPersonIds: CROWD_OBSERVED_PERSON_IDS,
    metrics: summarize(inputs, events, mode),
  });
}

export function createCrowdMatchingComparison(stores, options = {}) {
  const normalizedStores = normalizeStores(stores);
  const resolved = {
    seed: options.seed ?? CROWD_MATCHING_SEED,
    partyCount: options.partyCount ?? CROWD_PARTY_COUNT,
    budgetBands: options.budgetBands ?? CROWD_DEMO_ASSUMPTIONS.budgetBands,
    availableMinutes: options.availableMinutes ?? CROWD_DEMO_ASSUMPTIONS.availableMinutes,
    recallDelayMinutes: options.recallDelayMinutes ?? CROWD_DEMO_ASSUMPTIONS.recallDelayMinutes,
  };
  if (!Number.isInteger(resolved.seed) || !Number.isInteger(resolved.partyCount) || resolved.partyCount < 2) {
    throw new RangeError('客流匹配种子和客组数必须是有效整数');
  }
  const inputs = createInputs(normalizedStores, resolved);
  return Object.freeze({
    assumptions: CROWD_DEMO_ASSUMPTIONS,
    experience: replay(inputs, 'experience', resolved),
    matching: replay(inputs, 'matching', resolved),
  });
}
