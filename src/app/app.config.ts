import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';

export const appConfig: ApplicationConfig = {
  providers: [
    // Strictly Zoneless Angular 22 change detection (zero zone.js dependency)
    provideZonelessChangeDetection(),
  ],
};
