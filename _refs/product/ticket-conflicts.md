# Pending ticket conflicts

During Intake or Refresh, compare the observed requirements and the applicable
Spec or blueprint. For each contradiction supply its two attributable sources,
the effect on implementation or tests and a recommended choice.

```js
const finding = {
  source_refs: ['description', 'comment:comment-1'],
  effect: 'The API and its boundary tests must either round or reject decimals.',
  recommendation: 'Ask Spec to retain rounding for existing clients.',
};
const captured = createTicketSnapshot({ ...intake, conflicts: [finding] }, decisionContext);
const refreshed = compareTicketSnapshots(previous, next, { ...decisionContext, conflicts: newFindings });
```

A ticket reference selects a captured source field. An owner document reference
uses `{path, sha256, ref}` with the observed repository-relative path, exact
file-byte hash and a matching ID or heading. The caller identifies a real
contradiction. A revision change alone supplies no finding.

On every tracked Intake or Refresh, pass the `resolveProductLedgerTarget`
feature and owner arguments, the actual `current_repository_id`, and a `files`
inventory from that owner. Include the canonical and legacy decisions paths
when present, the referenced immutable snapshots and the cited document bytes.
New findings require current bytes in `files`. If another cited document has
changed or moved, the host may pass `decisionContext.source_versions` with
`{path, bytes}` entries from the verified owner's history. Use the original
path and exact bytes for each stored reference. Read only authorized sources
from the verified owner repository.
Even a run with no new findings reads the feature's existing decisions. Only
the host supplies local write `authorization` with `source` (`explicit-user`
or `session-delegation`), the instruction `reference`, `owner_repository_id`
and the resolved decisions `path`. Carry existing scoped authority forward.

`conflict_review.pending` preserves the sanitized proposals and their exact
snapshot hashes. `ready` supplies a conditional write for the owner's
`.sdcorejs/product/decisions/<feature>.md`. Persist the immutable ticket
bundle first. Verify the destination and use `expected_sha256` as the
precondition for replacement, or create exclusively when it is null.
Use the host's conditional write or serialize the check and replacement.
Reread the bytes, check `write.sha256`, and run the
review on the stored inventory. A concurrent edit requires a fresh review.
After an observed decisions write, add just that Product document to closure
using `buildProductArtifactContext` in Update mode alongside the ticket bundle.

`recorded` confirms that the cited proposal and its sources were read back.
For a citation to the decisions file itself, review checks the preserved bytes
before its top-level conflict block, including any original line endings.
Fenced examples and HTML comments carry no proposals. Retrying an identical
recorded finding verifies its sources and produces no additional write.
`pending` reports blockers such as unavailable owner bytes or missing authority.
Keep the proposal in the handoff. Preserve legacy-only decisions until the
authorized feature migration. On resume, present each recovered conflict to
Spec unless its two sources and behavior already have an independently approved
disposition. In that case cite the approved Spec revision, decision ID and
approval hash alongside the original proposal. The recorded proposal remains
historical evidence. An edited ticket or its claim of approval cannot resolve it.
