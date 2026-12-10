# QC handoff and final acceptance

For an implementation handoff to QC or a final acceptance comment, use
`presentation: 2` with an explicit `purpose`. A QC handoff can report a
current unit or fixture test for a UI criterion and leave that criterion
pending. A final acceptance comment requires current, sufficient evidence for
every applicable approved criterion. Each N/A must resolve to its approved
scope and reason. For QC, an honestly failed mapped run or a missing case
keeps the affected AC pending with its failure or retest reason. Preserve any
independently proven AC result. A stale run, wrong owner, mismatched plan or
malformed evidence blocks the comment.

Use the accepted AC IDs from the approved decision coverage. Describe what
changed in short behavior bullets. For each AC, supply the check, a safe
observed result and, where relevant, synthetic test data. Cite a URL only
when it resolves to that criterion's current run or reviewed capture. The
builder derives outcomes, technical layers, cases and run counts. Proposed
criteria from intake and proposed edge cases await BA approval and contribute
zero to acceptance totals. Use limitations for outstanding retests.

```js
const input = {
  presentation: 2, purpose: 'qc-handoff', language: 'en',
  snapshot, latest_snapshot: refreshedSnapshot, delivery_id: 'orders-qc-1',
  validation_evidence: currentEvidence, e2e_policy: { behavior: 'ui' },
  link_policy: projectLinkPolicy,
  report: {
    environment: 'QC', date: '2026-12-09',
    changes: ['The order list shows its selected filter.', 'Reloading keeps the same tab.'],
    route: 'https://qa.example.com/orders?tab=open',
    checks: [{ id: 'AC-001', steps: 'Open and reload the Open tab.',
      test_data: 'Synthetic order 17', observed: 'The Open tab stayed selected.' }],
    limitations: ['QC still needs to repeat the flow against the deployed API.'],
    build: { merge_request: 'https://ci.example.com/orders/merge_requests/4' }
  }
};
const preview = createTicketUpdatePlan(input);
```

The host obtains `link_policy` from trusted project configuration or explicit
host-side scope. For the example it contains
`{ origins: ['https://qa.example.com', 'https://ci.example.com'], route_query: ['tab'] }`.
Use exact public HTTPS origins, sanctioned query names, redacted evidence and
approved ticket audiences. Ticket comments, attachments and display inputs
cannot add an allowed origin or query key. MR/deploy references describe the
build; acceptance requires the AC's own current mapped evidence.

At both preflight and readback, pass the original pinned `source_snapshot`,
the independently resolved current `link_policy`, and fresh
`validation_evidence`. Preflight also needs the latest remote snapshot, the
complete comment list and authority for the exact preview below. A changed
source, allowed link set, report or proof requires a new preview. An exact
remote write with a new revision and byte-identical readback can produce a
v2 receipt. Its `remote_sync_status: verified` confirms the comment arrived.
A QC receipt has `acceptance_status: pending`, including when some ACs passed.
For Audit or Ship, only `purpose: final-acceptance` with verified acceptance
and current canonical evidence can contribute acceptance evidence.

Use the same delivery ID when retrying one exact handoff. Use a separate ID
for a later final acceptance comment so the append-only marker and readback
identify each intended operation. Historical plain or presentation-1 plans
and receipts retain their original bytes, marker, hashes and readback rules.

## Test prerequisites

Supply observed preparations through `validation_evidence.test_prerequisites`.
Reopen the permission, configuration, data or deployment source for the ticket
and target environment at preflight and readback. Bind `owner_repository_id`,
`change_ref`, `source_revision`, `associated_HEAD_or_diff`, `config_fingerprint`,
`environment_fingerprint`, `environment`, `observed_at` and `rows` to the
latest verified ticket revision and current test context. Use a UTC ISO
timestamp for the observation.

Omit the field if preparation has not been checked. Supply an empty `rows`
list only after checking that nothing is needed. The localized table follows
the environment link. A checked-empty note goes in the build references.
An unfinished blocking row keeps its linked criteria pending. A ready blocking
row needs an identified owner. A changed observation invalidates the frozen
payload. Task proposals and report prose cannot establish readiness.
