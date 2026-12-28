import { Injectable } from '@angular/core';

export class LastSelection {
  get() { return JSON.parse(localStorage.getItem('last-order') || 'null'); }
  set(id) { localStorage.setItem('last-order', JSON.stringify(id)); }
}
Injectable({ providedIn: 'root' })(LastSelection);
