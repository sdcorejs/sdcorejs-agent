// The host resolves the user's requested action from the conversation. Ticket
// identifiers are context, never an action selector or file-write authority.
export function resolveDocumentationAction({ requested_action, ticket_id = null, delivery } = {}) {
  if (['write', 'rewrite', 'improve', 'structure', 'convert', 'standardize'].includes(requested_action)) {
    return { mode: 'document-operation', operation: requested_action, writes: delivery === 'file', ticket_id };
  }
  const actions = {
    summarize: { mode: 'summarize', writes: false },
    comments: { mode: 'code-documentation', writes: true },
    'draft-user-guide': { mode: 'write-user-guide', writes: false },
    'write-user-guide': { mode: 'write-user-guide', writes: true },
    'record-requirement': { mode: 'write-requirement', writes: true },
    'technical-doc': { mode: 'write-technical-doc', writes: true },
  };
  if (!Object.hasOwn(actions, requested_action)) return { mode: 'clarify-intent', writes: false, ticket_id };
  return { ...actions[requested_action], ticket_id };
}
