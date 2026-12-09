# 功能交付状态 · 唯一真源

版本：v0.1　|　基准：main `f898ddf0`　|　建立：2026-12-09（L0 工程地基）

> **本表是全仓库唯一的功能状态记录。** README / `docs/WORK_DESC.md` / `docs/PAIN_POINT.md` 一律引用本表，不再各自维护进度或写「尚未实现 / 规划中」的模块断言。
> **状态 ≠ 验收判定**：「已交付」= 代码在 main、有本地实测读数；A01–A13 判定列仍以 `docs/ACCEPTANCE.md` 为准，真机 GPU 复跑与 owner 判定不因本表自动转绿。
> 门禁：`node scripts/check-feature-status.mjs`（CI `contracts` job）。

## 状态枚举

| 状态 | 含义 |
| --- | --- |
| `已交付` | 代码在 main，且存在本表列出的实测证据 |
| `部分交付` | 主体可用，但存在已登记的明确缺口（须写在边界列） |
| `已落盘` | 纯真源/契约文件已入库，但尚未接入运行时（**不改变画面**） |
| `规划中` | 尚未实现，不作为已交付功能对外陈述 |

## 模块清单

| ID | 模块 | 状态 | 源码 | 实测证据 | 边界 |
| --- | --- | --- | --- | --- | --- |
| F01 | 三维导览（切层 / 剖切 / 三视角 / 搜索 / 路径 / 垂直交通） | `已交付` | `src/planApp.js`, `src/search.js`, `src/planGuide.js`, `src/planNavigation.js`, `src/planEscalators.js`, `src/planLifts.js` | `docs/evidence/` + `scripts/functional-selftest.mjs` 47 项 | 点店跳门口对「无命名块」点位降级为「数据待补」卡，不硬搬示意坐标；`8F/8层` 楼层检索待归一化 |
| F02 | 排队决策闭环（桌型匹配 / 跳号解释 / 过号回捞 / 流失记录） | `已交付` | `src/engine/simulation.js`, `src/engine/scenario.js`, `src/engineAdapter.js` | `docs/evidence/` 引擎契约 20/0 | 全部为合成数据，不接真实商业系统 |
| F03 | 经营指标看板（主指标 / n / 右删失 / 假设推演 / 规则建议） | `已交付` | `src/dashboard.js`, `src/advisor.js`, `src/engine/metrics.js` | `scripts/check-dashboard-engine.mjs` + 首屏单测 | 模拟数据标识常驻；`n<30` 不给结论 |
| F04 | 跨层「预算 × 时间」找店匹配（50 组同种子顾客 / 两遍对比 / 信息门控） | `已交付` | `src/crowdMatchingPanel.js`, `src/crowdMatchingGeometry.js`, `src/crowdMatchingActors.js`, `src/engine/crowdMatching.js` | `docs/F8-CROWD-DEMO.md` + 本地 575 帧逐帧读数 + 213 点全时间轴扫描 | 顾客个体在总览机位仅约 3px、无专用跟随机位；真机行走平滑度待 GPU 复核；结论仅限「这组模拟参数下」 |
| F05 | 顾客动线可视化（3D 小人 / 排队 / 入座 / 离场 / 跨层路线） | `部分交付` | `src/crowdMatchingActors.js`, `src/crowdMatchingGeometry.js` | 本地读数：峰值 11 个实例、101 次位移、等位峰值 10 组 | 代码与数据完整，但默认播放「看不见」：待 L4 专用机位 + 展示级放大 + 跳到排队时刻 |
| F06 | 桌位利用率辅助观察 | `部分交付` | `src/dashboard.js`, `src/advisor.js`, `src/engine/metrics.js` | 看板 evidence chip「空桌率」 | 仅作为建议卡的辅助证据出现，尚无独立指标卡；不作为主指标、不改预赛口径 |
| D01 | 数据真实性分级与「数据待补」 | `已交付` | `data/stores.json`, `src/mockData.js`, `src/search.js` | `scripts/check-stores.mjs` | `verified` 三级规则不变；坐标是示意值，非商场官方数据 |
| M01 | 建模呈现层（PBR / 门脸精细化 / 斜切冠 / 城市天际线 / 室内融合层） | `已交付` | `src/showcase/materials.js`, `src/showcase/details.js`, `src/showcase/architecture.js`, `src/showcase/interior.js`, `src/showcase/shopfrontRealism.js` | `docs/evidence/` 建模终验 + `scripts/check-interior-overlap.mjs` | 示意还原，非测绘精度；室内层默认关闭；A13 屋顶全覆盖不受影响 |
| E01 | 工程门禁与自测（CI 六 job / 单测 / 几何门禁 / 47 项功能自测） | `已交付` | `.github/workflows/check.yml`, `scripts/functional-selftest.mjs`, `scripts/check-interior-overlap.mjs`, `scripts/check-atrium-escalators.mjs` | CI 与本地终验报告 | CI 绿 ≠ 验收绿；软渲染只作定位 |
| L0-1 | 指标字典（名称 / 公式 / 单位 / 口径标签） | `已落盘` | `src/metricsDict.js` | `src/metricsDict.test.mjs` | 纯数据，未接入看板与找店面板（L3 接线） |
| L0-2 | 可见性契约（五种状态下各构件显隐矩阵） | `已落盘` | `src/visibilityContract.js` | `src/visibilityContract.test.mjs` | 纯定义，未接入 `planApp.js`（L1/L4 接线）；当前飘窗格缺陷由本契约定义目标态 |
| L0-3 | 设计 Token（色板 / 字阶 / 圆角 / 间距 / 动效 / 层级） | `已落盘` | `src/design/tokens.js` | `src/design/tokens.test.mjs` | 纯数据，未接入任何页面（L1 接线）；`?ui0=1` 回退开关随 L1 提供 |
| L0-4 | 功能状态门禁 | `已交付` | `scripts/check-feature-status.mjs` | 本文件 + CI `contracts` job | 只校验真源一致性，不判定功能好坏 |
| L1 | 视觉统一（设计系统 / 组件层 / 面板管理器 / 分步工作流） | `规划中` | — | — | 本轮 L0 之后逐层实施 |
| L2 | 工作流收敛（导览动作收编 / 搜索归一化 / 数据待补卡） | `规划中` | — | — | — |
| L3 | 垂直闭环（`sessionState` + 1 家锚点店 3D↔看板↔顾客联动） | `规划中` | — | — | — |
| L4 | 小人可视化增强（跟随 G-19 机位 / 展示级尺度 / 排队可达） | `规划中` | — | — | — |
| L5 | 演示片重拍 / 真机 A01–A13 复跑 / 台账判定列 | `规划中` | — | — | owner 专属项，不由编码助手代填 |

## 文档引用约定

- `README.md`：只写作品价值与用法，模块状态一律引用本表
- `docs/WORK_DESC.md`：「做了什么」表引用本表，不再以某一历史冻结时点作为唯一判定指针
- `docs/PAIN_POINT.md` 第七节：保留 12-06 预赛版**历史快照**原文，但当前状态以本表为准，两者用「历史快照」标记隔离
- `docs/ACCEPTANCE.md`：验收判定唯一结果记录，本表不复制、不改写其判定列

## 变更纪律

新增/删除模块 → 先改本表 → 跑 `node scripts/check-feature-status.mjs` → 再改文档措辞。
禁止只改 README 或只改痛点单。状态升级必须同时补「实测证据」列，禁止凭代码存在直接升 `已交付`。
