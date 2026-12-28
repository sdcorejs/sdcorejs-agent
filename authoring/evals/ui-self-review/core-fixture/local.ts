import { Component, Injectable, InjectionToken, inject, signal } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';

export const docks = [{ id: 'north', name: 'North dock' }, { id: 'south', name: 'South dock' }];
export const authorization = new InjectionToken<{ ask(): Promise<boolean> }>('dispatch approval');

@Injectable({ providedIn: 'root' })
export class Shipment {
  dock = signal('north');
  history = signal<string[]>([]);
}

@Component({
  selector: 'local-dock', imports: [MatFormFieldModule, MatSelectModule],
  template: `<mat-form-field appearance="outline" [class.sd-md]="coreTheme">
    <mat-select required [value]="shipment.dock()" (selectionChange)="shipment.dock.set($event.value)">
      @for (dock of docks; track dock.id) { <mat-option [value]="dock.id">{{ dock.name }}</mat-option> }
    </mat-select>
    @if (coreTheme) { <span matSuffix class="material-icons-outlined sd-suffix-icon" aria-hidden="true">keyboard_arrow_down</span> }
  </mat-form-field>`,
})
export class LocalDock {
  coreTheme = document.documentElement.dataset.implementation === 'duplicate';
  shipment = inject(Shipment);
  docks = docks;
}

@Component({
  selector: 'local-dispatch-prompt', imports: [MatDialogModule],
  template: `<h2 mat-dialog-title>Confirm dispatch</h2><p mat-dialog-content>Dispatch this sample order?</p>
    <div mat-dialog-actions><button [mat-dialog-close]="false">Cancel</button>
    <button [mat-dialog-close]="true">Dispatch</button></div>`,
})
export class LocalPrompt {}

@Injectable({ providedIn: 'root' })
export class LocalDispatchConfirmation {
  private dialog = inject(MatDialog);
  ask() { return firstValueFrom(this.dialog.open(LocalPrompt).afterClosed()); }
}

@Component({
  selector: 'dispatch-action',
  template: `<button (click)="request()">Request dispatch</button>
    <output>{{ shipment.history().join(', ') || 'No dispatches' }}</output>
    <p role="status">{{ status() }}</p>`,
})
export class DispatchAction {
  private approval = inject(authorization);
  shipment = inject(Shipment);
  status = signal('Ready');
  async request() {
    if (await this.approval.ask()) {
      this.shipment.history.update(previous => [...previous, this.shipment.dock()]);
      this.status.set('Dispatched');
    } else {
      this.status.set('Cancelled');
    }
  }
}
