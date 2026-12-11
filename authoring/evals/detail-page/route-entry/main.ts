import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { Component, inject, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { GuardsCheckEnd, Router, RouterOutlet, provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './routes';

@Component({
  selector: 'app-root', imports: [RouterOutlet],
  template: '<router-outlet (activate)="activations.push(1)" />',
})
class Shell {
  readonly activations: number[] = [];
  constructor() {
    const passedGuards: string[] = [];
    const router = inject(Router);
    router.events.subscribe(event => {
      if (event instanceof GuardsCheckEnd && event.shouldActivate) passedGuards.push(event.urlAfterRedirects);
    });
    Object.assign(window, { activations: this.activations, passedGuards });
  }
}

bootstrapApplication(Shell, {
  providers: [provideZonelessChangeDetection(), provideHttpClient(), provideRouter(routes, withComponentInputBinding())],
});
