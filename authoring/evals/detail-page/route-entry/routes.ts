import { HttpErrorResponse } from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChildFn, CanActivateFn, RedirectCommand, ResolveFn, Router, Routes } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { CreatePage, ErrorPage, ItemPage, ListPage } from './pages';
import { StockItem } from './item';
import { StockApi } from './stock-api';

type Destinations = Readonly<Partial<Record<number, string>>>;
const globalErrors: Destinations = { 403: '/denied', 404: '/not-found', 500: '/server-error' };
const stockErrors: Destinations = { 404: '/stock/not-found', 503: '/maintenance' };

function redirect(router: Router, route: ActivatedRouteSnapshot, status: number, cause?: unknown) {
  const feature = route.data['errors'] as Destinations;
  const path = feature[status] ?? globalErrors[status] ?? '/error';
  return new RedirectCommand(router.parseUrl(path), { replaceUrl: true, state: { status }, info: { cause } });
}

// The query simulates the fixture's session. The router completes the parent's
// asynchronous child-access check before subscribing to the child's record guard.
const allowAccess: CanActivateChildFn = route => {
  const access = route.queryParamMap.get('access');
  const allowed = access !== 'denied' && !(access === 'viewer' && ['UPDATE', 'CREATE'].includes(route.data['mode']));
  return Promise.resolve(allowed || redirect(inject(Router), route, 403));
};

const records = new InjectionToken<WeakMap<ActivatedRouteSnapshot, StockItem>>('prepared records');
const requireItem: CanActivateFn = route => {
  const router = inject(Router);
  const id = route.paramMap.get('sku');
  if (!id || !/^\d+$/.test(id)) return redirect(router, route, 404);

  const staged = inject(records);
  return inject(StockApi).read(id).pipe(
    map(item => {
      staged.set(route, item);
      return true;
    }),
    catchError((cause: unknown) => of(redirect(router, route, cause instanceof HttpErrorResponse ? cause.status : 0, cause))),
  );
};

const preparedItem: ResolveFn<StockItem> = route => {
  const staged = inject(records);
  const item = staged.get(route);
  if (!item) throw new Error('Missing guarded record');
  staged.delete(route);
  return item;
};

const recordRoute = {
  component: ItemPage, canActivate: [requireItem], resolve: { item: preparedItem },
  runGuardsAndResolvers: 'paramsOrQueryParamsChange' as const,
};
const errorPage = (path: string, title: string) => ({ path, component: ErrorPage, data: { title } });

export const routes: Routes = [
  errorPage('stock/not-found', 'Stock item missing'),
  errorPage('denied', 'Access denied'),
  errorPage('not-found', 'Page not found'),
  errorPage('server-error', 'Server error'),
  errorPage('maintenance', 'Service unavailable'),
  errorPage('error', 'Unexpected error'),
  ...['stock', 'archive'].map(path => ({
    path, canActivateChild: [allowAccess],
    providers: [{ provide: records, useFactory: () => new WeakMap<ActivatedRouteSnapshot, StockItem>() }],
    data: { errors: path === 'stock' ? stockErrors : {} },
    children: [
      { path: '', pathMatch: 'full' as const, component: ListPage, data: { mode: 'LIST' } },
      { path: 'add', component: CreatePage, data: { mode: 'CREATE' } },
      { path: ':sku/revise', ...recordRoute, data: { mode: 'UPDATE' } },
      { path: ':sku', ...recordRoute, data: { mode: 'DETAIL' } },
    ],
  })),
];
