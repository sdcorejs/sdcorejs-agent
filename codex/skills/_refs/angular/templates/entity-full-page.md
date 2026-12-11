# Full-page entity layouts

### Detail Layout Variant Template

Choose the layout from the approved design, the amount of information and an equivalent local screen. A compact page can use one section. A long editable form may group related fields with section navigation. A read-only summary can prioritize key facts and a status header even when create and update share a different layout.

### Full-page Project Structure

Locate existing route containers and feature-local children. A small page can own its form and save flow. Extract a cohesive section, workflow or child collection only when its state, interaction or tests justify the boundary. Register only the components and providers used by the feature.

### detail.component.ts (AdaptiveSplitDetail variant)

Use [detail](detail.md) for facts and available actions, [create](create.md) for defaults and [update](update.md) for the editable draft. The [guard](routes.md) admits ID routes with a full record. Rebind when the ID changes. Share the same service instance when open tabs exchange [confirmed-save events](service.md#sharing-state-and-save-events).
