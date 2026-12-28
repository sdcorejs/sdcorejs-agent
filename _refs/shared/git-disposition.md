# Git and Ship disposition

Both skills use this table and `evaluateGitArtifactDisposition` in
`_refs/shared/ship-readiness-contract.mjs`. This is artifact delivery only;
it does not relax `evaluateShipReadiness` or claim production readiness.
Session authorization carries across skills under `session-authority.md`.

| Action | Required evidence | Result |
|---|---|---|
| Local commit (including docs-only) | Authorized scope, current read-only hygiene, complete artifact closure; applicable verification PASS or explicit acceptance deferral with reason | Commit with truthful verification/caveat |
| Manual draft/notes | Explicit request; disclose missing checks | Notes only; no commit/push/PR, no readiness claim |
| Push and remote draft PR | Explicit corresponding actions, included commit, remote branch for PR, same hygiene/closure and verification or explicit deferral | Draft marked unverified/deferred when applicable |
| Ready PR | Explicit action, current hygiene/closure and verified acceptance | Normal PR; no merge authority |
| Local tag or tag push | Exact `local-tag` or `push-tag` grant and current verified tag evidence below | One new tag ref at the approved destination |
| Secret, conflict, ownership ambiguity, incomplete closure, stale hygiene, unsafe cleanup, or post-check write | Any Git-mutating action | BLOCKED; deferral cannot waive it |

A governed plan also requires its current verified convergence receipt for every
mutating row. Missing/stale/mismatched convergence is never an acceptance waiver.
Bounded docs/fast-fix work does not fabricate a plan or receipt merely to commit;
record its applicable checks and scope. A failed check is a blocker until fixed
or explicitly classified and accepted as an acceptance deferral; hygiene and
ownership failures cannot be reclassified that way. Silence is not deferral.

Separate acceptance from hygiene: an unverified draft may have READY hygiene
while acceptance remains DEFERRED. Never stamp full branch/ship readiness from
that limited disposition. Preserve current HEAD/diff identity, check outcomes,
skipped reasons and risk note. Writes after checking make evidence stale.

## Tag creation and publication

`sdcorejs-git (tag mode)` owns both actions. Resolve the selected repository,
tag name, exact commit SHA and kind. Default to an annotated tag with a release
message and honor repository signing policy. Use a lightweight tag when requested.
Resolve a user-selected remote with `git remote get-url --push --all <remote>`.
Use one explicitly scoped push destination and redact any credentials in output.

Carry existing exact authorization. For missing authority, ask only for the
requested action and include its concrete scope, for example “Create local
annotated tag `<name>` at `<commit SHA>` in `<repository>`?” or “Push existing
tag `<name>` at `<commit SHA>` to `<remote>` (`<redacted destination>`)?”
For a combined request, record both authorized actions. A local creation grant
covers only the local ref. A generic branch push grant covers only the branch.

Before each action, recheck `git rev-parse --verify HEAD`, clean worktree and
index, and the exact `target_sha` commit object in its verified checkout.
Use the normal Git disposition with PASS acceptance, READY branch hygiene and
current `ship_context.release_evidence` for this repository and SHA. Rerun
Ship on stale evidence. Pass the following observed inputs to
`evaluateGitArtifactDisposition` alongside its common fields:

- `action` is `local-tag` or `push-tag`. `current_identity` is the exact clean commit SHA.
- `tag` contains `repository_id`, `name`, `target_sha`, `kind` (`annotated` or `lightweight`), and `remote` (null for local creation, exact resolved push destination for publication). `tag_approval` carries that exact scope plus the approved `action`.
- `tag_state.repository_id` identifies the inspected root. `clean_tree` records the observed clean index/worktree result. Set `checked_ref` from `git check-ref-format --normalize "refs/tags/$name"` only on success and an exact match. `release_readiness` carries the verified handoff's `repository_id`, `source_revision` and `stages.release_ready`.
- Resolve `local` with `git show-ref --exists "refs/tags/$name"`. Exit 2 proves absence (`null`). For an existing ref, inspect `git cat-file -t`, the exact ref object ID, and the peeled commit via `git rev-parse --verify "refs/tags/$name^{commit}"`. Record `{kind, object_id, target_sha}`. Other failures leave the state unknown and block the action.
- For a push, check `git ls-remote --exit-code --refs -- "$destination" "refs/tags/$name"`. Exit 2 proves absence. Record `remote: {destination, object_id: null}` only in that case. Any existing destination ref, including one with the same object ID, blocks creation. Lookup failures block publication.

After the disposition allows `local-tag`, create only the absent local ref.
Use `git tag -a -F "$message_file" -- "$name" "$target_sha"` for an annotated
tag (use `-s` when signing is required) or `git tag --no-sign -- "$name" "$target_sha"`
for a requested lightweight tag. Verify the resulting kind, ref object ID and
peeled commit. A concurrent name collision stops creation.

After the disposition allows `push-tag`, pass the inspected object ID as the
source of a single, fully qualified refspec:
`git push --no-follow-tags --recurse-submodules=no -- "$destination" "$object_id:refs/tags/$name"`.
Never force, overwrite, delete or retry a colliding tag. Re-read the exact remote
ref and verify its object ID before reporting publication. Report existing or
concurrently created refs accurately. Neither action creates a release or publishes a package.
