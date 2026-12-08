# 商业门脸精细化终版 · 运行时读数（2026-12-09）

> headless Chromium + SwiftShader 软渲染，单文件 `file://` 加载。
> 软渲染只作定位与回归对比，**不替代目标 GPU 的目视验收**；`ACCEPTANCE.md` 判定列由 owner 填写。

| 状态 | 楼层 | 精细化层 | 字标 | 三态（照/名/无） | 实例 |
|---|---|---|---|---|---|
| `y_default` | all | True | 24 | 32/24/93 | 3821 |
| `y_shop_f8` | f8 | True | 24 | 32/24/93 | 3821 |
| `y_shop_f2` | f2 | True | 24 | 32/24/93 | 3821 |
| `y_shop_f1` | f1 | True | 24 | 32/24/93 | 3821 |
| `y_photo_f8` | f8 | True | 24 | 32/24/93 | 3821 |
| `y_photo_off` | f8 | False | — | —/—/— | — |

## 门禁（纯 Node，与浏览器同源）

```
node scripts/check-shopfront-realism.mjs
  149 铺位 / 4385 部件（L1 模板）；照片框 298 候选全部收紧到安全标高
  业态分档正确 / 部件 d∈[0.02,1.0] 不钻实体 / 不越面宽 / 不越轮廓
  照片框不盖真素材 / L3 字标 23 个全部来自 names.json 白名单
  8/8 层 ?scview=shop 机位有效（相机不卡进实体 / 不越楼体 bbox）

node scripts/check-interior-overlap.mjs   → 988/988 落在空区，冲突全 0
node scripts/check-atrium-escalators.mjs → 11 组示意扶梯全在真实开洞内
单测 47/47 · 引擎契约 20/0 · assets/stores [OK] · npm run build 退出 0
```

## 三态清单（运行时）

- **32 个现场照铺位**：只加「照片之外」的厚石材框 + 檐线 + 筒灯 + 基座，照片与宿主文字招牌原样保留；23 条 `posVerified=false` 不升级分级。
- **24 个有店名无照铺位**：四档模板 + 发光字字标，名字只取 `names.json`，`navigable:false` / `verified:false` / 不可点击 / 不弹店卡。
- **93 个无依据铺位**：只做无字门脸，不编品牌（D011 §4 / BACKDROP_BRANDS 白名单）。

## 取证机位边界

- `?scview=shop` 默认机位（不指定 block）效果最佳：按真实 frontage 面宽自适应距离，相机置于本层楼板之上斜俯，视线不卡进实体。
- `?scshopblock=b011` 这类**外墙铺位**：斜俯机位会看到楼板顶面与周边铺位，无法正对该门脸——这是取证机位的几何限制，不是模型缺陷；模型本身在默认机位与 F2 现场照铺位均已核对。
- `?scshop0=1` 同机位 A/B 回退到 v4 统一小盒子门脸；`?sc0=1` 整体回退原始观感。

## 真实性红线

- 不写 `data/stores.json` / `NAVIGATION.json`、不改 `verified` 三级（161 条仍 10 `public` / 151 `unverified`）、不注册导航节点。
- 店内贴片是 Canvas 程序化「暖光 + 陈列剪影」示意（仓库无店内照），不含任何文字/品牌/logo。
- 示意扶梯与室内层仍非测绘精度；默认态零改动，A13 屋顶全覆盖 / 四面墙闭合口径不受影响。
- `docs/ACCEPTANCE.md` 判定列、`docs/AI_USAGE.md` 登记、合规勾选、四人手签由 owner 填写。

依据与逐图判读见 [`docs/SHOPFRONT-REALISM.md`](../../SHOPFRONT-REALISM.md)。
