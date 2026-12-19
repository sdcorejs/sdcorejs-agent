/**
 * Visual craft probe and scorer.
 *
 * Pure ES module: it imports nothing, and the visual-library renderer never
 * imports it. The rule text lives in `_refs/design/uiux/craft.md`; the rubric,
 * tolerance bands and finding mapping live in `review-visual-craft.md`.
 *
 * - `collectCraftRecords` runs inside a rendered page (for example through
 *   `page.evaluate(collectCraftRecords, { region, limit })`) and reads the DOM
 *   and computed style only.
 * - `scoreCraft` turns records into 0/1/2 scores for the measured and mixed
 *   dimensions, plus issues and the dimensions that still need judgement.
 * - `combineCraftScore` adds judgement scores and tropes and returns the total
 *   out of 16 with a verdict.
 * - `scoreCraftEvidence` scores captured records under a surface profile from
 *   CRAFT_SURFACE_PROFILES and returns `not-run` without capture provenance;
 *   `review-design-rubric.md` explains the profiles.
 *
 * Same input always yields the same output. Malformed input throws TypeError;
 * a region beyond the collector's visit cap throws RangeError.
 */

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

/** Fallback scale; applies only when the project has no tokens for a role. */
export const CRAFT_SCALE_FALLBACK = deepFreeze({
  root_px: 16,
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

/** Reject-on-sight tropes; any one caps the total at CRAFT_THRESHOLDS.trope_cap. */
export const CRAFT_TROPES = deepFreeze([
  { id: 'gradient-glass', statement: 'Gradient washes, glows or glassmorphism on work surfaces.' },
  { id: 'left-border-card', statement: 'Cards whose only emphasis is a colored left border.' },
  { id: 'placeholder-icon', statement: 'Emoji or placeholder squares standing in for icons.' },
  { id: 'centered-hero-portal', statement: 'Everything centered, or hero-size type inside an operational portal.' },
  { id: 'badge-rainbow', statement: "More badge hues in one table than the project's status roles define." },
  { id: 'duplicate-primary', statement: 'The same primary action repeated in header and footer of one region.' },
  { id: 'filler-subtitle', statement: 'A descriptive subtitle under every section heading of a work surface.' },
  { id: 'off-scale-values', statement: 'Spacing or radius off the project scale beyond the UX-CRAFT-04 tolerance in one task region.' },
]);

/** The eight rubric dimensions in report order. */
export const CRAFT_DIMENSIONS = deepFreeze([
  { id: 'typography', rule_ids: ['UX-CRAFT-02'], probe: 'P-TYPE', mode: 'measured' },
  { id: 'spacing', rule_ids: ['UX-CRAFT-04'], probe: 'P-SPACE', mode: 'measured' },
  { id: 'alignment', rule_ids: ['UX-CRAFT-03'], probe: 'P-ALIGN', mode: 'measured' },
  { id: 'color', rule_ids: ['UX-CRAFT-01'], probe: 'P-COLOR', mode: 'measured' },
  { id: 'hierarchy-action', rule_ids: ['UX-CRAFT-07'], probe: 'P-ACTION', mode: 'mixed' },
  { id: 'data', rule_ids: ['UX-CRAFT-05', 'UX-CRAFT-10'], probe: null, mode: 'judgement' },
  { id: 'consistency', rule_ids: ['UX-CRAFT-09', 'UX-CRAFT-08'], probe: 'P-COMP', mode: 'measured' },
  { id: 'content', rule_ids: ['UX-CRAFT-06'], probe: null, mode: 'judgement' },
]);

/** Points, verdict thresholds, trope cap and the Design polish-round limit. */
export const CRAFT_THRESHOLDS = deepFreeze({
  points_per_dimension: 2,
  max_score: 16,
  verdict: { craft_ready_min: 14, polish_min: 10 },
  trope_cap: 13,
  max_polish_rounds: 2,
});

/** Self-contained status tone pairs (text on background). */
export const CRAFT_STATUS_TONES = deepFreeze({
  neutral: { text: '#344054', background: '#F2F4F7' },
  info: { text: '#1849A9', background: '#EFF8FF' },
  success: { text: '#067647', background: '#ECFDF3' },
  warning: { text: '#B54708', background: '#FFFAEB' },
  danger: { text: '#B42318', background: '#FEF3F2' },
});

/**
 * Tolerance bands. A dimension scores 1 when exactly one of its metrics misses
 * its threshold by no more than this band (and, for per-group metrics, in one
 * group only). Values are in the metric's own unit.
 */
export const CRAFT_TOLERANCES = deepFreeze({
  min_content_font_px: 1,
  min_data_font_px: 1,
  font_size_count: 1,
  display_size_count: 0,
  off_ramp_font_size_count: 1,
  font_weight_count: 1,
  spacing_on_step_ratio: 0.05,
  numeric_end_aligned_ratio: 0.1,
  numeric_tabular_ratio: 0.1,
  numeric_header_end_aligned_ratio: 0.1,
  accent_hue_count: 1,
  primary_actions_per_region: 1,
  toolbar_height_spread_px: 3,
  icon_sizes_per_group: 1,
  off_scale_radius_count: 1,
  container_radii_per_role: 1,
  nested_container_count: 1,
});

/** Named capture viewports in CSS px; the design review rubric uses the same names. */
export const CRAFT_CAPTURE_VIEWPORTS = deepFreeze({ desktop: 1440, tablet: 768, mobile: 390 });

/**
 * Craft surface profiles. Ops and dashboard keep one accent hue and every
 * trope whatever the theme declares. On web, a theme expressiveness flag lifts
 * only its mapped rule: `gradient` allows `gradient-glass`, `centered_hero`
 * allows `centered-hero-portal`, and `multi_accent` takes `max_accent_hues`
 * from the theme scale. Contrast and the minimum text sizes never relax.
 */
export const CRAFT_SURFACE_PROFILES = deepFreeze({
  ops: {
    id: 'ops',
    max_accent_hues: 1,
    expressive_flags: {},
    a11y_floors: {
      min_content_font_px: CRAFT_SCALE_FALLBACK.min_content_font_px,
      min_data_font_px: CRAFT_SCALE_FALLBACK.min_data_font_px,
    },
    contrast_policy: 'never-relaxed',
  },
  dashboard: {
    id: 'dashboard',
    max_accent_hues: 1,
    expressive_flags: {},
    a11y_floors: {
      min_content_font_px: CRAFT_SCALE_FALLBACK.min_content_font_px,
      min_data_font_px: CRAFT_SCALE_FALLBACK.min_data_font_px,
    },
    contrast_policy: 'never-relaxed',
  },
  web: {
    id: 'web',
    max_accent_hues: 1,
    expressive_flags: {
      gradient: { allows_trope: 'gradient-glass' },
      centered_hero: { allows_trope: 'centered-hero-portal' },
      multi_accent: { max_accent_hues: 'scale' },
    },
    a11y_floors: {
      min_content_font_px: CRAFT_SCALE_FALLBACK.min_content_font_px,
      min_data_font_px: CRAFT_SCALE_FALLBACK.min_data_font_px,
    },
    contrast_policy: 'never-relaxed',
  },
});

// Measurement settings used by scoreCraft; the rubric's "Measurement
// settings" section lists the same values.
const STEP_EPSILON_PX = 0.05; // a spacing value is on the step within this distance
const RAMP_MATCH_PX = 0.5; // a font size is on the ramp within this distance
const RADIUS_MATCH_PX = 0.5; // a radius matches a scale value within this distance
const RADIUS_MIN_HEIGHT_PX = 20; // smaller elements (checkboxes, dots) skip the radius scale
const TOOLBAR_EQUAL_HEIGHT_PX = 1; // sibling control heights within 1px count as equal
const CONTROL_MAX_HEIGHT_PX = 56; // taller controls and links are tiles, not toolbar controls
const CONTAINER_MIN_HEIGHT_PX = 40; // smaller surfaces are chips or badges, not containers
const PANEL_MIN_HEIGHT_PX = 120; // containers at least this tall are panels, else compact
const FULL_WIDTH_PX = 1; // edges within 1px span the same width
const SWATCH_MAX_PX = 12; // text-less boxes this small are swatches or dots, not accents
const CHROMA_MIN_SATURATION = 0.35; // HSL saturation for an emphasis hue
const CHROMA_LIGHTNESS = [0.15, 0.85]; // tints and near-black ink stay neutral
const MIN_ALPHA = 0.5; // fills and colors below this alpha are not surfaces or hues
const HUE_FAMILY_DEG = 20; // hues closer than this form one family

const RECORD_KEYS = Object.freeze([
  'path', 'tag', 'role', 'text_length', 'font_size_px', 'font_weight', 'line_height_px',
  'color', 'background_color', 'padding_px', 'margin_px', 'gap_px', 'border_radius_px',
  'height_px', 'left_px', 'right_px', 'text_align', 'tabular_nums', 'numeric_text',
  'control', 'primary_action', 'icon', 'region',
]);
const TEXT_ALIGNS = new Set(['start', 'end', 'center', 'justify']);
const CONTROLS = new Set(['button', 'field', 'choice']);
const SCALE_KEYS = Object.freeze(Object.keys(CRAFT_SCALE_FALLBACK));
const DIMENSION_IDS = new Set(CRAFT_DIMENSIONS.map(({ id }) => id));
const SCORED_IDS = CRAFT_DIMENSIONS.filter(({ mode }) => mode !== 'judgement').map(({ id }) => id);
const JUDGEMENT_IDS = CRAFT_DIMENSIONS.filter(({ mode }) => mode !== 'measured').map(({ id }) => id);
const TROPE_IDS = new Set(CRAFT_TROPES.map(({ id }) => id));
const CELL_ROLES = new Set(['cell', 'gridcell']);
const ROW_ROLES = new Set(['row', 'cell', 'gridcell', 'rowheader']);
const ROW_TAGS = new Set(['tr', 'td', 'th']);
const NAV_ROLES = new Set(['navigation', 'tablist', 'tab', 'menubar', 'menu', 'menuitem']);
const NON_CONTAINER_TAGS = new Set([
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'col',
  'span', 'b', 'strong', 'em', 'i', 'small', 'label', 'code', 'kbd', 'mark', 'abbr',
  'img', 'svg', 'input', 'select', 'textarea', 'button', 'option', 'p',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);
const NON_CONTAINER_ROLES = new Set([
  'alert', 'status', 'dialog', 'alertdialog', 'tooltip', 'menu', 'listbox', 'progressbar',
  'meter', 'separator', 'img', 'tablist', 'toolbar',
]);

/**
 * Collect one craft record per rendered element of a task region.
 *
 * Self-contained: it uses only its own locals and browser globals so it can be
 * serialized into a page. It reads the DOM and computed style; it performs no
 * network, storage or document writes.
 *
 * Options: `region` is a CSS selector for the task region (default `.pp-main`
 * when present, else `.pp-frame`, else `body`); `limit` caps the number of
 * records (default 2000). Records come in document order (pre-order).
 * `records.length === limit` means the region was truncated. The walk visits
 * at most 10 x `limit` elements and throws RangeError beyond that.
 *
 * Record fields and derivation (generic DOM signals only):
 * - `path`: the region selector followed by `tag:nth-of-type(n)` segments,
 *   joined by ` > `; ancestors are path prefixes.
 * - `role`: the first explicit `role` token, else the implicit ARIA role of the
 *   tag; `null` for generic elements.
 * - `text_length`: length of the element's own text nodes (or the value or
 *   placeholder of a field; 0 for password fields) after collapsing whitespace.
 * - `color`, `background_color`: computed colors normalized to `rgb()` or
 *   `rgba()` when parseable (hex, rgb, hsl, oklab, oklch, color(srgb)).
 * - `margin_px`: auto margins count as 0. `gap_px` is [row, column].
 * - `left_px`, `right_px`: edges relative to the region's left edge.
 * - `text_align`: logical `start`, `end`, `center` or `justify` of the own
 *   text, resolved against the element's direction so right-to-left layouts
 *   mirror. With `text-align: start`, a row flex or grid container reports
 *   its justification, and an element inside a table cell reports `end` when
 *   its box touches only the logical end of the cell's content box.
 * - `tabular_nums`: `font-variant-numeric: tabular-nums`, a `tnum` feature or a
 *   monospace family.
 * - `numeric_text`: own text is a number with an optional sign, leading
 *   symbol, separators and up to two trailing symbols or a short unit
 *   (`12,50` or `1.000.000` with a currency sign, `45 %`, `3 kg`); `#` identifiers,
 *   d.m.y, d/m/y and dashed dates and times are not numeric.
 * - `control`: `choice` for checkbox, radio and switch roles; `field` for
 *   textbox, searchbox, combobox, spinbutton, listbox and slider roles;
 *   `button` for button and tab roles and for a control-sized (at most 56px
 *   tall) non-inline link with padding and a filled or bordered box; taller
 *   links are cards; otherwise `null`.
 * - `primary_action`: a `button` control whose background is at least half
 *   opaque and contrasts at least 2:1 with the nearest opaque ancestor
 *   background (filled, not outline, ghost or soft). Pressed, selected or
 *   current toggles are not primary actions.
 * - `icon`: an `svg`, `img` or `role="img"` element without text whose box is at
 *   most 32 by 32 px. SVG children are not recorded.
 * - `region`: the path of the nearest ancestor-or-self landmark element
 *   (`main`, `section`, `form`, `header`, `footer`, `aside`, `nav`, `article`,
 *   `dialog`, `fieldset`, `table`) or role (`main`, `region`, `form`,
 *   `toolbar`, `dialog`, `alertdialog`, `search`, `navigation`, `banner`,
 *   `contentinfo`, `complementary`, `table`, `grid`, `treegrid`, `tabpanel`),
 *   else the task region path.
 *
 * Hidden elements (`display: none`, zero opacity), screen-reader-only boxes
 * (at most 1 by 1 px with overflow, clip or clip-path clipping) and collapsed
 * panels (zero height or width with hidden overflow on that axis) are skipped
 * with their subtree. `visibility: hidden` or zero-size elements are skipped
 * but their children are visited, so a `visibility: visible` child still
 * counts. Shadow roots and frames are not traversed.
 *
 * @param {{ region?: string, limit?: number }} [options]
 * @returns {object[]} craft records
 */
export function collectCraftRecords({ region, limit } = {}) {
  const maxRecords = limit === undefined ? 2000 : limit;
  if (!Number.isInteger(maxRecords) || maxRecords < 1) {
    throw new TypeError('limit must be a positive integer');
  }
  if (region !== undefined && (typeof region !== 'string' || region.trim() === '')) {
    throw new TypeError('region must be a non-empty CSS selector');
  }
  const doc = globalThis.document;
  if (!doc || !doc.defaultView) throw new TypeError('a rendered document is required');
  const view = doc.defaultView;
  let rootSelector = region;
  if (rootSelector === undefined) {
    if (doc.querySelector('.pp-main')) rootSelector = '.pp-main';
    else if (doc.querySelector('.pp-frame')) rootSelector = '.pp-frame';
    else rootSelector = 'body';
  }
  let root = null;
  try {
    root = doc.querySelector(rootSelector);
  } catch (error) {
    throw new TypeError('region must be a valid CSS selector: ' + rootSelector);
  }
  if (!root) throw new TypeError('region not found: ' + rootSelector);

  const skipTags = new Set(['script', 'style', 'template', 'noscript', 'head', 'meta', 'link', 'title', 'base']);
  const leafTags = new Set(['svg', 'math']);
  const regionTags = new Set(['main', 'section', 'form', 'header', 'footer', 'aside', 'nav', 'article', 'dialog', 'fieldset', 'table']);
  const regionRoles = new Set(['main', 'region', 'form', 'toolbar', 'dialog', 'alertdialog', 'search', 'navigation',
    'banner', 'contentinfo', 'complementary', 'table', 'grid', 'treegrid', 'tabpanel']);
  const choiceRoles = new Set(['checkbox', 'radio', 'switch', 'menuitemcheckbox', 'menuitemradio']);
  const fieldRoles = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton', 'listbox', 'slider']);
  const sectioning = new Set(['article', 'aside', 'main', 'nav', 'section']);
  const cellRoles = new Set(['cell', 'gridcell', 'columnheader', 'rowheader']);
  // A number with an optional sign or leading symbol and up to two trailing
  // symbols or a short unit; d.m.y and d/m/y dates are excluded separately.
  const numericPattern =
    /^[-+(]?[^\d\sA-Za-z#]{0,2}\s?\d[\d.,\s]*(?:\s?(?:[A-Za-z]{1,3}[^\d\sA-Za-z#.,:\/-]?|[^\d\sA-Za-z#.,:\/-]{1,2}[A-Za-z]{0,2}))?\)?$/;
  const datePattern = /^\d{1,4}[./]\s?\d{1,2}[./]\s?\d{1,4}\.?$/;
  const controlMaxHeight = 56; // taller links are cards or tiles, not buttons
  const maxVisits = maxRecords * 10;
  const sides = ['top', 'right', 'bottom', 'left'];

  const round = (value, digits) => {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  };
  const px = (value) => {
    const number = parseFloat(value);
    return Number.isFinite(number) ? number : 0;
  };
  const channel = (token, full) => {
    if (token === undefined || token === 'none') return 0;
    if (token.endsWith('%')) return (parseFloat(token) / 100) * full;
    return parseFloat(token);
  };
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function fromLinear(values, alpha) {
    const encode = (value) => {
      const c = value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
      return Math.round(clamp(c, 0, 1) * 255);
    };
    return { r: encode(values[0]), g: encode(values[1]), b: encode(values[2]), a: alpha };
  }

  function fromOklab(l, a, b, alpha) {
    const lp = l + 0.3963377774 * a + 0.2158037573 * b;
    const mp = l - 0.1055613458 * a - 0.0638541728 * b;
    const sp = l - 0.0894841775 * a - 1.291485548 * b;
    const lc = lp * lp * lp;
    const mc = mp * mp * mp;
    const sc = sp * sp * sp;
    return fromLinear([
      4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
      -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
      -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
    ], alpha);
  }

  function parseColor(input) {
    const text = String(input || '').trim().toLowerCase();
    if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const hex = text.match(/^#([0-9a-f]{3,8})$/);
    if (hex) {
      let digits = hex[1];
      if (digits.length === 3 || digits.length === 4) digits = digits.split('').map((d) => d + d).join('');
      if (digits.length !== 6 && digits.length !== 8) return null;
      const part = (index) => parseInt(digits.slice(index, index + 2), 16);
      return { r: part(0), g: part(2), b: part(4), a: digits.length === 8 ? round(part(6) / 255, 3) : 1 };
    }
    const fn = text.match(/^([a-z-]+)\((.*)\)$/);
    if (!fn) return null;
    const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
    const name = fn[1];
    if (name === 'rgb' || name === 'rgba') {
      if (parts.length < 3) return null;
      return {
        r: Math.round(clamp(channel(parts[0], 255), 0, 255)),
        g: Math.round(clamp(channel(parts[1], 255), 0, 255)),
        b: Math.round(clamp(channel(parts[2], 255), 0, 255)),
        a: parts.length > 3 ? clamp(channel(parts[3], 1), 0, 1) : 1,
      };
    }
    if (name === 'hsl' || name === 'hsla') {
      if (parts.length < 3) return null;
      const h = ((parseFloat(parts[0]) % 360) + 360) % 360;
      const s = clamp(channel(parts[1], 1), 0, 1);
      const l = clamp(channel(parts[2], 1), 0, 1);
      const k = (n) => (n + h / 30) % 12;
      const amount = s * Math.min(l, 1 - l);
      const f = (n) => l - amount * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
      return {
        r: Math.round(f(0) * 255),
        g: Math.round(f(8) * 255),
        b: Math.round(f(4) * 255),
        a: parts.length > 3 ? clamp(channel(parts[3], 1), 0, 1) : 1,
      };
    }
    if (name === 'oklab' || name === 'oklch') {
      if (parts.length < 3) return null;
      const alpha = parts.length > 3 ? clamp(channel(parts[3], 1), 0, 1) : 1;
      const l = channel(parts[0], 1);
      if (name === 'oklab') return fromOklab(l, channel(parts[1], 0.4), channel(parts[2], 0.4), alpha);
      const c = channel(parts[1], 0.4);
      const h = (parseFloat(parts[2]) || 0) * (Math.PI / 180);
      return fromOklab(l, c * Math.cos(h), c * Math.sin(h), alpha);
    }
    if (name === 'color' && parts[0] === 'srgb' && parts.length >= 4) {
      return {
        r: Math.round(clamp(channel(parts[1], 1), 0, 1) * 255),
        g: Math.round(clamp(channel(parts[2], 1), 0, 1) * 255),
        b: Math.round(clamp(channel(parts[3], 1), 0, 1) * 255),
        a: parts.length > 4 ? clamp(channel(parts[4], 1), 0, 1) : 1,
      };
    }
    return null;
  }

  function formatColor(color) {
    if (color.a >= 1) return 'rgb(' + color.r + ', ' + color.g + ', ' + color.b + ')';
    return 'rgba(' + color.r + ', ' + color.g + ', ' + color.b + ', ' + round(color.a, 3) + ')';
  }

  function luminance(color) {
    const linear = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
  }

  function contrast(first, second) {
    const a = luminance(first);
    const b = luminance(second);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  function backdrop(el) {
    let node = el.parentElement;
    while (node) {
      const color = parseColor(view.getComputedStyle(node).backgroundColor);
      if (color && color.a >= 0.5) return color;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  function implicitRole(el, tag) {
    if (tag === 'a' || tag === 'area') return el.hasAttribute('href') ? 'link' : null;
    if (tag === 'button') return 'button';
    if (tag === 'input') {
      const type = String(el.type || 'text').toLowerCase();
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (type === 'search') return 'searchbox';
      if (['button', 'submit', 'reset', 'image'].includes(type)) return 'button';
      if (['hidden', 'color', 'file', 'date', 'time', 'datetime-local', 'month', 'week'].includes(type)) return null;
      return 'textbox';
    }
    if (tag === 'select') return el.multiple || el.size > 1 ? 'listbox' : 'combobox';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'table') return 'table';
    if (tag === 'tr') return 'row';
    if (tag === 'td') return 'cell';
    if (tag === 'th') return el.getAttribute('scope') === 'row' ? 'rowheader' : 'columnheader';
    if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') return 'rowgroup';
    if (tag === 'ul' || tag === 'ol') return 'list';
    if (tag === 'li') return 'listitem';
    if (tag === 'nav') return 'navigation';
    if (tag === 'main') return 'main';
    if (tag === 'aside') return 'complementary';
    if (tag === 'form') return 'form';
    if (tag === 'section') return 'region';
    if (tag === 'article') return 'article';
    if (tag === 'dialog') return 'dialog';
    if (tag === 'fieldset') return 'group';
    if (tag === 'hr') return 'separator';
    if (tag === 'progress') return 'progressbar';
    if (tag === 'img') return el.getAttribute('alt') === '' ? 'presentation' : 'img';
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'header' || tag === 'footer') {
      let node = el.parentElement;
      while (node) {
        if (sectioning.has(node.localName)) return null;
        node = node.parentElement;
      }
      return tag === 'header' ? 'banner' : 'contentinfo';
    }
    return null;
  }

  function roleOf(el, tag) {
    const explicit = String(el.getAttribute('role') || '').trim().split(/\s+/)[0];
    return explicit ? explicit.toLowerCase() : implicitRole(el, tag);
  }

  function ownText(el, tag) {
    if (tag === 'input') {
      const type = String(el.type || 'text').toLowerCase();
      if (['checkbox', 'radio', 'hidden', 'range', 'color', 'file', 'image', 'password'].includes(type)) return '';
      return String(el.value || el.placeholder || '');
    }
    if (tag === 'textarea') return String(el.value || el.placeholder || '');
    if (tag === 'select') {
      const option = el.selectedOptions && el.selectedOptions[0];
      return option ? String(option.text) : '';
    }
    let text = '';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) text += node.nodeValue;
    }
    return text;
  }

  const keyword = (value) => String(value || '').replace(/\b(?:safe|unsafe|legacy)\b/g, '').trim();
  const hidesOverflow = (value) => value === 'hidden' || value === 'clip';

  function logical(value, rtl) {
    if (value === 'center' || value === '-webkit-center') return 'center';
    if (value === 'justify') return 'justify';
    if (value === 'start' || value === 'end') return value;
    if (value === 'right' || value === '-webkit-right') return rtl ? 'start' : 'end';
    if (value === 'left' || value === '-webkit-left') return rtl ? 'end' : 'start';
    return null;
  }

  // Inline placement of a row flex or grid container's content, else null.
  function justifyOf(cs) {
    const rtl = cs.direction === 'rtl';
    const display = String(cs.display || '');
    if (display.endsWith('flex')) {
      const direction = String(cs.flexDirection || 'row');
      if (direction.startsWith('column')) return null;
      const reverse = direction === 'row-reverse';
      const value = keyword(cs.justifyContent);
      if (value === 'flex-end') return reverse ? 'start' : 'end';
      if (value === 'flex-start' || value === 'normal' || value === '') return reverse ? 'end' : 'start';
      return logical(value, rtl);
    }
    if (display.endsWith('grid')) {
      for (const value of [keyword(cs.justifyItems), keyword(cs.justifyContent)]) {
        const placed = logical(value.replace(/^(?:self|flex)-/, ''), rtl);
        if (placed && placed !== 'start') return placed;
      }
    }
    return null;
  }

  function cellOf(el) {
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (cellRoles.has(roleOf(node, String(node.localName || '').toLowerCase()))) return node;
    }
    return null;
  }

  // Logical alignment of the element's own text: text-align, else the
  // placement of a row flex or grid container; inside a table cell, a box that
  // touches only one side of the cell's content box takes that side, and a box
  // filling it takes the placement of the nearest row flex or grid ancestor up
  // to the cell (unless a box on the way grows to fill its flex line).
  function alignOf(el, cs, rect, hasText) {
    const rtl = cs.direction === 'rtl';
    const value = logical(keyword(cs.textAlign), rtl) || 'start';
    if (value !== 'start' || !hasText) return value;
    const placed = justifyOf(cs);
    if (placed) return placed;
    const cell = cellOf(el);
    if (!cell) return value;
    const box = cell.getBoundingClientRect();
    const cellStyle = view.getComputedStyle(cell);
    const inset = (side) => px(cellStyle.getPropertyValue('padding-' + side)) +
      px(cellStyle.getPropertyValue('border-' + side + '-width'));
    const atLeft = Math.abs(rect.left - (box.left + inset('left'))) <= 1;
    const atRight = Math.abs(rect.right - (box.right - inset('right'))) <= 1;
    if (atLeft !== atRight) return (rtl ? atLeft : atRight) ? 'end' : 'start';
    for (let child = el, node = el.parentElement; node; child = node, node = node.parentElement) {
      if (px(view.getComputedStyle(child).flexGrow) > 0) break;
      const placement = justifyOf(view.getComputedStyle(node));
      if (placement) return placement;
      if (node === cell) break;
    }
    return value;
  }

  function marginOf(el, cs) {
    let typed = null;
    try {
      typed = typeof el.computedStyleMap === 'function' ? el.computedStyleMap() : null;
    } catch (error) {
      typed = null;
    }
    return sides.map((side) => {
      if (typed) {
        try {
          const value = typed.get('margin-' + side);
          if (value && String(value) === 'auto') return 0;
        } catch (error) {
          // Typed OM unavailable for this element; fall back to the resolved value.
        }
      }
      return round(px(cs.getPropertyValue('margin-' + side)), 2);
    });
  }

  function radiusOf(cs, rect) {
    let largest = 0;
    for (const corner of ['top-left', 'top-right', 'bottom-right', 'bottom-left']) {
      const first = String(cs.getPropertyValue('border-' + corner + '-radius')).trim().split(/\s+/)[0] || '0';
      const value = first.endsWith('%')
        ? (parseFloat(first) / 100) * Math.min(rect.width, rect.height)
        : px(first);
      if (value > largest) largest = value;
    }
    return round(largest, 2);
  }

  function controlOf(role, cs, rect) {
    if (choiceRoles.has(role)) return 'choice';
    if (fieldRoles.has(role)) return 'field';
    if (role === 'button' || role === 'tab') return 'button';
    if (role === 'link' && cs.display !== 'inline' && rect.height <= controlMaxHeight &&
      px(cs.paddingLeft) > 0 && px(cs.paddingRight) > 0) {
      const fill = parseColor(cs.backgroundColor);
      const bordered = sides.some((side) => px(cs.getPropertyValue('border-' + side + '-width')) > 0);
      if (bordered || (fill && fill.a >= 0.5)) return 'button';
    }
    return null;
  }

  function isToggledOn(el) {
    const pressed = el.getAttribute('aria-pressed');
    const selected = el.getAttribute('aria-selected');
    const current = el.getAttribute('aria-current');
    return pressed === 'true' || selected === 'true' || (current !== null && current !== 'false');
  }

  const rootRect = root.getBoundingClientRect();
  const records = [];
  const stack = [{ el: root, path: rootSelector, region: rootSelector }];
  let visits = 0;
  while (stack.length > 0 && records.length < maxRecords) {
    const entry = stack.pop();
    visits += 1;
    if (visits > maxVisits) {
      throw new RangeError('region exceeds ' + maxVisits + ' visited elements; pass a narrower region or a higher limit');
    }
    const el = entry.el;
    const tag = String(el.localName || '').toLowerCase();
    if (skipTags.has(tag)) continue;
    const cs = view.getComputedStyle(el);
    if (cs.display === 'none' || parseFloat(cs.opacity) === 0) continue;
    const rect = el.getBoundingClientRect();
    // Screen-reader-only boxes and collapsed overflow-hidden panels hide their subtree.
    const clipped = hidesOverflow(cs.overflowX) || hidesOverflow(cs.overflowY) ||
      (cs.clip !== undefined && cs.clip !== 'auto' && cs.clip !== '') ||
      (cs.clipPath !== undefined && cs.clipPath !== 'none' && cs.clipPath !== '');
    if (clipped && rect.width <= 1 && rect.height <= 1) continue;
    if ((hidesOverflow(cs.overflowY) && rect.height <= 0.5) || (hidesOverflow(cs.overflowX) && rect.width <= 0.5)) continue;
    const role = roleOf(el, tag);
    const isRegion = regionTags.has(tag) || regionRoles.has(role);
    const ownRegion = el === root || isRegion ? entry.path : entry.region;
    const visible = cs.visibility === 'visible' && (rect.width > 0 || rect.height > 0);
    if (visible) {
      const text = ownText(el, tag).replace(/\s+/g, ' ').trim();
      const color = parseColor(cs.color);
      const background = parseColor(cs.backgroundColor);
      const control = controlOf(role, cs, rect);
      const filled = Boolean(background && background.a >= 0.5);
      const primary = control === 'button' && filled && !isToggledOn(el) && contrast(background, backdrop(el)) >= 2;
      const iconLike = tag === 'svg' || tag === 'img' || role === 'img';
      records.push({
        path: entry.path,
        tag,
        role: role || null,
        text_length: text.length,
        font_size_px: round(px(cs.fontSize), 2),
        font_weight: parseInt(cs.fontWeight, 10) || 400,
        line_height_px: cs.lineHeight === 'normal' ? null : round(px(cs.lineHeight), 2),
        color: color ? formatColor(color) : String(cs.color),
        background_color: background ? formatColor(background) : String(cs.backgroundColor),
        padding_px: sides.map((side) => round(px(cs.getPropertyValue('padding-' + side)), 2)),
        margin_px: marginOf(el, cs),
        gap_px: [round(px(cs.rowGap), 2), round(px(cs.columnGap), 2)],
        border_radius_px: radiusOf(cs, rect),
        height_px: round(rect.height, 2),
        left_px: round(rect.left - rootRect.left, 2),
        right_px: round(rect.right - rootRect.left, 2),
        text_align: alignOf(el, cs, rect, text.length > 0),
        tabular_nums: /tabular-nums/.test(cs.fontVariantNumeric) ||
          (/tnum/.test(cs.fontFeatureSettings) && !/tnum.\s*(?:0|off)/.test(cs.fontFeatureSettings)) ||
          /mono|courier|consolas|menlo/i.test(cs.fontFamily),
        numeric_text: text.length > 0 && numericPattern.test(text) && !datePattern.test(text),
        control,
        primary_action: primary,
        icon: iconLike && text.length === 0 && rect.width > 0 && rect.height > 0 && rect.width <= 32 && rect.height <= 32,
        region: ownRegion,
      });
    }
    if (leafTags.has(tag)) continue;
    const seen = new Map();
    const children = [];
    for (const child of el.children) {
      const childTag = String(child.localName || '').toLowerCase();
      const index = (seen.get(childTag) || 0) + 1;
      seen.set(childTag, index);
      children.push({ el: child, path: entry.path + ' > ' + childTag + ':nth-of-type(' + index + ')', region: ownRegion });
    }
    for (let index = children.length - 1; index >= 0; index -= 1) stack.push(children[index]);
  }
  return records;
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isNumberArray = (value, length) =>
  Array.isArray(value) && value.length === length && value.every(isFiniteNumber);

function validateRecords(records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new TypeError('records must be a non-empty array of craft records');
  }
  const paths = new Set();
  records.forEach((record, index) => {
    const where = `record ${index}`;
    if (!isPlainObject(record)) throw new TypeError(`${where} must be an object`);
    const keys = Object.keys(record);
    for (const key of keys) {
      if (!RECORD_KEYS.includes(key)) throw new TypeError(`${where} has unknown field ${key}`);
    }
    for (const key of RECORD_KEYS) {
      if (!keys.includes(key)) throw new TypeError(`${where} lacks field ${key}`);
    }
    const nonEmpty = (value) => typeof value === 'string' && value.length > 0;
    if (!nonEmpty(record.path)) throw new TypeError(`${where} path must be a non-empty string`);
    if (paths.has(record.path)) throw new TypeError(`${where} repeats path ${record.path}`);
    paths.add(record.path);
    if (!nonEmpty(record.tag)) throw new TypeError(`${where} tag must be a non-empty string`);
    if (record.role !== null && !nonEmpty(record.role)) throw new TypeError(`${where} role must be a string or null`);
    if (!Number.isInteger(record.text_length) || record.text_length < 0) {
      throw new TypeError(`${where} text_length must be a non-negative integer`);
    }
    for (const key of ['font_size_px', 'font_weight', 'border_radius_px', 'height_px']) {
      if (!isFiniteNumber(record[key]) || record[key] < 0) throw new TypeError(`${where} ${key} must be a non-negative number`);
    }
    if (record.line_height_px !== null && !isFiniteNumber(record.line_height_px)) {
      throw new TypeError(`${where} line_height_px must be a number or null`);
    }
    for (const key of ['color', 'background_color']) {
      if (typeof record[key] !== 'string') throw new TypeError(`${where} ${key} must be a string`);
    }
    if (!isNumberArray(record.padding_px, 4)) throw new TypeError(`${where} padding_px must hold 4 numbers`);
    if (!isNumberArray(record.margin_px, 4)) throw new TypeError(`${where} margin_px must hold 4 numbers`);
    if (!isNumberArray(record.gap_px, 2)) throw new TypeError(`${where} gap_px must hold 2 numbers`);
    if (!isFiniteNumber(record.left_px) || !isFiniteNumber(record.right_px)) {
      throw new TypeError(`${where} left_px and right_px must be numbers`);
    }
    if (!TEXT_ALIGNS.has(record.text_align)) throw new TypeError(`${where} text_align must be start, end, center or justify`);
    for (const key of ['tabular_nums', 'numeric_text', 'primary_action', 'icon']) {
      if (typeof record[key] !== 'boolean') throw new TypeError(`${where} ${key} must be a boolean`);
    }
    if (record.control !== null && !CONTROLS.has(record.control)) {
      throw new TypeError(`${where} control must be button, field, choice or null`);
    }
    if (record.primary_action && record.control !== 'button') {
      throw new TypeError(`${where} primary_action requires a button control`);
    }
    if (!nonEmpty(record.region)) throw new TypeError(`${where} region must be a non-empty string`);
  });
}

function validateScale(scale) {
  if (!isPlainObject(scale)) throw new TypeError('scale must be an object');
  for (const key of Object.keys(scale)) {
    if (!SCALE_KEYS.includes(key) && key !== 'status_colors') throw new TypeError(`scale has unknown key ${key}`);
  }
  for (const key of SCALE_KEYS) {
    if (!(key in scale)) throw new TypeError(`scale lacks ${key}`);
  }
  const positive = (value) => isFiniteNumber(value) && value > 0;
  const count = (value, min) => Number.isInteger(value) && value >= min;
  const positiveList = (value, allowEmpty) =>
    Array.isArray(value) && (allowEmpty || value.length > 0) && value.every(positive);
  if (!positive(scale.root_px)) throw new TypeError('scale.root_px must be a positive number');
  if (!positiveList(scale.font_sizes_px, false)) throw new TypeError('scale.font_sizes_px must list positive numbers');
  if (!positiveList(scale.display_sizes_px, true)) throw new TypeError('scale.display_sizes_px must list positive numbers');
  if (!count(scale.max_display_sizes_per_screen, 0)) throw new TypeError('scale.max_display_sizes_per_screen must be an integer >= 0');
  if (!count(scale.max_font_sizes, 1)) throw new TypeError('scale.max_font_sizes must be an integer >= 1');
  if (!count(scale.max_font_weights, 1)) throw new TypeError('scale.max_font_weights must be an integer >= 1');
  if (!positive(scale.min_content_font_px)) throw new TypeError('scale.min_content_font_px must be a positive number');
  if (!positive(scale.min_data_font_px)) throw new TypeError('scale.min_data_font_px must be a positive number');
  if (!positive(scale.spacing_step_px)) throw new TypeError('scale.spacing_step_px must be a positive number');
  if (!isFiniteNumber(scale.min_spacing_on_step_ratio) || scale.min_spacing_on_step_ratio < 0 ||
    scale.min_spacing_on_step_ratio > 1) {
    throw new TypeError('scale.min_spacing_on_step_ratio must be between 0 and 1');
  }
  if (!Array.isArray(scale.radii_px) || scale.radii_px.length === 0 ||
    !scale.radii_px.every((value) => isFiniteNumber(value) && value >= 0)) {
    throw new TypeError('scale.radii_px must list non-negative numbers');
  }
  if (!count(scale.max_accent_hues, 0)) throw new TypeError('scale.max_accent_hues must be an integer >= 0');
  if (!Array.isArray(scale.status_tones) || !scale.status_tones.every((tone) => typeof tone === 'string' && tone)) {
    throw new TypeError('scale.status_tones must list tone names');
  }
  if ('status_colors' in scale && (!Array.isArray(scale.status_colors) ||
    !scale.status_colors.every((color) => typeof color === 'string' && parseColor(color)))) {
    throw new TypeError('scale.status_colors must list hex, rgb() or rgba() colors');
  }
}

// ---------------------------------------------------------------------------
// Scoring helpers
// ---------------------------------------------------------------------------

const round4 = (value) => Math.round(value * 1e4) / 1e4;
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Parses hex, rgb() and rgba() colors (the collector's normalized output); else null. */
function parseColor(input) {
  const text = String(input).trim().toLowerCase();
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const hex = text.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map((d) => d + d).join('');
    if (digits.length !== 6 && digits.length !== 8) return null;
    const part = (index) => parseInt(digits.slice(index, index + 2), 16);
    return { r: part(0), g: part(2), b: part(4), a: digits.length === 8 ? part(6) / 255 : 1 };
  }
  const fn = text.match(/^rgba?\((.*)\)$/);
  if (!fn) return null;
  const parts = fn[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const channel = (token, full) => (token.endsWith('%') ? (parseFloat(token) / 100) * full : parseFloat(token));
  const values = parts.slice(0, 3).map((token) => channel(token, 255));
  const alpha = parts.length > 3 ? channel(parts[3], 1) : 1;
  if (![...values, alpha].every(Number.isFinite)) return null;
  return { r: values[0], g: values[1], b: values[2], a: alpha };
}

function hslOf({ r, g, b }) {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === rr) h = ((gg - bb) / d) % 6;
  else if (max === gg) h = (bb - rr) / d + 2;
  else h = (rr - gg) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l };
}

function chromaticHue(colorText) {
  const color = parseColor(colorText);
  if (!color || color.a < MIN_ALPHA) return null;
  const { h, s, l } = hslOf(color);
  if (s < CHROMA_MIN_SATURATION || l < CHROMA_LIGHTNESS[0] || l > CHROMA_LIGHTNESS[1]) return null;
  return Math.round(h * 10) / 10;
}

const hueDistance = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** Single-linkage hue families on the color wheel, deterministic for a set. */
function hueFamilies(hues) {
  const sorted = [...new Set(hues)].sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const families = [[sorted[0]]];
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index] - sorted[index - 1] <= HUE_FAMILY_DEG) families.at(-1).push(sorted[index]);
    else families.push([sorted[index]]);
  }
  if (families.length > 1 && sorted[0] + 360 - sorted.at(-1) <= HUE_FAMILY_DEG) {
    families[0] = [...families.pop(), ...families[0]];
  }
  return families;
}

function statusColors(scale) {
  if (Array.isArray(scale.status_colors)) return scale.status_colors;
  return scale.status_tones
    .filter((tone) => Object.hasOwn(CRAFT_STATUS_TONES, tone))
    .flatMap((tone) => [CRAFT_STATUS_TONES[tone].text, CRAFT_STATUS_TONES[tone].background]);
}

/** Tags named by `tag:nth-of-type(n)` path segments, including unrecorded ancestors. */
function pathTags(path) {
  return path.split(' > ').map((segment) => segment.match(/^([a-z][a-z0-9-]*):nth-of-type\(\d+\)$/)?.[1]).filter(Boolean);
}

function parentPath(path) {
  const index = path.lastIndexOf(' > ');
  return index === -1 ? null : path.slice(0, index);
}

function buildIndex(records) {
  const byPath = new Map(records.map((record) => [record.path, record]));
  const ancestorCache = new Map();
  const ancestors = (record) => {
    if (ancestorCache.has(record.path)) return ancestorCache.get(record.path);
    const found = [];
    for (let path = parentPath(record.path); path !== null; path = parentPath(path)) {
      if (byPath.has(path)) found.push(byPath.get(path));
    }
    ancestorCache.set(record.path, found);
    return found;
  };
  const isDescendant = (record, of) => record.path.startsWith(of.path + ' > ');
  return { byPath, ancestors, isDescendant };
}

function metric(dimension, ruleId, name, observed, expected, met, withinBand, path) {
  return { dimension, rule_id: ruleId, metric: name, observed, expected, met, within_band: met || withinBand, path };
}

function maxMetric(dimension, ruleId, name, observed, limit, path) {
  const band = CRAFT_TOLERANCES[name];
  return metric(dimension, ruleId, name, observed, `<= ${limit}`, observed <= limit, observed <= limit + band, path);
}

function minMetric(dimension, ruleId, name, observed, limit, path) {
  const band = CRAFT_TOLERANCES[name];
  if (observed === null) return metric(dimension, ruleId, name, null, `>= ${limit}`, true, true, path);
  return metric(dimension, ruleId, name, observed, `>= ${limit}`, observed >= limit, observed >= limit - band, path);
}

/** A per-group maximum: the band applies only when one group misses. */
function groupMetric(dimension, ruleId, name, groups, limit, fallbackPath) {
  const band = CRAFT_TOLERANCES[name];
  const offending = groups.filter((group) => group.value > limit);
  const observed = groups.reduce((max, group) => Math.max(max, group.value), 0);
  const result = metric(dimension, ruleId, name, observed, `<= ${limit}`, offending.length === 0,
    offending.length === 1 && observed <= limit + band, offending[0]?.path ?? fallbackPath);
  result.groups = offending.map((group) => ({ observed: group.value, path: group.path }));
  return result;
}

/** The record's own fill when it is at least MIN_ALPHA opaque, else null. */
function fillOf(record) {
  const color = parseColor(record.background_color);
  return color && color.a >= MIN_ALPHA ? color : null;
}

function typographyMetrics(records, scale, index) {
  const dimension = 'typography';
  const rule = 'UX-CRAFT-02';
  const text = records.filter((record) => record.text_length > 0);
  const displayFloor = scale.display_sizes_px.length > 0 ? Math.min(...scale.display_sizes_px) : Infinity;
  const size = (record) => Math.round(record.font_size_px * 100) / 100;
  const inCell = (record) => CELL_ROLES.has(record.role) || pathTags(record.path).includes('td') ||
    index.ancestors(record).some((a) => CELL_ROLES.has(a.role));
  // Badge or pill text (an element with its own fill inside a cell) is content text, not data.
  const inBadge = (record) => {
    for (const item of [record, ...index.ancestors(record)]) {
      if (CELL_ROLES.has(item.role) || ROW_TAGS.has(item.tag) || !inCell(item)) return false;
      if (fillOf(item) !== null) return true;
    }
    return false;
  };
  const smallest = (list, limit) => {
    if (list.length === 0) return { value: null, path: null };
    const value = Math.min(...list.map(size));
    const offender = list.find((record) => size(record) < limit) ?? list.find((record) => size(record) === value);
    return { value, path: offender.path };
  };
  const content = smallest(text, scale.min_content_font_px);
  const data = smallest(text.filter((record) => inCell(record) && !inBadge(record)), scale.min_data_font_px);
  const sizes = new Set(text.map(size).filter((value) => value < displayFloor));
  const displays = new Set(text.map(size).filter((value) => value >= displayFloor));
  const weights = new Set(text.map((record) => record.font_weight));
  const offRamp = new Set([...sizes].filter((value) =>
    !scale.font_sizes_px.some((step) => Math.abs(step - value) <= RAMP_MATCH_PX)));
  const root = records[0].path;
  const offRampPath = text.find((record) => offRamp.has(size(record)))?.path ?? root;
  return [
    minMetric(dimension, rule, 'min_content_font_px', content.value, scale.min_content_font_px, content.path),
    minMetric(dimension, rule, 'min_data_font_px', data.value, scale.min_data_font_px, data.path),
    maxMetric(dimension, rule, 'font_size_count', sizes.size, scale.max_font_sizes, root),
    maxMetric(dimension, rule, 'display_size_count', displays.size, scale.max_display_sizes_per_screen, root),
    maxMetric(dimension, rule, 'font_weight_count', weights.size, scale.max_font_weights, root),
    maxMetric(dimension, rule, 'off_ramp_font_size_count', offRamp.size, 0, offRampPath),
  ];
}

function spacingMetrics(records, scale) {
  const step = scale.spacing_step_px;
  const values = [];
  for (const record of records) {
    for (const value of [...record.padding_px, ...record.margin_px, ...record.gap_px]) {
      const amount = Math.abs(value);
      if (amount > 0) values.push({ amount, path: record.path });
    }
  }
  const onStep = (amount) => Math.abs(amount / step - Math.round(amount / step)) * step <= STEP_EPSILON_PX;
  const hits = values.filter(({ amount }) => onStep(amount)).length;
  const ratio = values.length === 0 ? null : round4(hits / values.length);
  const offender = values.find(({ amount }) => !onStep(amount));
  return [minMetric('spacing', 'UX-CRAFT-04', 'spacing_on_step_ratio', ratio, scale.min_spacing_on_step_ratio,
    offender?.path ?? records[0].path)];
}

function alignmentMetrics(records, index) {
  const dimension = 'alignment';
  const rule = 'UX-CRAFT-03';
  const cellOf = (record) =>
    CELL_ROLES.has(record.role) ? record : index.ancestors(record).find((a) => CELL_ROLES.has(a.role)) ?? null;
  const numeric = records.filter((record) => record.numeric_text && cellOf(record));
  const headers = records.filter((record) => record.role === 'columnheader');
  const ratio = (list, test) => (list.length === 0 ? null : round4(list.filter(test).length / list.length));
  const first = (list, test) => list.find((item) => !test(item))?.path ?? records[0].path;
  const endAligned = (record) => record.text_align === 'end';
  const matched = [];
  for (const record of numeric) {
    const cell = cellOf(record);
    const header = headers.find((h) => Math.abs(h.left_px - cell.left_px) <= 2 && Math.abs(h.right_px - cell.right_px) <= 2);
    if (header && !matched.includes(header)) matched.push(header);
  }
  const headerEnd = (header) => endAligned(header) ||
    records.some((record) => index.isDescendant(record, header) && record.text_length > 0 && endAligned(record));
  return [
    minMetric(dimension, rule, 'numeric_end_aligned_ratio', ratio(numeric, endAligned), 1, first(numeric, endAligned)),
    minMetric(dimension, rule, 'numeric_tabular_ratio', ratio(numeric, (r) => r.tabular_nums), 1,
      first(numeric, (r) => r.tabular_nums)),
    minMetric(dimension, rule, 'numeric_header_end_aligned_ratio', ratio(matched, headerEnd), 1, first(matched, headerEnd)),
  ];
}

function colorMetrics(records, scale) {
  const status = statusColors(scale).map(chromaticHue).filter((hue) => hue !== null);
  const used = [];
  for (const record of records) {
    if (record.text_length > 0 || record.icon) {
      const hue = chromaticHue(record.color);
      if (hue !== null) used.push({ hue, path: record.path, primary: false });
    }
    const swatch = record.text_length === 0 && record.control === null &&
      record.height_px <= SWATCH_MAX_PX && record.right_px - record.left_px <= SWATCH_MAX_PX;
    const hue = swatch ? null : chromaticHue(record.background_color);
    if (hue !== null) used.push({ hue, path: record.path, primary: record.primary_action });
  }
  // Status families are not accents. The action accent still counts once when
  // it shares a status hue (for example a blue accent and the info tone), but
  // further status-colored primaries (a filled danger button) do not.
  const families = hueFamilies(used.map(({ hue }) => hue)).map((family) => ({
    family,
    status: family.some((hue) => status.some((tone) => hueDistance(hue, tone) <= HUE_FAMILY_DEG)),
    primary: used.some(({ hue, primary }) => primary && family.includes(hue)),
  }));
  const counted = families.filter(({ status: isStatus }) => !isStatus);
  if (!counted.some(({ primary }) => primary)) {
    const accent = families.find(({ status: isStatus, primary }) => isStatus && primary);
    if (accent) counted.push(accent);
  }
  const offender = counted.find(({ primary }) => !primary) ?? counted.at(-1);
  const extra = counted.length > scale.max_accent_hues
    ? used.find(({ hue }) => offender.family.includes(hue)).path
    : records[0].path;
  return [maxMetric('color', 'UX-CRAFT-01', 'accent_hue_count', counted.length, scale.max_accent_hues, extra)];
}

function actionMetrics(records, index) {
  const chain = (record) => [record, ...index.ancestors(record)];
  const inRow = (record) => pathTags(record.path).some((tag) => ROW_TAGS.has(tag)) ||
    chain(record).some((a) => ROW_TAGS.has(a.tag) || ROW_ROLES.has(a.role));
  const inNav = (record) => pathTags(record.path).includes('nav') ||
    chain(record).some((a) => a.tag === 'nav' || NAV_ROLES.has(a.role));
  const counts = new Map();
  for (const record of records) {
    if (!record.primary_action || inRow(record) || inNav(record)) continue;
    counts.set(record.region, (counts.get(record.region) ?? 0) + 1);
  }
  const groups = [...counts].map(([region, value]) => ({ value, path: region }));
  return [groupMetric('hierarchy-action', 'UX-CRAFT-07', 'primary_actions_per_region', groups, 1, records[0].path)];
}

function consistencyMetrics(records, scale, index) {
  const dimension = 'consistency';
  const root = records[0].path;
  const controlAncestor = (record) => index.ancestors(record).find((a) => a.control !== null) ?? null;
  const parentOf = (record) => (parentPath(record.path) === null ? null : index.byPath.get(parentPath(record.path)) ?? null);

  // Toolbars: sibling control-sized button and field controls, or controls in a toolbar region.
  const toolbars = new Map();
  for (const record of records) {
    if (record.control !== 'button' && record.control !== 'field') continue;
    if (record.tag === 'textarea' || record.height_px > CONTROL_MAX_HEIGHT_PX) continue;
    const regionRecord = index.byPath.get(record.region);
    const key = regionRecord?.role === 'toolbar' ? record.region : parentPath(record.path) ?? record.path;
    if (!toolbars.has(key)) toolbars.set(key, []);
    toolbars.get(key).push(record.height_px);
  }
  const spreadGroups = [...toolbars]
    .filter(([, heights]) => heights.length >= 2)
    .map(([path, heights]) => ({ value: round4(Math.max(...heights) - Math.min(...heights)), path }));

  // Icons: one size per enclosing control size, or per tag and parent role for standalone icons.
  const iconGroups = new Map();
  for (const record of records) {
    if (!record.icon) continue;
    const control = controlAncestor(record);
    const parent = parentOf(record);
    const owner = control
      ? `${control.control}:${Math.round(control.height_px)}`
      : `standalone:${record.tag}:${parent?.role ?? parent?.tag ?? 'none'}`;
    const key = `${record.region}|${owner}`;
    if (!iconGroups.has(key)) iconGroups.set(key, { sizes: new Set(), path: record.path });
    iconGroups.get(key).sizes.add(Math.round(record.height_px));
  }
  const iconSizeGroups = [...iconGroups.values()].map(({ sizes, path }) => ({ value: sizes.size, path }));

  // Containers: surfaces that group free text (own or descendant), outside navigation.
  const sameColor = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 3;
  const insideControl = (record) => record.control !== null || controlAncestor(record) !== null;
  const inNavigation = (record) => pathTags(record.path).includes('nav') ||
    [record, ...index.ancestors(record)].some((a) => a.tag === 'nav' || NAV_ROLES.has(a.role));
  const spans = (record, other) => Math.abs(record.left_px - other.left_px) <= FULL_WIDTH_PX &&
    Math.abs(record.right_px - other.right_px) <= FULL_WIDTH_PX;
  const freeText = (other) => other.text_length > 0 && !insideControl(other);
  // Field chrome: a surface whose only free text is label or legend text around one field or choice.
  const fieldChrome = (record, descendants) => {
    const fields = descendants.filter((other) => other.control === 'field' || other.control === 'choice');
    if (record.text_length > 0 || fields.length !== 1) return false;
    return descendants.every((other) => !freeText(other) ||
      pathTags(other.path.slice(record.path.length)).some((tag) => tag === 'label' || tag === 'legend'));
  };
  const candidates = records.filter((record, position) => {
    if (position === 0 && record.path === root) return false;
    if (record.control !== null || record.icon || NON_CONTAINER_TAGS.has(record.tag)) return false;
    if (NON_CONTAINER_ROLES.has(record.role) || record.height_px < CONTAINER_MIN_HEIGHT_PX) return false;
    if (record.tag === 'a' && record.height_px <= CONTROL_MAX_HEIGHT_PX) return false; // a link, not a card
    if (inNavigation(record)) return false;
    const fill = fillOf(record);
    const backdropRecord = index.ancestors(record).find((a) => fillOf(a) !== null);
    const backdrop = backdropRecord ? fillOf(backdropRecord) : { r: 255, g: 255, b: 255, a: 1 };
    const surface = (record.border_radius_px > 0 && record.border_radius_px < record.height_px / 2) ||
      (fill !== null && !sameColor(fill, backdrop));
    if (!surface) return false;
    const descendants = records.filter((other) => index.isDescendant(other, record));
    const children = descendants.filter((other) => parentPath(other.path) === record.path);
    if (children.length === 1 && children[0].tag === 'table') return false; // a table frame is table structure
    if (fieldChrome(record, descendants)) return false;
    return record.text_length > 0 || descendants.some(freeText);
  });
  // Outer surfaces first. A surface spanning the full width of its container is part of that
  // container (a header or footer strip); a radius-0 fill spanning its parent is a row highlight
  // or a band, not a container.
  const depth = (record) => record.path.split(' > ').length;
  const containerSet = new Set();
  const parts = new Set();
  for (const record of [...candidates].sort((a, b) => depth(a) - depth(b))) {
    const ancestors = index.ancestors(record);
    const host = ancestors.find((a) => containerSet.has(a));
    if (host && spans(record, host)) parts.add(record);
    else if (!(record.border_radius_px === 0 && ancestors.length > 0 && spans(record, ancestors[0]))) {
      containerSet.add(record);
    }
  }
  const containers = candidates.filter((record) => containerSet.has(record));
  const nested = containers.filter((record) => index.ancestors(record).some((a) => containerSet.has(a)));
  // Radius consistency per container kind: ARIA role (or none), tag and size class.
  const radiiByKind = new Map();
  for (const record of containers) {
    const size = record.height_px >= PANEL_MIN_HEIGHT_PX ? 'panel' : 'compact';
    const key = `${record.role ?? 'none'}|${record.tag}|${size}`;
    if (!radiiByKind.has(key)) radiiByKind.set(key, { radii: new Set(), path: record.path });
    radiiByKind.get(key).radii.add(Math.round(record.border_radius_px * 2) / 2);
  }
  const kindGroups = [...radiiByKind.values()].map(({ radii, path }) => ({ value: radii.size, path }));

  // Radii on the scale. Pills (radius >= half the height), tiny elements, choices and container
  // parts (whose radius follows their container) skip it.
  const radiusApplies = (record) =>
    record.border_radius_px > 0 && record.height_px >= RADIUS_MIN_HEIGHT_PX &&
    record.border_radius_px < record.height_px / 2 - RADIUS_MATCH_PX && record.control !== 'choice' &&
    !parts.has(record);
  const offScale = new Map();
  for (const record of records) {
    if (!radiusApplies(record)) continue;
    if (scale.radii_px.some((value) => Math.abs(value - record.border_radius_px) <= RADIUS_MATCH_PX)) continue;
    const key = Math.round(record.border_radius_px * 2) / 2;
    if (!offScale.has(key)) offScale.set(key, record.path);
  }
  const firstOffScale = [...offScale.values()][0] ?? root;

  return [
    groupMetric(dimension, 'UX-CRAFT-09', 'toolbar_height_spread_px', spreadGroups, TOOLBAR_EQUAL_HEIGHT_PX, root),
    groupMetric(dimension, 'UX-CRAFT-09', 'icon_sizes_per_group', iconSizeGroups, 1, root),
    maxMetric(dimension, 'UX-CRAFT-08', 'off_scale_radius_count', offScale.size, 0, firstOffScale),
    groupMetric(dimension, 'UX-CRAFT-08', 'container_radii_per_role', kindGroups, 1, root),
    maxMetric(dimension, 'UX-CRAFT-08', 'nested_container_count', nested.length, 0, nested[0]?.path ?? root),
  ];
}

function scoreOf(metrics) {
  const missed = metrics.filter(({ met }) => !met);
  if (missed.length === 0) return 2;
  return missed.length === 1 && missed[0].within_band ? 1 : 0;
}

/**
 * Score craft records for the measured and mixed dimensions.
 *
 * Thresholds come from `scale` (project tokens, else CRAFT_SCALE_FALLBACK) and
 * bands from CRAFT_TOLERANCES. A dimension scores 2 when every metric is met,
 * 1 when exactly one metric misses within its band, otherwise 0. A metric with
 * nothing to measure (for example no numeric cells) is met.
 *
 * `scale` may add `status_colors` (hex, `rgb()` or `rgba()` colors of the
 * project's status roles; other formats throw TypeError);
 * otherwise the status tone names map to CRAFT_STATUS_TONES. Hue families of
 * status colors do not count as accents, except one family that carries a
 * primary action when no other accent family does.
 *
 * @param {object[]} records craft records in document order
 * @param {{ scale?: object }} [options]
 * @returns {{ scores: object, issues: object[], judgement: string[], metrics: object[] }}
 */
export function scoreCraft(records, { scale = CRAFT_SCALE_FALLBACK } = {}) {
  validateRecords(records);
  validateScale(scale);
  const index = buildIndex(records);
  const metrics = [
    ...typographyMetrics(records, scale, index),
    ...spacingMetrics(records, scale),
    ...alignmentMetrics(records, index),
    ...colorMetrics(records, scale),
    ...actionMetrics(records, index),
    ...consistencyMetrics(records, scale, index),
  ];
  const scores = {};
  for (const id of SCORED_IDS) scores[id] = scoreOf(metrics.filter(({ dimension }) => dimension === id));
  const issues = [];
  for (const item of metrics) {
    if (item.met) continue;
    const entries = item.groups?.length ? item.groups : [{ observed: item.observed, path: item.path }];
    for (const entry of entries) {
      issues.push({ rule_id: item.rule_id, metric: item.metric, observed: entry.observed, expected: item.expected, path: entry.path });
    }
  }
  issues.sort((a, b) => compareText(a.rule_id, b.rule_id) || compareText(a.metric, b.metric) || compareText(a.path, b.path));
  return {
    scores,
    issues,
    judgement: [...JUDGEMENT_IDS],
    metrics: metrics.map(({ groups, ...item }) => item),
  };
}

function validPoints(value) {
  return Number.isInteger(value) && value >= 0 && value <= CRAFT_THRESHOLDS.points_per_dimension;
}

/**
 * Combine measured scores with judgement scores and tropes.
 *
 * `scores` holds only judgement and mixed dimensions (`hierarchy-action`,
 * `data`, `content`), each 0, 1 or 2, and every one is required. A mixed
 * dimension takes the lower of its measured and judged score. `tropes` lists
 * ids from CRAFT_TROPES; any trope caps the total at CRAFT_THRESHOLDS.trope_cap.
 *
 * @param {{ scores: object, judgement?: string[] }} measured result of scoreCraft
 * @param {{ scores?: object, tropes?: string[] }} [judged]
 * @returns {{ total: number, max: number, verdict: string, capped: boolean, dimensions: object }}
 */
export function combineCraftScore(measured, { scores = {}, tropes = [] } = {}) {
  if (!isPlainObject(measured) || !isPlainObject(measured.scores)) {
    throw new TypeError('measured must be a scoreCraft result');
  }
  for (const key of Object.keys(measured.scores)) {
    if (!SCORED_IDS.includes(key)) throw new TypeError(`measured scores hold unknown or judgement-only dimension ${key}`);
  }
  for (const id of SCORED_IDS) {
    if (!validPoints(measured.scores[id])) throw new TypeError(`measured score for ${id} must be 0, 1 or 2`);
  }
  if (!isPlainObject(scores)) throw new TypeError('scores must be an object');
  for (const [key, value] of Object.entries(scores)) {
    if (!DIMENSION_IDS.has(key)) throw new TypeError(`unknown dimension ${key}`);
    if (!JUDGEMENT_IDS.includes(key)) throw new TypeError(`dimension ${key} is measured, not judged`);
    if (!validPoints(value)) throw new TypeError(`score for ${key} must be 0, 1 or 2`);
  }
  for (const id of JUDGEMENT_IDS) {
    if (!(id in scores)) throw new TypeError(`judgement score for ${id} is required`);
  }
  if (!Array.isArray(tropes)) throw new TypeError('tropes must be an array of trope ids');
  for (const trope of tropes) {
    if (!TROPE_IDS.has(trope)) throw new TypeError(`unknown trope ${trope}`);
  }
  const dimensions = {};
  for (const { id, mode } of CRAFT_DIMENSIONS) {
    if (mode === 'measured') dimensions[id] = measured.scores[id];
    else if (mode === 'judgement') dimensions[id] = scores[id];
    else dimensions[id] = Math.min(measured.scores[id], scores[id]);
  }
  const raw = Object.values(dimensions).reduce((sum, value) => sum + value, 0);
  const capped = tropes.length > 0 && raw > CRAFT_THRESHOLDS.trope_cap;
  const total = capped ? CRAFT_THRESHOLDS.trope_cap : raw;
  const { craft_ready_min: ready, polish_min: polish } = CRAFT_THRESHOLDS.verdict;
  const verdict = total >= ready ? 'craft-ready' : total >= polish ? 'polish' : 'rework';
  return { total, max: CRAFT_THRESHOLDS.max_score, verdict, capped, dimensions };
}

const CRAFT_EXPRESSIVE_FLAGS = Object.freeze(['gradient', 'multi_accent', 'centered_hero']);
const CRAFT_EVIDENCE_KEYS = Object.freeze(['records', 'profile', 'scale', 'expressiveness', 'provenance', 'tropes']);
/** SHA-256 of a capture: 64 lowercase hex characters (equal to the design review pattern). */
export const CRAFT_CAPTURE_SHA256 = Object.freeze(/^[0-9a-f]{64}$/);
const CRAFT_VIEWPORT_TEXT = Object.entries(CRAFT_CAPTURE_VIEWPORTS).map(([name, width]) => `${name} ${width}`)
  .join(', ').replace(/, ([^,]*)$/, ' or $1');

/** Normalized capture provenance, or the list of missing provenance fields. */
function craftProvenance(provenance) {
  if (provenance === undefined || provenance === null) return { missing: ['capture_sha256', 'viewport'] };
  if (!isPlainObject(provenance)) throw new TypeError('provenance must be an object with capture_sha256 and viewport');
  for (const key of Object.keys(provenance)) {
    if (key !== 'capture_sha256' && key !== 'viewport') throw new TypeError(`provenance has unknown field ${key}`);
  }
  const absent = (value) => value === undefined || value === null || value === '';
  const missing = [];
  const hash = provenance.capture_sha256;
  if (absent(hash)) missing.push('capture_sha256');
  else if (typeof hash !== 'string' || !CRAFT_CAPTURE_SHA256.test(hash)) {
    throw new TypeError('provenance.capture_sha256 must be 64 lowercase hex characters');
  }
  const view = provenance.viewport;
  let named = null;
  if (absent(view)) missing.push('viewport');
  else {
    const name = typeof view === 'string' ? view : view?.name;
    const exact = typeof view === 'string' ||
      (isPlainObject(view) && Object.keys(view).every((key) => key === 'name' || key === 'width_px') &&
        view.width_px === CRAFT_CAPTURE_VIEWPORTS[name]);
    if (typeof name !== 'string' || !Object.hasOwn(CRAFT_CAPTURE_VIEWPORTS, name) || !exact) {
      throw new TypeError(`provenance.viewport must be ${CRAFT_VIEWPORT_TEXT}`);
    }
    named = { name, width_px: CRAFT_CAPTURE_VIEWPORTS[name] };
  }
  return missing.length > 0 ? { missing } : { capture_sha256: hash, viewport: named };
}

/**
 * Score captured craft records under a surface profile.
 *
 * Input: `{records, profile, scale?, expressiveness?, provenance, tropes?}`.
 * `profile` is `ops`, `dashboard` or `web`; `scale` comes from the theme
 * (`themeCraftScale`) or defaults to CRAFT_SCALE_FALLBACK; `expressiveness`
 * holds the theme's boolean `gradient`, `multi_accent` and `centered_hero`
 * flags; `provenance` is `{capture_sha256, viewport}` with a viewport name or
 * `{name, width_px}`; `tropes` lists observed trope ids.
 *
 * Without `provenance.capture_sha256` or `provenance.viewport` the result is
 * `{status: 'not-run', profile, missing}` and no score: a craft score needs a
 * capture. Otherwise the effective scale sets `max_accent_hues` to the
 * profile's value (one accent) whatever the scale says, unless the web
 * `multi_accent` flag lets the scale value through; it keeps the content and
 * data text floors at least at the fallback values, and the records are scored
 * with `scoreCraft`. Flags have no effect on ops and dashboard. Observed tropes
 * allowed by a declared web flag move from `tropes` to `allowed_tropes`; a
 * flag-allowed trope that was not observed is not listed.
 *
 * @param {object} evidence
 * @returns {object} `{status: 'not-run', profile, missing}` or
 *   `{status: 'verified', profile, provenance, scale, contrast_policy, allowed_tropes, tropes, scores, issues, judgement, metrics}`
 */
export function scoreCraftEvidence(evidence) {
  if (!isPlainObject(evidence)) throw new TypeError('evidence must be an object with records, profile and provenance');
  for (const key of Object.keys(evidence)) {
    if (!CRAFT_EVIDENCE_KEYS.includes(key)) throw new TypeError(`evidence has unknown field ${key}`);
  }
  const { profile: profileId, scale = CRAFT_SCALE_FALLBACK, expressiveness = {}, tropes = [] } = evidence;
  if (typeof profileId !== 'string' || !Object.hasOwn(CRAFT_SURFACE_PROFILES, profileId)) {
    throw new TypeError('profile must be ops, dashboard or web');
  }
  const surface = CRAFT_SURFACE_PROFILES[profileId];
  validateScale(scale);
  if (!isPlainObject(expressiveness)) throw new TypeError('expressiveness must be an object of boolean flags');
  for (const [flag, value] of Object.entries(expressiveness)) {
    if (!CRAFT_EXPRESSIVE_FLAGS.includes(flag)) throw new TypeError(`unknown expressiveness flag ${flag}`);
    if (typeof value !== 'boolean') throw new TypeError(`expressiveness flag ${flag} must be a boolean`);
  }
  if (!Array.isArray(tropes)) throw new TypeError('tropes must be an array of trope ids');
  for (const trope of tropes) {
    if (!TROPE_IDS.has(trope)) throw new TypeError(`unknown trope ${trope}`);
  }
  const captured = craftProvenance(evidence.provenance);
  if (captured.missing) return { status: 'not-run', profile: profileId, missing: captured.missing };

  const declared = Object.entries(surface.expressive_flags).filter(([flag]) => expressiveness[flag] === true);
  const allowedTropes = CRAFT_TROPES.map(({ id }) => id)
    .filter((id) => tropes.includes(id) && declared.some(([, rule]) => rule.allows_trope === id));
  const scaleAccents = declared.some(([, rule]) => rule.max_accent_hues === 'scale');
  const effective = {};
  for (const [key, value] of Object.entries(scale)) effective[key] = Array.isArray(value) ? [...value] : value;
  effective.max_accent_hues = scaleAccents ? scale.max_accent_hues : surface.max_accent_hues;
  effective.min_content_font_px = Math.max(scale.min_content_font_px, surface.a11y_floors.min_content_font_px);
  effective.min_data_font_px = Math.max(scale.min_data_font_px, surface.a11y_floors.min_data_font_px);
  const measured = scoreCraft(evidence.records, { scale: effective });
  return {
    status: 'verified',
    profile: profileId,
    provenance: captured,
    scale: effective,
    contrast_policy: surface.contrast_policy,
    allowed_tropes: allowedTropes,
    tropes: tropes.filter((trope) => !allowedTropes.includes(trope)),
    ...measured,
  };
}
