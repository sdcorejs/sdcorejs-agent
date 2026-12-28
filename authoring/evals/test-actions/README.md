# Test action routing

Run a blind check of the installed Test instructions with 20 EN/VI prompts. Each public action has one prompt in each language. The cases reuse the same refund feature to separate a plan for future tests, gaps in existing coverage and a human sign-off checklist. Other pairs change one requested permission or endpoint.

## Run the comparison

1. From the repository root, run `node authoring/evals/test-actions/evaluate.mjs prepare > packet.json`. Supply an installed `SKILL.md` as the last argument to compare another version with the same cases.
2. Give the evaluator the task, output choices, installed instructions and **one raw request at a time** from the packet. Start fresh per request for an independent sample. Keep `gold.json`, other prompts and previous responses outside the evaluator's context. Select one action, final owner, delivered output and the Test skill's run/test-edit/source-edit permissions. A direct fix transfers to Debug. Record the model or human reviewer, date, runtime and raw answers with the receipt.
3. Put the packet's `entry_sha256` and `cases_sha256` plus its twenty answers in a JSON object under `answers`. Run `node authoring/evals/test-actions/evaluate.mjs score receipt.json`. For another version, supply the same installed entry used in step 1. A mismatching field or missing, duplicated or unknown case prevents a full pass.

The repository Test contract also checks direct invocation against the installed catalog using the deterministic dispatcher. Global, unqualified owner routing is a separate observation. Its synthetic scorer checks validate field sensitivity. Neither result estimates live model accuracy. Use fresh observations for a model comparison.

## Recorded measurement · 2026-12-09

The scored revision is `bb852c41054ac5b10e12a087cf293a2606282d40`. The Responses API received one public prompt and the installed Claude-layout Test instructions in each new request. The actors received the output vocabulary and the six required fields. The answer key stayed with the local scorer. Each model received the same 10 English and 10 Vietnamese requests. The benchmark collected one answer per case and model without regenerating incorrect answers.

To replay an actor's score, check out the measured revision in a separate directory and point its scorer at the saved receipt from this directory:

```sh
node authoring/evals/test-actions/evaluate.mjs score /path/to/2026-12-09/gpt-6-luna-receipt.json
```

The scorer exits 1 and lists mismatches for a partial score. It verifies the installed entry and case hashes before scoring. The receipt records predicted fields, so callers can distinguish a wrong permission from a noncanonical spelling of an action. The median and nearest-rank p95 use client wall time for that model's 20 requests at up to three concurrent requests. Cost uses provider-reported token counts and the recorded model tariffs. [Routing results](2026-12-09/openai-routing.json) · [Luna](2026-12-09/gpt-6-luna-receipt.json) · [Sol](2026-12-09/gpt-6.2-sol-receipt.json) · [Astra](2026-12-09/gpt-6.2-astra-receipt.json) · [Tier 1 comparison and Tier 2 embedding results](2026-12-09/tier1-tier2.json)

The separate Tier 3 paired study uses eight pre-action prompts (four scenarios in both languages) with an exact three-field grader. One Codex CLI trial per prompt received the installed Test entry and one ran without it. The shared references and allowed values were available in both arms. Compare the paired rows for effects of the entry. The six-field routing benchmark above uses a different task and output contract. Four diagnostic responses with an invalid grader are excluded from the paired scores and included in cost. [Tier 3 protocol and individual outcomes](2026-12-09/tier3.json) · [Registered Harbor dataset](2026-12-09/harbor-cases.json) · [Native verifier grader](2026-12-09/grader.py) · [Whole-pack Tier 1 results](2026-12-09/pack-tier1.json)

## Native execution on a consumer repository

The [discovery and execution study](execution/README.md) starts each agent in a synthetic Git repository with the complete project-scoped pack installed. Its three Vietnamese requests cover explaining a supplied failure, running one named test, and editing a regression test under a no-run instruction. It scores the observed skill read, permission compliance and delivered result separately.
