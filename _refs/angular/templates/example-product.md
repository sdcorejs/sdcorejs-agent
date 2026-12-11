# Worked Example — `product` entity

<!-- executable-reference-default: partial-example -->

Reference output from a complete init-entity run (the `sdcorejs-angular` orchestrator with the [`init-entity.md`](../write-code/init-entity.md) pack) against `product`. Use this example to compare the shapes of the files. Select the per-file guides and the target feature’s contracts when generating code.

## Contents
- `libs/sample/features/product/services/product.model.ts`
- `libs/sample/features/product/services/product.service.ts`
- `libs/sample/features/product/pages/list/list.component.ts`
- `libs/sample/features/product/pages/detail/detail.component.ts`

---

## 6. Example Output

### File: `libs/sample/features/product/services/product.model.ts`
```typescript
import { BaseEntity } from '@sample/services';

export const PRODUCT_CATEGORIES = [
  { value: 'ELECTRONICS', display: '<localized text>' },
  { value: 'CLOTHING', display: '<localized text>' },
  { value: 'FOOD', display: '<localized text>' },
];

export interface ProductSaveReq {
  code?: string;
  name?: string;
  description?: string;
  price?: number;
  stock?: number;
  category?: string;
  isActivated?: boolean;
  fileIds?: string[];
}

// Scaffold default Service output contract. If the raw backend API differs,
// ProductService owns the mapper and keeps raw API types internal.
export type ProductDTO = Required<ProductSaveReq> & BaseEntity;
```

### File: `libs/sample/features/product/services/product.service.ts`
```typescript
import { Injectable, inject } from '@angular/core';
import { BaseService } from '@sample/services';
import { ProductDTO, ProductSaveReq } from './product.model';

@Injectable({ providedIn: 'root' })
export class ProductService extends BaseService {
  readonly #api = this.register<ProductDTO, ProductSaveReq>('product');

  paging = this.#api.paging;
  search = this.#api.search;
  all = this.#api.all;
  detail = this.#api.detail;
  create = this.#api.create;
  update = this.#api.update;
  remove = this.#api.remove;

  // UI-only fields such as checked/selected/displayName belong in component
  // ViewModels unless this Service explicitly derives and guarantees them.
}
```

### File: `libs/sample/features/product/pages/list/list.component.ts`
```typescript
import { ChangeDetectionStrategy, Component, OnInit, ViewChild, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  SdButton,
  SdPageComponent,
  SdPermissionDirective,
  SdSwitch,
  SdTable,
  SdTableCellDefDirective,
  SdTableOption,
  SdTabComponent,
} from '<CORE_UI_PACKAGE_NAME>/components';

import { ProductDTO, PRODUCT_CATEGORIES } from '../../services/product.model';
import { ProductService } from '../../services/product.service';

@Component({
  selector: 'product-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SdButton,
    SdPageComponent,
    SdTable,
    SdTableCellDefDirective,
    SdPermissionDirective,
    SdSwitch,
  ],
  template: `
    <sd-page title="<localized text>">
      <div class="d-flex align-items-center" role="toolbar" headerRight>
        <sd-button
          *sdPermission="'SAMPLE_PRODUCT_CREATE'"
          title="<localized text>"
          aria-label="<localized text>"
          type="fill"
          prefixIcon="add"
          (click)="onCreate()">
        </sd-button>
      </div>

      <div class="h-full p-8">
        @if (tableOption()) {
          <sd-table [option]="tableOption()!" #table autoId="sample_product">
            <ng-template sdTableCellDef="isActivated" let-item="item">
              <sd-switch [(model)]="item.isActivated" (sdChange)="onChangeIsActivated(item)"></sd-switch>
            </ng-template>
          </sd-table>
        }
      </div>
    </sd-page>
  `,
})
@SdTabComponent({
  component: ListComponent,
  name: '<localized text>',
  color: 'primary',
})
export class ListComponent implements OnInit {
  @ViewChild(SdTable) table!: SdTable<ProductDTO>;

  readonly #router = inject(Router);
  readonly #activatedRoute = inject(ActivatedRoute);
  readonly #productService = inject(ProductService);

  readonly tableOption = signal<SdTableOption<ProductDTO> | null>(null);

  ngOnInit(): void {
    this.tableOption.set({
      key: 'sample-product-list',
      type: 'server',
      reload: { visible: true },
      config: { visible: true },
      items: async (_, pagingRequest) => this.#productService.paging(pagingRequest),
      columns: [
        {
          title: '<localized text>',
          field: 'code',
          type: 'string',
          width: '120px',
          click: (_value, row) => this.#onDetail(row.id),
        },
        {
          title: '<localized text>',
          field: 'name',
          type: 'string',
          width: '250px',
        },
        {
          title: '<localized text>',
          field: 'price',
          type: 'number',
          width: '120px',
        },
        {
          title: '<localized text>',
          field: 'stock',
          type: 'number',
          width: '120px',
        },
        {
          title: '<localized text>',
          field: 'category',
          type: 'values',
          option: {
            items: PRODUCT_CATEGORIES,
            valueField: 'value',
            displayField: 'display',
          },
          width: '150px',
        },
        {
          title: '<localized text>',
          field: 'isActivated',
          type: 'boolean',
          option: { displayOnTrue: '<localized text>', displayOnFalse: '<localized text>' },
          width: '120px',
        },
      ],
    });
  }

  onCreate(): void {
    this.#router.navigate(['create'], { relativeTo: this.#activatedRoute });
  }

  async onChangeIsActivated(item: ProductDTO): Promise<void> {
    await this.#productService.update(item.id, { isActivated: item.isActivated });
    this.table.reload();
  }

  #onDetail(id: string): void {
    this.#router.navigate(['detail', id], { relativeTo: this.#activatedRoute });
  }
}
```

### File: `libs/sample/features/product/pages/detail/detail.component.ts`

For this feature, the [routes](routes.md) identify create, detail and update. On an ID route the guard checks permission and reads the product once before entry. The screen uses that record to display facts or initialize a separate edit draft.

| Mode | Product behavior |
| --- | --- |
| [Create](create.md) | Start with confirmed defaults, allow a new code, validate and map the product create request. Resolve uploaded file IDs before saving. |
| [Detail](detail.md) | Show the product code, name, category, status and other approved facts. Offer Edit only to an authorized user. |
| [Update](update.md) | Lock the existing code, allow edits to approved fields, and send the routed product ID. Omit code for a partial update, or use the original code when the service requires a full command. Exclude audit fields from the draft payload. |

An unavailable product goes to the registered error destination without constructing this page. A category lookup failure leaves the product available. Back and successful saves follow the destinations declared for this feature.
