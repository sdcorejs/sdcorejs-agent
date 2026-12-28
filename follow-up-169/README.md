# Integration evidence for [PR 169](https://github.com/sdcorejs/sdcorejs-agent/pull/169)

**Review candidate at [79faedf3](https://github.com/sdcorejs/sdcorejs-agent/commit/79faedf3308b2831e54ec68ea12665741a95ac4c) on 2026-12-28 UTC.** The product tree is `ff87d74283538ae8cd90483a15ba7cfa84b4cd33`. No publication clearance. This directory is evidence only. The parent [integration snapshot](https://github.com/sdcorejs/sdcorejs-agent/tree/3b077f23cd3b4e44fdf05520131b68cf9ab5f63d) covers [PR 165](https://github.com/sdcorejs/sdcorejs-agent/pull/165) at `305cd5295c834397c012d35ebaaeb8681075b4ac`. Both are ahead of the unchanged [main](https://github.com/sdcorejs/sdcorejs-agent/commit/ca14eb295e06204fb65e3230a43bec90c55124b3). The [source plan](source/plan.md), [file ledger](source/changed-paths.sha256) and [review records](review) apply to the follow-up.

## What changed

| Work | Implementation | Checks and limits |
| --- | --- | --- |
| [166](https://github.com/sdcorejs/sdcorejs-agent/issues/166#issuecomment-8145953796) | 6caf8fc8 and 4b571db5 collect current observations during direct or planned completion, with explicit unverified states. | [55 passes](convergence/run-166.txt). Collection permissions were simulated. |
| [167](https://github.com/sdcorejs/sdcorejs-agent/issues/167#issuecomment-8145955103) | 2b2495a7, 9a8a274e and 40d013ca separate additive delivery from tracker state, reconcile each file and note, then confirm one final snapshot. | [66 passes](convergence/run-167.txt). Simulated connector with conditional writes, interruptions and conflicts. Real GitHub checklist comments were separately [read back](checks/github-issue-readback.json). |
| [168](https://github.com/sdcorejs/sdcorejs-agent/issues/168#issuecomment-8145956554) | 301b304e and 6a62c8cb require independently observed runtime sessions, unit, revision and result digest. | [37 passes](convergence/run-168.txt). Host observations in the regression tests are fixtures. Different reviewers also inspected the work. |
| Review and guidance | f89f84fe accepts equivalent effective rules in both orders. eda6a40e through 79faedf3 qualify permission metadata, restore Product boundaries and resolve pack roots. | Three previous guide regressions [reproduced](review/entries.md), [fixed and independently rerun](review/entries-final.md) under the original assertions. |
| Angular examples | 5fabd6aa and 7808372d separate enterprise guidance, require explicit confirmation and ignore stale tenant responses. | [Inspection and follow-up](review/closure.md). Isolated tests cover clearing and out-of-order selection. |

## Verification

The three workflows ran on the same PR head. [Job-level test reports](checks/actions.json) and [workflow and artifact inventory](checks/workflow-summary.json) retain URLs and counts. CI counts come from complete Node test summaries, including repeated suites on several platforms. Builds, external tools and non-Node steps are separate. Temporary Actions downloads have expiry dates.

| Workflow | Jobs | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| [CI](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52267198765) | 9/9 | 2,939 | 0 | 8 |
| [Full E2E](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52267191020) | 1/1 | 11 | 0 | 0 |
| [Generated project contracts](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52267198697) | 4/4 | 225 | 0 | 0 |
| Executions including repetitions | 14/14 | 3,175 | 0 | 8 |

- Ubuntu Node 22.22.3 with npm 10.9.8 passed 2,435 and skipped six in `npm run test:e2e`. Three installed Core, CLI and browser cases have a dedicated Chromium job (56 passes). One handbook test needs ripgrep and passed locally. One receipt case runs on Windows. The optional real Docker cleanup audit requires a selected labelled context and was skipped. Full E2E used separate disposable services. Both Windows matrices skipped staging a file symlink because privileges are environment-dependent. POSIX staging ran on Linux and macOS. Windows Node 24.15.0 and 26.13.0 exercised native cleanup. Local overlay limitations are recorded [in the dependency review](https://github.com/sdcorejs/sdcorejs-agent/pull/77#issuecomment-8145375340).
- Local Linux Node 24.22.1 and npm 10.9.2 passed 2,159 repository cases with three conditional skips before the separate cleanup group. Focused checks passed 558/558, the independent final delta passed 416/416 and release checks passed 24/24. They overlap CI. All 25 skills and mirrors matched. Text hygiene checked 4,361 files. Executable references checked 17 files. Fresh root and site installs and `npm ls --all` succeeded. [Four audit reports](checks) recorded zero findings. Site build checked 120 HTML pages, 4,602 links and assets and 52 pinned sources. The [site comparison](../site/comparison.json) applies to the unchanged site inputs from PR 165.
- The isolated [stable portal](portal/stable) uses @sdcorejs/angular 22.3.14 from npm with `quickSearch`. The [candidate portal](portal/candidate) uses the [Core 239](https://github.com/sdcorejs/sdcorejs-angular/issues/239#issuecomment-8114597162) archive 22.3.16 with `search`. SHA-256 `1e83a74ed2e2611e75be5c7babc17653a24d1f6c8f8be3fdf75c30889e60888c`. The public declaration determines the field. No version special case, default override or mutation of existing applications. Both real generators, clean installs, production builds and Chromium runs passed on Linux Node 24.19.0. Each includes 22 paired DOM and image observations covering visible labels, paging, search, sort, keyboard, focus and Back on desktop 1280×720 and emulated Pixel 7 412×839. The installed lock digest in each receipt precedes redaction of contact notices in the evidence copy.
- [Independent evaluation](review/live-79faedf3.md) scored 71/71 using the fixed rubric plus 7/7 supplemental cases. Prior [70/71 and partial delivery](review/live-7808372d.md) remain visible. RB-008 now distinguishes declarations from behavior. RB-004 received qualified credit for implicit tenant coverage and omitted state checks. TC-167 used Product. It does not independently validate a Test-first route. No retries replaced earlier answers. These are familiar prompts, with no generalization guarantee. [Final usage](checks/ai.json) covers 121 completed live requests and 717,376 tokens on the clean source. [Usage across eight rounds](checks/model-usage.json) includes previous revisions. Raw requests, responses and credentials remain excluded.
- [Release preview](release) contains the inventory and hashes of the local 1.3.0 trial. All three archives passed integrity checks. A fresh temporary consumer installed the npm tarball and exercised the installer dry run. The npm, OpenAI and Claude distributions matched source. The hosted CI fixture uses its own preview version. Neither was published.

## Branch and release decision

The clean remote branch `improve/ticket-evidence-review` points to `79faedf3308b2831e54ec68ea12665741a95ac4c`. The 112 paths relative to PR 165 match ledger SHA-256 `18931c60d05abf07bd4d5ebe696eb7724be15d000193603b9674d3f70c6a2af8`. The final read-only check accepted [28 documentation](convergence/docs-only-check.json), [25 fix](convergence/bugfix-check.json) and [59 feature paths](convergence/feature-check.json). [Fifteen new behavior cases](convergence/behavior-check.json) passed on synthetic inputs. The three convergence receipts and handoffs were current. The product checkout was clean with no subsequent source edits. Diff checks and secret screening passed. No personal data cleanup was run. No changes to external repositories.

Review #94, #95, #77 and #91 first. PR 165 contains each of their exact tips. Preserve ancestry and avoid duplicate squashes. Review #169 against #165 before integration. Recheck the combined head if the base changes. No merge or issue closure is implied.

- Current GitHub and npm version **1.2.1** corresponds to [ca6c7c0c](https://github.com/sdcorejs/sdcorejs-agent/commit/ca6c7c0c882611f021aa2104559795c257f26a09) on GitHub. Proposed **1.3.0** assumes the internal JavaScript host adapter is private. Hosts using independent review must provide current runtime observations. Evidence delivery needs explicit authority, full readback and conditional append support. Otherwise retain a draft. If the previous adapter is a supported public contract, provide a compatibility migration or use a major version. The [source comparison](https://github.com/sdcorejs/sdcorejs-agent/compare/ca6c7c0c882611f021aa2104559795c257f26a09...79faedf3308b2831e54ec68ea12665741a95ac4c) includes project resolution, cleanup batches, site and dependency upgrades, review fixes and evidence handling.
- **Release remains on hold.** Angular and Next.js each scored 7/8 on NVIDIA SkillEvaluator 0.9.0 Tier 1. Their final subtree IDs match the [assessed versions](review/closure.md). Angular coverage remains partial. Next.js has incomplete coverage and flags for existing configuration and HTML examples. These tool reports require further disposition. They do not prove an incident. No suppression or Tier 2/3 certification. Product and Review each passed 8/8 on the final delta.
- [163 AC3](https://github.com/sdcorejs/sdcorejs-agent/issues/163#issuecomment-8145345652) remains open pending an authorized independent existing app. [Synthetic rollback](https://github.com/sdcorejs/sdcorejs-agent/blob/261dd21315a7a84153eb643b4534316b920e0a7c/nextjs/brownfield.json) and in-memory NestJS runs cannot certify a deployed application or a real tenant database. Core 22.3.16 is a comparison artifact. Keep the npm stable default until upstream releases and passes another verification.

## Reproduction and rollback

Verify this evidence repository at its root with `sha256sum -c SHA256SUMS`. In a fresh checkout of the tested source, verify the source ledger using its external path and run the following in an isolated test environment with the platform prerequisites from the three workflow files.

```sh
npm ci
npm ls --all
npm audit
npm audit --omit=dev
npm run check:skills
npm run check:text-hygiene
npm run check:executable-references
npm run check:nestjs-pack
npm run test:e2e
npm run test:e2e:release
(cd site && npm ci && npm ls --all && npm audit && npm audit --omit=dev && npm run build && npm run check:links)
node scripts/release.mjs build --tag 1.3.0 --preview --out "$NEW_PREVIEW"
```

Use separate fresh output roots for each portal. Follow the generated-project workflow for Playwright and Chromium. Set `npm_execpath` to npm-cli.js, `SDCOREJS_PLAYWRIGHT_MODULE` to the Playwright module and `CANDIDATE_TGZ` to the verified archive.

```sh
node scripts/verify-project-output.mjs angular "$NEW_STABLE" ""
node scripts/verify-project-output.mjs angular "$NEW_CANDIDATE" "" "$CANDIDATE_TGZ" 1e83a74ed2e2611e75be5c7babc17653a24d1f6c8f8be3fdf75c30889e60888c
```

No production rollback is needed. If later integrated, open a revert PR in reverse dependency order, beginning with #169. Select the reviewed first parent for merges and avoid reverting the same changes twice. Keep paired manifests and locks together. Restore the canonical sources, regenerate mirrors and the summary, then repeat the three workflows. For individual quarantined files use the item receipt and a separate authorized restore. Preserve prior evidence.
