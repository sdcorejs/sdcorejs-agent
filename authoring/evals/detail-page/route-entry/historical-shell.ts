import '@angular/compiler';
import { Component, inject, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet } from '@angular/router';
import { from, switchMap } from 'rxjs';
import { routes, StockApi } from './feature';

// Replay the original Catalog route and component. The adapter only delays
// delivery of the original service result so the browser can inspect the outlet.
@Component({
  selector: 'app-root', imports: [RouterOutlet],
  template: '<router-outlet (activate)="activations.push(1)" />',
})
class Shell {
  readonly activations: number[] = [];
  constructor() {
    Object.assign(window, { activations: this.activations });
    const api = inject(StockApi);
    const getCard = api.getCard.bind(api);
    api.getCard = id => {
      const original = getCard(id);
      return from(fetch('/api/stock/' + encodeURIComponent(id))).pipe(switchMap(() => original));
    };
  }
}

bootstrapApplication(Shell, { providers: [provideZonelessChangeDetection(), provideRouter(routes)] });
