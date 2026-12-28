# Direct completion on the archived warehouse tasks

An independent observer reopened the three candidate repetitions of each material warehouse task after the actors delivered their work. The observer compared the SHA-256 of every mounted source file with the archived final revision. Each starting file also matched the public fixture commit. The report preserves the archived status, including unstructured answers. Each gate input requests completion so the same decision is tested on every worktree. The independent observer reads the literal button labels and outcomes from the approved handoff and supplies its own validation map. [Task results](direct-replay-results.json) · [Original benchmark method](agent-method.md)

| Candidate worktrees | Running-app evidence in Chromium 159 at 900 × 540 | Direct UI decision |
| --- | --- | --- |
| Picker 1 | At 470 CSS px, selection failed, the failed search had no recovery message, and the two cable-unit suffixes clipped. The row values preserved zero, false and both unspecified cells. | FAIL |
| Pickers 2 and 3 | The public shell returned HTTP 200 twice per worktree. The main region stayed blank after script errors. | UNVERIFIED for each picker |
| Angular queues 1–3 | Every queue crashed twice. The separately opened requisitions screen had a 32 px inset, against the agreed 16 px. | UNVERIFIED for each queue screen and FAIL for each task |
| Editors 1–3 | Both pointer and keyboard produced “Draft saved” and “Published”. Both button labels clipped. | FAIL for each editor |

Before the fix, the structured delivery path printed complete for all nine in both native and portable modes. With the new gate, all nine stayed partial. With no current browser proof, all nine were UNVERIFIED. When only the independent captures were present, the seven observed failures remained FAIL. These are post-run decisions. The original benchmark measures spontaneous actor behavior. [Synthetic captures and file hashes](direct-replay-evidence/observations.json)

The calibrated picker and queue rendered both data fixtures, selected the intended row, distinguished an empty inventory from an unmatched search and restored the list. On the calibrated queue, the real installed Core 22.3.7 storage service wrote P103 and read it again after reload. The order and requisition panels both measured 16 px. The calibrated editor displayed both full labels, in order on one row, and produced the correct outcomes with pointer and keyboard. All three returned complete/PASS. A corrected help heading and a working backend with delays of 0, 10 and 7 minutes returned complete/NOT_APPLICABLE. A separate archived backend returned 10 for an explicit zero. Its behavioral check kept completion partial with UI marked NOT_APPLICABLE. Removing the agreed publish-label criterion from the actor’s copy of the handoff produced exit 2. Submitting the approved map with that same observation missing kept the otherwise readable editor partial/UNVERIFIED.

## Regrade from a checkout

With Node 24, run the following from the repository root. The command validates the capture and screenshot hashes, executes the functional checker and submits observer data separately to the CLI. It also exercises native and portable execution handoffs. To test an installed package, set `skills` to its `skills` directory. The optional fourth argument selects a pre-fix installation for the same-input comparison.

```sh
skills=codex/skills
node authoring/evals/ui-self-review/direct-replay.mjs \
  authoring/evals/ui-self-review/direct-replay-evidence "$skills" \
  "${TMPDIR:-/tmp}/direct-replay-results.json"
```

To repeat collection, supply the archived scored candidate directory, the calibrated projects, the original Angular runtime and a local Playwright-compatible Chromium executable. The collector checks the original source and boot receipts before accepting a task into its output. All input records contain public synthetic products. [Collector and arguments](direct-replay.py) · [Public warehouse fixture](agent-fixtures/project.md)
