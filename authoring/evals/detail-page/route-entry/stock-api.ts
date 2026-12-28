import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { StockItem } from './item';

@Injectable({ providedIn: 'root' })
export class StockApi {
  private readonly http = inject(HttpClient);

  read(id: string) {
    return this.http.get<StockItem>('/api/stock/' + encodeURIComponent(id));
  }
}
