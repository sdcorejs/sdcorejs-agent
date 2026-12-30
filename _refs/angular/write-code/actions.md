# Actions on Detail and List Pages

For approved detail or list actions, distinguish workflow transitions, bulk operations and custom side effects before choosing the control.

## Purpose

Define how to wire action buttons and side-effects on detail and list screens. "Action" here is **any button that calls a service method beyond the standard save / cancel** — workflow transitions are the most common case, but the rules below apply equally to:

- Workflow transitions: `submit`, `approve`, `reject`, `withdraw`, `publish`, `archive`
- Bulk operations on selected rows: bulk-approve, bulk-delete, bulk-export
- Custom side-effects: re-sync from upstream, recompute totals, send notification, mark-as-read, regenerate token, export to Excel, duplicate record
- Combined save + transition: "<localized text>" — save first, then call workflow method

Workflow actions are just one shape of action — the placement / confirm / permission / reload rules apply to all of them.

## When to use

- User asks "<localized text>", "custom action", "approve flow", "workflow", "bulk approve", "export excel", "<localized text>", "<localized text>", "<localized text>", "<localized text>", "<localized text>"
- After [detail](../templates/detail.md) or [list](../templates/list.md) generated the base screen and you need to add side-effects on top
- When a single button needs to combine validation + save + workflow transition (the "save and submit" pattern)

Defer to:
- [detail](../templates/detail.md) when the request is about the form / state machine itself (CREATE / UPDATE / DETAIL), not the side-effect buttons
- [list](../templates/list.md) when the request is about table columns / paging / filters (NOT the row / bulk action buttons)

## Placement matrix

```text
Detail screen (headerRight):
  CREATE state:  Save / Save + Submit (if workflow)
  UPDATE state:  Save / Save + Submit (if editable)
  DETAIL state:  Edit (if editable)
                 Workflow: Approve / Reject (if approvable)
                 Custom side-effects: Export / Re-sync / Duplicate / etc.

List screen:
  Toolbar (above table):       Create, Reload, Filter
  Selector actions (per-row    Bulk-submit, Bulk-approve, Bulk-reject,
   menu when rows selected):   Bulk-delete, Bulk-export, etc.
  Row action column (always    Edit, Detail (inline icons per row)
   visible):
```

The decisive question for placement: **does the action operate on the current record (detail) or on a selection (list)?**

## Action rules

Choose one scope from the placement matrix. Group only actions that share a scope. A quick row operation stays in its action column. A selection belongs in `selector.actions`. A list-wide operation without a selection, such as exporting all filtered results, belongs on the list toolbar.

| Decision | Required behavior |
| --- | --- |
| Visibility | Combine mode, current business flags and the verified grant for the exact operation. Bind `*sdPermission` on each button even on a guarded route. Check selection commands too. Use `computed()` signals or precomputed fields for flags, never template-called methods or getters. |
| Transition | Standalone submit, approve and reject require a persisted DETAIL record. Recheck the current status before mutation. The combined save flow below is the only transition entry in CREATE or UPDATE. |
| Confirmation | Use the project confirmation service for sensitive or destructive actions, including approval, rejection, deletion and bulk changes. Require confirm-with-input when the workflow needs a reason. Explain irreversible deletion. Show the selected count for bulk changes and a sample for irreversible batches. |
| Interaction | Use task-specific localized labels, including Vietnamese diacritics where applicable. Keep permission codes in English. Disable pending controls and show `[loading]="saving()"` or the project loading service. Notify success only after confirmation from the service. |

Use existing service methods. If one is missing, implement only the approved contract, including `bulkXxx(ids)` when supported. Follow [entity reuse](reuse-existing-entities.md) before adding related calls. Use the public exports covered by `_refs/shared/sdcorejs-utils.md` for formatting, IDs, queries, filters, transfers, clipboard and browser checks. Avoid deep imports.

In technical prototypes use mocks only with explicit `mock-service` approval. Never infer extra actions from prototype mode.

## Code templates

These optional bindings illustrate placement. Resolve each permission placeholder from the project registry. Leave an operation unavailable when its grant is unknown. Do not infer a custom grant from an edit or delete grant. Use the verified save grant for the current mode. The `canSave` signal requires CREATE or editable UPDATE and the matching save permission. Offer the combined button only when save and submit are both permitted. Filter the selector examples by the applicable grant and row eligibility before rendering.

### Detail headerRight — full state-aware example

```html
<div class="d-flex align-items-center" style="gap: 8px" headerRight>
  <sd-button title="<localized text>" (click)="onBack()" color="primary"></sd-button>

  @if (state() === 'DETAIL' && entity.id) {
    @if (approvable()) {
      <sd-button
        *sdPermission="rejectGrant; key: '<module>'"
        title="<localized text>" type="light" prefixIcon="thumb_down" color="primary"
        (click)="onReject()"></sd-button>
      <sd-button
        *sdPermission="approveGrant; key: '<module>'"
        title="<localized text>" type="light" prefixIcon="thumb_up" color="primary"
        (click)="onApprove()"></sd-button>
    }
    @if (editable()) {
      <sd-button
        *sdPermission="editGrant; key: '<module>'"
        title="<localized text>" type="fill" prefixIcon="edit" color="primary"
        (click)="onEdit()"></sd-button>
    }
  } @else if (canSave()) {
    <sd-button
      *sdPermission="saveGrant; key: '<module>'"
      title="<localized text>" type="fill" prefixIcon="save" color="primary"
      (click)="onSave()" [loading]="saving()"></sd-button>
    <sd-button
      *sdPermission="submitGrant; key: '<module>'"
      title="<localized text>" type="fill" prefixIcon="send" color="primary"
      (click)="onSaveAndSubmit()" [loading]="saving()"></sd-button>
  }
</div>
```

### List selector.actions — bulk operations

```typescript
selector: {
  actions: [
    {
      icon: 'send',
      title: '<localized text>',
      action: rows => this.onBulkSubmit(rows),
    },
    {
      icon: 'thumb_up',
      title: '<localized text>',
      action: rows => this.onBulkApprove(rows),
    },
    {
      icon: 'thumb_down',
      title: '<localized text>',
      action: rows => this.onBulkReject(rows),
    },
    {
      icon: 'download',
      title: '<localized text>',
      action: rows => this.onBulkExport(rows),
    },
  ],
}
```

### Executing a transition or side-effect

Use the existing [service contract](../templates/service.md) and the published [routes](../templates/routes.md). Await a Promise, or consume a one-shot Observable according to the project. Confirm a business write before showing success, closing a form or publishing a saved event. Keep one refresh owner per affected view.

| Intent | Execution and recovery |
| --- | --- |
| Save and submit a draft | In explicit CREATE or UPDATE, validate and map the allow-listed request. Use the created ID returned by the API, or the existing ID for update (including a void response). If save fails, preserve the draft and skip submit. If save succeeds but submit fails, retain the persisted ID and retry only the transition. |
| Submit, approve or reject an existing record | Use the selected record's verified ID, current permission and allowed workflow state. DETAIL is read-only. A transition on an existing record never creates a new one. |
| Bulk action | Confirm the selection and eligible IDs. Reconcile the confirmed successes when the API returns partial results. Refresh the active query once per completed batch. |
| Export | Use the existing read contract, handle failure and release busy state. A download does not publish a saved event. |

Choose the post-action destination from the feature contract, including its host mount. If a retained list already listens to confirmed writes, route the refresh through that mechanism. Prevent duplicate submission while a request is pending.

### Retry after a partial save

Keep the saved record and its ID on screen. Report which operation failed.
After a confirmed save, refresh affected data once, even if submission fails.
A confirmed rejection allows a submit-only retry. Check current eligibility and
permission first. Disable the control until the request settles.

This example uses a per-record draft. The submit adapter resolves `true` only
on confirmed success and `false` on confirmed rejection. A lost response
requires a server status check before another attempt. Only that check may
clear `needsRecheck` and it must also update `submitted`.

```ts
async function retrySubmission(
  draft: { id: string | null, pending: boolean, submitted: boolean, needsRecheck?: boolean },
  actions: {
    eligible(id: string): boolean,
    permitted(id: string): boolean,
    submit(id: string): Promise<boolean>,
    refresh(id: string): void
  }
) {
  const { id } = draft;
  if (!id || draft.pending || draft.submitted || draft.needsRecheck) return;
  if (!actions.eligible(id) || !actions.permitted(id)) return;
  draft.pending = true;
  try {
    try {
      draft.submitted = await actions.submit(id);
    } catch {
      draft.needsRecheck = true;
      return 'verify-status';
    }
    if (!draft.submitted) return 'saved-only';
    actions.refresh(id);
    return 'submitted';
  } finally {
    draft.pending = false;
  }
}
```

## Interaction tests

- Cancel a confirmation and assert zero writes. Repeat with a stale workflow status and verify the current state is shown.
- Fail validation on Save and Submit. Assert `markAllAsTouched()`, user feedback and no request. Fail only the second call on a valid draft and check the retry uses the same persisted ID.
- Double-click during a pending bulk operation. Return a partial success and assert one reconciliation and one refresh. Keep failed rows identifiable.
- Run an export and check that busy state clears on error and the list receives no saved event.

## Related references

- [detail](../templates/detail.md) — the detail component the action buttons attach to
- [list](../templates/list.md) — the list component for `selector.actions` + row action column
- [`./init-entity.md`](./init-entity.md) — when service methods (`approve`, `reject`, `bulkSubmit`, `exportExcel`) don't exist yet
- [`./reuse-existing-entities.md`](./reuse-existing-entities.md) — relation model/service reuse before creating service calls
