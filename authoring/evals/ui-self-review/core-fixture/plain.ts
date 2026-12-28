import '@angular/compiler';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { DispatchAction, LocalDispatchConfirmation, LocalDock, authorization } from './local';

@Component({
  selector: 'fixture-app', imports: [LocalDock, DispatchAction],
  providers: [{ provide: authorization, useExisting: LocalDispatchConfirmation }],
  template: `<main><h1>Dispatch order</h1><local-dock /><dispatch-action /></main>`,
})
class App {}
bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });
