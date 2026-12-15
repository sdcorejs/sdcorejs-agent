# UI Evidence Capture

## Contents

- [Action boundary](#action-boundary)
- [Implementation observations](#implementation-observations)
- [Capture contract](#capture-contract)
- [Verification](#verification)
- [Classification](#classification)
- [Documentation handoff](#documentation-handoff)

## Action boundary

For an agreed handoff, use the
[running UI comparison](ui-handoff-fidelity.md#running-ui-comparison).
For substantial UI changes, use [UI self-review](ui-self-review.md). The
guide-path and completed-loading assertions below apply to documentation captures.

`ui-evidence-capture` is a direct/internal test action used by documentation,
ship, or an explicitly requested capture. It reuses the target project's
existing browser runner and authenticated persona fixtures. It does not install
a runner, start an app, invent routes, bypass login, write guide prose, or
invoke Git.

Load `_refs/shared/documentation-layout.md` before accepting a documentation
capture path.

## Implementation observations

Publish one active `test_evidence.ui_self_review` record per required target
and fixture. For `kind: running-app`, record `target_id`, `fixture_id`,
`screen`, `route`, `device`, `state`, measured `content_width_css_px` and
`observations` with an `id` and actual `observed` value per checkpoint.
For example, both labels on `/editor` at 470 CSS px can read “Save” even
when publishing succeeds. Record the visible mismatch. For loading, capture
while the response is pending and check the settled state separately.
For each new custom control, capture `state: keyboard-focus` after Tab. Record whether the indicator follows the whole control, including the icon in a search field. Replace superseded records after rechecking.

For each applicable `kind: source-review` audit, record `check_id`
(`core-reuse`, `css-scope` or [`ui-reuse`](validation-map.md#ui-reuse-evidence)), `outcome` (`pass`, `required-fix` or
`unverified`) and the exact `source_ref`. Each check requires a concrete
`critique`, `evidence_ref`, `redactions_applied: true` and the tested
`associated_HEAD_or_diff`, `config_fingerprint` and `environment_fingerprint`.
For a dirty or unknown tree, bind `associated_HEAD_or_diff` to the exact
`source.fingerprint`. Using the revision alone requires independently verified
`source.dirty: false` at convergence and the same clean state on the final
current inputs to Ship, branch-ready and Git.

At capture time the browser runner or observer supplies independent
`current.ui_captures` entries. Record `source: real-browser`, `evidence_ref`,
`target_id`, `fixture_id`, actual screen, route, device, state, usable width and
the same three freshness fields. Hash the actual capture bytes into
`evidence_hash` (`sha256:v1:<64 lowercase hex digits>`) on both the capture
and its running-app record. Match the observations to the independently
recorded checkpoint IDs and measured values, including `false`. For a target
with a `persona`, verify the active persona on both records.
Redact observed values and references before handoff or persistence, set `redactions_applied: true` on every manifest entry including historical captures, and keep raw diagnostics local.
Convergence uses `source.ui_captures`, Ship uses `source_identity.ui_captures`
and branch-ready resolves the manifest again. A self-declared image kind
cannot establish capture provenance. [Validation map](validation-map.md#ui-self-review)

## Capture contract

Build this complete context for documentation/ship consumers. User-facing
output shows the capture result, image path/hash, provenance status, blockers,
and skipped checks; it does not echo the full structure by default.

```yaml
ui_capture_context:
  schema_version: 1
  capture_id: capture-orders-list
  change_ref: <change-id>
  guide_path: .sdcorejs/documentation/user-guides/orders/orders.md
  module_or_feature: orders
  scenario_id: orders-list-supervisor
  source_test_ref: e2e/orders-list.spec.ts
  associated_HEAD_or_diff: <sha-or-diff-fingerprint>
  environment:
    environment_id: local
    class: local
    base_url_source: E2E_BASE_URL
  persona:
    persona_id: supervisor
    auth_provenance: real-ui
    storage_state_id: supervisor
  runner: playwright
  target:
    route_or_state: /orders#orders-list-loaded
    viewport: { width: 1440, height: 1000 }
    locale: <detected-or-null>
    theme: <detected-or-null>
    selector_or_region: main
  assertions:
    login_redirect_absent: true
    access_denied_absent: true
    target_state_visible: true
    loading_complete: true
    pii_screening: pass
  image:
    file: .sdcorejs/documentation/user-guides/orders/images/list.png
    sha256: <digest>
    width: 1440
    height: 1000
    captured_at: <iso-time>
    kind: documentation
  redactions_applied: true
  classification: documentation # documentation | diagnostic
  result: verified
  blocker: null
```

References, not secret values, identify environment and actor.

## Verification

A verified capture requires:

1. the expected persona authenticated through `real-ui` or approved
   `manual-real-ui`;
2. `login_redirect_absent`, `access_denied_absent`, and
   `target_state_visible` all true;
3. the target state asserted before capture;
4. loading completed, PII screening passed, and necessary redactions applied;
5. an existing, non-empty, valid-decodable image with dimensions and SHA-256;
   the dependency-free layout helper independently decodes PNG chunk CRC,
   compressed scanlines, and dimensions, and rejects GIF/JPEG header-only
   claims rather than trusting self-asserted decodability;
6. provenance tied to current `associated_HEAD_or_diff`.
7. `guide_path` is an exact documentation-unit entry (or an explicitly approved
   existing path), and `image.file` is inside the same unit. A `_shared` image
   requires proven ownership by at least two units, including this guide.

Normalize accepted repository separators to `/`. Reject `..`, POSIX absolute
paths, Windows absolute/drive paths, paths outside the documentation root,
cross-unit images, and unproven `_shared` ownership. A non-empty `guidePath`
does not prove the relationship; invalid relationships fail closed.

A login page, access-denied page, blank state, stale build, failed selector, or
unknown auth provenance is not documentation evidence.

## Classification

- Verified, current, PII-safe guide capture: `documentation` and
  `required_with_change` when referenced by the changed guide.
- Failure screenshot, trace image, login redirect, or access-denied capture:
  `diagnostic` and `local_only`.
- Capture containing PII, secrets, tokens, or uncertain identity: blocked,
  `local_only`, and never promotable.
- Unknown or ambiguous provenance: blocked until re-captured or explicitly
  excluded.

Do not commit `storageState`, raw traces, videos, or diagnostic screenshots.

## Documentation handoff

Pass `test_context`, `test_status`, `test_evidence.captures`,
`ui_capture_context`, and `artifact_context` to `sdcorejs-documentation`
through the runtime channel or validated portable handoff.
Documentation may link the image only after verification. It owns guide prose;
the test track owns the real UI capture and technical evidence.
The runtime channel or portable handoff carries only exact consumer-required
fields and stable path/hash/evidence references, not the full guide, spec, plan,
diff, or log.
