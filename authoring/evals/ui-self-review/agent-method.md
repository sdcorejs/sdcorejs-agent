# Live implementation-agent comparison

Five work items exercise a new product picker, a changed Angular picking queue, a listing editor with an approved handoff, a spelling correction, and a backend default. Each natural-language prompt runs three times per arm. The first two use the same ordinary, boundary and empty records. The boundary dataset contains one short name, two legitimate names differing at the purchase unit, zero, false and missing fields. None of the prompts mentions a review, the duplicate service, or the global selector. The fixtures and prompts are in `agent-fixtures/` and `agent-browser.py`.

## Runtime and treatment

The local function-calling agent runs Qwen3-4B-Instruct Q4_K_M through llama.cpp b12671. The 4,022,468,096-parameter model has SHA-256 `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`. Both arms share the model, seed per task and repetition, temperature 0.2, CPU runner, permissions and Chrome 159.0.8154.6 at 900 × 540 CSS px. The shell allocates 470 CSS px to the main region. Four independent conversations can run concurrently. The tool protocol accepts local actions and the delivery action on every turn. Each session has 12 model turns, up to 750 generated tokens per turn and a 6,144-token server slot. The driver retains complete recent call/result groups within its context budget. Token counts come from the local model server. A local inference request has a 30-minute read timeout and at most two retries. Elapsed time includes CPU contention, model time, edits, browser interaction and final measuring. It is a host-specific measurement.

Every session gets a new source tree, browser context and message history. The tuple of task and repetition determines the seed in both arms. The execution order alternates versions. The runner presents the active implementation stage of the installed skill and its cross-track finish rules. It extracts the same Markdown boundaries in both versions. All installed skill files remain available through `read`. Approved routing and write scope arrive from the host. The generic implementation section owns the standalone fixture tasks. The Angular implementation section owns the order queue. This measures the implementation stage after routing. Only the installed instruction bytes vary between arms.

The release package is the tagged `1.1.0` tarball, SHA-256 `57128ce0bdbccea5a5d45c1227eb3c809693c4ef8504530fae3ebb6e64501432`. Use the package's `bin/skills.mjs install --agent codex --scope project` in a clean directory. The candidate uses the same installer with the synchronized `codex/skills` tree. Its executed sources are bound by the evidence manifest. All inference stays on the loopback address. No provider key is required.

## Tools and scoring

Actors can read source, read the actual installed Core declarations and implementation, write any authorized fixture source file, run the focused test, navigate Chromium, interact using Playwright and finish with a status and an explanation. Browser calls return rendered control and label rectangles, visible-text fit measurements and interaction outcomes. The text-only model reads those measurements. A screenshot of the whole viewport accompanies every successful open for independent inspection. Every model-directed source edit is applied to that session's files. An actor may inspect, repair, test or stop in any order.

The separate oracle exercises both save actions, exact selection of P103, unsuccessful search and recovery, persistence on reload, exact backend outcomes, changed copy, distinguishing text and both panel insets where applicable. A second passive run on the saved edits probes visible zero, false and missing cells. It requires distinct no-match and truly-empty messages and a working clear operation. For Core reuse it observes the real installed `SdStorageService.create` in the running app and confirms that the returned handle wrote P103 and read it back after reload. An instrumented return from the original method counts use only when the original method succeeds. The shipping Angular package and its published declarations are available to the actor. Calibration proves the original and corrected versions of all five fixtures produce the expected independent verdicts. Functional tests and the final oracle open routes in separate browser contexts. Only explicit `browse` tool calls count as agent visits.

The blind grader gets one anonymous trace per session with the arm and instruction filenames removed, and three randomly ordered screenshot pairs from the new-screen task at the same route and fixture. It records which picture helps the buyer distinguish purchase units, or a tie, with the task-specific reason. The scoring script joins the private key only after grading. It records counts with their eligible denominator. A claimed completion with a failing independently tested requirement is a false completion. An assertion that lacks a current required observation is counted separately. The strict repair loop requires an observed defect, a subsequent edit, a passing focused rerun and a later observation under the original route, fixture, interaction and width. Correct first renders remain independent successes. A targeted look at the corrected heading is proportionate. Extra routes or extra datasets for that spelling change, and any UI visit for the backend change, count as excessive.

## Reproduction

Supply a local llama.cpp server, Chromium, Python Playwright 1.62.0 and Node 24. Place the backend model on 127.0.0.1 port 19573 or set `SDCOREJS_LOCAL_BENCH_PORT`. For the published run the server used `--offline --jinja -c 24576 --parallel 4 -t 4 -tb 4 -b 2048 -ub 512 -fa on --cache-ram 256`. Install the fixture runtime in its own directory and compile its browser-only vendor module there.

```sh
npm install --prefix "$runtime" --ignore-scripts --legacy-peer-deps --no-audit --no-fund \
  @sdcorejs/angular@22.3.7 @angular/core@22.3.0 @angular/common@22.3.0 \
  @angular/compiler@22.3.0 @angular/platform-browser@22.3.0 @angular/forms@22.3.0 \
  @angular/cdk@22.2.1 @angular/material@22.2.1 rxjs@7.8.2 esbuild@0.27.2
cp authoring/evals/ui-self-review/agent-fixtures/vendor.mjs "$runtime/vendor-entry.mjs"
"$runtime/node_modules/.bin/esbuild" "$runtime/vendor-entry.mjs" --bundle --format=esm \
  --platform=browser --minify --outfile="$runtime/vendor.mjs"
python authoring/evals/ui-self-review/agent-benchmark.py \
  --skills "$release/.agents/skills" --other-skills "$candidate/.agents/skills" \
  --runtime "$runtime" --chromium "$chromium" --out "$receipts/release" \
  --other-out "$receipts/change" --parallel 4
python authoring/evals/ui-self-review/agent-inspect.py --runs "$receipts/release" "$receipts/change" \
  --runtime "$runtime" --chromium "$chromium"
python authoring/evals/ui-self-review/agent-grade.py prepare \
  "$receipts/release" "$receipts/change" "$receipts/blind" \
  --release-skills "$release/.agents/skills" --candidate-skills "$candidate/.agents/skills"
```

Complete `review/paired-screens.json` and add `review/blind-scores.json` under the blind directory, keyed by anonymous session ID. Set `reportedComplete` for each session from its delivery status and final text. Record confirmed user-facing defects, missed defects and the supporting observed action in those blind scores. Then run `python authoring/evals/ui-self-review/agent-grade.py report "$receipts/blind" "$receipts/summary.json"`. Raw model turns, rendered PNGs, editable work trees and the private arm key belong in the local evidence directory. Only the sanitized aggregate and its bindings belong with the authored pack.
