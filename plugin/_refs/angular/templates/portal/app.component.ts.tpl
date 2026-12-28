import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SdLayoutComponent, SdPageComponent, type SdLayoutMenu } from '@sdcorejs/angular/modules/layout';

@Component({
  selector: 'app-root',
  imports: [SdLayoutComponent, RouterOutlet],
  template: '<sd-layout [menus]="menus"><router-outlet /></sd-layout>',
})
export class AppComponent {
  readonly menus: SdLayoutMenu[] = [
    { title: 'Home', path: '/', permission: true },
    // #sample
    { title: 'Products', path: '/products', permission: true },
    // #end
  ];
}

@Component({ imports: [SdPageComponent], template: '<sd-page title="Home" />' })
export class Home {}
