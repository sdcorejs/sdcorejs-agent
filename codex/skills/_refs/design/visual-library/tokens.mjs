/**
 * Theme v2 tokens (architecture PC-001). Pure: no imports, no clock, no
 * randomness, no file access. Every function takes a theme object, never an id;
 * library.mjs owns loading.
 */

const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) freeze(value[key]);
  }
  return value;
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max = 1000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const onlyKeys = (v, keys) => Object.keys(v).every((k) => keys.includes(k));
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const isHex = (v) => typeof v === 'string' && HEX6.test(v);
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const ascending = (list) => list.every((v, i) => i === 0 || v > list[i - 1]);
const fmt = (n) => String(Number(n.toFixed(4)));

export const THEME_TOKEN_GROUPS = freeze(['typography', 'spacing', 'density', 'radius', 'elevation', 'color', 'status', 'chart']);
export const THEME_DIRECTIONS = freeze([
  'enterprise', 'minimal', 'modern-saas', 'premium', 'editorial', 'creative', 'dark', 'high-contrast', 'data-dense', 'brand', 'legacy',
]);
export const THEME_MODES = freeze(['light', 'dark']);
export const THEME_DENSITIES = freeze(['compact', 'comfortable', 'spacious']);
export const STATUS_TONE_IDS = freeze(['neutral', 'info', 'success', 'warning', 'danger']);
export const MODE_COLOR_ROLES = freeze(['bg', 'surface', 'surface_alt', 'text', 'muted', 'border', 'accent', 'accent_text', 'soft', 'focus']);

const THEME_KEYS = freeze([
  'schema_version', 'id', 'name', 'direction', 'source_refs', 'expressiveness', 'color', 'typography',
  'spacing', 'density', 'radius', 'elevation', 'chart', 'description', 'adaptation',
]);
const REQUIRED_KEYS = THEME_KEYS.filter((k) => k !== 'description' && k !== 'adaptation');
const EXPRESSIVENESS_FLAGS = freeze(['gradient', 'multi_accent', 'centered_hero']);
const GENERIC_FAMILIES = freeze(['sans-serif', 'serif', 'monospace', 'system-ui']);
const DISPLAY_MIN_PX = 40;
const ROOT_PX = 16;

// Mirrors CRAFT_SCALE_FALLBACK in _refs/shared/visual-craft.mjs without importing
// it; design-tokens.test.mjs keeps the two equal.
const CRAFT_DEFAULTS = freeze({
  root_px: ROOT_PX,
  font_sizes_px: [12, 13, 14, 16, 24, 32],
  display_sizes_px: [40, 48, 56, 64, 72, 80],
  max_display_sizes_per_screen: 1,
  max_font_sizes: 6,
  max_font_weights: 3,
  min_content_font_px: 12,
  min_data_font_px: 13,
  spacing_step_px: 4,
  min_spacing_on_step_ratio: 0.9,
  radii_px: [6, 8, 12],
  max_accent_hues: 1,
  status_tones: ['neutral', 'info', 'success', 'warning', 'danger'],
});

// Status pairs reach at least 4.5:1. The light pairs equal CRAFT_RENDER_STATUS_TONES.
const LIGHT_STATUS = freeze({
  neutral: { fg: '#344054', bg: '#f2f4f7' },
  info: { fg: '#1849a9', bg: '#eff8ff' },
  success: { fg: '#067647', bg: '#ecfdf3' },
  warning: { fg: '#b54708', bg: '#fffaeb' },
  danger: { fg: '#b42318', bg: '#fef3f2' },
});
const DARK_STATUS = freeze({
  neutral: { fg: '#d0d5dd', bg: '#1d2939' },
  info: { fg: '#84caff', bg: '#102a56' },
  success: { fg: '#75e0a7', bg: '#053321' },
  warning: { fg: '#fec84b', bg: '#4e1d09' },
  danger: { fg: '#fda29b', bg: '#55160c' },
});
// Series 2+ after the accent; light series reach 3:1 on white, dark series on deep violet/navy.
const LIGHT_SERIES = freeze(['#e0590f', '#0e8f6e', '#9b5de5', '#c2417a', '#7a7f1a', '#4b5563']);
const DARK_SERIES = freeze(['#ff9a5c', '#4fd1a5', '#f28bd0', '#e3c84f', '#7fb7ff', '#b8c0cc']);
const LEGACY_FONTS = freeze({ sans: 'system-ui,sans-serif', serif: 'Georgia,serif', mono: 'ui-monospace,monospace' });
const LEGACY_V1_ROLES = freeze(['bg', 'surface', 'text', 'muted', 'border', 'accent', 'accent_text', 'soft', 'font', 'success', 'warning', 'danger', 'info']);

// ---------------------------------------------------------------- colour math

function channels(hex) {
  if (!isHex(hex)) throw new TypeError(`Invalid hex colour: ${String(hex)}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
const toHex = (rgb) => `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`;
/** Linear sRGB mix; t = 0 returns a, t = 1 returns b. */
const mix = (a, b, t) => { const x = channels(a); const y = channels(b); return toHex(x.map((c, i) => c + (y[i] - c) * t)); };

function luminance(hex) {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, unrounded for threshold comparisons. */
export function contrastRatio(a, b) {
  const x = luminance(a);
  const y = luminance(b);
  const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  return ratio;
}

/**
 * The edge of an input or outlined control: the theme border, moved toward the text colour until it
 * reaches 3:1 against the page, the surface and the alternate surface (WCAG 1.4.11).
 */
export function controlBorder(colors) {
  const grounds = [colors.bg, colors.surface, colors.surface_alt ?? colors.surface];
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const edge = mix(colors.border, colors.text, Math.min(1, t));
    if (grounds.every((g) => contrastRatio(edge, g) >= 3)) return edge;
  }
  return colors.text;
}

// ---------------------------------------------------------------- validation

function splitStack(stack) {
  return stack.split(',').map((part) => part.trim().replace(/^["']|["']$/g, ''));
}

function validFontStack(stack) {
  if (!isText(stack, 200) || !/^[A-Za-z0-9 ,'"-]+$/.test(stack)) return false;
  const families = splitStack(stack);
  return families.length <= 8 && families.every((f) => f.length > 0) && GENERIC_FAMILIES.includes(families.at(-1));
}

const SHADOW_COLOR = /(?:#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\))/;
const SHADOW_LAYER = new RegExp(`^(?:inset\\s+)?(?:-?\\d+(?:\\.\\d+)?(?:px)?\\s+){2,4}${SHADOW_COLOR.source}$`);

function splitLayers(shadow) {
  const layers = [];
  let depth = 0;
  let current = '';
  for (const ch of shadow) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) { layers.push(current.trim()); current = ''; } else current += ch;
  }
  layers.push(current.trim());
  return layers;
}

function validShadow(value) {
  if (!isText(value, 300)) return false;
  if (value === 'none') return true;
  const layers = splitLayers(value);
  return layers.length <= 4 && layers.every((layer) => SHADOW_LAYER.test(layer));
}

function validateMode(mode, name, errors) {
  if (!isObject(mode)) { errors.push(`color.${name} must be an object`); return; }
  if (!onlyKeys(mode, [...MODE_COLOR_ROLES, 'status'])) errors.push(`color.${name} has unknown roles`);
  for (const role of MODE_COLOR_ROLES) if (!isHex(mode[role])) errors.push(`color.${name}.${role} must be #rrggbb`);
  const status = mode.status;
  if (!isObject(status) || !onlyKeys(status, STATUS_TONE_IDS) || STATUS_TONE_IDS.some((t) => !isObject(status[t]))) {
    errors.push(`color.${name}.status must define ${STATUS_TONE_IDS.join(', ')}`);
    return;
  }
  for (const tone of STATUS_TONE_IDS) {
    const pair = status[tone];
    if (!onlyKeys(pair, ['fg', 'bg']) || !isHex(pair.fg) || !isHex(pair.bg)) errors.push(`color.${name}.status.${tone} must be {fg, bg} hex`);
  }
}

// Validate and emit roles in the same order even after design.json sorts keys.
const WEIGHTS = freeze(['regular', 'medium', 'semibold', 'bold']);
const HEIGHTS = freeze(['tight', 'normal', 'relaxed']);
const TRACKING = freeze(['heading', 'body']);

function validateTypography(t, errors) {
  if (!isObject(t) || !onlyKeys(t, ['family', 'scale', 'weight', 'line_height', 'tracking'])) { errors.push('typography must be {family, scale, weight, line_height, tracking}'); return; }
  const { family, scale, weight, line_height: lh, tracking } = t;
  if (!isObject(family) || !onlyKeys(family, ['body', 'heading', 'mono']) || !['body', 'heading', 'mono'].every((k) => validFontStack(family[k]))) {
    errors.push('typography.family must hold system font stacks ending in a generic family');
  }
  if (!Array.isArray(scale) || scale.length < 6 || scale.length > 16 || !scale.every((v) => isInt(v, 12, 96)) || !ascending(scale)) {
    errors.push('typography.scale must be 6 to 16 ascending integer px sizes from 12 to 96');
  }
  const weights = WEIGHTS;
  if (!isObject(weight) || !onlyKeys(weight, weights) || !weights.every((k) => isInt(weight[k], 100, 900) && weight[k] % 100 === 0) ||
    !weights.every((k, i) => i === 0 || weight[k] >= weight[weights[i - 1]])) {
    errors.push('typography.weight must be ordered multiples of 100');
  }
  const heights = HEIGHTS;
  if (!isObject(lh) || !onlyKeys(lh, heights) || !heights.every((k) => isNum(lh[k], 1, 2.2)) || !(lh.tight <= lh.normal && lh.normal <= lh.relaxed)) {
    errors.push('typography.line_height must be ordered values from 1 to 2.2');
  }
  if (!isObject(tracking) || !onlyKeys(tracking, TRACKING) || !isNum(tracking.heading, -0.08, 0.2) || !isNum(tracking.body, -0.08, 0.2)) {
    errors.push('typography.tracking must be em values from -0.08 to 0.2');
  }
}

/** Returns a list of problems; an empty list means the theme is valid. */
export function validateTheme(theme) {
  const errors = [];
  if (!isObject(theme)) return ['theme must be an object'];
  for (const key of REQUIRED_KEYS) if (!(key in theme)) errors.push(`missing ${key}`);
  if (!onlyKeys(theme, THEME_KEYS)) errors.push('theme has unknown keys');
  if (theme.schema_version !== 2) errors.push('schema_version must be 2');
  if (typeof theme.id !== 'string' || !/^[a-z][a-z0-9-]{1,47}$/.test(theme.id)) errors.push('id must be a kebab-case identifier');
  if (!isText(theme.name, 80)) errors.push('name must be text');
  if (!THEME_DIRECTIONS.includes(theme.direction)) errors.push('direction must be a known theme direction');
  if (!Array.isArray(theme.source_refs) || theme.source_refs.length === 0 || !theme.source_refs.every((s) => isText(s, 120))) errors.push('source_refs must list source ids');
  for (const key of ['description', 'adaptation']) if (key in theme && !isText(theme[key])) errors.push(`${key} must be text`);
  const ex = theme.expressiveness;
  if ('expressiveness' in theme && (!isObject(ex) || !onlyKeys(ex, EXPRESSIVENESS_FLAGS) || !EXPRESSIVENESS_FLAGS.every((f) => typeof ex[f] === 'boolean'))) {
    errors.push('expressiveness must hold boolean gradient, multi_accent and centered_hero');
  }
  if ('color' in theme) {
    const color = theme.color;
    if (!isObject(color) || !onlyKeys(color, THEME_MODES) || !('light' in color)) errors.push('color must hold a light mode and an optional dark mode');
    else for (const mode of THEME_MODES) if (mode in color) validateMode(color[mode], mode, errors);
  }
  if ('typography' in theme) validateTypography(theme.typography, errors);
  if ('spacing' in theme) {
    const s = theme.spacing;
    if (!isObject(s) || !onlyKeys(s, ['unit', 'scale']) || !isInt(s.unit, 2, 8) || !Array.isArray(s.scale) || s.scale.length < 6 || s.scale.length > 16 ||
      !s.scale.every((v) => isInt(v, 1, 160) && v % s.unit === 0) || !ascending(s.scale)) {
      errors.push('spacing must hold a unit from 2 to 8 px and 6 to 16 ascending multiples of it');
    }
  }
  if ('density' in theme && !THEME_DENSITIES.includes(theme.density)) errors.push(`density must be ${THEME_DENSITIES.join(', ')}`);
  if ('radius' in theme) {
    const r = theme.radius;
    if (!isObject(r) || !onlyKeys(r, ['sm', 'md', 'lg', 'pill']) || !['sm', 'md', 'lg'].every((k) => isInt(r[k], 0, 32)) || !isInt(r.pill, 0, 9999) ||
      !(r.sm <= r.md && r.md <= r.lg)) {
      errors.push('radius must hold ordered sm, md, lg from 0 to 32 px and a pill value');
    }
  }
  if ('elevation' in theme) {
    const e = theme.elevation;
    if (!isObject(e) || !onlyKeys(e, ['flat', 'raised', 'overlay', 'border_width']) || !['flat', 'raised', 'overlay'].every((k) => validShadow(e[k])) ||
      !isInt(e.border_width, 0, 4)) {
      errors.push('elevation must hold flat, raised and overlay box-shadows and a border_width from 0 to 4 px');
    }
  }
  if ('chart' in theme) {
    const c = theme.chart;
    const palette = (list, min, max) => Array.isArray(list) && list.length >= min && list.length <= max && list.every(isHex);
    if (!isObject(c) || !onlyKeys(c, ['categorical', 'sequential', 'diverging']) || !palette(c.categorical, 6, 12) ||
      !palette(c.sequential, 5, 11) || !palette(c.diverging, 5, 11)) {
      errors.push('chart must hold categorical (6-12), sequential (5-11) and diverging (5-11) hex palettes');
    }
  }
  return errors;
}

function assertTheme(theme) {
  const errors = validateTheme(theme);
  if (errors.length) throw new TypeError(`Invalid theme: ${errors.join('; ')}`);
}

function assertMode(mode) {
  if (!THEME_MODES.includes(mode)) throw new TypeError(`Unknown mode: ${String(mode)}`);
}

// ---------------------------------------------------------------- upgrade

/** Upgrades a schema-1 theme. Legacy colours are kept; missing roles derive from bg lightness. */
export function upgradeTheme(v1) {
  if (!isObject(v1) || v1.schema_version !== 1 || !isText(v1.id, 48) || !isText(v1.name, 80) || !isObject(v1.tokens)) {
    throw new TypeError('upgradeTheme expects a schema_version 1 theme');
  }
  const t = v1.tokens;
  if (!onlyKeys(t, LEGACY_V1_ROLES) || !['bg', 'surface', 'text', 'muted', 'border', 'accent', 'accent_text', 'soft'].every((k) => isHex(t[k])) ||
    !Object.hasOwn(LEGACY_FONTS, t.font) || ['success', 'warning', 'danger', 'info'].some((k) => k in t && !isHex(t[k]))) {
    throw new TypeError('upgradeTheme found invalid legacy tokens');
  }
  const c = Object.fromEntries(Object.entries(t).filter(([k]) => k !== 'font').map(([k, v]) => [k, v.toLowerCase()]));
  const dark = luminance(c.bg) < 0.18;
  const baseStatus = dark ? DARK_STATUS : LIGHT_STATUS;
  const status = Object.fromEntries(STATUS_TONE_IDS.map((tone) => [tone, { fg: c[tone] ?? baseStatus[tone].fg, bg: baseStatus[tone].bg }]));
  const series = dark ? DARK_SERIES : LIGHT_SERIES;
  const ink = dark ? '#000000' : c.text;
  const theme = {
    schema_version: 2,
    id: v1.id,
    name: v1.name,
    direction: 'legacy',
    source_refs: [...(v1.source_refs ?? [])],
    expressiveness: { gradient: false, multi_accent: false, centered_hero: false },
    color: {
      light: {
        bg: c.bg, surface: c.surface, surface_alt: mix(c.surface, c.bg, 0.5), text: c.text, muted: c.muted, border: c.border,
        accent: c.accent, accent_text: c.accent_text, soft: c.soft, focus: c.accent, status,
      },
    },
    typography: {
      family: { body: LEGACY_FONTS[t.font], heading: LEGACY_FONTS[t.font], mono: LEGACY_FONTS.mono },
      scale: [...CRAFT_DEFAULTS.font_sizes_px, ...CRAFT_DEFAULTS.display_sizes_px],
      weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
      line_height: { tight: 1.25, normal: 1.5, relaxed: 1.7 },
      tracking: { heading: -0.02, body: 0 },
    },
    spacing: { unit: CRAFT_DEFAULTS.spacing_step_px, scale: [4, 8, 12, 16, 24, 32, 40, 48] },
    density: 'comfortable',
    radius: { sm: CRAFT_DEFAULTS.radii_px[0], md: CRAFT_DEFAULTS.radii_px[1], lg: CRAFT_DEFAULTS.radii_px[2], pill: 999 },
    elevation: { flat: 'none', raised: `0 1px 2px ${ink}0a`, overlay: `0 8px 24px ${ink}29`, border_width: 1 },
    chart: {
      categorical: [c.accent, ...series],
      sequential: [0.2, 0.4, 0.6, 0.8, 1].map((s) => mix(c.surface, c.accent, s)),
      diverging: [status.danger.fg, mix(c.surface, status.danger.fg, 0.5), mix(c.surface, c.muted, 0.25), mix(c.surface, c.accent, 0.5), c.accent],
    },
  };
  if (isText(v1.adaptation)) theme.adaptation = v1.adaptation;
  assertTheme(theme);
  return theme;
}

// ---------------------------------------------------------------- resolve and emit

/** Returns the theme with one mode's colours; a missing dark mode falls back to light. */
export function resolveTheme(theme, { mode = 'light' } = {}) {
  assertTheme(theme);
  assertMode(mode);
  const effective = theme.color[mode] ? mode : 'light';
  const { status, ...colors } = theme.color[effective];
  return {
    id: theme.id,
    name: theme.name,
    direction: theme.direction,
    mode: effective,
    requested_mode: mode,
    colors: { ...colors },
    status: structuredClone(status),
    typography: structuredClone(theme.typography),
    spacing: structuredClone(theme.spacing),
    density: theme.density,
    radius: { ...theme.radius },
    elevation: { ...theme.elevation },
    chart: structuredClone(theme.chart),
    expressiveness: Object.fromEntries(EXPRESSIVENESS_FLAGS.map((key) => [key, theme.expressiveness[key]])),
  };
}

const rem = (px) => `${fmt(px / ROOT_PX)}rem`;

/** Ordered CSS custom properties for one mode (PC-001 list, legacy names kept). */
export function themeCssVariables(theme, { mode = 'light' } = {}) {
  const r = resolveTheme(theme, { mode });
  const vars = {};
  const set = (name, value) => { vars[name] = String(value); };
  for (const role of ['bg', 'surface', 'text', 'muted', 'border', 'accent', 'accent_text', 'soft']) set(`--pp-${role}`, r.colors[role]);
  set('--pp-font', r.typography.family.body);
  for (const tone of ['success', 'warning', 'danger', 'info']) set(`--pp-${tone}`, r.status[tone].fg);
  for (const px of r.typography.scale) set(px < DISPLAY_MIN_PX ? `--pp-fs-${px}` : `--pp-display-${px}`, rem(px));
  for (const px of [r.radius.sm, r.radius.md, r.radius.lg]) set(`--pp-radius-${px}`, `${px}px`);
  set('--pp-surface-alt', r.colors.surface_alt);
  set('--pp-control-border', controlBorder(r.colors));
  set('--pp-focus', r.colors.focus);
  for (const tone of STATUS_TONE_IDS) { set(`--pp-status-${tone}-fg`, r.status[tone].fg); set(`--pp-status-${tone}-bg`, r.status[tone].bg); }
  for (const kind of ['body', 'heading', 'mono']) set(`--pp-font-${kind}`, r.typography.family[kind]);
  // Layouts address steps 1..8. Cap missing display steps at the supplied
  // maximum without inventing extra values in the editable brand scale.
  const setScale = (prefix, scale, format) => {
    scale.forEach((px, i) => set(prefix + (i + 1), format(px)));
    for (let step = scale.length + 1; step <= 8; step += 1) {
      set(prefix + step, `var(${prefix}${scale.length})`);
    }
  };
  setScale('--pp-type-', r.typography.scale, rem);
  for (const name of WEIGHTS) set(`--pp-weight-${name}`, r.typography.weight[name]);
  for (const name of HEIGHTS) set(`--pp-lh-${name}`, fmt(r.typography.line_height[name]));
  for (const name of TRACKING) set(`--pp-tracking-${name}`, `${fmt(r.typography.tracking[name])}em`);
  setScale('--pp-space-', r.spacing.scale, px => `${px}px`);
  for (const name of ['sm', 'md', 'lg', 'pill']) set(`--pp-radius-${name}`, `${r.radius[name]}px`);
  for (const name of ['flat', 'raised', 'overlay']) set(`--pp-shadow-${name}`, r.elevation[name]);
  set('--pp-border-width', `${r.elevation.border_width}px`);
  r.chart.categorical.forEach((hex, i) => set(`--pp-chart-cat-${i + 1}`, hex));
  r.chart.sequential.forEach((hex, i) => set(`--pp-chart-seq-${i + 1}`, hex));
  r.chart.diverging.forEach((hex, i) => set(`--pp-chart-div-${i + 1}`, hex));
  return vars;
}

const px = (value) => ({ value, unit: 'px' });
const colorValue = (hex) => ({
  colorSpace: 'srgb',
  components: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
  hex: hex.slice(0, 7).toLowerCase(),
  ...(hex.length === 9 ? { alpha: parseInt(hex.slice(7), 16) / 255 } : {}),
});
const color = (value) => ({ $type: 'color', $value: colorValue(value) });
const dim = (value) => ({ $type: 'dimension', $value: px(value) });
const indexed = (list, make) => Object.fromEntries(list.map((v, i) => [String(i + 1), make(v)]));

function parseShadow(value) {
  if (value === 'none') return [{ color: colorValue('#00000000'), offsetX: px(0), offsetY: px(0), blur: px(0), spread: px(0) }];
  return splitLayers(value).map((layer) => {
    const inset = layer.startsWith('inset');
    const body = inset ? layer.slice(5).trim() : layer;
    const colorPart = body.match(SHADOW_COLOR)[0];
    const lengths = body.slice(0, body.indexOf(colorPart)).trim().split(/\s+/).map((v) => parseFloat(v));
    let hex = colorPart.toLowerCase();
    let alpha;
    if (hex.startsWith('rgba')) {
      const [r, g, b, a] = colorPart.slice(5, -1).split(',').map((v) => parseFloat(v));
      hex = toHex([r, g, b]);
      alpha = a;
    }
    const [x, y, blur = 0, spread = 0] = lengths;
    return { color: { ...colorValue(hex), ...(alpha === undefined ? {} : { alpha }) }, offsetX: px(x), offsetY: px(y), blur: px(blur), spread: px(spread), ...(inset ? { inset: true } : {}) };
  });
}

const cssExt = (css) => ({ 'dev.sdcorejs': { css } });

function modeTokens(mode) {
  return {
    ...Object.fromEntries(MODE_COLOR_ROLES.map((role) => [role, color(mode[role])])),
    status: Object.fromEntries(STATUS_TONE_IDS.map((tone) => [tone, { fg: color(mode.status[tone].fg), bg: color(mode.status[tone].bg) }])),
  };
}

function toDtcg(theme) {
  const ty = theme.typography;
  return {
    $description: `${theme.name} theme tokens (schema 2). Generated from the theme; edit the theme or re-import this file.`,
    $extensions: {
      'dev.sdcorejs.theme': {
        schema_version: 2, id: theme.id, name: theme.name, direction: theme.direction, source_refs: [...theme.source_refs],
        expressiveness: Object.fromEntries(EXPRESSIVENESS_FLAGS.map((key) => [key, theme.expressiveness[key]])), density: theme.density, modes: THEME_MODES.filter((m) => theme.color[m]),
      },
    },
    color: Object.fromEntries(THEME_MODES.filter((m) => theme.color[m]).map((m) => [m, modeTokens(theme.color[m])])),
    typography: {
      family: Object.fromEntries(['body', 'heading', 'mono'].map((k) => [k, { $type: 'fontFamily', $value: splitStack(ty.family[k]), $extensions: cssExt(ty.family[k]) }])),
      scale: indexed(ty.scale, dim),
      weight: Object.fromEntries(Object.entries(ty.weight).map(([k, v]) => [k, { $type: 'fontWeight', $value: v }])),
      line_height: Object.fromEntries(Object.entries(ty.line_height).map(([k, v]) => [k, { $type: 'number', $value: v }])),
      tracking: Object.fromEntries(Object.entries(ty.tracking).map(([k, v]) => [k, { $type: 'number', $value: v, $description: 'Letter spacing in em.' }])),
    },
    spacing: { unit: dim(theme.spacing.unit), scale: indexed(theme.spacing.scale, dim) },
    radius: Object.fromEntries(['sm', 'md', 'lg', 'pill'].map((k) => [k, dim(theme.radius[k])])),
    elevation: {
      ...Object.fromEntries(['flat', 'raised', 'overlay'].map((k) => [k, { $type: 'shadow', $value: parseShadow(theme.elevation[k]), $extensions: cssExt(theme.elevation[k]) }])),
      border_width: dim(theme.elevation.border_width),
    },
    chart: {
      categorical: indexed(theme.chart.categorical, color),
      sequential: indexed(theme.chart.sequential, color),
      diverging: indexed(theme.chart.diverging, color),
    },
  };
}

function toCss(theme) {
  const block = (selector, mode) => `${selector}{\n${Object.entries(themeCssVariables(theme, { mode })).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;
  const parts = [`/* ${theme.name} (${theme.id}) theme tokens. Generated from the theme; edit the theme, not this file. */`, block(':root,[data-mode="light"]', 'light')];
  if (theme.color.dark) parts.push(block('[data-mode="dark"]', 'dark'));
  return `${parts.join('\n')}\n`;
}

/** Exports W3C DTCG JSON (an object) or CSS custom properties (a string). */
export function exportTokens(theme, { format } = {}) {
  assertTheme(theme);
  if (format === 'dtcg') return toDtcg(theme);
  if (format === 'css') return toCss(theme);
  throw new TypeError('exportTokens format must be dtcg or css');
}

// ---------------------------------------------------------------- contrast, distance and craft scale

/** Checks every mode against the contrast floors; high-contrast themes need 7:1 for text. */
export function checkThemeContrast(theme) {
  assertTheme(theme);
  const textMin = theme.direction === 'high-contrast' ? 7 : 4.5;
  const checks = [];
  const add = (mode, kind, pair, fg, bg, min) => checks.push({ mode, kind, pair, ratio: contrastRatio(fg, bg), min });
  for (const mode of THEME_MODES.filter((m) => theme.color[m])) {
    const c = theme.color[mode];
    for (const bg of ['bg', 'surface', 'surface_alt']) add(mode, 'text', `text/${bg}`, c.text, c[bg], textMin);
    for (const bg of ['bg', 'surface']) add(mode, 'text', `muted/${bg}`, c.muted, c[bg], textMin);
    add(mode, 'text', 'accent_text/accent', c.accent_text, c.accent, textMin);
    add(mode, 'text', 'accent/surface', c.accent, c.surface, textMin);
    add(mode, 'text', 'accent/surface_alt', c.accent, c.surface_alt, textMin);
    for (const tone of STATUS_TONE_IDS) add(mode, 'text', `status-${tone}`, c.status[tone].fg, c.status[tone].bg, textMin);
    add(mode, 'non-text', 'border/surface', c.border, c.surface, 3);
    add(mode, 'non-text', 'focus/bg', c.focus, c.bg, 3);
    add(mode, 'non-text', 'focus/surface', c.focus, c.surface, 3);
    // Series 1-3 carry most charts; later series rely on direct labels and the data table.
    theme.chart.categorical.slice(0, 3).forEach((hex, i) => add(mode, 'non-text', `chart-cat-${i + 1}/surface`, hex, c.surface, 3));
  }
  const failures = checks.filter((c) => c.ratio < c.min);
  return { ok: failures.length === 0, checks, failures };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lower = (v) => String(v).toLowerCase();
const DISTANCE_PREDICATES = freeze({
  typography: (a, b) => a.typography.family.body !== b.typography.family.body || a.typography.family.heading !== b.typography.family.heading ||
    a.typography.scale.length !== b.typography.scale.length || a.typography.scale.some((v, i) => Math.abs(v - b.typography.scale[i]) >= 2),
  spacing: (a, b) => a.spacing.unit !== b.spacing.unit || !same(a.spacing.scale, b.spacing.scale),
  density: (a, b) => a.density !== b.density,
  radius: (a, b) => Math.abs(a.radius.md - b.radius.md) >= 2 || a.radius.pill !== b.radius.pill,
  elevation: (a, b) => a.elevation.raised !== b.elevation.raised || a.elevation.border_width !== b.elevation.border_width,
  color: (a, b) => ['bg', 'surface', 'accent'].some((k) => lower(a.color.light[k]) !== lower(b.color.light[k])),
  status: (a, b) => STATUS_TONE_IDS.some((t) => lower(a.color.light.status[t].fg) !== lower(b.color.light.status[t].fg)),
  chart: (a, b) => [0, 1, 2].some((i) => lower(a.chart.categorical[i]) !== lower(b.chart.categorical[i])),
});

/** Number of token groups (0-8) that differ under the fixed predicate of table 2a. */
export function themeDistance(a, b) {
  assertTheme(a);
  assertTheme(b);
  return THEME_TOKEN_GROUPS.filter((group) => DISTANCE_PREDICATES[group](a, b)).length;
}

/** Craft scale with the same shape as CRAFT_SCALE_FALLBACK, derived from theme tokens. */
export function themeCraftScale(theme) {
  assertTheme(theme);
  const { scale } = theme.typography;
  const display = scale.filter((v) => v >= DISPLAY_MIN_PX);
  return {
    root_px: CRAFT_DEFAULTS.root_px,
    font_sizes_px: scale.filter((v) => v < DISPLAY_MIN_PX),
    display_sizes_px: display.length ? display : [...CRAFT_DEFAULTS.display_sizes_px],
    max_display_sizes_per_screen: CRAFT_DEFAULTS.max_display_sizes_per_screen,
    max_font_sizes: CRAFT_DEFAULTS.max_font_sizes,
    max_font_weights: CRAFT_DEFAULTS.max_font_weights,
    min_content_font_px: CRAFT_DEFAULTS.min_content_font_px,
    min_data_font_px: CRAFT_DEFAULTS.min_data_font_px,
    spacing_step_px: theme.spacing.unit,
    min_spacing_on_step_ratio: CRAFT_DEFAULTS.min_spacing_on_step_ratio,
    radii_px: [theme.radius.sm, theme.radius.md, theme.radius.lg],
    max_accent_hues: theme.expressiveness.multi_accent ? 3 : 1,
    status_tones: [...CRAFT_DEFAULTS.status_tones],
  };
}
