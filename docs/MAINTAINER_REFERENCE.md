# Utilities, Source Layout and Maintainer Reference

This reference moved from the repository README. For installation and first use, start with the [README](../README.md).

## Cleanup workflow utility

`sdcorejs-cleanup` keeps a bounded repository/workspace scope clean after
AI-assisted development and provides explicit read-only `storage-audit` for
disk usage, cache/dependency footprints and local machine inspection.
Storage inventory uses metadata instead of the bounded content-hashing engine;
see [_refs/cleanup/storage-audit.md](../_refs/cleanup/storage-audit.md) for the CLI,
selected existing Python runtime, coverage and provider/recovery boundaries.
Its `analyze` and `plan` actions are read-only;
`apply`, `restore` and `task-tail-cleanup` use the shared cleanup engine.
The separate `post-merge-cleanup` mode retires proven task resources after
completion and verified merge: disposable worktrees including their
`node_modules`, exact local task branches, and exclusive stopped Docker
containers/images. Its helper plans and revalidates read-only; the skill uses
exact authorized native Git/Docker commands and verifies each result. A scoped
task-resource grant can be reused without repeated prompts. Active/dirty or
unknown worktrees, shared caches, standalone dependency trees, remote branches
and Docker volumes remain held. See
[_refs/cleanup/post-merge.md](../_refs/cleanup/post-merge.md) for evidence, authority,
recovery limits and the CLI. This mode never runs as part of the pre-merge tail.
Analyze/plan are portable. Windows local-drive apply/restore uses the existing PowerShell
native backend. Linux/macOS mutation requires a selected existing trusted
CPython executable, a frozen native profile and explicitly approved cooperative
maintenance; initial profiles are Linux local ext4 and macOS local APFS.
Missing runtime, native or filesystem evidence blocks mutation. No runtime
installation or existing permission change is performed. Native acceptance must be verified on the actual supported host/filesystem;
consult `VALIDATION.md` for recorded coverage and limits.
Automatic analysis is not automatic deletion, accepting an offer is not
mutation approval, and `local_only` is not disposable.

Only an approved task policy can automatically remove LOW-risk artifacts:
current-task owned, reproducible, finished producer and no longer needed as
review/debug/recovery evidence. Other MEDIUM actions need bounded batch
approval; HIGH actions need explicit file/group approval. Active/modified
files, unknown owners, unsafe paths and unreliable recovery are blocked.
Age, `.gitignore`, equal hashes or missing imports never grant authority.
Public assets, immutable approved artifacts, unique historical docs, reference
screenshots/baselines, brand copies, fixtures and mirrors stay protected or
require conservative review. Source-code refinement remains with Simplify.

Explore and other workflows may emit significant hygiene signals after their
primary result. One coordinator offers bounded analysis once, groups related
findings and honors decline/session disable across workflows. It creates no
persistent global queue or background scan. Task-tail cleanup examines only
current-task outputs after durable artifacts finish and before affected
verification, convergence and final branch-ready. Later mutations invalidate
readiness. Quarantine is recoverable but needs mutation authority and does not
reclaim space on the same filesystem; restore never overwrites an occupied
path. Receipts distinguish removed active paths, held bytes, reclaimed bytes
and partial failures.

See [Cleanup](../skills/shared/workflow/cleanup.md) for modes and authority,
and [_refs/cleanup/workflow.md](../_refs/cleanup/workflow.md) for engine calls,
offer handoff and task-tail integration. Storage-audit may observe declared
dependency/global-cache and Docker/WSL metadata. Git history/worktree deletion,
dependency pruning, Docker/database/cloud mutation and source refactors remain
outside the filesystem mutation engine. Broad inspection never widens prior
folder deletion authority or the automatic task-tail scope.

## Repo Layout

```text
skills/                 source skills, 25 dispatchable skill files
_refs/                  source reference docs
_refs/harness/          actions, capabilities, model roles, runtime envelopes
.claude/skills/         generated Claude mirror
plugin/skills/          generated Claude plugin mirror
codex/skills/           generated Codex-native mirror
.cursor/rules/          generated Cursor rule
scripts/sync-skills.mjs cross-platform mirror generator
*/sdcorejs-harness.json generated adapter capability/action metadata
```

Run after editing source skills, refs, or `AGENTS.md`:

```bash
npm run sync:skills
npm run check:skills
```

See `MIRROR_POLICY.md` for canonical source ownership and generated mirror
review rules.

## Release Discipline

- Keep `CHANGELOG.md` updated for user-visible skill, ref, workflow, or
  validation changes.
- Create GitHub releases and tags for adopted versions; follow
  `docs/RELEASE_PROCESS.md` and include validation commands, CI run links, Full
  E2E evidence, and real-agent transcript evidence for Claude Code, Codex,
  Cursor, and GitHub Copilot in release notes.
- Treat generated mirrors as supported distribution artifacts. Any source
  change to `skills/`, `_refs/`, or `AGENTS.md` must be followed by
  `npm run sync:skills` and `npm run check:skills`.
- For upgrades, compare the previous tag to the new tag and review
  `CHANGELOG.md`, `VALIDATION.md`, and `docs/ADOPTION.md`.
- Keep repository metadata aligned with this positioning: this is a portable
  SDLC skill pack, not a standalone runtime coding agent.

## Mandatory Behavior

- Runtime-localized output: respond in the user's language and preserve locale-specific marks.
- Non-trivial skills apply the read-only `_refs/shared/project-context.md`.
  Valid summary sections help orientation; missing or stale summary falls back
  to targeted reads or a scoped code map and never blocks work.
- Non-trivial execution tasks use `_refs/shared/tasklist.md`: create visible
  outcome-based progress when work starts, then update only for a meaningful
  outcome, scope change, blocker, verification event, required decision, or
  explicit status request. Disclose skipped verification, blockers, and risks
  without duplicating the final response.
- Live progress remains in the current thread/harness. Durable handoffs are
  explicit and change-scoped; repository files never mirror live checkbox
  state.
- `.sdcorejs/**` producers emit runtime `artifact_context`. Git artifact
  closure automatically includes required same-change specs/plans/docs while
  excluding unrelated and local-only artifacts.
- Requirements before code: use `sdcorejs-brainstorming` until blockers are confirmed.
- Pure Q&A answers directly without entering the SDLC.
- For explicitly small low-risk edits, use the fast-fix path in
  `docs/ADOPTION.md`; escalate to the full workflow if scope grows.
- Spec/plan approval follows explicit user decisions or recorded scoped session delegation.
- Approved plans execute through `sdcorejs-execute-plan`.
- `sdcorejs-execute-plan` asks sequential versus parallel only for two or more
  independent units when both modes are actually feasible.
- Supported native structured interaction may be used for real decisions;
  static visual and numbered Markdown fallbacks keep the workflow portable.
- Product/PO docs, user stories, acceptance criteria, UAT, and traceability use the `sdcorejs-product` track.
- UI/UX design, FE handoff specs, wireframes, and PNG previews use the `sdcorejs-design` track.
- Test-only plans use the `sdcorejs-test` track.
- Confirmed AI-agent implementations use `sdcorejs-ai-agent`; under-specified
  AI-agent ideas return to brainstorming, while test, review, and debug requests
  keep their dedicated owners.
- Existing-project onboarding, scoped rule discovery, summaries, flow tracing,
  and local runtime checks/startup use `sdcorejs-explore`. Read-only orientation
  never starts services; authorized implementation/test work verifies and reuses
  or starts the required local runtime. See the
  [onboarding contract](../_refs/shared/existing-project-onboarding.md).
- Bounded behavior-preserving refinement of recently changed or explicitly
  scoped executable source uses `sdcorejs-simplify`; broad refactors return to
  planning.
- Final gate, acceptance verification, branch readiness, dependency-update delivery, ready-to-merge, and release readiness use `sdcorejs-ship`.
- Commit, PR, changelog, release notes, and Git artifact creation use `sdcorejs-git`.
- Unknown stacks can still run through the generic harness fallback.
- Authentication, authorization, security, and container-based test guidance
  remain embedded in the technical tracks that own those concerns; they are
  not standalone end-to-end packaging workflows.
- Every code-generation run presents the finish gate before tail steps.
- Never claim pass, built, fixed, or done without current verification output.

## Social content

`sdcorejs-content` serves personal brands and product marketing with brief,
strategy, research, drafting/editing, repurposing, editorial review and real
feedback. Facebook/TikTok, formats and tech/marketing/travel references load
independently. A caption needs no engineering workflow. Personal and product
voices stay separate; claims need evidence. Drafting never authorizes posting,
scheduling, messaging or persistent voice-profile changes.
