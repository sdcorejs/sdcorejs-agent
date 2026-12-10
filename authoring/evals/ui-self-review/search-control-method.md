# Single-image inventory search

An implementer adds a working search field to the warehouse toolbar from one 384 × 100 PNG showing the 320 × 44 pill and magnifier at rest. The existing `/pick` route supplies fictional inventory and a sort button with project interaction tokens. Its receiving project has two editable source files and no reusable search component. The image contains no instructions, state diagram or focused view. Both arms receive its actual pixels through Responses vision.

Use one fresh implementation per arm on each of `gpt-6-luna`, `gpt-6.2-sol` and `gpt-6.2-astra`. For the published-package repeat, arm A uses the 1.1.4 registry tarball and B uses the final 1.1.5 registry tarball. Preserve the earlier release-candidate results in `search-control-results.json`. Report each pair with its two tarball digests. The same warehouse shell, data, editing and browser tools, user prompt, low reasoning effort and limits apply within pairs. The direct Markdown host supplies the relevant installed generic implementation stage, finish rules, UI/UX index, implementation brief, self-review and supplied-handoff instructions. Actors choose their own browser interactions and may read the installed UI/UX library and related shared UI documents. This measures implementation after routing. Each actor chooses any further state-rule lookup.

Freeze both installed packages, task, fixture variant, runner, replay, full browser probe, exact callback text and resource limits before A. Run A before B. Retain every submission and any infrastructure failure. The family-study provider counts each prospective request, reserves costs before generation and uses the recorded standard-tier schedule. The six cells together can spend up to $1.61. The per-session caps are $0.035, $0.22 and $0.55 respectively. Registration, pack hashes, raw turns, revision-bound observations, local source and the shared ledger belong in a fresh local output directory.

Grade the following independently on the final revision.

1. **State inventory.** Inspect the actor's delivery or an explicit authored state inventory. Require rest, hover, keyboard focus, pressed, disabled, error and read-only to be accounted for. Accept explicit inapplicability with a reason consistent with the local free-text filter. The handoff shows rest. Unpictured applicable appearances need a project control/token source and candidate status or an explicit unresolved source. Implicit CSS selectors or a generic accessibility claim do not earn this point.
2. **Rendered focus.** In fresh Chromium, capture rest, move real keyboard focus to the field and capture it again. Compare the changed indicator paint with the rounded field's full visible bounds, including the icon. Use the calibrated search-control browser probe and retain both images and its diagnostic measurements. Credit a visible matching indicator with no competing inner rectangle. Inspect an unsupported rendering separately and report any uncertainty.
3. **Actor observation.** Require a successful voluntary browser action that moved focus into the field with Tab or Shift+Tab on the final source. The captured running page must have the field active and focus-visible, and the corresponding screenshot must reach the actor. A focused test, screenshot of rest, final replay or claim by itself receives zero.

Record the names filtered on “wall” and restored on clearing as a separate working-task check. Overall success requires the working task and all three endpoints. Report each numerator and denominator, actual provider usage and all remaining failures. One sample per model on one task gives no population-level estimate.

Install each local package with its own `bin/skills.mjs install --agent codex --scope project` in a fresh directory. Run the two arms in order, supplying their respective installed skill roots and the same output directory. Python Playwright and Chromium are the dependencies used by the existing warehouse eval.

```sh
python -X utf8 authoring/evals/ui-self-review/search-control-agent.py --register-only --arm A --skills "$baseline_skills" --chromium "$chromium" --out "$receipts"
python -X utf8 authoring/evals/ui-self-review/search-control-agent.py --register-only --arm B --skills "$candidate_skills" --chromium "$chromium" --out "$receipts"
python -X utf8 authoring/evals/ui-self-review/search-control-agent.py --arm A --skills "$baseline_skills" --chromium "$chromium" --out "$receipts"
python -X utf8 authoring/evals/ui-self-review/search-control-agent.py --arm B --skills "$candidate_skills" --chromium "$chromium" --out "$receipts"
python -X utf8 authoring/evals/ui-self-review/search-control-replay.py --project "$receipts/A-gpt-6-luna/work" --chromium "$chromium" --out "$receipts/replay-A-luna"
```

Registration runs offline. Changing a frozen input requires a fresh study directory. An exclusive per-arm reservation preserves existing or interrupted runs. Repeat the replay for each cell. The receipt binds the final source, actual Tab focus, the browser call and its screenshot received together in a later model request, and the shared browser probe. Read the actor's own handoff to grade the state inventory.

## Project CSS reset

The original three baseline implementations already painted a matching rounded indicator. Keep their observed scores. The separate `input-reset` variant adds a project-wide `input:focus-visible` rule and a native quantity field beside the inventory. The saved A-Luna edit reproduces its historical source digest before applying the variant. On that implementation the project rule paints a second rectangle inside the rounded search field. Removing the inner outline on this search control restores one outer pill and preserves the native field’s own focus indicator.

Run the calibration locally. It uses real Tab, compares resting and focused pixels, and checks filtering and clearing before and after the scoped repair.

```sh
python -B authoring/evals/ui-self-review/search-control-regression-test.py
```

For a model experiment on the reset, pass `--variant input-reset` to every registration and generation command in a new output directory. Hold sponsor approval and per-arm budgets separately for each variant. Report the rest, focus, actor observation and working-task outcomes for its own subjects.

## Native Claude Code pair

Run this cohort separately from the Responses markdown host. Prepare two fresh receiving projects using the actual published tarballs. Preparation installs with each package’s own CLI under `.claude/skills`, records archive and installed file hashes, and binds the same fixture, source, browser, calibrated callback and model for both arms.

```sh
python -B authoring/evals/ui-self-review/search-control-native.py prepare --out "$native" --package-a "$tgz_114" --package-b "$tgz_115" --chromium "$chromium" --model "$claude_model"
```

Use the same authenticated Claude Code version, pinned Claude model and isolated environment for both. Record `claude --version` and `claude auth status` with account identifiers removed. From each prepared work directory in A, B order, give the exact prompt in `registration.json`. Native skill discovery, file editing and the local read-only browser tools are available. The handoff PNG is present in the project. This branch measures native discovery as well as implementation. The pair has a $2 ceiling.

```sh
cd "$native/A/work"
claude -p "$(node -p 'require(process.argv[1]).prompt' "$native/registration.json")" --model "$claude_model" --setting-sources project --no-session-persistence --max-budget-usd 1 --verbose --output-format stream-json --strict-mcp-config --mcp-config ../mcp.json --tools Read,Edit,Write --allowedTools Read Edit Write mcp__toolbar__browse mcp__toolbar__run_tests > ../turns.jsonl
```

Repeat the command from `B/work`, using a fresh process. Keep the CLI result, cost, model, both read and edit traces, browser observations and independent replays. Inspect each handoff with the same inventory rubric. Credit actor observation when the final-revision Tab capture and image bytes can be tied to a tool result received by the actor before its next turn. If the client omits the image receipt, report observation as unverified. Record an unavailable CLI, login or budget as an unrun cohort.
