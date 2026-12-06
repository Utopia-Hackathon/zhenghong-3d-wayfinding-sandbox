import * as THREE from 'three';

export const CROWD_STORE_COLORS = ['#58d9bb', '#82b8ff', '#d5a5ff', '#ffa98f', '#7be0ff', '#f5c56d'];
const OBSERVED_COLOR = '#ffe17d';
const EXIT_COLOR = '#ff9279';
const EXIT_MINUTES = 3;
const MIN_VISIBLE_WALK = 0.02;

function pathFor(points) {
  let length = 0;
  return points.map((point, index) => {
    if (index) {
      const previous = points[index - 1];
      length += Math.hypot(point.x - previous.x, point.z - previous.z);
    }
    return { ...point, length };
  });
}

function pointOn(path, fraction) {
  if (!path.length) return null;
  if (path.length === 1 || path.at(-1).length === 0) return path[0];
  const distance = Math.min(1, Math.max(0, fraction)) * path.at(-1).length;
  const index = path.findIndex((point) => point.length >= distance);
  if (index <= 0) return path[0];
  const from = path[index - 1];
  const to = path[index];
  const amount = (distance - from.length) / Math.max(0.0001, to.length - from.length);
  return {
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
    z: from.z + (to.z - from.z) * amount,
  };
}

function instanceBatch(geometry, capacity) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

function liveStoreLabel(name, floor, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 132;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,
    transparent: true,
  }));
  sprite.scale.set(13, 3.9, 1);
  sprite.renderOrder = 5;
  let previous = '';
  return {
    sprite,
    set(value) {
      if (value === previous) return;
      previous = value;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#0c1c28e6';
      context.beginPath();
      context.roundRect(3, 3, 442, 126, 20);
      context.fill();
      context.lineWidth = 3;
      context.strokeStyle = color;
      context.stroke();
      context.fillStyle = '#f0faff';
      context.font = '600 27px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(`${name} · ${floor.toUpperCase()}`, 224, 39, 410);
      context.fillStyle = value ? '#f3fbff' : '#94adba';
      context.font = '650 24px system-ui, sans-serif';
      context.fillText(value ? `当前排队 ${value} 组` : '当前无人等位', 224, 91, 410);
      texture.needsUpdate = true;
    },
  };
}

export function buildCrowdMatchingTracks(run) {
  const tracks = new Map();
  for (const event of run.events) {
    if (event.type === 'chosen') {
      tracks.set(event.personId, {
        id: event.personId,
        observed: run.observedPersonIds.includes(event.personId),
        storeId: event.storeId,
        decideAt: event.t,
        startEndAt: event.t + event.startMinutes,
        endStartAt: event.arriveAt - event.endMinutes,
        arrivalAt: event.arriveAt,
        settledAt: Infinity,
        decision: event,
      });
    } else if ((event.type === 'seated' || event.type === 'lost') && tracks.has(event.personId)) {
      const track = tracks.get(event.personId);
      track.settledAt = event.t;
      track.status = event.type;
    }
  }
  return [...tracks.values()];
}

export function createCrowdMatchingActors({ model, stores, primaryObservedId, capacity }) {
  const storeById = new Map(stores.map((store) => [store.id, store]));
  const endPathById = new Map();
  const colorById = new Map();
  const floorGroups = new Map();
  const floorStates = new Map();
  const routeRoot = new THREE.Group();
  routeRoot.name = '跨层顾客导航轨迹';
  model.group.add(routeRoot);
  const allFloorIds = [...new Set(['f1', ...stores.map(({ floor }) => floor)])];

  for (const floorId of allFloorIds) {
    const floor = model.floors.find(({ id }) => id === floorId);
    if (!floor) continue;
    const group = new THREE.Group();
    group.name = `${floorId.toUpperCase()} 找店顾客`;
    group.visible = false;
    floor.group.add(group);
    const torso = instanceBatch(new THREE.CapsuleGeometry(0.26, 0.48, 3, 8), capacity);
    const head = instanceBatch(new THREE.SphereGeometry(0.22, 8, 6), capacity);
    const feet = instanceBatch(new THREE.CircleGeometry(0.5, 18), capacity);
    feet.material.transparent = true;
    feet.material.opacity = 0.72;
    feet.material.depthWrite = false;
    group.add(feet, torso, head);
    floorGroups.set(floorId, group);
    floorStates.set(floorId, { floor, group, torso, head, feet, labels: new Map() });
  }

  for (const [storeIndex, store] of stores.entries()) {
    const floorState = floorStates.get(store.floor);
    if (!floorState) continue;
    const color = CROWD_STORE_COLORS[storeIndex % CROWD_STORE_COLORS.length];
    colorById.set(store.id, color);
    const route = pathFor(store.endRoute);
    const door = route.at(-1);
    const label = liveStoreLabel(store.name, store.floor, color);
    label.sprite.position.set(store.label.x, store.label.y + 5.2, store.label.z);
    floorState.group.add(label.sprite);
    floorState.labels.set(store.id, label);
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.81, 18),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    marker.position.set(door.x, door.y + 0.035, door.z);
    marker.rotation.x = -Math.PI / 2;
    floorState.group.add(marker);
    endPathById.set(store.id, route);
  }

  const primaryRoute = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: OBSERVED_COLOR,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    }),
  );
  primaryRoute.name = '固定观察顾客完整跨层路线';
  primaryRoute.renderOrder = 7;
  routeRoot.add(primaryRoute);
  let primaryStoreId = null;

  const transform = new THREE.Object3D();
  const shade = new THREE.Color();
  const light = new THREE.Color('#f1fff9');
  function paint(state, track, point, color, index, time, { walking, seated = false }) {
    const phase = index * 1.7 + time * 11;
    const bob = walking ? Math.sin(phase) * 0.09 : 0;
    const size = track.observed ? 1.24 : 1;
    transform.rotation.set(0, 0, 0);
    transform.scale.setScalar(size);
    transform.scale.y *= seated ? 0.64 : 1;
    transform.position.set(point.x, (point.y ?? state.floor.y + 0.3) + (seated ? 0.38 : 0.65) + bob, point.z);
    transform.updateMatrix();
    shade.set(color);
    state.torso.setMatrixAt(index, transform.matrix);
    state.torso.setColorAt(index, shade);
    transform.position.y += seated ? 0.3 : 0.6 * size;
    transform.scale.setScalar(size);
    transform.updateMatrix();
    state.head.setMatrixAt(index, transform.matrix);
    state.head.setColorAt(index, shade.clone().lerp(light, 0.35));
    transform.rotation.set(-Math.PI / 2, 0, 0);
    transform.scale.setScalar(size);
    transform.position.set(point.x, (point.y ?? state.floor.y + 0.3) + 0.045, point.z);
    transform.updateMatrix();
    state.feet.setMatrixAt(index, transform.matrix);
    state.feet.setColorAt(index, shade);
  }

  function update(tracks, queues, time) {
    const entriesByFloor = new Map([...floorStates.keys()].map((floorId) => [floorId, []]));
    const primaryTrack = tracks.find(({ id, observed }) => observed && id === primaryObservedId);
    const primaryStore = primaryTrack && storeById.get(primaryTrack.storeId);
    if (primaryStore && time >= primaryTrack.decideAt) {
      if (primaryStoreId !== primaryStore.id) {
        primaryStoreId = primaryStore.id;
        primaryRoute.geometry.dispose();
        primaryRoute.geometry = new THREE.BufferGeometry().setFromPoints(
          primaryStore.fullRoute.map(({ x, y, z }) => new THREE.Vector3(x, y + 0.07, z)),
        );
      }
      primaryRoute.visible = true;
    } else {
      primaryRoute.visible = false;
    }

    for (const track of tracks) {
      if (time < track.decideAt) continue;
      const store = storeById.get(track.storeId);
      const endPath = endPathById.get(track.storeId);
      if (!store || !store.startRoute.length || !endPath?.length) continue;
      let floorId = null;
      let point = null;
      let walking = false;
      let seated = false;
      if (time < track.startEndAt) {
        floorId = 'f1';
        point = pointOn(pathFor(store.startRoute), (time - track.decideAt) /
          Math.max(track.startEndAt - track.decideAt, MIN_VISIBLE_WALK));
        walking = true;
      } else if (time >= track.endStartAt && time < track.arrivalAt) {
        floorId = store.floor;
        point = pointOn(endPath, (time - track.endStartAt) /
          Math.max(track.arrivalAt - track.endStartAt, MIN_VISIBLE_WALK));
        walking = true;
      } else if (time >= track.arrivalAt && time < track.settledAt) {
        floorId = store.floor;
        const index = queues.get(store.id)?.indexOf(track.id) ?? -1;
        if (index < 0 || (index >= store.queue.length && !track.observed)) continue;
        point = store.queue[Math.min(Math.max(index, 0), store.queue.length - 1)] || store.door;
      } else if (track.status === 'lost' && time < track.settledAt + EXIT_MINUTES) {
        floorId = store.floor;
        point = pointOn(endPath, 1 - (time - track.settledAt) / EXIT_MINUTES);
        walking = true;
      } else if (track.status === 'seated' &&
          (track.observed || time < track.settledAt + 2.5)) {
        floorId = store.floor;
        point = store.mouth;
        seated = true;
      }
      if (floorId && point && entriesByFloor.has(floorId)) {
        entriesByFloor.get(floorId).push({
          track,
          point,
          color: track.observed ? OBSERVED_COLOR
            : (track.status === 'lost' ? EXIT_COLOR : colorById.get(store.id)),
          walking,
          seated,
        });
      }
    }

    for (const [floorId, state] of floorStates) {
      const entries = entriesByFloor.get(floorId);
      for (const [index, entry] of entries.entries()) {
        paint(state, entry.track, entry.point, entry.color, index, time, entry);
      }
      for (const mesh of [state.feet, state.torso, state.head]) {
        mesh.count = entries.length;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      for (const [storeId, label] of state.labels) {
        label.set(queues.get(storeId)?.length ?? 0);
      }
    }
  }

  function setVisible(visible) {
    routeRoot.visible = visible;
    for (const group of floorGroups.values()) group.visible = visible;
  }

  return { update, setVisible };
}
