# Entity model

Locate the domain types, transport DTOs, endpoint schema and existing consumers before adding a declaration. Reuse or extend existing contracts. Keep types beside the owning feature using its file naming and export conventions. In a monorepo, the domain that owns the data owns these types. Expose a DTO or a small event contract through its public package entry point when another remote actually consumes it. For independently deployed consumers, preserve compatibility with versions still in use.

| Contract | What to establish |
| --- | --- |
| List row | Fields the collection endpoint actually returns, including display labels and paging metadata where applicable. |
| Detail DTO | Identity, nullable fields, related IDs or summaries, server-managed facts and any revision required by update. This is the record the route guard hands to the page. |
| Create request | Accepted writable fields, required defaults, relationships, resolved file IDs and nested rows. |
| Update request | Patch or full-command semantics, mutable fields, immutable values the endpoint requires and any concurrency token. |
| View model | Display and editing state belonging to the screen. Keep UI-only keys out of transport payloads. |

Keep feature constants for enumerated values and localized display options when the project owns those definitions. Reuse the common base entity only for fields guaranteed by this service. Give distinct import or workflow commands their own types when those operations have different inputs.

Share a type only where the contracts coincide. Preserve wire-level nullability and casing or map them explicitly in the [service](service.md). Reuse referenced entity types or model a relation by ID when that is all the endpoint returns. Verify real response and request examples against the declarations and type-check existing consumers.
