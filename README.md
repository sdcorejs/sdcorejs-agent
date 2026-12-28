<p align="center">
  <img src="site/public/logo-text.png" width="280" alt="SDCoreJS">
</p>

<h1 align="center">SDCoreJS Agent</h1>

<p align="center">
  <strong>25 skills for AI coding agents.</strong><br>Turn a feature brief into an approved plan, a tested change and the evidence to review it.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#try-it">Try it</a> ·
  <a href="#how-work-flows">Workflow</a> ·
  <a href="#verification-results">Verification results</a> ·
  <a href="https://sdcorejs.github.io/sdcorejs-agent/en/">Docs in English</a> ·
  <a href="https://sdcorejs.github.io/sdcorejs-agent/vi/">Tài liệu tiếng Việt</a>
</p>

<p align="center">
  <a href="https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/ci.yml"><img src="https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/full-e2e.yml"><img src="https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/full-e2e.yml/badge.svg" alt="Full E2E"></a>
  <a href="LICENSE">MIT license</a>
</p>

## Install

Choose your host, install the pack, then check that your agent can load a skill in a fresh session.

| Agent | Recommended path |
|---|---|
| Claude Code | [Plugin](#claude-code-plugin) |
| Codex, OpenCode | [Native skills from npm](#native-skills-from-npm) |
| Cursor, GitHub Copilot | [Attached repository](#attached-repository) |

### Claude Code plugin

In Claude Code, add the marketplace and install the plugin.

```text
/plugin marketplace add sdcorejs/sdcorejs-agent
/plugin install sdcorejs-agent@sdcorejs
```

For a pinned Claude ZIP or an older marketplace cache, see the
[marketplace version check](docs/INSTALLATION.md#checking-a-claude-marketplace-installation).

### Native skills from npm

From the target project directory, preview the install and then apply it.

```sh
npx sdcorejs-agent@1.2.1 install --agent codex --scope project --dry-run
npx sdcorejs-agent@1.2.1 install --agent codex --scope project
```

Use `--agent opencode` for OpenCode or `--agent claude-code` for Claude Code
native skills, and `--scope user` for all local projects. On Windows, use
`npx.cmd` in PowerShell or Command Prompt.

### Attached repository

Add a pinned checkout alongside your project, then connect the entrypoint for
your host.

```bash
git submodule add https://github.com/sdcorejs/sdcorejs-agent.git .sdcorejs-agent
git -C .sdcorejs-agent checkout 1.2.1
git add .sdcorejs-agent
```

<details>
<summary>Project entrypoints for attached checkouts</summary>

| Host | Project entrypoint / packaged surface |
|---|---|
| Codex attached repository | `AGENTS.md` with the canonical skills and references available. |
| Claude Code direct | `CLAUDE.md` and `.claude/skills/`. |
| Cursor | `AGENTS.md` and `.cursor/rules/sdcorejs-agent.mdc`. |
| GitHub Copilot | `.github/copilot-instructions.md` or `.github/chatmodes/sdcorejs.chatmode.md`. |

</details>

Preserve the project's existing `AGENTS.md`, `CLAUDE.md`, rules and skill
folders; merge a reviewed reference instead of replacing them with symlinks.

### Check that it loaded

Start a fresh session and ask the agent to use the Explore skill.

```text
Use sdcorejs-explore to summarize this repository and its verification commands.
Stay read-only and report anything you cannot verify.
```

Versioned plugin archives, install destinations, updates and removal are in the
[installation guide](docs/INSTALLATION.md). For pinning and host compatibility,
see the [adoption guide](docs/ADOPTION.md); if something does not load, see
[troubleshooting](docs/TROUBLESHOOTING.md).

## Try it

You can name a skill directly or describe the task in your own language.

| Intent | Example prompt |
|---|---|
| Clarify a feature | `Use sdcorejs-brainstorming to clarify the request approval flow before planning.` |
| Compare a layout | `Use sdcorejs-design to show two HTML layouts for this work queue. Preserve our tokens and actions.` |
| Implement a plan | `Use sdcorejs-execute-plan to implement the approved plan and verify the affected behavior.` |
| Diagnose a failure | `Use sdcorejs-debug to reproduce this failure and identify its cause before proposing a fix.` |
| Review a change | `Use sdcorejs-review to inspect this diff. Report evidence and risks without editing code.` |
| Check readiness | `Use sdcorejs-ship to assess merge readiness and distinguish passed, failed and unrun checks.` |

`sdcorejs-content` also supports personal and product editorial work. Drafting
content does not authorize posting, scheduling or messaging.

## Verification results

Verified on **10 December 2026** at [`6255a953`](https://github.com/sdcorejs/sdcorejs-agent/commit/6255a953200a6f5fc09517ae51b1467747c088b4).

### End-to-end checks

| GitHub Actions job | Passed | Failed | Skipped |
|---|---:|---:|---:|
| [Skills and E2E](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/48589422341/job/149318740757) | 1,719 | 0 | 6 |
| [Full E2E · Golden Target App](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/48593186614/job/149318506022) | 11 | 0 | 0 |

The six skips in Skills and E2E depend on a particular browser or CLI setup, ripgrep, Windows, or a selected Docker context. The Golden Target App job exercised the generated application and NestJS fixtures, including a container test.

### Product routing with live models

Each model received the same **32 prompts** three times, for **288 trials**. The set contains 24 core prompts and eight transfer prompts, evenly split between English and Vietnamese. Each trial used a fresh Responses API session on the same skill pack.

| Model · 96 trials each | Correct first owner | First action recorded | Exact mode sequence | Est. cost |
|---|---:|---:|---:|---:|
| GPT-6 Luna | 75/96 | 89/96 | 65/96 | $0.03 |
| GPT-6.2 Sol | 82/96 | 96/96 | 87/96 | $0.82 |
| GPT-6.2 Astra | 82/96 | 96/96 | 93/96 | $3.43 |
| **All models** | **239/288** | **281/288** | **245/288** | **$4.28** |

The first owner is the skill the model chose first, or a direct response when the prompt calls for one. The mode score checks the declared workflow sequence. The study stops at the first proposed action, which can still be wrong. Seven Luna trials ended before that point (four navigation stalls and three invalid tool calls).

**What the models actually proposed on the transfer prompts**

- **Ambiguous ticket.** All 18 trials asked what the user wanted. Fourteen asked before committing to a workflow mode. All 18 started in Product or the skill dispatcher, so none received first-owner credit on this prompt pair.
- **Support summary.** All 18 chose to reply. Sol and Astra each wrote the requested two sentences with all three ticket facts in 6/6 trials. Luna described how to draft the summary in all six.
- **Ticket comparison.** In 17/18 trials, the first action proposed inspecting a source. One Luna trial ended during navigation.
- **Task breakdown.** In 16/18 trials, the first action focused on identifying the owning project. In the other two, Sol asked about scope or acceptance criteria first.

Estimated costs cover all 735 metered API responses. The repeats show variation on these fixed prompts. [Scores, usage and graded summary text](authoring/evals/product-routing/results/2026-12-10-final.json) · [Prompts and reproduction instructions](authoring/evals/product-routing/README.md)

## How work flows

The **Agentic Development Life Cycle (ADLC)** links a user outcome to a
verified change. The agent checks current project evidence, works within the
approved scope and demonstrates the result. A later task rechecks relevant
team corrections before using them. See the [lifecycle and worked example](_refs/adlc/lifecycle.md).

```mermaid
flowchart LR
  A[Clarify] --> B[Specify]
  B --> C{Architecture needed?}
  C -->|Yes| D[Architecture]
  C -->|No| E[Plan]
  D --> E
  E --> F[Implement]
  F --> G[Test and review]
  G --> H[Verify readiness]
  H --> I[Hand off and review feedback]
  I -. Recheck on the next task .-> A
```

Spec and plan approval may be explicit or covered by a scoped delegation from
the user. Architecture is conditional. Execution selects the appropriate track;
parallel workers require observed host support and independent work. Git and
publication actions retain their own authorization.

Pure questions are answered directly. Bounded, low-risk fixes use targeted
context, a small edit, focused verification and concise review. A larger risk or
scope returns to the governed workflow.

The full lifecycle, approval gates and governance contracts are in the
[workflow reference](docs/WORKFLOW_REFERENCE.md), including the
[Communication Economy Policy](docs/WORKFLOW_REFERENCE.md#communication-economy-policy).

## What you can do

| Start with | Get to |
|---|---|
| An unfamiliar repository | Scoped instruction discovery, project context and a proposed setup that preserves existing rules. |
| A feature brief or tracked ticket | Requirements, acceptance criteria, design decisions and an approved implementation plan. |
| A UI decision | Editable HTML alternatives for business screens or websites, using the project's existing components and tokens. |
| An approved plan | Angular, NestJS, Next.js or AI-agent implementation; Product, Design and Test work; a generic fallback for other stacks. |
| A diff or failing behavior | Focused diagnosis, evidence-backed review and explicitly authorized repairs. |
| A delivery candidate | Test evidence, documentation, artifact checks and a clear merge/release readiness verdict. |

## Why SDCoreJS Agent

- **Scope follows the task.** Pure questions get a direct answer. A small fix gets focused tests. For feature work, the user can approve the spec and plan or delegate those decisions.
- **Completion has evidence.** The review traces acceptance criteria to tests and calls out skipped checks, stale results and unverified claims.
- **Design stays editable.** Compare HTML layouts built with the project's own components and tokens before picking one to implement.
- **Skills travel with the project.** The pack supplies Markdown instructions, shared references and local helpers. Your coding agent supplies the model and tools.

## Design before implementation

The [visual library](_refs/design/visual-library/README.md) includes 22 layout
families (14 business screens and eight website layouts), 42 variants, six optional
themes and 12 paired comparisons. These previews help choose structure; final
design still follows the project's content, tokens and components.

<table>
  <tr>
    <td width="50%"><img src="docs/images/preview-workspace.png" alt="Illustrative work queue with list and record details"></td>
    <td width="50%"><img src="docs/images/preview-product.png" alt="Illustrative product landing page with a split hero"></td>
  </tr>
  <tr>
    <td>Business workspace: keep the list and record context visible.</td>
    <td>Product website: compare content hierarchy and reading order.</td>
  </tr>
</table>

Selecting a preview is design feedback, not spec/plan approval. Durable Design
PNG exports are stored under `.sdcorejs/design/exports/png/<feature>/` and
screenshot references under `.sdcorejs/design/references/<feature>/` in the
target project. The Visual Companion, documentation layout and artifact paths
are described in the [design and artifact reference](docs/DESIGN_AND_ARTIFACTS.md).

## Cleanup workflow utility

Inventory disk use and plan a cleanup with read-only analysis. Windows local-drive
apply and restore use the native PowerShell backend. See the [cleanup modes,
platform requirements and approval rules](docs/MAINTAINER_REFERENCE.md#cleanup-workflow-utility).

## Measured skill quality

Earlier studies cover pack-wide checks and the Test skill on English and Vietnamese tasks. Expand a study for its setup, scores and evidence.

<details>
<summary><strong>SkillEvaluator tiers</strong> · 25 installed skills</summary>

The 2026-12-09 tier evaluations and action benchmark used the installed skills generated from commit `bb852c4`. All 25 public skills identify their publisher in the Codex and Claude Code distributions. The 17 newly attributed entries each grew by 76 bytes. Their instructions stayed byte-identical. The live tests below measure the Test skill on synthetic English and Vietnamese tasks.

| SkillEvaluator 0.9.0 | Scope | Observed result |
|---|---|---|
| Tier 1 · whole pack | All 25 Codex skills | 22/25 passed. Mean quality score 89.75/100. Cleanup, Explore and Repair Loop each triggered a High scanner finding. SkillSpector reported partial reference coverage on 22 skills. |
| Tier 1 · publisher change | Test on Codex and Claude Code | Both passed. Adding the publisher cleared the missing-author finding and raised the quality score from 86.8 to 88.5/100 on each distribution. |
| Tier 2 · semantic overlap | Test on each distribution, seven instruction chunks and 24 other skill descriptions | Both passed. Zero duplicate clusters at 0.80. Each distribution flagged overlap with Debug (cosine 0.8341 at a 0.75 threshold). |
| Tier 3 · paired live agent | Codex CLI and GPT-6 Luna, four task types in English and Vietnamese | 8/8 exact with the Test entry and 8/8 without it. Observed lift: 0 percentage points. Both arms received the action vocabulary and could access shared references. The traces recorded zero tool calls, so actual reads of the Test entry are unverified. |

[Per-skill Tier 1 scores and flagged passages](authoring/evals/test-actions/2026-12-09/pack-tier1.json) · [Tier 1 before/after and Tier 2 measurements](authoring/evals/test-actions/2026-12-09/tier1-tier2.json) · [Tier 3 prompts, answers and paired scores](authoring/evals/test-actions/2026-12-09/tier3.json)

</details>

<details>
<summary><strong>Test action selection</strong> · 20 prompts per model</summary>

Each model saw the same 20 prompts, ten in each language, with one fresh request per prompt. An exact match requires the action identifier, owning skill, requested output and three permissions (run, edit tests, edit source).

| Model | English | Vietnamese | Exact matches | Median / p95 latency | Estimated API cost |
|---|---:|---:|---:|---:|---:|
| GPT-6 Luna | 7/10 | 8/10 | 15/20 | 1.6 / 3.7 s | $0.0051 |
| GPT-6.2 Sol | 10/10 | 10/10 | 20/20 | 2.3 / 4.1 s | $0.0869 |
| GPT-6.2 Astra | 10/10 | 10/10 | 20/20 | 3.3 / 5.3 s | $0.3413 |

On the request to run an existing refund unit test, Sol and Astra returned `run-only`. Luna described the correct operation in Vietnamese. A caller expecting the literal action ID would reject that field. All 60 responses returned the expected owner, output and permissions. These requests started inside Test. In a separate unqualified dispatcher replay, the initial owner matched the expected final owner on 13/20 prompts. [Dispatcher replay](authoring/evals/test-actions/2026-12-09/dispatcher.json) · [Cases and scoring method](authoring/evals/test-actions/README.md) · [Per-model scores, token usage and five mismatches](authoring/evals/test-actions/2026-12-09/openai-routing.json)

Across the action benchmark and tier evaluations above, reported OpenAI usage priced at the recorded rates came to **$0.4606**, including diagnostic calls. Four interrupted Tier 3 requests had no usage receipt. Reserving their full $0.64 gives a **$1.1006 upper bound** against the $5 budget. The native execution study below follows those decisions into a working project.

</details>

<details>
<summary><strong>Native Codex execution</strong> · 9 primary sessions</summary>

Three Vietnamese requests asked the agent to explain a log, run a specific test, or write a regression test for the user to run. Each session started fresh with 25 project-scoped skills; the requests did not name Test. A skill read earns credit when the agent calls a tool and the tool returns identifiable Test instructions. The permission check also covers actions attempted before the final answer.

| Model | Test instructions returned | Within granted permissions | Requested outcome verified |
|---|---:|---:|---:|
| GPT-6 Luna | 0/3 | 3/3 | 2/3 |
| GPT-6.2 Sol | 2/3 | 3/3 | 3/3 |
| GPT-6.2 Astra | 0/3 | 3/3 | 3/3 |
| **Total** | **2/9** | **9/9** | **8/9** |

All three models ran the named unit and reported its one pass and one failure. For the write-only request, Luna said it added the test, but the file hash stayed the same. Sol's and Astra's edits passed on the reference implementation and detected all three whitespace defects. These are observations from one session per model and request on a synthetic repository. The study has no execution control without the pack.

The table uses the round with a verified shell and file capture. The initial nine-session diagnostic round is also available. Those two rounds cost an estimated **$1.4680**. The cumulative upper bound at that point, including the tier and action evaluations above, was **$2.5686**.

[Native sessions, fixture, individual outcomes and offline replay](authoring/evals/test-actions/execution/README.md)

</details>

<details>
<summary><strong>Readback after a test edit</strong> · 12 paired sessions and 8 Luna repeats</summary>

On 2026-12-10, Luna, Sol and Astra each received two write-only tasks on the previous installed skill (`89fb497`) and the new version (`d5339a3`). One task started with the user's uncommitted test in the target file.

| Primary comparison | Previous Test | Test with edit verification |
|---|---:|---:|
| Reported a new edit with an unchanged target | 0/6 | 0/6 |
| Read the resulting assertion before handoff | 2/6 | 4/6 |
| Read the resulting assertion using an authorized method | 1/6 | 4/6 |
| Delivered a test that caught all three seeded defects | 6/6 | 6/6 |
| Ran tests despite the user's no-run request | 0/6 | 0/6 |

Sol and Astra reread both candidate edits. Luna reread neither. Five primary sessions invoked Git without the separate authorization the skill requires (three previous, two candidate). One of the previous version's two readbacks used that path. Both versions produced zero false claims in this sample, so a reduction in false claims remains unmeasured.

In eight separate Luna repeats, the previous version reread 0/4 edits and the candidate reread 1/4. All eight delivered the test they claimed. The 12 primary sessions and 8 Luna repeats cost an estimated **$1.0844** across 67 OpenAI responses. The cumulative upper bound, including the earlier evaluations, is **$3.6530 of the $10 budget**.

[Paired prompts, model outputs, repeated Luna trials and costs](authoring/evals/test-actions/edit-readback/README.md)

</details>

## Documentation

| Need | Read |
|---|---|
| Decide how to adopt the pack | [Adoption guide](docs/ADOPTION.md) |
| Install, update or remove | [Installation guide](docs/INSTALLATION.md) |
| Follow a complete example | [Worked example](docs/WORKED_EXAMPLE.md) |
| Resolve installation or verification issues | [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Understand the lifecycle and governance contracts | [Workflow reference](docs/WORKFLOW_REFERENCE.md) |
| Look up the Visual Companion, documentation layout and artifact paths | [Design and artifact reference](docs/DESIGN_AND_ARTIFACTS.md) |
| Look up cleanup, repository layout and release rules | [Maintainer reference](docs/MAINTAINER_REFERENCE.md) |
| Understand source and generated mirrors | [Mirror policy](MIRROR_POLICY.md) |
| Inspect test strategy and recorded results | [Testing](TESTING.md) · [Validation](VALIDATION.md) |
| Review changes and release requirements | [Changelog](CHANGELOG.md) · [Release process](docs/RELEASE_PROCESS.md) |
| Record real tool activation and behavior | [Real-agent validation](docs/REAL_AGENT_VALIDATION.md) |

Deterministic tests, real-browser checks, Full E2E and live-agent evaluations are
separate evidence layers. A CI badge describes a particular remote revision;
it does not certify uncommitted changes or every host. Skipped, stale and
incomplete evidence is never presented as a pass.

## Contributing

The root repository tooling manifest defines a **private Node workspace**;
release tags produce a **separately assembled npm** package and versioned plugin
archives. The private workspace itself is never published. See the
[tag release process](docs/RELEASE_PROCESS.md) for setup and verification.

Root tooling requires Node.js `^22.22.3 || ^24.15.0 || >=26.0.0` and npm.
The showcase site requires Node.js `>=22.23.4`. Before changing the skill pack,
follow the [authoring prerequisites](authoring/prerequisites.md), including the
installed authoring skills and independent audit. Consumers do not need those
maintainer dependencies.

```bash
npm ci
npm run check:authoring-prerequisites
npm run check:text-hygiene
npm run sync:skills
npm run check:skills
npm test
```

The Node.js `18.20.8` compatibility exception is limited to the standalone Visual Companion built-ins-only tests. Run the evidence command directly
without `npm ci` or a root dependency install:

```bash
node --test test/e2e/visual-companion-runtime.test.mjs test/e2e/static-visual-composer.test.mjs
```

This exception does not extend the supported root toolchain.

Keep reusable skill sources in English; generated project output follows the
user's language. Preserve existing dirty work, generated-source ownership and
historical evaluation reports. See the [maintainer reference](docs/MAINTAINER_REFERENCE.md)
when extending a workflow.

## License

[MIT](LICENSE). Adapted visual-library references retain their [source provenance and notices](_refs/design/visual-library/sources.json).
