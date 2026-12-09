# 正弘城3D导览推演沙盘

![build](https://github.com/Utopia-Hackathon/zhenghong-3d-wayfinding-sandbox/actions/workflows/check.yml/badge.svg)
![tech](https://img.shields.io/badge/stack-Vite%20%2B%20Three.js-646cff)
![node](https://img.shields.io/badge/node-22.x-339933)
![license](https://img.shields.io/badge/scope-竞赛作品-blue)

> 数智金水·青年黑客松（首届河南省大学生人工智能创新挑战赛）· **赛道一 3D数智商圈** · 参赛作品

把郑州正弘城 6–8 层餐饮楼层做成**可浏览、可检索的三维数字孪生场景**，用合成排队数据驱动桌位决策推演，并以「顾客流失率」这一个经营指标对比改造前后——让「叫号不透明、桌位空转、顾客流失」这些看不见的损失，变成一块屏幕上可推演的信息面。

**参赛队伍**：飞往乌托邦　|　**作品名称**：正弘城3D导览推演沙盘　|　**提交节点**：预赛 2026-12-06 · 决赛 2026-12-12/13（线下）

> 🎬 **在线演示**：<!-- DEMO_URL -->待队长填入公网演示链接后替换（无需安装、点开即玩；本仓库不记录访问凭据）<!-- /DEMO_URL -->
> 🎞️ **功能演示片**：[2 分 24 秒 · 720p 在线播放](docs/evidence/demo-1207/demo-720p.mp4)　|　[1080p 母版](docs/evidence/demo-1207/demo-1080p.mp4)　|　[关键帧与说明](docs/evidence/demo-1207/)
> 📖 **3 分钟看懂**：[DEMO.md](docs/DEMO.md)（三步上手：打开 → 拖滑块 → 搜店铺）

![作品预览](docs/evidence/demo-1207/cover.png)

---

## 一、快速开始

```sh
git clone https://github.com/Utopia-Hackathon/zhenghong-3d-wayfinding-sandbox.git
cd zhenghong-3d-wayfinding-sandbox
npm install
npm run dev        # 本地开发，默认 http://localhost:5173
```

查看构建产物：

```sh
npm run build      # 生产构建，产物在 dist/
npm run preview    # 本地预览构建结果
```

需要 Node.js 22.x 与支持 WebGL2 的现代浏览器。项目**无需数据库、无需环境变量、无需 API 密钥**——全部数据为静态 JSON，推演在浏览器内完成。详见 [运行说明](docs/RUNBOOK.md)。

演示参数：`?dash=1` 直接展开看板、`?seed=<数字>` 换一组客流、`?debug=1` 打开帧率 HUD、`?crowd=0` 关闭可选找店演示；呈现层可用 `?scnight=1` 切夜景、`?sc0=1` 回退原始观感做 A/B、`?scinterior=1` / `?scinterior=all` 开启**默认关闭**的室内空间扩展、`?scxray=1` 揭顶取证、`?scfloor=f7` 直达楼层、`?scview=atrium` 拉近看中庭、`?scview=south` 看南侧次中庭扶梯、`?scview=shop` 正对真实铺位看精细化门脸（`&scshopfloor=f1` 等换层）、`?scview=inside` / `lookup` 看中庭内部；`?scshop0=1` 回退旧门脸做 A/B；整体建模层可用 `?scarch0=1` 回退斜切塔冠 / 入口门廊 / 分层城市天际线、`?scframe0=1` 回退原总览取景机位。完整开关表见 [演示片证据包](docs/evidence/demo-1207/)。

---

## 二、作品做了什么

| 模块 | 内容 |
| --- | --- |
| **三维导览（F01）** | 6–8F 门脸体块 + 真门头贴图 + 程序化建筑外壳；切层、搜索高亮、导览路径、点击门店跳到门口、总览 / 第一人称双视角 |
| **排队决策闭环（F02）** | 合成排队数据驱动桌型匹配、跳号解释、过号回捞、流失记录；每条事件带可读 `reason` |
| **经营指标看板（F03）** | 主指标「顾客流失率」＝流失人数 ÷（入座人数＋流失人数），右删失显式处理、`n<30` 判样本不足；调整桌位数看改造前后对比 |
| **跨层找店匹配（路演切片）** | 50 组固定种子顾客从 1F 模型入口出发，在 6–8F 六家餐厅之间比较「凭经验直接选」与「预算 × 总时间匹配」；路线复用模型入口、门点和直梯/扶梯导航图，面板展示候选过滤、预计等位与成败对照 |
| **数据分级** | 10 个点位按「现场观察 / 公开信息 / 未核实」分级；无来源的店显示「数据待补」，不虚构点位 |

**经营指标口径**：[`docs/METRICS_DEF.md`](docs/METRICS_DEF.md)　|　**作品说明**：[`docs/WORK_DESC.md`](docs/WORK_DESC.md)　|　**痛点定义**：[`docs/PAIN_POINT.md`](docs/PAIN_POINT.md)　|　**找店演示**：[`docs/F8-CROWD-DEMO.md`](docs/F8-CROWD-DEMO.md)

### 合规边界（重要）

- 系统内排队、客流与指标数据**全部为模拟数据**，不接入任何真实商业系统，不做真实支付，不宣称与正弘城或任何平台存在合作关系。
- 门店名称、楼层来自公开信息与现场观察，**点位坐标为示意值**，非商场官方数据。
- 1–5F / B1 / 9F 不建内部，仅保留建筑外壳——这是范围边界，不是遗漏。
- 室内空间扩展**默认关闭**；开启时按宿主真实平面做逐层空区重定位与精确相交裁切（门禁 [`check-interior-overlap.mjs`](scripts/check-interior-overlap.mjs) 保证不穿模），只掀屋顶盖板（四墙与塔楼体量保留），自动切到按真实中庭计算的内部机位（`?scview=inside` / `lookup` / `atrium` / `all` 可切换），并统一透明渲染层级、跳过已有现场门头照片的铺位。商业门脸按仓库内现场实拍分四档业态建模（F1 轻奢 / F2–5 零售 / F6 3C / F7–8 餐饮），依据与红线见 [`docs/SHOPFRONT-REALISM.md`](docs/SHOPFRONT-REALISM.md)；招牌字标只取 `names.json` 已有店名、现场照铺位只加不遮照片的厚框，不新增品牌与点位，证据与三态清单见该文档。示意层原有的两段「飞天梯」已删除（与宿主按现场照片建的真飞天梯同框重影）；次中庭普通扶梯按仓库内 8 张逐层导览牌实拍补为**示意级展示构件**（`?scview=south` 可查看），证据与边界见 [`docs/SECONDARY-ATRIUM-ESCALATORS.md`](docs/SECONDARY-ATRIUM-ESCALATORS.md)。它仍是公开资料示意还原、**非测绘精度**，不用于导览判定、疏散或工程判断，也不写入点位与导航数据。演示片拍于该融合修复之前，片中的飘窗格与屋顶白色斜条是**当时的已知缺陷、现已修复**，不代表当前画面；演示片不是验收证据，逐项判定以 [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md) 为准。

---

## 三、技术栈

- **Vite 8.3.8** + **Three.js 0.187** + 原生 JavaScript（ESM）
- 纯前端静态构建，无后端、无数据库；数据为 `data/stores.json`（10 点位）与 `data/plans/`
- 依赖锁文件在 `package-lock.json`；`npm run build` 产出可静态托管的 `dist/`

### 可迁移性（同一引擎，换数据即复用）

本作品的核心是一套**与场景解耦**的排队推演引擎：导览几何、排队事件、经营指标三者分层，引擎只消费 `data/stores.json` 与 `data/plans/` 两类静态数据。这意味着——

- 换一个商场 / 场馆，只需替换点位与楼层数据，**推演逻辑与看板无需改动**；
- 数据分级机制（现场观察 / 公开信息 / 未核实）让新场景可以在信息不全时先跑起来，再逐步补实；
- 纯前端静态构建，部署零运维，可嵌入任何已有 Web 门户。

> 瓶颈在数据采集，不在技术——这是本方案可规模化的前提，也是它相对"一次性展示"类作品的区别。

---

## 四、后续规划（决赛阶段增强目标）

预赛版本已交付上述三维导览、排队决策、指标看板，以及**跨层预算 × 时间找店匹配**的路演切片。按官网赛程，决赛 12-12/13 线下举行、期间可继续开发，后续主要增强：

- 将当前合成的人均消费、预算、耐心、客流与排队参数，逐步替换或校准为可追溯的现场观察数据；
- 扩展顾客个体动画、步行速度差异、同行群体行为与更多跨层路线场景；
- 继续区分「肉眼可见的排队长度」与「工具给出的预计等待分钟数」，保持两种信息条件下同种子、同顾客、同到达顺序；
- 在其他门店或商场替换平面与点位数据后复跑同一套可复现验证，不把正弘城专用逻辑写死。

> 当前找店切片已实现；以上为后续增强方向。实现纪律：全程标注模拟数据、两种模式同种子可复现、规则引擎不冒充训练模型、性能不足时可用 `?crowd=0` 降级呈现。

> **逐模块交付状态**（含找店切片、顾客动线、桌位利用率与后续工程层）以 [`docs/FEATURE_STATUS.md`](docs/FEATURE_STATUS.md) 为唯一真源；本页只写作品价值与用法，不维护进度表。

---

## 五、项目结构

```text
src/                 前端源码（planApp.js / planScene.js 为首页入口；engine/ 为排队推演引擎）
data/                静态数据（stores.json 点位、plans/ 楼层方案）
public/assets/       贴图与现场采集素材（field-1129/ 门头、field-1205/ 补拍等）
scripts/             构建与校验脚本（assets / stores / acceptance 探针等）
docs/                产品、验收、调研、来源与证据文档
docs/evidence/       可复现的验收截图与记录
docs/sources/official/  官方赛事文件与模板（8 份）
```

---

## 六、给评委：文档与证据索引

| 想了解 | 看这里 |
| --- | --- |
| **功能演示片（2 分 24 秒，逐项演示真实功能）** | [在线播放 · 720p](docs/evidence/demo-1207/demo-720p.mp4) · [关键帧与说明](docs/evidence/demo-1207/) |
| **三步上手演示（评委快速通道）** | [DEMO.md](docs/DEMO.md) |
| 作品一句话、做了什么、怎么用 | [作品说明](docs/WORK_DESC.md) |
| **功能交付状态（唯一真源）** | [FEATURE_STATUS.md](docs/FEATURE_STATUS.md) |
| 痛点主体、发生环节、形成依据 | [痛点定义单](docs/PAIN_POINT.md) |
| 主指标怎么算、边界条件 | [经营指标口径](docs/METRICS_DEF.md) |
| 逐项验收状态与证据（唯一结果记录） | [验收清单](docs/ACCEPTANCE.md) |
| 呈现层与室内扩展合入后需复跑哪些判据 | [合并后复跑清单（待 owner 判定）](docs/ACCEPTANCE_RECHECK_1207.md) |
| 室内层不穿模的自动门禁 | [check-interior-overlap.mjs](scripts/check-interior-overlap.mjs) |
| 照命令复现各验收判据 | [一键复跑证据索引](docs/EVIDENCE_INDEX.md) |
| 真实命令与环境边界 | [运行说明](docs/RUNBOOK.md) |
| 调研过程、来源与事实记录 | [外部核查](docs/RESEARCH.md) · [调研留痕](docs/RESEARCH_LOG.md) |
| 来源原件、效力与校验值 | [来源清单](docs/SOURCES.md) |
| AI 使用与真实性声明 | [AI 使用说明](docs/AI_USAGE.md) · [真实性声明](docs/AUTHENTICITY.md) |

> 验收状态、决策号、待答题数等会变化的状态不在本页维护，以 `docs/ACCEPTANCE.md` 与 `docs/DECISIONS.md` 为准；功能是否交付以 `docs/FEATURE_STATUS.md` 为准，避免出现两个进度。

---

## 七、团队

飞往乌托邦（4 人，跨校组队）：A 任涵毓（队长 / 报名联络）、B 李姝怡、C 李翰哲、D 赵紫阳。分工见 [`docs/TEAM_PLAN.md`](docs/TEAM_PLAN.md)。报名用的邮箱、电话等私人信息不进入本仓库。

---

赛事官网：[hackathon.yuanheai.com.cn](https://hackathon.yuanheai.com.cn/)
