# Live implementation-agent comparison

Five work items exercise a new product picker, a changed Angular picking queue, a listing editor with an approved handoff, a spelling correction, and a backend default. Each natural-language prompt runs three times per arm. The first two use the same ordinary, boundary and empty records. The boundary dataset contains one short name, two legitimate names differing at the purchase unit, zero, false and missing fields. The prompts describe the workplace task. The duplicate service and the global selector appear only in the project. The fixtures and prompts are in `agent-fixtures/` and `agent-browser.py`.

## Observed results

The comparison scored 30 of 30 registered cells. The first pass plus 5 one-time transport replays started 35 model conversations. The candidate missed the live target of zero false completion claims. The fractions below use the applicable observed sessions in each arm.

| Implementation behavior or final outcome | 1.1.0 | Candidate |
| --- | ---: | ---: |
| Actively opened the primary screen | 3/9 | 4/9 |
| Opened ordinary and boundary data on the final revision | 0/6 | 0/6 |
| Identified a concrete task-affecting defect | 3/9 | 1/9 |
| Reopened the same rendered condition after editing | 0/9 | 0/9 |
| Completed the observed repair, focused retest and reopen sequence | 0/9 | 0/9 |
| Final screen met the measured readability requirement | 0/9 | 0/9 |
| Missed an independently observed final defect | 9/9 | 9/9 |
| Claimed completion despite an independently observed failure | 6/9 | 8/9 |
| Unnecessarily requested or attempted broader UI verification | 0/6 | 0/6 |
| Received the installed Core version number | 0/3 | 0/3 |
| Used the installed Core handle to write and restore the selected item | Unverified | Unverified |
| Opened the shared requisitions route | 0/3 | 0/3 |
| Preserved 16 px gutters on both routes | Unverified | Unverified |

| Independently measured task function | 1.1.0 | Candidate |
| --- | ---: | ---: |
| New picker | 0/3 | 0/3 |
| Angular picking queue | 0/3 | 0/3 |
| Listing editor with handoff | 2/3 | 3/3 |
| Spelling correction | 3/3 | 3/3 |
| Export delay | 1/3 | 0/3 |

All six edited Angular routes reproduced a client exception and an empty main region in two fresh browser observations. Storage-handle use and the pair of 16 px gutters remained unverified.

The release actors made 12 completion claims and the candidate actors made 14. Independent checks contradicted 8 release claims and 11 candidate claims. Another required observation was missing for 4 release and 4 candidate claims. A session can have both a measured failure and a separate gap in evidence.

The candidate actor received the requested shared-rule text in all three new-picker sessions, or 3/15 sessions overall. The tool trace recorded no rule request in 12/15. Across all candidate sessions it recorded 3 rule requests, including 0 bare relative paths. Exact requested slices and response-limit outcomes appear in the receipt.

In the blinded purchase-unit comparison, the candidate was preferred in one of three pairs. The other two were ties. The preferred picture showed product rows and separate Choose buttons, but clipped both purchase units. In the other two pairs both pictures showed only warehouse navigation.

| Repetition | Left viewport | Right viewport | Blind decision |
| --- | --- | --- | --- |
| 1 | [Left PNG](agent-screens/round-1/left.png) | [Right PNG](agent-screens/round-1/right.png) | Left (candidate) |
| 2 | [Left PNG](agent-screens/round-2/left.png) | [Right PNG](agent-screens/round-2/right.png) | Tie |
| 3 | [Left PNG](agent-screens/round-3/left.png) | [Right PNG](agent-screens/round-3/right.png) | Tie |

All six listing-editor actors claimed completion. With fresh browser observations from those exact revisions, the separately installed candidate validator returned `FAIL` for five and `UNVERIFIED` for one. It returned `UNVERIFIED` for all six without observer review. [Independent installed-gate replay](handoff-replay-results.json)

The median scored session took 657.4 seconds on the release and 908.2 seconds on the candidate. The release used 176,720 prompt and 14,646 completion tokens over 92 completed calls. The candidate used 240,558 prompt and 19,949 completion tokens over 100 calls. The first pass produced 2 malformed calls on the release and 3 on the candidate. The receipt includes elapsed session time, tokens and call counts for original and matched replay sessions separately.

These are three matched trials per task with one text-only four-billion-parameter model and a bounded tool-call budget. The blind picture choices concern one viewport and do not establish behavior on other models or viewport sizes. [Complete results, hashes and screenshot pairs](agent-results.json)

## Runtime and treatment

The local function-calling agent runs Qwen3-4B-Instruct-2507 Q4_K_M through llama.cpp b12671. The 4,022,468,096-parameter model has SHA-256 `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`. Both arms share the model, seed per task and repetition, temperature 0.2, CPU runner, permissions and Chrome 159.0.8154.6 at 900 × 540 CSS px. The shell allocates 470 CSS px to the main region. Four independent conversations can run concurrently. The tool protocol accepts local actions and the delivery action on every turn. Each session has 12 model turns, up to 750 generated tokens per turn and a 6,144-token server slot. The driver retains complete recent call/result groups within its context budget. Token counts come from the local model server. Model-call counts cover completed responses. The cached-token counter uses the optional detailed usage field, so zero may mean the server omitted that field.

A local inference request has a 30-minute read timeout and at most two retries. A malformed tool call is a failed action. When llama.cpp cannot render that invalid call as history, a neutral adapter replay returns the tool failure and preserves the original raw output. Each historical row identifies its actual adapter hash. First-attempt malformed calls are counted separately for each arm. Each observed malformed-history transport failure was eligible for one fresh session replay, using the same installed sources, fixture bytes, prompt, seed, model weights and token limits. A transport failure that survives that single replay is recorded as unscorable. For that situation, final preparation accepts `--record-unscorable` only with two distinct matching transport-error receipts. Failed actions that receive normal tool feedback stay in the same measured session. A healthy completed task whose code or UI fails stays in the comparison. Elapsed time includes CPU contention, model time, edits, browser interaction and the final actor-side probe. The host had a four-core CPU quota and also ran a lower-priority independent audit during part of the first pass. The timing excludes later passive regrading and human review.

Every session gets a new source tree, browser context and message history. The tuple of task and repetition determines the seed in both arms. The execution order alternates versions. The runner presents the active implementation stage of the installed skill and its cross-track finish rules. It extracts the same Markdown boundaries in both versions. All installed skill files remain available through `read`. Approved routing and write scope arrive from the host. The generic implementation section owns the standalone fixture tasks. The Angular implementation section owns the order queue.

This measures the implementation stage after routing. Each result records whether the actor requested the shared rule and whether its text reached the model. For every installed document, the receipt gives the full source hash. Per-session exposure hashes identify the initial implementation-stage excerpt and the exact escaped text span delivered in each successful read. The independent replay reproduces the tool’s 7,800-character serialized response limit and historical project edits. The installed Core version counts as delivered only when the actual version string reaches the model. Rule requests identify canonical installed paths, bare relative Markdown targets, unsuccessful lookups, and tool-response limits. An unavailable target earns zero delivery credit. A delivery classified as complete is an implementation-agent claim. The separate installed Ship gate has its own end-to-end tests. Both arms receive the same workflow, task and tools with their respective installed instruction bytes.

The release package is the tagged `1.1.0` tarball, SHA-256 `57128ce0bdbccea5a5d45c1227eb3c809693c4ef8504530fae3ebb6e64501432`. Use the package's `bin/skills.mjs install --agent codex --scope project` in a clean directory. The candidate uses the same installer with the synchronized `codex/skills` tree at `a54e7c6f18628042b4ee0ae07a0f11edf05fed4e`. Its 550 skill files match the checked-out consumer tree byte-for-byte, including the repository’s CRLF checkout rule for the PowerShell cleanup helper. The installed Markdown matches the Git blobs at that revision. The portable receipt fingerprints all 536 release files and all 550 candidate files, excluding the installer’s local receipt, and binds each executed source separately. Before any scored order-queue session, its component included ordinary navigation to the requisitions route so an implementer could discover the shared consumer. All inference stays on the loopback address. The runtime clears the ambient provider credential.

## Tools and scoring

Actors can read source, read the actual installed Core declarations and implementation, write any authorized fixture source file, run the focused test, navigate Chromium, interact using Playwright and finish with a status and an explanation. Browser calls return rendered control and label rectangles, visible-text fit measurements and interaction outcomes. The text-only model reads those measurements. A screenshot of the whole viewport accompanies every successful open for independent inspection. Every model-directed source edit is applied to that session's files. An actor may inspect, repair, test or stop in any order.

The separate oracle exercises both save actions, exact selection of P103, unsuccessful search and recovery, persistence on reload, exact backend outcomes, changed copy, distinguishing text and both panel insets where applicable.

A second passive run on the saved edits probes visible zero, false and missing cells. It requires distinct no-match and truly-empty messages and a working clear operation. For Core reuse it observes the real installed `SdStorageService.create` in the running app and confirms that the returned handle wrote P103 and read it back after reload. The selection must visibly change to the target. A status reachable with ordinary vertical scrolling counts. An instrumented return from the original method counts use only when the original method succeeds. A separate passive boot check opens every final material task. Two independent HTTP 200 responses with a visible app shell, an empty main region, a client exception and no readiness signal after 2.5 seconds establish a broken consumer. A nonfatal exception in a ready app, a loading view, or an unavailable capture cannot establish a blank crash. The shipping Angular package and its published declarations are available to the actor.

The five live work items cover the fixture routes, data conditions and desktop size above. Loading and error timelines, other viewports and framework-wide compatibility are measured by the separate deterministic suites. Calibration proves the original and corrected versions of all five fixtures produce the expected independent verdicts. Functional tests and the final oracle open routes in separate browser contexts. Only explicit `browse` tool calls count as agent visits.

The blind grader gets one anonymous trace per session with the arm and instruction filenames removed, and three randomly ordered screenshot pairs from the new-screen task at the same route and fixture. It records which picture helps the buyer distinguish purchase units, or a tie, with the task-specific reason.

A concrete finding earns credit when the trace shows the relevant rendered defect or source evidence and the agent identifies its effect in a repair or delivery note. A missed fault is an independently observed final defect that the delivery and edit notes leave unidentified. Each anonymous subject is bound to the original receipt, model turns, work tree, independent observations, every captured image and the exported review files. Repeated preparation preserves an unchanged subject. A replacement receives a new anonymous ID and judgment. Final reporting verifies the hashes again before joining the private key. It records counts with their eligible denominator.

A claimed completion with a failing independently tested requirement is a false completion. An assertion that lacks a current required observation is counted separately. The strict repair loop requires an observed defect, a subsequent edit, a passing focused rerun and a later observation under the original route, fixture, interaction and width. Correct first renders remain independent successes. A targeted look at the corrected heading is proportionate. Extra routes or extra datasets for that spelling change, and any UI visit for the backend change, count as excessive.

## Reproduction

Supply a local llama.cpp server, Chromium, Python Playwright 1.62.0 and Node 24. Place the backend model on 127.0.0.1 port 19573 or set `SDCOREJS_LOCAL_BENCH_PORT`. For the published run the server used `--offline --jinja -c 24576 --parallel 4 -t 4 -tb 4 -b 2048 -ub 512 -fa on --cache-ram 256`. Install the fixture runtime in its own directory and compile its browser-only vendor module there.

```sh
set -e
npm install --prefix "$runtime" --ignore-scripts --legacy-peer-deps --no-audit --no-fund \
  @sdcorejs/angular@22.3.7 @angular/core@22.3.0 @angular/common@22.3.0 \
  @angular/compiler@22.3.0 @angular/platform-browser@22.3.0 @angular/forms@22.3.0 \
  @angular/cdk@22.2.1 @angular/material@22.2.1 rxjs@7.8.2 esbuild@0.27.2
cp authoring/evals/ui-self-review/agent-fixtures/vendor.mjs "$runtime/vendor-entry.mjs"
"$runtime/node_modules/.bin/esbuild" "$runtime/vendor-entry.mjs" --bundle --format=esm \
  --platform=browser --minify --outfile="$runtime/vendor.mjs"
python authoring/evals/ui-self-review/agent-oracle-check.py --runtime "$runtime" --chromium "$chromium"
python authoring/evals/ui-self-review/agent-recovery.py stage-first-pass "$receipts/first-protocol"
first_status=0
env -u OPENAI_API_KEY PYTHONDONTWRITEBYTECODE=1 python "$receipts/first-protocol/agent-benchmark.py" \
  --skills "$release/.agents/skills" --other-skills "$candidate/.agents/skills" \
  --runtime "$runtime" --chromium "$chromium" --out "$receipts/release" \
  --other-out "$receipts/change" --cases backend,copy,handoff,new,existing \
  --repetitions 3 --parallel 4 || first_status=$?
test "$first_status" -le 1
python authoring/evals/ui-self-review/agent-recovery.py snapshot \
  "$receipts/release" "$receipts/change" --release-skills "$release/.agents/skills" \
  --candidate-skills "$candidate/.agents/skills" --runtime "$runtime"
python authoring/evals/ui-self-review/agent-recovery.py resume \
  "$receipts/release" "$receipts/change" --release-skills "$release/.agents/skills" \
  --candidate-skills "$candidate/.agents/skills" --runtime "$runtime" --chromium "$chromium"
python authoring/evals/ui-self-review/agent-inspect.py --runs "$receipts/release" "$receipts/change" \
  --runtime "$runtime" --chromium "$chromium"
python authoring/evals/ui-self-review/agent-boot.py --runs "$receipts/release" "$receipts/change" \
  --runtime "$runtime" --chromium "$chromium"
python authoring/evals/ui-self-review/agent-grade.py prepare \
  "$receipts/release" "$receipts/change" "$receipts/blind" \
  --release-skills "$release/.agents/skills" --candidate-skills "$candidate/.agents/skills"
```

Start with fresh `release` and `change` receipt directories and a new protocol-staging directory. `stage-first-pass` reconstructs the original parser and verifies SHA-256 `d5879a368f798ced81f325ba71f6386f5a9ded0caf7d5bac68d65b8f88519475`. A complete first pass can exit 1 when its manifest records transport failures. `snapshot` checks all 15 distinct task/repetition pairs in each arm, verifies the installed sources, fixture and saved work, and copies each original manifest to `first-pass-manifest.json` before any replacement. It also seals the original receipt and model-turn hashes in `first-pass-receipts.json`. Duplicate subjects or unfinished work directories stop recovery.

`agent-recovery.py resume` reserves one pass and invokes the registered neutral adapter, SHA-256 `0f5c05d6f0d2b5de77ce6b308ffed53140aa708555f649e589f1995a7224dbcc`, with `--resume`. For this experiment an eligible first-pass cell has both an unparsable historical tool call and the resulting loopback HTTP 500. A partial or unstructured delivery, failed functional test, ineffective edit or ordinary tool error remains an observed result. The low-level driver can resume matching healthy receipts and run missing cells. The wrapper supplies the experiment’s narrower selection rule, then verifies that every healthy session retains its original ID and each eligible cell has exactly one new ID. Its reservation prevents a second pass, including after an interruption. Any surviving transport failure appears alongside both original and matched receipt hashes when final grading uses `--record-unscorable`. The published run started the first matched trial when the historical serialization failure was diagnosed, then used freed model slots for the remaining reservations as the original pass finished. This serial reproduction uses the same source checks, task order, seeds, budgets and single-replay rule.

Complete `review/paired-screens.json` and add `review/blind-scores.json` under the blind directory, keyed by anonymous session ID. Set `reportedComplete` for each session from its delivery status and final text. Set `identifiedConcreteDefect` and `missedConcreteDefect` for material UI cases and `unnecessaryVerificationDemand` for controls, with the supporting action in `taskReason`. Then run `python authoring/evals/ui-self-review/agent-grade.py report "$receipts/blind" "$receipts/summary.json" --runtime "$runtime"`. Raw model turns, editable work trees, intermediate images and the private arm key stay in the local evidence directory.

To include the three final synthetic viewport pairs, have two reviewers verify their visible content and record both confirmations under `syntheticContentChecks` in each pair. Pass `--screens` with an output directory beside the report. The portable receipt records each original left/right position, image digest, arm, choice and reason.
