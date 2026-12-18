# TypeScript member access

For new or edited TypeScript, follow the target's lint configuration and framework requirements, then the track convention. Use the defaults below where those sources leave a choice. Preserve consumer contracts and leave unrelated members alone.

| Who needs this member? | Declaration to prefer |
| --- | --- |
| One method | Keep the value local to that method. |
| Only the class | Use an ECMAScript private field or method such as `readonly #service = inject(Service)` or `#load()`. |
| An Angular template or a subclass | Use `protected` for the binding or extension point. |
| An interface, caller or public binding | Use default public visibility. Keep the member available to its consumers. |

Use `readonly` for a reference assigned once. Check separately who can mutate its contents. When only the component should update a signal, keep the writable signal inside the class. Expose its `.asReadonly()` view at the narrowest visibility its readers need.

Preserve a constructor parameter property: removing `public` from `constructor(public id: string)` removes the property. Use `constructor(readonly id: string)` only if consumers have a read-only contract. Keep a restricted constructor such as `private constructor()` when its creation path requires it.

Keep NestJS constructor injection such as `constructor(private readonly service: Service)`. Keep decorated members and parameters compatible with the framework's decorators. Before converting a named member to `#`, check template bindings, subclasses, decorators and tests that spy by string name. Retain the named member when required, or move the test to observable behavior and rerun it. Verify access changes with the target compiler, strict template checks where applicable and affected consumers.
