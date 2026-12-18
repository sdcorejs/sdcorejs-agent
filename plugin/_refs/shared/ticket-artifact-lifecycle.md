# Ticket artifact ownership and closure

Product snapshots, assets and delivery receipts use the registry ticket root and
`ticket-snapshot`, `ticket-asset`, `ticket-delivery` kinds. Validate canonical
identity paths, JSON metadata, matching `change_ref` and exact filename/byte
hashes. Metadata cannot claim a ticket kind outside that root. Asset promotion
resolves a stored same-change snapshot, matching path/hash/size and, for binary
images, a privacy review bound to those bytes. Runtime bucket assertions alone
cannot promote an image. Reference images never become real UI test evidence.
Ticket files or parent paths that are symlinks fail closed. Preserve immutable
snapshots across refreshes; raw downloads and failed unreviewed captures remain
local diagnostics. See `../product/ticket-intake.md` for the writer protocol.
Delivery plans and receipts pass `readTicketDelivery` and resolve their exact
stored complete source snapshot. Identity, revision, source hash, owner and
change must match; an absent source or cross-ticket receipt remains unknown.
Closure follows validated snapshot attachments and delivery source references,
including already committed files. Available attachments require actual local
bytes; missing or modified bytes block closure. Ignored, uncommitted ticket files
cannot satisfy push closure merely because their bytes exist locally.
An included snapshot or delivery record also blocks closure when a required
dependency is classified as local-only or unrelated. Keep that dependency
excluded; never promote private bytes to make the record deliverable.
