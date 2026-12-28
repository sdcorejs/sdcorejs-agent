import { Component, inject, signal } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { SdSelect } from '@sdcorejs/angular/forms/select';
import { SdConfirmService } from '@sdcorejs/angular/services/confirm';
import { firstValueFrom } from 'rxjs';
import { docks } from './local';

@Component({
  selector: 'batch-prompt', imports: [MatDialogModule, SdSelect],
  template: `<h2 mat-dialog-title>Allocate docks</h2><div mat-dialog-content>
    <sd-select autoId="allocation" name="allocation" [items]="docks" displayField="name" valueField="id"
      [multiple]="true" [model]="chosen()" (modelChange)="chosen.set($event)" /></div>
    <div mat-dialog-actions><button [mat-dialog-close]="chosen()" [disabled]="!chosen().length">Allocate</button></div>`,
})
class BatchPrompt { docks = docks; chosen = signal<string[]>([]); }

@Component({
  selector: 'allocate-docks',
  template: `<button (click)="allocate()">Allocate docks</button><output>{{ allocated() }}</output>`,
})
export class AllocateDocks {
  private confirmation = inject(SdConfirmService);
  private dialog = inject(MatDialog);
  allocated = signal('');
  async allocate() {
    // 19.0.56 exposes single-choice radio. The allocation task accepts several docks in one confirmation.
    const selected = 'withSelect' in this.confirmation && typeof this.confirmation.withSelect === 'function'
      ? await this.confirmation.withSelect('Choose dispatch docks', {
          title: 'Allocate docks', yesTitle: 'Allocate', noTitle: 'Cancel', view: 'dialog', required: true,
          items: docks, valueField: 'id', displayField: 'name', multiple: true,
        })
      : await firstValueFrom(this.dialog.open(BatchPrompt).afterClosed());
    if (Array.isArray(selected)) this.allocated.set(selected.join(', '));
  }
}
