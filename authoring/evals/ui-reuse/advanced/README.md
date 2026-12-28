# Review and NVIDIA evaluation follow-up for 1.1.8

**Historical snapshot of revision D.** See the [subsequent audit](../quality/README.md)
for the current package, activation evidence, remaining checks and cost. All
references to the final build below describe revision D.

**Hold release.** Review passes both live Tier 1 checks. The remaining
pack failures, automatic invocation and the native Cleanup run are still open.
[Evidence](results.json) contains sanitized run identifiers, hashes, scores
and the cumulative budget. The earlier [UI evaluation](../README.md) and
its two JSON receipts describe the previous preview.

## What changed

The release input changed only in Review, its three generated mirrors and
the measured communication totals. The installed tarball matches
`codex/skills` byte for byte. The other 24 installed skill trees and the
shared resources match the earlier preview. The projection helper and its
tests live under authoring and stay out of the installed pack.

Review distinguishes a supplied-evidence question from a repository
inspection, limits every finding and check to the requested dimension,
and separates defects in the shipping code from drawbacks of an unused
alternative. A supplied excerpt cannot establish a governed gate or a formal
score. Worked examples and recovery paths cover missing guides, tests that
never started and moving revisions. The resource resolution rules, read-only
boundary and explicit report permission remain in place.

The first example-only pilot scored 81.4 and missed the error-handling
minimum. Adding recovery steps gave 85.9. The scope correction gave 80.5,
but twice the model treated an unused control as if it had shipped.
The final version corrected that mistake. Four focused repetitions each
of K and O passed before the full comparison. These are development runs.

## Live UI comparison

The [original 15 tasks](../live-cases.json), rubric, models, token limits
and reversal of submission order described in the
[earlier protocol](../README.md#reproduction-and-billing) were unchanged.
Each case ran twice per arm. The final released/candidate totals were
**16/30 and 25/30**. The two prior development comparisons were 16/26
and 17/23, all out of 30. The model saw the assigned skill text directly.
Repeated cases and stochastic generation limit generalization.

One candidate answer each missed A (secondary actions), C (parallel menu
state), E (a new interaction), H (verification coverage) and K (explicitly
restore the wrapper). K correctly blocked the lost permission and audit
checks. O passed both times. The other skills have identical installed
inputs, so changes in their sampled grades cannot be attributed to Review.

## Unmodified installed skills

| Check | Result | Interpretation |
|---|---|---|
| 0.9.0 Tier 1 without a model | 25/25 | The independent Review run scored 91.5/A. Twelve validators completed. No high or critical finding. Publication remains incomplete. |
| 0.9.0 live Tier 1 | 1/25 | Review scored 80.9, with example and recovery scores of 8 and 7. The 24 unchanged skills retain the prior results. |
| 1.4.0 live Tier 1 | 1/25 | All skills were evaluated in an isolated upgrade experiment. Review scored 81.8. Five input rejections, 18 numeric rubric failures and one security-only failure remain. |
| 0.9.0 Tier 2 | 25/25 | Rechecked Review and reran the catalog comparison. Five medium similarities, no high or critical similarity. |

Both live Tier 1 runs used `gpt-4.1-mini` with the stock criteria and
thresholds. The additional 1.4.0 run leaves the repository pin unchanged.
It ran all 25 original folders, then replaced only Review's result after
its content changed. Of the 18 numeric rubric failures, 17 missed examples
and eight missed recovery. These reasons overlap. Start with real requests,
expected outputs, missing prerequisites and a safe retry or stop decision
specific to each workflow. AI Agent, NestJS, Repair Loop and Using Skills
also merit a routing or workflow review.

### Security

The 1.4.0 LLM security scan returned 21 high TP4 findings across
Brainstorming (1), Debug (1), Git (3), Product (1) and Simplify (15).
The previous version returned 20 across the same set except Product.
The rationales compare individual setup, status or example fragments
with the entire workflow. For Product the example invokes
`_refs/product/task-breakdown/check.mjs`, a validation entry point.
The folder-level scan does not establish the behavior of sibling modules.

Keep these findings open. Trace the invoked helpers separately, then submit
a minimal reproducible scanner case that distinguishes illustrative snippets
from registered tools. A metadata-only comparison cannot resolve the
question. No waiver, suppression baseline or threshold change was applied.
The independent static scan also retained reference caveats on two
illustrative paths and a sibling guide in Review. The guide's heading exists.

### Markdown input failures

Both versions reject Markdown links that leave a single skill directory.
The installed pack puts shared documents in a sibling `_refs` folder.
Version 1.4.0 increases the linked-content budget from 30,000 bytes to
1 MiB and still enforces that root. The original five inputs remain blocked.

The offline helper copies the transitive Markdown graph from the installed
pack into a fresh directory. Only direct shared Markdown link destinations
in the manifest move. Anchors, labels, executable paths and document
contents remain intact. It rejects ambiguous mappings, symlinks, missing
files, unexpected roots and over-budget graphs. It reads no API key.
The tests compare collected Markdown against the 1.4.0 collector.

| Derived input | Linked files | Bytes | Rubric only |
|---|---:|---:|---|
| Angular | 53 | 464,581 | 87.3, passed |
| Cleanup | 5 | 64,107 | 78.6, examples below minimum |
| Design | 2 | 16,668 | 80.9, recovery below minimum |
| Next.js | 40 | 360,541 | 86.8, passed |
| Simplify | 67 | 499,478 | 82.7, passed |

These five results diagnose the blocked inputs. They do not qualify the
installed skills or exercise executable dependencies. A release fix would
need either declared pack-root support upstream or reviewed self-contained
resources generated by the normal build. Check the resulting package and
all installers, run full raw Tier 1 again, and account for duplicated
guidance before adopting a layout change.

From the repository root, use an isolated Python environment with
`skillevaluator[all]==1.4.0` for the offline checks.

```sh
tool=authoring/evals/ui-reuse/advanced
python -B "$tool/test_stage_rubric.py"
scratch=$(mktemp -d)
for name in angular cleanup design nextjs simplify; do
  python -B "$tool/stage_rubric.py" "codex/skills/sdcorejs-$name" \
    "$scratch/sdcorejs-$name" || exit 1
done
```

For an authorized live diagnostic, configure the model provider and spending
controls separately. Run `skillevaluator tier1 rubric-eval "$scratch/sdcorejs-angular" -r json -o "$scratch/reports/angular"`
and repeat for the remaining four names. Keep these reports separate from
the original-folder results.

## Review activation and scope

The [original ten cases](../review-cases.json) include nine positive cases
and one arithmetic control. All five complete paired runs below used
SkillEvaluator 0.9.0, Harbor 0.25.0, isolated local Bubblewrap, Codex
`gpt-5.4-mini`, a `gpt-4.1-mini` judge, three concurrent workers and one
attempt per arm. Each completed 20 scored attempts. Shared siblings were
absent inside these isolated trials. A zero process exit shows completion.
Use the quality verdict to decide readiness.

| Input and revision | Goals with / without | NVIDIA positive activations | Exact inline skill on positives | Verdict |
|---|---:|---:|---:|---|
| Original B, recovery examples | 9 / 9 | 7/9 | 0/9 | Failed |
| Original C, separate supplied-evidence route | 9 / 9 | 4/9 | 0/9 | Failed |
| Original D, final | 9 / 9 | 4/9 | 0/9 | Failed |
| Explicit X, revision C | 10 / 9 | 0/9 | 9/9 | Inconclusive |
| Explicit XD, final | 10 / 9 | 0/9 | 9/9 | Inconclusive |

In the final original run both arms mentioned typography during a
keyboard-only review. Review was never read on that case. The aggregate
scores were 0.9750 and 0.9628. The +0.0122 difference is descriptive.
The failed goal determines the failure. In revision B the agent read
Review on that case and still searched for peers and included typography.

For the explicit diagnostic only, prefix each positive task in **both**
arms with the literal skill invocation and two line breaks. Leave the
control, assertions and expected outputs untouched. A user who needs
Review reliably can invoke `$sdcorejs-review` directly in Codex.
On both revisions the host supplied the exact manifest inside a
`<skill>` message for all nine positives. Neither the control nor any
without-skill trajectory received it. Both explicit runs passed the
keyboard task with Review. The evaluator still reported no activation
and withheld a verdict. Inline availability alone cannot prove compliance.

To reproduce, copy the installed Review folder into two separate trial
directories, each named `sdcorejs-review`. Put the original case file at
`evals/evals.json` in the first. Create the second file from it with the
following transformation. Use the original Tier 3 commands with
`--n-concurrent 3 --harbor-keep-jobs`, separate results directories, and
strict validation on both datasets. Keep raw trajectories private.

```python
import json
from pathlib import Path

data = json.loads(Path("authoring/evals/ui-reuse/review-cases.json").read_text())
for case in data["evals"]:
    if case["expected_skill"] == data["skill_name"]:
        case["prompt"] = "$sdcorejs-review\n\n" + case["prompt"]
target = Path("explicit/sdcorejs-review/evals/evals.json")
target.parent.mkdir(parents=True, exist_ok=True)
with target.open("x") as output:
    output.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
```

A durable evaluator fix should recognize an authenticated host attachment
bound to the installed skill and revision, in addition to observed file
reads. A task containing a pasted skill name or markup is insufficient.
Keep attachment, actual compliance and automatic discovery as separate
measurements. Recheck against the original dataset after any upstream fix.

## Verification and cost

The [manifest recipe](../README.md#validation-record) now yields the
207-input hash recorded in `results.json`. Append the two lines from
`sha256sum authoring/evals/ui-reuse/advanced/*.py` in C locale before
hashing for the independent 209-input manifest. Reports stay outside
these manifests. The independent auditor checked the 209 inputs before
and after, confirmed all mirrors, ran 53/53 focused Node tests and
11/11 Python tests, and independently verified graph contents and
source digest stability under edits during projection.

The same ledger covers the earlier preview, every follow-up, provider
checks, embeddings, retries and judges. Provider-reported tokens imply
USD 3.78480163. Thirteen calls lacked conclusive usage, including HTTP
failures. Their retained USD 0.62764210 brings the conservative estimate
to USD 4.41244373 of the authorized USD 10. The local cutoff was USD 9.90.
These estimates use standard API prices. No credential is stored here.

The disposable release checkout included all new source files in its index.
The local package was built, installed and compared to the generated tree.
The repository checks below use that same source. Counts overlap.

| Check | Outcome |
|---|---|
| Source and generated UI scenarios | 15/15 each for canonical, Claude, plugin, Codex and the installed package |
| Authoring, UI/UX, deterministic checks and text, reference and mirror checks | Passed |
| Default `npm test` | Exit 1. Main tests 1,520 passed and three skipped. Cleanup 99 passed, 110 failed and three skipped. The same failures were observed on 1.1.7. The sandbox rejects the Python path and the native filesystem preflight rejects OverlayFS. Recheck on a supported native runner. |
| Installed UI browser suite | 261/261 separately. A reload timed out in the earlier combined repository run. The separate run used the original timeout and assertions. |
| Angular, NestJS and Next.js golden suites | 2/2 each. The default sandbox prevented ChromeHeadless startup. Angular passed with the system Chromium sandbox on the host. |
| NestJS checks | 27/27 |
