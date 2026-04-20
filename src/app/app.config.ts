import { ApplicationConfig, provideZoneChangeDetection, APP_INITIALIZER } from '@angular/core';
import { provideRouter } from '@angular/router';
import { initializeAuth, browserLocalPersistence, provideAuth } from '@angular/fire/auth';
import { routes } from './app.routes';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideHttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { SettingsService } from './core/services/settings.service';
import { AppConfigService } from './core/services/app-config.service';
import { HttpClient } from '@angular/common/http';
import { getApp } from '@firebase/app';

// Load config.json first, then settings — order matters
function initializeAll(appConfig: AppConfigService, http: HttpClient, settingsService: SettingsService) {
  return async () => {
    await appConfig.load(http);
    await settingsService.load();
  };
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(),
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideAuth(() => initializeAuth(getApp(), { persistence: browserLocalPersistence })),
    {
      provide: APP_INITIALIZER,
      useFactory: initializeAll,
      deps: [AppConfigService, HttpClient, SettingsService],
      multi: true,
    }
  ]
};
