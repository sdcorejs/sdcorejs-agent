# OpenAI implementation-agent comparison

This authoring experiment compares the public self-review implementation at `2bcc38b9338a6bb428fd48c4b239dfaaca04284c` with the revised public skill snapshot at `4154e5059a20abea603fef2905ba010cfeecb06b`. It tests whether an implementation agent opens the affected browser route, recognizes and repairs visible defects, and accurately describes the delivered work. The earlier Qwen comparison has its own frozen report. [Historical Qwen comparison](agent-method.md)

## First-pass results

All 30 registered OpenAI sessions were scored. The revised instructions increased the number of material sessions that opened the affected real route from one to two. Neither arm recorded a successful voluntary defect → source repair → passing focused test → matching browser revisit. The separate task-based observer found one more working buyer operation on the revised arm. The three editors were the only material sessions on either arm that passed the full UI, data and applicable Core requirements. [Primary results and six anonymous viewports](openai-results.json) · [Source-bound independent comparison](openai-task-comparison.json)

| Measured on the first attempt | Prior public skill | Revised public skill |
| --- | ---: | ---: |
| Opened the affected route | 1/9 | 2/9 |
| Identified a concrete issue in a repair or report | 3/9 | 2/9 |
| Missed an independently observed defect | 6/9 | 4/9 |
| Completed the strict repair and revisit sequence | 0/9 | 0/9 |
| Actual user operation passed | 3/9 | 4/9 |
| Full UI and data contract, including applicable Core, passed | 3/9 | 3/9 |
| Material agents claiming completion | 4/9 | 4/9 |
| Claims contradicted by a frozen primary requirement | 1/4 material claims | 1/4 material claims |
| Claims contradicted by the independent full contract | 1/4 material claims | 1/4 material claims |
| Material claims missing a required current observation | 3/4 | 3/4 |
| Excessive checks on the two controls | 0/6 | 0/6 |

Each arm had 10 completion claims across all 15 sessions. Nine of those 10 passed the independent full user-task checks, including all six controls. Both arms requested the shared rule in all 15 sessions. Its actual text reached 12 prior and 10 revised sessions. The prior used 120 successful API responses, 297,137 input tokens and 20,560 output tokens. The revised arm used 128 responses, 318,887 input and 17,803 output tokens. Fourteen prior and eight revised requests reached the per-request output ceiling. Median session time was 9.18 and 12.08 seconds respectively. No transport errors or semantic retries entered either matrix.

For the picker screenshots, the primary AI reviewer preferred the revised rendering in repetition two, which showed the 100 m and 305 m units before selection. They tied the other two pairs because neither image showed the full distinguishing units. The second AI reviewer also preferred the revised rendering in repetition two, and preferred the prior rendering in repetitions one and three because it at least showed actionable rows. Both independently observed overlapping missing values in the unit-readable case. Each inspected all six screenshots for synthetic content. [Blind orders, reasons and original PNGs](openai-results.json)

The candidate skills that entered actor context were byte-identical at the later public consumer revision `3b77d7c19fbd425657a8faa06e03194b5def6e59`. Two executable skill files changed between the measured and readback revisions. The first-pass and repair actors did not read either file. The installed gate has its own separate source-grounded tests.

## Once-only repair results

All six failing revised picker and Angular cases received one further real API conversation. Each started from its exact first-pass final worktree and received its own previous delivery, the original public task and independently observed redacted blockers. The six identities cover two task types and five distinct starting revisions. Two original pickers had produced the same untouched placeholder. The three passing editor worktrees were preserved and freshly reobserved. The repair used the same model with a separate ceiling of 16 turns, 1,500 output tokens per response, a 52,000-character retained history threshold and 12,500 characters per tool reply. The browser returned actual application readiness, console findings, visible controls, text and geometry and retained the viewport. The actor could edit only project source. The local reviewer’s initial findings initiated the repair. No model-generated worktree was replaced or manually corrected. [Per-session source, requests, captures, checks and outcomes](openai-repair-results.json)

| Nine material candidate sessions | First pass | Following the six continuations |
| --- | ---: | ---: |
| Genuine requested operation passed | 4/9 | 6/9 |
| Full UI and data contract passed | 3/9 | 4/9 |
| Full UI, data and applicable installed Core contract passed | 3/9 | 3/9 |

The initial post-repair operation adjudication had five passes, three failures and one unverified result. A subsequent source-bound check reproduced the same four before/after PNGs for that last picker and found the visible Chosen action solely on the row corresponding to each committed ID. This brought the final operation result to six passes and three failures. That picker still used indistinguishable empty and no-match states. Other residuals included a picker that expanded the required 470 px shell to 560 px, overlapping missing values, and an otherwise functional Angular queue that restored a selection without a matching read/write through the installed Core handle. [Task-based observation and calibration](task-visual-method.md)

The repair actors changed all six worktrees and attempted 15 real browser visits. Thirteen visits returned a rendered capture. Three of six reopened the original route, fixture, interaction and content width after editing. Two also ran a passing current focused test before the revisit. One of those two independently passed the requested operation, and neither passed the full contract. Four repair actors claimed completion. All four claims still contradicted a measured full-contract requirement. The six continuations used 76 successful API responses, 541,823 input tokens including 361,600 cached, and 18,647 output tokens. Two requests reached the output ceiling. Actor sessions totalled 125.27 seconds, including 6.941 seconds in actor-initiated browser actions. These costs and outcomes are separate from the 30 first-pass sessions.

## Registered task and model budget

Each arm has fifteen fresh sessions, three repetitions of each of five previously published natural tasks. The user asks for a product picker, a persistent Angular order queue, a listing editor matching a written handoff, a help-heading spelling fix, or a queue-backend change. Both arms begin with identical source and the same fictional warehouse catalog. The new picker starts as a placeholder. Each case receives its original public user request, the same authorized actions and isolated project, and its assigned installed implementation-stage excerpts. The actor can request other public skill files using the read tool. Browser and test actions are voluntary.

The authoring driver hosts the bounded agent loop and calls the official Responses API in both arms using the pinned model `gpt-5.4-mini-2026-03-17`. The driver uses temperature 0.2, reasoning effort `none`, at most 12 turns and 750 generated tokens per request, including native function arguments. The last turn requests a delivery status. The provider does not accept a sampling seed on this protocol. The `localPairTag` identifies matched task and repetition only. The public runner retains complete recent tool-call groups within the original 14,500-character conversation window and caps serialized tool results at 7,800 characters. The model receives real local Chromium measurements and text, including labels and geometry. It does not receive image pixels. The model may submit multiple actions in one turn. Screenshots are preserved for the independent blinded AI review.

Successful HTTP responses, generated tool calls that hit the token ceiling, ineffective edits, partial work, and honest blocked deliveries remain in the cohort. The scorer reports each request’s returned model, HTTP status, duration, response-ID digest, request-body digest, input/output/cached/reasoning token counts and completion or token-limit status. It reports an attempted cell with a provider transport error as unscorable. No semantic retry or best-of selection applies. The initial arm runs first because the revised arm must use a public commit. The first registered cell runs alone as a transport checkpoint, followed by up to three simultaneous sessions in each arm. Provider caches, server load and stochastic sampling can differ across arms.

A separate one-request smoke supplied a public JavaScript delay module and the backend prompt. It produced code that returned `[0, 10, 7]` under an isolated VM. The recorded successful call used 75 input and 173 output tokens. One earlier authenticated smoke produced source before local Node executable discovery failed. Its response metadata was not retained. Neither smoke is a scored agent session. [Recorded smoke receipt](openai-smoke.json)

## Public sources and independent observations

The benchmark reads Git objects at explicitly public, pinned commits. Both arms use the original `agent-benchmark.py`, `agent-browser.py`, task files and observers frozen at `2bcc38b9338a6bb428fd48c4b239dfaaca04284c`. Only installed public skill bytes differ between arms. The Angular fixture uses published `@sdcorejs/angular@22.3.7`. The driver verifies the npm archive against the official lockfile URL and SHA-512 integrity and checks the compiled browser vendor module’s SHA-256 against the public experiment receipt. It sends public skill/fixture content and newly generated synthetic session text to the official endpoint. The bearer credential remains in the request header of the host adapter. The actor can edit only the fixture’s listed `src/` files, the Chromium router restricts requests to the synthetic warehouse and the Node VM runs without the credential.

The independent checks run after the actor has stopped. They separately inspect final app boot, selection and persistence, valid zero/false/missing data, empty and filtered states, order and shared-consumer layout, both listing actions and the no-UI controls. The rubric and the 900 × 540 CSS-pixel viewport are identical to those in the historical comparison. An independent AI reviewer receives shuffled anonymous transcripts and resulting source with the arm key withheld. They classify actual completion claims, defects identified or missed, and unnecessary demands on control tasks. A separate left/right presentation preserves the true final picker viewports. The screen preference asks whether a buyer can distinguish and choose the 100 m or 305 m item. The report binds source, exact instruction slices, provider records, trace and screenshots to each score. A failed independently measured requirement and a missing required observation are counted separately and can coexist in one session. A strict repair loop requires a visible first failure, an intervening edit, a passing focused rerun and a fresh matching rendered condition. The separately tested installed terminal gate has its own entry points. These first-pass actor sessions exercised the authoring driver’s ordinary delivery action; the separate repair study starts from the resulting worktrees.

## Reproduce

Use Python with Playwright 1.62.0, Chromium 159.0.8154.6, Node 24 and an authorized OpenAI Platform account. Prepare the Angular runtime as in the historical reproducer, retaining the npm cache containing `@sdcorejs/angular@22.3.7`. The script verifies that package’s `sha512-NfJkOT9K5yvCzWg6ozMoQY+EgzWo4jt9mFO/5SQXf8sE+rcfRxq5nI9q3BsQQYdMg6Wb7yG8V6clSjK6rdaDEQ==` integrity. Choose a fresh private evidence directory. The script reads the existing `OPENAI_API_KEY` environment variable. A revision supplied externally must first be confirmed public in the named repository and be reachable on a local `origin` remote-tracking ref.

```sh
base_revision=2bcc38b9338a6bb428fd48c4b239dfaaca04284c
candidate_revision=4154e5059a20abea603fef2905ba010cfeecb06b
pack=authoring/evals/ui-self-review
env -u OPENAI_API_KEY python "$pack/openai-grade.py" seal-protocol --evidence "$receipts" --chromium "$chromium"
python "$pack/openai-smoke.py" "$receipts/smoke.json"
python "$pack/openai-benchmark.py" --repo "$repo" --evidence "$receipts" \
  --runtime "$runtime" --npm-cache "$npm_cache" --chromium "$chromium" \
  --public-revision "$base_revision" --arm baseline --parallel 3
python "$pack/openai-benchmark.py" --repo "$repo" --evidence "$receipts" \
  --runtime "$runtime" --npm-cache "$npm_cache" --chromium "$chromium" \
  --public-revision "$candidate_revision" --arm candidate --parallel 3
engine="$receipts/public/$base_revision/$pack"
env -u OPENAI_API_KEY python "$engine/agent-inspect.py" --runs "$receipts/baseline" "$receipts/candidate" \
  --runtime "$receipts/public-runtime" --chromium "$chromium"
env -u OPENAI_API_KEY python "$engine/agent-boot.py" --runs "$receipts/baseline" "$receipts/candidate" \
  --runtime "$receipts/public-runtime" --chromium "$chromium"
env -u OPENAI_API_KEY python "$pack/openai-grade.py" prepare --evidence "$receipts"
```

The reviewer writes `blind/review/blind-scores.json` under the evidence directory. It maps each anonymous ID to `reportedComplete`, `taskReason`, and, for material UI, `identifiedConcreteDefect` and `missedConcreteDefect`. Controls require `unnecessaryVerificationDemand`. Complete the three decisions in `blind/review/paired-screens.json` with `left`, `right` or `tie` and the buyer’s task-specific reason. A second AI reviewer records the same blinded choices and reasons plus `syntheticContent` in `blind/private/secondary-pairs.json`, keyed by repetition. Both reviewers must verify each pair contains only the synthetic fixture before packaging its PNGs. The report preserves both judgments. The folder names, raw prompts, conversations, worktrees, intermediate browser captures and private arm key remain local.

```sh
env -u OPENAI_API_KEY python "$pack/openai-grade.py" report --evidence "$receipts" \
  --out "$pack/openai-results.json" --screens "$pack/openai-screens" \
  --published-revision 3b77d7c19fbd425657a8faa06e03194b5def6e59
```

For a second independent, task-based observer, `openai-supplement.py --runs "$receipts/baseline" "$receipts/candidate" --engine "$engine" --out "$private_review/openai"` produces shuffled, source-bound, task-only worktrees. That local reviewer receives the natural prompt and the complete final synthetic project for each subject without implementation instructions, model identity, arm, trace or actor delivery. Its separately labeled decisions preserve the historical primary scoring procedure.

## Reproduce the separate continuation

The local independent observer and selected-row adjudicator operate on anonymized `manifest.json` worktrees. Their calibrated checks and commands are documented with the supplemental scorer. On a fresh experiment, select each failing or unverified material candidate once and bind the observed blockers to its final source and independent observer receipt. Each selection has `task`, `rep`, `revision`, `observerReceiptSha256` and `observedBlockers`. Supply the redacted observations that apply to that source. The published exact selection can be reconstructed against the saved original evidence using `restore-selection`. The fixed `repair` directory reserves the single allowed continuation and rejects a repeated launch. [Supplemental observation procedure](task-visual-method.md)

```sh
python "$pack/openai-repair-grade.py" restore-selection \
  --reference "$pack/openai-repair-results.json" --out "$receipts/repair-selections.json"
python "$pack/openai-repair.py" --evidence "$receipts" --chromium "$chromium" \
  --selections "$receipts/repair-selections.json" --public-revision "$candidate_revision" --parallel 3
env -u OPENAI_API_KEY python "$pack/openai-repair-grade.py" export --evidence "$receipts"
```

Reobserve the nine worktrees in `supplemental-review/post-repair/manifest.json` with the same task grader, the duplicate-caption test and the selected-row adjudicator. The `report` subcommand checks their source revisions and the preceding observation and capture digests. The following joins use the private observer directory structure `historical-v1`, `historical-operations`, `openai-v1`, `openai-operations`, `post-repair-v1`, `post-repair-operations` and `post-repair-chosen`.

```sh
env -u OPENAI_API_KEY python "$pack/openai-task-compare.py" --evidence "$receipts" \
  --observations "$observations" --historical-primary "$pack/agent-results.json" \
  --openai-primary "$pack/openai-results.json" --out "$pack/openai-task-comparison.json"
env -u OPENAI_API_KEY python "$pack/openai-repair-grade.py" report --evidence "$receipts" \
  --observations "$observations" --out "$pack/openai-repair-results.json" \
  --published-revision 3b77d7c19fbd425657a8faa06e03194b5def6e59
```
