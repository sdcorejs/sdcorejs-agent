# Visual pattern library

Use this library after a visual comparison is useful and requested or accepted.
It supplies original, editable HTML compositions adapted from pinned references,
not production Angular components or copied application behavior. Load
`catalog.json` first, then only selected records, not every upstream source.
For thumbnail galleries and native in-chat image delivery, follow
[thumbnails.md](thumbnails.md). The shipped images cover every default variant;
custom project content requires an exact matching capture or full HTML fallback.

## From brief to preview

1. Read the actual task, surrounding UI, installed Core version, tokens and
   constraints. Clarify a business blocker that could change the options first.
   Preserve fixed designs, approved directions and scoped visual declines.
2. Map the task: queue → `process-queue`; list → `browse-records`; inspection →
   `inspect-record`; editing → `edit-record`; dependent steps → `complete-steps`;
   hierarchy browsing → `browse-hierarchy`; explicitly requested hierarchy
   selection → `select-hierarchy`. Website jobs are `promote-product`,
   `promote-service`, `compare-plans`, and `present-work`. Expanded operational
   jobs are `monitor-overview`, `track-work`, `configure-preferences`,
   `browse-files`, `read-conversation` and `review-content`. Additional website
   jobs are `read-documentation`, `browse-catalog`, `contact-team` and `find-answers`.
3. Run `selectPatterns` with surface, job and known data shape. An unknown job
   returns `no-match`; do not force it into a template. Read applicability and
   avoid conditions. A wizard needs confirmed sequencing; a permission matrix
   never creates a permission requirement. Keep 2–3 viable alternatives using
   the same brief, content, theme and viewport. Compare spatial/interaction
   trade-offs, not accent colors.
4. A direct HTML/mockup request already establishes visual intent. Otherwise
   follow the visual-offer policy before generation. Choose a supported surface;
   static output needs no server. Reuse only consent scoped to the relevant
   artifact/runtime/browser action; preserve declines across skill handoffs.
5. Use `createPatternPreview`, a schema-v2 screen and the shared static/live
   renderer. One fixed layout uses `renderPatternDocument`; do not invent a
   second option. Localize the complete screen, all content and `PREVIEW_LABELS`,
   and supply the companion `messages` bundle for non-English output.
6. Deliver usable HTML, choices and concrete trade-offs. If HTML is unavailable,
   provide numbered Markdown and say no visual preview was delivered. A filename
   or metadata alone is not a preview.
7. Confirm feedback in conversation. Normalize copied responses with
   `formatCopiedResponse`, then call `createVisualSelection` against the current
   screen. Changed content or library revision invalidates old feedback. Live
   events retain session/revision checks; the integration owner constructs the
   response from that current published screen before binding it. A choice is
   `design-feedback-only`, never spec/plan approval.

## Design templates, themes and handoff

The v2 catalog (`catalog/*.json`, read with `loadCatalogV2`) keeps four layers
apart so each can change alone:

- **Template**: a job-shaped screen for one profile (`ops`, `dashboard` or
  `web`) with declared domains and states, such as `op-approval-inbox`,
  `dash-sales` or `web-page-saas`. The 22 legacy patterns appear as templates
  marked `legacy_pattern` and keep rendering unchanged.
- **Layout variant**: a spatial arrangement of one template, such as `split`
  or `focused`. Variants compare structure, never colour.
- **Block**: a reusable region (`blk-op-*`, `blk-dash-*`, `blk-web-*`) that
  renders validated content into a variant's regions.
- **Theme**: tokens only (`themes/v2/*.json`): colour, type, spacing, radius,
  elevation, density and declared expressiveness. A theme never moves a region.

Content packs (`content-packs/**`, read with `loadContentPacks`) give every
template realistic sample content: CRM, ERP, HRM, Sales and Inventory for ops,
and one pack per dashboard and landing type. A record keeps one identity across
the screens of its pack. Packs are illustrative data, never business facts.

State model: exactly one base state (`data`, `loading`, `empty`,
`no-results`, `error` or `permission-denied`) plus modifiers that apply on
`data` only (`stale`, `read-only`, `bulk-select`, `validation`, `saving`,
`conflict`). A template declares the states it supports; previews and the
handoff `states.json` list exactly those.

From brief to handoff:

1. **Brief.** Record profile, jobs, domain, audience, brand inputs and
   constraints. Ask about a blocker before generating options.
2. **Options.** `recommendDesignOptions(intent)` in `advisor.mjs` returns two or
   three options that differ in layout family or by a theme distance of at least
   four, each with pros, cons, trade-off and a recommendation, or clarifying
   questions when the brief is too thin. `toComparisonScreen` turns the result
   into a companion comparison screen; a choice stays design feedback.
3. **Theme swap.** `designForScreen(screen, { theme_id })` renders the same layout
   and data under another theme, and the gallery compares three themes on one
   layout per profile. Profile defaults are `DEFAULT_THEME_BY_PROFILE`: ops
   `enterprise`, dashboard `data-dense`, web `modern-saas`.
4. **Brand.** `deriveTheme(brand)` in `brand-tokens.mjs` builds a theme from a
   brand colour, fonts, radius and density; `importTokens` reads CSS variables
   or W3C DTCG tokens. Every contrast adjustment is reported with its reason.
5. **Handoff.** `buildHandoffPackage(design, { target })` in `handoff-package.mjs`
   returns six editable files: `preview.html`, `design.json`, `tokens.json`
   (DTCG), `tokens.css`, `component-map.json` and `states.json`.
   `handoffPackagePaths` places `preview.html` at
   `.sdcorejs/design/wireframes/<feature>/<screen>.html` and the other files in
   `.sdcorejs/design/packages/<feature>/<screen>/`; `packageRefs` binds them to
   the Design handoff. Use its result as `package_refs` in both the handoff
   and `buildDesignArtifactContext`. Include the corresponding HTML path
   in `editable_sources`. Validate each screen separately. Each reference
   includes the file hash and `source_editable_artifact_hash`. With selection
   evidence, validation also rebuilds the package from the selected design.
   Verify the actual bytes against those hashes when reading the files.
   Component targets are `angular_core_ui` and `nextjs`.
   `states.json` carries each state's copy, behaviour notes for the declared
   states only, restricted actions and, where a form saves, `form_outcomes`:
   the sent and failed results the preview does not draw, marked `to-design`.
   `destructive_actions` lists each destructive trigger with its `confirm` or
   `undo` pattern, its consequence text and whether the preview draws the
   confirm step (`drawn`) or leaves it `to-design`.

**Refreshing an older selection.** A library upgrade changes the revision,
including for legacy pattern previews. Keep the original evidence. Rebuild
the screen from its source inputs with the installed library, render it
again and ask the user to confirm the choice against the new comparison.
Use the new screen digest and response with `createVisualSelection`.
Regenerate the HTML, package references and dependent exports from that
choice. Editing a stored revision or hash invalidates the evidence.

Short brand scales preserve the imported steps. CSS aliases any missing
step through eight to the largest supplied value. For non-English previews,
supply labels for the switch and all its choices. A panel can still render
when an incompletely translated switch is omitted.

Browse every design with `node _refs/design/visual-library/compose-preview.mjs
--design-gallery > <authorized-gallery.html>`: profile, domain, job, state, theme and
text filters, a per-card theme switch and the same-data theme comparison. Every
catalog design is scored with the visual craft rubric at 1440, 768 and 390 in
`test/e2e/design-visual-browser.mjs`; landing pages are also scored under each
expressive theme with the `web` profile.

## Executable recipes

Run relative to the installed pack root. Commands print results; the owner
chooses an authorized output location in the consuming project.

```sh
node _refs/design/visual-library/select-patterns.mjs enterprise-portal process-queue sequential
node _refs/design/visual-library/compose-preview.mjs --example queue-context
node _refs/design/visual-library/compose-preview.mjs --input preview-input.json
```

`--input` accepts a complete v2 screen or `createPatternPreview` input; the latter
renders one editable preview. The example CLI emits English teaching fixtures.
For localized comparisons use `renderStaticVisualScreen(screen, {locale, messages})`.
Twelve paired recipes live in `examples/`; their labels are examples, not runtime copy.
Use `dashboard-direction`, `settings-layout`, `file-presentation`, `review-layout`,
`docs-structure` or `catalog-presentation` to compare the expanded layouts.

```js
import { createPatternPreview } from './library.mjs';
import { renderPatternDocument } from './render-pattern.mjs';
const preview = createPatternPreview({
  pattern_id: 'op-split',
  theme_id: 'project',
  token_refs: ['src/styles/tokens.css'],
  tokens: { accent: '#2457a7' },
  content: { title: 'Service requests', primary_action: 'New request' },
});
const html = renderPatternDocument(preview);
```

Replace sample content and tokens with actual project evidence. `project` uses
a neutral illustrative fallback until supplied tokens replace it; it does not
prove the existing design system was inspected. Themes are optional and use
system-font fallbacks, without added assets or dependencies. Keep the generated
HTML in the authorized editable wireframe location and its SHA-256 in the handoff.

The shared renderer supplies a restrained portal workbench and separate website
compositions. It emits the craft fallback scale from `styles.mjs`
(`CRAFT_RENDER_SCALE`, `CRAFT_RENDER_STATUS_TONES`): rem type on a six-size
ramp with display sizes only for a website hero title, a 4px spacing step,
6/8/12px radii, one accent, one primary action per region and flat containers
(see [craft](../uiux/craft.md)). Website defaults use product-oriented illustrative copy. Paired
examples expose user-facing criteria; their internal constraints are not prompt
copy. Pattern comparisons keep the accessible Markdown fallback in an expandable
section. Inspect the rendered desktop and mobile HTML for hierarchy, spacing,
readability and meaningful differences before delivery. Contract tests and
evaluator scores do not establish visual quality.

### Optional semantics, tokens and labels

The input contract grows only through optional fields. Existing previews,
examples and localized bundles stay valid; the renderer never infers meaning
from string content.

| Field | Values | Rule |
|---|---|---|
| `content.column_roles` | `id`, `text`, `number`, `date`, `status`, `person` | one per entry of `columns` |
| `content.status_tones` | exact status label → `neutral`, `info`, `success`, `warning`, `danger` | at most 12 labels, 1–1000 characters |
| `content.navigation_icons` | `inbox`, `overview`, `people`, `reports`, `settings`, `files`, `messages`, `calendar`, `catalog`, `docs` | one per entry of `navigation` |
| `content.navigation_current` | integer index into `navigation` | optional, default `0`; marks the current screen so screens of one app keep one navigation order |
| `metrics[].delta` / `delta_tone` / `period` | text ≤ 40; `positive`, `negative`, `neutral`; text ≤ 120 | `delta_tone` only with `delta` |
| `sections[].body` | text, 1–1000 characters | optional; only `title` is required |
| `tokens.success` / `warning` / `danger` / `info` | `#rrggbb` | replaces that tone's text and dot color |
| `labels.cancel` / `previous` / `results` | text | optional; see below |

- Roles drive rendering: `id` cells use the monospace role; `number` and `date`
  cells and their headers are end-aligned with tabular figures; `status` cells
  render a badge with tone, dot and label. Without `column_roles` cells render
  as plain text. A status column without `status_tones`, or a label missing from
  it, renders the `neutral` tone. A delta renders as a tone chip
  (`positive` → success, `negative` → danger, otherwise neutral) beside the period.
- A section without `body` renders its heading alone, never above an empty
  paragraph. Omit the body when the heading and its fields or values say
  enough; a subtitle under every work-surface heading is filler (UX-CRAFT-06).
- Navigation draws one inline stroke icon per item only when
  `navigation_icons` is supplied; otherwise items carry no icon.
- Status tones use self-contained text/background pairs (each at least 4.5:1)
  that do not depend on the theme. A supplied status token must keep at least
  4.5:1 against its tone background.
- Defaults are annotated per layer (base, website, the pattern's sample
  content). `column_roles` and `status_tones` apply only when both `columns`
  and `rows` come from the same layer; `navigation_icons` only when
  `navigation` does; and the input overrides none of those arrays. Overriding
  `columns` or `rows` without `column_roles` drops the inherited roles and
  tones instead of failing; supply roles for your own columns.
  Paired examples therefore receive identical annotations.
- Optional labels are filled in English only when no `labels` bundle is
  supplied. A supplied bundle without one of them omits the dependent element
  in every locale: `cancel` the form's secondary action, `previous` the table
  pager and `results` the result count, rendered as `<results>: 1–8 / 248`.
- Pricing cards: the second plan card (the first when only one exists) carries
  the single filled action, chosen by position, never by plan text.

Hierarchy previews require `content.hierarchy`: bounded nodes with unique `id`,
`label` and `parent_id` (null for roots), columns with unique `id`/`label`, and
`selected` leaf/column identity pairs. Tree and matrix render the same leaves and
columns. Cycles, missing parents, duplicate identities and depth beyond six fail
validation. Supply explicit domain relationships; the renderer never derives a
tree by repeating flat rows under every group.

Board previews require explicit `content.groups`: at most six named groups,
each with at most 24 `{title, body}` items. Empty groups are allowed. The renderer
does not infer status from row order and does not implement drag-to-change state.
Non-English boards require localized groups as well as the normal content and
label bundles. Old non-board payloads may omit groups.

`sample-content.json` provides fictional teaching content for the new families
and page copy for the form, wizard and detail families: a form or wizard names
the record it updates, a detail page the record it shows. Paired comparisons across families
share all record data; only that page copy differs until the brief supplies it.
Replace it with the approved project brief. Settings use explicit
`content.field_groups`: one array of zero-based field indices per section,
covering each field exactly once. Custom fields or sections require their own
mapping; the renderer never guesses membership from array order. Contact actions
only announce a local preview update;
file previews never read or upload files, and conversation previews never send.

## Coverage and boundaries

The legacy pattern set has 22 families, 42 spatial variants, six optional
themes and 12 paired comparisons. The v2 catalog adds 27 templates, 47 variants,
50 blocks, 23 content packs and nine v2 themes. Themes and recommendation
records are not additional templates.

Fourteen operational families: list, tree, split, detail, form, wizard, drawer,
hierarchy selection, dashboard, board, settings, files, messages and review.
Eight website families: product, service, pricing, editorial, docs, catalog,
contact and FAQ. Shared blocks cover headers/actions, related records, tabs/steps
and states. The Portal shell is a wrapper, not another family. Previews expose
desktop/tablet/mobile widths and data/loading/empty/no-results/error/unavailable
states. Data regions show only with data; a search toolbar stays in every other
state and hides only when the role cannot see the records (unavailable). The
page subtitle describes the loaded content, so it shows only with data and with
no search results; loading, empty, error and unavailable hide it. Local
interactions do not implement business records, navigation, authorization or a
backend.

`pattern.schema.json` describes records; `preview.schema.json` describes closed
render inputs. Executable validation also resolves IDs, source references, row
widths and the current library digest. Text is escaped; arbitrary HTML, scripts,
CSS URLs and token values are rejected. One fixed CSP-hashed script supplies
interaction. No remote fonts, images, iframe or fetch is used. Verify keyboard,
contrast, localization, 200% text zoom, reduced motion and narrow layouts again
against the final consuming interface.

## Provenance and handoff

`sources.json` pins repository, commit, path, SHA-256, license and adaptation
notice; `licenses/` retains full upstream notices. Core and Portal are primary
business-pattern sources. Meta Astryx supplies additional page-structure
references under MIT. Its React/StyleX components are not dependencies, and its
`isReady: false` messaging/review templates are explicitly marked in `sources.json`;
their spatial ideas do not establish production readiness or Angular compatibility.
UI UX Pro Max supplies recommendation data rather
than complete HTML templates; Theme Factory supplies adapted palettes. Rendered
compositions are newly authored. No font/image binaries ship. Recheck cached
source bytes with authoring-only `authoring/tools/prepare-design-sources.mjs
--cache-dir <cache>`; files are `<source-id>.txt`. Metadata-only exits 2, never
source-verified. Do not execute upstream source during intake.

Core and Portal disagree about quick search with external filters. Follow the
consumer's installed version and conventions; neither example is universal.
Portal's Core 22.3.4 evidence does not verify another version. Mappings remain
candidates until actual exports/source are checked. Core pattern source ships
under `modules/pattern`; missing `published-docs` is not missing implementation.

Angular receives intent, states and verified mappings. Next.js receives structure,
content and tokens, not invented Angular APIs. Preserve artifact ownership and
repository boundaries. Handoff `visual_selection` carries `{screen, response,
result}`; validation recomputes the result and rejects stale/tampered feedback.
Existing approval gates remain authoritative.

Each selected option includes `editable_preview_sha256` for the exact bytes from
`renderPatternDocument(option.preview)`. A final Design handoff must select one
option and use `editable_source.format: html` with
`artifact_hash: sha256:v1:<editable_preview_sha256>`. A different layout or later
HTML edit requires regeneration/rebinding; metadata for the wrong source is
rejected. The owner still verifies the actual file bytes at the declared path.
