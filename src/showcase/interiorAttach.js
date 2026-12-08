// 室内空间可选扩展层 · 挂载与联动（宿主入口 planApp.js 专用）
//
// 默认不加载。仅 ?scinterior=1（1F–8F 空间构件）或 ?scinterior=all
// （再加 B1 食光里与地铁 C 口进场动线）时挂载。
//
// 原生融合（v3）：
//  1. 挂载前用 interiorFit.js 按宿主 model.floors 的真实 unit 体块 / 逐层中庭 /
//     公共轮廓裁切数据，杜绝「示意移植件嵌进精模实体」；采光顶抬到屋面之上。
//  2. 只掀屋顶盖板，不隐藏 facade / massing / 不改 wallMat.clippingPlanes：
//     四墙闭合 + 塔楼体量保留 → 内部可见且塔楼亮窗不再悬空。
//  3. 楼层联动由 planApp.setFloor() 单一派发，不再用 MutationObserver 抢状态。
//  4. night 透传，与呈现层同一套昼夜调色板。
//  5. 不改 plan.json / stores.json、不注册导航节点、不接管渲染循环；默认态零改动。
import * as THREE from 'three';
import { ZH_INTERIOR_FLOORS, ZH_INTERIOR_B1, buildInterior } from './interior.js';
import { fitInteriorData, hostContextFromModel } from './interiorFit.js';
import { applyRenderLayers } from './renderLayers.js';
import { buildAtriumEscalators } from './atriumEscalators.js';

/** 宿主楼层 id（f1…f8 / all）→ 数据楼层标记（1F…8F / null） */
function mapFloor(id) {
  if (!id || id === 'all') return null;
  const m = /^f(\d+)$/.exec(String(id));
  return m ? `${m[1]}F` : String(id).toUpperCase();
}

/**
 * 只掀屋顶盖板：宿主 setShellCut(cutY) 会连带隐藏 facade / massing 并改写裁剪平面，
 * 那正是「塔楼亮窗悬空」的根因。这里只动 plan-roof 一个对象，四墙与塔楼体量原样保留，
 * 因此 A13-1 四面墙闭合在展示态仍然成立，A13-2 仅在展示态按设计掀开。
 */
export function setInteriorRoofView(model, on) {
  const roof = model?.shell?.children?.find((o) => o.userData?.kind === 'plan-roof');
  if (!roof) return false;
  const before = roof.visible;
  roof.visible = !on;
  return before !== roof.visible;
}

export function attachInteriorExtension({
  scene, model, includeB1 = false, night = false,
} = {}) {
  const roots = [];
  const ctx = hostContextFromModel(model);
  const roofTopY = ctx.topY;

  function add(rawData, tag) {
    // B1 宿主没有地下层平面，只有公共轮廓：只做去重 / 越界 / 跨层裁切，
    // 不做中庭映射（否则会把地铁动线拉到 1F 中庭里）。
    const { data, stats } = fitInteriorData(rawData, ctx, {
      roofTopY, relocate: tag !== 'B1',
    });
    const g = buildInterior(THREE, data, { night, shadows: false });
    g.name = `ZH_INT_EXT/${tag}`;
    g.userData.source = 'interior-extension';
    g.userData.fitStats = stats;
    scene.add(g);
    roots.push(g);
    return { g, stats };
  }

  const floorsPart = add(ZH_INTERIOR_FLOORS, 'FLOORS');
  const b1Part = includeB1 ? add(ZH_INTERIOR_B1, 'B1') : null;

  // v5：按仓库内 8 张逐层导览牌现场实拍，给次中庭 / 其它较大开洞补示意级扶梯。
  // 主中庭跳过（宿主已有两组真飞天梯），自动避开宿主 9 组真扶梯，不写导航数据。
  // 与室内层共用同一 roots，因此楼层联动 / 渲染层级 / detach 全部自动生效。
  const atriumEsc = buildAtriumEscalators(THREE, model);
  scene.add(atriumEsc.root);
  roots.push(atriumEsc.root);

  // 与呈现层共用同一张渲染层级表：玻璃 10 / 线 20 / 发光 30，透明不写深度，
  // 避免三套透明面在真机上互相闪烁或遮挡。
  const layered = applyRenderLayers(roots);

  // 展示态把穹顶玻璃与长条采光顶改成高透：从总览俯视能看进中庭，
  // 层层回廊 / 连桥 / 飞天梯才真正可见（否则被不透明球壳完全盖住）。
  // clone 材质后替换，不动共享材质；detach 时精确还原。
  const softened = [];
  const soften = (o, opacity) => {
    if (!o?.material) return;
    const orig = o.material;
    const soft = orig.clone();
    soft.transparent = true;
    soft.opacity = opacity;
    soft.depthWrite = false;
    o.material = soft;
    softened.push({ obj: o, orig, soft });
  };
  soften(scene.getObjectByName('DOME/GLASS'), 0.14);
  for (const root of roots) root.traverse((o) => {
    if (o.isMesh && String(o.name || '').includes('/streetroof/')) soften(o, 0.20);
  });

  // 楼层标签两种写法：室内层数据用 '7F'，宿主 model.floors 用 'f7'。
  // 示意扶梯按宿主 id 生成，这里统一归一，否则单层态会把它们全部隐藏。
  const normFloor = (f) => /^f(\d+)$/.test(String(f))
    ? `${String(f).slice(1)}F` : String(f);
  let current = 'all';
  function setFloor(floorId) {
    current = floorId || 'all';
    const target = mapFloor(current);
    for (const root of roots) {
      root.traverse((o) => {
        if (!o.isMesh && !o.isLineSegments) return;
        const f = o.userData?.floor;
        o.visible = target === null || !f || f === 'ALL' || normFloor(f) === target;
      });
    }
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.interiorFloor = current;
      document.body.dataset.interiorVisible = String(visibleCount());
    }
  }
  setFloor('all');

  let meshCount = 0, lineCount = 0;
  for (const root of roots) root.traverse((o) => {
    if (o.isMesh) meshCount++;
    else if (o.isLineSegments) lineCount++;
  });

  function visibleCount() {
    let n = 0;
    for (const root of roots) root.traverse((o) => {
      if ((o.isMesh || o.isLineSegments) && o.visible) n++;
    });
    return n;
  }

  const fitStats = {
    floors: floorsPart.stats,
    b1: b1Part?.stats || null,
    hostTopY: roofTopY,
  };
  if (typeof document !== 'undefined' && document.body) {
    document.body.dataset.interiorStats = JSON.stringify({
      meshes: meshCount, lines: lineCount, b1: !!b1Part, floors: 8,
      layered, softened: softened.length,
      atriumEscalators: atriumEsc.stats,
    });
    document.body.dataset.interiorFit = JSON.stringify(fitStats);
    document.body.dataset.atriumEscalators = JSON.stringify(atriumEsc.stats);
  }

  return {
    roots,
    stats: { meshes: meshCount, lines: lineCount, b1: !!b1Part, floors: 8,
      atriumEscalators: atriumEsc.stats },
    fitStats,
    setFloor,
    visibleCount,
    get floor() { return current; },
    detach() {
      // 不再无条件 setShellCut(null)：剖切状态由 planApp 单一持有，
      // 卸载室内层不应抹掉用户手动开的剖切。
      for (const s of softened) { s.obj.material = s.orig; s.soft.dispose(); }
      softened.length = 0;
      for (const root of roots) {
        scene.remove(root);
        root.traverse((o) => { o.geometry?.dispose?.(); });
      }
      roots.length = 0;
      if (typeof document !== 'undefined' && document.body) {
        delete document.body.dataset.interiorFloor;
        delete document.body.dataset.interiorVisible;
        delete document.body.dataset.interiorFit;
        delete document.body.dataset.atriumEscalators;
      }
    },
  };
}
