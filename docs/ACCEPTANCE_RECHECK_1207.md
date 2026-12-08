# #192 / #194 / #195 合并后 · 验收复跑清单

> **状态：待 owner 判定。本文件不是结果记录，不修改 `docs/ACCEPTANCE.md` 任何 A 行状态。**
> 唯一结果记录仍是 [`ACCEPTANCE.md`](ACCEPTANCE.md)；命令通过 ≠ 验收通过，边界见 [`EVIDENCE_INDEX.md`](EVIDENCE_INDEX.md)。
> CI 四项全绿 ≠ 验收绿：CI 只跑 assets / build / data / engine 四个工程门禁，不含 GPU 目视判据。

## 一、基线与变更面

- 基线：`main` @ `495fbfc`（PR #195 squash 合并，2026-12-06 20:14 UTC）
- CI @ 该提交：assets / build / data / engine **四项 success**
- 本轮落在 main 的三处变化：

| PR | 变化 | 对默认态的影响 |
| --- | --- | --- |
| #192 | 呈现层默认全覆盖：PBR 材质、环境反射、渐变天空与雾、程序化细节几何、昼夜双模式 | **默认态画面整体改变**，几何布局与数据文件不动 |
| #194 | 新增「跨层找店匹配演示」面板与按钮 | 新增 UI，可能与看板/搜索面板同屏 |
| #195 | 可选室内空间扩展层 | **默认不加载**；`?scinterior=1 / all` 才出现，不改 `plan.json` / `stores.json` / 导航节点 / 渲染循环 |

- 未改动：排队推演引擎、指标口径、点位数据、导览路径算法、外壳闭合逻辑。

## 二、需在目标设备复跑的判据

判定列**全部留空**，由 owner 按 `ACCEPTANCE.md` 现行口径填写；本清单只登记"哪些项因本次改动需要重看、怎么重看"。

| 判据 | 为什么受影响 | 复跑入口 | 判定 |
| --- | --- | --- | --- |
| A01 / F01-01 三维场景可浏览、可切层 | 呈现层替换材质并新增程序化细节几何，默认观感整体改变 | 目视 F6/F7/F8 切层与总览，确认无穿模 / 错层 / 丢材质 | 待 owner 复跑 |
| A02 搜索店铺名并高亮 | 逻辑未改，但相机与材质表现变化 | 搜「火锅」→ 点结果 → 相机跳到门口 | 待 owner 复跑 |
| A03 导览路径与双视角 | 新增亮窗、灯箱、灯带可能影响通道辨识 | 总览 ↔ 第一人称、扶梯跨层导航、回正机位 | 待 owner 复跑 |
| A04–A06 跳号 / 回捞 / 流失事件 `reason` | 引擎未改；#194 新面板需确认不遮挡事件流 | 拖「增加座位」、点「释放空桌」、逐条看 `reason` | 待 owner 复跑 |
| A07 指标看板（公式 / n / 删失 / 模拟数据标识） | 引擎未改；叠加呈现层后需确认卡片与数值仍清晰可读 | `node scripts/check-dashboard-engine.mjs --strict` + 目视指标卡 | 待 owner 复跑 |
| A10 门店可辨识与落位 | 呈现层新增门脸与品牌灯箱，须确认现场门头照片（#190）未被覆盖 | 目视 F6 / F7 / F8 门脸 | 待 owner 复跑 |
| A11 范围边界表达 | 室内扩展默认关，不应让 1–5F / B1 出现可进入内部 | 默认态点 1–5F 楼层按钮，确认仅外壳 | 待 owner 复跑 |
| A13-2 屋顶全覆盖 | `?scxray=1` 会裁掉屋顶，但默认关闭；需确认默认态屋面仍覆盖全轮廓 | 俯视截图（`scripts/capture-a13-views.mjs`） | 待 owner 复跑 |
| A13-5 1–5F 背景铺位合规 | 呈现层细节几何不得给 1–5F 加店卡或导航触发 | 点 1F 铺位；探针读 `storeIdMeshesByFloor` | 待 owner 复跑 |
| A13-4 入口可进 | **历史遗留，本次未修**：`transport.entrance` 为 null（见 Issue #142） | `check-a13-ride` 系列 | **仍 SKIP / 缺证据** |
| #19 帧率判据 ≥30fps | 呈现层 IBL + 人群演示增加绘制开销 | 真 GPU、1440×900 实测（软渲染读数不可替独显背书） | 待 owner 复跑 |
| 单文件离线可运行 | 呈现层与室内扩展都要进 IIFE 单文件 | 双击 `dist/新建模-单文件.html`，测默认态与 `?scinterior=all` | 本地软渲染已验证，真机待复跑 |

其余判据（A08 / A09 / A12、A13-1 / A13-3 等）本次未涉及改动，仍按 `ACCEPTANCE.md` 现行记录执行，本清单不新增通过行。

## 三、本地已观察读数（**仅记录，不作判定**）

环境：Node 24.21.0 / headless Chromium + SwiftShader **软渲染** / 1600×900 视口 / `file://` 单文件。
该环境约 1–2fps，**不是 `ACCEPTANCE.md` 要求的浏览器 + 生产构建 + 目标 GPU 层级**，以下读数不得回填为验收结果。

| 项目 | 本地观察 |
| --- | --- |
| `npm run build` | 退出 0，含 `build-single-file.mjs`；产物单文件约 4.4 MB |
| `?scinterior=all`（离线单文件） | `data-interior-visible=164`（112 mesh + 52 lines，`b1=true`） |
| 切到 F7 | `data-interior-visible=12`，构件随楼层显隐、不跨层悬空 |
| 默认态（无参数） | 无 `data-interior-*` 标记，作品范围未变 |
| 看板滑块 0→2→5 | 三帧画面确有变化（相邻帧差异像素 1,997 / 10,463） |
| 释放空桌 | 事件流区域变化 51,796 像素，说明点击后状态真的变了（非重复帧） |
| 无 `vite-error-overlay` | 上述状态均未出现未捕获异常 |

## 四、复跑命令

```sh
npm ci
npm run build
node scripts/check-assets.mjs
node scripts/check-stores.mjs
node scripts/check-engine-contract.mjs --require
node --test src/plan*.test.mjs src/crowdMatchingGeometry.test.mjs src/engine/__tests__/*.test.mjs
# 浏览器层（需在带 GPU 的机器上先起带调试端口的 Chrome）：
node scripts/check-acceptance-cdp.mjs --port 9222
```

演示片与关键帧见 [`docs/evidence/demo-1207/`](evidence/demo-1207/)；片中每个功能镜头都是真实点击后的 UI 截图，但**演示片不是验收证据**，不能替代上述复跑。

## 五、本次明确未做

- 未回填 `ACCEPTANCE.md` v0.5.3 之后的任何判定；A13-4 仍缺证据
- 未修 Issue #142（entrance 与几何门脸不符）、#148（1–5F 贴图管线）、#36（台账独立复核）
- 未在目标 GPU 上实测帧率与目视判据
- 未填仓库首页 `DEMO_URL`（公网演示链接由负责人持有）
- 未改 `docs/AI_USAGE.md`：#192 / #195 的 AI 使用登记、合规第 2 / 3 条勾选、四人手签、联系电话等，**由队长本人决定并填写，AI 不代填不代签**

---

## 六、v2「原生融合」补充（12-08，待 owner 判定）

> 本节只登记**新增的复跑项与门禁读数**，不改变上文任何判定列，也不改写 `ACCEPTANCE.md`。

`docs/DECISIONS.md` 的 D-融合 记录了室内扩展层与宿主精模的空间归属裁决（方案 C）。对应新增一项自动门禁与一组回归判据：

| 新增复跑项 | 命令 / 状态 | 期望 | 判定 |
| --- | --- | --- | --- |
| G-1 几何融合门禁 | `node scripts/check-interior-overlap.mjs` | 嵌实体 / 楼外 / 跨层 / 双套门头 / B1 穿 1F 全为 0；采光顶最低点高于屋顶 | 待 owner 复跑 |
| G-2 默认态零回归 | 无 URL 参数 | `roofVisible=true`、无 `ZH_INT_EXT`、A13-1 四方位闭合、A13-2 屋面全覆盖 | 待 owner 复跑 |
| G-3 展示态可见性 | `?scinterior=1` | 只掀 `plan-roof`，`facade / massing` 仍可见，塔楼亮窗有依托、不悬空 | 待 owner 复跑 |
| G-4 夜景一致 | `?scnight=1&scinterior=1` | 室内层取 night 色板，无白天色自发光构件 | 待 owner 复跑 |
| G-5 灰模互斥 | `?sc0=1&scinterior=1` | `zhGroups=0`，灰模上不叠亮色构件 | 待 owner 复跑 |
| G-6 单层联动 | `?scinterior=1&scfloor=f4` | 两层显隐由 `setFloor()` 单一派发，无跨层悬空 | 待 owner 复跑 |
| G-7 工程门禁 | CI 四 job + `npm run build` + 单文件 `file://` | 全绿、退出 0 | 待 owner 复跑 |
| G-8 v4 几何门禁 | `node scripts/check-interior-overlap.mjs` | 精确相交判据下嵌实体 / 楼外 / 跨层 / 双套门头 / B1 穿 1F 全 0；落入空区 100% | 待 owner 复跑 |
| G-9 v4 口径一致 | 浏览器 `interiorFit` vs Node 门禁 | `kept` / `solid` / `outside` 三值一致 | 待 owner 复跑 |
| G-10 v4 共存 | `?vis=high` / `?vis=high&scinterior=all` | 天空 1 套、地面 1 套、无过曝、无双灯带 | 待 owner 复跑 |
| G-11 v4 门头照片 | 1–5F / F8 现场照铺位 | 现场照清晰可见、无程序化门脸叠加闪烁 | 待 owner 复跑 |
| G-12 v4 透明排序 | 目标 GPU 旋转 / 切层 | 中庭玻璃无闪烁、无忽隐忽现、穹顶高透可看进中庭 | 待 owner 复跑 |
| G-13 v4 展示机位 | `?scinterior=1` / `?scview=inside` / `?scview=lookup` | 机位按真实中庭计算、能看清逐层回廊与连桥；默认态与 `?scfloor` 单层态机位不变 | 待 owner 复跑 |

### v4 精修后的本地读数（headless SwiftShader 软渲染，仅定位不作判定）

`node scripts/check-interior-overlap.mjs`（精确多边形相交判定 + 逐层空区重定位）：

```
[FLOORS] 原始 1419 → 融合 994 面片：嵌实体 389→57→0（重定位后）
         楼外 4→0 跨层 0 示意招牌 368→0
         落入宿主开洞空区 / 屋顶之上 994/994
[B1]     原始  534 → 融合 442 面片：楼外 13→0 穿1F 15→0 示意招牌 64→0
[OK] 无穿模 / 无越界 / 无双套门头 / 全部落在空区 / 采光顶在屋顶之上
```

浏览器侧 `document.body.dataset.interiorFit` 与门禁**完全同源**（`hostContextFromModel`）：`kept=994 / solid=57 / outside=0 / relocated=1419`，B1 `kept=442`；采光顶最低 y=32.78（屋顶 32.06）。

- `node --test src/plan*.test.mjs src/crowdMatchingGeometry.test.mjs` → **47 pass / 0 fail**
- `node scripts/check-engine-contract.mjs --require` → **PASS 20 / FAIL 0 / WARN 0 / SKIP 0**
- `check-assets.mjs` / `check-stores.mjs` → `[OK]`
- `npm run build` → 退出 0，单文件 4.4 MB，`file://` 可打开
- 9 个状态运行时读数：默认 `zhGroups=0 / roofVisible=true / groundCount=1 / skyCount=1`；`?scinterior=1` → `interiorVisible=112`；F7 → `10`；F4 → `16`；`?sc0=1` → `zhGroups=0`；`?scinterior=all&scxray=1` → `144`；`?vis=high` → `visHighObjects=3`（scene + 天空 + 地面，重复补光与灯带已摘）、`groundCount=1 / skyCount=1`（**无双地面 / 双天空**）
- 渲染层级分布含 `-1000 / 0 / 10 / 20 / 30`（宿主自有 `7` 保留）：玻璃、线、发光各有唯一层级，透明统一不写深度
- 现场门头照片 29 张，对应铺位已跳过程序化门脸（`photoSkipped` 读数）

原先登记的 B1（night 未透传）、B2（揭顶被覆盖）、B3（两套联动）、B4（sc0 互斥）、A10（飘窗格）、A3/A12（采光顶穿屋面）等条目已处理；**A1（嵌实体）升级为面片与实体的精确相交判定，A5（双套门头）、A6（固定椭圆）、A7（观景盒占位）、A8（s 死字段）、A9（B1 越界）、A11（透明排序）、B9/C2（vis=high 双地面过曝）、C1（现场照共面）全部处理**。

仍需在**目标 GPU** 上目视确认：现场门头照片与程序化灯箱是否完全无共面、`?vis=high` 是否过曝、透明玻璃排序是否正确、真机 z-fighting 与帧率（A07 / A13 / C1–C4）。软渲染 1–2fps 的读数不能回填为验收结果。

演示片 `docs/evidence/demo-1207/` 拍于本次修复之前，其中揭顶飘窗格与屋顶白色斜条是**当时的已知缺陷**，已在其 README 中标注为历史画面；重拍后应以新片为准。
