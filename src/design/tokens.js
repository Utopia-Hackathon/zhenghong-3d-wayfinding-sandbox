// 设计 Token · L0 纯数据真源（不 import three、不碰 DOM、不接线）
//
// 为什么要有这个文件：同一作品里曾并存 4 套样式源——
//   src/styles.css          slate #0f172a / amber 胶囊 / 6–12px 圆角
//   src/dashboard.css       Apple 深灰 #1c1c1e / #0a84ff / 0px 圆角 / fixed z=60
//   src/crowdMatching.css   teal #49d6b4 / 深蓝绿 / 16px 圆角 / absolute z=3
//   index.html 内联 <style> 又一套按钮与面板
// 浏览器实测：47 个按钮 / 5 种背景色 / 2 种圆角 / 8 个父容器，右侧两块面板可同时叠。
//
// 本文件把「这个产品长什么样」收敛成一组 token，定位是**商业地产经营分析产品**：
// 克制、深色中性、单一品牌色、数据优先、中文排版、留白。
//
// L0 只落盘：没有任何页面或 CSS import 它，画面与构建产物逐字节不变。
// L1 生成 design-system.css 与组件层时从这里取值；`?ui0=1` 保留旧版回退。

export const DESIGN_META = Object.freeze({
  product: '正弘城 3D 导览推演沙盘',
  positioning: '商业地产经营分析产品',
  mood: ['克制', '深色中性', '数据优先', '留白', '中文排版'],
  targetScreens: ['1600×900', '1920×1080'],
  version: '1.0.0-l0',
});

/** 中性 5 阶墨色：从底到正文，禁止再引入新的灰阶 */
export const NEUTRAL = Object.freeze({
  bg: '#0B1220',
  panel: '#1A2436',
  card: '#243044',
  border: '#4A5A72',
  text: '#E8EEF6',
});

/** 唯一品牌色：由现有 teal 降饱和而来，迁移成本最低 */
export const BRAND = Object.freeze({
  primary: '#45BFA5',
  primarySoft: 'rgba(69, 191, 165, 0.14)',
  onPrimary: '#0B1220',
});

/** 香槟金只用于「选中态」与「关键指标」，不得铺满按钮 */
export const ACCENT = Object.freeze({
  gold: '#E8B96A',
  goldSoft: 'rgba(232, 185, 106, 0.12)',
});

/** 语义色只用于数据，不用于按钮（商业化底线：按钮只有三级） */
export const SEMANTIC = Object.freeze({
  success: '#4ADE9B',
  warning: '#E8B96A',
  loss: '#E8786A',
  info: '#6FA8DC',
});

/** 字阶：数字一律 tabular-nums，避免推演时跳动 */
export const TYPE = Object.freeze({
  sizes: Object.freeze([12, 14, 16, 20, 28]),
  lineHeights: Object.freeze([1.4, 1.45, 1.5, 1.35, 1.2]),
  fontStack: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "WenQuanYi Micro Hei", sans-serif',
  numeric: 'tabular-nums',
  weights: Object.freeze({ regular: 400, medium: 500, semibold: 600, bold: 700 }),
});

/** 圆角：按钮 8 / 卡片 12 / chip 999（唯一保留的胶囊） */
export const RADIUS = Object.freeze({ button: 8, card: 12, chip: 999, panel: 12 });

/** 4/8/12/16/24/32 栅格 */
export const SPACE = Object.freeze([4, 8, 12, 16, 24, 32]);

/** 描边与阴影：1px 低对比描边，两级阴影，禁霓虹发光 */
export const SURFACE = Object.freeze({
  border: '1px solid rgba(255, 255, 255, 0.08)',
  shadow1: '0 2px 8px rgba(0, 0, 0, 0.24)',
  shadow2: '0 12px 36px rgba(0, 0, 0, 0.36)',
  glow: 'none',
});

/** 动效：交互 180ms / 转场 240ms，统一缓动 */
export const MOTION = Object.freeze({
  interactive: 180,
  transition: 240,
  easing: 'cubic-bezier(.2, .7, .3, 1)',
});

/** 层级：唯一 z 轴量表，禁止页面里再写裸 z-index */
export const Z = Object.freeze({
  canvas: 0, overlay: 10, panel: 20, modal: 40, toast: 60,
});

/** 按钮三级：每屏 primary 最多 1 个 */
export const BUTTON_LEVELS = Object.freeze(['primary', 'secondary', 'ghost']);

/** 组件清单：所有交互元素必须由组件层产生，禁止裸 <button style=…> */
export const COMPONENTS = Object.freeze([
  'Btn', 'Panel', 'Card', 'Chip', 'Input', 'Table', 'Timeline', 'Metric', 'Toast', 'Modal',
]);

/** 布局约束（L1 验收判据） */
export const LAYOUT = Object.freeze({
  maxPrimaryActions: 1,
  maxTopLevelActions: 5,
  maxVisibleMainActions: 8,
  maxSimultaneousPanels: 1,
  workflowSteps: Object.freeze(['选店', '看路径', '调桌位', '看指标']),
});

/** 纯函数：生成 CSS 自定义属性文本（L1 由脚本落到 design-system.css，本层不写文件） */
export function cssVariables() {
  const lines = [
    `:root {`,
    ...Object.entries(NEUTRAL).map(([k, v]) => `  --c-${k}: ${v};`),
    ...Object.entries(BRAND).map(([k, v]) => `  --brand-${k}: ${v};`),
    ...Object.entries(ACCENT).map(([k, v]) => `  --accent-${k}: ${v};`),
    ...Object.entries(SEMANTIC).map(([k, v]) => `  --sem-${k}: ${v};`),
    `  --r-button: ${RADIUS.button}px;`,
    `  --r-card: ${RADIUS.card}px;`,
    `  --r-chip: ${RADIUS.chip}px;`,
    `  --font: ${TYPE.fontStack};`,
    `  --motion: ${MOTION.interactive}ms ${MOTION.easing};`,
    `  --motion-transition: ${MOTION.transition}ms ${MOTION.easing};`,
    ...Object.entries(Z).map(([k, v]) => `  --z-${k}: ${v};`),
    `}`,
  ];
  return lines.join('\n');
}

/** 纯函数：品牌色唯一性自检（供单测与 L1 门禁） */
export function validateTokens() {
  const problems = [];
  const hex = /^#[0-9A-Fa-f]{6}$/;
  for (const [k, v] of Object.entries({ ...NEUTRAL, ...SEMANTIC })) {
    if (!hex.test(v)) problems.push(`色值格式非法 ${k}=${v}`);
  }
  if (!hex.test(BRAND.primary)) problems.push('品牌主色格式非法');
  if (!hex.test(ACCENT.gold)) problems.push('强调色格式非法');
  if (SURFACE.glow !== 'none') problems.push('出现霓虹发光，违反克制原则');
  if (BUTTON_LEVELS.length !== 3) problems.push('按钮层级不是三级');
  if (LAYOUT.maxSimultaneousPanels !== 1) problems.push('允许多个主面板同屏');
  if (LAYOUT.maxTopLevelActions > 8) problems.push('顶层主操作过多');
  const zValues = Object.values(Z);
  if (new Set(zValues).size !== zValues.length) problems.push('z 层级有重复值');
  return Object.freeze(problems);
}
