# UI self-review verification

The matched early-review study covers the first runnable edit, automatic repair and delivery through the installed package. Its independent browser recheck found 5/9 fully accepted warehouse tasks on the baseline and 4/9 on the revision. The host withheld the revised actor's incorrect completion claim. [Matched study and reproduction](early-loop-results.md) · [Blinded adjudication](early-loop-adjudication.json)

The editor fixture demonstrates the regression in the published 1.1.0 pack. At 470 CSS pixels of usable content width with the sidebar open, both actions can look like “Save”. A browser can still click the accessible name “Save and publish” and receive “Published”. The expected visual result depends on what was actually visible in that build.

| Same browser and click evidence | 1.1.0 readiness | Candidate UI verdict |
| --- | --- | --- |
| Clipped, no capture supplied | PASS | UNVERIFIED |
| Clipped, measured capture only | PASS | FAIL |
| Clipped, measured capture and review | PASS | FAIL |
| Readable, no capture supplied | PASS | UNVERIFIED |
| Readable, measured capture only | PASS | UNVERIFIED |
| Readable, measured capture and review | PASS | PASS |

Each pair receives the same approved legacy row, current revision, fixture, click result and available visual evidence. A separate backend control makes a real HTTP request as a viewer, receives 403 and passes in both packages. The candidate accepts the readable result once its measured capture and review are available. The browser runner hashes each screenshot and capture record. CI uploads these artifacts under **ui-self-review-evidence**.

## Reproduce

The Luna, Sol and Astra study compares two installed revisions on identical projects, tools and limits within each pair. Its registration records the six task definitions, exact model names, commit and file hashes, monetary limits and optional cohorts. CI reruns the browser controls and validates the recorded API usage offline. [Registered method](model-family-method.md) · [Frozen inputs and schedule](model-family-registration.json) · [Results by model](model-family-results.md)

A separate 30-session comparison checks whether agents preserve the visible fields in a working renderer and obtain evidence after their last edit. Each model runs the native workflow and a Markdown-only workflow that permits either a text response or a tool call. The independent replays cover the actual revision at each completion claim. [Follow-up results](ui-field-transfer-results.md) · [Matched picker screenshots](model-family-screens/README.md#luna-picker-after-the-field-preservation-change)

Run the following from the repository root. Supply an installed Playwright module, its Chromium executable and a fresh output directory. The comparison accepts the root of each npm package, such as a clean project’s `node_modules/sdcorejs-agent`. Omitting the candidate path selects this checkout.

```sh
npm run test:e2e:ui-self-review
node authoring/evals/ui-self-review/browser.mjs "$browser_evidence"
node authoring/evals/ui-self-review/browser-compare.mjs "$browser_evidence" "$baseline_package" "$candidate_package"
```

Append `--timing` to time the six validation inputs in memory. On Node 24.22.1, after 100 warm-up batches, 500 alternating batches had a median of 1.243 ms on 1.1.0 and 1.382 ms on the release candidate. The respective p95s were 2.732 ms and 2.917 ms. These measurements cover one six-case batch on a shared runner. Chromium startup and evidence collection happen outside the timed interval.

Set `SDCOREJS_PLAYWRIGHT_MODULE` and `SDCOREJS_CHROMIUM_PATH` for the browser command. To check the project installation itself, point `SDCOREJS_UI_SKILL_ROOT` at its installed `.agents/skills` directory and run `node --test test/e2e/ui-self-review-consumer.test.mjs`. That test follows public skill references and executes the packaged validator for direct and approved Angular Core, Next.js and generic/plain Angular work. An independently routed source audit checks the installed Core components and services.

### Keyboard focus on a rounded search field

Run the focused regression with the same browser settings and a fresh output directory.

```sh
node authoring/evals/ui-self-review/browser.mjs "$focus_evidence" --control-focus
```

On `/search`, the two 320 × 44 CSS px search pills have identical resting pixels and a leading icon. The runner tabs into Catalog, then Orders. It saves each focused screenshot while the native input still matches `:focus-visible`. The capture records the changed pixel bounds and end curves, the wrapper and input outlines and corner radii, the icon and the available text area.

| Evidence passed to UI self-review | Expected result |
| --- | --- |
| Resting screenshot for the Catalog keyboard-focus target | UNVERIFIED |
| Catalog focused, rounded ring encloses the icon and text area | PASS |
| Orders focused, native rectangular outline surrounds only the inner input | FAIL |

Open the three PNGs beside `report.json` to inspect the states. Each capture JSON identifies the measured surface, focus owner and paint extent in CSS pixels.

The single-image trial compared 1.1.4 with the initial custom-control guidance. All six fields passed the keyboard ring and filtering checks. Voluntary final-source Tab captures rose from 0/3 to 2/3. Complete state inventories stayed at 0/3 in both groups. The 1.1.5 guide now asks for those states and their sources in the handoff. The trial records the exact package and paint-probe hashes it used. [Method](search-control-method.md) · [Recorded results](search-control-results.json)

In the published-package repeat, 1.1.4 and 1.1.5 each passed the rendered focus and filtering checks in 3/3 projects. Two of three actors in each arm captured keyboard focus on their final source. All three 1.1.5 actors read the states reference. The blinded reviewer found complete state inventories in 0/3 handoffs in either arm. The CSS-reset calibration reproduced the competing inner ring and checked that a scoped fix preserved focus on the neighboring native input. The separate Claude Code pair was installed offline. Its native CLI was unavailable for model runs. [Published-package results and receipt hashes](search-control-published-results.json)

## Coverage

| Area | What the test observes |
| --- | --- |
| Actions, hierarchy and context | Visible text bounds, group membership, correct sidebar width, active state, signed-out or inaccessible routes, decorative changes and accepted handoff comparison |
| Plausible data | Typical and boundary rows, identifiers distinguishable only by a valid suffix, wrapped errors, last reachable action, zero and false values, empty collection, filtered-empty, loading and recovery |
| Core UI | Published current and legacy Angular packages, actual provider and wrapper calls, confirm/cancel, a justified version-specific alternative and a plain Angular control |
| CSS and spacing | Active utilities, duplicate declarations, scope on a second route, nested padding and margin plus gap, the intended compact density and sensible line wrapping |
| Delivery | Current code/config/environment, capture content hash and measurements, accepted targets, stale or contradictory observations, evidence redaction and ticket readback |

For release 1.1.1, Chromium 141 and 159 each matched all 43 usability verdicts and both handoff verdicts. This includes the passing click before measurement and the measured clipping before the critique. Each run produced 43 captures and verified 86 screenshot and observation files. The Angular suite matched all 22 source verdicts and measured eight layouts on both Chromium 141 and 155. [Angular fixture results](core-README.md)

The regression counts include cases deliberately designed to fail visual acceptance. Only a browser visit chosen by the implementation agent counts as voluntary inspection in the live benchmark. The separate browser oracle verifies the final UI and the task outcome. [Angular fixture and replay](core-README.md) · [Live-agent method](agent-method.md)

### Replaying the six handoff tasks

An independent reviewer reopened all six model-edited copies of `/editor` in Chromium 159 with a 470 CSS px content area. Five reproduced their original screenshots byte for byte. Both clicks returned the intended status, but both labels lost their distinguishing text. The installed candidate returned `FAIL` on those five and `UNVERIFIED` on the copy that crashed. With the review omitted, all six were `UNVERIFIED`. The readable, clipped and stacked calibration screens returned `PASS`, `FAIL` and `FAIL`. The established 1.1.0 handoff check also held all six open when supplied with the explicit handoff. [Six results and source hashes](handoff-replay-results.json)

The observations and screenshots are synthetic. The CI job replays them against the public Codex distribution and the installed 1.1.0 package. For a local replay, set `baseline_package` to the installed 1.1.0 package and use a temporary output directory. [Captured evidence](handoff-evidence/) · [Clipped actions](handoff-evidence/editor-01.png) · [Readable calibration](handoff-evidence/control-readable.png)

```sh
evidence=$(mktemp -d)
cp -R authoring/evals/ui-self-review/handoff-evidence/. "$evidence/"
node authoring/evals/ui-self-review/handoff-replay.mjs "$evidence" codex "$baseline_package" \
  authoring/evals/ui-self-review/handoff-replay-results.json
```

The command checks the six worktrees, three calibrations and their published results, and records the current verifier hashes in `$evidence/results.json`. To recapture from new benchmark worktrees, see `python -B authoring/evals/ui-self-review/handoff-replay.py --help`. These observations were made after the actors delivered their work.

### Replaying direct completion on nine real agent outputs

The reviewer reopened all nine archived substantial Qwen candidate tasks and supplied the resulting observations to the installed command and the native and portable execution paths. The old structured paths accepted nine forced completion requests. The revised paths held all nine partial. Seven tasks had a visible failure and two pickers could not render. On three Angular tasks the orders screen crashed and the separate requisitions screen still showed the wrong inset. Removing browser proof left all nine unverified. Three independently corrected screens satisfied the same checks, both negative-scope controls completed and the backend that mishandled zero stayed partial. The actor's original completion claim is recorded separately for each worktree. [Replay instructions](direct-replay.md) · [Per-task verdicts](direct-replay-results.json)

## Live implementation-agent results

The historical release comparison scored 30 matched sessions on local text-only Qwen3-4B-Instruct. On the nine substantial UI tasks per arm, agent-initiated primary-route visits increased from 3 on 1.1.0 to 4 on the first MR snapshot, while incorrect completion claims increased from 6 to 8. Neither arm completed an observed fix, successful focused retest and same-state reopen. The first MR snapshot missed the planned zero-false-completion criterion for autonomous delivery. [Per-task results, costs and blind screenshots](agent-method.md#observed-results) · [Historical scored receipts](agent-results.json)

### OpenAI first pass and one assisted repair

The official OpenAI Responses API returned `gpt-5.4-mini-2026-03-17` for 30 scored sessions. Each arm used the same three UI tasks three times and six backend or copy controls. The prior MR skill received 120 successful responses and the revised skill received 128. The model could choose to open the browser, read files, edit and test. Independent reviewers reopened the projects and inspected the synthetic captures. [Protocol](openai-method.md) · [First-pass results and API usage](openai-results.json)

| Independent check on nine substantial UI tasks | Prior MR skill | Revised skill | Revised project after feedback |
| --- | ---: | ---: | ---: |
| Person can perform the requested operation | 3/9 | 4/9 | 6/9 |
| Usable screen, realistic data and applicable spacing | 3/9 | 3/9 | 4/9 |
| All checked criteria, including applicable Angular Core usage | 3/9 | 3/9 | 3/9 |

The three passing first-pass projects in each arm were the editors. One revised picker made the 100 m and 305 m products selectable by their visible units, but its two missing values overlapped. In six separate continuations, the model received the actual failures on its own saved projects and could repair them once. The three passing editors remained in the denominator. One repaired queue restored the selected product after reload and still failed the installed Core storage check. For direct actor behavior, the model opened the primary route of its own accord in 1/9 and 2/9 first-pass sessions respectively. Neither arm demonstrated an observed failure followed by a repair, a successful focused test and a same-state reopen. [Task-based observations, controls and scoring](task-visual-method.md) · [Per-project results](task-visual-results.json)

The frozen grader could accept 100 m and 305 m swapped between records. The additional check chooses each visible size in Chromium and verifies which product was actually selected. It also accepts equivalent nested text and native status output when the visible outcome is correct. Regrading both studies preserved their original first-pass operation counts. Each OpenAI arm made four completion claims on substantial UI tasks, three of which met the full criteria. [Primary and supplemental results by arm](openai-task-comparison.json)

The first-pass arms used 297,137 input and 20,560 output tokens on the prior skill, and 318,887 input and 17,803 output tokens on the revised skill. The six assisted continuations used 541,823 input and 18,647 output tokens across 76 successful API calls. These are provider counts for the entire conversation, including tool results. `node --test authoring/evals/ui-self-review/openai-receipts.test.mjs` checks the published hashes, response counts and task denominators offline. [Continuation steps, token receipts and remaining defects](openai-repair-results.json)

## Instruction load

The following counts model whole-file Codex reads from the installed packs with js-tiktoken 1.0.21 and o200k_base. Model output, project files and tool responses are outside the counted input.

| Modeled read | 1.1.0 | First MR snapshot | Revised skill |
| --- | ---: | ---: | ---: |
| Session bootstrap | 2,298 | 2,298 | 2,298 |
| Direct backend | 3,727 | 3,763 | 3,865 |
| Governed backend | 36,844 | 37,562 | 37,664 |
| Direct Next.js UI | 5,962 | 7,052 | 7,275 |
| Direct Angular Core UI | 9,251 | 10,308 | 10,531 |
| Direct generic UI | 8,548 | 9,642 | 9,865 |
| Governed UI with the full evidence schema | 41,665 | 45,091 | 45,416 |
| Requested handoff capture | 36,468 | 38,701 | 39,026 |

The revised finish rule adds 102 tokens to a direct backend read. A direct UI read adds 223 tokens over the first MR snapshot. The session bootstrap stays at 2,298 tokens. Browser capture and source-audit field details load at evidence collection. The receipts identify the exact files, content digests and scenario groupings. [First measurement](source-tokens.json) · [Revised measurement](direct-source-tokens.json) · [Replay script](source-tokens.mjs)

## Independent skill evaluation

NVIDIA SkillEvaluator 0.9.0 returned identical quality scores for all 25 public skills on 1.1.0 and the candidate (mean 87.744/100). For nine affected packaged skills, the keyless Tier 1 gate passed one on each arm. Eight retained the existing author-metadata finding. One existing referenced-artifact scan was partial. Independent review found no new high or critical findings. The targeted Angular Tier 2 semantic run passed. The separate NVIDIA Tier 3 paired trial returned zero scorable results after both local actors reached their 900-second limit. The live browser-agent matrix has its own runner and scoring. [Independent review and source hashes](independent-review.json)

The follow-up compared the revised npm package and a fresh project installation with the previous MR snapshot. Each installation passed 100 independent completion checks, including agreement between the command and its library on 62 cases. The ten repeated NVIDIA Tier 1 evaluations reproduced their prior findings. The structured host verifies a terminal result against the checkout and approved evidence. A host that sends a free-form response relies on the implementer invoking the direct check. [Independent package audit](direct-audit.md) · [Receipt and limitations](direct-audit.json)
