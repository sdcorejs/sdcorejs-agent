import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as craft from '../../_refs/shared/visual-craft.mjs';
import { evaluateReviewContract } from '../../_refs/shared/review-contract.mjs';

const {
  CRAFT_DIMENSIONS, CRAFT_SCALE_FALLBACK, CRAFT_STATUS_TONES, CRAFT_THRESHOLDS, CRAFT_TOLERANCES, CRAFT_TROPES,
  collectCraftRecords, combineCraftScore, scoreCraft,
} = craft;
const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (relative) => readFile(path.join(root, relative), 'utf8');
const flatten = (text) => text.replace(/\s+/g, ' ');
const MODULE = '_refs/shared/visual-craft.mjs';
const RUBRIC = '_refs/shared/review-visual-craft.md';
const FORBIDDEN_COLLECTOR_TOKENS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'localStorage', 'sessionStorage',
  'indexedDB', 'document.cookie', 'document.write', 'innerHTML', 'setAttribute', 'appendChild', 'insertAdjacent', 'postMessage',
  '.focus(', 'scrollIntoView', '.click(', 'dispatchEvent', 'classList', '.style.', '.remove(', 'eval(', 'Function('];
const CONSTANT_NAMES = ['CRAFT_SCALE_FALLBACK', 'CRAFT_TROPES', 'CRAFT_DIMENSIONS', 'CRAFT_THRESHOLDS', 'CRAFT_STATUS_TONES',
  'CRAFT_TOLERANCES'];

function record(recordPath, overrides = {}) {
  return {
    path: recordPath, tag: 'div', role: null, text_length: 0, font_size_px: 14, font_weight: 400, line_height_px: 20,
    color: 'rgb(16, 24, 40)', background_color: 'rgba(0, 0, 0, 0)', padding_px: [0, 0, 0, 0], margin_px: [0, 0, 0, 0],
    gap_px: [0, 0], border_radius_px: 0, height_px: 20, left_px: 0, right_px: 100, text_align: 'start',
    tabular_nums: false, numeric_text: false, control: null, primary_action: false, icon: false, region: 'main',
    ...overrides,
  };
}

const MAIN = 'main';
const HEADER = 'main > header:nth-of-type(1)';
const SECTION = 'main > section:nth-of-type(1)';
const TABLE = `${SECTION} > table:nth-of-type(1)`;
const HEAD_ROW = `${TABLE} > thead:nth-of-type(1) > tr:nth-of-type(1)`;
const BODY_ROW = `${TABLE} > tbody:nth-of-type(1) > tr:nth-of-type(1)`;
const DATA_CELL = `${BODY_ROW} > td:nth-of-type(1)`;

/** A clean task region: every measured dimension scores 2. */
function cleanScreen() {
  return [
    record(MAIN, { tag: 'main', role: 'main', padding_px: [24, 24, 24, 24], gap_px: [16, 16], height_px: 600,
      right_px: 1200, background_color: 'rgb(249, 250, 251)' }),
    record(HEADER, { tag: 'header', gap_px: [8, 8], height_px: 40, region: HEADER }),
    record(`${HEADER} > h1:nth-of-type(1)`, { tag: 'h1', role: 'heading', text_length: 6, font_size_px: 24,
      font_weight: 600, height_px: 32, region: HEADER }),
    record(`${HEADER} > button:nth-of-type(1)`, { tag: 'button', role: 'button', text_length: 6, font_weight: 500,
      color: 'rgb(255, 255, 255)', background_color: '#1570EF', padding_px: [8, 12, 8, 12], border_radius_px: 6,
      height_px: 36, text_align: 'center', control: 'button', primary_action: true, region: HEADER }),
    record(`${HEADER} > button:nth-of-type(2)`, { tag: 'button', role: 'button', text_length: 6, font_weight: 500,
      padding_px: [8, 12, 8, 12], border_radius_px: 6, height_px: 36, text_align: 'center', control: 'button',
      region: HEADER }),
    record(`${HEADER} > button:nth-of-type(2) > svg:nth-of-type(1)`, { tag: 'svg', height_px: 16, icon: true,
      region: HEADER }),
    record(SECTION, { tag: 'section', role: 'region', background_color: 'rgb(255, 255, 255)', border_radius_px: 8,
      padding_px: [16, 16, 16, 16], height_px: 400, region: SECTION }),
    record(`${SECTION} > p:nth-of-type(1)`, { tag: 'p', text_length: 40, region: SECTION }),
    record(`${SECTION} > span:nth-of-type(1)`, { tag: 'span', text_length: 4, font_size_px: 12, font_weight: 500,
      color: '#067647', background_color: '#ECFDF3', padding_px: [4, 8, 4, 8], border_radius_px: 10, region: SECTION }),
    record(TABLE, { tag: 'table', role: 'table', height_px: 80, region: TABLE }),
    record(`${HEAD_ROW} > th:nth-of-type(1)`, { tag: 'th', role: 'columnheader', text_length: 6, font_size_px: 13,
      font_weight: 600, padding_px: [8, 12, 8, 12], left_px: 200, right_px: 300, text_align: 'end', region: TABLE }),
    record(DATA_CELL, { tag: 'td', role: 'cell', text_length: 8, font_size_px: 13,
      padding_px: [8, 12, 8, 12], left_px: 200, right_px: 300, text_align: 'end', tabular_nums: true,
      numeric_text: true, region: TABLE }),
  ];
}

function edit(records, recordPath, overrides) {
  return records.map((item) => (item.path === recordPath ? { ...item, ...overrides } : item));
}

const BADGE = `${SECTION} > span:nth-of-type(1)`;
const score = (records, options) => scoreCraft(records, options);
const issuesOf = (result) => result.issues.map(({ metric, observed, path: issuePath }) => [metric, observed, issuePath]);

function moduleLevelNames(source) {
  return [...source.matchAll(/^(?:export\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
}

test('the module is pure: no imports, deep-frozen canonical constants and a self-contained collector', async () => {
  const source = await read(MODULE);
  assert.doesNotMatch(source, /^\s*import\b/m);
  assert.doesNotMatch(source, /\bimport\s*\(/);
  assert.doesNotMatch(source, /\brequire\s*\(/);
  assert.match(source, /^[\x00-\x7F]*$/, 'module source stays ASCII');
  assert.ok(!source.includes(']('), 'bundle link scanners find no markdown link in the module');

  const collector = collectCraftRecords.toString();
  for (const token of FORBIDDEN_COLLECTOR_TOKENS) assert.ok(!collector.includes(token), `collector avoids ${token}`);
  for (const name of CONSTANT_NAMES) assert.ok(!collector.includes(name), `collector does not reference ${name}`);
  const names = moduleLevelNames(source);
  for (const expected of ['deepFreeze', 'parseColor', 'fillOf', 'CRAFT_TOLERANCES', 'CONTROL_MAX_HEIGHT_PX', 'scoreCraft']) {
    assert.ok(names.includes(expected), `module-level name scan finds ${expected}`);
  }
  for (const name of names) {
    if (name === 'collectCraftRecords' || name === 'parseColor') continue; // parseColor is shadowed locally
    assert.doesNotMatch(collector, new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`), `collector does not reach module-level ${name}`);
  }
  assert.match(collector, /function parseColor\(/, 'the collector defines its own parseColor');
  const isolated = new Function(`return ${collector}`)();
  assert.equal(typeof isolated, 'function');

  for (const name of CONSTANT_NAMES) {
    const walk = (value) => {
      assert.ok(Object.isFrozen(value), `${name} is deep-frozen`);
      for (const child of Object.values(value)) if (child && typeof child === 'object') walk(child);
    };
    walk(craft[name]);
  }
  assert.deepEqual(CRAFT_SCALE_FALLBACK.status_tones, Object.keys(CRAFT_STATUS_TONES));
  assert.deepEqual(CRAFT_DIMENSIONS.map(({ id }) => id),
    ['typography', 'spacing', 'alignment', 'color', 'hierarchy-action', 'data', 'consistency', 'content']);
  assert.equal(CRAFT_THRESHOLDS.max_score, CRAFT_DIMENSIONS.length * CRAFT_THRESHOLDS.points_per_dimension);
  assert.deepEqual(CRAFT_THRESHOLDS.verdict, { craft_ready_min: 14, polish_min: 10 });
  assert.equal(CRAFT_THRESHOLDS.trope_cap, 13);
  assert.equal(CRAFT_TROPES.length, 8);
});

// ---------------------------------------------------------------------------
// A minimal DOM double: proves the collector runs from its own source with no module scope.
// ---------------------------------------------------------------------------

function element(localName, { attrs = {}, base = {}, props = {}, fields = {}, rect = {}, text = '', children = [] } = {}) {
  const box = { left: 0, top: 0, width: 100, height: 20, ...rect };
  const el = {
    localName, attrs, base, props, ...fields, children: [], childNodes: [], parentElement: null,
    getAttribute: (name) => (Object.hasOwn(attrs, name) ? attrs[name] : null),
    hasAttribute: (name) => Object.hasOwn(attrs, name),
    getBoundingClientRect: () => ({ ...box, right: box.left + box.width, bottom: box.top + box.height }),
  };
  if (text) el.childNodes.push({ nodeType: 3, nodeValue: text });
  for (const child of children) {
    child.parentElement = el;
    el.children.push(child);
    el.childNodes.push(child);
  }
  return el;
}

function computedStyle(el) {
  return {
    display: 'block', opacity: '1', visibility: 'visible', color: 'rgb(16, 24, 40)', backgroundColor: 'rgba(0, 0, 0, 0)',
    fontSize: '14px', fontWeight: '400', lineHeight: 'normal', rowGap: 'normal', columnGap: 'normal', textAlign: 'start',
    direction: 'ltr', fontVariantNumeric: 'normal', fontFeatureSettings: 'normal', fontFamily: 'sans-serif',
    paddingLeft: '0px', paddingRight: '0px', overflowX: 'visible', overflowY: 'visible', clip: 'auto', clipPath: 'none',
    flexDirection: 'row', justifyContent: 'normal', justifyItems: 'normal', flexGrow: '0', ...el.base,
    getPropertyValue: (name) => el.props[name] ?? '0px',
  };
}

function documentFor(main) {
  const querySelector = (selector) => {
    if (selector.includes('[[')) throw Object.assign(new Error(`'${selector}' is not a valid selector`), { name: 'SyntaxError' });
    return selector === '.pp-main' ? main : null;
  };
  return { defaultView: { getComputedStyle: computedStyle }, querySelector };
}

function withDocument(doc, run) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.document = doc;
  try {
    return run(new Function(`return ${collectCraftRecords.toString()}`)());
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  }
}

const BLUE = { backgroundColor: 'rgb(21, 112, 239)', color: 'rgb(255, 255, 255)', textAlign: 'center' };
const PADDED = { 'padding-left': '12px', 'padding-right': '12px' };
const cellProps = { 'padding-left': '8px', 'padding-right': '8px' };

function fakeDocument() {
  const icon = element('svg', { rect: { left: 412, width: 16, height: 16 } });
  const primary = element('button', { text: 'Create', rect: { left: 300, width: 80, height: 36 }, base: BLUE,
    props: { ...PADDED, 'border-top-left-radius': '6px' } });
  const secondary = element('button', { text: ' Export ', children: [icon], rect: { left: 400, width: 90, height: 36 },
    attrs: { 'aria-pressed': 'false' }, base: { textAlign: 'center' } });
  const toggled = element('button', { text: 'Bold', rect: { left: 500, width: 60, height: 36 }, base: BLUE,
    attrs: { 'aria-pressed': 'true' } });
  const header = element('header', { base: { rowGap: '8px', columnGap: '8px' }, rect: { height: 40, width: 600 },
    children: [primary, secondary, toggled] });
  const hidden = element('div', { base: { display: 'none' }, text: 'hidden' });
  const tinted = element('div', { text: 'Owner', base: { color: 'oklch(0.6 0.2 260)', textAlign: 'right' } });
  const faded = element('div', { base: { opacity: '0' }, text: 'Faded', children: [element('p', { text: 'Faded child' })] });
  const veiled = element('div', { base: { visibility: 'hidden' }, text: 'Veiled', children: [
    element('p', { text: 'Shown' }),
    element('p', { text: 'Still hidden', base: { visibility: 'hidden' } }),
  ] });
  const srOnly = element('span', { text: 'for screen readers', rect: { width: 1, height: 1 },
    base: { overflowX: 'hidden', overflowY: 'hidden', clip: 'rect(0px, 0px, 0px, 0px)' } });
  const collapsed = element('div', { rect: { height: 0 }, base: { overflowY: 'hidden' },
    children: [element('p', { text: 'Collapsed body' })] });
  const password = element('input', { fields: { type: 'password', value: 'secret' }, rect: { height: 36 } });
  const linkButton = element('a', { text: 'Open', attrs: { href: '#open' }, rect: { height: 36 },
    props: { ...PADDED, 'border-top-width': '1px' }, base: { paddingLeft: '12px', paddingRight: '12px' } });
  const linkCard = element('a', { text: 'Quarterly report', attrs: { href: '#report' }, rect: { height: 120 },
    props: { ...PADDED, 'border-top-width': '1px' }, base: { paddingLeft: '12px', paddingRight: '12px' } });
  const cell = (options) => element('td', { rect: { left: 600, width: 100, height: 36 }, props: cellProps, ...options });
  const row = element('tr', { children: [
    cell({ text: '12,50 €', base: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }),
    cell({ text: '05.12.2024' }),
    cell({ text: '1 234,50 €', base: { direction: 'rtl', textAlign: 'left' } }),
    cell({ children: [element('div', { text: '1.000.000 ₫', rect: { left: 608, width: 84 },
      base: { display: 'flex', justifyContent: 'flex-end' } })] }),
    cell({ children: [element('span', { text: '42', rect: { left: 660, width: 32 } })] }),
    cell({ text: '#1024' }),
    cell({ children: [element('div', { rect: { left: 608, width: 84 }, base: { display: 'flex', justifyContent: 'flex-end' },
      children: [element('span', { text: '77', rect: { left: 608, width: 84 } })] })] }),
    cell({ base: { direction: 'rtl' }, children: [element('span', { text: '64', rect: { left: 608, width: 32 },
      base: { direction: 'rtl' } })] }),
  ] });
  const table = element('table', { rect: { width: 400, height: 40 }, children: [element('tbody', { children: [row] })] });
  const main = element('main', { attrs: { class: 'pp-main' }, rect: { width: 1200, height: 600 },
    base: { backgroundColor: 'rgb(255, 255, 255)' }, props: { 'padding-top': '24px' },
    children: [header, hidden, tinted, faded, veiled, srOnly, collapsed, password, linkButton, linkCard, table] });
  return documentFor(main);
}

test('the collector reads a DOM double in document order with generic control, icon and region signals', () => {
  assert.throws(() => collectCraftRecords({ limit: 0 }), TypeError);
  assert.throws(() => collectCraftRecords({ region: 7 }), TypeError);
  assert.throws(() => collectCraftRecords({}), TypeError, 'no rendered document');
  withDocument(fakeDocument(), (isolated) => {
    const records = isolated();
    const P = '.pp-main';
    const CELLS = `${P} > table:nth-of-type(1) > tbody:nth-of-type(1) > tr:nth-of-type(1)`;
    assert.deepEqual(records.map(({ path: recordPath }) => recordPath), [
      P,
      `${P} > header:nth-of-type(1)`,
      `${P} > header:nth-of-type(1) > button:nth-of-type(1)`,
      `${P} > header:nth-of-type(1) > button:nth-of-type(2)`,
      `${P} > header:nth-of-type(1) > button:nth-of-type(2) > svg:nth-of-type(1)`,
      `${P} > header:nth-of-type(1) > button:nth-of-type(3)`,
      `${P} > div:nth-of-type(2)`,
      `${P} > div:nth-of-type(4) > p:nth-of-type(1)`,
      `${P} > input:nth-of-type(1)`,
      `${P} > a:nth-of-type(1)`,
      `${P} > a:nth-of-type(2)`,
      `${P} > table:nth-of-type(1)`,
      `${P} > table:nth-of-type(1) > tbody:nth-of-type(1)`,
      CELLS,
      `${CELLS} > td:nth-of-type(1)`,
      `${CELLS} > td:nth-of-type(2)`,
      `${CELLS} > td:nth-of-type(3)`,
      `${CELLS} > td:nth-of-type(4)`,
      `${CELLS} > td:nth-of-type(4) > div:nth-of-type(1)`,
      `${CELLS} > td:nth-of-type(5)`,
      `${CELLS} > td:nth-of-type(5) > span:nth-of-type(1)`,
      `${CELLS} > td:nth-of-type(6)`,
      `${CELLS} > td:nth-of-type(7)`,
      `${CELLS} > td:nth-of-type(7) > div:nth-of-type(1)`,
      `${CELLS} > td:nth-of-type(7) > div:nth-of-type(1) > span:nth-of-type(1)`,
      `${CELLS} > td:nth-of-type(8)`,
      `${CELLS} > td:nth-of-type(8) > span:nth-of-type(1)`,
    ], 'display none, opacity 0, visibility hidden, screen-reader-only and collapsed boxes are skipped');
    const byPath = new Map(records.map((item) => [item.path, item]));
    const at = (suffix) => byPath.get(`${P}${suffix}`);
    const [main, header, primary, secondary, icon, toggled, tinted] = records;
    assert.equal(main.role, 'main');
    assert.equal(header.role, null, 'a header inside main is not a banner');
    assert.equal(header.region, header.path);
    assert.deepEqual([primary.control, primary.primary_action, primary.region], ['button', true, header.path]);
    assert.deepEqual([secondary.control, secondary.primary_action, secondary.text_length], ['button', false, 6]);
    assert.deepEqual([toggled.control, toggled.primary_action], ['button', false], 'a pressed toggle is not a primary action');
    assert.deepEqual([icon.icon, icon.height_px, icon.left_px], [true, 16, 412]);
    assert.equal(tinted.color.startsWith('rgb('), true, 'oklch normalizes to rgb');
    assert.equal(tinted.text_align, 'end');
    assert.equal(tinted.region, '.pp-main');
    assert.equal(at(' > div:nth-of-type(4) > p:nth-of-type(1)').text_length, 5, 'a visible child of a hidden parent counts');
    assert.deepEqual([at(' > input:nth-of-type(1)').text_length, at(' > input:nth-of-type(1)').control], [0, 'field'],
      'password values are never read');
    assert.equal(at(' > a:nth-of-type(1)').control, 'button', 'a control-sized bordered link is a button');
    assert.equal(at(' > a:nth-of-type(2)').control, null, 'a taller bordered link is a card');
    const cellAt = (n, child = '') => byPath.get(`${CELLS} > td:nth-of-type(${n})${child}`);
    assert.deepEqual([cellAt(1).numeric_text, cellAt(1).text_align, cellAt(1).tabular_nums], [true, 'end', true],
      'a trailing currency sign after a no-break space stays numeric');
    assert.equal(cellAt(2).numeric_text, false, 'a d.m.y date is not numeric');
    assert.deepEqual([cellAt(3).numeric_text, cellAt(3).text_align, cellAt(3).tabular_nums], [true, 'end', false],
      'text-align left mirrors to end in right-to-left cells');
    assert.deepEqual([cellAt(4, ' > div:nth-of-type(1)').numeric_text, cellAt(4, ' > div:nth-of-type(1)').text_align],
      [true, 'end'], 'a row flex container justified to the end reports end');
    assert.deepEqual([cellAt(5, ' > span:nth-of-type(1)').numeric_text, cellAt(5, ' > span:nth-of-type(1)').text_align],
      [true, 'end'], 'a box touching only the end of the cell content box reports end');
    assert.equal(cellAt(6).numeric_text, false, 'a # identifier is not numeric');
    assert.equal(cellAt(7, ' > div:nth-of-type(1) > span:nth-of-type(1)').text_align, 'end',
      'a box filling the cell takes the placement of its row flex parent');
    assert.equal(cellAt(8, ' > span:nth-of-type(1)').text_align, 'end', 'in right-to-left cells the logical end is the left edge');
    assert.equal(records.find((item) => item.path.endsWith('p:nth-of-type(1)')).numeric_text, false);
    assert.deepEqual(header.gap_px, [8, 8]);
    assert.deepEqual(main.padding_px, [24, 0, 0, 0]);
    assert.doesNotThrow(() => scoreCraft(records));
    assert.equal(isolated({ limit: 2 }).length, 2, 'exactly limit records means truncated');
    assert.throws(() => isolated({ region: '.missing' }), TypeError);
    assert.throws(() => isolated({ region: '[[' }), { name: 'TypeError', message: 'region must be a valid CSS selector: [[' });
  });
  const crowd = element('main', { base: { visibility: 'hidden' },
    children: Array.from({ length: 30 }, () => element('i', { base: { visibility: 'hidden' } })) });
  withDocument(documentFor(crowd), (isolated) => {
    assert.throws(() => isolated({ limit: 2 }), { name: 'RangeError', message: /region exceeds 20 visited elements/ });
    assert.deepEqual(isolated({ limit: 4 }), [], 'under the visit cap an invisible region yields no records');
  });
});

test('the collector numeric and date patterns follow Intl output', () => {
  const texts = {
    numeric: ['1.000.000 ₫', '12,50 €', '1 234,50 €', '$1,234.50', '-$12.00',
      '(1,234.50)', '45 %', '3 kg', '¥1,235', '25 °C', '0.75'],
    other: ['05.12.2024', '05/12/2024', '2024-12-05', '10:30', '#1024', 'INV-2041', 'Paid', '12 items left'],
  };
  for (const [kind, list] of Object.entries(texts)) {
    for (const text of list) {
      const main = element('main', { attrs: { class: 'pp-main' }, rect: { width: 400, height: 40 },
        children: [element('p', { text })] });
      const [, paragraph] = withDocument(documentFor(main), (isolated) => isolated());
      assert.equal(paragraph.numeric_text, kind === 'numeric', JSON.stringify(text));
    }
  }
});

test('identical records yield identical scores without mutating the input', () => {
  const records = cleanScreen();
  const before = structuredClone(records);
  const first = scoreCraft(records);
  const second = scoreCraft(structuredClone(records));
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(first), JSON.stringify(scoreCraft(records)));
  assert.deepEqual(records, before);
  assert.deepEqual(first.scores, { typography: 2, spacing: 2, alignment: 2, color: 2, 'hierarchy-action': 2, consistency: 2 });
  assert.deepEqual(first.issues, []);
  assert.deepEqual(first.judgement, ['hierarchy-action', 'data', 'content']);
  assert.deepEqual(Object.keys(CRAFT_TOLERANCES).sort(), [...new Set(first.metrics.map(({ metric }) => metric))].sort());
});

test('typography scores 2, 1 and 0 per metric against the fallback or project scale', () => {
  const wide = { ...CRAFT_SCALE_FALLBACK, font_sizes_px: [10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 32] };
  assert.equal(score(cleanScreen()).scores.typography, 2);
  const text = (n, overrides) => record(`${SECTION} > div:nth-of-type(${n})`, { text_length: 5, region: SECTION,
    left_px: 16, right_px: 84, ...overrides });

  const banded = score(edit(cleanScreen(), BADGE, { font_size_px: 11 }), { scale: wide });
  assert.equal(banded.scores.typography, 1);
  assert.deepEqual(banded.issues, [{ rule_id: 'UX-CRAFT-02', metric: 'min_content_font_px', observed: 11, expected: '>= 12', path: BADGE }]);
  assert.equal(score(edit(cleanScreen(), BADGE, { font_size_px: 10 }), { scale: wide }).scores.typography, 0);
  assert.equal(score(edit(cleanScreen(), BADGE, { font_size_px: 11, font_weight: 700 }), { scale: wide }).scores.typography, 0);
  const smallData = score(edit(cleanScreen(), DATA_CELL, { font_size_px: 12 }));
  assert.deepEqual([smallData.scores.typography, smallData.issues[0].metric], [1, 'min_data_font_px']);
  assert.equal(score(edit(cleanScreen(), DATA_CELL, { font_size_px: 11 }), { scale: wide }).scores.typography, 0);
  assert.equal(score(edit(cleanScreen(), BADGE, { font_size_px: 11 }), { scale: { ...wide, min_content_font_px: 10 } })
    .scores.typography, 2, 'project tokens replace the fallback scale');

  // font_size_count: 4 sizes in the clean screen, at most 6.
  const sized = (sizes) => [...cleanScreen(), ...sizes.map((size, n) => text(n + 1, { font_size_px: size }))];
  assert.equal(score(sized([16, 18]), { scale: wide }).scores.typography, 2);
  const seven = score(sized([16, 18, 20]), { scale: wide });
  assert.deepEqual([seven.scores.typography, issuesOf(seven)], [1, [['font_size_count', 7, SECTION.split(' > ')[0]]]]);
  assert.equal(score(sized([15, 16, 18, 20]), { scale: wide }).scores.typography, 0);

  // display_size_count: band 0, so one extra display size scores 0.
  assert.equal(score(sized([40])).scores.typography, 2);
  const displays = score(sized([40, 48]));
  assert.deepEqual([displays.scores.typography, issuesOf(displays)], [0, [['display_size_count', 2, MAIN]]]);

  // font_weight_count: 3 weights in the clean screen, at most 3.
  const weighted = (weights) => [...cleanScreen(), ...weights.map((weight, n) => text(n + 1, { font_weight: weight }))];
  assert.deepEqual(issuesOf(score(weighted([700]))), [['font_weight_count', 4, MAIN]]);
  assert.equal(score(weighted([700])).scores.typography, 1);
  assert.equal(score(weighted([700, 300])).scores.typography, 0);

  // off_ramp_font_size_count: sizes more than 0.5px from the ramp.
  assert.equal(score(sized([13.5])).scores.typography, 2, 'within 0.5px of the ramp');
  const off = score(sized([15]));
  assert.deepEqual([off.scores.typography, issuesOf(off)], [1, [['off_ramp_font_size_count', 1, `${SECTION} > div:nth-of-type(1)`]]]);
  assert.equal(score(sized([15, 17, 19])).scores.typography, 0, '15, 17 and 19px never score 2');
  assert.equal(score(sized([15, 17, 19]), { scale: { ...wide, font_sizes_px: [12, 13, 14, 15, 17, 19, 24], max_font_sizes: 7 } }).scores.typography,
    2, 'a project ramp that lists them passes');
});

test('badge text inside a cell is content text, not data text', () => {
  const badge = (fill) => record(`${DATA_CELL} > span:nth-of-type(1)`, { tag: 'span', text_length: 4, font_size_px: 12,
    font_weight: 500, background_color: fill, border_radius_px: 10, padding_px: [2, 8, 2, 8], region: TABLE });
  assert.equal(score([...cleanScreen(), badge('#ECFDF3')]).scores.typography, 2, 'a 12px filled badge meets the content minimum');
  const plain = score([...cleanScreen(), badge('rgba(0, 0, 0, 0)')]);
  assert.deepEqual([plain.scores.typography, plain.issues[0].metric], [1, 'min_data_font_px'], 'unfilled 12px cell text is data');
});

test('spacing scores the share of values on the step', () => {
  const spacing = (onStep, offStep) => [
    record('root', { region: 'root' }),
    ...Array.from({ length: onStep }, (_, index) => record(`root > div:nth-of-type(${index + 1})`, { padding_px: [8, 0, 0, 0], region: 'root' })),
    ...Array.from({ length: offStep }, (_, index) => record(`root > p:nth-of-type(${index + 1})`, { padding_px: [6, 0, 0, 0], region: 'root' })),
  ];
  assert.equal(score(spacing(10, 0)).scores.spacing, 2);
  const banded = score(spacing(87, 13));
  assert.equal(banded.scores.spacing, 1);
  assert.deepEqual(banded.issues, [{ rule_id: 'UX-CRAFT-04', metric: 'spacing_on_step_ratio', observed: 0.87, expected: '>= 0.9', path: 'root > p:nth-of-type(1)' }]);
  assert.equal(score(spacing(8, 2)).scores.spacing, 0);
});

test('hierarchy-action counts primary actions per region, excluding row actions and navigation', () => {
  const extra = (index, region = HEADER, parent = HEADER) => record(`${parent} > a:nth-of-type(${index})`, {
    tag: 'a', role: 'link', text_length: 4, control: 'button', primary_action: true, background_color: '#1570EF',
    color: 'rgb(255, 255, 255)', padding_px: [8, 12, 8, 12], border_radius_px: 6, height_px: 36, region });
  assert.equal(score(cleanScreen()).scores['hierarchy-action'], 2);
  const two = score([...cleanScreen(), extra(1)]);
  assert.equal(two.scores['hierarchy-action'], 1);
  assert.deepEqual(issuesOf(two), [['primary_actions_per_region', 2, HEADER]]);
  assert.equal(score([...cleanScreen(), extra(1), extra(2)]).scores['hierarchy-action'], 0);
  const sectionPrimary = (index) => record(`${SECTION} > button:nth-of-type(${index})`, { tag: 'button', role: 'button',
    text_length: 4, control: 'button', primary_action: true, background_color: '#1570EF', padding_px: [8, 12, 8, 12],
    border_radius_px: 6, height_px: 36, region: SECTION });
  assert.equal(score([...cleanScreen(), extra(1), sectionPrimary(1), sectionPrimary(2)]).scores['hierarchy-action'], 0,
    'the band covers one region only');
  const rowAction = record(`${BODY_ROW} > td:nth-of-type(2) > button:nth-of-type(1)`, { tag: 'button', role: 'button',
    text_length: 4, control: 'button', primary_action: true, background_color: '#1570EF', region: TABLE });
  const nav = record(`${SECTION} > nav:nth-of-type(1)`, { tag: 'nav', role: 'navigation', region: `${SECTION} > nav:nth-of-type(1)` });
  const current = record(`${SECTION} > nav:nth-of-type(1) > button:nth-of-type(1)`, { tag: 'button', role: 'button',
    text_length: 1, control: 'button', primary_action: true, background_color: '#1570EF', region: SECTION });
  const secondRow = { ...rowAction, path: `${BODY_ROW} > td:nth-of-type(2) > button:nth-of-type(2)` };
  assert.equal(score([...cleanScreen(), rowAction, secondRow, nav, current]).scores['hierarchy-action'], 2);
});

/** A table of `columns` numeric columns with one header and one body cell each. */
function numericGrid(columns, { startCells = 0, plainCells = 0, startHeaders = 0 } = {}) {
  const grid = 'main > table:nth-of-type(1)';
  const records = [record(MAIN, { tag: 'main', role: 'main', right_px: 2000, region: MAIN }),
    record(grid, { tag: 'table', role: 'table', height_px: 80, right_px: 2000, region: grid })];
  for (let n = 1; n <= columns; n += 1) {
    const box = { left_px: n * 100, right_px: n * 100 + 100, font_size_px: 13, text_length: 4, region: grid };
    records.push(record(`${grid} > thead:nth-of-type(1) > tr:nth-of-type(1) > th:nth-of-type(${n})`, { ...box, tag: 'th',
      role: 'columnheader', text_align: n <= startHeaders ? 'start' : 'end' }));
    records.push(record(`${grid} > tbody:nth-of-type(1) > tr:nth-of-type(1) > td:nth-of-type(${n})`, { ...box, tag: 'td',
      role: 'cell', numeric_text: true, text_align: n <= startCells ? 'start' : 'end', tabular_nums: n > plainCells }));
  }
  return records;
}

test('alignment scores 2, 1 and 0 per numeric metric', () => {
  assert.equal(score(numericGrid(10)).scores.alignment, 2);
  const cases = [
    ['startCells', 'numeric_end_aligned_ratio'], ['plainCells', 'numeric_tabular_ratio'],
    ['startHeaders', 'numeric_header_end_aligned_ratio'],
  ];
  for (const [option, name] of cases) {
    const banded = score(numericGrid(10, { [option]: 1 }));
    assert.deepEqual([banded.scores.alignment, issuesOf(banded).map(([metric, observed]) => [metric, observed])],
      [1, [[name, 0.9]]], option);
    assert.equal(score(numericGrid(10, { [option]: 2 })).scores.alignment, 0, `${option} beyond the band`);
  }
  assert.equal(score(edit(cleanScreen(), DATA_CELL, { text_align: 'start' })).scores.alignment, 0);
  assert.equal(score(edit(cleanScreen(), `${HEAD_ROW} > th:nth-of-type(1)`, { text_align: 'start' })).scores.alignment, 0);
  assert.equal(score(edit(cleanScreen(), DATA_CELL, { tabular_nums: false })).scores.alignment, 0);
});

test('color counts accent hue families, not status tones or swatches', () => {
  const hue = (n, color, overrides = {}) => record(`${SECTION} > h2:nth-of-type(${n})`, { tag: 'h2', role: 'heading',
    text_length: 8, color, region: SECTION, ...overrides });
  const purple = hue(1, 'rgb(122, 90, 248)');
  const decorated = score([...cleanScreen(), purple]);
  assert.equal(decorated.scores.color, 1);
  assert.deepEqual(issuesOf(decorated), [['accent_hue_count', 2, purple.path]], 'the issue points at the decoration');
  assert.equal(score([...cleanScreen(), purple, hue(2, 'rgb(238, 70, 188)')]).scores.color, 0);
  const danger = record(`${SECTION} > button:nth-of-type(1)`, { tag: 'button', role: 'button', text_length: 6,
    background_color: 'rgb(217, 45, 32)', color: 'rgb(255, 255, 255)', padding_px: [8, 12, 8, 12], border_radius_px: 6,
    height_px: 36, control: 'button', primary_action: true, region: SECTION });
  const withDanger = score([...cleanScreen(), danger]);
  assert.equal(withDanger.scores.color, 2, 'a filled danger action uses a status family, not a second accent');
  assert.equal(withDanger.scores['hierarchy-action'], 2);
  const swatch = (n, size) => record(`${SECTION} > i:nth-of-type(${n})`, { tag: 'i', background_color: 'rgb(122, 90, 248)',
    height_px: size, left_px: 16, right_px: 16 + size, region: SECTION });
  assert.equal(score([...cleanScreen(), swatch(1, 8), swatch(2, 12)]).scores.color, 2, 'legend swatches are not accents');
  assert.equal(score([...cleanScreen(), swatch(1, 13)]).scores.color, 1, 'a larger text-less fill counts');
  const projectStatus = { ...CRAFT_SCALE_FALLBACK, status_colors: ['#7A5AF8', 'rgb(21, 112, 239)', 'rgba(217, 45, 32, 1)', '#067647'] };
  assert.equal(score([...cleanScreen(), purple], { scale: projectStatus }).scores.color, 2, 'project status colors');
});

test('consistency scores toolbars, icons and radii 2, 1 and 0', () => {
  const button2 = `${HEADER} > button:nth-of-type(2)`;
  const spread3 = score(edit(cleanScreen(), button2, { height_px: 39 }));
  assert.deepEqual([spread3.scores.consistency, issuesOf(spread3)], [1, [['toolbar_height_spread_px', 3, HEADER]]]);
  assert.equal(score(edit(cleanScreen(), button2, { height_px: 41 })).scores.consistency, 0);
  const tile = record(`${HEADER} > button:nth-of-type(3)`, { tag: 'button', role: 'button', text_length: 10,
    control: 'button', height_px: 120, region: HEADER });
  assert.equal(score([...cleanScreen(), tile]).scores.consistency, 2, 'controls taller than 56px are tiles, not toolbar controls');

  const icon = (parent, n, size, tag = 'svg', region = HEADER) => record(`${parent} > ${tag}:nth-of-type(${n})`, { tag,
    height_px: size, icon: true, region });
  const twoSizes = score([...cleanScreen(), icon(button2, 2, 20)]);
  assert.deepEqual([twoSizes.scores.consistency, issuesOf(twoSizes)],
    [1, [['icon_sizes_per_group', 2, `${button2} > svg:nth-of-type(1)`]]]);
  assert.equal(score([...cleanScreen(), icon(button2, 2, 20), icon(button2, 3, 24)]).scores.consistency, 0);
  assert.equal(score([...cleanScreen(), icon(button2, 2, 20), icon(SECTION, 1, 16, 'svg', SECTION),
    icon(SECTION, 2, 20, 'svg', SECTION)]).scores.consistency, 0, 'the band covers one group only');
  assert.equal(score([...cleanScreen(), icon(SECTION, 1, 16, 'svg', SECTION), icon(SECTION, 1, 32, 'img', SECTION)])
    .scores.consistency, 2, 'an avatar image and an SVG icon are separate groups');

  const offScale = score(edit(cleanScreen(), button2, { border_radius_px: 5 }));
  assert.deepEqual([offScale.scores.consistency, issuesOf(offScale)], [1, [['off_scale_radius_count', 1, button2]]]);
  assert.equal(score(edit(edit(cleanScreen(), button2, { border_radius_px: 5 }), `${HEADER} > button:nth-of-type(1)`,
    { border_radius_px: 10 })).scores.consistency, 0);
  assert.equal(score(edit(cleanScreen(), button2, { height_px: 32, border_radius_px: 5 })).scores.consistency, 0,
    'toolbar height spread and an off-scale radius both miss');
});

test('containers: own text, nesting, radii per kind and the non-container surfaces', () => {
  const inset = { left_px: 16, right_px: 84, region: SECTION };
  const card = (n, overrides = {}) => record(`${SECTION} > div:nth-of-type(${n})`, { background_color: 'rgb(242, 244, 247)',
    border_radius_px: 8, padding_px: [16, 16, 16, 16], height_px: 120, ...inset, ...overrides });
  const child = (parent, tag = 'p') => record(`${parent} > ${tag}:nth-of-type(1)`, { tag, text_length: 12, ...inset });

  const nested = score([...cleanScreen(), card(1), child(card(1).path)]);
  assert.deepEqual([nested.scores.consistency, issuesOf(nested)], [1, [['nested_container_count', 1, card(1).path]]]);
  assert.equal(score([...cleanScreen(), card(1), child(card(1).path), card(2), child(card(2).path)]).scores.consistency, 0);
  assert.equal(score([...cleanScreen(), card(1, { text_length: 9, height_px: 48 })]).scores.consistency, 1,
    'a card whose text is its own direct text is a container');

  // Not containers: full-width strip, row highlight, field chrome, navigation, control-sized links.
  const strip = card(1, { left_px: 0, right_px: 100, border_radius_px: 7, height_px: 48, text_length: 10 });
  assert.equal(score([...cleanScreen(), strip]).scores.consistency, 2, 'a header strip is part of its card and its radius follows it');
  const bordered = card(1, { left_px: 1, right_px: 99, border_radius_px: 7, height_px: 44, text_length: 6 });
  assert.equal(score([...cleanScreen(), bordered]).scores.consistency, 2, 'a strip inside a 1px border still spans the card');
  const list = record(`${SECTION} > ul:nth-of-type(1)`, { tag: 'ul', role: 'list', height_px: 88, ...inset });
  const selected = record(`${list.path} > li:nth-of-type(2)`, { tag: 'li', role: 'listitem', text_length: 8,
    background_color: 'rgb(239, 248, 255)', height_px: 44, ...inset });
  assert.equal(score([...cleanScreen(), list, selected]).scores.consistency, 2, 'a radius-0 full-width fill is a row highlight');
  const narrowFill = { ...selected, left_px: 24, right_px: 76 };
  assert.equal(score([...cleanScreen(), list, narrowFill]).scores.consistency, 1, 'an inset fill is a container');
  const chrome = card(1, { border_radius_px: 6, height_px: 56 });
  const field = record(`${chrome.path} > input:nth-of-type(1)`, { tag: 'input', role: 'textbox', text_length: 4,
    control: 'field', height_px: 24, ...inset });
  const label = record(`${chrome.path} > label:nth-of-type(1)`, { tag: 'label', text_length: 8, font_size_px: 12, ...inset });
  assert.equal(score([...cleanScreen(), chrome, label, field]).scores.consistency, 2, 'field chrome is not a container');
  assert.equal(score([...cleanScreen(), chrome, label, field, child(chrome.path)]).scores.consistency, 1,
    'free paragraph text makes it a container');
  const nav = record(`${SECTION} > nav:nth-of-type(1)`, { tag: 'nav', role: 'navigation', height_px: 120, ...inset });
  const navItem = record(`${nav.path} > div:nth-of-type(1)`, { text_length: 8, border_radius_px: 6, height_px: 40, ...inset });
  assert.equal(score([...cleanScreen(), nav, navItem]).scores.consistency, 2, 'navigation items are not containers');
  const link = (height) => record(`${SECTION} > a:nth-of-type(1)`, { tag: 'a', role: 'link', text_length: 12,
    border_radius_px: 8, height_px: height, ...inset });
  assert.equal(score([...cleanScreen(), link(48)]).scores.consistency, 2, 'a control-sized link is not a card');
  assert.equal(score([...cleanScreen(), link(120)]).scores.consistency, 1, 'a tall link card nested in a section is a container');

  // container_radii_per_role groups by ARIA role, tag and size class.
  const top = (n, radius, height, tag = 'div', role = null) => record(`main > ${tag}:nth-of-type(${n})`, { tag, role,
    text_length: 6, background_color: 'rgb(255, 255, 255)', border_radius_px: radius, height_px: height, left_px: 24,
    right_px: 600, region: MAIN });
  const kinds = score([...cleanScreen(), top(1, 8, 200), top(2, 12, 200)]);
  assert.deepEqual([kinds.scores.consistency, issuesOf(kinds)], [1, [['container_radii_per_role', 2, 'main > div:nth-of-type(1)']]]);
  assert.equal(score([...cleanScreen(), top(1, 8, 200), top(2, 12, 200), top(1, 6, 200, 'article', 'article'),
    top(2, 12, 200, 'article', 'article')]).scores.consistency, 0, 'two kinds with mixed radii');
  assert.equal(score([...cleanScreen(), top(1, 8, 80), top(2, 12, 200)]).scores.consistency, 2,
    'a compact tile and a panel are different kinds');
  assert.equal(score([...cleanScreen(), top(1, 8, 200), top(1, 12, 200, 'article', 'article')]).scores.consistency, 2,
    'article and div containers are different kinds');
});

test('combined totals follow the verdict boundaries and the trope cap', () => {
  const measured = (overrides = {}) => ({
    scores: { typography: 2, spacing: 2, alignment: 2, color: 2, 'hierarchy-action': 2, consistency: 2, ...overrides },
    issues: [], judgement: ['hierarchy-action', 'data', 'content'],
  });
  const judged = (ha, data, content, tropes = []) => ({ scores: { 'hierarchy-action': ha, data, content }, tropes });
  assert.deepEqual(combineCraftScore(measured(), judged(2, 2, 2)), {
    total: 16, max: 16, verdict: 'craft-ready', capped: false,
    dimensions: { typography: 2, spacing: 2, alignment: 2, color: 2, 'hierarchy-action': 2, data: 2, consistency: 2, content: 2 },
  });
  const capped = combineCraftScore(measured(), judged(2, 2, 2, ['duplicate-primary']));
  assert.deepEqual([capped.total, capped.verdict, capped.capped], [13, 'polish', true]);
  const { total, max, verdict } = combineCraftScore(measured(), judged(2, 1, 1));
  assert.deepEqual([total, max, verdict], [14, 16, 'craft-ready']);
  assert.deepEqual([combineCraftScore(measured(), judged(2, 1, 0)).total, combineCraftScore(measured(), judged(2, 1, 0)).verdict], [13, 'polish']);
  assert.deepEqual([combineCraftScore(measured(), judged(0, 0, 0)).total, combineCraftScore(measured(), judged(0, 0, 0)).verdict], [10, 'polish']);
  const rework = combineCraftScore(measured({ typography: 1 }), judged(0, 0, 0));
  assert.deepEqual([rework.total, rework.verdict], [9, 'rework']);
  assert.equal(combineCraftScore(measured({ 'hierarchy-action': 1 }), judged(2, 2, 2)).dimensions['hierarchy-action'], 1);
  const lowWithTrope = combineCraftScore(measured(), judged(1, 1, 0, ['filler-subtitle']));
  assert.deepEqual([lowWithTrope.total, lowWithTrope.capped], [12, false]);
  const fromProbe = combineCraftScore(scoreCraft(cleanScreen()), judged(2, 2, 2));
  assert.equal(fromProbe.total, 16);
});

test('malformed input throws TypeError', () => {
  const valid = cleanScreen();
  for (const input of [
    'records', null, [], [{}], [record('a', { extra: true })], [record('a', { text_align: 'left' })],
    [record('a'), record('a')], [record('a', { primary_action: true })], [record('a', { padding_px: [1, 2] })],
    [record('a', { control: 'slider' })], [record('a', { text_length: -1 })], [record('a', { region: '' })],
  ]) {
    assert.throws(() => scoreCraft(input), TypeError, JSON.stringify(input)?.slice(0, 60));
  }
  const { radii_px: _omit, ...missing } = CRAFT_SCALE_FALLBACK;
  for (const scale of [null, 'scale', missing, { ...CRAFT_SCALE_FALLBACK, extra: 1 }, { ...CRAFT_SCALE_FALLBACK, spacing_step_px: 0 },
    { ...CRAFT_SCALE_FALLBACK, font_sizes_px: [] }, { ...CRAFT_SCALE_FALLBACK, min_spacing_on_step_ratio: 2 }]) {
    assert.throws(() => scoreCraft(valid, { scale }), TypeError);
  }
  for (const color of ['not-a-color', 'hsl(210 80% 50%)', 'oklch(0.6 0.2 260)']) {
    assert.throws(() => scoreCraft(valid, { scale: { ...CRAFT_SCALE_FALLBACK, status_colors: [color] } }),
      { name: 'TypeError', message: 'scale.status_colors must list hex, rgb() or rgba() colors' }, color);
  }
  const measured = scoreCraft(valid);
  const ok = { 'hierarchy-action': 2, data: 2, content: 2 };
  for (const [input, options] of [
    [null, { scores: ok }],
    [{ scores: { ...measured.scores, data: 2 } }, { scores: ok }],
    [{ scores: { ...measured.scores, typography: 3 } }, { scores: ok }],
    [measured, { scores: { ...ok, layout: 2 } }],
    [measured, { scores: { ...ok, typography: 2 } }],
    [measured, { scores: { ...ok, data: 3 } }],
    [measured, { scores: { ...ok, data: 1.5 } }],
    [measured, { scores: { data: 2, content: 2 } }],
    [measured, { scores: ok, tropes: ['glow'] }],
    [measured, { scores: ok, tropes: 'gradient-glass' }],
  ]) {
    assert.throws(() => combineCraftScore(input, options), TypeError);
  }
});

function fence(text, info) {
  const pattern = new RegExp('^```' + info.replace(/ /g, '[ ]') + '\\r?\\n([\\s\\S]*?)\\r?\\n```', 'gm');
  const blocks = [...text.matchAll(pattern)];
  assert.equal(blocks.length, 1, `exactly one ${info} block`);
  return JSON.parse(blocks[0][1]);
}

test('fenced constants in craft.md and the rubric equal the module constants', async () => {
  const rules = fence(await read('_refs/design/uiux/craft.md'), 'json craft-constants');
  assert.deepEqual(rules, { CRAFT_SCALE_FALLBACK, CRAFT_TROPES });
  const rubric = fence(await read(RUBRIC), 'json craft-rubric-constants');
  assert.deepEqual(rubric, { CRAFT_DIMENSIONS, CRAFT_THRESHOLDS });
  assert.deepEqual(CRAFT_SCALE_FALLBACK.status_tones, Object.keys(CRAFT_STATUS_TONES));
});

test('the rubric maps scores and findings onto the unchanged review contract', async () => {
  const rubric = await read(RUBRIC);
  const flat = flatten(rubric);
  const lines = rubric.split(/\r?\n/);
  assert.match(rubric, /^[\x00-\x7F]*$/, 'rubric stays ASCII');
  assert.ok(flat.split(' ').length < 1300, 'rubric stays concise');
  assert.deepEqual(lines.filter((line) => line.length > 100), [], 'rubric lines wrap at 100 columns');
  for (const id of ['P-TYPE', 'P-SPACE', 'P-ALIGN', 'P-COLOR', 'P-ACTION', 'P-COMP']) assert.ok(rubric.includes(id), id);
  for (const { id, rule_ids: ruleIds } of CRAFT_DIMENSIONS) {
    const row = lines.find((line) => line.startsWith(`| ${id} |`));
    assert.ok(row, `dimension row ${id}`);
    for (const ruleId of ruleIds) assert.ok(row.includes(ruleId), `${id} maps ${ruleId}`);
  }
  for (const name of Object.keys(CRAFT_TOLERANCES)) assert.ok(rubric.includes(name), `rubric names ${name}`);
  const header = lines.indexOf('| Metric | Threshold | Band |');
  assert.ok(header > 0, 'rubric has the tolerance table');
  const bands = {};
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith('|')) break;
    const [metricCell, , bandCell] = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const band = Number.parseFloat(bandCell);
    assert.ok(Number.isFinite(band), line);
    for (const [, pattern] of metricCell.matchAll(/`([a-z_*]+)`/g)) {
      const matcher = new RegExp(`^${pattern.replaceAll('*', '[a-z_]+')}$`);
      const names = Object.keys(CRAFT_TOLERANCES).filter((name) => matcher.test(name));
      assert.ok(names.length > 0, `${pattern} names a tolerance`);
      for (const name of names) {
        assert.ok(!(name in bands), `${name} appears once`);
        bands[name] = band;
      }
    }
  }
  assert.deepEqual(bands, { ...CRAFT_TOLERANCES }, 'the band column equals CRAFT_TOLERANCES');
  for (const phrase of [/Review stays read-only/, /`NOT RUN`/, /`NOT RUN` is never a pass/, /names the region and cites a capture/,
    /Verify items that no probe measures, such as UX-CRAFT-03 shared start edges or monospace identifiers, are reported as findings, not scored/,
    /project's accepted tokens first/, /only when the project has no tokens/, /at least 14 is `craft-ready`, 10 to 13 is `polish`, 9 or less is `rework`/,
    /caps the total at 13/, /`finding_kind: CONVENTION_VIOLATION`/, /`CONVENTION_CANDIDATE`/, /`affects_requested_dimension`/,
    /valid only when the review requests `code`, `ALL` or `site-audit`/, /`aesthetic` stays Minor, Low or Info and never blocks/,
    /a miss measured against `CRAFT_SCALE_FALLBACK` because no accepted token exists: `aesthetic`, never `convention`/,
    /Exactly `limit` records means truncated, and over 10 x `limit` visited elements throws `RangeError`/,
    /groups containers by ARIA role \(or none\), tag and size class \(compact below 120px, else panel\)/,
    /badge or pill text \(an element with its own fill inside a cell\) is content text/,
    /`status_colors` as hex, `rgb\(\)` or `rgba\(\)` colors/,
    /spacing is on the step within 0\.05px; font sizes match the ramp and radii the scale within 0\.5px/,
    /HSL saturation of 0\.35 or more, lightness 0\.15 to 0\.85 and alpha 0\.5 or more/]) {
    assert.match(flat, phrase);
  }
  const regionLine = flat.match(/Region: the nearest landmark element \((.*?)\) or role \((.*?)\), else the task region/);
  assert.ok(regionLine, 'the rubric defines regions');
  const listed = (text) => [...text.matchAll(/`([a-z]+)`/g)].map((m) => m[1]);
  const collector = collectCraftRecords.toString();
  const declared = (name) => JSON.parse(collector.match(new RegExp(`const ${name} = new Set\\((\\[[^\\]]*\\])`))[1].replace(/'/g, '"'));
  assert.deepEqual(listed(regionLine[1]), declared('regionTags'), 'every landmark element the collector uses');
  assert.deepEqual(listed(regionLine[2]), declared('regionRoles'), 'every landmark role the collector uses');
  // The probe is a pack asset: guides copied into a standalone skill must name it by path, never link it.
  assert.ok(rubric.includes('`' + MODULE + '`'), 'rubric names the probe by its pack path');
  assert.doesNotMatch(rubric, /\]\([^)]*\.mjs\)/);
  for (const [link, target] of [['../design/uiux/craft.md', '_refs/design/uiux/craft.md'],
    ['ui-self-review.md', '_refs/shared/ui-self-review.md']]) {
    assert.ok(rubric.includes(`](${link}`), `rubric links ${link}`);
    assert.equal(path.resolve(path.dirname(path.join(root, RUBRIC)), link), path.join(root, target));
    await read(target);
  }
  assert.doesNotMatch(rubric, /^### UX-CRAFT-/m, 'rule text stays in craft.md');
  assert.match(flat, /existing UI\/UX fields of the shared `review-contract\.mjs` \(D-003\); the contract does not change/);
});

const CONTEXT = (dimensions, finding) => ({
  schema_version: 1, subject_track: 'angular', review_profile: 'angular', mode: 'read-only',
  dimensions, write_actions: [], reported_findings: [finding],
});
const BASE_FINDING = {
  kind: 'uiux', repository_id: 'github.com/example/orders', locator: 'src/orders/list.html:12',
  evidence: 'Captured /orders at 1280px; collectCraftRecords reported the measurement in the issue path.',
  impact: 'The task region loses craft quality.', required_fix: 'Apply the accepted project token.',
};
const CRAFT_FINDINGS = {
  functional: { ...BASE_FINDING, id: 'CRAFT-1', severity: 'Important', dimension: 'code',
    impact: 'The primary action is hidden behind a second primary-styled button.',
    uiux: { classification: 'functional', rule_id: 'UX-CRAFT-07', evidence_kind: 'rendered',
      verification: 'Reopen the route and confirm one primary action per region.' } },
  accessibility: { ...BASE_FINDING, id: 'CRAFT-2', severity: 'High', dimension: 'accessibility',
    impact: 'Data cells render at 10px.',
    uiux: { classification: 'accessibility', rule_id: 'UX-CRAFT-02', evidence_kind: 'rendered',
      verification: 'Measure the smallest data text after the fix.' } },
  convention: { ...BASE_FINDING, id: 'CRAFT-3', severity: 'Medium', confidence: 'high', dimension: 'consistency',
    finding_kind: 'CONVENTION_VIOLATION', category: 'ui', rule_id: 'ui.spacing.scale', concept_id: 'spacing-token',
    semantic_role: 'region-gap', source_boundary: 'orders-ui', module_id: null, repair_tier: 'confirm',
    compatibility_requirement: 'none', migration_requirement: 'none', user_decision_required: false,
    specification_required: false, eligible_for_automatic_repair: false,
    impact: 'Region gaps leave the accepted spacing scale.',
    uiux: { classification: 'convention', rule_id: 'UX-CRAFT-04', evidence_kind: 'rendered',
      verification: 'Re-run the spacing probe against the accepted tokens.' } },
  aesthetic: { ...BASE_FINDING, id: 'CRAFT-4', severity: 'Minor', dimension: 'code',
    impact: 'Card radius differs from the observed neighbor radius.',
    uiux: { classification: 'aesthetic', rule_id: 'UX-CRAFT-08', evidence_kind: 'rendered',
      verification: 'Compare radii on the next capture.' } },
};

test('one craft finding per classification passes the unchanged review contract', () => {
  for (const [classification, dimensions] of [['functional', ['code']], ['accessibility', ['accessibility']],
    ['convention', ['code']], ['aesthetic', ['code']]]) {
    const result = evaluateReviewContract(CONTEXT(dimensions, CRAFT_FINDINGS[classification]));
    assert.equal(result.status, 'reviewed', `${classification}: ${result.blockers.join('; ')}`);
    assert.equal(result.read_only_proven, true);
  }
  const all = { ...CONTEXT(['ALL'], CRAFT_FINDINGS.functional), reported_findings: Object.values(CRAFT_FINDINGS) };
  assert.equal(evaluateReviewContract(all).status, 'reviewed');
  const narrow = CRAFT_FINDINGS.convention;
  assert.equal(evaluateReviewContract(CONTEXT(['accessibility'], narrow)).status, 'blocked');
  assert.equal(evaluateReviewContract(CONTEXT(['accessibility'], { ...narrow, affects_requested_dimension: true })).status, 'reviewed');
  assert.equal(evaluateReviewContract(CONTEXT(['accessibility'], CRAFT_FINDINGS.aesthetic)).status, 'blocked',
    'aesthetic needs a code, ALL or site-audit request');
  const important = { ...CRAFT_FINDINGS.aesthetic, severity: 'Important' };
  const rejected = evaluateReviewContract(CONTEXT(['code'], important));
  assert.equal(rejected.status, 'blocked');
  assert.ok(rejected.blockers.some((blocker) => /^finding CRAFT-4 cannot make an aesthetic preference blocking$/.test(blocker)),
    rejected.blockers.join('; '));
});

test('review, ui-self-review and design consumers link the rubric and keep their invariants', async () => {
  const review = await read('skills/shared/workflow/review.md');
  // Review owns no local markdown guide; it names the shared rubric by its pack path.
  assert.match(flatten(review), /visual craft rubric in `_refs\/shared\/review-visual-craft\.md` \(separate from scored review mode\)/);
  assert.doesNotMatch(review, /\]\([^)]*review-visual-craft\.md\)/);
  const workflow = await read('_refs/shared/review-workflow.md');
  assert.ok(workflow.includes('](review-visual-craft.md)'), 'review workflow links the rubric');
  for (const sentence of ['observed convention candidates stay advisory', 'read-only and aesthetic preferences advisory']) {
    assert.ok(flatten(workflow).includes(sentence), `review workflow keeps: ${sentence}`);
  }

  const selfReview = await read('_refs/shared/ui-self-review.md');
  const after = selfReview.slice(selfReview.indexOf('## After implementation'), selfReview.indexOf('## Evidence and handoff'));
  assert.ok(after.includes('](review-visual-craft.md)'), 'after-implementation step scores the rubric');
  assert.match(after, /task regions/);
  assert.match(selfReview, /same implementation session/i);
  assert.match(selfReview, /sdcorejs-agent review-ui/);
  assert.ok(selfReview.includes('A purely stylistic color or radius preference stays advisory.'));

  const design = await read('skills/tracks/design/sdcorejs-design.md');
  assert.ok(design.includes('](../../../_refs/shared/review-visual-craft.md)'));
  assert.ok(design.includes('](../../../_refs/design/uiux/craft.md)'));
});
