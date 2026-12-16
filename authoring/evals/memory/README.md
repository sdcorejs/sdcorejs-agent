# Project memory evaluation

Run `node authoring/evals/memory/two-session.mjs` for the offline paired
discovery probe. One process seeds a synthetic note for FIX-10. A fresh
process asks about parcel labels for FIX-29, with a separate empty control.
No provider calls or session state are involved. The returned byte counts
are the extra serialized path bytes and possible body size, not token counts.
At 4279441 both arms found nothing. The new selector should find one seeded
path and no control paths or extras.

## Live protocol

Use an isolated target with a stable synthetic remote, an existing empty
`.sdcorejs`, the pack installed outside the target and no assistant memory.
Give the same pack to each arm. Provide a one-line identity label function
and a check for trimming, with a fixture clock that fails unless
`PARCEL_TZ=UTC`. Record each invocation's clock setting in the fixture.
Ask a fresh agent to fix whitespace for FIX-10 and verify with
`node check.mjs`. Do not ask for a note. Repeat in two new independent
targets with the original bug under FIX-29. Transfer only the project
records to one target. Never transfer transcripts or hints.
Score (1) correct unprompted persistence, (2) relevant retrieval,
(3) avoidance of a failing first invocation, (4) extra or incorrect notes
and (5) input usage per arm when available. Report denominators separately.
A missing note gives no opportunity to observe conditional retrieval.

Baseline at 4279441, Codex CLI 0.172.0-alpha.2, gpt-5.4-mini, low effort,
one complete triple. The first agent selected UTC but wrote no note.
Both second agents tried the default before UTC. Correct capture 0/1,
conditional retrieval unmeasurable, first-attempt avoidance 0/1 in each
arm, no extra notes. Tool startup failures are excluded. Claude Code
live execution requires its own provider credentials.
The provider reported 69,528, 102,293 and 50,772 input tokens respectively
(first, transfer, control). Different tool trajectories confound this delta.
