# Independent authoring audit of 305cd529

**Changes required.** The focused repository suites passed. An independent
order-invariance check failed for equivalent accepted rules. Angular also
failed NVIDIA Tier 1. No finding or check was waived.

## Revision and scope

| Binding | Value |
| --- | --- |
| Base | `ca14eb295e06204fb65e3230a43bec90c55124b3` |
| Focused delta starts after | `80e5189d210dd8afbb4164434118d4f4f9b0194e` |
| Audited commit | `305cd5295c834397c012d35ebaaeb8681075b4ac` |
| Audited tree | `6545e503a65fee61454acf853f8b862d0d648e52` |
| SHA-256 of the 165-file ledger | `fbe47541e81d3b0bf5a718e1582aed4dd1d2b1fd3cd7a7d40882708fc606aaa6` |
| Deterministic authoring source SHA-256 | `5d3b6d65f52c21f0263e43d486c7b084164029867a126110aa41bece0b9d5015` |
| Deterministic authoring contract SHA-256 | `17c476544a42a72d332fc720e605128073f835d402ad553f800f4bc1be2c0785` |

The ledger matched the complete set of paths changed since the base. All
165 digests matched before and after the checks. The checkout was clean.
The focused delta covers Core reference lookup and convention precedence,
including generated mirrors and regression tests. Wider checks covered the
portal table contract, NestJS acceptance steps, module E2E ownership, repair
classification, risk evidence, completeness decisions and UI peer pins.
The ledger binds all changed files. Manual review was limited to these areas.

## Findings

**Medium · Review rejects a valid rule citation depending on input order.**
In `_refs/shared/convention-contract.mjs`, the equal-value branch of
`resolveEffectiveRules` retains the first ID. Lines 991–995 of
`hasApplicableRule` order by authority and scope and then accept only the
retained ID. With two valid, current, required, repository-scoped
`approved-specification` rules, give both the same owner, category, concept,
semantic role, public API boundary and canonical value `plural`. Give them
different IDs `api.plural` and `api.collection`. Keep a violation citing
`api.plural` unchanged. Both rules passed `validateConventionRule`.

| Accepted rule order | Review | Repair and Ship on both channels |
| --- | --- | --- |
| `api.plural`, `api.collection` | Reviewed | Transferred |
| `api.collection`, `api.plural` | Blocked | Blocked |

After resolving conflicts, accept equivalent citations at the winning
authority and specificity, or define a deterministic policy for the tied IDs.
Add both input orders to the review and handoff tests. Preserve the rejection
of contradictory equal-rank rules, duplicate IDs and superseded citations.

**High · Angular Tier 1 failed and scanner coverage remains incomplete.**
The security validator reported six High findings, zero Critical findings
and a partial SkillSpector analysis. The following locations are relative to
`codex/skills/sdcorejs-angular/`.

- `SKILL.md:171` triggered AE1 for partial analysis of
  `references/angular/write-code/admin-screens.md`. SkillSpector also reported
  unresolved references at `SKILL.md:62,96`, a static parse limit and an
  obfuscated-instruction diagnostic. Review the scanner's reference handling
  and parsing of the full artifact, then repeat the scan.
- `references/adlc/lifecycle.md:193` triggered MP3 on wording that explicitly
  prohibits silently deleting history.
- `references/angular/write-code/admin-screens.md:110,260,617,717` triggered
  four TM1 findings on documented DELETE endpoints. Each example specifies a
  permission and confirmation. Both referenced Markdown files were unchanged
  from the base. These contextual checks do not resolve the scanner failure.
  Preserve the guards and verify the findings with complete scanner coverage.

**Advisory · Skill descriptions and metadata.** The seven quality reports
flagged optional version and tag metadata. Explore also exceeded the
recommended token estimate. Review opportunities to move detailed examples
into existing references while retaining dispatch boundaries. All seven met
the default quality threshold.

## Behavioral checks

- Both Core package names retained exact reference lookup with a missing
  metadata name. Generation and installed-API lookup stayed blocked. A
  different name or a lock mismatch blocked exact lookup. Matching identity
  restored generation. Tests also exercised npm, pnpm and Yarn, sibling and
  hoisted packages, framework peers, actual imports and stale importers.
- Thirteen additional convention cases exercised explicit overrides, equal
  rank conflicts, module specificity, other modules, stale rules and duplicate
  IDs. They passed Review and 104 handoff checks across both findings fields,
  both consumers and native and portable channels. The separate equivalent-ID
  case above failed. An observed candidate cannot authorize a repair.
- Portal fixtures distinguish stable, compatible selections from deprecated
  versions and prereleases, and distinguish `quickSearch` from `search`.
  They reject ambiguous declarations, incorrect archive digests and existing
  workspaces. Source inspection confirmed the selected archive's exported
  declaration and lock integrity checks.
- NestJS generation guidance and the verification script require separate
  installed-runtime and Blueprint preflight checks on the same output.
  Module authoring tests keep portal execution separate from ownership,
  including conflicting portal identities and unavailable module checkouts.
- In-scope technical disproof wins over redundancy and carries no write
  authority. Risk checks reject stale, contradictory or duplicated evidence.
  Paging tests exercise the last row beyond the effective cap, server
  clamping, later failures, explicit refusal and independent aggregates.
  The UI workflow test checks aligned Angular and Material peers and strict
  installation flags.

## Commands and results

Node `v24.22.1`, npm `10.9.2`, Python `3.13.5` and NVIDIA SkillEvaluator
`0.9.0`. Paths below use `$A` for the private audit folder, `$L` for the
ledger and `$S` for the installed skill root. Each row records the exit code.

| Command | Exit | Result |
| --- | ---: | --- |
| `git rev-parse HEAD HEAD^{tree}` | 0 | Matched the supplied revision and tree |
| `git merge-base --is-ancestor ca14eb295e06204fb65e3230a43bec90c55124b3 HEAD` | 0 | Base confirmed |
| `git merge-base --is-ancestor 80e5189d HEAD` | 0 | Delta confirmed |
| `git diff --name-only ca14eb295e06204fb65e3230a43bec90c55124b3 HEAD` | 0 | 165 matching paths |
| `git diff --check ca14eb295e06204fb65e3230a43bec90c55124b3..305cd5295c834397c012d35ebaaeb8681075b4ac` | 0 | Clean |
| `sha256sum "$L"` and `sha256sum -c "$L"` | 0 each | Ledger and both file checks matched |
| `git status --short` | 0 | No changes |
| `skillevaluator --version` | 0 | 0.9.0 |
| `node authoring/tools/check-prerequisites.mjs --skill-root "$S"` | 1 | The scanner override prepended a warning to CLI version output |
| `env -u SKILLEVALUATOR_SKILLSPECTOR_PATH node authoring/tools/check-prerequisites.mjs --skill-root "$S"` | 0 | Five required skills present, ready true. All scans used the original scanner setting |
| Focused Node command below | 0 | 227 passed, zero skipped |
| `node authoring/evals/run-deterministic.mjs` | 0 | 10 of 10 passed, zero provider calls |
| `npm run test:e2e:skill-authoring` | 0 | 7 passed, zero skipped |
| `npm run check:skills` | 0 | Mirror parity, 25 public skills |
| `npm run check:executable-references` | 0 | 17 classified files. Optional Python check initially not run |
| `env SDCOREJS_CLEANUP_PYTHON="$(command -v python3)" npm run check:executable-references` | 0 | Included in-memory Python syntax check |
| `npm run check:text-hygiene` | 0 | 4,346 files |
| `node "$A/confirm.mjs"` | 0 | Independent Core and convention controls |
| `node "$A/coequal.mjs"` | 0 | Observational reproduction of order sensitivity |
| `node "$A/paired.mjs"` | 1 | Independent assertion failed on order invariance |

```bash
node --test test/e2e/{uiux-knowledge,project-identity,greenfield-resolution,repair-contract,convention-review,review-risk-contract,review-behavior-fixtures,module-e2e-contract,nestjs-pack-contract,ship-readiness-contract,communication-economy,toolchain-compatibility}.test.mjs
```

Each target ran separately using both commands below. The last column is
the Git tree for that entire skill directory, including packaged references.

```bash
for skill in angular nestjs review repair-loop using-skills test explore; do
  target="codex/skills/sdcorejs-$skill"
  skillevaluator quality-check "$target" -r cli,json -o "$A/quality-$skill"
  skillevaluator tier1 "$target" --no-llm -r cli,json -o "$A/tier1-$skill"
done
```

| Skill suffix | Quality /100 | Quality exit | Tier 1 | Tier 1 exit | Skill tree |
| --- | ---: | ---: | --- | ---: | --- |
| angular | 91.0 A | 0 | Failed, 7/8 | 1 | `90a185cabdbfaa9fc9d7e297b59fc61eea2afed4` |
| nestjs | 89.8 B | 0 | Passed, 8/8 | 0 | `512bf584b3733fb6b09f4a3734fb6fefbaf6e5ff` |
| review | 91.5 A | 0 | Passed, 8/8 | 0 | `9811f5aed7c2bc35cf40cf80c910a28dc6e9b0d0` |
| repair-loop | 88.5 B | 0 | Passed, 8/8 | 0 | `f72cd5f9e0acf842ae0c81453aadbdf6d709d916` |
| using-skills | 92.8 A | 0 | Passed, 8/8 | 0 | `05401ffa64236aa7719c66ec7548414984461e35` |
| test | 91.0 A | 0 | Passed, 8/8 | 0 | `fa8676c6d043c00800bc72a3be5e5facffb0ea68` |
| explore | 89.2 B | 0 | Passed, 8/8 | 0 | `493c9bd9ed1d8a79892c0bba5424f0c3effa7081` |

Each Tier 1 report also recorded four inapplicable checks. All seven reported
`publication_status: incomplete`. Raw JSON remained private under
`$A/quality-$skill/skillevaluator-quality.json` and
`$A/tier1-$skill/skillevaluator-tier1.json`.

## Limits

This read-only audit used deterministic tests, local fixtures and static
inspection. It did not run a registry install, portal browser session,
generated NestJS runtime or Blueprint preflight, fresh consumer project,
full repository E2E, hosted CI, model rubric, Tier 2 or Tier 3. No live
provider or external repository operation was authorized. Publication and
live behavioral lift remain unverified. The verdict applies to the bound
revision and files only.
