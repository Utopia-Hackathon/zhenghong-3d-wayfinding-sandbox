// 全方位模型呈现层 · 默认全覆盖挂载（宿主入口 planApp.js 专用）
//
// 目标：打开页面即是升级后的完整模型，视觉上替换原始灰模观感；同时**保留宿主
// 全部既有功能**——导览、第一人称、飞行视角、看板、搜索、扶梯、电梯、剖切、
// 楼层条、性能监控一个不动，渲染循环仍由 planApp.js 的 animate() 独占。
//
// 设计约束（合入时一条都不能省）：
//  1. 不接管 renderer.render、不换相机控制器、不碰 guide.js / 看板 / 搜索；
//  2. 只做「材质替换 + 程序化细节几何 + 场景氛围 + 渲染器属性」，detach() 可原样回退；
//  3. 保留现场门头照片（#190）、F8 样板层、导览叠加层；clippingPlanes 转挂到新共享材质；
//  4. 细节按 userData.floor 分组，宿主 setFloor() 末尾一行联动；
//  5. 不写 stores.json、不新增导航节点、不隐藏屋顶盖板（A13 口径）；
//  6. 与仓库自带 ?vis=high（visualUpgrade.js）共存时自动去重，避免双天空 / 双地面。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildMaterials, applyMode } from './materials.js';
import {
  upgradeHost, restoreHost, buildShowcaseDetails, setDetailFloor,
} from './details.js';

/** 渲染器属性：记录原值以便 detach 精确还原，不动渲染循环。 */
export function applyRendererPreset(renderer, { shadows = false } = {}) {
  const saved = {
    outputColorSpace: renderer.outputColorSpace,
    toneMapping: renderer.toneMapping,
    toneMappingExposure: renderer.toneMappingExposure,
    shadowEnabled: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type,
  };
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.localClippingEnabled = true;   // 宿主切单层的外壳裁剪依赖它
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return saved;
}

/** 渐变天空：跟随相机，纯背景层，不参与任何拾取与导航判定。 */
function makeSky(scene, camera) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x3f6f9e) },
      bottom: { value: new THREE.Color(0xc2d1dc) },
      offset: { value: 12 }, exponent: { value: 0.7 },
    },
    vertexShader: `varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform float offset; uniform float exponent;
      varying vec3 vW;
      void main(){ float h = normalize(vW + vec3(0.0, offset, 0.0)).y;
        gl_FragColor = vec4(mix(bottom, top, pow(max(h, 0.0), exponent)), 1.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), mat);
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  sky.onBeforeRender = () => sky.position.copy(camera.position);
  sky.userData.showcaseSky = true;
  scene.add(sky);
  return sky;
}

/**
 * 挂到宿主场景，默认全覆盖。
 * @returns {{setFloor,setMode,detach,stats,detailRoot,M}}
 */
export function attachShowcase({ scene, renderer, camera, model, plans, align, opts = {} }) {
  const rendererSaved = applyRendererPreset(renderer, opts);
  // 低配 / 软件渲染环境可选的性能档位（也可用于验收取证定位开销）：
  // ?scperf=1 关掉室外场地与渐变天空，只保留建筑本体细节。
  const q = new URLSearchParams(location.search);
  const perfMode = q.has('scperf');
  const noSite = perfMode || q.has('scnosite');
  const noSky = perfMode || q.has('scnosky');

  // ① 宿主材质整体替换（共享材质对象，平面几何一寸不动）
  const M = buildMaterials(renderer);
  const savedMats = upgradeHost(model, M);

  // ② 环境反射：只给需要反射的材质挂 IBL，不设 scene.environment。
  //    全局环境贴图会让场景中每一个 MeshStandardMaterial 的 shader 都多一套
  //    环境采样，大面积楼板 / 店铺 / 地面并不需要，却是软件渲染与嵌入式
  //    浏览器里最贵的一笔开销。精准挂载后玻璃与金属质感不变、帧率回到基线附近。
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  const oldEnv = scene.environment;
  const oldEnvIntensity = scene.environmentIntensity ?? 1;
  const ENV_KEYS = ['wall', 'tower', 'spandrel', 'trimMetal', 'darkMetal',
    'glass', 'railGlass', 'facadeGlass', 'shopGlass', 'water'];
  for (const k of ENV_KEYS) {
    if (M[k]) { M[k].envMap = envRT.texture; M[k].needsUpdate = true; }
  }

  // ③ 按真实平面生成细节构件
  const { root, shopInfo, counts } = buildShowcaseDetails(model, M, plans, align, {
    atriumX: 9.02, atriumZ: 15.18, atriumRx: 6.47, atriumRz: 6.34, roofY: 32,
    skipSite: noSite,
  });

  // ④ 与 ?vis=high 共存：队友模块已有天空 / 广场地面 / 楼层灯带，
  //    这里摘掉重复件，避免双地面 z-fighting、双天空球与灯光过曝。
  const visAlready = !!scene.userData.visualUpgrade;
  if (visAlready) {
    const site = root.getObjectByName('SITE');
    if (site) root.remove(site);
    root.traverse((o) => {
      if (o.name === 'FLOOR/EDGE_LIGHT' || o.name === 'SITE/CITY') o.visible = false;
    });
  }
  scene.add(root);

  // ⑤ 场景氛围：天空 + 雾（vis=high 时沿用队友的天空，只接管雾色）
  const sky = (visAlready || noSky) ? null : makeSky(scene, camera);
  // vis=high 时复用队友的渐变天空，夜景同步压暗它的四段色，避免冷暖打架
  const teammateSky = visAlready
    ? scene.children.find((o) => o.userData?.visualUpgrade
        && o.geometry?.type === 'SphereGeometry' && o.material?.uniforms?.topColor)
    : null;
  const oldFog = scene.fog;
  if (!noSky && !scene.fog) scene.fog = new THREE.FogExp2(0xaebecd, 0.0009);
  const bgSaved = scene.background?.isColor ? scene.background.clone() : scene.background;

  // ⑥ 灯光：记录原值；夜景模式压暗宿主常亮光，加中庭暖点光
  const lights = [];
  scene.traverse((o) => {
    if (o.isAmbientLight || o.isHemisphereLight || o.isDirectionalLight) {
      lights.push({ o, i: o.intensity });
    }
  });
  const nightPoints = [];
  for (const [x, y, z] of [[9, 25, 15], [9, 12, 15], [-17, 8, -18], [9, 30, 15]]) {
    const p = new THREE.PointLight(0xffc88a, 0, 46, 2);
    p.position.set(x, y, z);
    p.userData.showcaseLight = true;
    scene.add(p);
    nightPoints.push(p);
  }

  function setMode(mode) {
    const night = mode === 'night';
    applyMode(M, mode);
    for (const { o, i } of lights) o.intensity = night ? i * 0.24 : i;
    // visible=false 的光不进 WebGLRenderer 的 lights 收集，shader 不生成对应分支，
    // 日光下保持零开销；夜景才真正参与光照。
    nightPoints.forEach((p, i) => {
      p.visible = night;
      p.intensity = night ? (i === 3 ? 55 : 210) : 0;
    });
    if (bgSaved?.isColor) {
      scene.background = night ? bgSaved.clone().multiplyScalar(0.45) : bgSaved.clone();
    }
    if (scene.fog?.isFogExp2) {
      scene.fog.color.setHex(night ? 0x16232f : 0xaebecd);
      scene.fog.density = night ? 0.0016 : 0.0009;
    }
    if (sky) {
      sky.material.uniforms.top.value.setHex(night ? 0x060c18 : 0x3f6f9e);
      sky.material.uniforms.bottom.value.setHex(night ? 0x1b2a3e : 0xc2d1dc);
    }
    if (teammateSky) {
      const u = teammateSky.material.uniforms;
      u.topColor.value.setHex(night ? 0x050a14 : 0x1a3a6b);
      u.midColor.value.setHex(night ? 0x122236 : 0x6ba3c9);
      u.horizon.value.setHex(night ? 0x22364e : 0xf2c184);
      u.bottomColor.value.setHex(night ? 0x101822 : 0x2a2f38);
    }
    renderer.toneMappingExposure = night ? 1.42 : 1.08;
  }
  setMode('day');

  const stats = { ...shopInfo, ...counts, floors: model.floors.length };

  return {
    M, detailRoot: root, stats,
    /** 宿主 setFloor() 末尾调用一行即可 */
    setFloor(floorId) { setDetailFloor(root, floorId); },
    /** 昼夜（默认日光；?scnight=1 或运行时调用切夜景） */
    setMode,
    /** 完整回退到宿主原始呈现，用于 A/B、验收取证或紧急回滚 */
    detach() {
      restoreHost(savedMats);
      scene.remove(root);
      for (const { o, i } of lights) o.intensity = i;
      for (const p of nightPoints) scene.remove(p);
      if (sky) { scene.remove(sky); sky.geometry.dispose(); sky.material.dispose(); }
      scene.fog = oldFog;
      if (bgSaved) scene.background = bgSaved.isColor ? bgSaved.clone() : bgSaved;
      scene.environment = oldEnv;
      scene.environmentIntensity = oldEnvIntensity;
      renderer.outputColorSpace = rendererSaved.outputColorSpace;
      renderer.toneMapping = rendererSaved.toneMapping;
      renderer.toneMappingExposure = rendererSaved.toneMappingExposure;
      renderer.shadowMap.enabled = rendererSaved.shadowEnabled;
      renderer.shadowMap.type = rendererSaved.shadowType;
      envRT.dispose(); pmrem.dispose();
      // 细节几何多为模块级共享常量（BOX/CYL/DISC），摘出场景图后交由 GC 处理。
    },
  };
}
