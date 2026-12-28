import type { Routes } from '@angular/router';
import { Home } from './app.component';

export const routes: Routes = [
  { path: '', component: Home, pathMatch: 'full' },
  { path: 'layout/home', redirectTo: '', pathMatch: 'full' },
  // #sample
  {
    path: 'products',
    loadComponent: () => import('./products').then(m => m.Products),
    children: [{ path: ':code', loadComponent: () => import('./products').then(m => m.Detail) }],
  },
  // #end
];
