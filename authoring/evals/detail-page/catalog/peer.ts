import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { listPath } from './feature';

@Component({ standalone: true, imports: [ReactiveFormsModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<label>Query <input [formControl]="query"></label>' })
export class StockFilter {
  protected readonly query = new FormControl('', { nonNullable: true });
  readonly #router = inject(Router);
  protected close() { return this.#router.navigateByUrl(listPath); }
}
