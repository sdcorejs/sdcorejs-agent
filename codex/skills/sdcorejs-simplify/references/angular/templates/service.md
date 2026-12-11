# Entity service

Read the existing client, model declarations, endpoint contract, interceptor/error policy and a sibling service. Keep HTTP or repository access, transport mapping and error propagation here. Page components own editing and display. The [route guard](routes.md) owns the decision to enter an ID route.

Expose only the operations the feature needs. The list uses its collection query with the feature's filter, sort and pagination contract. The guard uses one detail lookup by the actual identifier. Create and update accept their [declared requests](model.md) and return the ID, record or acknowledgement documented by the endpoint. Reuse the project's Observable or Promise API and its cancellation semantics.

Propagate an identifiable failure including the status for forbidden, missing, server and unavailable responses. Returning an empty DTO on error would admit a broken page. Follow the existing interceptor/notification contract. Keep routing decisions and mutable user drafts out of a transport service. If a cache participates in navigation, partition by identity and access scope and invalidate according to the feature's write contract.

Choose the existing stateless or feature-scoped provider convention. Mutable facades/stores must not use the root variant by default. The [provider examples](../write-code/service-providers.md) illustrate how the service declaration and route registration agree.

Verify method, URL, identifier, request body, return mapping and propagated status with the target's HTTP or repository tests. Include the partial and full update shapes only when the target supports them.
