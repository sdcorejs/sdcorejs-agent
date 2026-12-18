import { Component, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StockItem } from './item';

@Component({ imports: [RouterLink], template: '<h1>Stock</h1><a routerLink="/stock/17">Open item 17</a>' })
export class ListPage {}

@Component({ template: '<h1>Create item</h1><label>Name <input></label>' })
export class CreatePage {}

@Component({ template: '<h1>{{ title() }}</h1>' })
export class ErrorPage {
  readonly title = input.required<string>();
}

@Component({
  imports: [RouterLink],
  template: `
    <h1>{{ item().name }}</h1>
    @if (mode() === 'UPDATE') {
      <label>Name <input #name [value]="draft()" (input)="draft.set(name.value)"></label>
    }
    <nav>
      @for (id of ['17', '18', '23']; track id) {
        <a [routerLink]="mode() === 'UPDATE' ? ['/stock', id, 'revise'] : ['/stock', id]">Open item {{ id }}</a>
      }
    </nav>
  `,
})
export class ItemPage {
  readonly item = input.required<StockItem>();
  readonly mode = input.required<'DETAIL' | 'UPDATE'>();
  protected readonly draft = linkedSignal(() => this.item().name);

  constructor() {
    document.dispatchEvent(new Event('item-page-constructed'));
  }
}
