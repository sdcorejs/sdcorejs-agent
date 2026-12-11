# Full-page detail templates

<!-- executable-reference-default: partial-example -->

### Detail Layout Variant Template
```typescript
// Variant A: UnifiedCompact
// CREATE/UPDATE/DETAIL share same no-split layout
<sd-page>
  <sd-section title="<localized text>"> ...form/read-only blocks... </sd-section>
</sd-page>

// Variant B: UnifiedSplit
// CREATE/UPDATE/DETAIL share same split layout (left title, right form)
<sd-page>
  <div class="c-item align-items-start">
    <div class="c-item__label"><localized section label></div>
    <div class="c-item__content"> ...fields... </div>
  </div>
</sd-page>

// Variant C: AdaptiveSplitDetail
// CREATE/UPDATE: split editable form + anchor
// DETAIL: split read-only cards with sd-section-item
<sd-page>
  @if (state === 'DETAIL') {
    <div class="row row-sm mx-0">
      <sd-section class="col-4" title="<localized text>" noPaddingBody collapsable>
        <sd-section-item label="<localized text>" labelWidth="136px"><div>{{ entity.code }}</div></sd-section-item>
      </sd-section>
      <sd-section class="col-12 mt-16" title="<localized text>" collapsable>
        <sd-table [option]="tableOption"></sd-table>
      </sd-section>
    </div>
  } @else {
    <sd-anchor ellipsis>
      <sd-anchor-item title="<localized text>">
        <sd-section title="<localized text>" noPaddingBody collapsable> ...editable fields... </sd-section>
      </sd-anchor-item>
      <sd-anchor-item title="<localized text>">
        <sd-section title="<localized text>" collapsable> ...table/actions... </sd-section>
      </sd-anchor-item>
    </sd-anchor>
  }
</sd-page>
```

### Anchor Activation Heuristic
```text
Enable sd-anchor when one of these is true:
- form has >= 12 fields, or
- form has >= 3 business sections, or
- page includes at least one large child table/upload block plus other sections

If none match, keep regular section layout without anchor.
```

### Full-page Project Structure (UnifiedCompact / AdaptiveSplitDetail)

Use the detected project structure first. Add the optional `components/` and
collaborator files only when the approved architecture tree requires them.

```
libs/[module]/
└── features/[entity]/
  ├── routes.ts
  ├── routes.spec.ts
  ├── pages/
  │   ├── list/
  │   │   ├── list.component.spec.ts
  │   │   └── list.component.ts
  │   └── detail/
  │       ├── detail.component.spec.ts
  │       └── detail.component.ts
  ├── components/                   # Optional cohesive feature-local regions
  │   └── [region]/
  │       ├── [region].component.spec.ts
  │       └── [region].component.ts
  ├── services/
  │   ├── [entity].model.ts
  │   └── [entity].service.ts
  └── index.ts
```

### detail.component.ts (AdaptiveSplitDetail variant)

Use [detail](detail.md) for the read-only facts and [create](create.md) or [update](update.md) for the draft. The layout can share the routed shell. The ID guard loads before activation and supplies the record through the [route contract](routes.md). Choose the compact or split layout from the approved design and the feature's installed components.
