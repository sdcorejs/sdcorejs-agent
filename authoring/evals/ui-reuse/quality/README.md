# 1.1.8 pre-merge recheck

**Hold release.** The candidate starts at 1.1.7 (`46749f5f`). No merge, tag or
publication occurred. This [sanitized receipt](results.json) supersedes
[revision D](../advanced/README.md) for the installed skills. It retains the
earlier explicit-invocation trial as a diagnostic. The two revisions use
different Review descriptions.

## What changed

- All 25 workflows have more specific usage, recovery or routing guidance.
  Review now asks the host to open its instructions even for a short,
  scoped review. Entry and approval requirements remain in force.
- Five skill folders now carry their linked Markdown guides locally. The
  generator follows transitive links once per skill, keeps anchors and
  sends links to scripts, images and templates back to the common pack.
  The 135 generated guides per layout come from the same canonical
  resources. Removing the last link clears obsolete guides. A directory
  redirected by a symlink fails before refreshing that skill.
- Next.js no longer repeats one preamble across ten guides. The parent
  skill still owns dispatch. Fixed example links and escaped JSON-LD before
  rendering. The Windows inventory example resolves the user's Documents
  folder dynamically. Runtime Cleanup operations did not change.
- The tarball grew from 2,551,519 bytes in D to 2,632,755. The measured
  bootstrap grew from 19,787 to 19,806 bytes, below the original 20,173-byte
  budget. See [communication measurements](../../../../VALIDATION.md#ui-capability-discovery-measurements).
  The installed command and tests do not require the authoring tools.

## NVIDIA checks

| Check | Outcome | Scope |
|---|---|---|
| Quality, 0.9.0 and 1.4.0 | 25/25 in each, 90.5 and 92.3 out of 100 | Both report incomplete publication eligibility |
| Tier 1 without a model, 1.4.0 | 22 passed, 3 failed | Angular, Cleanup and Next.js security coverage |
| Live Tier 1, 1.4.0 | 21 passed, 3 failed, 1 incomplete | All 25 rubrics and schema checks passed. Security remains open for four skills |
| Live Tier 1, 0.9.0 | 15 passed, 10 failed | Five input rejections, four rubric misses and one further security failure |
| Tier 2, 0.9.0 | 25/25 | Catalog check passed with five medium similarities. No high or critical pair |

SkillEvaluator 0.9.0 remains the recorded tool. Version 1.4.0 was tested
separately. The original threshold, unmodified skill folders and standard
scanners were used. The live judge was `gpt-4.1-mini`, with
`text-embedding-3-small` for similarity. Reports were reused only when
all files within the scanned skill matched byte for byte. The comparison
includes the latest result per exact input, never the best of repeated
scores. The catalog was checked on the complete final tree.

### Open findings

The wider Markdown coverage exposes security findings that an earlier
scan of the smaller skill folders did not evaluate. In 1.4.0 the live
reports contain 22 high occurrences and zero critical occurrences. These
are scanner results. Their counts do not establish 22 distinct defects.

| Skill | Evidence from 1.4.0 | What still needs verification |
|---|---|---|
| Angular | Incomplete. Parse limit in `admin-screens.md` and an obfuscation signal in `form-sections.md` | Reproduce the two parser stops independently and inspect the flagged text in context |
| Cleanup | One high AE1 on `post-merge.md` due to incomplete text analysis | Resolve the scanner's obfuscation signal separately from native file-operation tests |
| Next.js | Five high AE1 occurrences across four guides and one OH1 on the JSON-LD sink | Check the parser limits in contact form, content, OG preview and SEO. Verify the rendered server output with hostile text. The escaping regression already checks a closing script tag and round trip, but SkillSpector still flags the sink |
| Simplify | Fifteen high TP4 occurrences | Review embedded examples against the tool inventory. Check example behavior and referenced helpers independently before any upstream classification request |

Reference warnings also include example project paths and field names.
All linked local Markdown and asset paths resolved across three layouts.
No warning was suppressed and no evaluator rule was relaxed.

The 0.9.0 rubric collector rejects a linked file over 3,000 bytes in
Angular, Cleanup, Design, Next.js and Simplify. Version 1.4.0 read all
135 local guides. The old collector needs a reviewed upgrade or genuinely
smaller guides that preserve the content. The pinned judge gave 6/10 for
recovery in Brainstorming and Repair Loop and for examples in Parallel
Dispatch and Review. It also flagged Product's read-only project validation
example as TP4. These results vary by evaluator and sample. The original
[diagnostic projection](../advanced/README.md) did not count toward any
result above.

## Review and live UI trials

The [ten original tasks](../review-cases.json) include one arithmetic
control, leaving nine positive activation opportunities. Each trial used
one attempt per arm, Codex `gpt-5.4-mini`, Harbor 0.25.0, local Bubblewrap
isolation and the 0.9.0 judge configuration. Each row has 20 scored attempts.

| Trial | Goals with / without | NVIDIA activations | Exact inline attachments |
|---|---:|---:|---:|
| D, original | 9 / 9 | 4/9 | 0/9 |
| D, explicit diagnostic | 10 / 9 | 0/9 | 9/9 |
| Revised description pilot | 9 / 10 | 2/9 | 0/9 |
| Current description, original tasks | 10 / 9 | 7/9 | 0/9 |

The last trial reported “skill helps” and a 10 percentage point pass-rate
difference. The missed activations were `boundary` and `offline`. The small
sample cannot establish reliable automatic use. In the earlier explicit
trial, the host supplied the exact skill body on all nine positive tasks.
NVIDIA observed no activation and withheld a lift verdict.

The local [diagnostic](../advanced/activation.py) now calls NVIDIA's
`summarize_skill_activation` on positive with-skill rewards. It rejects
incomplete evidence, including unsupported traces with positive execution
credit. Separately, it matches an extra user turn containing the exact
manifest after the recorded prompt and before the agent response. An
attachment shows availability only. Use trusted retained runs and their
corresponding manifests, and keep trajectories private.

```sh
python -B authoring/evals/ui-reuse/advanced/activation.py "$run_directory" "$trial_manifest"
```

The [UI A/B](../live-cases.json) used the same 15 cases twice per arm.
The release passed 15/30 and the candidate 27/30. The three individual
misses involved an omitted grouping suggestion (E), speculative API
names while offline (G) and a missing behavior test for a bypassed wrapper
(K). The [protocol](../README.md#reproduction-and-billing) supplies the
assigned skill directly. It does not measure activation. Generator input
was 84,026 tokens for 1.1.7 and 149,092 for the candidate, up from 144,532
in D. This test deliberately includes the full applicable UI guidance.
The runtime bootstrap measurement above covers a different input.

## Validation and reproducibility

The main repository phase passed 1,522 tests with three skips. All three
require the installed CLI or browser setup. The installed UI suite passed
261/261 in isolation after an earlier run under load timed out on a
Chromium navigation, failing the subtest and its parent. No assertions or timeouts changed. Angular, NestJS
and Next.js contract suites passed 11, 27 and 13 tests respectively.
The ten deterministic scenarios passed. Mirror, executable reference,
text hygiene, skill authoring and UI/UX checks passed. The 16 offline
Python tests passed on 1.4.0 and the five activation tests also passed on
0.9.0. The independent review covered the source manifest, mirror tests,
activation accounting and the final directory redirection regression.
The Next.js golden suite passed 2/2. Other golden and platform results
belong to their original revisions.

From a disposable checkout, stage the candidate in the local index and
run the following against the released base to reconstruct the 609-file
audit manifest. It excludes this new report and its parent index.
The installed tree hash uses LF-terminated `sha256sum` rows with paths
relative to the installed skills directory, sorted by path in C locale.

```sh
git diff --cached --name-only -z 46749f5fd4b0e053fffd256e5a99467d5c690b2a -- . \
  ':(exclude)authoring/evals/ui-reuse/README.md' \
  ':(exclude)authoring/evals/ui-reuse/quality/**' |
  LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
node scripts/sync-skills.mjs --check
node --test test/e2e/mirror-refs-resolution.test.mjs authoring/evals/ui-reuse/*.test.mjs
python -B -m unittest discover -s authoring/evals/ui-reuse/advanced
skillevaluator quality-check codex/skills
```

Use 1.4.0 for the offline Python suite. Follow the [original commands](../README.md#advanced-nvidia-checks)
for individual Tier 1, Tier 2 and catalog checks with the versions in
the table. Live trials need separate budget controls. The cumulative
local estimate for all revisions is USD 5.41615044 in metered calls
plus USD 0.62764210 reserved for 13 calls with uncertain usage, up to
USD 6.04379254 against USD 10. The provider invoice may differ from this estimate.
The local API processes were stopped.

## Windows Cleanup handoff

This suite remains deferred. Use a fresh checkout of the candidate source
on the Windows test host, including tests and the lockfile. The npm
tarball alone lacks the repository suite. Use native PowerShell, a local
trusted drive and local temporary directory, Git, Node 22.22.3 or a
compatible version from `package.json`, npm 10 and installed CPython
3.13. The Python launcher example below selects that interpreter for
the storage and workspace tests. The native file helper uses Windows
PowerShell. No live provider is needed.

```powershell
node --version
npm.cmd --version
git rev-parse HEAD
git status --short
$env:SDCOREJS_CLEANUP_PYTHON = py -3.13 -c "import sys; print(sys.executable)"
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $env:SDCOREJS_CLEANUP_PYTHON -PathType Leaf)) {
    throw 'Select an installed CPython executable'
}
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
$log = Join-Path $env:TEMP ("cleanup-" + [guid]::NewGuid() + ".log")
npm.cmd run test:e2e:cleanup 2>&1 | Tee-Object -FilePath $log
$code = $LASTEXITCODE
Write-Output "Cleanup exit $code. Full log at $log"
if ($code -ne 0) { throw 'Inspect the first failed fixture' }
```

Keep the exit code, source revision, pass/fail/skip totals and first
sanitized failure. The suite operates on test fixtures. Windows uses
its own native branch and reports POSIX-only checks as skipped. Linux
ext4 and macOS APFS still need independent evidence. The earlier 110
failures occurred on both 1.1.7 and D with the sandbox Python and
OverlayFS restrictions. No native Cleanup rerun is claimed here.
