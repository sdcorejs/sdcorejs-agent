import { inject, provideAppInitializer } from '@angular/core';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { I18nService } from '@sdcorejs/angular/i18n';
import { SD_LAYOUT_CONFIGURATION } from '@sdcorejs/angular/modules/layout';
import { SD_PERMISSION_CONFIGURATION } from '@sdcorejs/angular/modules/permission';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { layout } from './app/configurations/layout.configuration';

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptorsFromDi()),
    provideAppInitializer(() => inject(I18nService).initialize()),
    { provide: SD_LAYOUT_CONFIGURATION, useValue: layout },
    { provide: SD_PERMISSION_CONFIGURATION, useValue: { loadPermissions: async () => [] } },
  ],
}).catch(error => console.error(error));
