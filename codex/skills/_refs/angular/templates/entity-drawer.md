# List with embedded side drawer templates

<!-- executable-reference-default: partial-example -->

### Side-drawer Project Structure

Use the detected project structure first. This fallback intentionally shows one
cohesive drawer component; do not split a simple form into one component per
field or add unused folders/collaborators.

```
libs/[module]/
├── components/                           # Only stable module-level public consumers
│   ├── base-select/                      # Conditional; only after init-module's reuse/stability/consumer gate
│   └── [entity]-select/                  # Conditional; only with a verified module-level consumer contract
│
└── features/[entity]/
  ├── routes.ts                     # Only list route, no create/update/detail sub-routes
  ├── routes.spec.ts
  ├── components/
  │   └── detail-side-drawer/
  │       ├── detail-side-drawer.component.spec.ts
  │       └── detail-side-drawer.component.ts
  ├── pages/
  │   └── list/
  │       ├── list.component.spec.ts
  │       └── list.component.ts    # Contains embedded <sd-side-drawer>
  ├── services/
  │   ├── [entity].model.ts
  │   └── [entity].service.ts
  └── index.ts
```

Place `[entity]-select` at module/shared scope only when it has a stable contract
and verified consumers across feature boundaries. A domain-specific selector
used by one screen may remain feature-local, and a compatible existing Core UI
or project select should be reused instead. Do not generate `base-select` or an
entity wrapper for speculative future reuse.

### list.component.ts (Side-drawer variant)
```typescript
// Use when: <=6 fields, simple form, no separate page/route needed.
// Reference: _refs/angular/templates/entity-drawer.md

import { ChangeDetectionStrategy, Component, OnInit, ViewChild, computed, inject, signal, viewChild } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { Router } from '@angular/router';

import { SdButton, SdSection, SdTabComponent, SdTabelCellDefDirective, SdTable, SdTableOption } from '<CORE_UI_PACKAGE_NAME>/components';
import { SdSideDrawer } from '<CORE_UI_PACKAGE_NAME>/components/side-drawer';
import { SdInput, SdInputNumber, SdSelect, SdSwitch, SdTextarea } from '<CORE_UI_PACKAGE_NAME>/forms';
import { SdPageComponent, SdPermissionDirective } from '<CORE_UI_PACKAGE_NAME>/modules';
import { SdConfirmService, SdLoadingService, SdNotifyService } from '<CORE_UI_PACKAGE_NAME>/services';

import { [Entity]DTO, [Entity]SaveReq } from '../../services/[entity].model';
import { [Entity]Service } from '../../services/[entity].service';

@Component({
  selector: '[entity]-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SdButton, SdSection, SdSideDrawer, SdTable, SdTabelCellDefDirective,
            SdPermissionDirective, SdInput, SdInputNumber, SdSelect, SdSwitch, SdTextarea, SdPageComponent],
  template: `
    <sd-page title="[Entity Display Name]">
      <div class="d-flex align-items-center" role="toolbar" headerRight>
        <sd-button
          *sdPermission="'[MODULE]_[ENTITY]_CREATE'; sdPermissionKey: '[module]'"
          title="<localized text>" type="fill" prefixIcon="add" color="primary"
          (click)="onOpenCreate()">
        </sd-button>
      </div>
      <div class="h-full p-8">
        @if (tableOption(); as opt) {
          <sd-table [option]="opt" #table autoId="[module]_[entity]">
            <ng-template sdTableCellDef="isActivated" let-item="item">
              <sd-switch class="d-block text-center"
                [(model)]="item.isActivated" (sdChange)="onChangeIsActivated(item)"></sd-switch>
            </ng-template>
          </sd-table>
        }
      </div>
    </sd-page>

    <!-- Side-drawer: handles CREATE / UPDATE / DETAIL inline, no sub-routes needed -->
    @let _drawerState = drawerState();
    <sd-side-drawer #drawer [title]="drawerTitle()" width="480px">
      <div class="p-16">
        <sd-section title="<localized text>" noPaddingBody>
          <div class="row row-sm mx-0 pt-8">
            <!-- Add form fields here with [viewed]="_drawerState === 'DETAIL'" -->
            <div class="col-12">
              <sd-input label="<localized text>"
                [model]="drawerEntity.code"
                (modelChange)="onDrawerFieldChange('code', $event)"
                [form]="drawerForm" required
                [viewed]="_drawerState === 'DETAIL'"></sd-input>
            </div>
            <div class="col-12">
              <sd-input label="<localized text>"
                [model]="drawerEntity.name"
                (modelChange)="onDrawerFieldChange('name', $event)"
                [form]="drawerForm" required
                [viewed]="_drawerState === 'DETAIL'"></sd-input>
            </div>
          </div>
        </sd-section>

        <div class="d-flex justify-content-end gap-8 mt-16">
          @if (_drawerState === 'DETAIL') {
            <sd-button *sdPermission="'[MODULE]_[ENTITY]_UPDATE'; sdPermissionKey: '[module]'"
              title="<localized text>" type="fill" prefixIcon="edit" color="primary"
              (click)="onDrawerEdit()"></sd-button>
          } @else {
            <sd-button title="<localized text>" (click)="drawer.close()"></sd-button>
            <sd-button title="<localized text>" type="fill" prefixIcon="save" color="primary"
              [loading]="drawerSaving()" (click)="onDrawerSave()"></sd-button>
          }
        </div>
      </div>
    </sd-side-drawer>
  `,
})
@SdTabComponent({ component: ListComponent, name: '[Entity Display Name]', color: 'primary' })
export class ListComponent implements OnInit {
  @ViewChild(SdTable) table!: SdTable<[Entity]DTO>;
  readonly #drawer = viewChild.required<SdSideDrawer>('drawer');
  readonly #notifyService = inject(SdNotifyService);
  readonly #confirmService = inject(SdConfirmService);
  readonly #loadingService = inject(SdLoadingService);
  readonly #[entity]Service = inject([Entity]Service);

  readonly tableOption = signal<SdTableOption<[Entity]DTO> | null>(null);
  drawerForm = new FormGroup({});
  readonly drawerSaving = signal(false);
  drawerEntity: Partial<[Entity]SaveReq & { id?: string }> = {};
  readonly drawerState = signal<'CREATE' | 'UPDATE' | 'DETAIL'>('CREATE');
  readonly drawerTitle = computed(() => {
    const s = this.drawerState();
    if (s === 'CREATE') return '<localized text>';
    if (s === 'UPDATE') return '<localized text>';
    return '<localized text>';
  });

  ngOnInit(): void {
    this.tableOption.set({
      key: '[module]-[entity]-list',
      type: 'server',
      reload: { visible: true },
      config: { visible: true },
      items: async (_, pagingRequest) => this.#[entity]Service.paging(pagingRequest),
      selector: {
        actions: [{
          icon: 'delete',
          title: '<localized text>',
          click: rows => {
            this.#confirmService.confirm(`<localized text>`).then(() => {
              this.#onRemove(rows.map(e => e.id));
            });
          },
        }],
      },
      columns: [
        { title: '<localized text>', field: 'code', type: 'string', width: '150px', click: (_v, row) => this.#onOpenDetail(row) },
        { title: '<localized text>', field: 'name', type: 'string', minWidth: '250px' },
        { title: '<localized text>', field: 'isActivated', type: 'boolean',
          option: { displayOnTrue: '<localized text>', displayOnFalse: '<localized text>' }, width: '130px' },
        // Audit columns
        { title: '<localized text>', field: 'createdAt', type: 'datetime', width: '180px' },
        { title: '<localized text>', field: 'createdBy', type: 'string', minWidth: '150px' },
        { title: '<localized text>', field: 'updatedAt', type: 'datetime', width: '180px' },
        { title: '<localized text>', field: 'updatedBy', type: 'string', minWidth: '150px' },
      ],
    });
  }

  onOpenCreate = () => {
    this.drawerState.set('CREATE');
    this.drawerEntity = {};
    this.drawerForm.reset();
    this.#drawer().open();
  };

  #onOpenDetail = (row: [Entity]DTO) => {
    this.drawerState.set('DETAIL');
    this.drawerEntity = { ...row };
    this.#drawer().open();
  };

  onDrawerEdit = () => { this.drawerState.set('UPDATE'); };

  onDrawerFieldChange<K extends keyof [Entity]SaveReq>(key: K, value: [Entity]SaveReq[K]): void {
    this.drawerEntity = { ...this.drawerEntity, [key]: value };
  }

  onDrawerSave = async () => {
    if (this.drawerForm.invalid) { this.drawerForm.markAllAsTouched(); return; }
    this.drawerSaving.set(true);
    try {
      const { id, ...payload } = this.drawerEntity;
      if (id) {
        await this.#[entity]Service.update(id, payload as [Entity]SaveReq);
        this.#notifyService.success('<localized text>');
      } else {
        await this.#[entity]Service.create(payload as [Entity]SaveReq);
        this.#notifyService.success('<localized text>');
      }
      this.#drawer().close();
      this.table.reload();
    } finally { this.drawerSaving.set(false); }
  };

  #onRemove = (ids: string[]) => {
    this.#loadingService.start();
    this.#[entity]Service.remove(ids)
      .then(() => { this.#notifyService.success('<localized text>'); this.table.reload(); })
      .finally(() => this.#loadingService.stop());
  };

  onChangeIsActivated = (row: [Entity]DTO) => {
    this.#[entity]Service.update(row.id, { isActivated: row.isActivated }).catch(console.error);
  };
}
```

### routes.ts (Side-drawer variant — list only, no sub-routes)
```typescript
import { Routes } from '@angular/router';

import { [Entity]Service } from './services/[entity].service';

export const [entity]Routes: Routes = [
  {
    path: '',
    providers: [[Entity]Service],
    // Add [Entity]Facade only when approved. Remove this provider and import
    // together when selecting the root-scoped stateless service alternative.
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/list/list.component').then(m => m.ListComponent),
        data: { permission: '[MODULE]_[ENTITY]_LIST', permissionKey: '[module]' },
      },
    ],
  },
];
```
Provider placement follows the selected atomic pair above. Do not combine both
scopes or root-provide a mutable facade.
