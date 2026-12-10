# Full-page detail templates

<!-- executable-reference-default: partial-example -->

### Detail Layout Variant Template
```typescript
// Variant A: UnifiedCompact
// CREATE/UPDATE/DETAIL share same no-split layout
<sd-page>
  <sd-section title="<localized text>"> ...form/read-only blocks... </sd-section>
</sd-page>

// Variant B: UnifiedSplit
// CREATE/UPDATE/DETAIL share same split layout (left title, right form)
<sd-page>
  <div class="c-item align-items-start">
    <div class="c-item__label"><localized section label></div>
    <div class="c-item__content"> ...fields... </div>
  </div>
</sd-page>

// Variant C: AdaptiveSplitDetail
// CREATE/UPDATE: split editable form + anchor
// DETAIL: split read-only cards with sd-section-item
<sd-page>
  @if (state === 'DETAIL') {
    <div class="row row-sm mx-0">
      <sd-section class="col-4" title="<localized text>" noPaddingBody collapsable>
        <sd-section-item label="<localized text>" labelWidth="136px"><div>{{ entity.code }}</div></sd-section-item>
      </sd-section>
      <sd-section class="col-12 mt-16" title="<localized text>" collapsable>
        <sd-table [option]="tableOption"></sd-table>
      </sd-section>
    </div>
  } @else {
    <sd-anchor ellipsis>
      <sd-anchor-item title="<localized text>">
        <sd-section title="<localized text>" noPaddingBody collapsable> ...editable fields... </sd-section>
      </sd-anchor-item>
      <sd-anchor-item title="<localized text>">
        <sd-section title="<localized text>" collapsable> ...table/actions... </sd-section>
      </sd-anchor-item>
    </sd-anchor>
  }
</sd-page>
```

### Anchor Activation Heuristic
```text
Enable sd-anchor when one of these is true:
- form has >= 12 fields, or
- form has >= 3 business sections, or
- page includes at least one large child table/upload block plus other sections

If none match, keep regular section layout without anchor.
```

### Full-page Project Structure (UnifiedCompact / AdaptiveSplitDetail)

Use the detected project structure first. Add the optional `components/` and
collaborator files only when the approved architecture tree requires them.

```
libs/[module]/
└── features/[entity]/
  ├── routes.ts
  ├── routes.spec.ts
  ├── pages/
  │   ├── list/
  │   │   ├── list.component.spec.ts
  │   │   └── list.component.ts
  │   └── detail/
  │       ├── detail.component.spec.ts
  │       └── detail.component.ts
  ├── components/                   # Optional cohesive feature-local regions
  │   └── [region]/
  │       ├── [region].component.spec.ts
  │       └── [region].component.ts
  ├── services/
  │   ├── [entity].model.ts
  │   └── [entity].service.ts
  └── index.ts
```

### detail.component.ts
```typescript
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  SdButton,
  SdDate,
  SdDatetime,
  SdInput,
  SdInputNumber,
  SdPageComponent,
  SdPermissionDirective,
  SdSection,
  SdSelect,
  SdSwitch,
  SdTextarea,
  SdUploadFile,
} from '<CORE_UI_PACKAGE_NAME>/components';
import { SdConfirmService } from '<CORE_UI_PACKAGE_NAME>/services';
import { ActivatedRoute, Router } from '@angular/router';
import { [Entity]DTO, [Entity]SaveReq } from '../services/[entity].model';
import { [Entity]Service } from '../services/[entity].service';

@Component({
  selector: '[entity]-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    SdButton,
    SdDate,
    SdDatetime,
    SdInput,
    SdInputNumber,
    SdPageComponent,
    SdPermissionDirective,
    SdSection,
    SdSelect,
    SdSwitch,
    SdTextarea,
    SdUploadFile,
  ],
  template: `
    <sd-page [title]="pageTitle()">
      <div class="d-flex gap-8" role="toolbar" headerRight>
        @if (state() === 'CREATE' || state() === 'UPDATE') {
          <sd-button
            *sdPermission="'[MODULE]_[ENTITY]_DELETE'"
            title="<localized text>"
            type="fill"
            color="error"
            prefixIcon="delete"
            (click)="onDelete()">
          </sd-button>
          <sd-button
            title="<localized text>"
            type="fill"
            prefixIcon="save"
            (click)="onSave()">
          </sd-button>
        }
        <sd-button
          title="<localized text>"
          type="outline"
          prefixIcon="arrow_back"
          (click)="onBack()">
        </sd-button>
      </div>

      <div class="p-8">
        <sd-section>
          <sd-input
            label="<localized text>"
            [model]="entity.code"
            (modelChange)="onEntityFieldChange('code', $event)"
            [form]="form"
            required
            maxlength="32"
            [viewed]="isDetail()">
          </sd-input>

          <sd-input
            label="<localized text>"
            [model]="entity.name"
            (modelChange)="onEntityFieldChange('name', $event)"
            [form]="form"
            required
            maxlength="255"
            [viewed]="isDetail()">
          </sd-input>

          <sd-textarea
            label="<localized text>"
            [model]="entity.description"
            (modelChange)="onEntityFieldChange('description', $event)"
            [form]="form"
            maxlength="1000"
            [viewed]="isDetail()">
          </sd-textarea>

          <sd-switch
            label="<localized text>"
            [model]="entity.isActivated"
            (modelChange)="onEntityFieldChange('isActivated', $event)"
            [form]="form"
            [viewed]="isDetail()">
          </sd-switch>

          @if (!isDetail()) {
            <sd-upload-file
              label="<localized text>"
              #uploadFiles
              multiple
              [viewed]="isDetail()">
            </sd-upload-file>
          }
        </sd-section>
      </div>
    </sd-page>
  `,
})
export class DetailComponent implements OnInit {
  form = new FormGroup({});
  readonly state = signal<'CREATE' | 'UPDATE' | 'DETAIL'>('CREATE');
  entity: Partial<[Entity]SaveReq & { id?: string }> = {};
  readonly pageTitle = computed(() => {
    if (this.state() === 'CREATE') return '<localized text>';
    return this.state() === 'DETAIL' ? '<localized text>' : '<localized text>';
  });
  readonly isDetail = computed(() => this.state() === 'DETAIL');

  @ViewChild('uploadFiles') uploadFiles!: SdUploadFile;

  readonly #activatedRoute = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #confirmService = inject(SdConfirmService);
  readonly #[entity]Service = inject([Entity]Service);
  readonly #cdr = inject(ChangeDetectorRef);

  ngOnInit(): void {
    const url = this.#router.url;
    const id = this.#activatedRoute.snapshot.paramMap.get('id');

    if (url.includes('update') && id) {
      this.state.set('UPDATE');
      this.#detail(id);
    } else if (url.includes('detail') && id) {
      this.state.set('DETAIL');
      this.#detail(id);
    } else {
      this.state.set('CREATE');
    }
  }

  onEntityFieldChange<K extends keyof [Entity]SaveReq>(key: K, value: [Entity]SaveReq[K]): void {
    this.entity = { ...this.entity, [key]: value };
  }

  async onSave(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // Upload files first
    if (this.uploadFiles?.getUploadedFileInfos?.()?.length) {
      const fileIds = await Promise.all(
        this.uploadFiles.getUploadedFileInfos().map((f: any) => f.upload())
      );
      this.entity = { ...this.entity, fileIds: fileIds.filter(Boolean) };
    }

    try {
      const { id, ...payload } = this.entity;

      if (id) {
        await this.#[entity]Service.update(id, payload as [Entity]SaveReq);
      } else {
        const newEntity = await this.#[entity]Service.create(payload as [Entity]SaveReq);
        this.entity = newEntity;
        this.state.set('UPDATE');
        this.#cdr.markForCheck();
      }

      this.#router.navigate(['..'], { relativeTo: this.#activatedRoute });
    } catch (error) {
      console.error(error);
    }
  }

  async onDelete(): Promise<void> {
    const currentEntity = this.entity;
    if (!currentEntity.id) return;

    try {
      await this.#confirmService.confirm('<localized text>');
    } catch {
      // User cancelled — SdConfirmService rejects on cancel.
      return;
    }

    try {
      await this.#[entity]Service.remove(currentEntity.id);
      this.#router.navigate(['..'], { relativeTo: this.#activatedRoute });
    } catch (error) {
      console.error(error);
    }
  }

  onBack(): void {
    this.#router.navigate(['..'], { relativeTo: this.#activatedRoute });
  }

  async #detail(id: string): Promise<void> {
    try {
      this.entity = await this.#[entity]Service.detail(id);
      this.#cdr.markForCheck();
    } catch (error) {
      console.error(error);
    }
  }
}
```

### detail.component.ts (AdaptiveSplitDetail variant)
```typescript
// Use when: DETAIL must display read-only label-value pairs (sd-section-item),
//           while CREATE/UPDATE use editable form controls.
// Reference: _refs/angular/templates/entity-full-page.md

import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { SdButton, SdSection, SdTabComponent } from '<CORE_UI_PACKAGE_NAME>/components';
import { SdSectionItem } from '<CORE_UI_PACKAGE_NAME>/components/section';
import { SdInput, SdSelect, SdTextarea } from '<CORE_UI_PACKAGE_NAME>/forms';
import { SdPageComponent } from '<CORE_UI_PACKAGE_NAME>/modules';
import { SdLoadingService, SdNotifyService } from '<CORE_UI_PACKAGE_NAME>/services';

import { [Entity]SaveReq } from '../../services/[entity].model';
import { [Entity]Service } from '../../services/[entity].service';

@Component({
  selector: '[entity]-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SdInput, SdSelect, SdTextarea, SdButton, SdSection, SdSectionItem, SdPageComponent],
  template: `
    @let _state = state();
    <sd-page [title]="title()">
      <div class="d-flex align-items-center" style="gap: 8px" headerRight>
        <sd-button title="<localized text>" prefixIcon="replay" (click)="onBack()"></sd-button>
        @if (_state === 'DETAIL') {
          <sd-button title="<localized text>" type="fill" prefixIcon="edit" color="primary" (click)="onUpdate()"></sd-button>
        } @else {
          <sd-button title="<localized text>" type="fill" prefixIcon="save" color="primary" (click)="onSave()" [loading]="saving()"></sd-button>
        }
      </div>

      <div class="h-full p-8">
        @if (_state === 'DETAIL') {
          <!-- AdaptiveSplitDetail: read-only label-value layout -->
          <sd-section title="<localized text>" collapsable>
            <sd-section-item label="<localized text>" labelWidth="120px">{{ entity.code }}</sd-section-item>
            <sd-section-item label="<localized text>" labelWidth="120px">{{ entity.name }}</sd-section-item>
            <!-- Add more sd-section-item for each read-only field -->
          </sd-section>
        } @else {
          <!-- CREATE / UPDATE: editable form -->
          <sd-section title="<localized text>">
            <div class="row row-sm mx-0">
              <div class="col-6">
                <sd-input label="<localized text>"
                  [model]="entity.code"
                  (modelChange)="onFieldChange('code', $event)"
                  [form]="form" required maxlength="32"></sd-input>
              </div>
              <div class="col-6">
                <sd-input label="<localized text>"
                  [model]="entity.name"
                  (modelChange)="onFieldChange('name', $event)"
                  [form]="form" required></sd-input>
              </div>
              <!-- Add more form fields -->
            </div>
          </sd-section>
        }
      </div>
    </sd-page>
  `,
})
@SdTabComponent({
  component: DetailComponent,
  name: args => {
    if (args?.url?.includes('update')) return '<localized text>';
    if (args?.url?.includes('detail')) return '<localized text>';
    return '<localized text>';
  },
  color: args => {
    if (args?.url?.includes('update')) return 'warning';
    if (args?.url?.includes('detail')) return 'info';
    return 'success';
  },
})
export class DetailComponent implements OnInit {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #notifyService = inject(SdNotifyService);
  readonly #loadingService = inject(SdLoadingService);
  readonly #[entity]Service = inject([Entity]Service);
  readonly #cdr = inject(ChangeDetectorRef);

  form = new FormGroup({});
  readonly saving = signal(false);
  entity: Partial<[Entity]SaveReq & { id?: string }> = {};
  readonly id = signal<string>('');
  readonly state = signal<'CREATE' | 'UPDATE' | 'DETAIL'>('CREATE');
  readonly title = computed(() => {
    const s = this.state();
    if (s === 'CREATE') return '<localized text>';
    if (s === 'UPDATE') return '<localized text>';
    return '<localized text>';
  });

  ngOnInit() {
    const paramId = this.#route.snapshot.params?.['id'] ?? '';
    this.id.set(paramId);

    const url = this.#router.url;
    if (url.includes('update')) this.state.set('UPDATE');
    else if (url.includes('detail')) this.state.set('DETAIL');
    else this.state.set('CREATE');

    if (paramId) this.#loadDetail(paramId);
  }

  onFieldChange<K extends keyof [Entity]SaveReq>(key: K, value: [Entity]SaveReq[K]): void {
    this.entity = { ...this.entity, [key]: value };
  }

  #loadDetail = (id: string) => {
    this.#loadingService.start();
    this.#[entity]Service.detail(id)
      .then(e => {
        this.entity = e;
        this.#cdr.markForCheck();
      })
      .finally(() => this.#loadingService.stop());
  };

  onBack = () => {
    const path = this.state() === 'CREATE' ? ['../'] : ['../../'];
    this.#router.navigate(path, { relativeTo: this.#route, state: { replaceTab: true } });
  };

  onUpdate = () => {
    this.#router.navigate(['../../update', this.id()], { relativeTo: this.#route, state: { replaceTab: true } });
  };

  onSave = async () => {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    try {
      const { id, ...payload } = this.entity;
      if (id) {
        await this.#[entity]Service.update(id, payload as [Entity]SaveReq);
        this.#notifyService.success('<localized text>');
        this.#loadDetail(this.id());
      } else {
        const created = await this.#[entity]Service.create(payload as [Entity]SaveReq);
        this.#notifyService.success('<localized text>');
        this.#router.navigate(['../detail', created.id], { relativeTo: this.#route, state: { replaceTab: true } });
      }
    } finally { this.saving.set(false); }
  };
}
```
