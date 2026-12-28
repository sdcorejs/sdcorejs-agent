# Recover Spec or Plan Context From a File

Load this reference when a file supplies `spec_context` or `plan_context`.
A verified `context.pass` handoff or its validated portable equivalent can
supply the handoff directly. Execution always compares it with the sole
`plan_context` in the verified plan body. A legacy spec used only to verify
a handoff can be a receipt without an embedded context block.

1. Call `extractContextBlock(markdown, 'plan_context')` or
   `extractContextBlock(markdown, 'spec_context')` from
   `_refs/shared/context-block.mjs`. Require one real block and decode
   `block.raw` as one YAML document with the expected context mapping.
   Missing or duplicate blocks, invalid YAML, duplicate keys or an invalid
   context shape block file-backed recovery.
2. Compare the decoded contract fields exactly with the matching producer
   handoff, including scope, parent references, decision coverage and tasks.
   At approval `createApprovedArtifact` stores the approved body with LF line
   endings and Unicode NFC. Read the draft context embedded there for the
   producer handoff. Its self path/hash
   (`approved_plan_path` and `approved_plan_hash`, or `approved_spec_path`
   and `approved_spec_hash`) can still be empty, and its approval can still
   be false with a null timestamp. Resolve only producer-deferred self-identity
   and approval fields using the independently verified snapshot path, canonical
   `approval_hash`, protected approval metadata and matching authorized handoff.
   A populated path, hash or approval value that contradicts that evidence
   blocks recovery. Any other contract mismatch or missing independent
   evidence also blocks recovery.
3. Keep the original snapshot bytes. Run the consumer's established snapshot
   hash, conditional parent-graph and handoff checks. Execution still requires
   `prepareExecution` before dispatch or write. Report failed recovery to the
   owning spec or plan producer.
