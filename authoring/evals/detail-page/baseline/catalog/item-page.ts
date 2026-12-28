import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, type Observable, catchError, finalize, of, switchMap } from 'rxjs';
import { StockApi, editPath, listPath, type StockCard } from './feature';

type Intent = 'new' | 'amend' | 'inspect';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <button type="button" (click)="back()">Back</button>
    @if (intent === 'inspect' && card() && mayWrite) {
      <button type="button" (click)="edit()">Edit</button>
    }

    @if (mayWrite && (intent === 'new' || (intent === 'amend' && card()))) {
      <form [formGroup]="form" (ngSubmit)="save()">
        <label>Code <input formControlName="code" required></label>
        <label>Name <input formControlName="name" required></label>
        <button type="submit" [disabled]="!canSave()">Save</button>
      </form>
    } @else if (card(); as item) {
      <dl>
        <dt>Code</dt><dd>{{ item.code }}</dd>
        <dt>Name</dt><dd>{{ item.name }}</dd>
      </dl>
    }
    @if (suggestions().length) {
      <section aria-label="Suggestions">
        <h2>Suggestions</h2>
        <ul>
          @for (suggestion of suggestions(); track $index) {
            <li>{{ suggestion }}</li>
          }
        </ul>
      </section>
    }
  `,
})
export class ItemPage {
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #api = inject(StockApi);
  readonly #destroyRef = inject(DestroyRef);

  protected readonly intent: Intent = this.#route.snapshot.data['intent'];
  protected readonly mayWrite = this.#api.mayWrite;
  protected readonly card = signal<StockCard | null>(null);
  protected readonly suggestions = toSignal(
    this.#api.suggestions().pipe(catchError(() => of<string[]>([]))),
    { initialValue: [] as string[] },
  );
  protected readonly form = new FormGroup({
    code: new FormControl({ value: '', disabled: this.intent !== 'new' }, {
      nonNullable: true, validators: Validators.required,
    }),
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  readonly #values = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly #saving = signal(false);
  protected readonly canSave = computed(() => {
    const values = this.#values();
    const name = values.name?.trim();
    if (!this.mayWrite || this.#saving() || !this.form.valid || !name) return false;
    if (this.intent === 'new') return !!values.code?.trim();
    const card = this.card();
    return this.intent === 'amend' && !!card && name !== card.name;
  });

  constructor() {
    if (this.intent === 'new') return;
    this.#route.paramMap.pipe(
      switchMap(params => {
        this.card.set(null);
        const sku = params.get('sku');
        if (!sku) return EMPTY;
        return this.#api.getCard(sku).pipe(catchError(() => {
          void this.#router.navigateByUrl(listPath, { replaceUrl: true });
          return EMPTY;
        }));
      }),
      takeUntilDestroyed(),
    ).subscribe(card => {
      this.form.reset({ code: card.code, name: card.name });
      this.card.set(card);
    });
  }

  protected back() {
    return this.#router.navigateByUrl(listPath);
  }

  protected edit() {
    const card = this.card();
    if (this.mayWrite && this.intent === 'inspect' && card) {
      void this.#router.navigate(editPath(card.sku));
    }
  }

  protected save() {
    if (!this.canSave()) return;
    const name = this.form.controls.name.value.trim();
    const card = this.card();
    const write: Observable<unknown> | null = this.intent === 'new'
      ? this.#api.add({ code: this.form.controls.code.value.trim(), name })
      : card && this.#api.rename(card.sku, { name });
    if (!write) return;

    this.#saving.set(true);
    write.pipe(
      catchError(() => EMPTY),
      finalize(() => this.#saving.set(false)),
      takeUntilDestroyed(this.#destroyRef),
    ).subscribe(() => {
      if (this.card() === card) void this.back();
    });
  }
}
