import { CROWD_DEMO_RESTAURANTS } from './crowdDemoCatalog.js';
import { doorTargetOf } from './planNavigation.js';
import { isWalkable, SLAB_T } from './planScene.js';
import { createPlanTransport, rideSequence } from './planTransport.js';
import { canWalkSegment, findWalkRoute } from './planWalking.js';

const WALK_METRES_PER_MINUTE = 60;
const LIFT_SPEED_METRES_PER_SECOND = 2.8;
const LIFT_FIXED_SECONDS = 4.1;
const QUEUE_SPACING = 0.8;
const MAX_QUEUE_SLOTS = 10;
const MIN_QUEUE_SLOTS = 3;
const distance2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const distanceOf = (route) => route.slice(1)
  .reduce((sum, point, index) => sum + distance2d(route[index], point), 0);

function floorOf(model, floorId) {
  return model.floors.find(({ id }) => id === floorId);
}

function withFloor(points, floor) {
  const y = floor.y + SLAB_T;
  return points.map((point) => ({ ...point, floor: floor.id, y }));
}

function frontageTarget(model, floor, plan, names, frontages, id) {
  const view = frontages[id];
  if (view) {
    const length = distance2d(view, view.lookAt);
    if (length > 0) {
      const dx = (view.x - view.lookAt.x) / length;
      const dz = (view.z - view.lookAt.z) / length;
      const mouth = { x: view.lookAt.x, z: view.lookAt.z };
      const door = { x: mouth.x + dx * 0.55, z: mouth.z + dz * 0.55 };
      if (isWalkable(model, floor.id, door.x, door.z)) {
        return {
          ok: true,
          x: door.x,
          y: floor.y + SLAB_T,
          z: door.z,
          floor: floor.id,
          mouth,
          tangent: { x: -dz, z: dx },
          blockCenter: [view.x, view.z],
          blockId: id,
          blockName: names[id]?.name,
          source: 'model-frontage',
        };
      }
    }
  }
  return doorTargetOf(model, floor.id, plan, floor.align, id, names);
}

function tangentFor(target) {
  if (target.tangent) return target.tangent;
  const [cx, cz] = target.blockCenter || [target.x, target.z + 1];
  const dx = cx - target.x;
  const dz = cz - target.z;
  const length = Math.hypot(dx, dz);
  if (!length) return { x: 1, z: 0 };
  return { x: -dz / length, z: dx / length };
}

function queueFromDoor(model, floorId, door, tangent, otherQueues) {
  const slots = [{ x: door.x, z: door.z }];
  for (let slot = 1; slot < MAX_QUEUE_SLOTS; slot += 1) {
    const point = {
      x: door.x + tangent.x * slot * QUEUE_SPACING,
      z: door.z + tangent.z * slot * QUEUE_SPACING,
    };
    if (!canWalkSegment(model, floorId, slots.at(-1), point) ||
        otherQueues.some((other) => distance2d(point, other) < QUEUE_SPACING)) break;
    slots.push(point);
  }
  return slots;
}

function queueAlongRoute(route, otherQueues) {
  const points = [...route].reverse();
  const slots = [points[0]];
  let carried = 0;
  for (let index = 1; index < points.length && slots.length < MAX_QUEUE_SLOTS; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const segment = distance2d(from, to);
    const usable = segment + carried;
    const count = Math.floor(usable / QUEUE_SPACING);
    for (let slot = 1; slot <= count && slots.length < MAX_QUEUE_SLOTS; slot += 1) {
      const amount = Math.min(1, Math.max(0, (slot * QUEUE_SPACING - carried) / Math.max(segment, 0.0001)));
      const point = {
        x: from.x + (to.x - from.x) * amount,
        z: from.z + (to.z - from.z) * amount,
      };
      if (otherQueues.some((other) => distance2d(point, other) < QUEUE_SPACING * 0.75)) continue;
      slots.push(point);
    }
    carried = usable % QUEUE_SPACING;
  }
  return slots;
}

function actionsMinutes(actions) {
  const sequence = rideSequence(actions);
  const rideSeconds = actions.filter(({ kind }) => kind !== 'walk')
    .flatMap(({ phases }) => phases)
    .reduce((sum, phase) => sum + phase.seconds, 0);
  const walkingMetres = actions.filter(({ kind }) => kind === 'walk')
    .flatMap(({ points }) => points.slice(1).map(
      (point, index) => distance2d(points[index], point),
    ))
    .reduce((sum, metres) => sum + metres, 0);
  const totalMinutes = walkingMetres / WALK_METRES_PER_MINUTE + rideSeconds / 60;
  return {
    totalMinutes,
    walkMinutes: walkingMetres / WALK_METRES_PER_MINUTE,
    verticalMinutes: rideSeconds / 60,
    phases: sequence.length,
  };
}

function liftTiming(model, floor, startRoute, endRoute) {
  const deltaY = Math.abs(floor.y - floorOf(model, 'f1').y);
  const startWalkMinutes = distanceOf(startRoute) / WALK_METRES_PER_MINUTE;
  const endWalkMinutes = distanceOf(endRoute) / WALK_METRES_PER_MINUTE;
  const verticalMinutes = (deltaY / LIFT_SPEED_METRES_PER_SECOND + LIFT_FIXED_SECONDS) / 60;
  return {
    kind: 'lift',
    totalMinutes: startWalkMinutes + verticalMinutes + endWalkMinutes,
    walkMinutes: startWalkMinutes + endWalkMinutes,
    startWalkMinutes,
    endWalkMinutes,
    verticalMinutes,
  };
}

/**
 * Builds a six-store roadshow slice from actual plan doors and model-fit
 * vertical transport. Stores lacking a connected F1 route are omitted instead
 * of being given invented travel times.
 */
export function buildCrowdMatchingGeometry(model, plans, align, navigation, catalog = CROWD_DEMO_RESTAURANTS) {
  if (!model.demoEntrance) return null;
  const f1 = floorOf(model, 'f1');
  const lift = model.lifts?.find(({ floors }) => floors.includes('f1') && floors.length >= 2);
  if (!f1 || !lift) return null;

  const planByFloor = new Map(plans.map((entry) => [entry.floor, entry]));
  const transport = createPlanTransport(model, align, navigation);
  const start = {
    x: model.demoEntrance.inside.x,
    y: f1.y + SLAB_T,
    z: model.demoEntrance.inside.z,
    floor: 'f1',
  };
  const stores = [];
  const queuePoints = [];

  for (const profile of catalog) {
    const entry = planByFloor.get(profile.floor);
    const floor = floorOf(model, profile.floor);
    if (!entry || !floor) continue;
    const frontages = floor.group.children.find(({ userData }) => userData.kind === 'plan-f8-sample')
      ?.userData.frontageViews ?? {};
    const target = frontageTarget(
      model,
      { ...floor, align: align?.[floor.id] },
      entry.plan,
      entry.names || {},
      frontages,
      profile.blockId,
    );
    if (!target?.ok || !target.blockName) continue;

    const landing = {
      x: lift.landing.x,
      y: floor.y + SLAB_T,
      z: lift.landing.z,
      floor: floor.id,
    };
    const f1Landing = { x: lift.landing.x, y: f1.y + SLAB_T, z: lift.landing.z, floor: 'f1' };
    const startRoute = withFloor(findWalkRoute(model, 'f1', start, f1Landing), f1);
    const endRoute = withFloor(findWalkRoute(model, floor.id, landing, target), floor);
    if (startRoute.length < 2 || endRoute.length < 2) continue;

    const queueTangent = tangentFor(target);
    const queueCandidates = [-1, 1]
      .map((side) => queueFromDoor(
        model,
        floor.id,
        target,
        { x: queueTangent.x * side, z: queueTangent.z * side },
        queuePoints,
      ))
      .sort((left, right) => right.length - left.length);
    let queue = queueCandidates[0];
    if (queue.length < MIN_QUEUE_SLOTS) {
      queue = queueAlongRoute(endRoute, queuePoints);
    }
    if (queue.length < MIN_QUEUE_SLOTS) continue;
    queuePoints.push(...queue);

    const destination = {
      x: target.x,
      y: floor.y + SLAB_T,
      z: target.z,
      floor: floor.id,
    };
    const escalatorActions = transport.previewRoute('f1', {
      origin: start,
      destination,
      ascendingOnly: true,
      kind: 'escalator',
    });
    const escalatorTiming = escalatorActions.length
      ? { kind: 'escalator', ...actionsMinutes(escalatorActions) }
      : null;
    const liftOption = liftTiming(model, floor, startRoute, endRoute);
    const alternatives = [liftOption, escalatorTiming].filter(Boolean);
    const selected = alternatives.reduce((best, option) =>
      option.totalMinutes < best.totalMinutes ? option : best);

    const door = { x: target.x, z: target.z };
    const mouth = target.mouth || door;
    const fullRoute = [
      ...startRoute,
      { x: lift.landing.x, y: floor.y + SLAB_T, z: lift.landing.z, floor: floor.id },
      ...endRoute,
    ];
    stores.push(Object.freeze({
      id: profile.key,
      blockId: profile.blockId,
      name: target.blockName,
      floor: floor.id,
      cuisine: profile.cuisine,
      demoAvgSpend: profile.demoAvgSpend,
      door,
      mouth,
      label: mouth,
      doorSource: target.source,
      startRoute: Object.freeze(startRoute),
      endRoute: Object.freeze(endRoute),
      fullRoute: Object.freeze(fullRoute),
      queue: Object.freeze(queue),
      walkMinutes: selected.walkMinutes,
      verticalMinutes: selected.verticalMinutes,
      startMinutes: selected.startWalkMinutes ?? selected.walkMinutes / 2,
      endMinutes: selected.endWalkMinutes ?? selected.walkMinutes / 2,
      travelMinutes: selected.totalMinutes,
      routeMode: selected.kind,
      alternatives: Object.freeze(alternatives),
    }));
  }

  return Object.freeze({
    entrance: Object.freeze({
      ...start,
      label: model.demoEntrance.name,
      status: model.demoEntrance.status,
      evidence: model.demoEntrance.evidence,
    }),
    lift: Object.freeze({
      id: lift.id,
      floors: Object.freeze([...lift.floors]),
      landing: Object.freeze({ x: lift.landing.x, z: lift.landing.z }),
    }),
    stores: Object.freeze(stores),
    assumptions: Object.freeze({
      route: 'F1 模型入口 → 模型电梯/扶梯 → 目标层门店；入口与部分垂直交通为 model-fit',
      prices: '演示人均消费带，不是现场菜单真值',
      crowd: '合成客流与桌位参数，不是现场经营预测',
    }),
  });
}
