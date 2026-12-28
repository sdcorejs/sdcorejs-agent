import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EntryBook, viewPath } from './feature';

@Component({ standalone: true, imports: [FormsModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<label>Reference <input [(ngModel)]="draft.reference"></label>' })
export class EntryFinder {
  protected readonly draft = { reference: '' };
  readonly #router = inject(Router);
  readonly #book = inject(EntryBook);
  protected async open() {
    try {
      const row = await this.#book.entry(this.draft.reference);
      await this.#router.navigate(viewPath(row.key));
    } catch {
      this.#book.report('Entry unavailable');
    }
  }
}
