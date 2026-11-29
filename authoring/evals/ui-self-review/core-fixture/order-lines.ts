import { Component, signal } from '@angular/core';

// Both names and codes fit the product fields in _refs/angular/templates/example-product.md.
export const products = [
  { code: 'SP-101', name: 'Shielded cable', pack: '5 m' },
  { code: 'SP-102', name: 'Shielded outdoor instrument cable with reinforced insulation for connection between remote monitoring stations, spool', pack: '305 m' },
];

@Component({
  selector: 'order-lines',
  styles: [`
    /* Keep the complete description and both controls on the same product row when the name wraps. */
    .order-line { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; column-gap: 16px; }
    .product-name { overflow-wrap: anywhere; min-inline-size: 0; }
    .actions button { min-block-size: 32px; }
    .duplicate-toolbar { display: flex; gap: 8px; }
  `],
  template: `@for (item of products; track item.code) {
    <div class="order-line" [attr.data-product]="item.code">
      <p class="product-name">{{ item.code }} · {{ item.name }} <b>{{ item.pack }}</b></p>
      <div class="actions" [class]="toolbar"><button (click)="selected.set(item.code)">Inspect</button>
        <button (click)="selected.set(item.code)">Select</button></div>
    </div>
  }<p class="selected-product">{{ selected() || 'No selection' }}</p>`,
})
export class OrderLines {
  products = products;
  selected = signal('');
  toolbar = document.documentElement.dataset.implementation === 'duplicate'
    ? 'duplicate-toolbar' : document.documentElement.dataset.density === 'compact' ? 'd-flex gap-4' : 'd-flex gap-8';
}
