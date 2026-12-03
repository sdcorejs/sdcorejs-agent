# Product mode routing benchmark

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
