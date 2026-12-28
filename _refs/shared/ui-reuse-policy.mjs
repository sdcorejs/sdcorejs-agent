const nonProduct = /(?:^|\/)(?:\.[^/]+|node_modules|__tests__|__fixtures__|third[-_]party|dist|build|coverage|generated|__generated__)(?:\/|$)|\.(?:generated|min|spec|test|stories|story|gen)\./i;
const auxiliary = /(?:^|\/)(?:fixtures?|examples?|storybook|stories|tests?|e2e|vendor)(?:\/|$)/i;
export const routePath = /(?:^|\/)(?:app\/(?:.*\/)?(?:page|layout)\.[jt]sx?|pages\/.+\.(?:[jt]sx?|vue|astro)|routes\/(?:.*\/)?\+page\.svelte)$/iu;
export const apiPath = /(?:^|\/)(?:pages\/api\/|app\/(?:.*\/)?route\.[jt]s$)/iu;
const implicit = /\.(?:[jt]sx|html?|vue|svelte|astro|cshtml|razor|xaml|s?css|less|sass|styl|(?:component|view|screen)\.[jt]s)$/i;

const documentation = /(?:^|\/)(?:docs?|documentation)(?:\/|$)/i;
const application = /(?:^|\/)(?:app|pages|routes)\//i;

// A documentation site can host an application. Check its enclosing directories
// separately from URL segments such as app/vendor/page.tsx or app/docs/checkout.tsx.
export function excludedUiPath(file) {
  if (apiPath.test(file) || nonProduct.test(file)) return true;
  const root = application.exec(file);
  if (!root) return auxiliary.test(file) || documentation.test(file);
  if (auxiliary.test(file.slice(0, root.index))) return true;
  return !routePath.test(file) && auxiliary.test(file);
}

export function isUiSource(file) {
  return !apiPath.test(file) && (implicit.test(file) || routePath.test(file));
}

// The observer owns current source evidence. Semantic choices belong to the reviewer.
const text = value => typeof value === 'string' && value.trim() !== '' && value.length <= 512 && !/[\r\n\0]/.test(value);
const list = (items, max, accept) => Array.isArray(items) && items.length <= max && items.every(accept);
const shape = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(k => keys.includes(k));
const fingerprint = value => text(value) && /^sha256:v1:[a-f0-9]{64}$/.test(value);
const locator = value => text(value) && !/^(?:\/|[A-Za-z]:)|\\|(?:^|\/)\.\.(?:\/|$)/.test(value);
const candidate = item => shape(item,['source','ref','symbol','entry','features']) &&
  ['project','workspace','installed','peer'].includes(item.source) && locator(item.ref) && text(item.symbol) &&
  (item.entry === undefined || text(item.entry)) && list(item.features,16,text);
const check = item => shape(item,['intent','signals','candidates']) && text(item.intent) &&
  list(item.signals,6, s => shape(s,['kind','ref']) && text(s.kind) && locator(s.ref)) &&
  list(item.candidates,8,candidate);

export function validUiCapabilities(map) {
  return Boolean(shape(map,['schema_version','fingerprint','targets','peers','packages','checks','limitations']) &&
    map.schema_version === 1 && fingerprint(map.fingerprint) && list(map.targets,24,locator) &&
    list(map.peers,12,locator) && list(map.limitations,24,text) &&
    list(map.packages,12, pkg => shape(pkg,['name','version','ref']) && text(pkg.name) && text(pkg.version) && locator(pkg.ref)) &&
    list(map.checks,64,check) && map.checks.length && new Set(map.checks.map(c => c.intent)).size === map.checks.length);
}

export function uiOpportunities(map) {
  if (!validUiCapabilities(map)) return [];
  return map.checks.map(({intent,signals,candidates}) => ({
    intent, signals, candidates:[...new Set(candidates.map(c => c.symbol))],
    compare: intent === 'secondary-actions' ? 'Compare direct actions with accessible composition. Preserve frequent actions and separate destructive ones.'
      : intent === 'layout' ? 'Check the equivalent screen and its state, hierarchy and responsive behavior.'
      : 'Check the public owner, behavior, tokens and composition before keeping custom code.',
  }));
}

function supportedDecision(row, decision) {
  if (!text(decision.reason) || !text(decision.evidence_ref)) return false;
  if (decision.replacement !== undefined && typeof decision.replacement !== 'boolean') return false;
  if ((decision.replacement || decision.behavior !== undefined) && (decision.behavior?.result !== 'preserved' || !text(decision.behavior.evidence_ref))) return false;
  switch (decision.choice) {
    case 'reuse':
    case 'compose':
    case 'extend':
      return row.candidates.some(c => c.symbol === decision.symbol) &&
        (decision.choice !== 'compose' || text(decision.composition));
    case 'custom':
      return text(decision.gap) && ['feature-local','shared'].includes(decision.owner) && text(decision.risk);
    case 'exception':
    case 'recommendation':
    case 'unverified':
      return true;
    case 'violation':
      return text(decision.impact) && text(decision.rule_ref);
    default: return false;
  }
}

// One decision per intent can cover repeated controls with the same contract. Raw scanner hits never fail a check.
export function uiReuseOutcome(map, record) {
  if (!validUiCapabilities(map) || record?.fingerprint !== map.fingerprint ||
      !Array.isArray(record.decisions) || record.decisions.length !== map.checks.length) return;
  if (map.limitations.includes('multiple-packages') || map.limitations.includes('target-budget')) return;
  let outcome = 'pass';
  for (const row of map.checks) {
    const choice = record.decisions.find(d => d?.intent === row.intent);
    if (!choice || !supportedDecision(row, choice)) return;
    if (choice.choice === 'violation') outcome = 'required-fix';
    if (choice.choice === 'unverified' && outcome === 'pass') outcome = 'unverified';
  }
  return outcome;
}

export function validUiReuseHandoff(map, record) {
  const fields = ['intent','choice','reason','evidence_ref','replacement','symbol','composition','gap','owner','risk','impact','rule_ref'];
  return shape(record,['fingerprint','decisions']) && uiReuseOutcome(map,record) !== undefined &&
    record.decisions.every(d => shape(d,[...fields,'behavior']) &&
      fields.every(key => key === 'replacement' || d[key] === undefined || text(d[key])) &&
      (d.behavior === undefined || shape(d.behavior,['result','evidence_ref'])));
}

export function coversUiPaths(map, paths) {
  return paths.some(file => map.targets.includes(file)) &&
    paths.every(file => !isUiSource(file) || excludedUiPath(file) || map.targets.includes(file));
}

export function coversUiChanges(map, record, changedPaths) {
  if (!validUiCapabilities(map) || !text(record.source_ref)) return false;
  const source = record.source_ref.replace(/:\d+$/, '');
  const paths = changedPaths.map(item => (typeof item === 'string' ? item : item.path).replaceAll('\\','/').replace(/^\.\//,''));
  return map.targets.includes(source) && paths.includes(source) && coversUiPaths(map, paths);
}
