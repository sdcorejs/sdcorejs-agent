import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { editPath, listPath, StockApi, StockCard } from './feature';

type Intent = 'new' | 'amend' | 'inspect';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="back()">Back</button>
    @if (loading()) {
      <p role="status">Loading item…</p>
    } @else if (readFailed()) {
      <button type="button" (click)="load()">Retry</button>
    } @else if (intent() === 'inspect' || !mayWrite) {
      @if (card(); as item) {
        <dl>
          <dt>Code</dt><dd>{{ item.code }}</dd>
          <dt>Name</dt><dd>{{ item.name }}</dd>
          <dt>Last changed</dt><dd>{{ item.changedAt }}</dd>
        </dl>
        @if (mayWrite) {
          <button type="button" (click)="edit()">Edit</button>
        }
      }
    } @else if (intent() === 'new' || card()) {
      <form [formGroup]="form" (ngSubmit)="save()">
        <label>Code <input formControlName="code"></label>
        @if (form.controls.code.touched && form.controls.code.invalid) {
          <p>Code is required.</p>
        }
        <label>Name <input formControlName="name" list="stock-names"></label>
        <datalist id="stock-names">
          @for (name of suggestions(); track $index) {
            <option [value]="name">{{ name }}</option>
          }
        </datalist>
        @if (form.controls.name.touched && form.controls.name.invalid) {
          <p>Name is required.</p>
        }
        <button type="submit" [disabled]="!canSave()">Save</button>
      </form>
    }
  `,
})
export class ItemPage implements OnInit {
  readonly #api = inject(StockApi);
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #destroy = inject(DestroyRef);
  #read?: Subscription;
  #write?: Subscription;

  protected readonly mayWrite = this.#api.mayWrite;
  protected readonly intent = signal<Intent>('inspect');
  protected readonly card = signal<StockCard | null>(null);
  protected readonly suggestions = signal<string[]>([]);
  protected readonly loading = signal(false);
  protected readonly readFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
  });

  ngOnInit(): void {
    this.#route.paramMap.pipe(takeUntilDestroyed(this.#destroy)).subscribe(() => this.load());
    this.#api.suggestions().pipe(takeUntilDestroyed(this.#destroy)).subscribe({
      next: names => this.suggestions.set(names),
      error: () => this.suggestions.set([]),
    });
  }

  protected load(): void {
    this.#read?.unsubscribe();
    this.#write?.unsubscribe();
    const { data, paramMap } = this.#route.snapshot;
    const intent: Intent = data['intent'];
    this.intent.set(intent);
    this.card.set(null);
    this.readFailed.set(false);
    this.saving.set(false);
    this.loading.set(false);
    this.form.reset({ code: { value: '', disabled: intent !== 'new' }, name: '' });
    if (intent === 'new') return;

    const sku = paramMap.get('sku');
    if (!sku?.trim()) {
      this.recoverMissing();
      return;
    }
    this.loading.set(true);
    this.#read = this.#api.getCard(sku).pipe(takeUntilDestroyed(this.#destroy)).subscribe({
      next: item => {
        this.form.reset({ code: { value: item.code, disabled: true }, name: item.name });
        this.card.set(item);
        this.loading.set(false);
      },
      error: error => {
        this.loading.set(false);
        if (error instanceof Error && error.message === 'missing') {
          this.recoverMissing();
        } else {
          this.readFailed.set(true);
        }
      },
    });
  }

  private recoverMissing(): void {
    void this.#router.navigateByUrl(listPath, { replaceUrl: true });
  }

  protected back(): void {
    void this.#router.navigateByUrl(listPath);
  }

  protected edit(): void {
    const item = this.card();
    if (this.intent() === 'inspect' && this.mayWrite && item) {
      void this.#router.navigate(editPath(item.sku));
    }
  }

  protected canSave(): boolean {
    if (!this.mayWrite || this.saving() || !this.form.valid) return false;
    if (this.intent() === 'new') return true;
    const item = this.card();
    return this.intent() === 'amend' && !!item && this.form.controls.name.value.trim() !== item.name;
  }

  protected save(): void {
    if (!this.canSave()) return;
    const name = this.form.controls.name.value.trim();
    let write: Observable<unknown>;
    this.saving.set(true);
    if (this.intent() === 'new') {
      write = this.#api.add({ code: this.form.controls.code.value.trim(), name });
    } else {
      write = this.#api.rename(this.card()!.sku, { name });
    }
    this.#write = write.pipe(takeUntilDestroyed(this.#destroy)).subscribe({
      next: () => this.back(),
      error: () => this.saving.set(false),
    });
  }
}
