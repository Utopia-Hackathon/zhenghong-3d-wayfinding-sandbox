# 整体建模 L1 + L3 · 验收证据（2026-12-09）

## 复跑入口

```
npm ci && npm run build
npx vite preview --port 4173 --strictPort
chromium --headless=new --remote-debugging-port=9444 --no-first-run \
  --user-data-dir=<独立目录> http://127.0.0.1:4173/
node scripts/functional-selftest.mjs 9444
# 换端口/换产物目录时：SELFTEST_BASE=http://127.0.0.1:4174/ SELFTEST_OUT=<目录> node scripts/functional-selftest.mjs 9447
```

**WebGL 冷启动预热**：headless SwiftShader 首次创建 WebGL2 context 偶发失败（`THREE.WebGLRenderer: A WebGL context could not be created`），会让 `planApp` 构造 renderer 抛错、`__scene3d` 不挂载，导致首屏 20 项连带误判 FAIL，而重载后一切正常——这是**环境竞态，不是作品缺陷**。脚本先在空白页显式建一个临时 WebGL2 context 并验证 `getParameter(VERSION)`，成功后才进应用；预热阶段异常单独记在报告 `warmup` 字段，运行期从这里重新计数，**既不混入也不掩盖**。

`functional-selftest.mjs` 是**真实 DOM 点击**的自测脚本（零依赖，Node 22 内置 fetch/WebSocket）：楼层条全部/F1–F8、搜索、经营看板与加桌推演、规则引擎建议卡、第一人称两态、剖切、视觉增强共存、找店匹配面板、10 项导览按钮、自由飞行两态与导览后保护行为、11 组 URL 开关与共存、A13 五方位截图。全程收集 `Runtime.exceptionThrown` 与 `console.error`。

## 实测读数

- **47 / 47 PASS，0 FAIL**，`pageerror = 0`，`console error = 0`（见 `selftest-report.json`）
- 这份终版报告是**从合并后 main（`16ddfdb4`）干净导出 + 全新 headless 浏览器**重跑的：预热 `webgl2=true / attempts=1`，运行期 `pageErrors=[] / consoleErrors=[]`。第一版曾在冷启动遇到 `WebGL context could not be created`（前 20 项误判），已按上节加预热并复跑清零。
- 关键读数：搜索「火锅」→ 3 家；加桌推演 56.1% → 35.0%（**-21.1pp**）；`A12` 规则引擎卡片存在；`vis=high` 共存时 `ground=1 / sky=1`
- L1 运行时：`wedges=2, edges=8, fins=136, canopy=1, columns=2, paving=15, bodies=62, windows=497`
- 单层 F7 时 `archVisible=false`（不跨层悬空），回总览恢复 `true`
- `?scarch0=1` → `architecture.enabled=false`、`ARCH mesh=0`、宿主原平顶冠 `crowns=2` 恢复
- `?scframe0=1` → 相机距离 168.2（原机位）vs 默认 191.8（补偿后），塔冠完整入画
- 夜景 `cityWinVisible=true`；`?sc0=1` 呈现层整体回退 `showcase=0`

## 图片清单

| 文件 | 内容 |
| --- | --- |
| `a13_south/north/east/west/northeast.png` | A13 五方位外观完整性（四墙闭合、屋顶全覆盖、斜切塔冠、城市天际线） |
| `l1-default.png` | 默认总览（L1+L3 生效） |
| `l1-arch0-baseline.png` | `?scarch0=1` 回退到宿主原平顶冠，做 A/B |
| `l1-night.png` | 夜景：城市亮窗点亮、冠缘轮廓灯 |
| `l1-f7-single.png` | F7 单层：ARCH 自动隐藏 |
| `l1-vishigh.png` | `?vis=high` 共存，不双地面/双天空 |
| `l1-interior.png` | `?scinterior=1` 与 L1 共存 |

## 已知且不隐瞒

1. **南向正视塔身显白**：`M.tower` 的 `envMapIntensity 1.85` 反射天空亮部所致，**是既有材质特性、非本层引入**，登记为 L2 材质光照专业化待办；北向与总览正常。
2. `url-scnight_1` 的 `camDist` 读数偶尔落在 166.9 而非 191.8，是软渲染相机过渡帧采样，非取景错误（`?scframe0=1` 与默认态的 168.2 / 191.8 差值稳定可复现）。
3. 本机 SwiftShader 1–2fps，软渲染只作定位；透明排序、共面、帧率须目标 GPU 目视复核。冷启动 WebGL 竞态已由预热规避，但真机 GPU 仍须独立复跑。
4. 这份是**工程侧与浏览器功能侧**证据，**不等于** `ACCEPTANCE.md` 判定行通过；判定列、`AI_USAGE.md` 登记、手签由 owner 填写。

依据：`docs/ARCHITECTURE-L1L3.md`、`docs/FACADE-REALISM-SOURCES.md`、`docs/DECISIONS.md` D-整体建模。
