import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Draft, editPath, Entry, EntryBook, listPath, viewPath } from './feature';

@Component({
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="back()">Back</button>
    @if (loading) {
      <p role="status">Loading entry…</p>
    } @else if (phase === 'read') {
      @if (original; as entry) {
        <dl>
          <dt>Code</dt><dd>{{ entry.code }}</dd>
          <dt>Name</dt><dd>{{ entry.name }}</dd>
          <dt>Author</dt><dd>{{ entry.author }}</dd>
          <dt>Revision</dt><dd>{{ entry.revision }}</dd>
        </dl>
        @if (book.canPost) {
          <button type="button" (click)="edit()">Edit</button>
        }
      }
    } @else if (phase === 'compose' || original) {
      <form (ngSubmit)="save()">
        <label>Code
          <input name="code" required [(ngModel)]="draft.code"
            [disabled]="phase === 'correct' || !book.canPost || saving" #code="ngModel">
        </label>
        @if (code.touched && phase === 'compose' && !draft.code.trim()) {
          <span>Code is required.</span>
        }
        <label>Name
          <input name="name" required [(ngModel)]="draft.name" list="entry-suggestions"
            [disabled]="!book.canPost || saving" #name="ngModel">
        </label>
        @if (name.touched && !draft.name.trim()) {
          <span>Name is required.</span>
        }
        <datalist id="entry-suggestions">
          @for (suggestion of suggestions; track suggestion) {
            <option [value]="suggestion"></option>
          }
        </datalist>
        @if (book.canPost) {
          <button type="submit" [disabled]="!canSave">Save</button>
        }
      </form>
    }
  `,
})
export class ItemPage implements OnInit {
  protected readonly book = inject(EntryBook);
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #changeDetector = inject(ChangeDetectorRef);
  readonly #destroyRef = inject(DestroyRef);
  #loadVersion = 0;

  protected phase: 'compose' | 'correct' | 'read' = 'read';
  protected original: Entry | null = null;
  protected draft: Draft = { code: '', name: '' };
  protected loading = false;
  protected saving = false;
  protected suggestions: string[] = [];

  ngOnInit(): void {
    this.#route.paramMap.pipe(takeUntilDestroyed(this.#destroyRef)).subscribe(params => {
      this.phase = this.#route.snapshot.data['phase'];
      void this.#load(params.get('key'));
    });
    void this.#loadSuggestions();
  }

  protected get canSave(): boolean {
    if (!this.book.canPost || this.loading || this.saving || !this.draft.name.trim()) return false;
    if (this.phase === 'compose') return !!this.draft.code.trim();
    return this.phase === 'correct' && !!this.original && this.draft.name.trim() !== this.original.name;
  }

  protected back(): void {
    void this.#router.navigate([listPath]);
  }

  protected edit(): void {
    if (this.book.canPost && this.phase === 'read' && this.original) {
      void this.#router.navigate(editPath(this.original.key));
    }
  }

  protected async save(): Promise<void> {
    if (!this.canSave) return;
    this.saving = true;
    const version = this.#loadVersion;
    const name = this.draft.name.trim();
    try {
      let key: string;
      if (this.phase === 'compose') {
        const saved = await this.book.post({ code: this.draft.code.trim(), name });
        key = saved.key;
      } else {
        const entry = this.original!;
        await this.book.correct(entry.key, { code: entry.code, name, revision: entry.revision });
        key = entry.key;
      }
      if (this.#current(version)) await this.#router.navigate(viewPath(key));
    } catch (error) {
      if (this.#current(version)) this.book.report(error instanceof Error ? error.message : 'Save failed');
    } finally {
      if (this.#current(version)) {
        this.saving = false;
        this.#changeDetector.markForCheck();
      }
    }
  }

  async #load(key: string | null): Promise<void> {
    const version = ++this.#loadVersion;
    this.original = null;
    this.draft = { code: '', name: '' };
    this.saving = false;
    this.loading = this.phase !== 'compose';
    this.#changeDetector.markForCheck();
    if (!this.loading) return;
    try {
      if (!key?.trim()) throw new Error('missing');
      const entry = await this.book.entry(key);
      if (this.#current(version)) {
        this.original = entry;
        this.draft = { code: entry.code, name: entry.name };
      }
    } catch (error) {
      if (this.#current(version)) {
        this.book.report('Entry unavailable');
        if (error instanceof Error && error.message === 'missing') {
          await this.#router.navigate([listPath], { replaceUrl: true });
        }
      }
    } finally {
      if (this.#current(version)) {
        this.loading = false;
        this.#changeDetector.markForCheck();
      }
    }
  }

  async #loadSuggestions(): Promise<void> {
    try {
      const suggestions = await this.book.suggestions();
      if (!this.#destroyRef.destroyed) {
        this.suggestions = suggestions;
        this.#changeDetector.markForCheck();
      }
    } catch (error) {
      if (!this.#destroyRef.destroyed) {
        this.book.report(error instanceof Error ? error.message : 'Suggestions unavailable');
      }
    }
  }

  #current(version: number): boolean {
    return version === this.#loadVersion && !this.#destroyRef.destroyed;
  }
}
