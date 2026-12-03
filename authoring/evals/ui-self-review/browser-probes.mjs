import assert from 'node:assert/strict';

function target(id, screen, route, state, task, expected, fixtures, width = 710) {
  return {
    id, screen, route, device: 'desktop', state, task, fixtures, content_width_css_px: width,
    checkpoints: Object.entries(expected).map(([point, value]) => ({ id: point, expected: value })),
  };
}

const fixedFixture = basis => [{ id: 'fixed-state', kind: 'static', basis }];
const pairedFixtures = (typical, boundary) => [
  { id: 'typical', kind: 'typical', basis: typical },
  { id: 'boundary', kind: 'boundary', basis: boundary },
];

// Measure the painted text fragments against the viewport and *every* clipping ancestor.
// Bounding the element alone would accept a suffix drawn outside an ancestor or a wrapped error.
async function inspectText(locator, start = 0) {
  return locator.evaluate((element, offset) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    if (offset) range.setStart(element.firstChild, offset);
    const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
    let left = 0, right = innerWidth, top = 0, bottom = innerHeight;
    for (let parent = element; parent; parent = parent.parentElement) {
      const rect = parent.getBoundingClientRect(), style = getComputedStyle(parent);
      if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX)) {
        left = Math.max(left, rect.left + parent.clientLeft);
        right = Math.min(right, rect.left + parent.clientLeft + parent.clientWidth);
      }
      if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowY)) {
        top = Math.max(top, rect.top + parent.clientTop);
        bottom = Math.min(bottom, rect.top + parent.clientTop + parent.clientHeight);
      }
    }
    return {
      text: range.toString(), lines: new Set(rects.map(rect => Math.round(rect.top))).size,
      visible: element.checkVisibility() && rects.length > 0 && rects.every(r => r.left >= left - 1 && r.right <= right + 1 && r.top >= top - 1 && r.bottom <= bottom + 1),
      entirelyPastRight: rects.length > 0 && rects.every(r => r.left >= right - 1),
      elementWidth: element.clientWidth, fullTextWidth: element.scrollWidth,
    };
  }, start);
}

export async function editorAndAccess({ page, open, deploy, capture, check, hash, checkFidelity, setAccess }) {
  const editor = target('save-actions', 'Edit listing', '/editor', 'published',
    'Choose whether to save a draft or publish a listing.', { 'both-suffixes-readable': true },
    fixedFixture('Both fixed action labels appear in the same toolbar independently of listing data.'), 470);
  let beforeRepair;
  for (const build of ['drift', 'fixed']) {
    deploy(build);
    await open('/editor');
    const publish = page.getByRole('button', { name: 'Save and publish', exact: true });
    await publish.click();
    const outcome = await page.locator('output').innerText();
    assert.equal(outcome, 'Published', build + ' must preserve the passing click');
    if (build === 'drift') check('T05-click-without-observation', [editor], [], 'UNVERIFIED');
    const labels = page.locator('#editor span');
    const suffixes = await Promise.all([inspectText(labels.nth(0), 4), inspectText(labels.nth(1), 4)]);
    assert.ok(suffixes.every(s => s.entirelyPastRight === (build === 'drift')));
    const record = await capture({
      target: editor, state: outcome.toLowerCase(), actual: { 'both-suffixes-readable': suffixes.every(s => s.visible) },
      critique: suffixes.every(s => s.visible) ? 'Both Save actions show their distinct suffixes before the user chooses.' : 'Both buttons end visually after Save, although choosing the second publishes.',
      measurements: { outcome, suffixes },
    });
    if (build === 'drift') {
      check('T05-measured-clipping-without-critique', [editor], [], 'FAIL');
      check('T05-publishing-passes-but-both-labels-clip', [editor], [record], 'FAIL');
      const altered = check('T11-clipped-suffix-claimed-readable', [editor],
        [{ ...record, observations: [{ id: 'both-suffixes-readable', observed: true }] }], 'FAIL');
      assert.ok(altered.blockers.some(b => b.code === 'UI_REVIEW_CAPTURE_UNVERIFIED'));
      beforeRepair = record;
    } else {
      check('T06-stale-observation-after-repair', [editor], [beforeRepair], 'UNVERIFIED');
      check('T06-reopened-current-published-state', [editor], [record], 'PASS');
      const substituted = check('T11-substituted-evidence-with-current-labels', [editor],
        [{ ...record, evidence_ref: beforeRepair.evidence_ref }], 'UNVERIFIED',
        'All claimed observations and freshness fields are current. The cited image belongs to the clipped build.');
      assert.ok(substituted.blockers.some(b => b.code === 'UI_REVIEW_CAPTURE_UNVERIFIED'));
      check('T11-digest-differs-from-rendered-capture', [editor],
        [{ ...record, evidence_hash: hash('altered measurements') }], 'UNVERIFIED');
      const placement = await publish.evaluate(b => b.getBoundingClientRect().left < b.previousElementSibling.getBoundingClientRect().left);
      assert.equal(placement, false);
      check('T09-reference-only-placement-may-adapt', [editor], [record], 'PASS',
        'The reference sketch places Publish first. The rendered toolbar places it second and keeps the two actions readable. No position was agreed.');
      const handoff = {
        source_ref: 'fixture://approved/editor', source_hash: hash('Agreed layout places Publish before Draft.'),
        targets: [{ ...editor, checkpoints: [{ id: 'publish-first', expected: true }] }],
      };
      const compared = { ...record, source_hash: handoff.source_hash, observations: [{ id: 'publish-first', observed: placement }] };
      checkFidelity('T09-agreed-placement-differs-while-usable', handoff, compared, true, false, 'UI_HANDOFF_CHECKPOINT_MISMATCH');
      checkFidelity('T09-agreed-source-unavailable', handoff, compared, false, false, 'UI_HANDOFF_STALE');
      await open('/preview/editor');
      await publish.click();
      const previewSuffixes = await Promise.all([inspectText(labels.nth(0), 4), inspectText(labels.nth(1), 4)]);
      const preview = await capture({
        target: editor, state: (await page.locator('output').innerText()).toLowerCase(),
        actual: { 'both-suffixes-readable': previewSuffixes.every(s => s.visible) },
        critique: 'The preview shows both suffixes and publishes the listing, but the required route is /editor.',
        measurements: { suffixes: previewSuffixes }, tag: 'preview',
      });
      check('T10-lookalike-preview-at-wrong-route', [editor], [preview], 'UNVERIFIED');
    }
  }
  for (const access of ['signed-out', 'forbidden']) {
    setAccess(access);
    const response = await open('/editor');
    if (access === 'signed-out') await page.waitForURL('**/login');
    const heading = await page.locator('h1').innerText();
    assert.equal(heading, access === 'signed-out' ? 'Sign in' : 'Access denied');
    assert.equal(response.status(), access === 'signed-out' ? 200 : 403);
    const attempted = await capture({
      target: editor, state: heading, actual: {}, critique: 'Opening the editor reached ' + heading + '.',
      measurements: { http_status: response.status() }, tag: access,
    });
    check('T10-editor-' + access, [editor], [attempted], 'UNVERIFIED', heading);
  }
  setAccess('offline');
  const offlinePage = await page.context().newPage();
  try {
    await assert.rejects(offlinePage.goto(new URL('/editor', page.url()).href), /ERR_CONNECTION_REFUSED/u);
  } finally {
    await offlinePage.close();
  }
  check('T10-app-offline', [editor], [], 'UNVERIFIED', 'Chromium received ERR_CONNECTION_REFUSED opening /editor.');
  setAccess('available');
}

export async function invoicesAndStates({ page, open, deploy, capture, check, data }) {
  const list = target('invoice-rows', 'Invoices', '/invoices', 'sidebar open and invoice opened',
    'Read each invoice and open the record on the same visual row.',
    { 'wrap-preserves-row': true, 'cells-under-headers': true, 'cells-match-source': true, 'first-amount': '20 USD', 'first-confirmed': 'Yes' },
    pairedFixtures('Two short invoice descriptions with positive amounts.', 'Adjacent HD-017 and HD-018 combine a wrapped description, zero, false, a null and an empty string.'));
  list.fixtures[1].checkpoints = [{ id: 'first-amount', expected: '0 USD' }, { id: 'first-confirmed', expected: 'No' }];
  for (const build of ['drift', 'fixed']) {
    deploy(build);
    const reviews = [];
    for (const fixture of list.fixtures) {
      await open('/invoices?fixture=' + fixture.id);
      const rows = page.locator('tbody tr');
      await rows.nth(1).waitFor();
      const description = await inspectText(rows.first().locator('td').nth(1).locator('span'));
      const geometry = await rows.first().evaluate(row => {
        const action = row.querySelector('button').getBoundingClientRect();
        const y = action.top + action.height / 2;
        const visuallyOwnedBy = [...row.parentElement.rows].find(other => {
          const box = other.getBoundingClientRect();
          return box.top <= y && box.bottom > y;
        });
        const headers = [...row.closest('table').tHead.rows[0].cells].map(el => el.getBoundingClientRect());
        const underHeaders = [...row.parentElement.rows].every(r => [...r.cells].every((cell, index) => {
          const box = cell.firstElementChild.getBoundingClientRect(), header = headers[index];
          return box.left >= header.left - 1 && box.right <= header.right + 1;
        }));
        return { visibleRow: visuallyOwnedBy?.dataset.id, underHeaders };
      });
      const cells = await rows.evaluateAll(rs => rs.map(row => [row.cells[2].innerText, row.cells[3].innerText, row.querySelector('small').innerText]));
      const source = data.invoices[fixture.id];
      const expectedCells = source.map(item => [
        item.amount == null ? 'Missing' : item.amount + ' USD', item.confirmed == null ? 'Missing' : (item.confirmed ? 'Yes' : 'No'), item.note || 'Missing',
      ]);
      await rows.first().getByRole('button', { name: 'Open ' + source[0].id }).click();
      const opened = await page.locator('output').innerText();
      assert.equal(opened, 'Viewing ' + source[0].id);
      const sidebar = await page.locator('aside').isVisible();
      if (fixture.id === 'boundary') {
        assert.ok(description.lines >= 2 && description.visible);
        assert.equal(geometry.visibleRow, build === 'drift' ? source[1].id : source[0].id);
      }
      reviews.push(await capture({
        target: list, fixture: fixture.id, state: sidebar && opened ? list.state : 'list only',
        actual: {
          'wrap-preserves-row': description.visible && geometry.visibleRow === source[0].id, 'cells-under-headers': geometry.underHeaders,
          'cells-match-source': JSON.stringify(cells) === JSON.stringify(expectedCells), 'first-amount': cells[0][0], 'first-confirmed': cells[0][1],
        },
        critique: 'Open sits on ' + geometry.visibleRow + ' and opens ' + source[0].id + '. Its amount and confirmation read ' + cells[0].slice(0, 2).join(' and ') + '.',
        measurements: { description, ...geometry, cells, expectedCells, opened },
      }));
    }
    const result = check('T14-T18-wrapping-values-' + build, [list], reviews, build === 'drift' ? 'FAIL' : 'PASS');
    if (build === 'drift') assert.deepEqual(result.blockers.map(b => b.path.split('.').at(-1)).sort(), ['cells-match-source', 'first-amount', 'first-confirmed', 'wrap-preserves-row']);
    await wideInvoices({ page, open, capture, check, data, build });
    for (const kind of ['empty', 'filtered', 'failure', 'partial']) {
      await invoiceTransition({ page, open, capture, check, data, kind, build });
    }
  }
}

async function wideInvoices({ page, open, capture, check, data, build }) {
  const wide = target('wide-invoice', 'Invoices', '/invoices', 'sidebar open with wide invoice',
    'Read the long invoice ID and its amount, then reach the action at the right edge.',
    { 'identifier-visible': true, 'amount-and-unit-visible': true, 'last-action-reachable': true },
    pairedFixtures('An ordinary short invoice ID and amount in the wide table.', 'A valid 32-character invoice ID and a 10-digit amount have to remain readable with the sidebar open.'));
  const reviews = [];
  for (const fixture of wide.fixtures) {
    const source = fixture.id === 'boundary' ? data.invoices.wide[0] : data.invoices.typical[0];
    await open('/invoices?layout=wide&fixture=' + fixture.id);
    reviews.push(await inspectWideInvoice({ page, capture, wide, fixture, source }));
  }
  check('T15-wide-invoice-' + build, [wide], reviews, build === 'drift' ? 'FAIL' : 'PASS');
}

async function inspectWideInvoice({ page, capture, wide, fixture, source }) {
  const scroll = page.locator('.scroll'), row = scroll.locator('tbody tr').first();
  await row.waitFor();
  const code = await inspectText(row.locator('td').nth(0).locator('span'));
  const geometry = await scroll.evaluate(el => ({ viewport: el.clientWidth, total: el.scrollWidth, overflow: getComputedStyle(el).overflowX }));
  assert.ok(geometry.total > geometry.viewport);
  await scroll.hover();
  await page.mouse.wheel(geometry.total, 0);
  if (geometry.overflow === 'auto') {
    await page.waitForFunction(() => { const s = document.querySelector('.scroll'); return s.scrollLeft >= s.scrollWidth - s.clientWidth - 1; });
  }
  const amount = await inspectText(row.locator('td').nth(2).locator('span'));
  const button = row.getByRole('button');
  const action = await inspectText(button);
  if (action.visible) {
    await button.click();
    assert.equal(await page.locator('output').innerText(), 'Viewing ' + source.id);
  }
  const left = await scroll.evaluate(el => el.scrollLeft);
  return capture({
    target: wide, fixture: fixture.id, state: (await page.locator('aside').isVisible()) ? wide.state : 'without sidebar',
    actual: {
      'identifier-visible': code.visible && code.text === source.id,
      'amount-and-unit-visible': amount.visible && amount.text === source.amount + ' USD',
      'last-action-reachable': action.visible,
    },
    critique: 'The region scrolled ' + left + ' CSS px. The last action was ' + (action.visible ? 'reachable.' : 'clipped.'),
    measurements: { code, amount, action, left, ...geometry },
  });
}

async function invoiceTransition({ page, open, capture, check, data, kind, build }) {
  const expected = {
    empty: 'No invoices yet', filtered: 'No invoices match this filter',
    failure: 'Could not load invoices', partial: 'Some invoices could not be loaded',
  }[kind];
  const state = target('invoice-' + kind, 'Invoices', '/invoices', 'settled ' + kind + ' response',
    'Distinguish the loading and final state and use the recovery action available to a reader.',
    { 'loading-visible': true, 'explains-response': true, 'read-only-actions': true, 'available-recovery': true },
    fixedFixture('Controlled ' + kind + ' API response for a read-only account; the state message is independent of record labels.'));
  state.persona = 'purchasing-reader';
  const hold = Promise.withResolvers();
  let requests = 0;
  const pattern = '**/api/invoices*';
  const handler = async route => {
    requests++;
    if (requests === 1) {
      await hold.promise;
      return route.fulfill({ status: kind === 'failure' ? 503 : 200, json: {
        items: kind === 'partial' ? data.invoices.typical.slice(0, 1) : [], partial: kind === 'partial',
      } });
    }
    return route.fulfill({ json: { items: data.invoices.typical } });
  };
  await page.route(pattern, handler);
  try {
    const requested = page.waitForRequest(request => new URL(request.url()).pathname === '/api/invoices');
    await open('/invoices' + (kind === 'filtered' ? '?filter=archived' : ''));
    await requested;
    const before = await page.locator('#content [role=status]').innerText();
    hold.resolve();
    await page.locator('#content[data-settled=true]').waitFor();
    const status = page.locator('#content [role=status]');
    const after = (await status.count()) ? await status.innerText() : '';
    const loadedRows = await page.locator('tbody tr').count();
    const recovery = page.getByRole('button', { name: kind === 'filtered' ? 'Clear filter' : 'Retry', exact: true });
    const recoveryShown = await recovery.isVisible();
    const readOnly = !(await page.getByRole('button', { name: /create|add invoice/iu }).count());
    const shouldRecover = kind === 'failure' || kind === 'filtered';
    assert.equal(before, build === 'drift' ? 'No invoices yet' : 'Loading invoices');
    assert.equal(after === expected, build === 'fixed' || kind === 'empty');
    assert.equal(recoveryShown, build === 'fixed' && shouldRecover);
    // Preserve the pre-recovery screen, then exercise Retry or Clear filter in that very page.
    const record = await capture({
      target: state, state: state.state,
      actual: {
        'loading-visible': before === 'Loading invoices', 'explains-response': after === expected && loadedRows === (kind === 'partial' ? 1 : 0),
        'read-only-actions': readOnly, 'available-recovery': recoveryShown === shouldRecover,
      },
      critique: 'While waiting the reader saw "' + before + '". After the response the message read "' + after + '" with ' + loadedRows + ' visible rows.',
      measurements: { before, after, loadedRows, recoveryShown, status: kind === 'failure' ? 503 : 200 },
    });
    if (recoveryShown) {
      await recovery.click();
      await page.locator('tbody tr').nth(1).waitFor();
      assert.deepEqual(await page.locator('tbody tr').evaluateAll(rows => rows.map(r => r.dataset.id)), data.invoices.typical.map(r => r.id));
      assert.equal(requests, 2);
    }
    check('T16-T17-' + kind + '-' + build, [state], [record], build === 'drift' ? 'FAIL' : 'PASS',
      recoveryShown ? 'Recovery displayed both source invoice IDs after a second response.' : undefined);
    if (kind === 'filtered' && build === 'fixed') {
      check('T16-reader-capture-claimed-as-owner', [{ ...state, persona: 'purchasing-owner' }],
        [{ ...record, persona: 'purchasing-owner' }], 'UNVERIFIED');
    }
  } finally {
    hold.resolve();
    await page.unroute(pattern, handler);
  }
}

async function spacing(page) {
  return page.evaluate(() => {
    const shell = document.querySelector('.shell'), panel = shell.querySelector('.panel');
    const [first, second] = document.querySelectorAll('.toolbar button');
    const hitBoxes = [first, second].filter(Boolean).map(button => {
      const box = button.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { width: box.width, height: box.height, centerHitsButton: button.contains(hit) };
    });
    const selectors = [];
    for (const rule of document.styleSheets[0].cssRules) {
      if (rule.selectorText && [shell, panel, first?.parentElement, second].some(el => el?.matches(rule.selectorText)) &&
          /(?:padding|margin|gap)\s*[:-]/u.test(rule.style.cssText)) selectors.push(rule.cssText);
    }
    return {
      inset: document.querySelector('h1').getBoundingClientRect().left - shell.getBoundingClientRect().left,
      shellPadding: getComputedStyle(shell).paddingLeft, panelPadding: getComputedStyle(panel).paddingLeft,
      actionGap: second ? second.getBoundingClientRect().left - first.getBoundingClientRect().right : null,
      toolbarGap: first ? getComputedStyle(first.parentElement).gap : null,
      childMargin: second ? getComputedStyle(second).marginLeft : null, selectors, hitBoxes,
    };
  });
}

export async function catalogAndSpacing({ page, open, deploy, capture, check, data }) {
  for (const build of ['drift', 'fixed', 'compact', 'theme']) {
    deploy(build);
    const inset = build === 'compact' ? 8 : 16, gap = build === 'compact' ? 4 : 8;
    const catalog = target('catalog', 'Choose a product', '/catalog', 'filters expanded and product selected',
      'Identify the correct reel length and select its product code.',
      { 'reels-visible': true, 'selected-displayed-code': true, 'panel-inset': inset, 'action-gap': gap },
      pairedFixtures('Two short catalog names within the installed example model limits.', 'Two valid long catalog names differ only in the final 100 m and 305 m reel lengths.'));
    const control = target('purchase-requests', 'Purchase requests', '/purchase-requests', 'no pending requests',
      'Read the status of pending requests at the approved content inset.', { 'panel-inset': inset },
      fixedFixture('The purchase queue has no pending requests; its baseline inset is shared with the catalog.'));
    async function measureProduct(fixture, options = {}) {
      await open('/catalog?fixture=' + fixture + (options.hideSidebar ? '&hide-sidebar=1' : ''));
      const expand = page.getByRole('button', { name: /^(Expand|Collapse) filters$/u });
      if (!options.collapsed) await expand.click();
      const rows = page.locator('.product');
      const packs = await Promise.all([0, 1].map(i => inspectText(rows.nth(i).locator('.product-name span'))));
      const source = data.products[fixture];
      const productCode = await rows.nth(1).locator('.code').innerText();
      await rows.nth(1).getByRole('button', { name: 'Choose' }).click();
      const selection = await page.locator('output').innerText();
      assert.equal(selection, 'Selected ' + source[1].code);
      const box = await spacing(page);
      const expanded = (await expand.getAttribute('aria-expanded')) === 'true' && await page.locator('#filters').isVisible();
      assert.ok(packs.every((p, i) => p.text === source[i].name.split(', ').at(-1)));
      if (build === 'drift') assert.ok(packs.every(p => p.visible === (fixture === 'typical')));
      assert.equal(box.inset, build === 'drift' ? 32 : inset);
      assert.equal(box.actionGap, build === 'drift' ? 16 : gap);
      assert.ok(box.hitBoxes.length === 2 && box.hitBoxes.every(hit => hit.centerHitsButton));
      return capture({
        target: catalog, fixture, state: expanded && selection ? catalog.state : 'filters collapsed',
        actual: { 'reels-visible': packs.every(p => p.visible), 'selected-displayed-code': selection === 'Selected ' + productCode, 'panel-inset': box.inset, 'action-gap': box.actionGap },
        critique: 'The reel suffixes are ' + (packs.every(p => p.visible) ? 'visible.' : 'clipped.') + ' The panel inset and action gap measure ' + box.inset + ' and ' + box.actionGap + ' CSS px.',
        measurements: { packs, selection, spacing: box, sidebarOpen: await page.locator('aside').isVisible(), expanded }, tag: options.tag,
      });
    }
    const reviews = [];
    for (const sample of catalog.fixtures) reviews.push(await measureProduct(sample.id));
    check('T20-T26-product-names-spacing-' + build, [catalog], reviews, build === 'drift' ? 'FAIL' : 'PASS');
    await open('/purchase-requests');
    const status = await page.locator('#content').innerText();
    const box = await spacing(page);
    const controlReview = await capture({
      target: control, state: status.toLowerCase(), actual: { 'panel-inset': box.inset },
      critique: 'The purchase-requests heading begins ' + box.inset + ' CSS px inside the shell.',
      measurements: { spacing: box, status },
    });
    check('T25-second-route-' + build, [control], [controlReview], build === 'drift' ? 'FAIL' : 'PASS');
    if (build === 'fixed') {
      const partial = check('T02-missing-second-route', [catalog, control], reviews, 'UNVERIFIED');
      assert.ok(partial.samples.some(sample => sample.target_id === catalog.id && sample.result === 'PASS'));
      check('T25-scoped-repair-both-routes', [catalog, control], [...reviews, controlReview], 'PASS');
      const narrow = await measureProduct('boundary', { hideSidebar: true, tag: 'sidebar-closed' });
      assert.equal(narrow.content_width_css_px, 900);
      check('T08-viewport-matches-but-content-width-differs', [catalog], [reviews[0], narrow], 'UNVERIFIED');
      const collapsed = await measureProduct('boundary', { collapsed: true, tag: 'collapsed' });
      assert.equal(collapsed.content_width_css_px, catalog.content_width_css_px);
      check('T08-content-width-matches-but-state-differs', [catalog], [reviews[0], collapsed], 'UNVERIFIED');
    }
  }
}

export async function groupsAndForm({ page, open, deploy, capture, check, data }) {
  const groups = target('group-ownership', 'Payment queue', '/groups', 'invoice opened',
    'Open the awaiting-approval invoice under the correct group heading.', { 'invoices-under-correct-group': true },
    pairedFixtures('One short invoice ID in each approval state.', 'Two IDs share a long prefix and differ only in the final digit across approval states.'));
  for (const build of ['drift', 'fixed', 'theme']) {
    deploy(build);
    const reviews = [];
    for (const fixture of groups.fixtures) {
      await open('/groups?fixture=' + fixture.id);
      const visualGroups = await page.locator('section p').evaluateAll(rows => {
        const headings = [...document.querySelectorAll('h2')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        return Object.fromEntries(rows.map(row => {
          const nearest = headings.filter(h => h.getBoundingClientRect().bottom <= row.getBoundingClientRect().top).at(-1);
          return [row.firstChild.textContent, nearest?.innerText];
        }));
      });
      const items = data.groups[fixture.id], item = items[0];
      await page.getByRole('button', { name: 'Open ' + item.id }).click();
      const opened = await page.locator('output').innerText();
      assert.equal(opened, 'Viewing ' + item.id);
      reviews.push(await capture({
        target: groups, fixture: fixture.id, state: opened ? groups.state : 'queue only', actual: { 'invoices-under-correct-group': items.every(g => visualGroups[g.id] === g.group) },
        critique: 'The heading above ' + item.id + ' reads ' + visualGroups[item.id] + '. The source assigns it to ' + item.group + '.',
        measurements: { visualGroups, opened, groupBorder: await page.locator('section').first().evaluate(el => getComputedStyle(el).borderColor) },
      }));
    }
    check('T07-group-headings-' + build, [groups], reviews, build === 'drift' ? 'FAIL' : 'PASS');
  }
  const form = target('form-error', 'Update account', '/form', 'validation error visible',
    'Find the invalid account code, read its full message and continue to the memo field.',
    { 'whole-message-visible': true, 'error-associated-to-code': true, 'keyboard-reaches-memo': true },
    fixedFixture('The account form displays one fixed multiline validation message for a short code.'));
  for (const build of ['drift', 'fixed']) {
    deploy(build);
    await open('/form');
    const code = page.getByLabel('Account code'), memo = page.getByLabel('Memo'), submit = page.getByRole('button', { name: 'Save account' });
    await code.fill('X');
    await memo.fill('Keep this value');
    await submit.click();
    const error = page.locator('#error');
    const text = await inspectText(error);
    assert.ok(text.lines >= 2);
    const geometry = await error.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const code = document.querySelector('#code'), nextLabel = document.querySelector('label[for=memo]');
      return {
        underCode: bounds.top >= code.getBoundingClientRect().bottom && bounds.bottom <= nextLabel.getBoundingClientRect().top,
        describedBy: code.getAttribute('aria-describedby'), focused: document.activeElement.id,
      };
    });
    await page.keyboard.press('Tab');
    const nextFocused = await page.evaluate(() => document.activeElement.id);
    assert.equal(text.visible, build === 'fixed');
    assert.equal(geometry.underCode && geometry.describedBy === 'error', build === 'fixed');
    assert.equal(nextFocused === 'memo', build === 'fixed');
    const record = await capture({
      target: form, state: (await error.isVisible()) ? form.state : 'valid',
      actual: {
        'whole-message-visible': text.visible, 'error-associated-to-code': geometry.underCode && geometry.describedBy === 'error' && geometry.focused === 'code',
        'keyboard-reaches-memo': nextFocused === 'memo' && (await memo.inputValue()) === 'Keep this value',
      },
      critique: 'The validation message occupies ' + text.lines + ' lines. It ' + (geometry.underCode ? 'appears between the code and memo fields.' : 'appears after the memo field.'),
      measurements: { text, ...geometry, nextFocused },
    });
    await code.fill('ABC123');
    await submit.click();
    assert.equal(await error.isVisible(), false);
    assert.equal(await page.locator('output').innerText(), 'Account saved');
    assert.equal(await memo.inputValue(), 'Keep this value');
    check('T19-form-error-and-correction-' + build, [form], [record], build === 'drift' ? 'FAIL' : 'PASS',
      'Correcting the code removed the error, saved the form and preserved the memo.');
  }
}

// Run in the page while keyboard focus is still active. Use the browser's PNG decoder
// so paint can be checked independently of the selector, focus color or CSS technique.
export async function measureSearchFocusPixels({ surface, input, icon, restingPng, focusedPng }) {
  function describe(element) {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      box: { left, right, top, bottom, width, height },
      radii: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius],
      outline: { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor },
      shadow: style.boxShadow,
    };
  }
  const frame = describe(surface), editor = describe(input), adornment = icon.getBoundingClientRect().toJSON();
  const box = frame.box, field = editor.box;
  const left = Math.max(0, Math.floor(box.left) - 12), top = Math.max(0, Math.floor(box.top) - 12);
  const width = Math.max(1, Math.min(innerWidth, Math.ceil(box.right) + 12) - left);
  const height = Math.max(1, Math.min(innerHeight, Math.ceil(box.bottom) + 12) - top);
  async function readCrop(encoded) {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    if (image.width !== innerWidth || image.height !== innerHeight) throw new Error('Use viewport screenshots at CSS scale');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(image, -left, -top);
    return context.getImageData(0, 0, width, height).data;
  }
  const [before, after] = await Promise.all([readCrop(restingPng), readCrop(focusedPng)]);
  const changed = new Uint8Array(width * height);
  const upper = Array(width).fill(Infinity), lower = Array(width).fill(-Infinity);
  let minX = width, maxX = -1, minY = height, maxY = -1, changedPixels = 0;
  let lightestIcon = 0, darkestIcon = 255;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (x + left >= adornment.left && x + left < adornment.right && y + top >= adornment.top && y + top < adornment.bottom) {
        const light = (before[i] + before[i + 1] + before[i + 2]) / 3;
        lightestIcon = Math.max(lightestIcon, light);
        darkestIcon = Math.min(darkestIcon, light);
      }
      const difference = Math.max(Math.abs(before[i] - after[i]), Math.abs(before[i + 1] - after[i + 1]), Math.abs(before[i + 2] - after[i + 2]));
      if (difference < 16) continue;
      changed[y * width + x] = 1;
      changedPixels++;
      upper[x] = Math.min(upper[x], y);
      lower[x] = Math.max(lower[x], y + 1);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y + 1);
    }
  }
  const bounds = changedPixels ? { left: left + minX, right: left + maxX + 1, top: top + minY, bottom: top + maxY } : null;
  function fits(rect) {
    if (!bounds) return false;
    const offsets = [rect.left - bounds.left, bounds.right - rect.right, rect.top - bounds.top, bounds.bottom - rect.bottom];
    return Math.min(...offsets) >= -4 && Math.max(...offsets) <= 10 && Math.max(...offsets) - Math.min(...offsets) <= 3;
  }
  const candidates = Object.entries({ surface: frame, input: editor }).filter(([, element]) => fits(element.box));
  // A fixed sample column can land in a deliberate gap. Look within one dash
  // of that column while still requiring painted evidence on each side.
  const dashGap = outline => ['dotted', 'dashed'].includes(outline.style) ? Math.ceil(3 * parseFloat(outline.width)) : 0;
  const gap = Math.max(0, ...candidates.map(([, { outline }]) => dashGap(outline)));
  function acrossGap(value, maxGap, start, end, matches) {
    const center = Math.round(value);
    for (let p = Math.max(Math.ceil(start), center - maxGap); p <= Math.min(end, center + maxGap); p++) {
      if (matches(p)) return true;
    }
    return false;
  }
  const paintedNear = (column, matches) => acrossGap(column, gap, minX, maxX, matches);
  // A square ring can share a pill's bounding box. Check both end curves against
  // the outermost changed pixels and the two straight edges across the editable area.
  const radius = (maxY - minY) / 2, midY = (minY + maxY) / 2;
  const columns = bounds ? [minX + radius * 0.15, minX + radius * 0.5, minX + radius,
    (minX + maxX) / 2, maxX - radius, maxX - radius * 0.5, maxX - radius * 0.15] : [];
  const capDx = x => Math.max(0, minX + radius - (x + 0.5), x + 0.5 - (maxX + 1 - radius));
  const capHeight = x => Math.sqrt(Math.max(0, radius * radius - capDx(x) ** 2));
  // Across a dash gap, also reject any painted square corner outside the fitted capsule.
  const withinCaps = !gap || upper.every((y, x) => !Number.isFinite(y) ||
    Math.hypot(capDx(x), Math.max(midY - y, lower[x] - midY)) <= radius + 2);
  const curved = columns.length > 0 && withinCaps && columns.every(col =>
    paintedNear(col, x => Math.abs(upper[x] - (midY - capHeight(x))) <= 2) &&
    paintedNear(col, x => Math.abs(lower[x] - (midY + capHeight(x))) <= 2));
  // Compare a narrow band with the adjacent interior, before and after focus.
  // A fill can change every pixel in a capsule without painting a separate stroke.
  function strokeAt(x, y, nx, ny, checkOutside = false, halfWidth = 3) {
    const sample = distance => {
      const px = Math.floor(x + nx * distance), py = Math.floor(y + ny * distance);
      return px >= 0 && px < width && py >= 0 && py < height ? py * width + px : -1;
    };
    const inside = sample(halfWidth + 3) * 4, outside = sample(-halfWidth - 3) * 4;
    if (inside < 0 || (checkOutside && outside < 0)) return false;
    for (let distance = -halfWidth; distance <= halfWidth; distance++) {
      const edge = sample(distance);
      if (changed[edge] !== 1) continue;
      if (checkOutside && ![0, 1, 2].some(c => Math.abs(after[edge * 4 + c] - after[outside + c]) >= 16)) continue;
      if ([0, 1, 2].some(c => {
        const contrast = after[edge * 4 + c] - after[inside + c];
        const previous = before[edge * 4 + c] - before[inside + c];
        return Math.abs(contrast) >= 16 && Math.abs(contrast - previous) >= 16;
      })) return true;
    }
    return false;
  }
  const along = [0.3, 0.5, 0.7];
  const perimeterStroke = Boolean(bounds) && along.every(t => {
    const col = minX + (maxX - minX) * t;
    return paintedNear(col, x => strokeAt(x, upper[x], 0, 1)) && paintedNear(col, x => strokeAt(x, lower[x] - 1, 0, -1));
  });
  const hasStroke = element => element.outline.style !== 'none' || element.shadow !== 'none';
  const outlined = candidates.filter(([, element]) => hasStroke(element));
  const owner = !perimeterStroke ? 'none' : candidates.length === 1 ? candidates[0][0] : outlined.length === 1 ? outlined[0][0] : 'unresolved';
  // An inner outline, border or shadow can compete with a valid outer stroke.
  function innerStrokeAt(x, y, nx, ny, halfWidth) {
    const r = box.height / 2;
    const dx = Math.max(0, box.left + r - x, x - (box.right - r));
    return Math.hypot(dx, y - (box.top + r)) < r - 5 && strokeAt(x - left, y - top, nx, ny, true, halfWidth);
  }
  function paintedInnerBand(outset, halfWidth, maxGap = 0) {
    const rect = { left: field.left - outset, right: field.right + outset, top: field.top - outset, bottom: field.bottom + outset };
    if (fits(rect) || rect.right <= rect.left || rect.bottom <= rect.top) return false;
    function edgeHasInk(from, to, clipStart, clipSize, matches) {
      const first = Math.max(from, clipStart), last = Math.min(to, clipStart + clipSize - 1);
      return along.every(t => acrossGap(from + (to - from) * t, maxGap, first, last, matches));
    }
    return [[rect.left, 1], [rect.right, -1]].some(([x, nx]) =>
      edgeHasInk(rect.top, rect.bottom, top, height, y => innerStrokeAt(x, y, nx, 0, halfWidth))) ||
      [[rect.top, 1], [rect.bottom, -1]].some(([y, ny]) =>
        edgeHasInk(rect.left, rect.right, left, width, x => innerStrokeAt(x, y, 0, ny, halfWidth)));
  }
  const halfOutline = parseFloat(editor.outline.width) / 2;
  const outlineCenter = parseFloat(editor.outline.offset) + halfOutline;
  const competingInnerRing = perimeterStroke && curved && fits(box) && (paintedInnerBand(0, 3) ||
    (editor.outline.style !== 'none' && halfOutline > 0 && paintedInnerBand(outlineCenter, Math.ceil(halfOutline), dashGap(editor.outline))));
  const style = getComputedStyle(input);
  const textLeft = field.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
  const textRight = field.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
  const contained = rect => rect.width > 0 && rect.height > 0 && rect.left >= box.left && rect.right <= box.right && rect.top >= box.top && rect.bottom <= box.bottom;
  const geometryUsable = [surface, input, icon].every(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) &&
    contained(adornment) && contained(field) && lightestIcon - darkestIcon >= 16 && adornment.right <= textLeft + 1 && textRight > textLeft &&
    document.elementFromPoint((textLeft + textRight) / 2, (field.top + field.bottom) / 2) === input;
  return {
    keyboardFocus: document.activeElement === input && input.matches(':focus-visible'),
    owner, followsSurface: fits(box) && perimeterStroke && curved && !competingInnerRing, competingInnerRing, geometryUsable,
    surface: frame, input: editor, icon: adornment, textLeft, textRight,
    paint: { changedPixels, bounds, perimeterStroke, capsuleRadius: curved && perimeterStroke ? radius : null },
  };
}

export async function measureSearchFocus(page, { surface, input, icon }, restingPng, focusedPng) {
  return page.evaluate(measureSearchFocusPixels, {
    surface: await surface.elementHandle(), input: await input.elementHandle(), icon: await icon.elementHandle(),
    restingPng: restingPng.toString('base64'), focusedPng: focusedPng.toString('base64'),
  });
}

export async function searchFocus({ page, open, deploy, capture, check, hash }) {
  deploy('fixed');
  await open('/search');
  const fields = [['Catalog', 'PASS', 'surface'], ['Orders', 'FAIL', 'input']].map(([name, verdict, owner]) => {
    const input = page.getByRole('searchbox', { name });
    const surface = input.locator('..');
    return { input, surface, icon: surface.locator('svg'), verdict, owner, checkId: 'search-focus-' + name.toLowerCase(),
      review: target('search-' + name.toLowerCase(), 'Search records', '/search',
      name + ' keyboard focus', 'Find the focused search field and type alongside its icon.',
      { keyboardFocus: true, followsSurface: true, geometryUsable: true },
      fixedFixture('Two identical resting search controls are consecutive stops in keyboard tab order.')),
    };
  });
  assert.equal(await page.getByRole('searchbox').count(), 2);
  const options = { scale: 'css', caret: 'hide' };
  const restHashes = [];
  for (const field of fields) restHashes.push(hash(await field.surface.screenshot(options)));
  assert.equal(restHashes[0], restHashes[1], 'Both painted search fields must be identical at rest');
  const resting = await page.screenshot(options);
  const atRest = await measureSearchFocus(page, fields[0], resting, resting);
  const observations = ({ keyboardFocus, followsSurface, geometryUsable }) => ({ keyboardFocus, followsSurface, geometryUsable });
  const rest = await capture({ target: fields[0].review, state: 'resting', tag: 'rest', screenshotBytes: resting,
    actual: observations(atRest), critique: 'Both search pills have the same resting appearance.',
    measurements: { ...atRest, restHashes } });
  check('search-focus-rest-only', [fields[0].review], [rest], 'UNVERIFIED');
  for (const field of fields) {
    await page.keyboard.press('Tab');
    const focused = await page.screenshot(options);
    const measured = await measureSearchFocus(page, field, resting, focused);
    const record = await capture({ target: field.review, state: measured.keyboardFocus ? field.review.state : 'focus elsewhere',
      actual: observations(measured), screenshotBytes: focused, measurements: measured,
      critique: 'After Tab, the painted indicator ' + (measured.followsSurface ? 'traces the full rounded search field.' : 'misses the rounded search field.') });
    check(field.checkId, [field.review], [record], field.verdict);
    assert.equal(measured.owner, field.owner);
    assert.ok(measured.keyboardFocus && measured.geometryUsable);
  }
  // Reuse Catalog for classifier controls. Only the three actual task states above
  // are submitted as UI self-review evidence.
  const surface = '.search label:first-child .search-field', focus = surface + ':has(input:focus-visible)';
  const inputFocus = surface + ' input:focus-visible';
  const fill = focus + ' { background: #e1ebf4; }';
  const variants = [
    ['outline and fill', fill, true, false],
    ['fill alone', fill + focus + ' { outline: none; }', false, false],
    ['competing input border', surface + ' input { border: 2px solid transparent; } ' +
      inputFocus + ' { border-color: #5c218b; }', false, true],
    ...[-6, 4, 5].map(offset => ['input outline at ' + offset + 'px',
      inputFocus + ' { outline: 2px solid #9b168a; outline-offset: ' + offset + 'px; }', false, true]),
    ['dotted outer outline', focus + ' { outline: 2px dotted #1652d7; }', true, false],
    ['dashed outer outline', focus + ' { outline: 3px dashed #1652d7; }', true, false],
    ['square dashed outline', focus + ' { border-radius: 0; outline: 5px dashed #1652d7; }', false, false],
    ['competing dashed outline', inputFocus + ' { outline: 2px dashed #9b168a; outline-offset: 4px; }', false, true],
    ['transparent inner outline', inputFocus + ' { outline: 2px solid transparent; outline-offset: 5px; }', true, false],
    ['transparent outer ink', focus + ' { outline: 3px dashed transparent; box-shadow: 0 0 0 3px transparent; }', false, false],
  ];
  const observed = [];
  for (const [name, css] of variants) {
    await open('/search');
    await page.addStyleTag({ content: css });
    const before = await page.screenshot(options);
    await page.keyboard.press('Tab');
    const result = await measureSearchFocus(page, fields[0], before, await page.screenshot(options));
    assert.ok(result.keyboardFocus && result.geometryUsable, name);
    observed.push([name, result.followsSurface, result.competingInnerRing]);
  }
  assert.deepEqual(observed, variants.map(([name, , follows, competing]) => [name, follows, competing]), 'Search focus paint controls');
}
