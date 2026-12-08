/* 呈现层 / 室内层 · 统一渲染层级与共存去重
 *
 * 三套几何（宿主精模、#192 呈现层、#195 室内层）叠在同一场景里，透明面若各自
 * 依赖 Three.js 默认深度排序，真机上会出现闪烁、忽隐忽现、玻璃互相遮挡。
 * 这里定义一张唯一的层级表，挂载后对各自的根做一次 traverse 统一施加。
 *
 * 层级（数值小的先画）：
 *   -1000  天空球（visualUpgrade 自带，不在本模块管辖）
 *       0  不透明实体
 *      10  半透明玻璃 / 水面 / 灯罩
 *      20  线框 / 垂吊线 / 描边
 *      30  自发光招牌 / 灯带 / 亮窗
 *
 * 另外处理 ?vis=high（队友 visualUpgrade.js）与呈现层共存：按 userData.visualUpgrade
 * 标记精确摘除重复的天空、广场地面、补光与楼层灯带，而不是只摘 SITE 一个组。
 */

export const LAYER = {
  SKY: -1000,
  OPAQUE: 0,
  GLASS: 10,
  LINE: 20,
  GLOW: 30,
};

/** 对一组根对象统一施加渲染层级。可重复调用（幂等）。 */
export function applyRenderLayers(roots) {
  const list = Array.isArray(roots) ? roots : [roots];
  let touched = 0;
  for (const root of list) {
    if (!root) continue;
    root.traverse((o) => {
      const isRenderable = o.isMesh || o.isInstancedMesh || o.isLine
        || o.isLineSegments || o.isSprite || o.isPoints;
      if (!isRenderable || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const isLine = o.isLine || o.isLineSegments;
      const isTransparent = mats.some((m) => m.transparent);
      const isGlow = !isTransparent && mats.some(
        (m) => (m.emissiveIntensity ?? 0) > 0.35 || m.emissiveMap || m.isMeshBasicMaterial,
      );
      o.renderOrder = isLine ? LAYER.LINE
        : isTransparent ? LAYER.GLASS
          : isGlow ? LAYER.GLOW : LAYER.OPAQUE;
      // 半透明统一不写深度：否则先画的玻璃会挡住后面的玻璃，出现「空洞」。
      if (isTransparent) for (const m of mats) m.depthWrite = false;
      touched++;
    });
  }
  return touched;
}

/**
 * ?vis=high 已开启时的共存策略（每类氛围只留一套）：
 *   天空   → 保留 visualUpgrade 的渐变球；呈现层不建自己的天空（attach 里 visAlready）
 *   地面   → 保留 visualUpgrade 的广场地面；呈现层 skipSite 不生成 SITE
 *   补光   → 摘掉 visualUpgrade 的两盏 DirectionalLight，由呈现层统一布光（避免过曝）
 *   灯带   → 摘掉 visualUpgrade 的楼层描边 Group，由呈现层 FLOOR/EDGE_LIGHT 统一提供
 *   材质   → enhanceMaterials 作用于共享材质，不是几何，无需处理
 * 返回被摘除的对象名，便于运行时读数核对。
 */
export function dedupeVisualUpgrade(scene, showcaseRoot) {
  if (!scene?.userData?.visualUpgrade) return { removed: [], skipped: true };
  const removed = [];
  const candidates = [];
  scene.traverse((o) => { if (o.userData?.visualUpgrade) candidates.push(o); });

  for (const o of candidates) {
    const isFillLight = o.isDirectionalLight || o.isPointLight;
    // makeLightBands 生成的 group：children 全是 Line
    const isLightBandGroup = o.isGroup && o.children.length > 0
      && o.children.every((c) => c.isLine || c.isLineSegments);
    if (!(isFillLight || isLightBandGroup)) continue;
    if (o.parent) {
      removed.push(o.name || o.type);
      o.parent.remove(o);
    }
  }

  // 呈现层侧：SITE 已由 skipSite 跳过，只需收掉可能与队友灯带重叠的边缘灯
  if (showcaseRoot) {
    showcaseRoot.traverse((o) => {
      if (o.name === 'SITE/CITY') { o.visible = false; removed.push(o.name); }
    });
  }
  return { removed, skipped: false };
}
