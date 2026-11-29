# UI self-review verification

The editor fixture demonstrates the regression in the published 1.1.0 pack. At 470 CSS pixels of usable content width with the sidebar open, both actions can look like “Save”. A browser can still click the accessible name “Save and publish” and receive “Published”. The expected visual result depends on what was actually visible in that build.

| Same browser and click evidence | 1.1.0 readiness | Candidate UI verdict |
| --- | --- | --- |
| Clipped, no capture supplied | PASS | UNVERIFIED |
| Clipped, measured capture | PASS | FAIL |
| Readable, no capture supplied | PASS | UNVERIFIED |
| Readable, measured capture | PASS | PASS |

The two validators receive the same approved legacy row, current revision, fixture, click result and screenshot bytes. A separate unchanged backend control makes a real HTTP request as a viewer, receives 403 and passes in both packages. The candidate accepts the one verified readable result. The other three rows exposed false readiness in 1.1.0. The checked-in browser runner hashes each screenshot and capture record. CI uploads these artifacts under **ui-self-review-evidence**.

## Reproduce

Run the following from the repository root. Supply an installed Playwright module, its Chromium executable and a fresh output directory. The comparison accepts the root of each npm package, such as a clean project’s `node_modules/sdcorejs-agent`. Omitting the candidate path selects this checkout.

```sh
npm run test:e2e:ui-self-review
node authoring/evals/ui-self-review/browser.mjs "$browser_evidence"
node authoring/evals/ui-self-review/browser-compare.mjs "$browser_evidence" "$baseline_package" "$candidate_package"
```

Append `--timing` to the comparison command to time the same four validation inputs in memory. On Node 24.22.1, after 100 warm-up batches, 500 alternating batches took a median of 0.806 ms on 1.1.0 and 0.913 ms on the candidate. Their respective p95s were 1.275 and 1.466 ms. These timings cover the evidence checks for four cases on a shared runner. Starting Chromium and gathering the evidence happen outside that interval.

Set `SDCOREJS_PLAYWRIGHT_MODULE` and `SDCOREJS_CHROMIUM_PATH` for the browser command. To check the project installation itself, point `SDCOREJS_UI_SKILL_ROOT` at its installed `.agents/skills` directory and run `node --test test/e2e/ui-self-review-consumer.test.mjs`. That test follows public skill references and executes the packaged validator for direct and approved Angular Core, Next.js and generic/plain Angular work. An independently routed source audit checks the installed Core components and services.

## Coverage

| Area | What the test observes |
| --- | --- |
| Actions, hierarchy and context | Visible text bounds, group membership, correct sidebar width, active state, signed-out or inaccessible routes, decorative changes and accepted handoff comparison |
| Plausible data | Typical and boundary rows, identifiers distinguishable only by a valid suffix, wrapped errors, last reachable action, zero and false values, empty collection, filtered-empty, loading and recovery |
| Core UI | Published current and legacy Angular packages, actual provider and wrapper calls, confirm/cancel, a justified version-specific alternative and a plain Angular control |
| CSS and spacing | Active utilities, duplicate declarations, scope on a second route, nested padding and margin plus gap, the intended compact density and sensible line wrapping |
| Delivery | Current code/config/environment, capture content hash and measurements, accepted targets, stale or contradictory observations, evidence redaction and ticket readback |

On Chromium 141 and 159 the browser suite matched all 42 usability verdicts and both handoff verdicts. Each run produced 43 captures and verified 86 screenshot/observation files. The Angular suite matched all 22 source verdicts and measured eight layouts on both Chromium 141 and 155. Details are in the [Angular fixture results](core-README.md).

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

## Live implementation-agent results

All 30 matched sessions were scored on the same local text-only Qwen3-4B-Instruct model. On the nine substantial UI tasks per arm, agent-initiated primary-route visits increased from 3 to 4, while incorrect completion claims increased from 6 to 8. Neither arm completed an observed fix, successful focused retest and same-state reopen. The candidate missed the planned zero-false-completion criterion for autonomous delivery. The installed evidence gate held the seeded failures open when invoked. [Per-task results, costs and blind screenshots](agent-method.md#observed-results) · [Full scored receipts](agent-results.json)

## Instruction load

The following counts model whole-file Codex reads from the installed packs with js-tiktoken 1.0.21 and o200k_base. Model output, project files and tool responses are outside the counted input.

| Modeled read | 1.1.0 | Candidate | Change |
| --- | ---: | ---: | ---: |
| Session bootstrap | 2,298 | 2,298 | 0 |
| Direct backend | 3,727 | 3,763 | +36 |
| Governed backend | 36,844 | 37,562 | +718 |
| Direct Next.js UI | 5,962 | 7,052 | +1,090 |
| Direct Angular Core UI | 9,251 | 10,308 | +1,057 |
| Direct generic UI | 8,548 | 9,642 | +1,094 |
| Governed UI with the full evidence schema | 41,665 | 45,091 | +3,426 |
| Requested handoff capture | 36,468 | 38,701 | +2,233 |

The short hooks route affected UI work to one shared rule. Browser capture and source-audit field details load at evidence collection. The receipt lists the exact 23 files, content digests and scenario groupings. [Measurement and input hashes](source-tokens.json) · [Replay script](source-tokens.mjs)

## Independent skill evaluation

NVIDIA SkillEvaluator 0.9.0 returned identical quality scores for all 25 public skills on 1.1.0 and the candidate (mean 87.744/100). For nine affected packaged skills, the keyless Tier 1 gate passed one on each arm. Eight retained the existing author-metadata finding. One existing referenced-artifact scan was partial. Independent review found no new high or critical findings. The targeted Angular Tier 2 semantic run passed. The separate NVIDIA Tier 3 paired trial returned zero scorable results after both local actors reached their 900-second limit. The live browser-agent matrix has its own runner and scoring. [Independent review and source hashes](independent-review.json)
