# 正弘城3D导览推演沙盘

> 数智金水·青年黑客松（首届河南省大学生人工智能创新挑战赛）· 赛道一 3D 数智商圈 · 参赛作品

把郑州正弘城的 1–8F 做成浏览器里的三维场景：楼层可逛、店铺可搜、路线可走；6–8F 餐饮层用合成排队数据推演桌位决策，并用「顾客流失率」一个指标对比改造前后。

**参赛队伍**：飞往乌托邦（4 人，跨校组队）｜**作品名**：正弘城3D导览推演沙盘｜**预赛提交**：2026-12-06｜**决赛**：12-12/13（线下）

![Node.js 22](https://img.shields.io/badge/Node.js-22-3c873a?logo=nodedotjs&logoColor=white)
![three.js 0.187](https://img.shields.io/badge/three.js-0.187-000000?logo=threedotjs)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![tests](https://img.shields.io/badge/node--test-172%20passed-2ea043)

> [!IMPORTANT]
> 这是**演示作品**，不是商用系统。页面里的排队、桌位、客流全部是**合成数据**，不接任何真实商户系统；
> 13 个可导览点位的坐标是**示意值**（`verified: "public"`），尚未完成现场实测。
> 「数据待补」标记都是真实的数据缺口，不是占位文案。

## 快速开始

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # 产物在 dist/，并生成 dist/新建模-单文件.html
npm run preview      # 预览生产构建
```

需要 Node.js 22.x 与支持 WebGL2 的现代浏览器。**无需数据库、环境变量或 API 密钥**：数据是静态 JSON，推演在浏览器内完成。

| 入口 | 内容 |
| --- | --- |
| `/` | 主场景：1–8F 三维模型 + 搜索 + 导览 + 经营看板 |
| `/plan.html` | 平面几何预览：只看各地块轮廓，用于核对 SVG 解析 |
| `/legacy.html` | 旧演示：基于导览牌判读的旧几何，保留对比与 A13 取证 |

演示参数：`?dash=1` 直接展开看板、`?seed=<数字>` 换一组客流、`?debug=1` 打开帧率 HUD。
`window.__view` / `__scene3d` / `__perf` 是只读调试钩子，供取证脚本使用。

## 功能范围

- **三维场景**：1–8F 共 440 个平面地块（330 个铺位块），按 `data/plans/f*/plan.json` 建楼板、店铺体块、连续外墙与吊顶；1–5F 背景铺位按铺位号挂现场照门头，缺图降级为文字招牌；楼外两座塔楼只是**体量示意**，不参与点位与行走。
- **视角与操作**：楼层条切单层（以上楼层被裁剪隐藏）、总览 / 第一人称 / 自由飞行、外壳剖切、回到中庭机位、视觉增强开关（默认标准，只改材质与灯光，不动几何与导航）。
- **搜索**：161 条门店记录可检索 —— 13 条有坐标可导航，148 条来自 1–5F 楼层导览牌转写，**只承诺「导览牌上有这个品牌」**，搜到后给门店卡与「数据待补」，不补假坐标。
- **导览与垂直交通**：同层试走、扶梯试乘（含 1F 起逐层换乘）、找本层直梯并按轿厢选层、从 1F 大门出发、沿路线手动走。可行走性由平面走廊判定，不穿越店铺体块。
- **决策闭环**：离散事件仿真引擎驱动经营看板 —— 流失率主指标、事件流与指标同源、`n<30` 判样本不足、释放空桌 / 按瓶颈桌型加座位的假设推演、规则引擎给出可解释建议（运行时决策不调用大模型）。
- **交付形态**：`npm run build` 额外产出一个约 3.9 MB 的单文件 HTML（内联模型数据与门头照），双击即开、可离线演示。

## 项目结构

```text
data/
  plans/f1…f8/           平面 SVG → plan.json（几何真源）、names.json（命名）、scale.txt
  plans/NAVIGATION.json  入口、门洞、扶梯与直梯的通行数据
  stores.json            161 条门店记录（13 条带示意坐标）
  field-collection-log.json  现场贴图证据链（哈希清单）
src/
  planApp.js             主场景入口：相机、楼层条、搜索、导览按钮
  planScene.js           由 plan.json 建楼板 / 体块 / 外墙 / 吊顶；isWalkable
  planStorefronts.js     背景铺位门头贴图挂载（按铺位号，缺图走文字招牌）
  planNavigation.js      纯几何：门口点吸附、同层与跨层路线、门店 ↔ 地块匹配
  planGuide.js           导览动画控制；planTransport / planLifts 管扶梯与直梯
  engine/                排队仿真与指标（metrics / scenario / simulation）
  engineAdapter.js       引擎 → 看板的形状适配，不含业务判定
  dashboard.js           经营看板 UI；advisor.js 规则引擎建议
  search.js              门店搜索纯函数（found / noCoords / notFound）
scripts/                 平面解析、门禁校验、浏览器探针、单文件构建
public/assets/zhenghongcheng/  实拍素材：导览牌、门头、外观参考
docs/                    产品、验收、调研、来源与证据文档
```

## 数据链

三条单向依赖的链路，页面上的每个数字都能指回源头：

1. **平面 → 场景**：`plan.svg`（矢量地块，无文字）经 `scripts/plan-svg.mjs` 解析成米制 `plan.json`；`planScene` 按层高 4.0 m、店铺顶面顶到上层楼板建几何，单层视图用裁剪面把整面外墙裁到该层顶面。
2. **点位 → 搜索 / 导览**：`stores.json` 提供店名与楼层；有坐标的走「切层 + 飞近门口」，没有坐标的走「门店卡 + 数据待补」。跨层路线沿扶梯 / 直梯与走廊锚点连续上升，不做传送。
3. **仿真 → 看板**：`createWorld()` 跑离散事件仿真，`engineAdapter` 只做字段搬运；看板指标、事件流与推演结果来自同一次重放 —— 这是「数据联动」与「指标对比」能自洽的前提。

两条红线：**不编数据**（没坐标写 `null`，没来源不进场景）、**口径可追**（读数附复现命令，见 `docs/EVIDENCE_INDEX.md`）。

## 质量门禁

CI（`.github/workflows/check.yml`）四个 job：`build`（生产构建）、`assets`（贴图格式与体积魔数校验）、`data`（`stores.json` / 现场日志结构、平面匹配与导览几何单测）、`engine`（引擎单测 + 接口契约）。

```bash
node --test src/*.test.mjs src/engine/__tests__/*.test.mjs   # 全量单测（2026-12-07 实测 172 通过）
node scripts/check-engine-contract.mjs --require             # 引擎契约 + 点位几何三条
node scripts/check-assets.mjs                                # 贴图格式 / 体积
node scripts/check-stores.mjs                                # 点位字段与坐标契约
```

浏览器层另有 `scripts/check-acceptance-cdp.mjs`（验收探针，需自起带调试端口的 Chrome）、`scripts/check-plan-guide.mjs`（新页导览连续性）、`scripts/capture-a13-views.mjs`（整栋楼外观取证）、`scripts/check-fps.mjs`（帧率采样，只取数不判定）。用法与边界见 `docs/RUNBOOK.md`。

> [!NOTE]
> **CI 绿 ≠ 验收绿。** 门禁只证明代码符合我们写下的判据；逐项验收结论以 `docs/ACCEPTANCE.md` 为准，两者分开维护。

## 数据边界

| 项 | 现状 |
| --- | --- |
| 可导航点位坐标 | 13 个，全部为示意值；现场实测未完成 |
| 1–5F 门店 | 148 条，只有导览牌品牌与楼层，无坐标、不导航 |
| 平面比例尺 | 各层 `scale=null`，需在建模侧按外轮廓对齐；f7 源图低对比 |
| 铺位命名 | f8 部分完成，f1–f7 命名仍在补；点店跳门口只对已命名店可用 |
| 排队 / 桌位 / 客流 | 全部合成，页面常显「模拟数据」标识 |
| 帧率读数 | 本机核显实测（59.9 fps / P95 16.7 ms），不代表评委机 |

**合规边界**：不接入任何真实商业系统、不做真实支付、不宣称与正弘城或任何平台存在合作关系；门店名称与楼层来自公开信息与现场观察，坐标为示意值，非商场官方数据；1–5F / B1 / 9F 不建内部，只保留外壳——这是范围边界，不是遗漏。

## 后续规划（决赛阶段，尚未实现）

- 在 3D 场景中以可辨识的顾客个体呈现排队、选店、入座、流失全过程（规则引擎驱动，按设备性能分档）；
- 同一批顾客、同一种子，对比「用 / 不用排队信息」两遍，看被分流与入座速度的差异；
- 信息门控：区分「肉眼可见的排队长度」与「工具才给的精确等待分钟数」，差异来自用不用信息；
- 桌位利用率作为流失率之外的辅助观察指标（不改变预赛口径）。

> 以上为规划方向，不作为已交付功能。详见 [`docs/PAIN_POINT.md`](docs/PAIN_POINT.md) 第七节。

## 文档

| 想了解 | 看这里 |
| --- | --- |
| 作品一句话、做了什么、怎么用 | [作品说明](docs/WORK_DESC.md) |
| 痛点主体、发生环节、形成依据 | [痛点定义单](docs/PAIN_POINT.md) |
| 主指标怎么算、边界条件 | [经营指标口径](docs/METRICS_DEF.md) |
| 逐项验收状态与证据（唯一结果记录） | [验收清单](docs/ACCEPTANCE.md) |
| 照命令复现各判据 | [证据索引](docs/EVIDENCE_INDEX.md) |
| 真实命令与环境边界 | [运行说明](docs/RUNBOOK.md) |
| 产品范围、数据契约 | [开发书](docs/PROJECT_PLAN.md) |
| 决策与问题台账 | [决策台账](docs/DECISIONS.md) |
| 两图制建模数据规范 | [建模契约](docs/MODEL_REBUILD_PLAN.md) |
| AI 使用与真实性声明 | [AI 使用说明](docs/AI_USAGE.md) · [真实性声明](docs/AUTHENTICITY.md) |

验收状态、决策号等会变化的状态不在本页维护，以 `docs/ACCEPTANCE.md` 与 `docs/DECISIONS.md` 为准。

## 团队

飞往乌托邦（4 人，跨校组队）：任涵毓（队长 / 报名联络）、李姝怡（数据采集）、李翰哲（技术实现）、赵紫阳（决策引擎）。分工见 [`docs/TEAM_PLAN.md`](docs/TEAM_PLAN.md)。报名用的邮箱、电话不进入本仓库。
