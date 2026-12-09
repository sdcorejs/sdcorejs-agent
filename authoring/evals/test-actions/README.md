# Test action routing

Run a blind check of the installed Test instructions with 20 EN/VI prompts. Each public action has one prompt in each language. The cases reuse the same refund feature to separate a plan for future tests, gaps in existing coverage and a human sign-off checklist. Other pairs change one requested permission or endpoint.

## Run the comparison

1. From the repository root, run `node authoring/evals/test-actions/evaluate.mjs prepare > packet.json`. Supply an installed `SKILL.md` as the last argument to compare another version with the same cases.
2. Give the evaluator the task, output choices, installed instructions and **one raw request at a time** from the packet. Start fresh per request for an independent sample. Keep `gold.json`, other prompts and previous responses outside the evaluator's context. Select one action, final owner, delivered output and the Test skill's run/test-edit/source-edit permissions. A direct fix transfers to Debug. Record the model or human reviewer, date, runtime and raw answers with the receipt.
3. Put the packet's `entry_sha256` and `cases_sha256` plus its twenty answers in a JSON object under `answers`. Run `node authoring/evals/test-actions/evaluate.mjs score receipt.json`. For another version, supply the same installed entry used in step 1. A mismatching field or missing, duplicated or unknown case prevents a full pass.

The repository Test contract also checks direct invocation against the installed catalog using the deterministic dispatcher. Global, unqualified owner routing is a separate observation. Its synthetic scorer checks validate field sensitivity. Neither result estimates live model accuracy. Use fresh observations for a model comparison.
