import { ApplicationConfig, provideZoneChangeDetection, APP_INITIALIZER } from '@angular/core';
import { provideRouter } from '@angular/router';
import { initializeAuth, browserLocalPersistence, provideAuth } from '@angular/fire/auth';
import { routes } from './app.routes';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideHttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { SettingsService } from './core/services/settings.service';
import { getApp } from '@firebase/app';

function initializeAppSettings(settingsService: SettingsService) {
  return () => settingsService.load();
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
      useFactory: initializeAppSettings,
      deps: [SettingsService],
      multi: true,
    }
  ]
};
