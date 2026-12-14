# Entity service

Read the existing client, model declarations, endpoint contract, interceptor/error policy and a sibling service. Keep HTTP or repository access, transport mapping and error propagation here. Page components own editing and display. The [route guard](routes.md) owns the decision to enter an ID route.

Expose only the operations the feature needs. The list uses its collection query with the feature's filter, sort and pagination contract. The guard uses one detail lookup by the actual identifier. Create and update accept their [declared requests](model.md) and return the ID, record or acknowledgement documented by the endpoint. Reuse the project's Observable or Promise API and its cancellation semantics.

Propagate an identifiable failure including the status for forbidden, missing, server and unavailable responses. Returning an empty DTO on error would admit a broken page. Follow the existing interceptor/notification contract. Keep routing decisions and mutable user drafts out of a transport service. If a cache participates in navigation, partition by identity and access scope and invalidate according to the feature's write contract.

Choose the existing stateless or feature-scoped provider convention. Mutable facades/stores must not use the root variant by default. The [provider examples](../write-code/service-providers.md) illustrate how the service declaration and route registration agree.

## Sharing state and save events

A domain service can own state that several components need. Give both tabs the same service instance through their nearest common injector. In a monorepo keep the implementation in its owning domain. Use the host's public contract if communication crosses independently bootstrapped remotes. A shared library alone does not create a shared runtime instance.

For a current value, expose a read-only signal or the project's state observable. For “an invoice was saved”, expose a typed, non-replaying event. For example, a private RxJS `Subject<InvoiceSaved>` can expose `saved$ = subject.asObservable()`. Publish once, after the API confirms the mutation, from the service or facade that owns the write. Failed, canceled or invalid submissions produce no success event. Keep the payload small, such as the entity ID and relevant tenant or parent scope. Reuse an existing query invalidation mechanism when it already notifies the list.

In-app tabs sharing this injector can hear the event directly. Separate browser tabs or windows have separate memory. If live cross-window refresh is required, use the project's same-origin bridge (for example, `BroadcastChannel`) to send a scoped invalidation, then refetch with the receiving tab's own credentials. Bind listeners to the current session and tenant. Dispose or rebind them when that scope changes, and clear shared state when its owner ends. A newly opened list always loads current data.

Verify method, URL, identifier, request body, return mapping and propagated status with the target's HTTP or repository tests. Include the partial and full update shapes only when the target supports them.
