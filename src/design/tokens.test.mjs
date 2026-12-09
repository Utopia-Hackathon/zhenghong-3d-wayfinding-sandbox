import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESIGN_META, NEUTRAL, BRAND, ACCENT, SEMANTIC, TYPE, RADIUS, SPACE,
  SURFACE, MOTION, Z, BUTTON_LEVELS, COMPONENTS, LAYOUT,
  cssVariables, validateTokens,
} from './tokens.js';

test('Token 自检零问题', () => {
  assert.deepEqual([...validateTokens()], []);
  assert.equal(DESIGN_META.positioning, '商业地产经营分析产品');
});

test('中性 5 阶 / 语义 4 色 / 品牌色唯一', () => {
  assert.deepEqual(Object.keys(NEUTRAL), ['bg', 'panel', 'card', 'border', 'text']);
  assert.deepEqual(Object.keys(SEMANTIC), ['success', 'warning', 'loss', 'info']);
  assert.equal(BRAND.primary, '#45BFA5');
  assert.match(BRAND.primary, /^#[0-9A-F]{6}$/);
  assert.equal(ACCENT.gold, '#E8B96A');
  assert.equal(SURFACE.glow, 'none', '禁止霓虹发光');
});

test('字阶 / 圆角 / 间距 / 动效 / 层级', () => {
  assert.deepEqual([...TYPE.sizes], [12, 14, 16, 20, 28]);
  assert.equal(TYPE.numeric, 'tabular-nums');
  assert.equal(TYPE.sizes.length, TYPE.lineHeights.length);
  assert.equal(RADIUS.button, 8);
  assert.equal(RADIUS.card, 12);
  assert.equal(RADIUS.chip, 999);
  assert.deepEqual([...SPACE], [4, 8, 12, 16, 24, 32]);
  assert.equal(MOTION.interactive, 180);
  assert.equal(MOTION.transition, 240);
  assert.deepEqual(Object.keys(Z), ['canvas', 'overlay', 'panel', 'modal', 'toast']);
  assert.equal(Z.panel, 20);
});

test('组件层与布局约束：主操作收敛、面板互斥', () => {
  assert.deepEqual([...BUTTON_LEVELS], ['primary', 'secondary', 'ghost']);
  for (const c of ['Btn', 'Panel', 'Card', 'Chip', 'Input', 'Table', 'Timeline', 'Metric', 'Toast', 'Modal']) {
    assert.ok(COMPONENTS.includes(c), `缺少组件 ${c}`);
  }
  assert.equal(LAYOUT.maxPrimaryActions, 1);
  assert.equal(LAYOUT.maxTopLevelActions, 5);
  assert.equal(LAYOUT.maxVisibleMainActions, 8);
  assert.equal(LAYOUT.maxSimultaneousPanels, 1);
  assert.deepEqual([...LAYOUT.workflowSteps], ['选店', '看路径', '调桌位', '看指标']);
});

test('cssVariables 覆盖全部色板与层级，且品牌主色只出现一次', () => {
  const css = cssVariables();
  assert.match(css, /^:root \{/);
  assert.match(css, /--c-bg: #0B1220;/);
  assert.match(css, /--brand-primary: #45BFA5;/);
  assert.match(css, /--accent-gold: #E8B96A;/);
  assert.match(css, /--sem-loss: #E8786A;/);
  assert.match(css, /--z-panel: 20;/);
  assert.match(css, /--motion: 180ms/);
  assert.equal((css.match(/--brand-primary:/g) || []).length, 1);
  assert.ok(css.trim().endsWith('}'));
});

test('Token 全部冻结，运行时不得就地改色', () => {
  for (const obj of [NEUTRAL, BRAND, ACCENT, SEMANTIC, TYPE, RADIUS, SURFACE, MOTION, Z, LAYOUT]) {
    assert.ok(Object.isFrozen(obj));
  }
});
