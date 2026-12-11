import { provideHttpClient } from '@angular/common/http';
import { Component, inject, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Router, RouterLink, RouterOutlet, Routes, provideRouter, withComponentInputBinding } from '@angular/router';

@Component({ template: '<h1>Portal home</h1>' })
class Home {}

@Component({ template: '<h1>Billing unavailable</h1><button (click)="retry()">Retry billing</button>' })
class RemoteUnavailable {
  retry() { window.location.reload(); }
}

@Component({ template: '<h1>Access denied</h1>' })
class Denied {}

@Component({
  selector: 'app-root', imports: [RouterLink, RouterOutlet],
  template: '<nav><a routerLink="/">Home</a> · <a routerLink="/billing/invoices">Billing</a></nav><router-outlet />',
})
class Shell {}

const routes: Routes = [
  { path: '', pathMatch: 'full', component: Home },
  { path: 'denied', component: Denied },
  {
    path: 'billing',
    canMatch: [() => sessionStorage.getItem('moduleAccess') !== 'denied' || inject(Router).parseUrl('/denied')],
    loadChildren: () => import('./billing')
      .then(remote => remote.billingRoutes)
      .catch((): Routes => [{ path: '**', component: RemoteUnavailable }]),
  },
];

bootstrapApplication(Shell, {
  providers: [provideZonelessChangeDetection(), provideHttpClient(), provideRouter(routes, withComponentInputBinding())],
});
