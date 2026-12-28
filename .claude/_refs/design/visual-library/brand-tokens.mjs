/**
 * Brand derivation and token import for theme v2 (architecture PC-001).
 *
 * - deriveTheme(brand, {base, mode}) builds a v2 theme from brand inputs on a
 *   base direction theme and repairs contrast, listing every adjustment.
 * - importTokens(input, {format, base}) maps W3C DTCG JSON or `--pp-*` CSS
 *   variables (the names exportTokens/themeCssVariables write) onto a base theme,
 *   reports unknown tokens and rejects malformed values with TypeError.
 *
 * Pure: imports only tokens.mjs; no clock, randomness or file access. Base
 * themes arrive as objects; library.mjs owns loading.
 */
import { MODE_COLOR_ROLES, STATUS_TONE_IDS, THEME_DENSITIES, THEME_MODES, checkThemeContrast, contrastRatio, exportTokens, validateTheme } from './tokens.mjs';

// tokens.mjs keeps freeze, isObject, isText, HEX6, GENERIC_FAMILIES, the colour
// helpers and splitStack private; these mirror them until it exports them.
const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) freeze(value[key]);
  }
  return value;
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const GENERIC_FAMILIES = freeze(['sans-serif', 'serif', 'monospace', 'system-ui']);
const ROOT_PX = 16;
const splitStack = (stack) => stack.split(',').map((part) => part.trim().replace(/^["']|["']$/g, ''));

// Input bounds: every reader stays linear and fails with TypeError past them.
const MAX_INPUT_CHARS = 65536; // CSS text or DTCG JSON text
const MAX_TOKENS = 1024; // CSS declarations or DTCG tokens
const MAX_NODES = 4096; // DTCG groups and tokens together
const MAX_DEPTH = 32; // DTCG group nesting
const MAX_ALIAS_LINKS = 32; // whole-value alias chain length
const MAX_VALUE_DEPTH = 8; // nesting inside one composite $value
const MAX_EXPANSIONS = 20000; // values visited while resolving composite aliases
const MAX_VALUE_CHARS = 1000; // one CSS value or DTCG string value

// ---------------------------------------------------------------- built-in base

const status = (pairs) => Object.fromEntries(STATUS_TONE_IDS.map((tone, i) => [tone, { fg: pairs[i][0], bg: pairs[i][1] }]));

/** Neutral brand base used when no base theme is passed. Light and dark, 4.5:1 throughout. */
const DEFAULT_BASE = freeze({
  schema_version: 2,
  id: 'brand',
  name: 'Brand',
  direction: 'brand',
  source_refs: ['sdcorejs-agent-in-house'],
  expressiveness: { gradient: false, multi_accent: false, centered_hero: false },
  color: {
    light: {
      bg: '#f5f6f8', surface: '#ffffff', surface_alt: '#eff1f4', text: '#14181f', muted: '#4d5562', border: '#878e9a',
      accent: '#2457a7', accent_text: '#ffffff', soft: '#e8eef8', focus: '#2457a7',
      status: status([['#344054', '#f2f4f7'], ['#1849a9', '#eff8ff'], ['#067647', '#ecfdf3'], ['#b54708', '#fffaeb'], ['#b42318', '#fef3f2']]),
    },
    dark: {
      bg: '#0c0f14', surface: '#13171e', surface_alt: '#1a1f28', text: '#e8ebf0', muted: '#a0a8b5', border: '#5f6878',
      accent: '#7fa8eb', accent_text: '#0c0f14', soft: '#1a2638', focus: '#93b6ef',
      status: status([['#d0d5dd', '#1d2939'], ['#84caff', '#102a56'], ['#75e0a7', '#053321'], ['#fec84b', '#4e1d09'], ['#fda29b', '#55160c']]),
    },
  },
  typography: {
    family: {
      body: 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif',
      heading: 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif',
      mono: 'ui-monospace,"SF Mono",Consolas,"Liberation Mono",monospace',
    },
    scale: [12, 13, 14, 16, 20, 24, 32, 40],
    weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
    line_height: { tight: 1.25, normal: 1.5, relaxed: 1.7 },
    tracking: { heading: -0.01, body: 0 },
  },
  spacing: { unit: 4, scale: [4, 8, 12, 16, 24, 32, 40, 48] },
  density: 'comfortable',
  radius: { sm: 4, md: 6, lg: 10, pill: 999 },
  elevation: { flat: 'none', raised: '0 1px 2px rgba(16,24,40,0.06), 0 1px 3px rgba(16,24,40,0.08)', overlay: '0 12px 32px rgba(16,24,40,0.16)', border_width: 1 },
  chart: {
    categorical: ['#2f6fd0', '#d0731f', '#13906b', '#7b5bd6', '#c7487a', '#6b7a1f', '#597087'],
    sequential: ['#dce7f8', '#aac6ef', '#75a1e2', '#3f78cf', '#1d4f9e'],
    diverging: ['#b1452c', '#e5a38f', '#eceef1', '#93b4e8', '#2a5fb8'],
  },
});

// ---------------------------------------------------------------- colour math

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`;
/** sRGB mix; t = 0 returns a, t = 1 returns b. */
const mix = (a, b, t) => { const x = channels(a); const y = channels(b); return toHex(x.map((c, i) => c + (y[i] - c) * t)); };
const linear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = (hex) => { const [r, g, b] = channels(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

function lab(hex) {
  const [r, g, b] = channels(hex).map(linear);
  const xyz = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = xyz.map(f);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const deltaE = (a, b) => { const x = lab(a); const y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

const passesAll = (hex, backgrounds, min) => backgrounds.every((bg) => contrastRatio(hex, bg) >= min);

function toHsl(hex) {
  const [r, g, b] = channels(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function fromHsl([h, s, l]) {
  if (s === 0) return toHex([l, l, l].map((v) => v * 255));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return toHex([hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map((v) => v * 255));
}

/**
 * Smallest HSL-lightness step (1 % increments, hue and saturation kept) that
 * reaches `min` against every background, or null when no lightness does.
 */
function adjustAgainst(hex, backgrounds, min) {
  if (passesAll(hex, backgrounds, min)) return hex;
  const [h, s, l] = toHsl(hex);
  const darkFirst = backgrounds.reduce((sum, bg) => sum + luminance(bg), 0) / backgrounds.length > 0.18;
  for (let step = 1; step <= 100; step += 1) {
    const darker = fromHsl([h, s, Math.max(0, l - step / 100)]);
    const lighter = fromHsl([h, s, Math.min(1, l + step / 100)]);
    for (const candidate of darkFirst ? [darker, lighter] : [lighter, darker]) if (passesAll(candidate, backgrounds, min)) return candidate;
  }
  return null;
}

// ---------------------------------------------------------------- adjustment log

function createLog() {
  const entries = new Map();
  return {
    record(path, from, to, reason) {
      if (from === to) return;
      const previous = entries.get(path);
      if (previous) {
        if (previous.from === to) entries.delete(path);
        else entries.set(path, { path, from: previous.from, to, reason });
      } else entries.set(path, { path, from, to, reason });
    },
    list: () => [...entries.values()].map((e) => ({ ...e })),
  };
}

const ratioText = (fg, bg) => `${contrastRatio(fg, bg)}:1`;

// ---------------------------------------------------------------- contrast repair

const modesOf = (theme) => THEME_MODES.filter((m) => theme.color[m]);
const floorOf = (theme) => (theme.direction === 'high-contrast' ? 7 : 4.5);

/**
 * Raises every pair checkThemeContrast measures to its floor (text pairs use
 * `floor`, non-text pairs 3:1). With `extras`, derived colours also keep muted
 * on surface_alt, text and accent on soft, and the accent on bg readable.
 */
function repairContrast(theme, floor, log, { extras = false } = {}) {
  const fix = (path, current, backgrounds, min, label) => {
    if (passesAll(current, backgrounds, min)) return current;
    const worst = backgrounds.reduce((a, b) => (contrastRatio(current, a) <= contrastRatio(current, b) ? a : b));
    const next = adjustAgainst(current, backgrounds, min);
    if (next === null) throw new TypeError(`${path} cannot reach ${min}:1 contrast`);
    log.record(path, current, next, `${label} contrast ${ratioText(current, worst)} is below ${min}:1; shifted ${luminance(next) < luminance(current) ? 'darker' : 'lighter'} to ${ratioText(next, worst)}`);
    return next;
  };
  for (let pass = 0; pass < 3; pass += 1) {
    for (const mode of modesOf(theme)) {
      const c = theme.color[mode];
      const at = (role) => `color.${mode}.${role}`;
      c.text = fix(at('text'), c.text, [c.bg, c.surface, c.surface_alt], floor, 'text/background');
      c.muted = fix(at('muted'), c.muted, extras ? [c.bg, c.surface, c.surface_alt] : [c.bg, c.surface], floor, 'muted/background');
      // The accent first reads on its surfaces; then its label picks the first
      // readable ink, and only if none reads is the accent moved once more.
      const accentGrounds = [c.surface, c.surface_alt, ...(extras ? [c.bg] : [])];
      c.accent = fix(at('accent'), c.accent, accentGrounds, floor, 'accent/surface');
      if (contrastRatio(c.accent_text, c.accent) < floor) {
        const candidates = mode === 'dark' ? [c.bg, '#000000', c.text, '#ffffff'] : ['#ffffff', c.surface, c.text, '#000000'];
        const best = candidates.find((hex) => contrastRatio(hex, c.accent) >= floor);
        if (best) {
          log.record(at('accent_text'), c.accent_text, best, `accent_text/accent contrast ${ratioText(c.accent_text, c.accent)} is below ${floor}:1; switched to a readable ink`);
          c.accent_text = best;
        } else c.accent = fix(at('accent'), c.accent, [...accentGrounds, c.accent_text], floor, 'accent_text/accent');
      }
      if (extras) c.soft = fix(at('soft'), c.soft, [c.text, c.accent], floor, 'text and accent on soft');
      for (const tone of STATUS_TONE_IDS) {
        const pair = c.status[tone];
        pair.fg = fix(at(`status.${tone}.fg`), pair.fg, [pair.bg], floor, `status-${tone}`);
      }
      c.border = fix(at('border'), c.border, [c.surface], 3, 'border/surface');
      c.focus = fix(at('focus'), c.focus, [c.bg, c.surface], 3, 'focus/background');
    }
    const surfaces = modesOf(theme).map((m) => theme.color[m].surface);
    theme.chart.categorical.slice(0, 3).forEach((hex, i) => {
      theme.chart.categorical[i] = fix(`chart.categorical.${i}`, hex, surfaces, 3, `chart series ${i + 1}/surface`);
    });
    const check = checkThemeContrast(theme);
    if (check.ok && (!extras || modesOf(theme).every((m) => extrasPass(theme.color[m], floor)))) return;
  }
  const failures = checkThemeContrast(theme).failures.map((f) => `${f.mode} ${f.pair}`);
  if (failures.length) throw new TypeError(`Theme cannot reach the contrast floor: ${failures.join(', ')}`);
}

const extrasPass = (c, floor) => passesAll(c.muted, [c.surface_alt], floor) && passesAll(c.text, [c.soft], floor) &&
  passesAll(c.accent, [c.soft, c.bg, c.surface_alt], floor);

// ---------------------------------------------------------------- input checks

function readHex(value, name) {
  if (typeof value !== 'string' || !HEX6.test(value)) throw new TypeError(`${name} must be a #rrggbb colour`);
  return value.toLowerCase();
}

function readFontStack(value, name) {
  const families = typeof value === 'string' ? value.split(',').map((part) => part.trim().replace(/^["']|["']$/g, '')) : [];
  if (!isText(value, 200) || !/^[A-Za-z0-9 ,'"-]+$/.test(value) || families.length > 8 || families.some((f) => !f) ||
    !GENERIC_FAMILIES.includes(families.at(-1))) {
    throw new TypeError(`${name} must be a system font stack ending in ${GENERIC_FAMILIES.join(', ')}`);
  }
  return value;
}

function readBase(base, name = 'base') {
  if (base === undefined) return structuredClone(DEFAULT_BASE);
  if (!isObject(base)) throw new TypeError(`${name} must be a theme v2 object`);
  const errors = validateTheme(base);
  if (errors.length) throw new TypeError(`${name} is not a valid theme: ${errors.join('; ')}`);
  const copy = structuredClone(base);
  delete copy.description;
  delete copy.adaptation;
  return copy;
}

function readMode(mode) {
  if (mode !== undefined && !THEME_MODES.includes(mode)) throw new TypeError(`mode must be ${THEME_MODES.join(' or ')}`);
  return mode;
}

const BRAND_KEYS = freeze([
  'name', 'primary', 'secondary', 'neutral', 'font_body', 'font_heading', 'radius', 'density', 'expressiveness',
  // Architecture PC-001 spelling, accepted as aliases.
  'brand_color', 'font_stack', 'base', 'mode',
]);

/** Two spellings of one input (PC-001 alias and brief name) must not disagree. */
function agree(a, b, nameA, nameB) {
  if (a !== undefined && b !== undefined && a !== b) throw new TypeError(`${nameA} and ${nameB} disagree; pass one of them`);
  return a ?? b;
}

const RADIUS_RULE = 'brand.radius must be a px integer from 0 to 32, or {sm, md, lg, pill?} with 0 <= sm <= md <= lg <= 32 and pill from 0 to 9999';

function readRadius(r) {
  if (Number.isInteger(r)) {
    if (r < 0 || r > 32) throw new TypeError(RADIUS_RULE);
    return { sm: Math.round(r / 2), md: r, lg: Math.min(32, Math.round(r * 1.5)) };
  }
  const px = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  if (!isObject(r) || !Object.keys(r).every((k) => ['sm', 'md', 'lg', 'pill'].includes(k)) || !['sm', 'md', 'lg'].every((k) => px(r[k], 32)) ||
    (r.pill !== undefined && !px(r.pill, 9999)) || !(r.sm <= r.md && r.md <= r.lg)) {
    throw new TypeError(RADIUS_RULE);
  }
  return { ...r };
}

function readBrand(brand) {
  if (!isObject(brand)) throw new TypeError('brand must be an object');
  const unknown = Object.keys(brand).filter((k) => !BRAND_KEYS.includes(k));
  if (unknown.length) throw new TypeError(`Unknown brand keys: ${unknown.join(', ')}`);
  const out = {};
  if (brand.name !== undefined && !isText(brand.name, 80)) throw new TypeError('brand.name must be text up to 80 characters');
  out.name = brand.name;
  const primary = brand.primary === undefined ? undefined : readHex(brand.primary, 'brand.primary');
  const brandColor = brand.brand_color === undefined ? undefined : readHex(brand.brand_color, 'brand.brand_color');
  out.primary = agree(primary, brandColor, 'brand.primary', 'brand.brand_color') ?? readHex(undefined, 'brand.primary');
  if (brand.secondary !== undefined) out.secondary = readHex(brand.secondary, 'brand.secondary');
  if (brand.neutral !== undefined) out.neutral = readHex(brand.neutral, 'brand.neutral');
  const body = agree(brand.font_body, brand.font_stack, 'brand.font_body', 'brand.font_stack');
  if (body !== undefined) out.font_body = readFontStack(body, 'brand.font_body');
  if (brand.font_heading !== undefined) out.font_heading = readFontStack(brand.font_heading, 'brand.font_heading');
  if (brand.radius !== undefined) out.radius = readRadius(brand.radius);
  if (brand.density !== undefined) {
    if (!THEME_DENSITIES.includes(brand.density)) throw new TypeError(`brand.density must be ${THEME_DENSITIES.join(', ')}`);
    out.density = brand.density;
  }
  if (brand.expressiveness !== undefined) {
    const ex = brand.expressiveness;
    const flags = ['gradient', 'multi_accent', 'centered_hero'];
    if (!isObject(ex) || !Object.keys(ex).every((k) => flags.includes(k)) || !Object.values(ex).every((v) => typeof v === 'boolean')) {
      throw new TypeError('brand.expressiveness must hold boolean gradient, multi_accent and centered_hero flags');
    }
    out.expressiveness = ex;
  }
  return out;
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 41).replace(/-+$/, '');

// ---------------------------------------------------------------- deriveTheme

/** Lab L* per neutral role. Fixed targets keep the same separation for any neutral, near-black to near-white. */
const NEUTRAL_LSTAR = freeze({
  light: { bg: 97, surface: 100, surface_alt: 94, text: 12, muted: 42, border: 60 },
  dark: { bg: 8, surface: 12, surface_alt: 16, text: 93, muted: 70, border: 46 },
});
const NEUTRAL_MAX_SATURATION = 0.35;

/** The colour with the neutral's hue and saturation whose Lab L* is closest to `target`. */
function atLightness(neutral, target) {
  const [h, s] = toHsl(neutral);
  const sat = Math.min(s, NEUTRAL_MAX_SATURATION);
  let lo = 0;
  let hi = 1;
  // L* rises with HSL lightness at a fixed hue and saturation.
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (lab(fromHsl([h, sat, mid]))[0] < target) lo = mid;
    else hi = mid;
  }
  const [a, b] = [fromHsl([h, sat, lo]), fromHsl([h, sat, hi])];
  return Math.abs(lab(a)[0] - target) <= Math.abs(lab(b)[0] - target) ? a : b;
}

/**
 * Neutral roles from a brand neutral: its hue and saturation (capped at 35 %
 * so neutrals stay neutral) at the fixed L* of each role. repairContrast then
 * fine-tunes any pair that still misses its floor.
 */
function neutralRoles(neutral, mode) {
  return Object.fromEntries(Object.entries(NEUTRAL_LSTAR[mode]).map(([role, target]) => [role, atLightness(neutral, target)]));
}

function applyAccent(theme, mode, primary, floor, log) {
  const c = theme.color[mode];
  const keepFocus = c.focus.toLowerCase() !== c.accent.toLowerCase();
  const grounds = [c.surface, c.bg, c.surface_alt];
  let accent = adjustAgainst(primary, grounds, floor);
  const textFor = (hex) => {
    const options = mode === 'dark' ? [c.bg, '#000000', '#ffffff'] : ['#ffffff', c.text, '#000000'];
    return options.find((o) => contrastRatio(o, hex) >= floor) ?? null;
  };
  let accentText = accent === null ? null : textFor(accent);
  if (accentText === null) {
    accentText = mode === 'dark' ? c.bg : '#ffffff';
    accent = adjustAgainst(accent ?? primary, [...grounds, accentText], floor);
  }
  if (accent === null) throw new TypeError(`brand.primary cannot reach ${floor}:1 on the ${mode} surfaces of the base theme`);
  const reasons = [];
  if (accent !== primary) {
    // Name the check that failed: a page ground the accent sits on, or the text that sits on the accent.
    const direction = luminance(accent) < luminance(primary) ? 'darker' : 'lighter';
    const ground = grounds.reduce((a, b) => contrastRatio(primary, a) <= contrastRatio(primary, b) ? a : b);
    const name = ground === c.surface ? 'surface' : ground === c.bg ? 'page background' : 'alternate surface';
    if (contrastRatio(primary, ground) < floor) {
      reasons.push(`brand primary ${primary} reaches ${ratioText(primary, ground)} on the ${mode} ${name}, below ${floor}:1 accent contrast; shifted ${direction} to ${ratioText(accent, ground)}`);
    } else {
      reasons.push(`no text colour reaches ${floor}:1 on brand primary ${primary} in ${mode} mode; shifted ${direction} so ${accentText} text reads at ${ratioText(accentText, accent)}`);
    }
  }

  // Soft: a visible tint of the accent that keeps text and accent readable on
  // top. When even the faintest tint fails, the accent steps further from the
  // surface; if no step helps, soft falls back to the surface and is logged.
  const [most, least] = SOFT_PERCENT[mode];
  const tintFor = (hex) => {
    for (let percent = most; percent >= least; percent -= 1) {
      const soft = mix(c.surface, hex, percent / 100);
      if (passesAll(c.text, [soft], floor) && passesAll(hex, [soft], floor)) return soft;
    }
    return null;
  };
  let soft = tintFor(accent);
  for (let step = 0, candidate = accent; soft === null && step < SOFT_STEPS; step += 1) {
    const [h, s, l] = toHsl(candidate);
    const next = fromHsl([h, s, Math.min(1, Math.max(0, l + (mode === 'dark' ? 0.02 : -0.02)))]);
    if (next === candidate) break;
    candidate = next;
    const ink = textFor(candidate);
    const tint = ink && passesAll(candidate, grounds, floor) ? tintFor(candidate) : null;
    if (tint) {
      reasons.push(`stepped ${mode === 'dark' ? 'lighter' : 'darker'} to ${candidate} so a visible soft tint keeps the accent at ${floor}:1`);
      accent = candidate;
      accentText = ink;
      soft = tint;
    }
  }
  if (accent !== primary) log.record(`color.${mode}.accent`, primary, accent, reasons.join('; '));
  if (soft === null) {
    log.record(`color.${mode}.soft`, c.soft, c.surface, `no ${least}-${most} % tint of accent ${accent} keeps text and accent at ${floor}:1; soft falls back to the surface colour`);
    soft = c.surface;
  }
  c.accent = accent;
  c.accent_text = accentText;
  c.soft = soft;
  if (!keepFocus) c.focus = accent;
}

/** Strongest and faintest soft tint (percent of accent over the surface) per mode. */
const SOFT_PERCENT = freeze({ light: [10, 4], dark: [20, 8] });
const SOFT_STEPS = 12;

const SERIES_DELTA = 20;
const SERIES_CONTRAST = 3;
/** Twelve evenly spaced hues that pad a palette when brand and base series run out. */
const HUE_WHEEL = freeze(Array.from({ length: 12 }, (_, i) => fromHsl([i / 12, 0.6, 0.45])));

/**
 * Picks series from `candidates` in order. Each candidate is made readable
 * first (3:1 on every mode surface, hue and saturation kept) and only then
 * compared, so it is kept when its repaired colour stays at least deltaE 20 from
 * every series already kept: contrast repair cannot leave look-alikes.
 */
function pickSeries(candidates, surfaces, count) {
  const kept = [];
  for (const source of candidates) {
    if (kept.length === count) break;
    const hex = adjustAgainst(source, surfaces, SERIES_CONTRAST);
    if (hex && kept.every((k) => deltaE(k.hex, hex) >= SERIES_DELTA)) kept.push({ source, hex });
  }
  return kept;
}

/**
 * Builds the categorical palette: `leads` (brand primary, then secondary) come
 * first, then the base series, the built-in base series and a hue wheel. The
 * palette keeps the base length (6 to 12 series). Every shifted series and a
 * secondary that reads like the primary are listed in the adjustment log.
 */
function deriveCategorical(theme, leads, log, { secondary } = {}) {
  const surfaces = modesOf(theme).map((m) => theme.color[m].surface);
  const count = Math.max(6, Math.min(12, theme.chart.categorical.length));
  const kept = pickSeries([...leads, ...theme.chart.categorical, ...DEFAULT_BASE.chart.categorical, ...HUE_WHEEL], surfaces, count);
  if (kept.length < 6) throw new TypeError('Brand colours leave fewer than six distinguishable chart series');
  theme.chart.categorical = kept.map((k) => k.hex);
  const secondaryDropped = secondary !== undefined && !kept.some((k) => k.source === secondary);
  kept.forEach(({ source, hex }, i) => {
    const path = `chart.categorical.${i}`;
    if (i === 1 && secondaryDropped) {
      const readable = adjustAgainst(secondary, surfaces, SERIES_CONTRAST);
      const reason = readable
        ? `brand secondary ${secondary} reads like the primary series once both reach ${SERIES_CONTRAST}:1 (deltaE ${deltaE(readable, kept[0].hex).toFixed(1)} < ${SERIES_DELTA}); series 2 uses ${hex} instead`
        : `brand secondary ${secondary} cannot reach ${SERIES_CONTRAST}:1 on every mode surface; series 2 uses ${hex} instead`;
      log.record(path, secondary, hex, reason);
    } else if (hex !== source) {
      const worst = Math.min(...surfaces.map((s) => contrastRatio(source, s)));
      log.record(path, source, hex, `chart series ${i + 1} ${source} reaches ${worst}:1 on a mode surface, below ${SERIES_CONTRAST}:1; shifted ${luminance(hex) < luminance(source) ? 'darker' : 'lighter'} to ${hex}`);
    }
  });
}

function deriveRamps(theme) {
  const surface = theme.color.light.surface;
  const lead = theme.chart.categorical[0];
  const sequential = [0.14, 0.32, 0.55, 0.8].map((t) => mix(surface, lead, t));
  sequential.push(mix(lead, '#000000', 0.3));
  theme.chart.sequential = sequential;
  const base = theme.chart.diverging;
  const middle = base[(base.length - 1) / 2] ?? '#eceef1';
  // The negative arm takes the candidate that differs most from the brand lead.
  const s = theme.color.light.status;
  const negative = [base[0], base.at(-1), s.danger.fg, s.info.fg, s.success.fg]
    .reduce((best, hex) => (deltaE(hex, lead) > deltaE(best, lead) ? hex : best));
  theme.chart.diverging = [negative, mix(surface, negative, 0.45), middle, mix(surface, lead, 0.45), lead];
  const lum = theme.chart.diverging.map(luminance);
  if (!(lum[0] < lum[1] && lum[1] < lum[2] && lum[4] < lum[3] && lum[3] < lum[2])) {
    theme.chart.diverging[2] = mix(surface, middle, 0.2);
  }
}

/**
 * Derives a v2 theme from brand inputs on a base direction theme.
 * brand: {name?, primary, secondary?, neutral?, font_body?, font_heading?, radius?, density?, expressiveness?}
 * options: {base?: themeV2, mode?: 'light' | 'dark'}; mode light drops the dark mode, dark adds one.
 * Returns {theme, adjustments: [{path, from, to, reason}]}. Deterministic.
 */
export function deriveTheme(brand, options = {}) {
  const input = readBrand(brand);
  if (!isObject(options) || !Object.keys(options).every((k) => ['base', 'mode'].includes(k))) throw new TypeError('deriveTheme options must be {base?, mode?}');
  const base = readBase(options.base ?? brand.base);
  if (options.base !== undefined && brand.base !== undefined && options.base !== brand.base &&
    JSON.stringify(base) !== JSON.stringify(readBase(brand.base, 'brand.base'))) {
    throw new TypeError('options.base and brand.base disagree; pass one of them');
  }
  const mode = readMode(agree(options.mode, brand.mode, 'options.mode', 'brand.mode'));
  const floor = floorOf(base);
  const log = createLog();
  const theme = base;
  const name = input.name ?? 'Brand';
  const id = slug(name);
  Object.assign(theme, {
    id: id && id !== 'brand' ? `brand-${id}` : 'brand',
    name,
    direction: 'brand',
    description: `Derived from brand colour ${input.primary} on the ${base.name} theme.`,
  });

  const modes = mode === 'light' ? ['light'] : mode === 'dark' ? ['light', 'dark'] : modesOf(theme);
  if (!modes.includes('dark')) delete theme.color.dark;
  else if (!theme.color.dark) theme.color.dark = structuredClone(DEFAULT_BASE.color.dark);
  for (const m of modes) {
    if (input.neutral) Object.assign(theme.color[m], neutralRoles(input.neutral, m));
    applyAccent(theme, m, input.primary, floor, log);
  }
  if (input.font_body) theme.typography.family.body = input.font_body;
  if (input.font_heading) theme.typography.family.heading = input.font_heading;
  if (input.radius) theme.radius = { ...theme.radius, ...input.radius };
  if (input.density) theme.density = input.density;
  if (input.expressiveness) theme.expressiveness = { ...theme.expressiveness, ...input.expressiveness };

  deriveCategorical(theme, [input.primary, ...(input.secondary ? [input.secondary] : [])], log, { secondary: input.secondary });
  repairContrast(theme, floor, log, { extras: true });
  // Settle the palette again after the repair: any series it moved is re-checked for look-alikes.
  deriveCategorical(theme, theme.chart.categorical, log);
  deriveRamps(theme);

  const errors = validateTheme(theme);
  if (errors.length) throw new TypeError(`Brand input does not form a valid theme: ${errors.join('; ')}`);
  return { theme, adjustments: log.list() };
}

// ---------------------------------------------------------------- token value readers

function parseColor(value, name) {
  if (typeof value === 'string') {
    const v = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(v)) return `#${[...v.slice(1)].map((c) => c + c).join('')}`.toLowerCase();
    if (/^#[0-9a-fA-F]{6}[fF]{2}$/.test(v)) return v.slice(0, 7).toLowerCase();
  } else if (isObject(value)) {
    if (value.components === undefined && typeof value.hex === 'string' && (value.alpha === undefined || value.alpha === 1)) return parseColor(value.hex, name);
    const c = value.components;
    if (value.colorSpace === 'srgb' && Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === 'number' && x >= 0 && x <= 1) &&
      (value.alpha === undefined || value.alpha === 1)) return toHex(c.map((x) => x * 255));
  }
  throw new TypeError(`${name} must be an opaque #rrggbb colour`);
}

const LENGTH = /^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z]+)?$/;

/** Splits a dimension into {amount, unit}; unit is null for a bare number. */
function splitDimension(value, name) {
  let amount;
  let unit = null;
  const text = typeof value === 'string' && value.length <= 64 ? value.trim() : null;
  if (typeof value === 'number') amount = value;
  else if (text !== null && LENGTH.test(text)) {
    const [, n, u] = text.match(LENGTH);
    amount = Number(n);
    unit = u ?? null;
  } else if (isObject(value) && typeof value.value === 'number' && typeof value.unit === 'string') {
    amount = value.value;
    unit = value.unit;
  } else throw new TypeError(`${name} must be a dimension`);
  if (!Number.isFinite(amount)) throw new TypeError(`${name} must be a finite dimension`);
  return { amount, unit };
}

/** A length in px: px, rem (16 px root) or a bare number of px. Negative values throw unless allowed. */
function parseLength(value, name, { negative = false } = {}) {
  const { amount, unit } = splitDimension(value, name);
  if (unit !== null && unit !== 'px' && unit !== 'rem') throw new TypeError(`${name} must be in px or rem, not ${unit}`);
  if (!negative && amount < 0) throw new TypeError(`${name} must not be negative`);
  return unit === 'rem' ? amount * ROOT_PX : amount;
}

/**
 * Letter spacing in em. Unitless numbers and em are taken as they are, and
 * negative tracking is valid. px and rem convert to em at the 16 px root and
 * return a note, so the import lists the conversion. Other units throw.
 */
function parseTracking(value, name) {
  const { amount, unit } = splitDimension(value, name);
  if (unit === null || unit === 'em') return { value: amount };
  if (unit !== 'px' && unit !== 'rem') throw new TypeError(`${name} tracking must be in em, not ${unit}`);
  const em = Math.round((unit === 'px' ? amount / ROOT_PX : amount) * 10000) / 10000;
  return { value: em, note: { from: `${amount}${unit}`, reason: `${name} ${amount}${unit} converted to ${em}em; theme tracking is in em at a ${ROOT_PX} px root` } };
}

const DTCG_WEIGHTS = freeze({
  thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, light: 300, normal: 400, regular: 400, book: 400,
  medium: 500, 'semi-bold': 600, 'demi-bold': 600, bold: 700, 'extra-bold': 800, 'ultra-bold': 800, black: 900, heavy: 900,
});
const CSS_WEIGHTS = freeze({ normal: 400, bold: 700 });

function parseWeight(value, name, keywords) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1000) return value;
  if (typeof value === 'string' && /^\d{3}$/.test(value.trim())) return Number(value.trim());
  if (typeof value === 'string' && Object.hasOwn(keywords, value.trim().toLowerCase())) return keywords[value.trim().toLowerCase()];
  throw new TypeError(`${name} must be a font weight`);
}

function parseNumber(value, name) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new TypeError(`${name} must be a number`);
}

function familyFromList(value, name) {
  if (typeof value === 'string' && value.length <= MAX_VALUE_CHARS) return value;
  if (Array.isArray(value) && value.length > 0 && value.length <= 16 && value.every((v) => typeof v === 'string' && v.trim() && v.length <= 120)) {
    return value.map((f) => (GENERIC_FAMILIES.includes(f) || /^-?[A-Za-z][A-Za-z0-9-]*$/.test(f) ? f : `"${f}"`)).join(',');
  }
  throw new TypeError(`${name} must be a font family list`);
}

/** DTCG shadow layers to a CSS box-shadow. Lengths are px or rem (16 px root); blur must not be negative. */
function shadowFromDtcg(value, name) {
  if (typeof value === 'string') {
    if (value.length > MAX_VALUE_CHARS) throw new TypeError(`${name} is longer than ${MAX_VALUE_CHARS} characters`);
    return value;
  }
  const layers = Array.isArray(value) ? value : [value];
  if (!layers.length || layers.length > 8 || !layers.every(isObject)) throw new TypeError(`${name} must be a shadow of 1 to 8 layers`);
  const parsed = layers.map((layer) => {
    let color = layer.color;
    if (isObject(color)) {
      const { alpha } = color;
      if (alpha !== undefined && (!Number.isFinite(alpha) || alpha < 0 || alpha > 1)) throw new TypeError(`${name} invalid shadow alpha`);
      color = parseColor({ ...color, alpha: 1 }, name);
      if (alpha !== undefined) {
        const byte = Math.round(alpha * 255);
        if (byte / 255 === alpha) color += byte.toString(16).padStart(2, '0');
        else {
          // CSS shadow validation accepts decimals. Expand tiny values without rounding them to a byte.
          const [digits, exponent] = String(alpha).split('e-');
          const opacity = exponent ? '0.' + '0'.repeat(Number(exponent) - 1) + digits.replace('.', '') : digits;
          color = `rgba(${channels(color).join(',')},${opacity})`;
        }
      }
    } else if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/.test(color)) throw new TypeError(`${name} shadow colour must be hex`);
    const len = (key) => (layer[key] === undefined ? 0 : parseLength(layer[key], `${name} shadow ${key}`, { negative: key !== 'blur' }));
    return { inset: layer.inset === true, x: len('offsetX'), y: len('offsetY'), blur: len('blur'), spread: len('spread'), color: color.toLowerCase() };
  });
  if (parsed.length === 1 && !parsed[0].inset && parsed[0].x === 0 && parsed[0].y === 0 && parsed[0].blur === 0 && parsed[0].spread === 0 && parsed[0].color.endsWith('00') && parsed[0].color.length === 9) return 'none';
  return parsed.map((p) => `${p.inset ? 'inset ' : ''}${p.x}px ${p.y}px ${p.blur}px ${p.spread}px ${p.color}`).join(', ');
}

/** The DTCG $value exportTokens writes for a CSS box-shadow (tokens.mjs keeps parseShadow private), or null. */
function exportedShadow(css) {
  const probe = structuredClone(DEFAULT_BASE);
  probe.elevation.raised = css;
  try {
    return exportTokens(probe, { format: 'dtcg' }).elevation.raised.$value;
  } catch {
    return null;
  }
}

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const staleNote = (name, css) => ({ from: css, reason: `${name} $value no longer matches its css extension; the edited $value wins` });

/** A font family: the css extension keeps its quoting only while it still lists the $value families. */
function familyValue(value, css, name) {
  const fromValue = familyFromList(value, name);
  if (typeof css !== 'string' || css.length > MAX_VALUE_CHARS) return { value: fromValue };
  const listed = Array.isArray(value) ? value.map((f) => f.trim()) : splitStack(value);
  return sameList(splitStack(css), listed) ? { value: css } : { value: fromValue, note: staleNote(name, css) };
}

/** A shadow: the css extension is used only while it exports to the same layers as $value. */
function shadowValue(value, css, name) {
  const fromValue = shadowFromDtcg(value, name);
  if (typeof css !== 'string' || css.length > MAX_VALUE_CHARS) return { value: fromValue };
  const exported = typeof value === 'string' ? null : exportedShadow(css);
  const same = typeof value === 'string' ? value === css : exported !== null && shadowFromDtcg(exported, name) === fromValue;
  return same ? { value: css } : { value: fromValue, note: staleNote(name, css) };
}

// ---------------------------------------------------------------- token targets

const INDEX = /^[1-9]\d?$/;

/** Maps a DTCG path (array of keys) to {path, kind, list?, index?} or null. */
function dtcgTarget(parts) {
  const [a, b, c, d, e] = parts;
  const n = parts.length;
  if (a === 'color' && THEME_MODES.includes(b)) {
    if (n === 3 && MODE_COLOR_ROLES.includes(c)) return { path: `color.${b}.${c}`, kind: 'color', mode: b };
    if (n === 5 && c === 'status' && STATUS_TONE_IDS.includes(d) && ['fg', 'bg'].includes(e)) return { path: `color.${b}.status.${d}.${e}`, kind: 'color', mode: b };
    return null;
  }
  if (a === 'typography' && n === 3) {
    if (b === 'family' && ['body', 'heading', 'mono'].includes(c)) return { path: `typography.family.${c}`, kind: 'fontFamily' };
    if (b === 'scale' && INDEX.test(c)) return { path: 'typography.scale', kind: 'size', list: true, index: Number(c) };
    if (b === 'weight' && ['regular', 'medium', 'semibold', 'bold'].includes(c)) return { path: `typography.weight.${c}`, kind: 'fontWeight' };
    if (b === 'line_height' && ['tight', 'normal', 'relaxed'].includes(c)) return { path: `typography.line_height.${c}`, kind: 'number' };
    if (b === 'tracking' && ['heading', 'body'].includes(c)) return { path: `typography.tracking.${c}`, kind: 'tracking' };
    return null;
  }
  if (a === 'spacing') {
    if (n === 2 && b === 'unit') return { path: 'spacing.unit', kind: 'size' };
    if (n === 3 && b === 'scale' && INDEX.test(c)) return { path: 'spacing.scale', kind: 'size', list: true, index: Number(c) };
    return null;
  }
  if (a === 'radius' && n === 2 && ['sm', 'md', 'lg', 'pill'].includes(b)) return { path: `radius.${b}`, kind: 'size' };
  if (a === 'elevation' && n === 2) {
    if (['flat', 'raised', 'overlay'].includes(b)) return { path: `elevation.${b}`, kind: 'shadow' };
    if (b === 'border_width') return { path: 'elevation.border_width', kind: 'size' };
    return null;
  }
  if (a === 'chart' && n === 3 && ['categorical', 'sequential', 'diverging'].includes(b) && INDEX.test(c)) return { path: `chart.${b}`, kind: 'color', list: true, index: Number(c) };
  return null;
}

const DTCG_TYPES = freeze({ color: ['color'], fontFamily: ['fontFamily'], size: ['dimension'], fontWeight: ['fontWeight'], number: ['number'], tracking: ['number', 'dimension'], shadow: ['shadow'] });

const COLOR_VARS = freeze({
  '--pp-bg': 'bg', '--pp-surface': 'surface', '--pp-surface-alt': 'surface_alt', '--pp-text': 'text', '--pp-muted': 'muted', '--pp-border': 'border',
  '--pp-accent': 'accent', '--pp-accent_text': 'accent_text', '--pp-soft': 'soft', '--pp-focus': 'focus',
});

const DERIVED_VARS = freeze(['--pp-control-border']);

/** Maps a CSS custom property to a target, an alias {alias: true} or null. */
function cssTarget(name, mode) {
  if (Object.hasOwn(COLOR_VARS, name)) return { path: `color.${mode}.${COLOR_VARS[name]}`, kind: 'color', mode };
  let m;
  if ((m = name.match(/^--pp-status-(neutral|info|success|warning|danger)-(fg|bg)$/))) return { path: `color.${mode}.status.${m[1]}.${m[2]}`, kind: 'color', mode };
  if ((m = name.match(/^--pp-(success|warning|danger|info)$/))) return { path: `color.${mode}.status.${m[1]}.fg`, kind: 'color', mode, alias: true };
  if (name === '--pp-font') return { path: 'typography.family.body', kind: 'fontFamily', alias: true };
  if ((m = name.match(/^--pp-font-(body|heading|mono)$/))) return { path: `typography.family.${m[1]}`, kind: 'fontFamily' };
  if ((m = name.match(/^--pp-type-([1-9]\d?)$/))) return { path: 'typography.scale', kind: 'size', list: true, index: Number(m[1]) };
  if ((m = name.match(/^--pp-(fs|display)-(\d{1,3})$/))) return { path: 'typography.scale', kind: 'size', alias: true, legacyPx: Number(m[2]) };
  if ((m = name.match(/^--pp-weight-(regular|medium|semibold|bold)$/))) return { path: `typography.weight.${m[1]}`, kind: 'fontWeight' };
  if ((m = name.match(/^--pp-lh-(tight|normal|relaxed)$/))) return { path: `typography.line_height.${m[1]}`, kind: 'number' };
  if ((m = name.match(/^--pp-tracking-(heading|body)$/))) return { path: `typography.tracking.${m[1]}`, kind: 'tracking' };
  if ((m = name.match(/^--pp-space-([1-9]\d?)$/))) return { path: 'spacing.scale', kind: 'size', list: true, index: Number(m[1]) };
  if ((m = name.match(/^--pp-radius-(sm|md|lg|pill)$/))) return { path: `radius.${m[1]}`, kind: 'size' };
  if ((m = name.match(/^--pp-radius-(\d{1,2})$/))) return { path: 'radius', kind: 'size', alias: true, legacyPx: Number(m[1]) };
  if ((m = name.match(/^--pp-shadow-(flat|raised|overlay)$/))) return { path: `elevation.${m[1]}`, kind: 'shadow' };
  if (name === '--pp-border-width') return { path: 'elevation.border_width', kind: 'size' };
  if ((m = name.match(/^--pp-chart-(cat|seq|div)-([1-9]\d?)$/))) {
    return { path: `chart.${{ cat: 'categorical', seq: 'sequential', div: 'diverging' }[m[1]]}`, kind: 'color', list: true, index: Number(m[2]) };
  }
  return null;
}

/** Drops a trailing !important without a backtracking regex. */
function withoutImportant(raw) {
  const value = raw.trimEnd();
  return value.slice(-10).toLowerCase() === '!important' ? value.slice(0, -10).trimEnd() : value;
}

/** Parses a CSS value for a target kind: {value, note?}. */
function cssValue(kind, raw, name) {
  if (raw.length > MAX_VALUE_CHARS) throw new TypeError(`${name} value is longer than ${MAX_VALUE_CHARS} characters`);
  const value = withoutImportant(raw);
  switch (kind) {
    case 'color': return { value: parseColor(value, name) };
    case 'fontFamily': return { value };
    case 'size': return { value: parseLength(value, name) };
    case 'fontWeight': return { value: parseWeight(value, name, CSS_WEIGHTS) };
    case 'number':
      if (!/^\d+(?:\.\d+)?$/.test(value)) throw new TypeError(`${name} must be a unitless number`);
      return { value: Number(value) };
    case 'tracking': return parseTracking(value, name);
    case 'shadow': return { value };
    default: throw new TypeError(`${name} has an unsupported value`);
  }
}

// ---------------------------------------------------------------- readers

const RESERVED_NAME = /[.{}]/;
const REF = /^\{([^{}]+)\}$/;
const isRef = (value) => typeof value === 'string' && value.length <= 256 && REF.test(value);

/**
 * Collects DTCG tokens with an explicit stack: depth, node count and token
 * count are bounded, so deep, huge or self-referencing input ends in TypeError.
 */
function collectLeaves(doc) {
  const leaves = [];
  const stack = [{ node: doc, parts: [], type: undefined }];
  let nodes = 0;
  while (stack.length) {
    const { node, parts, type: inherited } = stack.pop();
    const where = parts.join('.') || '(root)';
    if (!isObject(node)) throw new TypeError(`DTCG group ${where} must be an object`);
    nodes += 1;
    if (nodes > MAX_NODES) throw new TypeError(`DTCG input has more than ${MAX_NODES} groups and tokens`);
    const type = typeof node.$type === 'string' ? node.$type : inherited;
    if (Object.hasOwn(node, '$value')) {
      if (leaves.length >= MAX_TOKENS) throw new TypeError(`DTCG input has more than ${MAX_TOKENS} tokens`);
      leaves.push({ parts, name: where, node, type });
      continue;
    }
    if (parts.length >= MAX_DEPTH) throw new TypeError(`DTCG groups nest deeper than ${MAX_DEPTH} levels at ${where.slice(0, 120)} (or refer back to themselves)`);
    const keys = Object.keys(node).filter((key) => !key.startsWith('$'));
    if (nodes + stack.length + keys.length > MAX_NODES) throw new TypeError(`DTCG input has more than ${MAX_NODES} groups and tokens`);
    for (const key of keys) {
      if (RESERVED_NAME.test(key)) throw new TypeError(`DTCG name "${key.slice(0, 60)}" in ${where.slice(0, 120)} must not contain ".", "{" or "}"`);
    }
    for (let i = keys.length - 1; i >= 0; i -= 1) stack.push({ node: node[keys[i]], parts: [...parts, keys[i]], type });
  }
  return leaves;
}

function readDtcg(input) {
  let doc = input;
  if (typeof input === 'string') {
    if (input.length > MAX_INPUT_CHARS) throw new TypeError(`DTCG input is longer than ${MAX_INPUT_CHARS} characters`);
    try { doc = JSON.parse(input); } catch { throw new TypeError('DTCG input must be valid JSON'); }
  }
  if (!isObject(doc)) throw new TypeError('DTCG input must be a token object');
  const leaves = collectLeaves(doc);
  const byName = new Map(leaves.map((leaf) => [leaf.name, leaf]));

  /** Follows a whole-value alias chain; a cycle reports its chain, a long chain its own error. */
  const follow = (leaf) => {
    const chain = [leaf.name];
    let current = leaf;
    let type = leaf.type;
    while (isRef(current.node.$value)) {
      const ref = current.node.$value.slice(1, -1);
      if (chain.includes(ref)) throw new TypeError(`${leaf.name} has an alias cycle: ${[...chain, ref].join(' -> ')}`);
      if (chain.length > MAX_ALIAS_LINKS) throw new TypeError(`${leaf.name} has an alias chain longer than ${MAX_ALIAS_LINKS} links`);
      const target = byName.get(ref);
      if (!target) throw new TypeError(`${current.name} refers to an unknown token {${ref}}`);
      chain.push(ref);
      current = target;
      type = type ?? target.type;
    }
    return { value: current.node.$value, type, node: current.node, chain };
  };

  /** Resolves aliases inside composite values (shadow layers, family lists), with a bounded budget. */
  let expansions = 0;
  const expand = (value, owner, visiting, level) => {
    expansions += 1;
    if (expansions > MAX_EXPANSIONS) throw new TypeError(`DTCG aliases expand to more than ${MAX_EXPANSIONS} values`);
    if (level > MAX_VALUE_DEPTH) throw new TypeError(`${owner} has a value nested deeper than ${MAX_VALUE_DEPTH} levels`);
    if (isRef(value)) {
      const ref = value.slice(1, -1);
      if (visiting.includes(ref)) throw new TypeError(`${owner} has an alias cycle: ${[...visiting, ref].join(' -> ')}`);
      const target = byName.get(ref);
      if (!target) throw new TypeError(`${owner} refers to an unknown token {${ref}}`);
      const resolved = follow(target);
      const loop = resolved.chain.find((n) => visiting.includes(n));
      if (loop) throw new TypeError(`${owner} has an alias cycle: ${[...visiting, ...resolved.chain.slice(0, resolved.chain.indexOf(loop) + 1)].join(' -> ')}`);
      return expand(resolved.value, owner, [...visiting, ...resolved.chain], level + 1);
    }
    if (Array.isArray(value)) return value.map((v) => expand(v, owner, visiting, level + 1));
    if (isObject(value)) return Object.fromEntries(Object.keys(value).map((k) => [k, expand(value[k], owner, visiting, level + 1)]));
    return value;
  };

  const records = [];
  const unknown = new Set();
  for (const leaf of leaves) {
    const { name } = leaf;
    const target = dtcgTarget(leaf.parts);
    if (!target) { unknown.add(name); continue; }
    const resolved = follow(leaf);
    const value = expand(resolved.value, name, resolved.chain, 0);
    const { type, node } = resolved;
    if (type !== undefined && !DTCG_TYPES[target.kind].includes(type)) throw new TypeError(`${name} must be a ${DTCG_TYPES[target.kind][0]} token, not ${type}`);
    const css = node.$extensions?.['dev.sdcorejs']?.css;
    let parsed;
    switch (target.kind) {
      case 'color': parsed = { value: parseColor(value, name) }; break;
      case 'fontFamily': parsed = familyValue(value, css, name); break;
      case 'size': parsed = { value: parseLength(value, name) }; break;
      case 'fontWeight': parsed = { value: parseWeight(value, name, DTCG_WEIGHTS) }; break;
      case 'number': parsed = { value: parseNumber(value, name) }; break;
      case 'tracking': parsed = parseTracking(value, name); break;
      case 'shadow': parsed = shadowValue(value, css, name); break;
      default: throw new TypeError(`${name} has an unsupported type`);
    }
    records.push({ token: name, ...target, ...parsed });
  }
  const meta = doc.$extensions?.['dev.sdcorejs.theme'];
  return { records, unknown: [...unknown], meta: isObject(meta) ? meta : null };
}

/**
 * The mode a rule block applies to: `:root` and `[data-mode="light"]` are
 * light, `[data-mode="dark"]` is dark (quotes optional), and a comma list may
 * join selectors of one mode. Any other selector, or a list mixing modes,
 * returns null so its declarations are reported instead of applied.
 */
function cssBlockMode(selector) {
  const modes = selector.split(',').map((part) => {
    const compact = part.replace(/\s+/g, '');
    if (compact === ':root') return 'light';
    const match = /^\[data-mode=(?:"(light|dark)"|'(light|dark)'|(light|dark))\]$/.exec(compact);
    return match ? match.slice(1).find(Boolean) : null;
  });
  return modes.every((m) => m === modes[0]) ? modes[0] : null;
}

/** Removes comments with an indexOf scan; an unterminated comment throws. */
function stripComments(input) {
  const parts = [];
  let at = 0;
  for (;;) {
    const start = input.indexOf('/*', at);
    if (start === -1) { parts.push(input.slice(at)); return parts.join(''); }
    const end = input.indexOf('*/', start + 2);
    if (end === -1) throw new TypeError('CSS input has an unterminated comment');
    parts.push(input.slice(at, start), ' ');
    at = end + 2;
  }
}

const excerpt = (text) => (text.length > 80 ? `${text.slice(0, 77)}...` : text);

/** Splits flat rule blocks with a linear brace scan. A nested block names its at-rule or selector. */
function cssRuleBlocks(text) {
  if (!text.includes('{') && !text.includes('}')) return [{ selector: ':root', body: text }];
  const blocks = [];
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at);
    const close = text.indexOf('}', at);
    if (open === -1) {
      if (close !== -1) throw new TypeError('CSS input has a "}" without a matching "{"');
      if (text.slice(at).trim()) throw new TypeError(`CSS declarations "${excerpt(text.slice(at).trim())}" sit outside a rule block`);
      break;
    }
    if (close !== -1 && close < open) throw new TypeError('CSS input has a "}" without a matching "{"');
    const selector = text.slice(at, open).trim().replace(/\s+/g, ' ');
    const inner = text.indexOf('{', open + 1);
    if (inner !== -1 && (close === -1 || inner < close)) {
      const what = selector.startsWith('@') ? `at-rule "${excerpt(selector)}"` : `selector "${excerpt(selector)}"`;
      throw new TypeError(`CSS ${what} nests rule blocks; put light tokens in :root or [data-mode="light"] and dark tokens in [data-mode="dark"]`);
    }
    if (close === -1) throw new TypeError(`CSS block "${excerpt(selector)}" is not closed`);
    if (!selector) throw new TypeError('A CSS rule block needs a selector');
    blocks.push({ selector, body: text.slice(open + 1, close) });
    at = close + 1;
  }
  return blocks;
}

function readCss(input) {
  if (typeof input !== 'string') throw new TypeError('CSS input must be a string of custom properties');
  if (input.length > MAX_INPUT_CHARS) throw new TypeError(`CSS input is longer than ${MAX_INPUT_CHARS} characters`);
  const blocks = cssRuleBlocks(stripComments(input));
  const records = [];
  const unknown = new Set();
  let count = 0;
  for (const block of blocks) {
    const mode = cssBlockMode(block.selector);
    const scaleEnds = new Map();
    for (const part of block.body.split(';')) {
      const declaration = part.trim();
      if (!declaration) continue;
      count += 1;
      if (count > MAX_TOKENS) throw new TypeError(`CSS input has more than ${MAX_TOKENS} declarations`);
      const colon = declaration.indexOf(':');
      if (colon < 1) throw new TypeError(`Malformed CSS declaration: ${excerpt(declaration)}`);
      const name = declaration.slice(0, colon).trim();
      const raw = declaration.slice(colon + 1).trim();
      // Theme CSS sets tokens only under :root and data-mode selectors; other blocks are reported with their selector.
      if (!mode) { unknown.add(`${block.selector} ${name}`); continue; }
      // A derived variable (the control border is computed from border and text) maps to no token.
      if (DERIVED_VARS.includes(name)) continue;
      const target = name.startsWith('--') ? cssTarget(name, mode) : null;
      if (!target) { unknown.add(name); continue; }
      if (!raw) throw new TypeError(`${name} has no value`);
      // Only the exact trailing layout aliases emitted by themeCssVariables
      // are derived. An arbitrary var(), missing source or cycle still fails.
      const step = name.match(/^(--pp-(?:type|space)-)([1-9]\d?)$/);
      if (step) {
        const last = scaleEnds.get(step[1]);
        if (last >= 6 && last < target.index && target.index <= 8 && raw === `var(${step[1]}${last})`) continue;
        scaleEnds.set(step[1], Math.max(last ?? 0, target.index));
      }
      records.push({ token: name, ...target, ...cssValue(target.kind, raw, name), fromDark: mode === 'dark' });
    }
  }
  return { records, unknown: [...unknown], meta: null };
}

// ---------------------------------------------------------------- importTokens

const setPath = (obj, path, value) => {
  const parts = path.split('.');
  let target = obj;
  for (const part of parts.slice(0, -1)) target = target[part];
  target[parts.at(-1)] = value;
};
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

function wholePx(value, path, log) {
  if (Number.isInteger(value)) return value;
  const rounded = Math.round(value);
  log.record(path, value, rounded, `${path} ${value}px rounded to ${rounded}px; theme sizes are whole pixels`);
  return rounded;
}

/**
 * Maps DTCG JSON (object or JSON string) or `--pp-*` CSS variables onto a base
 * theme (default: the built-in brand base). Unknown tokens are reported, not
 * fatal; malformed values and input throw TypeError. Lists (type scale,
 * spacing scale, chart palettes) are replaced as a whole and must be indexed
 * from 1 without gaps. A complete export (every light colour role) declares its
 * own modes; partial input keeps the base modes and adds dark when it sets dark
 * tokens. CSS is read from bare declarations and from `:root`,
 * `[data-mode="light"]` and `[data-mode="dark"]` blocks; the last duplicate
 * within a mode wins. Declarations under any other selector are skipped and
 * reported in `unknown` as "<selector> <name>".
 * Returns {theme, mapped: [{token, path}], unknown: [token], adjustments}.
 */
export function importTokens(input, options = {}) {
  if (!isObject(options) || !Object.keys(options).every((k) => ['format', 'base'].includes(k))) throw new TypeError('importTokens options must be {format, base?}');
  const { format } = options;
  if (format !== 'dtcg' && format !== 'css') throw new TypeError('importTokens format must be dtcg or css');
  const theme = readBase(options.base);
  const { records, unknown, meta } = format === 'dtcg' ? readDtcg(input) : readCss(input);
  const log = createLog();
  const mapped = [];
  const seen = new Set();
  for (const r of records) {
    const path = r.list ? `${r.path}.${r.index - 1}` : r.path;
    const key = `${r.token}\0${path}`;
    if (!seen.has(key)) { seen.add(key); mapped.push({ token: r.token, path }); }
  }

  if (meta) {
    for (const key of ['id', 'name', 'direction', 'density']) if (meta[key] !== undefined) theme[key] = meta[key];
    if (meta.source_refs !== undefined) theme.source_refs = Array.isArray(meta.source_refs) ? [...meta.source_refs] : meta.source_refs;
    if (meta.expressiveness !== undefined) theme.expressiveness = isObject(meta.expressiveness) ? { ...meta.expressiveness } : meta.expressiveness;
  }

  // Modes.
  const inputModes = new Set(records.filter((r) => r.mode).map((r) => r.mode));
  const lightRoles = new Set(records.filter((r) => r.mode === 'light' && !r.alias && /^color\.light\.[a-z_]+$/.test(r.path)).map((r) => r.path));
  const complete = MODE_COLOR_ROLES.every((role) => lightRoles.has(`color.light.${role}`));
  let modes;
  if (meta && Array.isArray(meta.modes)) {
    if (!meta.modes.every((m) => THEME_MODES.includes(m)) || !meta.modes.includes('light')) throw new TypeError('DTCG theme modes must include light and only list light or dark');
    modes = new Set([...meta.modes, ...inputModes]);
  } else modes = complete ? new Set(['light', ...inputModes]) : new Set([...modesOf(theme), ...inputModes]);
  if (!modes.has('dark')) delete theme.color.dark;
  else if (!theme.color.dark) theme.color.dark = structuredClone(DEFAULT_BASE.color.dark);

  // Leaf values: specific tokens win over legacy aliases; the light copy of a
  // mode-independent CSS token wins over its dark-block copy; within each of
  // those groups the last declaration wins, as in CSS.
  const byPrecedence = (list) => [
    ...list.filter((x) => !x.fromDark || x.mode).reverse(),
    ...list.filter((x) => x.fromDark && !x.mode).reverse(),
  ];
  const direct = records.filter((r) => !r.alias && !r.list);
  const assigned = new Set();
  // A note (tracking unit conversion, stale css extension) is logged with the value it produced.
  const assign = (r, value) => {
    assigned.add(r.path);
    setPath(theme, r.path, value);
    if (r.note) log.record(r.path, r.note.from, value, r.note.reason);
  };
  for (const r of byPrecedence(direct)) {
    if (!assigned.has(r.path)) assign(r, r.kind === 'size' ? wholePx(r.value, r.path, log) : r.value);
  }
  for (const r of byPrecedence(records.filter((x) => x.alias && x.kind !== 'size'))) {
    if (!assigned.has(r.path)) assign(r, r.value);
  }

  // Lists replace the base list as a whole.
  const lists = new Map();
  for (const r of records.filter((x) => x.list)) {
    if (!lists.has(r.path)) lists.set(r.path, new Map());
    const entries = lists.get(r.path);
    // Last wins within a mode; a light entry is never replaced by a dark-block copy.
    const previous = entries.get(r.index);
    if (!previous || !r.fromDark || previous.fromDark) entries.set(r.index, { value: r.value, fromDark: Boolean(r.fromDark) });
  }
  for (const [path, entries] of lists) {
    const indices = [...entries.keys()].sort((a, b) => a - b);
    if (indices.some((index, i) => index !== i + 1)) throw new TypeError(`${path} entries must be indexed from 1 without gaps`);
    const valueAt = (index) => entries.get(index).value;
    setPath(theme, path, indices.map((index) => (path.startsWith('chart.') ? valueAt(index) : wholePx(valueAt(index), `${path}.${index - 1}`, log))));
  }
  // Legacy size aliases fill a type scale or radii only when the specific tokens are absent.
  const legacyType = records.filter((r) => r.alias && r.path === 'typography.scale').map((r) => r.legacyPx);
  if (!lists.has('typography.scale') && legacyType.length) theme.typography.scale = [...new Set(legacyType)].sort((a, b) => a - b);
  const legacyRadii = [...new Set(records.filter((r) => r.alias && r.path === 'radius').map((r) => r.legacyPx))].sort((a, b) => a - b);
  if (legacyRadii.length === 3 && !['sm', 'md', 'lg'].some((k) => assigned.has(`radius.${k}`))) [theme.radius.sm, theme.radius.md, theme.radius.lg] = legacyRadii;

  // Spacing unit: CSS carries only the steps, so the unit is their common step.
  const scale = theme.spacing.scale;
  if (lists.has('spacing.scale') && !assigned.has('spacing.unit')) {
    const step = scale.reduce((a, b) => gcd(a, b));
    const unit = [8, 7, 6, 5, 4, 3, 2].find((d) => step % d === 0);
    if (unit) theme.spacing.unit = unit;
  }
  const unit = theme.spacing.unit;
  if (Number.isInteger(unit) && unit >= 2 && scale.some((v) => v % unit !== 0)) {
    theme.spacing.scale = scale.map((v, i) => {
      const next = Math.max(unit, Math.round(v / unit) * unit);
      if (next !== v) log.record(`spacing.scale.${i}`, v, next, `spacing step ${v}px rounded to the ${unit}px spacing unit`);
      return next;
    });
  }

  const before = validateTheme(theme);
  if (before.length) throw new TypeError(`Imported tokens do not form a valid theme: ${before.join('; ')}`);
  repairContrast(theme, floorOf(theme), log);
  const errors = validateTheme(theme);
  if (errors.length) throw new TypeError(`Imported tokens do not form a valid theme: ${errors.join('; ')}`);
  return { theme, mapped, unknown, adjustments: log.list() };
}
