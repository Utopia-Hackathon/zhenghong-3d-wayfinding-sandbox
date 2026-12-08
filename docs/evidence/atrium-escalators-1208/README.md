# v5 中庭扶梯收口 · 运行时读数

> 来源：headless Chromium + SwiftShader 软渲染，单文件 `file://` 加载。
> 软渲染只作定位与回归对比，**不替代目标 GPU 的目视验收**；`ACCEPTANCE.md` 判定列由 owner 填写。

| 状态 | 楼层 | 可见构件 | 屋顶 | 示意扶梯统计 |
|---|---|---|---|---|
| `v5_south` | f7 | 42 | False | placed=11 holes=23 hostTracks=18 |
| `v5_main` | all | 278 | False | placed=11 holes=23 hostTracks=18 |
| `v5_f7` | f7 | 42 | False | placed=11 holes=23 hostTracks=18 |

## 门禁（纯 Node，复现宿主平面）

```
node scripts/check-interior-overlap.mjs
  融合 faces=988（原 1419）：嵌实体 0 / 楼外 0 / 跨层 0 / 门头 0
  已删示意飞天梯 = 6 面片（+222 线 +2 标签），落入空区 988/988

node scripts/check-atrium-escalators.mjs
  扫描洞口 23 个 | 主中庭跳过 7 | 距真梯过近跳过 1 | 端点出洞跳过 4
  实际放置 11 组：f1=1 f2=2 f3=1 f4=0 f5=1 f6=3 f7=2 f8=1
  [OK] 全部落在真实开洞内 / 不碰实体 / 与宿主真扶梯间距 >= 4.2m
```

## 真实性红线

- 示意扶梯是**示意级展示构件**，据仓库内 8 张逐层导览牌实拍的扶梯图标推定形态；导览牌是示意图，量不出米制坐标，不是现场实测。
- 不写 `data/plans/NAVIGATION.json`、不注册 `transportDevices` / `escalatorPreviews`、不进 `stores.json`、不参与 `guide.js` 导航。
- 宿主 9 组现场记录扶梯（含 4F→5F、5F→6F 与两部跨层飞天梯）原样保留，是唯一参与导航的扶梯。
- 默认态完全不加载，A13 屋顶全覆盖 / 四面墙闭合不受影响。
- 证据与决策依据见 [`docs/SECONDARY-ATRIUM-ESCALATORS.md`](../../SECONDARY-ATRIUM-ESCALATORS.md) 与 [`docs/DECISIONS.md`](../../DECISIONS.md) D-中庭扶梯 / v5。
