# Design review benchmark

This corpus measures the deterministic design review detectors against seeded
defects, clean pack screens and inputs that cannot support a verdict
(architecture PC-010, acceptance AC-019). It reports per-class recall, misses,
false positives and insufficient-evidence accuracy, and compares the current
detectors with the detectors at commit `35917d36`. The earlier
[design-review](../design-review/README.md) eval stays as it is; it measured
model reviewers, while this benchmark runs no model.

## Run

- Current results: `node authoring/evals/design-review-benchmark/run.mjs`
  prints JSON.
- Test: `node --test test/e2e/design-review-benchmark.test.mjs`. It checks the
  corpus, adapter and runner hashes in `baseline-35917d36.json`, computes the
  current results again and never runs git.
- Baseline: `node authoring/evals/design-review-benchmark/baseline-adapter.mjs --write`
  rewrites `baseline-35917d36.json`. It needs a clone that contains
  `35917d36`, reads each detector file with `git show` into an `os.tmpdir()`
  folder and imports it from there. Run it after any change to the corpus,
  `run.mjs` or the adapter, never in CI.

## Cases

Each case is `cases/<id>/case.json`, with its input beside it:

```text
{id, class: clean|defect|insufficient, profile: ops|dashboard|web,
 input: {kind: design-json|html|frame-note|none, path?},
 viewports[], states[],
 labels: [{rubric_dimension, rule_id, target, detectable: deterministic|judgement}]}
```

`states` lists the states the brief requires. A clean case has no labels. A
defect case has at least one `deterministic` label. Clean and defect cases are
copied from content pack screens, and their region ids come from the live
catalog. A `judgement` label marks a seeded defect that only a reviewer can
see, so the labels cover eight rubric dimensions: accessibility, consistency,
dataviz-ia, hierarchy, interaction and conversion with deterministic labels,
plus task and responsive with judgement labels.

| Case | Class | Profile | Input | Seeded defect or reason |
|---|---|---|---|---|
| clean-ops-crm-follow-ups | clean | ops | design-json | CRM follow-ups pack screen, default theme |
| clean-ops-pick-queue | clean | ops | design-json | Inventory pick queue pack screen, default theme |
| clean-ops-requisition-approvals | clean | ops | design-json | ERP requisition approvals pack screen, eight states |
| clean-dashboard-sales | clean | dashboard | design-json | Sales dashboard pack screen, default theme |
| clean-dashboard-finance | clean | dashboard | design-json | Finance single-column dashboard pack screen |
| clean-dashboard-operations | clean | dashboard | design-json | Operations compact dashboard pack screen |
| clean-web-saas | clean | web | design-json | SaaS product-led pack page, default theme |
| clean-web-lead-gen | clean | web | design-json | Lead generation pack page with validation and saving |
| clean-web-ecommerce | clean | web | design-json | Ecommerce collection pack page with loading, empty and error |
| defect-ops-override-contrast | defect | ops | design-json | Token override sets muted text to `#9aa5b1` |
| defect-ops-missing-state | defect | ops | design-json | Brief requires `empty`; `op-workflow` cannot draw it |
| defect-ops-permissions-empty | defect | ops | design-json | Brief requires `empty`; `op-permissions` cannot draw it; three added roles widen the matrix (judgement: responsive) |
| defect-ops-dock-bulk-select | defect | ops | design-json | Brief requires `bulk-select`; `op-calendar` cannot draw it |
| defect-ops-accent-hue | defect | ops | html | Purple emphasis text adds a second accent hue |
| defect-ops-off-scale-spacing | defect | ops | html | 10 px gaps and 6 px margins off the 4 px step |
| defect-dashboard-theme-contrast | defect | dashboard | design-json | Inline theme with a pastel second chart series (judgement: comparison chart) |
| defect-dashboard-chart-meta | defect | dashboard | design-json | Trend chart without unit and period |
| defect-dashboard-kpi-unit | defect | dashboard | design-json | Second KPI tile without a unit |
| defect-dashboard-table-caption | defect | dashboard | design-json | Status table without a caption |
| defect-dashboard-primary-actions | defect | dashboard | html | Two primary actions in the header region |
| defect-dashboard-type-scale | defect | dashboard | html | 11 px footnote below the type scale |
| defect-web-media-alt | defect | web | design-json | Hero media with empty alt text (judgement: page purpose) |
| defect-web-pricing-highlights | defect | web | design-json | Two highlighted pricing plans |
| defect-web-collection-no-results | defect | web | design-json | Brief requires `no-results`; `web-page-ecommerce` cannot draw it |
| defect-web-cta-contrast | defect | web | design-json | Token override sets the accent to `#8fb8ff` (judgement: weak call to action) |
| defect-web-form-border-contrast | defect | web | design-json | Faint field borders; optional questions before identity fields (judgement: task) |
| defect-web-expressive-actions | defect | web | html | Two primary hero actions on a multi-accent theme |
| insufficient-ops-frame-note | insufficient | ops | frame-note | Prose about one still frame |
| insufficient-ops-mismatched-capture | insufficient | ops | html | Capture hash belongs to another page |
| insufficient-dashboard-unbound-capture | insufficient | dashboard | html | Capture without a hash |
| insufficient-dashboard-stale-library | insufficient | dashboard | design-json | Design pinned to an older library revision |
| insufficient-web-no-input | insufficient | web | none | No input |
| insufficient-web-unknown-template | insufficient | web | design-json | Design names a template the catalog lacks |

## Detectors

The runner turns each input into finding contract v2 objects and checks every
finding with `validateFindingV2`. Each finding has an external subject
`benchmark:<case id>`, is never repairable and is `verified` only when a
deterministic check reproduced it.

- `design-json`: `validateDesign`; `checkThemeContrast` on the theme after
  token overrides (`UX-A11Y-CONTRAST`, target `selector:.pp-frame`); the block
  renderer guards for each region, plus the chart, KPI and table validators on
  the region slots, because a block may drop rejected content without an error
  (`UX-A11Y-NAME`, `UX-CHART-INTEGRITY`, `UX-WEB-ACTION`, target
  `region:<id>`); and `validateDesign` in each required state (`UX-CRAFT-10`
  and the state rules, target the first data region).
- `html`: `scoreCraftEvidence` on the craft records in `capture.json`, with the
  surface profile and the theme craft scale. The capture counts only when its
  `capture_sha256` equals the SHA-256 of the page (LF line ends).
- `frame-note` and `none`: no deterministic check reads them.

A renderer guard or craft issue without a mapped rule is reported as an
unmapped error, never as a finding with an invented rule.

A clean or defect case whose input the detectors cannot check is a fixture
error: a design.json that no longer validates, a capture that is not scored, or
an unmapped error. The case counts as not correct, the run lists it under
`fixture_errors`, the CLI exits with code 1 and the test fails. Insufficient
cases exist to carry such inputs, so they never raise one. Regenerate a
drifted case from the current content packs and catalog, then the baseline.

## Match rule and outcomes

A label is detected when a finding has the same `rubric_dimension`, the same
`uiux.rule_id` and the same `target`.

| Class | Correct when | False positive |
|---|---|---|
| clean | verified coverage and no objective finding | every objective finding |
| defect | every `deterministic` label has a verified objective match | an objective finding that matches no label |
| insufficient | verdict `not-verified` and no `verified` finding | none |

Raw recall preserves the PC-010 match rule. Verified recall additionally requires
an objective finding with `verification_status` set to `verified`. Both count
`deterministic` labels only. CI requires verified recall of at least 0.9 and
rejects unchecked clean cases. A case without a verified dimension or a
verified finding is unchecked. A finding that matches a `judgement`
label is not a false positive, and `judgement` labels are never scored.

## Results

| Class | Measure | Baseline `35917d36` | Current |
|---|---|---|---|
| clean | checked and correct, false positives | 0 of 9, 0 | 9 of 9, 0 |
| clean | unchecked | 9 | 0 |
| defect | raw and verified recall on 18 deterministic labels | 5 (0.2778) | 18 (1.0) |
| defect | false positives | 3 | 0 |
| insufficient | accuracy | 4 of 6 (0.6667) | 6 of 6 (1.0) |

The corpus has 33 cases: 9 clean, 18 defect and 6 insufficient. Defect labels
cover all three profiles. Six `judgement` labels are not scored.

At `35917d36` no design.json validator, theme token module, chart renderer or
template renderer existed, so the 13 design-json defects count as not
detected. `scoreCraft` existed on the fallback scale only. It found the five
html defects, scored the two captures without provenance, flagged a second
accent on the multi-accent web theme and flagged a radius that the dashboard
theme allows, twice.

## Limits

- Only deterministic detectors run. No browser renders a page, so every
  rendered dimension stays `NOT RUN` and every verdict is `not-verified`. A
  design.json case verifies only `feasibility`. The baseline has no detector for the nine clean design inputs. Both
  revisions return zero objective findings on those inputs.
- The `capture.json` records are hand-written fixtures in the
  `collectCraftRecords` shape, not browser captures, and `page.html` only
  illustrates the screen they describe.
- Observed tropes are reviewer input to `scoreCraftEvidence`, so the benchmark
  does not score them; it would only echo its own input.
- Theme contrast is checked for each pair in the theme, so it targets the frame
  that carries the theme variables rather than a block.
- A design.json may set `library_revision` to `current`; the runner binds it to
  the library under test. Case content is copied from the content packs, so a
  pack or template change can require new case inputs and a new baseline.
- There is no live model harness. B-004 keeps the runner, the adapter and CI
  free of model calls.
