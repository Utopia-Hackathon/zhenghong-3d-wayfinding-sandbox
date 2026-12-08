# 室内层原生融合 · 修复证据 v4（12-08 终版）

> 对应 `docs/DECISIONS.md` 的 **D-融合**（方案 C）与 **D-融合 / v4 精修**。
> 修复前的问题定位见仓库外排查产物 `建模冲突排查清单.md` / `建模冲突_问题定位板.png`。
> 环境：headless Chromium + SwiftShader 软渲染，**截图用于定位与回归对比，不替代目标 GPU 目视验收**。

## v3 → v4

| v3（中心点裁切） | v4（质量最优化） |
| --- | --- |
| 面片中心点判定，边缘擦入抓不到 | **面片 XZ 投影与 unit 多边形精确相交**（边相交 + 双向点包含），多检出 86 处 |
| 裁掉嵌实体面片 → 贯通件断续碎片 | **逐层真实中庭洞口等比重定位**，等比不变形、组内与组间拓扑完整保留 |
| 保留 744 面片 | **保留 994 面片**，门禁验证 994/994 落在宿主开洞空区 / 屋顶之上 |
| 浏览器 667 / 门禁 994 口径不一致 | 新增同源 `hostContextFromModel(model)`，**两侧读数一致** |
| 三套透明面各自排序 | `renderLayers.js` 统一层级（玻璃 10 / 线 20 / 发光 30，透明不写深度） |
| `?vis=high` 只摘 SITE | 按 `visualUpgrade` 标记精确摘重复补光与灯带，天空 / 地面各留一套 |
| 现场照铺位仍叠程序化门脸 | 按 29 张照片世界坐标跳过 32 个铺位（`photoSkipped=32`） |
| 总览俯视只看到 8F 顶层 | 展示态自动切**中庭俯视机位**，另提供 `?scview=lookup` 仰视取证 |
| 穹顶不透明挡住中庭 | 展示态玻璃壳高透至 0.14，`detach()` 精确还原 |

## 对照速览（修复前 → 终版）

| 修复前 | 终版 |
| --- | --- |
| `?scinterior=1` 开关开了等于没开（屋顶压住构件） | 自动进中庭机位，内部可见（`a02`） |
| 揭顶后塔楼亮窗悬空成飘窗格阵列 | 只掀屋顶盖板，四墙 / 双塔体量保留（`a06`） |
| 夜景里冒出白天色构件 + 屋顶白色斜条 | `night` 透传，采光顶抬到 y=32.78（屋顶 32.06） |
| `?sc0=1` 灰模上叠亮色室内构件 | `sc0` 与室内层互斥（`a05`） |
| 嵌实体 / 楼外 / 跨层面片 | 精确相交门禁全部归零 |
| 现场门头照片被程序化灯箱盖住 | 照片铺位跳过程序化门脸 |

## 文件

| 文件 | 状态 | 运行时关键读数 |
| --- | --- | --- |
| `a01_default.png` | 默认（无参数） | `zhGroups=0` `roofVisible=true` `groundCount=1` `skyCount=1` — **零回归基线** |
| `a02_interior_nocut.png` | `?scinterior=1` | 自动 inside 机位；`kept=994` `interiorVisible=112` `domeOpacity=0.14` |
| `a03_interior_f7.png` | `?scinterior=1&scfloor=f7` | `floor=f7` `interiorVisible=10` — 单层联动 |
| `a04_night_interior.png` | `?scnight=1&scinterior=1&scview=atrium` | 夜景色板统一，无白天色自发光构件 |
| `a05_sc0_interior.png` | `?sc0=1&scinterior=1` | `zhGroups=0` `showcaseRoots=0` `roofVisible=true` |
| `a06_xray_all.png` | `?scinterior=all&scxray=1&scview=atrium` | `zhGroups=2` `interiorVisible=144` `roofVisible=false` |
| `a07_interior_f4.png` | `?scinterior=1&scfloor=f4` | `floor=f4` `interiorVisible=16` |
| `a08_vis_high.png` | `?vis=high` | `visHighObjects=3` `groundCount=1` `skyCount=1`（无双地面 / 双天空 / 过曝） |
| `a09_vis_interior.png` | `?vis=high&scinterior=all&scxray=1&scview=atrium` | 共存态，双塔体量保留、亮窗有依托 |
| `a10_lookup.png` | `?scinterior=all&scxray=1&scview=lookup` | 中庭底部仰视：玻璃栏板 / 金色扶手 / 跨层连桥 |
| `comparison.png` | v3 四宫格对比板（历史） | — |
| `comparison-v4.png` | **v4 六宫格终版对比板** | — |
| `runtime-report.json` | 10 个状态完整读数 | `document.body.dataset` + 场景对象显隐 + 渲染层级分布 |

> `massingVisible` / `facadeVisible` 在探针里为 `null`：探针只在 `model.shell.children` 里按
> `userData.kind` 查找，这两个对象实际挂在 `model.group` 下。**不是缺失**，`a06` / `a09`
> 里完整的蓝玻璃双塔即为直接目视证据。

## 门禁读数

`node scripts/check-interior-overlap.mjs`（纯 Node，复现 `plan.json` + `CALIBRATION`；精确多边形相交 + 逐层空区重定位）：

```
[FLOORS] 原始 faces=1419  嵌实体=389 楼外=4  跨层=0  示意招牌=368
         融合 faces=994   嵌实体=0  楼外=0  跨层=0  示意招牌=0
         落入宿主开洞空区 / 屋顶之上 994/994
         采光顶最低 y=32.78（屋顶 32.06），中心落在 8F 主中庭内
[B1]     原始 faces=534   楼外=13  B1穿1F=15  示意招牌=64
         融合 faces=442   全部归零（B1 无宿主平面，不做空区映射）
[OK] 精确相交判定无穿模 / 无越界 / 无双套门头 / 全部落在空区 / 采光顶在屋顶之上
```

浏览器侧 `document.body.dataset.interiorFit` 与门禁**完全同源**：`kept=994 / solid=57 / outside=0 / relocated=1419`，B1 `kept=442`。
（`solid=57` 是重定位前仍需剔除的面片，重定位后精确相交判定为 0。）

## 工程验证

- `node --test src/plan*.test.mjs src/crowdMatchingGeometry.test.mjs` → **47 pass / 0 fail**
- `node scripts/check-engine-contract.mjs --require` → **PASS 20 / FAIL 0 / WARN 0 / SKIP 0**
- `node scripts/check-assets.mjs` / `check-stores.mjs` → `[OK]`
- `npm run build` → 退出 0，含 `build-single-file.mjs`，单文件 4.4 MB，`file://` 可打开
- 10 个状态均无未捕获异常（修复中途的 `ReferenceError: model is not defined` 已定位并修复后重跑）
- 渲染层级分布含 `-1000 / 0 / 10 / 20 / 30`（宿主自有 `7` 保留）；展示态 `layered=112/144`、`softened=3`
- 现场门头照片 29 张，`photoSkipped=32` 个铺位；`shopfrontInstances=1153`

## 新增的可选视角（工程化 / 商业化）

| 参数 | 机位 |
| --- | --- |
| `?scview=inside` | 主中庭洞口上方俯视，按 8F 真实中庭 bbox 计算，看逐层回廊 / 连桥 / 飞天梯 / 采光顶 |
| `?scview=lookup` | 中庭底部仰视穹顶与玻璃栏板 |
| `?scview=atrium` | 总览拉近（原有），看屋顶与穹顶整体 |
| `?scview=all` | `frameAll()` 总览（原有） |

室内展示态开启且未指定视角时**自动采用 inside**，让开关真的「展示内部」；默认态与 `?scfloor` 单层态机位不变。

## 边界

- 默认态几何与画面**零改动**，A13-1 / A13-2 / A13-5 不受影响；`?scinterior` 开启态才掀屋顶。
- 室内层仍是公开资料**示意还原、非测绘精度**，不写 `stores.json`、不注册导航节点、不用于导览判定 / 疏散 / 工程判断。
- `docs/ACCEPTANCE.md` 任何 A 行状态未改；目标 GPU 复跑项见 `docs/ACCEPTANCE_RECHECK_1207.md` §六（G-1~G-12），**判定列由 owner 填写**。软渲染 1–2fps 的读数不能回填为验收结果。
- `docs/evidence/demo-1207/` 的演示片拍于本次修复之前，其中飘窗格与白色斜条是当时的已知缺陷、已在其 README 标为历史画面；重拍另排。
- `docs/AI_USAGE.md` 登记、合规勾选、四人手签、联系电话不代填不代签。
