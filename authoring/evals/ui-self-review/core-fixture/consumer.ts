import '@angular/compiler';
import { Component, Injectable, inject, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterLink, RouterOutlet } from '@angular/router';
import { SdSelect } from '@sdcorejs/angular/forms/select';
import { SdConfirmService } from '@sdcorejs/angular/services/confirm';
import { DispatchAction, LocalDock, LocalDispatchConfirmation, Shipment, authorization, docks } from './local';
import { AllocateDocks } from './batch';
import { OrderLines } from './order-lines';

@Component({
  selector: 'shipping-dock', imports: [SdSelect],
  template: `<sd-select autoId="shipping-dock" name="dock" [items]="docks" displayField="name" valueField="id"
    required [model]="shipment.dock()" (modelChange)="shipment.dock.set($event)" />`,
})
class ShippingDock {
  docks = docks;
  shipment = inject(Shipment);
}

@Injectable({ providedIn: 'root' })
class DispatchConfirmation {
  private confirmation = inject(SdConfirmService);
  async ask() {
    try {
      await this.confirmation.confirm('Dispatch this sample order?', {
        title: 'Confirm dispatch', noTitle: 'Cancel', yesTitle: 'Dispatch', view: 'dialog',
      });
      return true;
    } catch (reason) {
      if (reason === 'CANCEL') return false;
      throw reason;
    }
  }
}

const duplicate = document.documentElement.dataset.implementation === 'duplicate';
@Component({
  selector: 'catalog-page', imports: [ShippingDock, LocalDock, DispatchAction, OrderLines, AllocateDocks],
  providers: [{ provide: authorization, useExisting: duplicate ? LocalDispatchConfirmation : DispatchConfirmation }],
  styles: [`.panel { border-block-start: 2px solid currentColor; }`],
  template: `<h1>Dispatch order</h1><section class="panel"><order-lines />
    <h2>Shipping dock</h2><div class="dock-picker">
    @if (duplicate) { <local-dock /> } @else { <shipping-dock /> }
    </div><dispatch-action /><allocate-docks /></section>`,
})
class CatalogPage { duplicate = duplicate; }

@Component({
  selector: 'purchases-page',
  template: `<h1>Purchase requests</h1><section class="panel"><p class="request-line">Purchase request 271</p></section>`,
})
class PurchasesPage {}

@Component({
  selector: 'fixture-app', imports: [RouterLink, RouterOutlet],
  template: `<aside><nav><a routerLink="/catalog">Catalog</a><br>
    <a routerLink="/purchase-requests">Purchase requests</a></nav></aside>
    <main class="shell"><router-outlet /></main>`,
})
class App {}

bootstrapApplication(App, { providers: [provideZonelessChangeDetection(), provideRouter([
  { path: 'catalog', component: CatalogPage }, { path: 'purchase-requests', component: PurchasesPage },
])] });
