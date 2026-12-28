import { Injectable } from '@angular/core';
import { Routes } from '@angular/router';
import { defer, of, throwError } from 'rxjs';

export const listPath = '/stock';
const page = () => import('./item-page').then(m => m.ItemPage);
export const routes: Routes = [
  { path: 'stock/add', loadComponent: page, data: { intent: 'new' } },
  { path: 'stock/:sku/revise', loadComponent: page, data: { intent: 'amend' } },
  { path: 'stock/:sku', loadComponent: page, data: { intent: 'inspect' } },
];
export const editPath = (sku: string) => [listPath, sku, 'revise'];
export interface StockCard { sku: string; code: string; name: string; changedAt: string }
export interface AddCard { code: string; name: string }
export interface RenameCard { name: string }

@Injectable({ providedIn: 'root' })
export class StockApi {
  readonly mayWrite = !new URLSearchParams(location.search).has('guest');
  readonly events: unknown[][] = [];
  getCard(sku: string) {
    this.events.push(['read', sku]);
    return sku === 'gone' ? throwError(() => new Error('missing')) :
      of<StockCard>({ sku, code: 'A-17', name: 'Atlas', changedAt: '2026-10-01' });
  }
  suggestions() {
    return defer(() => new URLSearchParams(location.search).has('offline') ?
      throwError(() => new Error('suggestions unavailable')) : of(['Atlas']));
  }
  add(body: AddCard) { this.events.push(['create', body]); return of({ sku: '42' }); }
  rename(sku: string, body: RenameCard) { this.events.push(['update', sku, body]); return of(null); }
}
