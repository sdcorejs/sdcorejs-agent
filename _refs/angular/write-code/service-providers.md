# Service provider examples

<!-- executable-reference-default: partial-example -->

Use the [service guide](../templates/service.md) to select the lifetime. These paired excerpts illustrate where to register a provider for each choice.

#### Feature-route-scoped pair (default)

Service:

```typescript
@Injectable()
export class [Entity]Service extends BaseService {
  // ... approved entity data-access methods
}
```

Entity route:

```typescript
import { Routes } from '@angular/router';

import { [Entity]Service } from './services/[entity].service';

export const [entity]Routes: Routes = [
  {
    path: '',
    providers: [[Entity]Service],
    children: [/* approved entity child routes */],
  },
];
```

Both full-page and side-drawer entity routes use this service import/provider
pair. Add an approved mutable facade beside the service only when the
architecture plan creates it.

#### Root-scoped stateless pair (alternative)

Service:

```typescript
@Injectable({ providedIn: 'root' })
export class [Entity]Service extends BaseService {
  // ... approved stateless entity data-access methods
}
```

Entity route:

```typescript
import { Routes } from '@angular/router';

export const [entity]Routes: Routes = [
  {
    path: '',
    children: [/* approved entity child routes */],
  },
];
```

The root-scoped entity route contains neither a service import nor a route-level
service registration. It may still register an approved mutable facade at the
route boundary, but that facade remains feature-scoped.
Mutable facades/stores must not use the root variant by default.
