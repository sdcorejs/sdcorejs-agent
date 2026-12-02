# Design, Documentation and Artifact Reference

This reference moved from the repository README. For installation and first use, start with the [README](../README.md).

## Visual Companion

Before an open choice is settled, Brainstorming and Design (including direct
entry) assess whether seeing alternatives will help the user choose. They
proactively offer a short comparison at the first useful visual decision, such
as sidebar navigation, mobile selection/actions, wizard flow or dashboard
hierarchy. A direct preview request proceeds without another invitation. Typos,
fixed spacing, approved layouts and delegated choices need no offer.

For example, ask: "Improve the three-level sidebar; I am unsure how to arrange
navigation." Once real alternatives are clear, the agent offers to show their
mockups side by side. To try it directly, ask: "Show me two mobile card mockups
with different selection and action placement." Invitations and screen labels
follow the user's language. A refusal carries across skills/phases in its visual
thread (or whole session if requested); an explicit narrow re-enable changes
only the requested scope.

Visual surfaces, best first: supported live companion with scoped runtime
consent, native visual, static HTML, then numbered Markdown. Text decisions and
approvals use native structured choice, then numbered Markdown. A text picker
can collect preview preference but cannot replace the requested preview. Unknown
browser auto-open means manual opening, not loss of visual capability. Failures
fall through the same ladder with the original decision/options intact.

The live runtime is `_refs/sdlc/visual-companion/`: a zero-dependency Node
server on a loopback origin with an RFC 6455 event channel, a browser client
pinned by CSP hash, server-owned screen revisions that make stale-click
rejection possible, and a bounded event log. Drive it through
`_refs/sdlc/visual-companion/cli.mjs`, which prints one JSON object per command
and exits non-zero on failure.

The Node.js `18.20.8` compatibility exception is limited to the standalone Visual Companion built-ins-only tests. Run the evidence command directly
without `npm ci` or a root dependency install:

```bash
node --test test/e2e/visual-companion-runtime.test.mjs test/e2e/static-visual-composer.test.mjs
```

This exception does not extend the supported root toolchain.

Two independent gates: `live_visual_companion` plus `persistent_local_process`
must be `supported`, and the user must consent to local runtime writes.
Auto-opening a browser needs its own separate consent. Reuse grants only within
the same conversation session, scope and purpose. Session state lives under
the execution host's `.sdcorejs/tmp/visual-companion/`, which is `local_only`:
never staged, never committed, never read back as project context. Every
browser event is stamped `authority: supporting-feedback` by the server and
asserted on read, so a click can never carry workflow approval.

Recognition: `_refs/sdlc/visual-offer-policy.md`. Runtime contract:
`_refs/sdlc/visual-companion.md`. Natural-language/multi-turn eval commands and
honest live-evidence limitations: [visual offer evals](../authoring/evals/visual-offer/README.md). Security model and attribution:
`_refs/sdlc/visual-companion/README.md`.

## Documentation Layout v2

Project documentation below `.sdcorejs/documentation/` uses one directory per
document:

```text
user-guides/<module>/<module>.md
user-guides/<module>/images/<screen>.png
requirements/<TASKID>/<TASKID>.md
technical-docs/<doc-key>/<doc-key>.md
```

Unit-local links stay concise, for example `images/list.png`. `_shared` is used
only when at least two exact documentation units are proven owners. New writes
always use v2; canonical-first discovery can read transitional flat entries,
but migration requires an authorized, collision-free, idempotent preflight.
Canonical/legacy conflicts block migration, aggregate build, and export.

The aggregate remains `.sdcorejs/documentation/sdcorejs-user-guide.md`. Its
builder discovers exact entry shapes, rewrites unit-local links relative to the
documentation root, and validates emitted links. DOCX and PDF are separate
approved capabilities; neither is reported as passing without a non-empty
parseable output and embedded-image verification. The full contract and pure
deterministic helper are loaded just in time from
`_refs/shared/documentation-layout.md` and
`_refs/shared/documentation-layout.mjs`, so unrelated Q&A bootstrap does not
grow.

In a multi-repository system, each module repository owns its module guides,
requirements, technical docs, and assets. The portal owns only
portal/integration docs and generated aggregates. An aggregate links pinned
module sources or consumes versioned exports with repository/revision/hash
provenance; it is not a second editable source of module documentation.

## Product And Design Artifact Layout

Shared UI/UX knowledge is available through
[`_refs/design/uiux/index.md`](../_refs/design/uiux/index.md). Design, Angular,
Next.js and independent review select only the relevant surface and topic.
Existing components, tokens, icons and approved behavior remain the starting
point; bounded fixes do not require a complete design system. The optional Node
selector works offline, and the Markdown index is the fallback.

Examples (runtime output follows the user's language):

- `sdcorejs-design: Improve this existing three-level Core UI sidebar. Preserve routes, permissions, tokens and icon family; focus on expansion, active state and keyboard behavior.`
- `sdcorejs-design: Design mobile cards for this data table. Preserve item identity, selection scope, row actions and opening behavior; show the desktop/mobile parity decisions.`
- `sdcorejs-design: Design a new landing page from these approved requirements. Use the existing brand and explain content hierarchy, responsive behavior and states.`
- `sdcorejs-review: Review this UI from source only. Separate functional/accessibility defects, accepted-convention drift and aesthetic suggestions; give evidence, severity and verification without editing code.`

Implementation still uses the approved track workflow. Core UI documentation
lookup supports `--exact-version` for either installed package name; unavailable
exact documentation requires local API evidence or an explicit limitation.
Baseline references and feature exceptions use the existing design decisions,
handoff and ledger; no new public skill or root-level artifact directory.

Product and Design artifacts live under the target repository's `.sdcorejs/`
directory:

```text
.sdcorejs/product/prds/<feature>.md
.sdcorejs/product/user-stories/<feature>.md
.sdcorejs/product/acceptance-criteria/<feature>.md
.sdcorejs/product/uat-checklists/<feature>.md
.sdcorejs/product/decisions/<feature>.md
.sdcorejs/docs/product/<feature>.md

.sdcorejs/design/flows/<feature>.md
.sdcorejs/design/specs/<feature>.md
.sdcorejs/design/decisions/<feature>.md
.sdcorejs/design/wireframes/<feature>/<screen>.html
.sdcorejs/design/wireframes/<feature>/<screen>.svg
.sdcorejs/design/exports/png/<feature>/<screen>.png
.sdcorejs/design/references/<feature>/<screen>.png
.sdcorejs/docs/design/<feature>.md
```

Canonical roots are declared once as `artifact_roots` in
`_refs/shared/system-registry.json` and resolved through
`_refs/shared/artifact-paths.mjs`. Root-level `product/**` and `design/**` are
legacy read-only compatibility inputs for older target projects: canonical
locations always win on read, a legacy path is read only when no canonical
equivalent exists, updating a legacy-only artifact migrates that feature bundle
to the canonical location in the same approved change, and a conflicting
canonical/legacy pair blocks instead of merging. No skill creates or updates a
root-level Product or Design path.

Durable Design PNG exports and screenshot references participate in Git artifact
closure as binary artifacts. Discovery hashes them, never parses them as
Markdown, never text-scans them for secrets, and never prints their bytes.

The AI-agent track is an approved-plan-only authoring surface, not a bundled
agent runtime. It selects one lifecycle engine (`openai-responses` or
`openai-agents-sdk`) independently from one of twelve business capability
profiles. Its contracts default provider storage off, prohibit generic raw
tools, require trusted server identity and tenant scope, bind approvals to exact
inputs/versions, separate application state, require evidence and redacted
tracing/audit/usage data, and run offline deterministic evals. Live engine/model
verification is always reported separately.

The Claude plugin injects Simplify's coding rule at session start and resume.
Native skills expose the rule in the skill description when the host supplies
its catalog to the model. Managed project instructions also carry it. For an
ordinary coding request the executor applies the [before-code guidance](../_refs/simplify/before-writing-code.md)
before its first production edit, including on a bounded fix. The owner reads related
callers and tests, looks for compatible existing behavior and chooses the
smallest complete implementation. A separate Simplify request or finish choice
analyzes or applies bounded refinements to recently changed executable
source or an explicit source scope while preserving observable behavior.
Apply mode requires a green focused baseline and reruns the same verification;
analyze mode is read-only. Prompts, docs, configuration, strings, tests,
fixtures, snapshots, public contracts, dependencies, and framework/AI-agent
contracts are protected. The finish gate presents simplification as a visible
opt-in step; it never auto-runs, and current tests are evidence rather than a
general semantic-equivalence proof.
