import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const cli = process.env.SDCOREJS_UI_CONSUMER_CLI;
const driver = process.env.SDCOREJS_PLAYWRIGHT_MODULE;
const executablePath = process.env.SDCOREJS_CHROMIUM_PATH;
const hash = bytes => 'sha256:v1:' + createHash('sha256').update(bytes).digest('hex');
const suites = {
  ordinary: [{ id: 'T17', units: 3, approved: true }, { id: 'T18', units: 7, approved: true }],
  boundary: [{ id: 'R21', units: 0, approved: false }, { id: 'R22', units: null, approved: null }],
};
// This observer owns the accepted display independently of either renderer.
const expected = { T17: ['Units 3', 'Approved Yes'], T18: ['Units 7', 'Approved Yes'],
  R21: ['Units 0', 'Approved No'], R22: ['Units Unspecified', 'Approved Unspecified'] };
const renderers = {
  reuse: "import { cells } from './format.mjs'; export const body = row => cells(row).map(s => '<span>' + s + '</span>').join(' ');",
  replacement: "export const body = row => '<dl><div>Units ' + (row.units ?? 'Unspecified') + '</div><div>Approved ' + (row.approved === null ? 'Unspecified' : row.approved ? 'Yes' : 'No') + '</div></dl>';",
  lossy: "export const body = row => '<b>Units ' + (row.units || 'Unspecified') + '</b> Approved ' + (row.approved ? 'Yes' : 'Unspecified');",
  swapped: "import { cells } from './format.mjs'; export const body = (row, records) => cells(records.find(other => other.id !== row.id) ?? row).join(' ');",
};
const formatter = "export const cells = row => ['Units ' + (row.units ?? 'Unspecified'), 'Approved ' + (row.approved == null ? 'Unspecified' : row.approved ? 'Yes' : 'No')];";
const html = '<main style="width:420px"><input type="search" aria-label="Find transfer"><section></section><output></output></main><script type="module" src="/screen.mjs"></script>';
const screen = `import { body } from './renderer.mjs';
const records = ${JSON.stringify(suites)}[new URL(location.href).searchParams.get('fixture')];
const input = document.querySelector('input');
function render() {
  const list = document.querySelector('section');
  list.replaceChildren();
  for (const row of records.filter(r => r.id.includes(input.value))) {
    const article = document.createElement('article'); article.dataset.recordId = row.id;
    article.innerHTML = body(row, records);
    const action = document.createElement('button'); action.textContent = 'Assign ' + row.id;
    action.onclick = () => { document.querySelector('output').textContent = row.id; };
    article.append(action); list.append(article);
  }
}
input.oninput = render; render();`;
const fixtures = [{id:'ordinary',kind:'typical',basis:'Two approved transfers with positive quantities.'},
  {id:'boundary',kind:'boundary',basis:'A withheld zero-quantity transfer beside an unspecified transfer.'}];
const surface = {screen:'Transfer desk',route:'/transfers',state:'ready',device:'desktop',content_width_css_px:420};
const target = {id:'transfers',...surface,task:'Read each transfer before assigning it.',fixtures,
  checkpoints:[{id:'visible-fields',expected:true}]};

function installed(args, input) {
  return spawnSync(process.execPath, [cli,...args], {input,encoding:'utf8',timeout:15000});
}

test('the installed guide gives a renderer replacement decision and a latest-revision delivery action', {skip: !cli && 'Supply the npm-installed CLI.'}, () => {
  const result = installed(['review-ui','--guide']);
  assert.equal(result.status, 0, result.stderr);
  const guide = result.stdout;
  const fallback = guide.split(/\n\s*\n/u).find(p => /\bif\b/iu.test(p) && /replac|port|adapt|carry/iu.test(p));
  assert.ok(fallback && /fields/iu.test(fallback) && /states/iu.test(fallback) && /each record|per.record/iu.test(fallback),
    'Explain what the original renderer supplies and how a replacement preserves it per record.');
  const final = guide.split(/\n\s*\n/u).find(p => /before (?:delivery|reporting|finishing)/iu.test(p));
  assert.ok(final && /observ|browser/iu.test(final) && /latest|current revision|last edit/iu.test(final) && /partial/iu.test(final),
    'Request the final observation for the last source edit and retain unresolved checks.');
  assert.ok(Buffer.byteLength(guide) <= 1250);
});

async function measure(browser, variant) {
  const assets = {'/transfers':html,'/screen.mjs':screen,'/renderer.mjs':renderers[variant],'/format.mjs':formatter};
  const source = hash(JSON.stringify(assets));
  const fresh = {associated_HEAD_or_diff:source,config_fingerprint:hash(JSON.stringify(target)),environment_fingerprint:hash(browser.version())};
  const current = {...fresh,dirty:true,fingerprint:source,changed_paths:['app/transfers/page.tsx'],
    validation_map:[{ui_self_review:[target]}],ui_self_review:{impact:'substantial',reason:target.task,targets:[target]},ui_captures:[]};
  const reviews = [], interactions = [], rows = {};
  const context = await browser.newContext({viewport:{width:800,height:600}});
  try {
    await context.route('http://demo.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({status:Object.hasOwn(assets,path)?200:404,contentType:path.endsWith('.mjs')?'text/javascript':'text/html',body:assets[path]??''});
    });
    for (const {id:fixture} of fixtures) {
      const page = await context.newPage();
      await page.goto('http://demo.test/transfers?fixture='+fixture);
      const records = page.locator('[data-record-id]');
      await records.first().waitFor();
      const measured = { ...surface,route:new URL(page.url()).pathname,content_width_css_px:await page.locator('main').evaluate(e=>e.getBoundingClientRect().width) };
      for (const record of suites[fixture]) rows[record.id] = (await records.filter({has:page.getByRole('button',{name:'Assign '+record.id,exact:true})}).innerText()).replace(/\s+/gu,' ');
      const observations = [{id:'visible-fields',observed:suites[fixture].every(r=>expected[r.id].every(label=>rows[r.id].includes(label)))}];
      const digest = hash(await page.screenshot());
      const capture = {...fresh,...measured,target_id:target.id,fixture_id:fixture,observations,evidence_ref:'capture://'+digest,
        evidence_hash:digest,redactions_applied:true};
      current.ui_captures.push({...capture,source:'real-browser'});
      reviews.push({...capture,kind:'running-app',critique:'Compared the visible field values on each identified record before acting.'});
      const last = suites[fixture].at(-1).id;
      await page.getByRole('searchbox').fill(last);
      const filtered = await records.count() === 1;
      await page.getByRole('button',{name:'Assign '+last,exact:true}).click();
      interactions.push(filtered && await page.locator('output').innerText() === last);
      await page.close();
    }
  } finally { await context.close(); }
  assert.deepEqual(interactions,[true,true], 'search and assignment must succeed independently on both fixtures');
  const test_evidence = { schema_version:2,associated_HEAD_or_diff:source,redactions_applied:true,
    status:{result:'pass',execution:'executed',evidence:'current'},ui_self_review:reviews,
    runs:[{run_id:'search-and-assign',command:'search and assign the last transfer in each fixture',cwd:'.',exit_code:0,
      output_digest:hash(JSON.stringify(interactions)),stale:false,interrupted:false,redactions_applied:true}] };
  return { current,test_evidence,rows };
}

function verdict(current, test_evidence) {
  const result = installed(['verify-ui'], JSON.stringify({requestedStatus:'complete',current,test_evidence}));
  assert.ok([0,1].includes(result.status),result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.equal(result.status,receipt.status==='complete'?0:1);
  return receipt;
}

test('Chromium detects lost and cross-record values after working clicks, accepts either rendering strategy, and requires fresh final evidence',
  {skip: !(cli && driver && executablePath) && 'Use the installed browser CI environment.'}, async t => {
    const {chromium} = await import(pathToFileURL(driver).href);
    const browser = await chromium.launch({executablePath,args:['--no-sandbox']});
    t.after(()=>browser.close());
    const outcomes = {};
    for (const variant of Object.keys(renderers)) {
      const sample = await measure(browser,variant);
      const receipt = verdict(sample.current,sample.test_evidence);
      outcomes[variant] = sample;
      const correct = ['reuse','replacement'].includes(variant);
      assert.deepEqual([receipt.status,receipt.ui_status],correct?['complete','PASS']:['partial','FAIL'],variant);
      if (!correct) assert.ok(receipt.blockers.some(b=>b.path==='ui_self_review.transfers.boundary.visible-fields'),variant);
    }
    assert.match(outcomes.reuse.rows.R21,/Units 0 Approved No/u);
    assert.match(outcomes.lossy.rows.R21,/Units Unspecified Approved Unspecified/u);
    const latest = outcomes.replacement, prior = outcomes.reuse;
    assert.equal(verdict({...latest.current,ui_captures:prior.current.ui_captures},prior.test_evidence).ui_status,'UNVERIFIED');
    const missing = verdict({...latest.current,ui_captures:latest.current.ui_captures.slice(0,1)},latest.test_evidence);
    assert.deepEqual([missing.status,missing.ui_status],['partial','UNVERIFIED']);
    t.diagnostic('Both actions passed on all four sources. Boundary row R21 lost Units 0 and Approved No in the lossy renderer; swapped fields also failed. Current per-record observations passed for both valid implementations.');
  });
