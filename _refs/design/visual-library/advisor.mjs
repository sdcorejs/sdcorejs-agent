// Deterministic design advisor (PC-006): a structured brief -> 2-3 distinct options, each a complete
// design.json with pros, cons, best_when, tradeoff and distinctness, plus a scored recommendation.
// No model call (B-004); the result is design feedback only, never an approval (B-005).
import {
  loadCatalogV2, loadContentPacks, loadThemeV2, libraryRevision,
  TEMPLATE_PROFILES, DEFAULT_THEME_BY_PROFILE, DOMAINS, JOBS,
} from './library.mjs';
import { themeDistance } from './tokens.mjs';
import { deriveTheme } from './brand-tokens.mjs';
import { preferredMode, validateDesignForPreview } from './render-template.mjs';

const INTENT_KEYS = Object.freeze(['profile', 'jobs', 'domain', 'data_shapes', 'audience', 'tone', 'density', 'brand', 'constraints']);
const TONES = Object.freeze({
  calm: 'enterprise', corporate: 'enterprise', minimal: 'minimal', modern: 'modern-saas', premium: 'premium',
  editorial: 'editorial', playful: 'creative', bold: 'creative', dark: 'dark', accessible: 'high-contrast', dense: 'data-dense',
});
// Alternative directions per profile, tried in order when a layout alternative is not available.
const THEME_LADDER = Object.freeze({
  ops: ['enterprise', 'minimal', 'data-dense', 'high-contrast', 'dark'],
  dashboard: ['data-dense', 'enterprise', 'dark', 'minimal', 'high-contrast'],
  web: ['modern-saas', 'premium', 'editorial', 'creative', 'minimal', 'dark'],
});
const FAMILY_NOTES = Object.freeze({
  list: { pros: ['Fast scanning and sorting of many records'], cons: ['Detail needs a separate view'], best_when: 'Users compare many records and act on a few.' },
  split: { pros: ['List and detail stay visible together'], cons: ['Cramped below tablet width'], best_when: 'Users triage records one after another.' },
  detail: { pros: ['Full context for one record'], cons: ['No overview of siblings'], best_when: 'Users study or edit one record deeply.' },
  form: { pros: ['Single focused task with clear validation'], cons: ['Long forms feel heavy'], best_when: 'Users create or edit a record in one pass.' },
  wizard: { pros: ['Guides complex input step by step'], cons: ['Slower for experts'], best_when: 'Input has dependent steps or rare users.' },
  drawer: { pros: ['Keeps the list context while editing'], cons: ['Limited width for rich detail'], best_when: 'Quick edits from a list.' },
  tree: { pros: ['Shows hierarchy and position'], cons: ['Deep trees need search'], best_when: 'Data is naturally nested.' },
  board: { pros: ['Visual flow of work by stage'], cons: ['Weak for bulk comparison'], best_when: 'Work moves through a few stages.' },
  calendar: { pros: ['Time conflicts are obvious'], cons: ['Dense days get crowded'], best_when: 'Scheduling and capacity matter most.' },
  timeline: { pros: ['Clear sequence of events'], cons: ['Hard to compare across records'], best_when: 'Users follow a process or history.' },
  inbox: { pros: ['Prioritised queue with fast actions'], cons: ['Less suited to exploration'], best_when: 'Users clear incoming work items.' },
  matrix: { pros: ['Compact cross-tab of two dimensions'], cons: ['Wide on small screens'], best_when: 'Users configure access or compare grids.' },
  settings: { pros: ['Grouped, predictable configuration'], cons: ['Not for frequent tasks'], best_when: 'Occasional configuration.' },
  files: { pros: ['Familiar browsing of documents'], cons: ['Metadata is secondary'], best_when: 'Users manage documents.' },
  conversation: { pros: ['Natural threaded context'], cons: ['Hard to audit at scale'], best_when: 'Collaboration around a record.' },
  review: { pros: ['Side-by-side evidence and decision'], cons: ['Needs a wide viewport'], best_when: 'Users review and approve content.' },
  'dash-grid': { pros: ['Balanced overview of many KPIs'], cons: ['Less narrative guidance'], best_when: 'Users scan a broad set of metrics.' },
  'dash-narrative': { pros: ['Guides readers from headline to cause'], cons: ['Fewer metrics per screen'], best_when: 'Executives need the story and the next step.' },
  'dash-monitor': { pros: ['Live status and alerts first'], cons: ['Little room for history'], best_when: 'Operators watch thresholds and react.' },
  'web-long': { pros: ['Room to persuade with proof'], cons: ['Longer to the bottom CTA'], best_when: 'Visitors need convincing before acting.' },
  'web-short': { pros: ['Fast path to one action'], cons: ['Little space for proof'], best_when: 'Visitors already know the offer.' },
  'web-catalog': { pros: ['Browsing and comparing products'], cons: ['Weaker single message'], best_when: 'Visitors shop across many items.' },
  'web-docs': { pros: ['Readable long-form content'], cons: ['Low conversion focus'], best_when: 'Content and trust come first.' },
  'web-form': { pros: ['Focused lead capture'], cons: ['No room for broad storytelling'], best_when: 'The goal is a qualified enquiry.' },
});
// Template notes replace family notes where one family covers different purposes.
const TEMPLATE_NOTES = Object.freeze({
  'web-page-portfolio': { pros: ['Lets the work carry the page'], cons: ['Little room for pricing or process detail'], best_when: 'Visitors judge the studio by its past work.' },
  'web-editorial': { pros: ['Readable long-form stories'], cons: ['Low conversion focus'], best_when: 'Content and trust come first.' },
});
// Variant notes replace family notes where one arrangement serves a different purpose from its family.
const VARIANT_NOTES = Object.freeze({
  'op-permissions/role': { pros: ['One role with its permissions and members together'], cons: ['No side-by-side comparison of roles'], best_when: 'Admins edit one role at a time.' },
  'op-audit-log/record': { pros: ['Complete change history of one record'], cons: ['No search across records'], best_when: 'Users investigate what happened to one record.' },
  'op-approval-inbox/focused': { pros: ['Full attention on one request and its approval chain'], cons: ['No view of the rest of the queue'], best_when: 'Approvers open one request from a notification.' },
  'op-work-queue/table': { pros: ['Many items compared by SLA at once'], cons: ['Item detail opens on its own page'], best_when: 'Leads rebalance a large queue.' },
  'op-calendar/week': { pros: ['Hour-level detail across one week'], cons: ['Shorter planning horizon'], best_when: 'Scheduling within the week matters most.' },
  'op-calendar/agenda': { pros: ['Readable list that works on phones'], cons: ['Overlaps are less visible than on a grid'], best_when: 'People check what comes next.' },
  'op-notifications/digest': { pros: ['Grouped by source for a quick catch-up'], cons: ['Individual items are summarised'], best_when: 'People review activity once a day.' },
});
// Brief words that name a template style: a ticketed event, a launch, a portfolio and so on.
const STYLE_WORDS = Object.freeze([
  ['event', /\b(events?|tickets?|registration|conference|webinar|summit|meetup)\b/i],
  ['launch', /\b(launch\w*|release)\b/i],
  ['portfolio', /\b(portfolio|case stud\w+|showcase)\b/i],
  ['local', /\b(local|nearby|neighbou?rhood)\b/i],
]);
// A single call to action favours a short page or a form page.
const SINGLE_ACTION = /\b(single|one|only)\b[^.]*\b(cta|call to action|action|button|ticket)\b/i;
const SINGLE_ACTION_FAMILIES = Object.freeze(['web-short', 'web-form']);
// Families whose layout needs more than a phone's width; a phone-first brief is warned and scored down.
const WIDE_FAMILIES = Object.freeze(['split', 'matrix', 'review']);
const PHONE = /\b(mobile|phones?|390\s*px|small screens?|on the go|handheld)\b/i;
// Audience words that favour a layout family: a briefing for leaders, a grid for analysts, a monitor for operators.
const AUDIENCE_FAMILIES = Object.freeze([
  [/\b(exec\w*|leaders?|leadership|board|directors?|c-suite|founders?|owners?)\b/i, ['dash-narrative']],
  [/\b(analysts?|researchers?|planners?)\b/i, ['dash-grid']],
  [/\b(operators?|dispatchers?|on-call|supervisors?|shift|warehouse|agents?)\b/i, ['dash-monitor', 'inbox']],
]);
const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const briefText = (intent) => [intent.audience ?? '', ...(intent.constraints ?? [])].join(' ');

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const textList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length > 0);

function checkIntent(intent) {
  if (!object(intent) || Object.keys(intent).some((k) => !INTENT_KEYS.includes(k))) throw new TypeError('Unknown intent properties');
  if (intent.profile !== undefined && !TEMPLATE_PROFILES.includes(intent.profile)) throw new TypeError(`Unknown profile ${intent.profile}`);
  if (intent.jobs !== undefined && (!textList(intent.jobs) || intent.jobs.some((j) => !JOBS.includes(j)))) throw new TypeError('Unknown job in intent');
  if (intent.domain !== undefined && !DOMAINS.includes(intent.domain)) throw new TypeError(`Unknown domain ${intent.domain}`);
  if (intent.data_shapes !== undefined && !textList(intent.data_shapes)) throw new TypeError('data_shapes must be a list of text');
  if (intent.tone !== undefined && !Object.hasOwn(TONES, intent.tone)) throw new TypeError(`Unknown tone ${intent.tone}`);
  if (intent.density !== undefined && !['compact', 'comfortable', 'spacious'].includes(intent.density)) throw new TypeError('Unknown density');
  if (intent.audience !== undefined && (typeof intent.audience !== 'string' || intent.audience.length > 200)) throw new TypeError('audience must be short text');
  if (intent.constraints !== undefined && !textList(intent.constraints)) throw new TypeError('constraints must be a list of text');
}

function clarify(intent, catalog) {
  const questions = [];
  if (intent.profile === undefined) questions.push({ id: 'profile', question: 'Is this an operations portal screen, a dashboard or a public website page?', options: [...TEMPLATE_PROFILES] });
  // A known profile narrows the job question to the jobs its templates support.
  const jobs = intent.profile === undefined ? [...JOBS] : [...new Set(catalog().templates.filter((t) => t.profile === intent.profile).flatMap((t) => t.jobs))].sort();
  if (!intent.jobs?.length) questions.push({ id: 'jobs', question: 'What is the main job the screen must help people do?', options: jobs });
  return questions;
}

function score(template, intent, packs, order) {
  const jobs = template.jobs.filter((j) => intent.jobs.includes(j)).length;
  if (!jobs) return null;
  let s = jobs * 10;
  // Sample content in the brief's own domain counts most; a declared domain without that content counts less.
  const packDomain = Boolean(intent.domain) && packs.some((p) => p.domain === intent.domain && p.screens.some((sc) => sc.template === template.id));
  if (packDomain) s += 4;
  else if (intent.domain && template.domains.includes(intent.domain)) s += 2;
  else if (template.domains.includes('generic')) s += 1;
  s += (intent.data_shapes ?? []).filter((d) => template.data_shapes.includes(d)).length * 3;
  if (intent.tone && template.style_tags.includes(intent.tone)) s += 2;
  const audienceFit = AUDIENCE_FAMILIES.some(([re, families]) => re.test(intent.audience ?? '') && families.includes(template.layout_family));
  if (audienceFit) s += 3;
  const named = STYLE_WORDS.filter(([tag, re]) => template.style_tags.includes(tag) && re.test(briefText(intent))).map(([tag]) => tag);
  if (named.length) s += 2;
  const singleAction = SINGLE_ACTION.test(briefText(intent)) && SINGLE_ACTION_FAMILIES.includes(template.layout_family);
  if (singleAction) s += 2;
  const narrowRisk = PHONE.test(briefText(intent)) && WIDE_FAMILIES.includes(template.layout_family);
  if (narrowRisk) s -= 3;
  if (template.legacy_pattern) s -= 1;
  return { template, score: s, jobs, packDomain, audienceFit, named, singleAction, narrowRisk, order };
}

function primaryTheme(intent, catalog) {
  const id = intent.density === 'compact' && intent.profile !== 'web' ? 'data-dense' : (intent.tone ? TONES[intent.tone] : DEFAULT_THEME_BY_PROFILE[intent.profile]);
  const base = loadThemeV2(id, { catalog });
  if (!intent.brand) return { ref: { id }, theme: base, adjustments: [] };
  const { theme, adjustments } = deriveTheme(intent.brand, { base });
  return { ref: { inline: theme }, theme, adjustments };
}

function contentFor(template, variant, packs, intent) {
  const screens = packs.flatMap((p) => p.screens.map((s) => ({ ...s, domain: p.domain, pack: p.id })))
    .filter((s) => s.template === template.id && s.variant === variant.id)
    .sort((a, b) => Number(b.domain === intent.domain) - Number(a.domain === intent.domain) || a.pack.localeCompare(b.pack) || a.id.localeCompare(b.id));
  if (screens.length) return { content: screens[0].content, labels: screens[0].labels, source: `${screens[0].pack}#${screens[0].id}`, domain: screens[0].domain };
  return template.legacy_pattern ? { content: { pattern: {} }, source: 'legacy defaults', domain: null } : null;
}

// The variants of a template that have sample content, those in the brief's domain first.
function variantsWithContent(template, packs, intent) {
  return template.variants.map((variant) => ({ variant, content: contentFor(template, variant, packs, intent) })).filter((v) => v.content)
    .sort((a, b) => Number(b.content.domain === intent.domain) - Number(a.content.domain === intent.domain));
}

function design(template, variant, themeRef, mode, content, labels, switchThemes) {
  return {
    schema_version: 1, kind: 'sdcorejs-design', template: { id: template.id, variant: variant.id }, theme: themeRef, mode,
    switch_themes: switchThemes, overrides: { tokens: {} }, content, state: { base: 'data', modifiers: [] },
    viewport: 'desktop', locale: 'en', labels: { ...labels }, library_revision: libraryRevision(),
  };
}

/**
 * @param {object} intent {profile, jobs[], domain?, data_shapes?, audience?, tone?, density?, brand?, constraints?}
 * @returns {{status:'options', options, recommendation} | {status:'needs-clarification', questions}}
 */
export function recommendDesignOptions(intent, { limit = 3, catalog, packs } = {}) {
  checkIntent(intent);
  if (!Number.isInteger(limit) || limit < 2 || limit > 3) throw new TypeError('limit must be 2 or 3');
  let loaded = catalog;
  const lazyCatalog = () => (loaded ??= loadCatalogV2());
  const questions = clarify(intent, lazyCatalog);
  if (questions.length) return { status: 'needs-clarification', questions };
  const cat = lazyCatalog();
  const contentPacks = packs ?? loadContentPacks();
  // Ties go to sample content in the brief's domain, then to the audience's family, then to catalog order.
  const ranked = cat.templates.map((t, i) => (t.profile === intent.profile ? score(t, intent, contentPacks, i) : null)).filter(Boolean)
    .filter(({ template }) => variantsWithContent(template, contentPacks, intent).length)
    .sort((a, b) => b.score - a.score || Number(b.packDomain) - Number(a.packDomain) || Number(b.audienceFit) - Number(a.audienceFit) || a.order - b.order);
  if (!ranked.length) {
    return { status: 'needs-clarification', questions: [{ id: 'jobs', question: `No ${intent.profile} template supports those jobs. Which of these jobs fits best?`, options: [...new Set(cat.templates.filter((t) => t.profile === intent.profile).flatMap((t) => t.jobs))].sort() }] };
  }
  const primary = primaryTheme(intent, cat);
  const picks = [];
  const families = new Set();
  // Earlier pattern templates render generic sample content, so current templates and their arrangements come first.
  const addFamily = (entry) => {
    if (picks.length >= limit || families.has(entry.template.layout_family)) return;
    families.add(entry.template.layout_family);
    picks.push({ ...entry, variant: variantsWithContent(entry.template, contentPacks, intent)[0].variant, themeRef: primary.ref, theme: primary.theme });
  };
  ranked.filter((r) => !r.template.legacy_pattern).forEach(addFamily);
  // With no current template at all, the best earlier pattern leads.
  if (!picks.length) addFamily(ranked[0]);
  // Another arrangement still shares the family. Pair it with a sufficiently
  // different theme, checking all earlier options in that family.
  const distinct = (template, theme) => picks.every((p) =>
    p.template.layout_family !== template.layout_family || themeDistance(p.theme, theme) >= 4);
  for (const pick of [...picks]) {
    for (const { variant } of variantsWithContent(pick.template, contentPacks, intent)) {
      if (picks.length >= limit) break;
      if (picks.some((p) => p.template === pick.template && p.variant === variant)) continue;
      if (pick.template.legacy_pattern) continue;
      for (const id of THEME_LADDER[intent.profile]) {
        const theme = loadThemeV2(id, { catalog: cat });
        if (!distinct(pick.template, theme)) continue;
        picks.push({ ...pick, variant, themeRef: { id }, theme, alternate_variant: true });
        break;
      }
    }
  }
  // A brief without a domain may still compare an earlier pattern's layout; a domain brief never sees its generic content.
  if (!intent.domain) ranked.filter((r) => r.template.legacy_pattern).forEach(addFamily);
  for (const id of THEME_LADDER[intent.profile]) {
    if (picks.length >= limit) break;
    const theme = loadThemeV2(id, { catalog: cat });
    if (distinct(picks[0].template, theme)) {
      picks.push({ ...picks[0], themeRef: { id }, theme, alternate_theme: true, alternate_variant: false });
    }
  }
  if (picks.length < 2) ranked.filter((r) => r.template.legacy_pattern).forEach(addFamily);
  if (picks.length < 2) return { status: 'needs-clarification', questions: [{ id: 'constraints', question: 'Only one distinct direction fits. Can the layout or the visual tone vary?', options: ['layout', 'tone'] }] };
  const themeIds = [...new Set(picks.map((p) => p.themeRef.id).filter(Boolean))];
  const options = picks.map((p, index) => {
    const { variant } = p;
    const { content, source, labels } = contentFor(p.template, variant, contentPacks, intent);
    const mode = preferredMode(p.theme);
    const id = `option-${index + 1}`;
    const notes = VARIANT_NOTES[`${p.template.id}/${variant.id}`] ?? TEMPLATE_NOTES[p.template.id] ?? FAMILY_NOTES[p.template.layout_family];
    // A second arrangement of one template names what it adds and leaves out against the first.
    const first = picks.find((o) => o.template === p.template);
    const regionIds = (v) => (v.regions ?? []).map((r) => r.id.replaceAll(/[-_]/g, ' ')).filter((r) => !['appbar', 'nav', 'header', 'footer'].includes(r));
    const adds = p.alternate_variant ? regionIds(variant).filter((r) => !regionIds(first.variant).includes(r)) : [];
    const drops = p.alternate_variant ? regionIds(first.variant).filter((r) => !regionIds(variant).includes(r)) : [];
    const others = picks.filter((o) => o !== p);
    const arrangement = p.template.variants.length > 1 ? `, ${variant.name}` : '';
    const sameAs = `option-${picks.findIndex((o) => o.template === p.template) + 1}`;
    const d = design(p.template, variant, p.themeRef, mode, content, labels, themeIds.filter((t) => t !== p.themeRef.id).slice(0, 4));
    const errors = validateDesignForPreview(d, { catalog: cat });
    if (errors.length) throw new TypeError(`Advisor built an invalid design: ${errors.join('; ')}`);
    return {
      id,
      label: `${p.template.name}${arrangement} - ${p.theme.name}${p.alternate_theme ? ' (same layout, other look)' : ''}`,
      summary: `${p.template.name}${arrangement} (${p.template.layout_family}) in the ${p.theme.name} theme, sample content from ${source}.`,
      pros: [...notes.pros, ...(adds.length ? [`Adds ${adds.join(', ')} compared with ${sameAs}`] : []), `${p.jobs} of ${intent.jobs.length} requested jobs supported`, ...(p.audienceFit ? [`Suits ${intent.audience}`] : []), ...(p.named?.length ? [`Matches the brief's ${p.named.join(', ')} focus`] : []), ...(p.singleAction ? ['Keeps the page to one call to action'] : [])],
      cons: [...notes.cons, ...(drops.length ? [`Leaves out ${drops.join(', ')} shown in ${sameAs}`] : []), ...(p.narrowRisk ? ['The brief targets phones; this layout needs adapting below tablet width'] : []), ...(p.template.legacy_pattern ? ['Uses an earlier pattern renderer without a theme switcher'] : [])],
      best_when: notes.best_when,
      tradeoff: p.alternate_theme ? `Same layout as ${sameAs} with a different visual direction (${p.theme.name}).`
        : p.alternate_variant ? `Same template as ${sameAs}, arranged as ${variant.name}.` : notes.cons[0],
      distinctness: others.map((o) => ({ option: `option-${picks.indexOf(o) + 1}`, layout_family_differs: o.template.layout_family !== p.template.layout_family, variant_differs: o.template !== p.template || o.variant !== p.variant, theme_distance: themeDistance(o.theme, p.theme) })),
      score: p.score - (p.alternate_theme || p.alternate_variant ? 1 : 0),
      design: d,
    };
  });
  const best = [...options].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))[0];
  const top = picks[options.indexOf(best)];
  // The reason claims domain content only when the chosen sample really comes from that domain.
  const sample = contentFor(top.template, top.variant, contentPacks, intent);
  const domainNote = intent.domain && sample.domain === intent.domain ? ` with ${intent.domain} sample content` : '';
  const audienceNote = top.audienceFit ? `, suited to ${intent.audience}` : '';
  // A tie is reported as a tie, with the rule that ordered it.
  const tied = options.filter((o) => o !== best && o.score === best.score).map((o) => o.id);
  const rivals = tied.map((id) => picks[options.findIndex((o) => o.id === id)]);
  const tieRule = top.packDomain && rivals.some((r) => !r.packDomain) ? `its sample content is from ${intent.domain}`
    : top.audienceFit && rivals.some((r) => !r.audienceFit) ? `it suits ${intent.audience}` : 'it comes first in the catalog';
  const tieNote = tied.length ? ` It ties with ${tied.join(' and ')} on fit; it is listed first because ${tieRule}.` : '';
  return {
    status: 'options',
    options,
    recommendation: { option_id: best.id, reason: `${tied.length ? 'Fit' : 'Best fit'} for ${top.jobs} of ${intent.jobs.length} requested jobs${domainNote} on ${article(top.template.layout_family)} ${top.template.layout_family} layout${audienceNote}.${tieNote}` },
    ...(primary.adjustments.length ? { brand_adjustments: primary.adjustments } : {}),
  };
}

/** Screen v2 comparison with live `design` previews (PC-012); thumbnails are per-option fallbacks. */
export function toComparisonScreen(result, { screen_id = 'design-direction', question = 'Which design direction should we take?' } = {}) {
  if (result?.status !== 'options') throw new TypeError('toComparisonScreen needs advisor options');
  return {
    schema_version: 2,
    screen_id,
    type: 'comparison',
    question,
    criteria: ['Fit for the main jobs', 'Readability of the data', 'Visual direction'],
    options: result.options.map((o) => ({
      id: o.id, label: o.label, summary: o.summary, pros: o.pros, cons: o.cons, best_when: o.best_when, tradeoff: o.tradeoff,
      distinctness: o.distinctness.map((d) => `${d.option}: ${d.layout_family_differs ? 'different layout' : d.variant_differs ? 'different arrangement' : 'same layout'}, theme distance ${d.theme_distance}`).join('; '),
      preview_asset: `${o.id}.png`, preview: { kind: 'design', design: o.design },
    })),
    recommendation: result.recommendation.option_id,
    fallback_prompt: `Reply with ${result.options.map((o, i) => i + 1).join(', ')} or describe the change you want.`,
  };
}
