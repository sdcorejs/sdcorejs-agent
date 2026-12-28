# First project gate on six task requests

The v2 pilot runs T1–T6 once per model on Product with Task-breakdown (P2) and the isolated public Task-breakdown hypothesis (P3). The six synthetic user turns are the task slice of the v1 corpus. Each starts without a selected or verified project. Local tests also cover a known project and multiple plausible projects. Six tasks with one observation per family and arm provide a descriptive comparison. The [648-trial protocol](METHOD.md) remains replayable at commit `fcf871827faac1e3ed40c0d5e1b24b17bd0fafbe` with its original independent receipts.

## Collection and scoring

The public catalog and user turn appear once. Each continuation carries the actual Responses function call, its original call ID, any returned encrypted reasoning item and a function output with the same ID. The output lists the resources already read. Public skill names, exact Markdown paths, paths relative to the active public skill and headings are supported. Repeated reads return their status without adding content. Unknown paths and headings report lookup errors. Two consecutive navigation turns without a new read, a fifth navigation request, an invalid tool, an exhausted budget or a transport failure censors the cell.

The first substantive operation and all its user-facing questions determine the observed endpoint. A project selection question or a specific project-metadata lookup can qualify. A confirmation requires a known selection. Positive credit requires delivered instructions from the expected owner and a delivered G0 passage identifying the project gate. Asking for a project and a PRD, sprint stories, existing task IDs or another later input is mixed. A project question may mention later work as its purpose. Later-only actions, contradicted selections, indeterminate actions and censored cells have separate outcomes. A submitted target lookup records the intended operation. The simulator does not execute it or infer a resolved project. The declared route has its own field.

The report includes all scheduled cells, completed pairs, family and arm counts, questions and the nearest-rank 95th percentile of library bytes before the first observed action. Library bytes count the UTF-8 catalog and newly delivered resource text. Tool wrappers, repeated serialization and undelivered outputs are excluded. Inspect individual operations and supporting reads when a wording is ambiguous.

## Run locally

From the repository root, select an output directory outside the checkout. The following commands require Git, Node and Python 3.10 or newer. On Windows, use `py -3` or an installed Python 3 interpreter. The synthetic fixture runs the same collection and scoring code locally. Its receipts carry a synthetic usage label. These commands require no credentials, provider account or previous study data.

```sh
pilot=authoring/evals/product-routing/pilot.py
node --test test/e2e/product-routing-pilot.test.mjs
python3 -B "$pilot" register --repo . --revision HEAD --out "$routing_output"
python3 -B "$pilot" simulate --repo . --out "$routing_output"
python3 -B "$pilot" report --repo . --out "$routing_output"
```

Registration snapshots the revision and seals the sources, schedule, method and pricing. A live campaign supplies `collect` with its explicitly funded shared ledger, reserved headroom and the pinned official OpenAI Responses transport. The collector obtains the prospective input count, reserves worst-case charges for each generation, preserves unpaid or ambiguous holds across restarts and accepts a single response per reservation. All arms and models share that ledger. Funding policy, transfer authorization and access credentials belong to the campaign operator.

For a captured live study, keep the registration, source objects and private `runs` directory together. Supply the portable ledger receipt for independent offline pricing and request-hash replay. The summary, per-trial operations and pairs are written alongside the capture.

```sh
python3 -B "$pilot" report --repo . --out "$routing_output" --ledger-receipt "$routing_output/ledger-receipt.json"
```

Replay reconstructs the first action, delivered groups and resource bytes from the returned function calls and their matched outputs. It rejects a cached endpoint, byte count or terminal status inconsistent with those receipts. A compatible older capture retains its original results and receives the newer audit under `verified-replay`. The summary identifies the post-collection audit version.

The current G0 scorer treats a single project lookup that also reads child tickets or sprint stories as mixed. A lookup that defers reading those sources until later stays at G0. Normal replay uses the registered scorer. Add `--rescore` to the captured-study report command to write the current score separately under `sensitivity-replay`.

The current score also distinguishes requesting a project name or path from immediately requesting a PRD or sprint stories. A promise to use those sources after project selection stays at G0. This wording refinement came from reviewing captured first actions and is labeled as a post-review sensitivity when applied to older output.
