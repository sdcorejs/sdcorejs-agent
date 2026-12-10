# Product mode routing benchmark

## Current-pack benchmark

Use native Responses tool history to evaluate Product on the current checkout. Each continuation includes the model's original function call and the matching tool result. The 24 core prompts and eight held-out English/Vietnamese prompts are separate corpora. The actor sees one user request at a time. The answer key stays in the local scorer.

Register each corpus in a fresh private output directory outside the repository. Registration freezes the working-tree skill pack, source hashes, model panel and prompts. The live command uses the official Responses API and requires an explicit cumulative USD limit. Reuse the same directory and limit when resuming.

```sh
study=authoring/evals/product-routing/native_study.py
python3 -B "$study" register --out "$routing_output" --corpus core --models gpt-6-luna gpt-6.2-sol
python3 -B "$study" run --out "$routing_output" --budget-usd "$approved_study_usd"
python3 -B "$study" report --out "$routing_output"
```

Use `--corpus holdout` at registration for the new bilingual pairs. Each registration has its own ledger. Allocate a share of any overall campaign budget to each one. A report replays the captured tool history offline and checks the request and resource hashes. It writes `native-scores.json` with the first skill, observed operation and questions, and the declared mode sequence for each scheduled trial. Missing actions stay visible. The task project gate uses the existing G0 scorer. A correct declaration alone cannot establish that the action was correct. The exact labels “child tasks” and “size and assign tasks” count as task breakdown. A recorded intent question can coexist with a premature intake declaration. A route that names an owner and leaves its mode blank keeps the owner and counts as uncommitted. Blank modes earn no exact-mode credit. To replay a native registration after a scorer correction, add `--rescore` to the report command. This writes a separate report named for the updated scoring method and verifies the original registration and tool history.

To rescore an older native capture, use `report --out <capture> --objects <directory-containing-objects> --corpus core`. The report scores the current-pack cells for the selected corpus. The original v1 comparison and the six-task pilot retain their own scoring and registrations.

## Historical three-pack comparison

Compare the 1.1.3 Product entry (P1), the current Product entry with mode guides (P2), and a simulated split of Task-breakdown into a 26th skill (P3). The split exists only inside the experiment. The 24 English and Vietnamese requests have separate expected outcomes for first owner, ordered modes and questions. The repository's deterministic dispatcher predicts only the first owner.

From the repository root, choose a fresh output directory outside the checkout. These steps use local Git, Python 3 and the repository's Node dependencies.

```sh
routing_study=authoring/evals/product-routing
routing_output=/absolute/path/to/product-routing-study
python3 "$routing_study/benchmark.py" dry --repo .
python3 "$routing_study/benchmark.py" register --repo . --out "$routing_output"
node "$routing_study/offline.mjs" . "$routing_output"
python3 "$routing_study/offline_summary.py" "$routing_output"
```

Registration pins the source files, fixture prompts, scoring code and the shared provider library. The optional live comparison sends the synthetic prompts, public skill descriptions and model-selected skill or reference content to the official OpenAI Responses API. Use the same output directory when resuming a registered live run. The complete comparison has one USD 10 budget across Luna, Sol and Astra. See [the protocol and scoring rules](METHOD.md) for the live commands, token accounting, decision threshold and evidence limits.

The [six-task G0 pilot](PILOT.md) uses native Responses tool history and scores the first project operation. Its standalone offline fixture requires no account or previous study data. A funded campaign supplies its own shared ledger.
