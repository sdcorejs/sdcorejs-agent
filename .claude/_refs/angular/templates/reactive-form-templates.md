# Reactive Form — Code Templates

<!-- executable-reference-default: partial-example -->

Use these optional examples alongside [form sections](../write-code/form-sections.md), [create](create.md) or [update](update.md). For routed views, the [guard](routes.md) owns the initial record read.

The route/page remains the single overall form owner. When the approved Frontend
architecture plan extracts cohesive form sections or child collections, pass a
typed subgroup/FormArray into feature-local children using
[`feature-component-boundaries.md#detail-routepage-and-form-section-contracts`](./feature-component-boundaries.md#detail-routepage-and-form-section-contracts).
Do not create a second form/entity state inside those children. A small
one-section form may use the templates here without any extraction.

## Table of contents

- [form-validator.ts — shared `SdValidators` class](#form-validatorts--shared-sdvalidators-class)
- [detail.component.ts — lightweight model-binding first](#detailcomponentts--lightweight-model-binding-first)
- [detail-advanced.component.ts — with `FormArray` (dynamic fields)](#detail-advancedcomponentts--with-formarray-dynamic-fields)
- [Editable line-item FormArray contract](#editable-line-item-formarray-contract)
- [Worked example: Product entity](#worked-example-product-entity)
  - [product-validators.ts](#libssamplefeaturesproductvalidatorsproduct-validatorsts)
  - [product detail component with field-level errors](#product-form-and-field-level-errors)

---

## form-validator.ts — shared `SdValidators` class

```typescript
import { AbstractControl, ValidationErrors, ValidatorFn, AsyncValidatorFn } from '@angular/forms';
import { Observable, of } from 'rxjs';
import { map, catchError, debounceTime, distinctUntilChanged, first } from 'rxjs/operators';

export class SdValidators {
  // Validate that field is not only whitespace
  static notBlank(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;
      return /^\s+$/.test(control.value) ? { notBlank: true } : null;
    };
  }

  // Validate phone number format
  static phoneNumber(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;
      const phoneRegex = /^[0-9]{10,15}$/;
      return phoneRegex.test(control.value) ? null : { invalidPhone: true };
    };
  }

  // Validate email format
  static email(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emailRegex.test(control.value) ? null : { invalidEmail: true };
    };
  }

  // Validate URL format
  static url(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;
      try {
        new URL(control.value);
        return null;
      } catch {
        return { invalidUrl: true };
      }
    };
  }

  // Check unique value (async - requires service)
  static uniqueValue(service: any, fieldName: string): AsyncValidatorFn {
    return (control: AbstractControl): Observable<ValidationErrors | null> => {
      if (!control.value) return of(null);
      return service.checkUnique(fieldName, control.value).pipe(
        debounceTime(300),
        distinctUntilChanged(),
        first(),
        map(isUnique => (isUnique ? null : { duplicateValue: true })),
        catchError(() => of(null))
      );
    };
  }
}
```

## detail.component.ts — lightweight model-binding first

For a Core UI control that self-registers, bind the parent form and the declared field name, and use a plain editable model. This example shows a single editable name field inside the create or authorized update branch:

```html
<sd-input name="name" [form]="form" [(model)]="draft.name" required></sd-input>
```

Initialize confirmed defaults on [create](create.md). On [update](update.md), copy only editable fields from the record delivered by the guard into a fresh draft. Keep the original record for immutable fields, ID and revision. Render [detail](detail.md) as read-only. Check mode and access again at the save boundary. Map only fields accepted by the endpoint.

## detail-advanced.component.ts — with `FormArray` (dynamic fields)

Use this shape only when the screen has repeating sub-records (line items, attachments-with-metadata, multi-row config). For flat forms, the lightweight template above is preferred.

```typescript
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { SdButton, SdSection } from '<CORE_UI_PACKAGE_NAME>/components';
import { SdInput, SdInputNumber } from '<CORE_UI_PACKAGE_NAME>/forms';

@Component({
  selector: '[entity]-detail-advanced',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SdButton, SdSection, SdInput, SdInputNumber],
  template: `
    <!-- NOTE: @sdcorejs/angular form components self-register via [form]+name="..."
         (they do NOT implement ControlValueAccessor - formControlName won't bind).
         For FormArray/FormGroup nesting, pass the nested FormGroup instance to [form]. -->
    <div class="d-flex flex-column gap-16">
      <sd-section title="Thong tin chung" noPaddingBody>
        <div class="row row-sm mx-0">
          <div class="col-12 col-md-6">
            <sd-input label="Ten" [form]="form" name="name" [viewed]="isDetail()" required></sd-input>
          </div>
        </div>
      </sd-section>

      <sd-section noPaddingBody>
        <div class="d-flex align-items-center justify-content-between gap-12 p-16">
          <div class="d-flex flex-column gap-4">
            <span class="T16B">Danh sach dong</span>
            <span class="T12R text-black500">{{ items.length }} dong</span>
          </div>

          @if (!isDetail()) {
            <sd-button title="Them dong" type="outline" prefixIcon="add" size="sm" (click)="addItem()"></sd-button>
          }
        </div>

        <div class="d-flex flex-column gap-12 px-16 pb-16">
          @for (itemGroup of items.controls; track rowKey(itemGroup); let i = $index) {
            <div class="row row-sm align-items-start">
              <div class="col-12 col-md-6">
                <sd-input label="Ten dong" [form]="itemGroup" name="itemName" [viewed]="isDetail()" required></sd-input>
              </div>
              <div class="col-8 col-md-4">
                <sd-input-number label="So luong" [form]="itemGroup" name="quantity" [viewed]="isDetail()" [min]="1" required></sd-input-number>
              </div>
              <div class="col-4 col-md-2 d-flex justify-content-end gap-8 pt-24">
                @if (!isDetail()) {
                  <sd-button title="Xoa" type="icon" color="error" prefixIcon="delete" size="sm" (click)="removeItem(i)"></sd-button>
                }
              </div>
            </div>
          } @empty {
            <div class="d-flex flex-column align-items-center justify-content-center gap-12 p-24">
              <span class="T14R text-black500">Chua co dong nao</span>
              @if (!isDetail()) {
                <sd-button title="Them dong dau tien" type="outline" prefixIcon="add" size="sm" (click)="addItem()"></sd-button>
              }
            </div>
          }
        </div>
      </sd-section>

      <div class="d-flex align-items-center justify-content-end gap-8">
        <sd-button title="Luu" type="fill" prefixIcon="save" [disabled]="form.invalid" (click)="onSave()"></sd-button>
      </div>
    </div>
  `,
})
export class DetailAdvancedComponent implements OnInit {
  form!: FormGroup;
  items!: FormArray;
  readonly isDetail = computed(() => false);

  readonly #formBuilder = inject(FormBuilder);

  ngOnInit(): void {
    this.#initializeForm();
  }

  #initializeForm(): void {
    this.items = this.#formBuilder.array([
      this.#createItemFormGroup(),
    ]);

    this.form = this.#formBuilder.group({
      name: ['', [Validators.required]],
      items: this.items,
    });
  }

  #createItemFormGroup(): FormGroup {
    return this.#formBuilder.group({
      tempId: [crypto.randomUUID()],
      itemName: ['', [Validators.required]],
      quantity: [1, [Validators.required, Validators.min(1)]],
    });
  }

  addItem(): void {
    this.items.push(this.#createItemFormGroup());
  }

  removeItem(index: number): void {
    this.items.removeAt(index);
  }

  rowKey(itemGroup: unknown): string {
    const group = itemGroup as FormGroup;
    return group.get('id')?.value
      ?? group.get('tempId')?.value
      ?? String(this.items.controls.indexOf(group));
  }

  async onSave(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const payload = this.#normalizePayload();
    console.log(payload);
  }

  #normalizePayload(): Record<string, unknown> {
    const raw = this.form.getRawValue();
    return {
      ...raw,
      items: raw.items.map(({ tempId, ...item }: Record<string, unknown>) => item),
    };
  }
}
```

## Editable line-item FormArray contract

Use this contract for detail tables with add/remove/edit rows. It is intentionally explicit so generated UI has one source of truth and predictable save behavior.

```typescript
interface LineItemSaveReq {
  id?: string;
  productId: string;
  quantity: number;
  unitPrice?: number;
  note?: string;
  _deleted?: boolean;
}

interface ParentSaveReq {
  name: string;
  items: LineItemSaveReq[];
}

form = this.#fb.group({
  name: ['', [Validators.required]],
  items: this.#fb.array<FormGroup>([]),
});

get lineItems(): FormArray<FormGroup> {
  return this.form.get('items') as FormArray<FormGroup>;
}

#createLineItemGroup(item?: Partial<LineItemSaveReq>): FormGroup {
  return this.#fb.group({
    id: [item?.id ?? null],
    tempId: [crypto.randomUUID()],
    productId: [item?.productId ?? null, [Validators.required]],
    quantity: [item?.quantity ?? 1, [Validators.required, Validators.min(1)]],
    unitPrice: [item?.unitPrice ?? null, [Validators.min(0)]],
    note: [item?.note ?? null],
    _deleted: [item?._deleted ?? false],
  });
}

setLineItems(items: LineItemSaveReq[]): void {
  this.lineItems.clear();
  for (const item of items) {
    this.lineItems.push(this.#createLineItemGroup(item));
  }
}

addLineItem(): void {
  this.lineItems.push(this.#createLineItemGroup());
  this.form.markAsDirty();
}

removeLineItem(index: number): void {
  const group = this.lineItems.at(index) as FormGroup;
  const persistedId = group.get('id')?.value;

  if (persistedId) {
    group.patchValue({ _deleted: true });
  } else {
    this.lineItems.removeAt(index);
  }

  this.form.markAsDirty();
}

rowKey(group: unknown): string {
  const formGroup = group as FormGroup;
  return formGroup.get('id')?.value
    ?? formGroup.get('tempId')?.value
    ?? String(this.lineItems.controls.indexOf(formGroup));
}

#buildPayload(): ParentSaveReq {
  const raw = this.form.getRawValue();
  return {
    ...raw,
    items: raw.items
      .filter((item: LineItemSaveReq) => item.id || !item._deleted)
      .map(({ tempId, ...item }: LineItemSaveReq & { tempId?: string }) => item),
  };
}
```

Rules:

- The `FormArray` is the source of truth for the child rows. Do not maintain `itemsForDisplay` unless it is a read-only `computed()` derived from the form.
- Persisted rows keep their `id`; new rows use `tempId` only for `track`.
- Remove unsaved rows physically; mark persisted rows as `_deleted` only when the backend expects delete markers.
- Use `getRawValue()` so disabled fields required by the API are not dropped.
- Strip UI-only fields (`tempId`, `_expanded`, `_editing`) before save.
- On invalid save, call `form.markAllAsTouched()` once and stop. Do not save parent data while child rows are invalid.

## Worked example: Product entity

Use this when the lightweight model-binding shape isn't enough — typically when fields need typed validators (custom regex, cross-field rules) and surfaced error messages per field.

### `libs/sample/features/product/validators/product-validators.ts`

```typescript
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export class ProductValidators {
  static positivePrice(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;
      return control.value > 0 ? null : { negativePrice: true };
    };
  }

  static validSku(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;
      const skuRegex = /^[A-Z0-9\-]{5,20}$/;
      return skuRegex.test(control.value) ? null : { invalidSku: true };
    };
  }
}
```

### Product form and field-level errors

In CREATE, initialize the new product with the domain defaults (for example an active product and empty text inputs). In UPDATE, initialize the draft from the guard's product DTO, lock the existing code and keep the original product for request mapping. In DETAIL, show the product facts and authorized navigation. For a reused route bind the form to the next activation, retaining defaults for a new draft.

Apply product validators to the matching editable fields. Display a field error after touch or an attempted submit; derive the message from its actual validation result and localize it. Before an update, validate the draft and map the allowed fields. If the command requires the existing code, take it from the original product. Verify an edited display name reaches the API while a tampered code or audit value does not.
