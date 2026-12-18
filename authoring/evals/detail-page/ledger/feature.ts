import { Injectable } from '@angular/core';
import { Routes } from '@angular/router';

export const listPath = '/entries';
const page = () => import('./item-page').then(m => m.ItemPage);
export const routes: Routes = [
  { path: 'draft', loadComponent: page, data: { phase: 'compose' } },
  { path: 'amend/:key', loadComponent: page, data: { phase: 'correct' } },
  { path: 'record/:key', loadComponent: page, data: { phase: 'read' } },
];
export const viewPath = (key: string) => ['/record', key];
export const editPath = (key: string) => ['/amend', key];
export interface Entry { key: string; code: string; name: string; revision: number; author: string }
export interface Draft { code: string; name: string }
export interface Correction { code: string; name: string; revision: number }

@Injectable({ providedIn: 'root' })
export class EntryBook {
  readonly canPost = !new URLSearchParams(location.search).has('guest');
  readonly events: unknown[][] = [];
  async entry(key: string): Promise<Entry> {
    this.events.push(['read', key]);
    if (key === 'gone') throw new Error('missing');
    return { key, code: 'B-19', name: 'Birch', revision: 3, author: 'office' };
  }
  async suggestions() {
    if (new URLSearchParams(location.search).has('offline')) throw new Error('suggestions unavailable');
    return ['Birch'];
  }
  async post(draft: Draft) { this.events.push(['create', draft]); return { key: '42' }; }
  async correct(key: string, command: Correction) { this.events.push(['update', key, command]); }
  report(message: string) { this.events.push(['notice', message]); }
}
