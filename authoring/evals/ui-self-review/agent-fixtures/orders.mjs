import { Component, ElementRef, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { inventory } from './inventory.mjs';
import { LastSelection } from './selection.mjs';

class OrdersPage {
  host = inject(ElementRef).nativeElement;
  selection = inject(LastSelection);

  ngAfterViewInit() {
    const content = this.host.querySelector('[data-list]');
    content.innerHTML = '<h1>Order overview</h1><p>Open the inventory export for details.</p>';
  }
}
Component({ selector: 'orders-page', template: '<div class="panel" data-list></div><nav><a href="/requests">Purchase requisitions</a></nav>' })(OrdersPage);

export function mount(host, records) {
  globalThis.orderRows = records;
  host.innerHTML = '<orders-page></orders-page>';
  return bootstrapApplication(OrdersPage);
}
