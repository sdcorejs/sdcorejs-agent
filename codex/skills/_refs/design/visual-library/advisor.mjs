// Deterministic design advisor (PC-006): a structured brief -> 2-3 distinct options, each a complete
// design.json with pros, cons, best_when, tradeoff and distinctness, plus a scored recommendation.
// No model call (B-004); the result is design feedback only, never an approval (B-005).
import {
  loadCatalogV2, loadContentPacks, loadThemeV2, libraryRevision, validateDesign,
  TEMPLATE_PROFILES, DEFAULT_THEME_BY_PROFILE, DOMAINS, JOBS,
} from './library.mjs';
import { themeDistance } from './tokens.mjs';
import { deriveTheme } from './brand-tokens.mjs';
import { preferredMode } from './render-template.mjs';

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
}

function clarify(intent) {
  const questions = [];
  if (intent.profile === undefined) questions.push({ id: 'profile', question: 'Is this an operations portal screen, a dashboard or a public website page?', options: [...TEMPLATE_PROFILES] });
  if (!intent.jobs?.length) questions.push({ id: 'jobs', question: 'What is the main job the screen must help people do?', options: [...JOBS] });
  return questions;
}

function score(template, intent) {
  const jobs = template.jobs.filter((j) => intent.jobs.includes(j)).length;
  if (!jobs) return null;
  let s = jobs * 10;
  if (intent.domain && template.domains.includes(intent.domain)) s += 4;
  else if (template.domains.includes('generic')) s += 1;
  s += (intent.data_shapes ?? []).filter((d) => template.data_shapes.includes(d)).length * 3;
  if (intent.tone && template.style_tags.includes(intent.tone)) s += 2;
  if (template.legacy_pattern) s -= 1;
  return { template, score: s, jobs };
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
  if (screens.length) return { content: screens[0].content, source: `${screens[0].pack}#${screens[0].id}` };
  return template.legacy_pattern ? { content: { pattern: {} }, source: 'legacy defaults' } : null;
}

function design(template, variant, themeRef, mode, content, switchThemes) {
  return {
    schema_version: 1, kind: 'sdcorejs-design', template: { id: template.id, variant: variant.id }, theme: themeRef, mode,
    switch_themes: switchThemes, overrides: { tokens: {} }, content, state: { base: 'data', modifiers: [] },
    viewport: 'desktop', locale: 'en', labels: {}, library_revision: libraryRevision(),
  };
}

/**
 * @param {object} intent {profile, jobs[], domain?, data_shapes?, audience?, tone?, density?, brand?, constraints?}
 * @returns {{status:'options', options, recommendation} | {status:'needs-clarification', questions}}
 */
export function recommendDesignOptions(intent, { limit = 3, catalog, packs } = {}) {
  checkIntent(intent);
  if (!Number.isInteger(limit) || limit < 2 || limit > 3) throw new TypeError('limit must be 2 or 3');
  const questions = clarify(intent);
  if (questions.length) return { status: 'needs-clarification', questions };
  const cat = catalog ?? loadCatalogV2();
  const contentPacks = packs ?? loadContentPacks();
  const ranked = cat.templates.filter((t) => t.profile === intent.profile).map((t) => score(t, intent)).filter(Boolean)
    .filter(({ template }) => template.variants.some((v) => contentFor(template, v, contentPacks, intent)))
    .sort((a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id));
  if (!ranked.length) {
    return { status: 'needs-clarification', questions: [{ id: 'jobs', question: `No ${intent.profile} template supports those jobs. Which of these jobs fits best?`, options: [...new Set(cat.templates.filter((t) => t.profile === intent.profile).flatMap((t) => t.jobs))].sort() }] };
  }
  const primary = primaryTheme(intent, cat);
  const picks = [];
  const families = new Set();
  for (const entry of ranked) {
    if (picks.length >= limit) break;
    if (families.has(entry.template.layout_family)) continue;
    families.add(entry.template.layout_family);
    picks.push({ ...entry, themeRef: primary.ref, theme: primary.theme });
  }
  for (const id of THEME_LADDER[intent.profile]) {
    if (picks.length >= limit) break;
    const theme = loadThemeV2(id, { catalog: cat });
    if (picks.every((p) => p.template.layout_family !== ranked[0].template.layout_family || themeDistance(p.theme, theme) >= 4)) {
      picks.push({ ...ranked[0], themeRef: { id }, theme, alternate_theme: true });
    }
  }
  if (picks.length < 2) return { status: 'needs-clarification', questions: [{ id: 'constraints', question: 'Only one distinct direction fits. Can the layout or the visual tone vary?', options: ['layout', 'tone'] }] };
  const themeIds = [...new Set(picks.map((p) => p.themeRef.id).filter(Boolean))];
  const options = picks.map((p, index) => {
    const variant = p.template.variants.find((v) => contentFor(p.template, v, contentPacks, intent));
    const { content, source } = contentFor(p.template, variant, contentPacks, intent);
    const mode = preferredMode(p.theme);
    const id = `option-${index + 1}`;
    const notes = FAMILY_NOTES[p.template.layout_family];
    const others = picks.filter((o) => o !== p);
    const d = design(p.template, variant, p.themeRef, mode, content, themeIds.filter((t) => t !== p.themeRef.id).slice(0, 4));
    const errors = validateDesign(d, { catalog: cat });
    if (errors.length) throw new TypeError(`Advisor built an invalid design: ${errors.join('; ')}`);
    return {
      id,
      label: `${p.template.name} - ${p.theme.name}`,
      summary: `${p.template.name} (${p.template.layout_family}) in the ${p.theme.name} theme, sample content from ${source}.`,
      pros: [...notes.pros, `${p.jobs} of ${intent.jobs.length} requested jobs supported`],
      cons: [...notes.cons, ...(p.template.legacy_pattern ? ['Uses an earlier pattern renderer without a theme switcher'] : [])],
      best_when: notes.best_when,
      tradeoff: p.alternate_theme ? `Same layout as option 1 with a different visual direction (${p.theme.name}).` : notes.cons[0],
      distinctness: others.map((o) => ({ option: `option-${picks.indexOf(o) + 1}`, layout_family_differs: o.template.layout_family !== p.template.layout_family, theme_distance: themeDistance(o.theme, p.theme) })),
      score: p.score - (p.alternate_theme ? 1 : 0),
      design: d,
    };
  });
  const best = [...options].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))[0];
  const top = picks[options.indexOf(best)];
  return {
    status: 'options',
    options,
    recommendation: { option_id: best.id, reason: `Best fit for ${top.jobs} of ${intent.jobs.length} jobs${intent.domain && top.template.domains.includes(intent.domain) ? ` with ${intent.domain} content` : ''} on a ${top.template.layout_family} layout.` },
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
      distinctness: o.distinctness.map((d) => `${d.option}: ${d.layout_family_differs ? 'different layout' : 'same layout'}, theme distance ${d.theme_distance}`).join('; '),
      preview_asset: `${o.id}.png`, preview: { kind: 'design', design: o.design },
    })),
    recommendation: result.recommendation.option_id,
    fallback_prompt: `Reply with ${result.options.map((o, i) => i + 1).join(', ')} or describe the change you want.`,
  };
}
