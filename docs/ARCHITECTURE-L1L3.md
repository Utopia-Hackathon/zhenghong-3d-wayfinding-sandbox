# 整体建模 L1 形态现实化 + L3 城市语境（2026-12-09）

> 目标：美观 / 工程 / 专业 / 商业 / 现实。范围**排除具体店铺门脸**（`shopfrontRealism.js` / `planStorefronts.js` 本轮未动）。
> 前置：L0 参数真源（PR #201，已合并 main `13fe6b5b`）。D1 由用户拍板 **① 保留 132/78m 示意标注**。

## 一、实做（全部叠加，默认态即生效，`?scarch0=1` 一键回退）

新增 `src/showcase/architecture.js`，作为 `SHOWCASE_DETAILS` 的直接子组挂进场景：
`userData.allOnly = true` → `setDetailFloor()` 在单层视图自动隐藏，**不跨层悬空**；`detach()` 一并移除并精确恢复宿主原对象。

| 组 | 内容 | 依据 |
| --- | --- | --- |
| `ARCH/CROWN_*` | 两座**反向斜切塔冠**楔形体（8 顶点 / 12 面 BufferGeometry）+ 冠缘轮廓灯；隐藏宿主原平顶冠 | `building-1.jpg` 主塔左上→右下、次塔反向 |
| `ARCH/FINS` | 136 道裙房**次级细横翼片**，0.09m 高、offset 0.075 内收（宿主粗翼片 0.44m / 0.15），不共面 | 实拍白色细密横条纹 |
| `ARCH/ENTRANCE_*` | 金属雨棚 + 雨棚灯带 + 旋转门（玻璃筒/4 门扇/中轴）+ 2 根礼仪柱 + 15 道大板石材分格缝 | `building-2.jpg` |
| `ARCH/CITY_*` | 62 栋按**方位分区**（CBD 21 / 中层 13 / 低层 28）+ 距离环带 + 顶部退台的楼群，高度 24.5–84.9m；替换宿主 46 栋纯随机方块；497 个亮窗仅夜景点亮 | 城市界面层级（示意） |

**取景补偿**：原 `frameAll()` 的 `top*0.9` 机位下塔顶（含斜切冠）刚好卡在 55° fov 上边缘被裁掉，斜切形态完全看不见。整体外推 14% 后塔顶完整入画。`?scframe0=1` 回退原机位做 A/B。**只改总览机位**，不动 `frameFloor` / 第一人称 / 导览 / A13 取证脚本的写死机位。

## 二、四化一性落点

- **美观**：双向斜切塔冠补齐最刺眼的形态缺失；细横翼片形成双层韵律；入口有门廊尺度；远景天际线不再是随机方块；夜景城市亮窗点亮。
- **工程**：所有参数集中在 `facadeSpec.js`（纯数据 + 纯函数，不 import three）；`crownWedge()` / `cityBlock()` / `bayCount()` / `towerRect()` 可在 Node 直接断言；`check-facade-spec.mjs` 断言楔形不自交、两塔反向、细翼片不共面、城市分区确定性且不侵入场地；全部 InstancedMesh 合批。
- **专业**：每层独立可 revert；`?scarch0` / `?scframe0` / `?sc0` 三级回退；`detach()` 精确恢复 `savedHidden`；默认态 A13 口径零改动。
- **商业**：入口礼仪尺度、夜景亮灯、城市语境，面向路演/评委第一眼。
- **现实**：6 张 official 实拍逐张判读，能读出/读不出分开列；公开资料 185/180m 与实拍「一高一矮」的口径冲突**登记但不擅自采用**；塔高仍标「体量示意，不是实测标高」。

## 三、诚实边界（不粉饰）

1. **无测绘数据**：README 已写「点位坐标为示意值，非商场官方数据」，无立面施工图/测绘图。斜切角度、翼片模数、入口构件尺寸是按实拍**形态推定**，不是实测；不参与点位、导航、验收判据。
2. **第三方照片不进贴图**（D278 /《真实性声明》第三条）：385 张素材只作形态与配色依据留痕。
3. **塔身标高未改**：斜切冠是屋顶以上的造型构件，塔身仍 132/78m 示意；A13 与相机取景基准不变。
4. **PBR 强反射**：南向正视时 `M.tower`（`envMapIntensity 1.85`）会反射天空亮部、塔身显白，北向/总览正常。这是**既有材质特性、非本层引入**，登记为 L2「材质光照专业化」待办，本层不动既有材质以免扩大回归面。
5. 店内空间、B1/9F 范围边界、1–5F 不可点等既有口径一律不变。

## 四、验收（合并前实测）

```
check-facade-spec.mjs / check-interior-overlap.mjs / check-atrium-escalators.mjs
check-shopfront-realism.mjs / check-engine-contract.mjs / check-assets.mjs
check-stores.mjs / check-corridors.mjs / check-entrance-geometry.mjs
check-names-kind.mjs / check-names-match.mjs / check-texture-slots.mjs
check-dashboard-engine.mjs                  → 14 项退出码全 0
单测                                         → 180 / 180
npm run build                               → 退出 0，单文件 4.5MB
功能自测 functional_selftest.mjs（真实 DOM 点击）→ 见 docs/evidence/architecture-l1l3-1209/selftest-report.json
```

功能自测覆盖：楼层条全部/F1–F8 切换与 ARCH 联动、搜索、经营看板开关与加桌推演、规则引擎建议卡、第一人称两态、剖切、视觉增强共存、找店匹配面板、10 项导览按钮、自由飞行两态、11 组 URL 开关与共存、A13 五方位截图；全程收集 `pageerror` 与 `console error`。

## 五、未做 / 待 owner

- L2 材质光照专业化（含上条第 4 点反射）、L4 目标 GPU 复跑 A01–A11 / A13 / 帧率。
- `ACCEPTANCE.md` 判定列、`AI_USAGE.md` 登记、合规勾选、四人手签由 owner 填写，不代填不代签。
- 演示片仍是门脸精细化前的历史画面，外观章节待重拍。
- 本机 SwiftShader 1–2fps，软渲染只作定位；透明排序 / 共面 / 帧率须目标 GPU 目视。
