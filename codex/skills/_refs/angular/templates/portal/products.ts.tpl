import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet, ActivatedRoute } from '@angular/router';
import { SdPageComponent } from '@sdcorejs/angular/modules/layout';
import { SdTable, SdTableCellDefDirective, type SdTableOption } from '@sdcorejs/angular/components/table';

type Product = { code: string, name: string };

@Component({
  selector: 'app-products',
  imports: [RouterLink, RouterOutlet, SdPageComponent, SdTable, SdTableCellDefDirective],
  templateUrl: './products.html',
})
export class Products {
  private anchor?: HTMLElement;
  detail = false;
  remember(link: HTMLElement) { this.anchor = link; }
  restore() {
    this.detail = false;
    requestAnimationFrame(() => this.anchor?.focus());
  }
  readonly options: SdTableOption<Product> = {
    type: 'local',
    items: () => Array.from({ length: 48 }, (_, i) => ({
      code: 'P-' + String(i + 1).padStart(2, '0'),
      name: (i % 2 ? 'Cedar ' : 'Oak ') + (i + 1),
    })),
    paginate: { pageSize: 10, pages: [10, 20] },
    sort: { enable: true },
    filter: { __TABLE_SEARCH_KEY__: { containFields: ['code', 'name'], placeholder: 'Search products' } },
    columns: [
      { field: 'code', title: 'Code', type: 'string', width: '130px', sortable: true },
      { field: 'name', title: 'Name', type: 'string', minWidth: '140px', sortable: true },
    ],
  };
}

@Component({
  imports: [RouterLink, SdPageComponent],
  template: '<sd-page title="Product"><h1>{{ code }}</h1><a routerLink="/products">Back to products</a></sd-page>',
})
export class Detail {
  readonly code = inject(ActivatedRoute).snapshot.paramMap.get('code');
}
