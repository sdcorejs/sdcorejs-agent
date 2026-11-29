import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const contract = await readFile(new URL('../../../_refs/angular/templates/example-product.md', import.meta.url), 'utf8');
const fieldLimit = field => Number(contract.match(new RegExp(`\\[model\\]="entity\\.${field}"[^>]*maxlength="(\\d+)"`))[1]);
const limits = { code: fieldLimit('code'), name: fieldLimit('name') };

export async function measureSpacing(page, route, variant, output) {
  const catalog = route === '/catalog';
  const expectedInset = variant === 'compact' ? 8 : 16;
  const expectedGap = variant === 'compact' ? 4 : 8;
  const actual = await page.locator('.panel').evaluate(panel => {
    const box = node => node.getBoundingClientRect();
    const css = node => getComputedStyle(node);
    const px = value => Number.parseFloat(value);
    const shell = document.querySelector('.shell');
    const first = panel.querySelector('.order-line, .request-line');
    const rows = Array.from(panel.querySelectorAll('.order-line'), row => {
      const name = row.querySelector('.product-name');
      const pack = name.querySelector('b');
      const range = new Range();
      range.selectNodeContents(pack);
      const fragments = [...range.getClientRects()].filter(r => r.width > 0);
      const [inspect, select] = row.querySelectorAll('button');
      const buttons = [inspect, select].map(button => {
        const rect = box(button);
        return { width: rect.width, height: rect.height, hittable: button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) };
      });
      return { code: row.dataset.product, description: name.textContent.split(' · ')[1], pack: pack.textContent,
        lines: Math.round(box(name).height / px(css(name).lineHeight)), group: css(row).gridTemplateColumns,
        suffixVisible: fragments.length > 0 && fragments.every(r => r.left >= box(name).left - 1 && r.right <= box(name).right + 1 && r.right <= box(inspect).left && r.top >= box(row).top && r.bottom <= box(row).bottom),
        gutter: box(select).left - box(inspect).right, cssGap: css(inspect.parentElement).gap, margin: css(select).marginInlineStart, buttons };
    });
    // Identify real matching rules from Angular's emulated stylesheet and the loaded package CSSOM.
    const actions = first.querySelector('.actions');
    const rules = Array.from(document.styleSheets).flatMap(sheet => Array.from(sheet.cssRules)).filter(rule => rule.selectorText && rule.style);
    const matching = (node, lookup) => rules.filter(rule => lookup(rule.selectorText) && node.matches(rule.selectorText)).map(rule => ({ selector: rule.selectorText, declarations: rule.style.cssText, properties: Object.fromEntries(Array.from(rule.style, name => [name, rule.style.getPropertyValue(name)])) }));
    let toolbar = null;
    if (actions) {
      const read = () => ({ display: css(actions).display, gap: css(actions).gap });
      const active = read();
      const activeRules = matching(actions, s => s.includes('[_ngcontent') || ['.d-flex', '.gap-4', '.gap-8'].includes(s));
      const before = actions.className;
      actions.className = 'actions d-flex ' + (document.documentElement.dataset.density === 'compact' ? 'gap-4' : 'gap-8');
      toolbar = { active, activeRules, utility: read(), utilityRules: matching(actions, s => ['.d-flex', '.gap-4', '.gap-8'].includes(s)) };
      actions.className = before;
    }
    return { availableWidth: box(shell).width, inset: box(first).left - box(shell).left,
      shellPadding: css(shell).paddingInlineStart, panelPadding: css(panel).paddingInlineStart,
      panelBorder: px(css(panel).borderBlockStartWidth), ink: css(panel).color,
      shellRules: matching(shell, s => s === '.shell' || s.startsWith('[data-density') && s.endsWith(' .shell')),
      buttonRules: actions ? matching(actions.lastElementChild, s => s.includes('[data-build') && s.includes('.actions')) : [],
      panelRules: matching(panel, s => s.includes('.panel') && (s.includes('[data-build') || s.includes('[_ngcontent'))),
      rowRules: matching(first, s => s.startsWith('.order-line[')), toolbar, rows };
  });
  assert.equal(actual.availableWidth, 680);
  assert.equal(actual.inset, expectedInset + (variant === 'drift' ? 16 : 0));
  assert.equal(actual.panelBorder, catalog || variant === 'drift' ? 2 : 0);
  assert.equal(actual.ink, variant === 'theme' ? 'rgb(62, 72, 118)' : 'rgb(38, 54, 75)');
  const utilityStyles = Object.assign({}, ...(actual.toolbar?.utilityRules ?? []).map(rule => rule.properties));
  const duplicateUtility = actual.toolbar?.activeRules.some(rule => rule.selector.includes('[_ngcontent') &&
    Object.entries(rule.properties).every(([property, value]) => utilityStyles[property] === value)) ?? false;
  const globalCatalogStyle = actual.panelRules.some(rule => rule.selector === '[data-build="drift"] .panel' &&
    rule.declarations.includes('padding-inline: 16px;') && rule.declarations.includes('border-block-start: 2px solid'));
  assert.equal(globalCatalogStyle, variant === 'drift', 'The screen-specific global rule also matches purchase requests');
  if (catalog) {
    assert.deepEqual(actual.toolbar.active, actual.toolbar.utility);
    assert.equal(duplicateUtility, variant === 'drift');
    assert.equal(actual.buttonRules.some(rule => rule.declarations.includes('margin-inline-start: 8px')), variant === 'drift');
    assert.ok(actual.toolbar.utilityRules.some(rule => rule.selector === '.d-flex' && rule.declarations.includes('display: flex')));
    assert.ok(actual.toolbar.utilityRules.some(rule => rule.selector === `.gap-${expectedGap}` && rule.declarations.includes(`gap: ${expectedGap}px`)));
    assert.ok(actual.rowRules.some(rule => /grid-template-columns: minmax\(0(?:px)?, 1fr\) max-content/.test(rule.declarations)), JSON.stringify(actual.rowRules));
    assert.equal(actual.rows[0].lines, 1);
    assert.ok(actual.rows[1].lines > 1);
    for (const row of actual.rows) {
      assert.ok(row.description.length <= limits.name && row.code.length <= limits.code);
      assert.ok(row.suffixVisible && row.buttons.every(b => b.hittable && b.width > 0 && b.height >= 32));
      assert.equal(row.gutter, expectedGap + (variant === 'drift' ? 8 : 0));
      await page.locator(`[data-product="${row.code}"]`).getByRole('button', { name: 'Select' }).click();
      await page.locator('.selected-product').getByText(row.code, { exact: true }).waitFor();
    }
  }
  const name = `${variant}-${route.slice(1)}`;
  const screenshot = `${name}.png`, evidence = `${name}.json`;
  await page.locator('main').screenshot({ path: join(output, screenshot) });
  const panelSource = actual.panelRules.map(rule => rule.selector).join(', ') || 'Only the shared theme applies.';
  const spacingResult = actual.inset === expectedInset && actual.rows.every(row => row.gutter === expectedGap) ? 'PASS' : 'FAIL';
  assert.equal(spacingResult, variant === 'drift' ? 'FAIL' : 'PASS');
  const measurement = { case: catalog ? 'T26' : 'T25', route, variant, spacingResult, expectedInset,
    expectedGap: catalog ? expectedGap : null, ...actual, panelSource, globalCatalogStyle, duplicateUtility, limits, screenshot, evidence };
  await writeFile(join(output, evidence), JSON.stringify(measurement, null, 2) + '\n');
  return measurement;
}
