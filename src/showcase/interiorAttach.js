// 室内空间可选扩展层 · 挂载与联动（宿主入口 planApp.js 专用）
//
// 默认不加载。仅 ?scinterior=1（1F–8F 空间构件）或 ?scinterior=all
// （再加 B1 食光里与地铁 C 口进场动线）时挂载。
//
// 设计约束：
//  1. 零侵入 setFloor()：用 MutationObserver 监听楼层条 .active 变化自行同步显隐，
//     不修改宿主的楼层切换函数，也不与 PR #192 的呈现层争抢同一个改动点；
//  2. 不改几何布局、不改 plan.json / stores.json、不注册导航节点、不接管渲染循环；
//  3. 不隐藏屋顶盖板（A13）；全部构件自带 ZH_INT_EXT/ 命名空间，detach() 可完整回退；
//  4. 与 PR #192 互补：dome / decor / eye / plat / rail / atrium / shop* / esc /
//     floor / shell / roof / tower / core / park / parking 已在配准导出时排除，
//     两 PR 同时合并不会出现双穹顶、双栏板或 z-fighting。
import * as THREE from 'three';
import { ZH_INTERIOR_FLOORS, ZH_INTERIOR_B1, buildInterior } from './interior.js';

/** 宿主楼层 id（f1…f8 / all）→ 数据楼层标记（1F…8F / null） */
function mapFloor(id) {
  if (!id || id === 'all') return null;
  const m = /^f(\d+)$/.exec(String(id));
  return m ? `${m[1]}F` : String(id).toUpperCase();
}

export function attachInteriorExtension({
  scene, model, includeB1 = false, night = false, xray = false,
} = {}) {
  const roots = [];

  // 可选揭顶：只在 ?scinterior=1&scxray=1 时收起宿主外壳屋顶，让内部构件从
  // 总览俯视也看得见。默认关闭，因此 A13「四面墙闭合 / 屋顶全覆盖」在默认态不变。
  const xrayOn = !!(xray && model?.setShellCut);
  if (xrayOn) model.setShellCut(0.01);

  function add(data, tag) {
    const g = buildInterior(THREE, data, { night, shadows: false });
    g.name = `ZH_INT_EXT/${tag}`;
    g.userData.source = 'interior-extension';
    scene.add(g);
    roots.push(g);
    return g;
  }

  const floorsRoot = add(ZH_INTERIOR_FLOORS, 'FLOORS');
  const b1Root = includeB1 ? add(ZH_INTERIOR_B1, 'B1') : null;

  let current = 'all';
  function setFloor(floorId) {
    current = floorId || 'all';
    // 只读验收标记：便于 `chromium --dump-dom` / CI 在无 CDP 环境下核对加载状态
    const target = mapFloor(current);
    for (const root of roots) {
      root.traverse((o) => {
        if (!o.isMesh && !o.isLineSegments) return;
        const f = o.userData?.floor;
        o.visible = target === null || !f || f === 'ALL' || f === target;
      });
    }
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.interiorFloor = current;
      document.body.dataset.interiorVisible = String(visibleCount());
    }
  }
  setFloor('all');

  // 楼层条由 planApp.js 的 renderFloorBar/highlightFloorButton 维护，
  // 这里只读监听，不改宿主任何逻辑；键盘 Digit0-8、导览切层同样会反映到 .active。
  const bar = document.getElementById('floor-bar');
  let observer = null;
  if (bar) {
    const read = () => bar.querySelector('button.active')?.dataset.floor || 'all';
    let last = read();
    observer = new MutationObserver(() => {
      const now = read();
      if (now !== last) { last = now; setFloor(now); }
    });
    observer.observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'] });
    const initial = read();
    if (initial !== 'all') setFloor(initial);
  }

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

  if (typeof document !== 'undefined' && document.body) {
    document.body.dataset.interiorStats = JSON.stringify({
      meshes: meshCount, lines: lineCount, b1: !!b1Root, floors: 8,
    });
  }

  return {
    roots,
    stats: { meshes: meshCount, lines: lineCount, b1: !!b1Root, floors: 8 },
    setFloor,
    visibleCount,
    get floor() { return current; },
    detach() {
      observer?.disconnect();
      if (xrayOn) model.setShellCut(null);
      for (const root of roots) {
        scene.remove(root);
        root.traverse((o) => {
          o.geometry?.dispose?.();
          // 材质由 buildInterior 内部按组合批共享，随模块 GC 释放即可
        });
      }
      roots.length = 0;
    },
  };
}
