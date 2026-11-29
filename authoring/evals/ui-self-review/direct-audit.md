# Independent audit of direct UI completion

At `3b77d7c19fbd425657a8faa06e03194b5def6e59`, the npm command and the project-installed Node helper each passed the same 100 checks. In 62 cases per installation, the library and command agreed on the receipt and exit disposition. All nine installed consumer tests passed. The auditor verified all 552 files in the packaged skill tree against the Git checkout and release manifest, including the repository’s Windows line-ending rule. [Source and results](direct-audit.json)

## What the browser showed

Chromium opened a fictional catalog at 960 × 700 CSS pixels with 676 pixels of usable content width. The auditor measured the visible characters before selection, saved a screenshot, clicked the second option by its full accessible name and checked which product was selected. Short names worked on both builds. In the boundary fixture both long names began with “Fictional Alpine Canvas Edition” and differed at “Small” or “Large”. A 120-pixel label clipped both suffixes. The repaired layout showed them both. The click succeeded in all four runs.

| Input or change | Observed completion |
| --- | --- |
| Finish claim on the clipped build | Both historical execution channels printed complete. The candidate returned `partial/FAIL`, including when only the browser supplied the failed observation. |
| Same task after repair | Current matching measurements and critique returned `complete/PASS`. Missing proof or the wrong fixture, persona, route, device, source or environment kept delivery partial. |
| Conflicting or weakened evidence | Conflicting current captures kept delivery partial, including repeats at the same artifact URI. An actor changing the observer’s accepted handoff criterion received exit 2. |
| Existing constraints | An outstanding Core UI or CSS source check kept the work partial. Failed or stale functional verification kept delivery partial even when the visual check passed. Native and portable interim handoffs remained usable. |
| Proportional checks | Backend, test and conventional repository-documentation changes returned `complete/NOT_APPLICABLE`. A local spelling fix with a documented minor impact did the same. |

The installed finish instructions direct the implementer to repair an observed failure and reopen the same route, fixture, state and width after testing. A host that sends free-form chat depends on the executor invoking the check. The auditor exercised supplied captures and both fixture builds. Automatic host activation and autonomous model repair remain outside these results. [Finish instructions](../../../_refs/shared/ui-self-review.md#direct-completion)

## Repeat the public checks

Run from the audited checkout with the repository dependencies installed. The public replay verifies its retained capture hashes and issues terminal claims for the nine archived worktrees. The auditor reproduced the committed report byte for byte. Seven worktrees had an observed failure and two lacked a usable render. All three calibrated material-UI controls passed. [Replay method](direct-replay.md) · [Expected report](direct-replay-results.json)

```sh
work=$(mktemp -d)
mkdir -p "$work/base" "$work/consumer"
git archive 2bcc38b9338a6bb428fd48c4b239dfaaca04284c codex/skills | tar -x -C "$work/base"
node scripts/release.mjs build --preview --tag 1.1.0 --out "$work/preview" > "$work/manifest.json"
npm install --prefix "$work/consumer" --offline --ignore-scripts --no-audit --no-fund \
  "$work/preview/sdcorejs-agent-1.1.0.tgz"
skills="$work/consumer/node_modules/sdcorejs-agent/skills"
SDCOREJS_UI_SKILL_ROOT="$skills" node --test test/e2e/ui-self-review-consumer.test.mjs
node authoring/evals/ui-self-review/direct-replay.mjs \
  authoring/evals/ui-self-review/direct-replay-evidence "$skills" \
  "$work/replay.json" "$work/base/codex/skills"
cmp "$work/replay.json" authoring/evals/ui-self-review/direct-replay-results.json
```

## NVIDIA SkillEvaluator

SkillEvaluator 0.9.0 ran Tier 1 with `--no-llm` on ten installed skill directories. Each skill had the same score, exit code and findings as its baseline. Nine exited 1 for missing author metadata. SkillSpector also reported incomplete coverage on `sdcorejs-test`. The Simplify skill exited 0 with a quality score of 98.2. The packaged Claude plugin exited 1 with incomplete publication evidence and failures in the schema and security validators. The auditor made zero model calls. NVIDIA Tier 2 and Tier 3 were outside this audit. The JSON receipt names all ten skills and records the scanner limits. [Static results](direct-audit.json)

```sh
skillevaluator tier1 "$skills/sdcorejs-execute-plan" --no-llm -r json -o "$work/execute-plan"
skillevaluator validate "$work/preview/claude" --type plugin --tiers 1 --no-llm \
  --continue-on-failure -r json -o "$work/plugin"
```
