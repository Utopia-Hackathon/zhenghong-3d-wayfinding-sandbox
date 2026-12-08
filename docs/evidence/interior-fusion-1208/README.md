# 室内层原生融合 · 修复证据（12-08）

> 对应 `docs/DECISIONS.md` 的 **D-融合**（方案 C）。修复前的问题定位见仓库外排查产物
> `建模冲突排查清单.md` / `建模冲突_问题定位板.png`；本目录只存**修复后**的真实截图与运行时读数。
> 环境：headless Chromium + SwiftShader 软渲染，**截图用于定位与回归对比，不替代目标 GPU 目视验收**。

## 对照速览

| 修复前 | 修复后 |
| --- | --- |
| `?scinterior=1` 开关开了等于没开（屋顶压住 129 构件） | 只掀 `plan-roof`，8F 内部与穹顶可见（`a02`） |
| 揭顶后塔楼亮窗悬空成飘窗格阵列 | 四墙 / facade / massing 保留，亮窗依托完整双塔（`a06`） |
| 夜景里冒出白天色构件 + 屋顶白色斜条 | `night` 透传，采光顶抬到屋面之上（`a04`） |
| `?sc0=1` 灰模上叠亮色室内构件 | `sc0` 与室内层互斥（`a05`） |
| 303 面片嵌进实体店铺体块、13 个在楼外 | 挂载前按宿主真实平面裁切，门禁读数全 0 |

## 文件

| 文件 | 状态 | 运行时关键读数 |
| --- | --- | --- |
| `a01_default.png` | 默认（无参数） | `zhGroups=0` `roofVisible=true` `showcaseRoots=1` — **零回归基线** |
| `a02_interior_nocut.png` | `?scinterior=1` | `roofVisible=false` `zhGroups=1` `interiorVisible=112` |
| `a03_interior_f7.png` | `?scinterior=1&scfloor=f7` | `floor=f7` `towerWinVisible=0` `interiorVisible=10` |
| `a04_night_interior.png` | `?scnight=1&scinterior=1&scview=atrium` | `roofVisible=false` `towerWinVisible=1` |
| `a05_sc0_interior.png` | `?sc0=1&scinterior=1` | `zhGroups=0` `showcaseRoots=0` `roofVisible=true` |
| `a06_xray_all.png` | `?scinterior=all&scxray=1&scview=atrium` | `zhGroups=2` `interiorVisible=144` `roofVisible=false` |
| `a07_interior_f4.png` | `?scinterior=1&scfloor=f4` | `floor=f4` `interiorVisible=16` — 楼层联动 |
| `comparison.png` | 四宫格对比板 | — |
| `runtime-report.json` | 7 个状态完整读数 | `document.body.dataset` + 场景对象显隐 |

> `massingVisible` / `facadeVisible` 在本轮探针里为 `null`：探针只在 `model.shell.children`
> 里按 `userData.kind` 查找，而这两个对象挂在 `model.group` 下。**不是缺失**，截图 `a06`
> 里完整的蓝玻璃双塔即为直接目视证据；后续探针改从 `model.group` 遍历即可。

## 门禁读数

`node scripts/check-interior-overlap.mjs`（纯 Node，复现 `plan.json` + `CALIBRATION`）：

```
[FLOORS] 原始 faces=1419  嵌实体=303 楼外=4  跨层=0  示意招牌=368
         融合 faces=744   嵌实体=0  楼外=0  跨层=0  示意招牌=0
         采光顶最低 y=32.78（屋顶 32.06）
[B1]     原始 faces=534   楼外=13  B1穿1F=15  示意招牌=64
         融合 faces=442   全部归零
[OK] 室内层与宿主平面无穿模 / 无越界 / 无双套门头 / 采光顶在屋顶之上
```

浏览器侧 `document.body.dataset.interiorFit` 读数 `kept=747`，与 Node 门禁的 744 差 3 个面片：
浏览器用 `model.floors` 的真实 `units`（含 `names.json` 修正的 void→unit），门禁用 `plan.json`
原始 `kind` 复现，属于**口径差异**，两侧冲突项均为 0。

## 工程验证

- `node --test src/plan*.test.mjs src/crowdMatchingGeometry.test.mjs` → **47 pass / 0 fail**
- `node scripts/check-engine-contract.mjs --require` → **PASS 20 / FAIL 0 / WARN 0 / SKIP 0**
- `node scripts/check-assets.mjs` / `check-stores.mjs` → `[OK]`
- `npm run build` → 退出 0，含 `build-single-file.mjs`，单文件 4.4 MB
- 7 个状态均无未捕获异常（修复中途曾出现 `ReferenceError: model is not defined`，已定位并修复后重跑）

## 边界

- 默认态几何与画面**零改动**，A13-1 / A13-2 / A13-5 不受影响；`?scinterior` 开启态才掀屋顶。
- 室内层仍是公开资料**示意还原、非测绘精度**，不写 `stores.json`、不注册导航节点、不用于导览判定 / 疏散 / 工程判断。
- `docs/ACCEPTANCE.md` 任何 A 行状态未改；目标 GPU 上的复跑项见 `docs/ACCEPTANCE_RECHECK_1207.md` §六，**判定列由 owner 填写**。
- `docs/evidence/demo-1207/` 的演示片拍于本次修复之前，其中飘窗格与白色斜条是当时的已知缺陷、已在其 README 标为历史画面；重拍另排。
