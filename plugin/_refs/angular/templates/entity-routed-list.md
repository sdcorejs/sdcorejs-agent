# Routed list page templates

<!-- executable-reference-default: partial-example -->

### list.component.ts
```typescript
import { ChangeDetectionStrategy, Component, OnInit, ViewChild, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  SdButton,
  SdPageComponent,
  SdPermissionDirective,
  SdSwitch,
  SdTable,
  SdTabComponent,
  SdTableCellDefDirective,
  SdTableOption,
} from '<CORE_UI_PACKAGE_NAME>/components';

import { [Entity]DTO } from '../../services/[entity].model';
import { [Entity]Service } from '../../services/[entity].service';

@Component({
  selector: '[entity]-list',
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
    <sd-page title="[Entity Display Name]">
      <div class="d-flex align-items-center" role="toolbar" headerRight>
        <sd-button
          *sdPermission="'[MODULE]_[ENTITY]_CREATE'"
          title="<localized text>"
          aria-label="<localized text>"
          type="fill"
          prefixIcon="add"
          (click)="onCreate()">
        </sd-button>
      </div>

      <div class="h-full p-8">
        @if (tableOption()) {
          <sd-table [option]="tableOption()!" #table autoId="[module]_[entity]">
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
  name: '[Entity Display Name]',
  color: 'primary',
})
export class ListComponent implements OnInit {
  @ViewChild(SdTable) table!: SdTable<[Entity]DTO>;

  readonly #router = inject(Router);
  readonly #activatedRoute = inject(ActivatedRoute);
  readonly #[entity]Service = inject([Entity]Service);

  readonly tableOption = signal<SdTableOption<[Entity]DTO> | null>(null);

  ngOnInit(): void {
    const filterCount = 1;
    const externalFilterPerRow = filterCount <= 4 ? 4 : 6;
    const hideExternalFilterToolbar = Math.ceil(filterCount / externalFilterPerRow) <= 1;

    this.tableOption.set({
      key: '[module]-[entity]-list',
      type: 'server',
      reload: { visible: true },
      config: { visible: true },
      filter: {
        externalFilterPerRow,
        hideExternalFilterToolbar,
        externalFilters: [
          // EXAMPLE filter — replace with the entity's actual business filters
          // (or remove if the list has none). The `required: true` + empty
          // result on missing value pattern is what we want to keep; the
          // `projectId / 'P001 - Sample Project'` shape is placeholder data.
          {
            field: 'projectId',
            title: '<localized text>',
            type: 'values',
            defaultShowing: true,
            required: true,
            option: {
              valueField: 'id',
              displayField: 'display',
              items: async () => [{ id: 'P001', display: 'P001 - Sample Project' }],
            },
          },
        ],
      },
      items: async (_, pagingRequest) => this.#[entity]Service.paging(pagingRequest),
      columns: [
        {
          title: '<localized text>',
          field: 'code',
          type: 'string',
          width: '150px',
          click: (_value, row) => this.#onDetail(row.id),
        },
        {
          title: '<localized text>',
          field: 'name',
          type: 'string',
          width: '300px',
        },
        {
          title: '<localized text>',
          field: 'isActivated',
          type: 'boolean',
          option: { displayOnTrue: '<localized text>', displayOnFalse: '<localized text>' },
          width: '150px',
        },
        // Audit columns — mandatory on every primary list page. Check the
        // actual DTO/BaseEntity field names (Spring uses `createdDate`, .NET
        // `CreatedDate`, Django `created_at`, etc.) and adjust if needed.
        { title: '<localized text>', field: 'createdAt', type: 'datetime', width: '180px' },
        { title: '<localized text>', field: 'createdBy', type: 'string', minWidth: '180px' },
        { title: '<localized text>', field: 'updatedAt', type: 'datetime', width: '180px' },
        { title: '<localized text>', field: 'updatedBy', type: 'string', minWidth: '180px' },
      ],
    });
  }

  onCreate(): void {
    this.#router.navigate(['create'], { relativeTo: this.#activatedRoute });
  }

  async onChangeIsActivated(item: [Entity]DTO): Promise<void> {
    // All [Entity]SaveReq fields are optional (`<localized text>`), so a partial payload is type-safe.
    await this.#[entity]Service.update(item.id, { isActivated: item.isActivated });
    this.table.reload();
  }

  #onDetail(id: string): void {
    this.#router.navigate(['detail', id], { relativeTo: this.#activatedRoute });
  }
}
```
