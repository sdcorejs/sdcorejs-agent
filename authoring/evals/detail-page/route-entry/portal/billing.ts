import { AsyncPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, Injectable, inject, input, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ActivatedRouteSnapshot, CanActivateFn, NavigationEnd, ResolveFn, Router, RouterLink, RouterOutlet, Routes, createUrlTreeFromSnapshot } from '@angular/router';
import { Subject, catchError, filter, map, of, startWith, switchMap, tap } from 'rxjs';

interface Invoice { id: string; name: string }
type InvoiceSaved = Pick<Invoice, 'id'>;

@Injectable()
class InvoiceService {
  private readonly http = inject(HttpClient);
  private readonly saved = new Subject<InvoiceSaved>();
  private readonly channel?: BroadcastChannel;
  readonly saved$ = this.saved.asObservable();

  constructor() {
    // The fixture fixes the shell's non-secret session/tenant scope for this page lifetime.
    const scope = sessionStorage.getItem('invoiceEventScope');
    if (!scope) return;
    const channel = new BroadcastChannel('billing.invoice.saved.v1/' + scope);
    this.channel = channel;
    channel.onmessage = ({ data }) => {
      if (typeof data?.id === 'string') this.saved.next({ id: data.id });
    };
    inject(DestroyRef).onDestroy(() => channel.close());
  }

  list(status: string) { return this.http.get<Invoice[]>('/api/invoices', { params: { status } }); }
  read(id: string) { return this.http.get<Invoice>('/api/invoices/' + encodeURIComponent(id)); }
  update(id: string, name: string) {
    return this.http.put<Invoice>('/api/invoices/' + encodeURIComponent(id), { name })
      .pipe(tap(invoice => {
        const event: InvoiceSaved = { id: invoice.id };
        this.saved.next(event);
        this.channel?.postMessage(event);
      }));
  }
}

@Component({
  selector: 'invoice-list', imports: [AsyncPipe, RouterLink],
  template: `<h1>Invoices</h1><label>Status <select #choice (change)="status.next(choice.value)">
    <option>all</option><option>open</option></select></label>
    @for (row of rows$ | async; track row.id) { <a [routerLink]="[row.id, 'edit']">{{ row.name }}</a> }`,
})
class InvoiceList {
  private readonly api = inject(InvoiceService);
  readonly status = new Subject<string>();
  readonly rows$ = this.status.pipe(startWith('all'), switchMap(status =>
    this.api.saved$.pipe(startWith(null), switchMap(() => this.api.list(status)))));
}

@Component({
  imports: [InvoiceList, RouterLink, RouterOutlet],
  template: `<a [routerLink]="['./']">List tab</a>
    @if (listOpened()) { <section [hidden]="!listActive()"><invoice-list /></section> }
    <router-outlet />`,
})
class BillingTabs {
  readonly listOpened = signal(false);
  readonly listActive = signal(false);
  constructor() {
    const route = inject(ActivatedRoute);
    inject(Router).events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      const listActive = !route.firstChild;
      this.listActive.set(listActive);
      if (listActive) this.listOpened.set(true);
    });
  }
}

@Component({
  template: `<h1>Edit invoice</h1><label>Name <input #field [value]="name()" (input)="name.set(field.value)"></label>
    <button [disabled]="saving() || !name().trim()" (click)="save()">Save</button><output>{{ message() }}</output>`,
})
class Editor {
  private readonly api = inject(InvoiceService);
  readonly item = input.required<Invoice>();
  readonly name = linkedSignal(() => this.item().name);
  readonly message = signal('');
  readonly saving = signal(false);
  save() {
    this.saving.set(true);
    this.api.update(this.item().id, this.name()).subscribe({
      next: () => { this.saving.set(false); this.message.set('Saved'); },
      error: () => { this.saving.set(false); this.message.set('Save failed'); },
    });
  }
}

@Component({ template: '<h1>Invoice missing</h1>' })
class Missing {}
@Component({ template: '<h1>Invoice request failed</h1>' })
class RequestFailed {}

const staged = new WeakMap<ActivatedRouteSnapshot, Invoice>();
const requireInvoice: CanActivateFn = route => {
  const router = inject(Router);
  if (sessionStorage.getItem('editAccess') === 'denied') return router.parseUrl('/denied');
  const entityRoute = route.parent!;
  const featureError = (name: string) => createUrlTreeFromSnapshot(entityRoute, ['..', name]);
  const id = route.paramMap.get('id');
  if (!id || !/^\d+$/.test(id)) return featureError('missing');
  return inject(InvoiceService).read(id).pipe(
    map(invoice => { staged.set(route, invoice); return true; }),
    catchError((err: HttpErrorResponse) => {
      if (err.status === 403) return of(router.parseUrl('/denied'));
      return of(featureError(err.status === 404 ? 'missing' : 'request-error'));
    }),
  );
};
const prepared: ResolveFn<Invoice> = route => {
  const invoice = staged.get(route);
  if (!invoice) throw new Error('Missing guarded invoice');
  staged.delete(route);
  return invoice;
};

export const billingRoutes: Routes = [
  { path: 'missing', component: Missing },
  { path: 'request-error', component: RequestFailed },
  { path: 'invoices', component: BillingTabs, providers: [InvoiceService], children: [
    { path: ':id/edit', component: Editor, canActivate: [requireInvoice], resolve: { item: prepared } },
  ] },
];
