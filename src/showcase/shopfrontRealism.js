/* 商业店铺门脸精细化 · L1 几何层（v6 / PR1）
 *
 * 目标：把「灰白实心体块 + 统一小盒子招牌」升级成按正弘城现场门头形态分档的
 * 商业门脸，同时**不新增一个品牌、一个点位、一条导航数据**。
 *
 * 形态依据（全部来自仓库内现场实拍，逐张放大判读，见 docs/SHOPFRONT-REALISM.md）：
 *   - field-1205/f1-corridor-brands.webp  1F：米白弧形公区墙 + 整片深色石材门头
 *     + 发光字 + 大玻璃橱窗 + 店内亮如白昼 + 白色高反光地砖
 *   - storefronts/floors-1-5/1f-coach-hd.jpg  1F 轻奢：厚黑边框 + 上下发光方格
 *     灯箱矩阵 + 中央招牌板 + 落地玻璃 + 中央玻璃双开门
 *   - storefronts/scenes/atrium-overhead.jpg  中庭：白色弧形挑板之间夹深色门头
 *     横带，玻璃栏板，店内通透
 *   - storefronts/dining/banu-hotpot-1.jpg  餐饮：深红竖向格栅 + 金色发光字 +
 *     **开放式门洞**（能看见店内暖光与餐桌）+ 等候长凳
 *   - storefront-normalized/s02.webp  餐饮：白墙 + 空调格栅 + 圆筒射灯 +
 *     深棕招牌横带 + 白色发光字
 *
 * 因此按楼层业态分四档（不是全楼一个模板）：
 *   luxury  f1      轻奢/美妆：厚边框 + 发光方格矩阵 + 双开玻璃门
 *   fashion f2–f5   时尚零售：深色门头横带 + 分格落地玻璃 + 一侧门
 *   digital f6      3C/家居/男装：浅冷色门头 + 细金属框 + 大面玻璃
 *   dining  f7–f8   餐饮：深红/深木格栅 + 开放式门洞 + 暖光店内 + 等候区
 *
 * 分层：planShopfronts / planFaceParts 是**纯数据**（Node 门禁可 import），
 *       buildRealisticShopfronts 只负责把同一份部件表合批成 THREE 几何。
 *       这样「门禁算的」与「浏览器画的」是同一份数据，不会各说各话。
 *
 * 真实性红线：
 *   1. 所有几何只依附 plan.blocks 的真实 frontage（面宽 / 法向 / 楼层标高），
 *      不臆造平面；店内用程序化「暖光 + 陈列剪影」贴片示意，不贴店内照（仓库没有）。
 *   2. L1 **不显示任何品牌字**（招牌板只做无字发光底板），品牌字标留到 PR2，
 *      且只取 names.json / storefrontTextureManifest 已有名字，不新造。
 *   3. 精确跳过 32 个已有现场门头照片的铺位（#190 / F8 样板层），不共面闪烁、
 *      不盖掉真素材。
 *   4. 全部 InstancedMesh 合批；每组带 userData.floor，宿主 setFloor() 单一派发。
 *   5. 默认态可见（门脸本来就在默认态），但 ?sc0=1 整体回退、?scshop0=1 单独
 *      回退到 v4 旧门脸，便于 A/B 与验收取证。
 *   6. 不写 stores.json / NAVIGATION.json、不改 verified、不注册导航节点。
 */

/* ── 纯数据层 A：业态与楼层 ─────────────────────────────────────────── */

export const TIER_BY_FLOOR = Object.freeze({
  f1: 'luxury', f2: 'fashion', f3: 'fashion', f4: 'fashion',
  f5: 'fashion', f6: 'digital', f7: 'dining', f8: 'dining',
});

/** 各档门脸的现场形态参数（米）。改这里等于改模数，不动几何代码。 */
export const TIERS = Object.freeze({
  luxury: {
    label: '轻奢 / 国际美妆', floors: ['f1'],
    bandH: 0.95, grille: false, openDoor: false,
    thickFrame: true, lightMatrix: true, doorRatio: 0.22,
    panel: 0x1c1e22, trim: 0x303338, glow: 0xfff1d2, interior: 'luxury',
  },
  fashion: {
    label: '潮流零售', floors: ['f2','f3','f4','f5'],
    bandH: 0.92, grille: false, openDoor: false,
    thickFrame: false, lightMatrix: false, doorRatio: 0.20,
    panel: 0x23262b, trim: 0x3a3d42, glow: 0xffe6b8, interior: 'fashion',
  },
  digital: {
    label: '3C / 家居 / 男装', floors: ['f6'],
    bandH: 0.88, grille: false, openDoor: false,
    thickFrame: false, lightMatrix: false, doorRatio: 0.18,
    panel: 0x353a40, trim: 0x5a6068, glow: 0xeaf2ff, interior: 'digital',
  },
  dining: {
    label: '主题餐饮 / 宴豫饕客', floors: ['f7','f8'],
    bandH: 1.05, grille: true, openDoor: true,
    thickFrame: false, lightMatrix: false, doorRatio: 0.36,
    panel: 0x55201d, trim: 0x6b3227, glow: 0xffd28a, interior: 'dining',
  },
});

export const BUCKETS = Object.freeze([
  'dark','stone','panel','grille','trim','glass','glow','glowSoft',
  'glowCool','handle','bench','floorIn','interior',
]);

function areaOf(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  }
  return Math.abs(a / 2);
}
function centerOf(poly) {
  return [poly.reduce((s, p) => s + p[0], 0) / poly.length,
          poly.reduce((s, p) => s + p[1], 0) / poly.length];
}
/** 与 details.js 同源：最长边 + 朝外的局部 +z 法向。 */
export function frontage(poly) {
  const c = centerOf(poly);
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1.6) continue;
    const ux = dx / len, uz = dz / len;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    let nx = -uz, nz = ux;
    let ry = Math.atan2(-uz, ux);
    if ((mx - c[0]) * nx + (mz - c[1]) * nz < 0) { nx = -nx; nz = -nz; ry += Math.PI; }
    if (!best || len > best.len) best = { len, ux, uz, mx, mz, nx, nz, ry };
  }
  return best;
}

/**
 * 纯数据规划：输出每个真实铺位的门脸参数。门禁、?scview=shop 机位共用。
 * @param plans [{floor, plan, names}]  names 为 names.json 的 blocks
 * @param align CALIBRATION.json.floors
 */
export function planShopfronts(plans, align) {
  const shops = [];
  for (const { floor, plan, names } of plans) {
    const off = align?.[floor] || { dx: 0, dz: 0 };
    for (const b of plan.blocks || []) {
      const named = names?.[b.id];
      const isShop = b.kind === 'unit' ||
        (b.kind === 'void' && named?.kind === 'shop' && named?.name);
      if (!isShop) continue;
      const poly = (b.outer || []).map(([px, py]) => [px + off.dx, -py - off.dz]);
      if (poly.length < 3 || areaOf(poly) < 14) continue;
      const fr = frontage(poly);
      if (!fr || fr.len < 2.2) continue;
      shops.push({
        floor, id: b.id, tier: TIER_BY_FLOOR[floor] || 'fashion',
        name: named?.name || '',           // L1 不使用，PR2 才上字
        L: Math.min(fr.len * 0.9, 16),
        y: (Number(String(floor).slice(1)) - 1) * 4,
        fr, poly,
      });
    }
  }
  return shops;
}

/**
 * 纯数据：为 ?scview=shop 选一个「相机不会卡进实体店铺体块」的铺位。
 *
 * 之前用 mx*nx+mz*nz<0 近似「朝内」不可靠（f8 多数铺位都判成朝外），
 * 指定 b011 / b012 时相机被放进店铺实体内部，截图变成一整片纯色墙。
 * 这里改为**真实几何判定**：相机候选点若落在同层任一 unit 块的多边形内 → 无效。
 * 指定 block 时若无效，自动退回该层第一个有效铺位，并在返回值里标注 fallback。
 *
 * @returns {{shop, camera:[x,y,z], target:[x,y,z], fallback:boolean}}
 */
function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) &&
        x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function pickShopView(plans, align, opts = {}) {
  const shops = planShopfronts(plans, align);
  const floor = opts.floor || 'f8';
  const pr = plans.find((p) => p.floor === floor);
  if (!pr) return null;
  const off = align?.[floor] || { dx: 0, dz: 0 };
  // 同层实体店铺体块（世界坐标，与 planShopfronts 同一套变换）
  const solids = (pr.plan.blocks || [])
    .filter((b) => b.kind === 'unit')
    .map((b) => (b.outer || []).map(([px, py]) => [px + off.dx, -py - off.dz]))
    .filter((poly) => poly.length >= 3);
  const inSolid = (x, z) => solids.some((poly) => pointInPoly(x, z, poly));

  // 楼体 bbox（所有块的顶点），用来拦住「相机被推到楼外很远」的候选点。
  const allPts = (pr.plan.blocks || []).flatMap((b) =>
    (b.outer || []).map(([px, py]) => [px + off.dx, -py - off.dz]));
  const xr = [Math.min(...allPts.map((q) => q[0])), Math.max(...allPts.map((q) => q[0]))];
  const zr = [Math.min(...allPts.map((q) => q[1])), Math.max(...allPts.map((q) => q[1]))];
  const inRange = (x, z) => x > xr[0] - 12 && x < xr[1] + 12 && z > zr[0] - 12 && z < zr[1] + 12;

  const isValid = (sp) => {
    const dist = Math.max(9, sp.L * 1.12);
    for (const d of [dist, dist * 0.75, dist * 1.35]) {
      const cx = sp.fr.mx + sp.fr.nx * d, cz = sp.fr.mz + sp.fr.nz * d;
      if (!inRange(cx, cz) || inSolid(cx, cz)) continue;
      // 视线畅通：相机 → 门脸中心的线段不得穿过任何实体店铺体块。
      // 只判「相机不在实体内」不够：f8 b011 的相机虽在单位块外，
      // 但落在整片楼板上，且回看门脸要穿过 core / 相邻 unit，截图会变成纯色墙。
      const tx = sp.fr.mx + sp.fr.nx * 0.35, tz = sp.fr.mz + sp.fr.nz * 0.35;
      let blocked = false;
      for (let k = 1; k < 12; k++) {
        const u = k / 12;
        const px = cx + (tx - cx) * u, pz = cz + (tz - cz) * u;
        if (inSolid(px, pz)) { blocked = true; break; }
      }
      if (!blocked) return { d, cx, cz };
    }
    return null;
  };

  const pool = shops.filter((x) => x.floor === floor);
  let chosen = null, fallback = false;
  if (opts.block) {
    const exact = pool.find((x) => x.id === opts.block);
    if (exact) {
      const v = isValid(exact);
      if (v) chosen = { sp: exact, ...v };
    }
  }
  if (!chosen) {
    // 优先「有店名且无字标冲突」的铺位（能看到 L3 效果），其次任意有效铺位
    const ordered = [
      ...pool.filter((x) => x.name).sort((a, b) => b.L - a.L),
      ...pool.filter((x) => !x.name).sort((a, b) => b.L - a.L),
    ];
    for (const sp of ordered) {
      const v = isValid(sp);
      if (v) { chosen = { sp, ...v }; break; }
    }
    fallback = !!opts.block;
  }
  if (!chosen) return null;
  const { sp, d, cx, cz } = chosen;
  const skew = d * 0.08;
  // 相机放在本层楼板之上（层高 4m，+6.2 越过楼板与挑板），从外侧斜俯看门脸。
  // 低于此高度时，外墙铺位的相机会被整片 slab 包住，截图变成一整片纯色墙。
  return {
    shop: { floor: sp.floor, id: sp.id, name: sp.name, tier: sp.tier, L: sp.L },
    camera: [cx + sp.fr.ux * skew, sp.y + 6.2, cz + sp.fr.uz * skew],
    target: [sp.fr.mx + sp.fr.nx * 0.35, sp.y + 2.45, sp.fr.mz + sp.fr.nz * 0.35],
    fallback,
  };
}

/* ── 纯数据层 B：单个铺位的全部部件（门禁与浏览器同源） ─────────────── */

/**
 * L2 · 现场门头照片铺位的「嵌入式厚框」。
 *
 * 宿主 planStorefronts.js 的照片对象实测口径：PlaneGeometry(edge.length-0.14, 2.45)，
 * 中心 y = ground+1.35（覆盖 y ∈ [0.125, 2.575]），朝外 d = 0.12，
 * 另有 plan-shop-sign 文字招牌在 ground+2.9。
 * 因此这里**只在照片区域之外**加构件：左右立柱放在面宽外侧、上楣/檐线在
 * y > 2.575、基座/底灯在 y < 0.125，绝不覆盖或共面盖掉现场照片与文字招牌。
 * 形态依据：COACH / ARC'TERYX 现场照的厚石材边框 + 上檐灯 + 筒灯。
 * 不新增招牌板、玻璃、店内贴片 —— 那些会盖住真素材。
 */
export function photoFaceParts(s) {
  const L = s.L;
  const out = [];
  const put = (b, t, d, h, sx, sy, sz) => out.push({ b, t, d, h, sx, sy, sz });
  for (const sign of [-1, 1]) {
    put('stone', sign * (L / 2 + 0.02), 0.30, 1.90, 0.20, 3.72, 0.24);  // 完全在照片外侧
  }
  put('stone', 0, 0.30, 3.30, L + 0.24, 0.22, 0.24);                     // 上楣（照片上方）
  put('stone', 0, 0.30, 0.01, L + 0.20, 0.20, 0.24);                     // 下基座（y<=0.11，完全在照片下方）
  put('glow', 0, 0.40, 3.45, L * 0.96, 0.055, 0.06);                     // 上檐灯线
  put('glow', 0, 0.40, 0.06, L * 0.96, 0.045, 0.06);                     // 底部灯线（y<=0.083）
  put('dark', 0, 0.28, 0.055, L, 0.10, 0.20);                            // 踢脚收口（y<=0.105）
  const lampN = Math.max(2, Math.min(6, Math.floor(L / 2.3)));
  for (let k = 0; k < lampN; k++) {
    put('glowCool', (k / (lampN - 1) - 0.5) * L * 0.86, 0.46, 3.62, 0.16, 0.055, 0.16);
  }
  return out;
}

/**
 * L3 · 品牌字标规划（纯数据）。
 * 只给「names.json 有店名」且「没有现场照片」的铺位上字；名字只取已有数据，
 * 不新造、不进 stores.json、不注册导航节点、不可点击、不弹店卡。
 * 23 条 manifest 的 posVerified=false 启发式落位仍只走照片通道，不升级分级。
 */
export function planSignage(plans, align, photoKeys = new Set(), isPhoto = null) {
  const out = [];
  for (const s of planShopfronts(plans, align)) {
    // 运行时传 isPhoto（按宿主照片对象世界坐标判定），与门脸几何完全同源；
    // 不传时退回静态 photoKeys（门禁的近似口径）。
    const blocked = isPhoto ? isPhoto(s.fr) : photoKeys.has(`${s.floor}:${s.id}`);
    if (!s.name || blocked) continue;
    out.push({ floor: s.floor, id: s.id, name: s.name, tier: s.tier,
      L: s.L, y: s.y, fr: s.fr,
      color: TIERS[s.tier].glow,
      width: Math.min(s.L * 0.58, 7.2), height: 0.56,
    });
  }
  return out;
}

/**
 * 局部坐标：t = 沿门脸横向，d = 沿外法向朝外，h = 相对本层地面标高。
 * 关键层次：店内贴片 d=0.045 最贴墙 → 玻璃 d=0.18 → 竖梃/框 d=0.235
 *           → 招牌带 d=0.26 → 灯线/字板 d=0.345 → 筒灯 d=0.46。
 * 所有 d ≥ 0.02，绝不钻进实心店铺体块内部（会被白墙挡住 / 造成穿模）。
 */
export function planFaceParts(s, opts = {}) {
  if (opts.photo) return photoFaceParts(s);
  const T = TIERS[s.tier];
  const L = s.L;
  const out = [];
  const put = (b, t, d, h, sx, sy, sz) => out.push({ b, t, d, h, sx, sy, sz });

  // ── 公共：店内暖光示意贴片 + 整片门头横带 + 上下灯线 + 基座 + 檐口筒灯
  put('interior', 0, 0.045, 1.66, L * 0.94, 2.62, 1);
  put('panel', 0, 0.26, 3.14, L, T.bandH, 0.16);
  put('glow', 0, 0.345, 3.14 - T.bandH / 2 - 0.035, L * 0.98, 0.055, 0.06);
  put('glowSoft', 0, 0.30, 3.14 + T.bandH / 2 + 0.04, L * 0.96, 0.045, 0.05);
  put('dark', 0, 0.24, 0.15, L, 0.30, 0.20);
  put('floorIn', 0, 0.02, 0.02, L * 0.92, 0.035, 0.55);
  const lampN = Math.max(2, Math.min(6, Math.floor(L / 2.3)));
  for (let k = 0; k < lampN; k++) {
    const t = (k / (lampN - 1) - 0.5) * L * 0.86;
    put('glowCool', t, 0.46, 3.14 + T.bandH / 2 + 0.30, 0.16, 0.055, 0.16);
  }

  const glassH = 2.46, glassY = 1.62;
  const doorW = Math.min(L * T.doorRatio, 2.4);

  if (T.openDoor) {
    // ── 餐饮：深红/深木竖向格栅 + 开放式门洞（不做玻璃门）+ 等候长凳
    const openL = doorW + 0.5;
    const sideLen = (L - openL) / 2;
    const n = Math.max(3, Math.floor(sideLen / 0.26));
    for (const sign of [-1, 1]) {
      for (let k = 0; k <= n; k++) {
        put('grille', sign * (openL / 2 + sideLen * k / n), 0.21, 1.72, 0.055, 3.28, 0.13);
      }
      put('grille', sign * (openL / 2 + sideLen / 2), 0.24, 0.42, sideLen, 0.62, 0.22);
    }
    put('trim', -openL / 2, 0.24, 1.72, 0.10, 3.30, 0.16);
    put('trim', openL / 2, 0.24, 1.72, 0.10, 3.30, 0.16);
    put('trim', 0, 0.24, 3.34, openL + 0.2, 0.11, 0.16);
    put('interior', 0, 0.075, 1.54, openL * 0.96, 2.60, 1);  // 门洞内更亮一层
    put('bench', 0, 0.86, 0.26, Math.min(L * 0.24, 2.6), 0.42, 0.5);
    for (const sign of [-1, 1]) {
      put('glow', sign * (openL / 2 + 0.42), 0.30, 2.58, 0.20, 0.20, 0.07);
    }
  } else {
    // ── 零售/轻奢：落地玻璃分格 + 门扇 + 竖梃 + 把手
    const cols = T.lightMatrix ? 2 : Math.max(2, Math.min(6, Math.floor(L / 1.9)));
    const cell = L / cols;
    for (let k = 0; k < cols; k++) {
      put('glass', (k + 0.5 - cols / 2) * cell, 0.18, glassY, cell - 0.07, glassH, 0.055);
    }
    for (let k = 0; k <= cols; k++) {
      put('trim', (k - cols / 2) * cell, 0.235, glassY, 0.055, glassH + 0.06, 0.10);
    }
    const doorT = T.thickFrame ? 0 : (cols % 2 ? 0 : cell / 2);
    for (const sign of [-1, 1]) {
      put('glass', doorT + sign * doorW / 4, 0.235, 1.48, doorW / 2 - 0.05, 2.34, 0.07);
      put('handle', doorT + sign * 0.10, 0.30, 1.34, 0.045, 0.62, 0.045);
    }
    put('trim', doorT, 0.27, 2.68, doorW + 0.10, 0.09, 0.13);
    put('trim', doorT - doorW / 2, 0.27, 1.48, 0.07, 2.42, 0.13);
    put('trim', doorT + doorW / 2, 0.27, 1.48, 0.07, 2.42, 0.13);
  }

  if (T.thickFrame) {
    // ── 1F 轻奢：厚石材边框 + 上下发光方格灯箱矩阵（COACH / 现场照特征）
    for (const sign of [-1, 1]) put('stone', sign * (L / 2 - 0.20), 0.30, 1.80, 0.42, 3.62, 0.34);
    put('stone', 0, 0.30, 3.62, L, 0.30, 0.34);
    put('stone', 0, 0.30, 0.16, L, 0.30, 0.34);
    const cells = Math.max(4, Math.min(12, Math.floor(L / 0.62)));
    const cw = L / cells;
    for (let k = 0; k < cells; k++) {
      const t = (k + 0.5 - cells / 2) * cw;
      put('glow', t, 0.485, 3.62, cw - 0.07, 0.20, 0.075);
      put('glow', t, 0.485, 0.16, cw - 0.07, 0.20, 0.075);
    }
  }
  // 招牌板中央留一块无字发光底板（PR2 在此加字标，L1 保持无字）
  if (T.lightMatrix) put('panel', 0, 0.355, 3.14, Math.min(L * 0.44, 6.2), T.bandH * 0.86, 0.09);
  else if (!T.openDoor) put('panel', 0, 0.355, 3.14, Math.min(L * 0.52, 7.0), T.bandH * 0.72, 0.08);

  return out;
}

/** 局部 → 世界（浏览器层与门禁共用公式）。 */
export function facePartWorld(fr, y, p) {
  return [fr.mx + fr.ux * p.t + fr.nx * p.d,
          y + p.h,
          fr.mz + fr.uz * p.t + fr.nz * p.d];
}

/* ── 浏览器几何层 ───────────────────────────────────────────────────── */

/** 店内「暖光 + 陈列剪影」程序化贴片：仓库无店内照，只做形态示意，不含任何文字/品牌。 */
function interiorCanvas(kind) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 320;
  const g = c.getContext('2d');
  const palettes = {
    luxury:  ['#fff8ec', '#e9d8b8', '#322c26'],
    fashion: ['#fbf3e4', '#e2cdaa', '#4a4038'],
    digital: ['#f2f7fc', '#cdd9e4', '#44505c'],
    dining:  ['#3a1f14', '#7a4526', '#1a0f0a'],
  };
  const [top, mid, dark] = palettes[kind] || palettes.fashion;
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, top); grad.addColorStop(0.55, mid); grad.addColorStop(1, dark);
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  for (let x = 24; x < c.width; x += 64) {
    const r = g.createRadialGradient(x, 14, 2, x, 14, 46);
    r.addColorStop(0, 'rgba(255,248,224,0.75)');
    r.addColorStop(1, 'rgba(255,248,224,0)');
    g.fillStyle = r; g.fillRect(x - 46, 0, 92, 62);
  }
  g.save();
  g.globalAlpha = kind === 'dining' ? 0.62 : 0.50;
  g.fillStyle = dark; g.strokeStyle = dark; g.lineWidth = 3;
  if (kind === 'dining') {
    for (let i = 0; i < 3; i++) {
      const cx = 90 + i * 165, cy = 210 + (i % 2) * 18;
      g.beginPath(); g.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(cx - 5, cy, 10, 70);
      g.fillRect(cx - 46, cy - 48, 18, 48);
      g.fillRect(cx + 28, cy - 48, 18, 48);
    }
    for (let i = 0; i < 3; i++) {
      const x = 88 + i * 165;
      g.beginPath(); g.arc(x, 96, 15, 0, Math.PI * 2); g.fill();
      g.fillRect(x - 1, 20, 2, 62);
    }
  } else if (kind === 'digital') {
    for (let i = 0; i < 4; i++) {
      const x = 46 + i * 118;
      g.fillRect(x, 150, 84, 12);
      g.fillRect(x + 16, 96, 52, 52);
      g.fillRect(x + 34, 162, 16, 88);
    }
  } else {
    for (let row = 0; row < 3; row++) {
      const y = 118 + row * 54;
      g.fillRect(28, y, c.width - 56, 7);
      for (let x = 44; x < c.width - 30; x += 56) g.fillRect(x, y - 26, 22, 24);
    }
    g.beginPath(); g.moveTo(40, 96); g.lineTo(c.width - 40, 96); g.stroke();
    for (let x = 60; x < c.width - 40; x += 48) {
      g.beginPath(); g.moveTo(x, 96); g.lineTo(x, 116);
      g.lineTo(x - 9, 126); g.moveTo(x, 116); g.lineTo(x + 9, 126); g.stroke();
    }
    g.fillRect(60, 262, 70, 44); g.fillRect(150, 270, 46, 36); g.fillRect(320, 264, 84, 42);
  }
  g.restore();
  const fade = g.createLinearGradient(0, 210, 0, c.height);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = fade; g.fillRect(0, 210, c.width, c.height - 210);
  return c;
}

function signageCanvas(THREE, name, tier, color) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const hex = '#' + color.toString(16).padStart(6, '0');
  const label = { luxury: 'INTERNATIONAL BEAUTY · L1', fashion: 'FASHION & LIFESTYLE',
    digital: 'TECH & LIVING', dining: 'DINING · ZHENGHONG CITY' }[tier] || '';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // 发光晕：多层模糊叠加，模拟现场招牌的背光字
  g.font = '600 64px "WenQuanYi Micro Hei", "PingFang SC", "Microsoft YaHei", sans-serif';
  g.shadowColor = hex; g.shadowBlur = 26; g.fillStyle = hex;
  g.fillText(name, c.width / 2, 54);
  g.shadowBlur = 12; g.fillText(name, c.width / 2, 54);
  g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fillText(name, c.width / 2, 54);
  g.font = '400 20px "Helvetica Neue", Arial, sans-serif';
  g.fillStyle = 'rgba(235,225,205,0.72)';
  g.fillText(label, c.width / 2, 104);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMaterials(THREE) {
  const std = (color, rough, metal, extra = {}) => new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: metal, ...extra,
  });
  const glow = (color, intensity = 0.9) => std(0x111214, 0.5, 0.05, {
    emissive: new THREE.Color(color), emissiveIntensity: intensity,
  });
  const interior = {};
  for (const k of ['luxury','fashion','digital','dining']) {
    const tex = new THREE.CanvasTexture(interiorCanvas(k));
    tex.colorSpace = THREE.SRGBColorSpace;
    interior[k] = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: true });
  }
  return {
    stone: std(0xe9e3d8, 0.72, 0.04),
    trim: std(0x3a3d42, 0.34, 0.72),
    dark: std(0x1c1e22, 0.56, 0.18),
    glass: std(0x9fb8c2, 0.12, 0.06, {
      transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide,
    }),
    glowSoft: glow(0xffe6b8, 0.75),
    glowCool: glow(0xeaf2ff, 0.70),
    handle: std(0xb9a887, 0.28, 0.82),
    bench: std(0x7a4a2c, 0.66, 0.05),
    floorIn: std(0xd9cdb8, 0.78, 0.03),
    interior,
  };
}

/**
 * 生成 L1 精细门脸。只把 planFaceParts 的同一份部件表合批成 THREE 几何。
 * @returns {{root, stats, shopInfo}}
 */
export function buildRealisticShopfronts(THREE, M, plans, align, model) {
  const shops = planShopfronts(plans, align);

  // 与 details.js 同一套 photo 跳过逻辑：按宿主对象的世界坐标精确匹配。
  const photoPts = [];
  const photoKeys = new Set();
  if (model?.group) {
    model.group.updateWorldMatrix(true, true);
    const v = new THREE.Vector3();
    model.group.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const k = o.userData?.kind;
      if (k === 'plan-storefront-photo' || k === 'plan-f8-storefront-photo') {
        o.getWorldPosition(v);
        photoPts.push([v.x, v.z]);
        if (o.userData?.floor && o.userData?.blockId) {
          photoKeys.add(`${o.userData.floor}:${o.userData.blockId}`);
        }
      }
    });
  }
  const hasPhoto = (fr) => photoPts.some(([x, z]) => Math.hypot(x - fr.mx, z - fr.mz) < 2.2);
  // 字标规划用运行时真实的照片铺位集合，与浏览器同源，不靠静态 manifest 近似。
  const allSignage = planSignage(plans, align, photoKeys, hasPhoto);

  const MAT = makeMaterials(THREE);
  const panelMat = {};
  for (const [key, t] of Object.entries(TIERS)) {
    panelMat[key] = new THREE.MeshStandardMaterial({
      color: t.panel, roughness: 0.46, metalness: 0.10,
      emissive: new THREE.Color(t.panel), emissiveIntensity: 0.06,
    });
    panelMat[key + '_grille'] = new THREE.MeshStandardMaterial({ color: t.trim, roughness: 0.58, metalness: 0.22 });
    panelMat[key + '_glow'] = new THREE.MeshStandardMaterial({
      color: 0x141517, roughness: 0.5, metalness: 0.05,
      emissive: new THREE.Color(t.glow), emissiveIntensity: 0.85,
    });
  }

  const root = new THREE.Group(); root.name = 'SHOPFRONT_REALISM';
  const stats = { floors: {}, total: 0, skippedPhoto: 0, byTier: {}, instances: 0 };
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const PLANE = new THREE.PlaneGeometry(1, 1);

  const inst = (group, geo, mat, list, name) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const o = new THREE.Object3D();
    list.forEach((t, i) => {
      o.position.set(t.p[0], t.p[1], t.p[2]);
      o.scale.set(t.s[0], t.s[1], t.s[2]);
      o.rotation.set(0, t.ry || 0, 0);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.name = name; m.userData.group = 'shopfront-realism';
    group.add(m); stats.instances += list.length;
  };

  for (const floor of ['f1','f2','f3','f4','f5','f6','f7','f8']) {
    const list = shops.filter((s) => s.floor === floor);
    const tier = TIER_BY_FLOOR[floor];
    const fg = new THREE.Group();
    fg.name = 'SHOPFACE/' + floor;
    fg.userData.floor = floor;              // setDetailFloor 只认直接子级的 floor
    fg.userData.tier = tier;

    const B = Object.fromEntries(BUCKETS.map((k) => [k, []]));
    const signage = allSignage.filter((x) => x.floor === floor);
    const signageIds = new Set(signage.map((x) => x.id));
    for (const s of list) {
      const isPhoto = hasPhoto(s.fr);
      if (isPhoto) stats.skippedPhoto++;
      // L2：照片铺位只加「嵌入式厚框」，不跳过；L1：无照片铺位走完整四档模板。
      for (const p of planFaceParts(s, { photo: isPhoto })) {
        B[p.b].push({ p: facePartWorld(s.fr, s.y, p), s: [p.sx, p.sy, p.sz], ry: s.fr.ry });
      }
      stats.total++;
      stats.byTier[tier] = (stats.byTier[tier] || 0) + 1;
      stats.triState = stats.triState || { photo: 0, named: 0, plain: 0 };
      stats.triState[isPhoto ? 'photo' : (signageIds.has(s.id) ? 'named' : 'plain')]++;
    }

    inst(fg, BOX, MAT.dark, B.dark, 'FACE/BASE');
    inst(fg, BOX, MAT.stone, B.stone, 'FACE/STONE_FRAME');
    inst(fg, BOX, panelMat[tier], B.panel, 'FACE/BAND');
    inst(fg, BOX, panelMat[tier + '_grille'], B.grille, 'FACE/GRILLE');
    inst(fg, BOX, MAT.trim, B.trim, 'FACE/TRIM');
    inst(fg, BOX, MAT.glass, B.glass, 'FACE/GLASS');
    inst(fg, BOX, panelMat[tier + '_glow'], B.glow, 'FACE/GLOW');
    inst(fg, BOX, MAT.glowSoft, B.glowSoft, 'FACE/GLOW_SOFT');
    inst(fg, BOX, MAT.glowCool, B.glowCool, 'FACE/DOWNLIGHT');
    inst(fg, BOX, MAT.handle, B.handle, 'FACE/HANDLE');
    inst(fg, BOX, MAT.bench, B.bench, 'FACE/BENCH');
    inst(fg, BOX, MAT.floorIn, B.floorIn, 'FACE/FLOOR_IN');
    inst(fg, PLANE, MAT.interior[TIERS[tier].interior], B.interior, 'FACE/INTERIOR_GLOW');

    // L3 字标：每个名字一张小 canvas，同层挂在 SHOPFACE/fN 下，随 setFloor 显隐。
    // 不进 stores.json、不可点击、不弹店卡；只是招牌板上的发光字。
    for (const s of signage) {
      const tex = signageCanvas(THREE, s.name, s.tier, TIERS[s.tier].glow);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false, toneMapped: false,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.width, s.height), mat);
      m.position.set(s.fr.mx + s.fr.nx * 0.42, s.y + 3.14, s.fr.mz + s.fr.nz * 0.42);
      m.rotation.y = s.fr.ry;
      m.name = 'FACE/SIGN/' + s.id;
      m.userData = { group: 'shopfront-signage', floor, name: s.name,
        source: 'names.json', verified: false, navigable: false };
      fg.add(m);
      stats.signage = (stats.signage || 0) + 1;
    }

    stats.floors[floor] = { shops: list.length, tier,
      instances: BUCKETS.reduce((n, k) => n + B[k].length, 0) };
    root.add(fg);
  }

  root.userData.stats = stats;
  return { root, stats, shopInfo: { total: stats.total, photoSkipped: stats.skippedPhoto } };
}
