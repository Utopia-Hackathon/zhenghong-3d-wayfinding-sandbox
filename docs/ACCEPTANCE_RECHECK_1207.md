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
