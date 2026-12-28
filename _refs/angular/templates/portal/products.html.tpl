<div class="h-full" [hidden]="detail">
  <sd-page title="Products">
    <div class="h-full p-8">
      <sd-table autoId="products" [option]="options">
        <ng-template sdTableCellDef="code" let-product="item">
          <a #link [routerLink]="[product.code]" (click)="remember(link)">{{ product.code }}</a>
        </ng-template>
      </sd-table>
    </div>
  </sd-page>
</div>
<router-outlet (activate)="detail = true" (deactivate)="restore()" />
