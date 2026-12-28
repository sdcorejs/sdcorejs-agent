import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Draft, Entry, EntryBook, editPath, listPath, viewPath } from './feature';

type Phase = 'compose' | 'correct' | 'read';

@Component({
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <h1>{{ title() }}</h1>
      <button type="button" (click)="back()">Back</button>
      @if (phase === 'read' && book.canPost && record(); as row) {
        <button type="button" (click)="edit(row.key)">Edit</button>
      }
    </header>

    @if (editable() && (phase === 'compose' || record())) {
      <form #editor="ngForm" (ngSubmit)="save(editor)">
        <label>Code
          <input name="code" [(ngModel)]="draft.code" [disabled]="phase === 'correct'" required>
        </label>
        <label>Name <input name="name" [(ngModel)]="draft.name" required></label>
        <button type="submit" [disabled]="saving() || !editor.valid || !draft.name.trim()
          || (phase === 'compose' ? !draft.code.trim() : draft.name === record()?.name)">Save</button>
      </form>
    } @else if (record(); as row) {
      <dl>
        <dt>Code</dt><dd>{{ row.code }}</dd>
        <dt>Name</dt><dd>{{ row.name }}</dd>
      </dl>
    }

    @if (suggestions().length) {
      <h2>Suggestions</h2>
      <ul>
        @for (name of suggestions(); track $index) {
          <li>{{ name }}</li>
        }
      </ul>
    }
  `,
})
export class ItemPage {
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #destroy = inject(DestroyRef);
  protected readonly book = inject(EntryBook);
  protected readonly phase = this.#route.snapshot.data['phase'] as Phase;
  protected readonly record = signal<Entry | null>(null);
  protected readonly suggestions = signal<string[]>([]);
  protected readonly saving = signal(false);
  protected readonly editable = computed(() => this.phase !== 'read' && this.book.canPost);
  protected readonly title = computed(() => {
    if (this.phase === 'compose') return 'New entry';
    return this.phase === 'correct' && this.editable() ? 'Rename entry' : 'Entry';
  });
  protected draft: Draft = { code: '', name: '' };
  #request = 0;

  constructor() {
    this.#route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      void this.load(params.get('key'), ++this.#request);
    });
  }

  private current(request: number): boolean {
    return !this.#destroy.destroyed && this.#request === request;
  }

  private async load(key: string | null, request: number): Promise<void> {
    this.record.set(null);
    this.suggestions.set([]);
    this.saving.set(false);
    this.draft = { code: '', name: '' };
    if (this.phase !== 'compose') {
      try {
        if (!key) throw new Error('Missing entry key');
        const row = await this.book.entry(key);
        if (!this.current(request)) return;
        this.draft = { code: row.code, name: row.name };
        this.record.set(row);
      } catch {
        if (this.current(request)) {
          this.book.report('Entry unavailable');
          await this.#router.navigate([listPath], { replaceUrl: true });
        }
        return;
      }
    }

    try {
      const values = await this.book.suggestions();
      if (this.current(request)) this.suggestions.set(values);
    } catch {
      if (this.current(request)) this.book.report('Suggestions unavailable');
    }
  }

  protected back(): void {
    void this.#router.navigate([listPath]);
  }

  protected edit(key: string): void {
    if (this.book.canPost && this.phase === 'read') void this.#router.navigate(editPath(key));
  }

  protected async save(editor: NgForm): Promise<void> {
    if (!this.editable() || this.saving() || !editor.valid) return;
    const { code, name } = this.draft;
    const row = this.record();
    if (!name.trim() || (this.phase === 'compose' ? !code.trim() : !row || row.name === name)) return;

    const request = this.#request;
    this.saving.set(true);
    try {
      let key: string;
      if (this.phase === 'compose') {
        const created = await this.book.post({ code, name });
        key = created.key;
      } else {
        if (!row) return;
        await this.book.correct(row.key, { code: row.code, name, revision: row.revision });
        key = row.key;
      }
      if (this.current(request)) await this.#router.navigate(viewPath(key));
    } catch {
      if (this.current(request)) this.book.report('Could not save entry');
    } finally {
      if (this.current(request)) this.saving.set(false);
    }
  }
}
