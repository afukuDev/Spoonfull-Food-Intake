import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

interface AppConfig {
  apiBaseUrl: string;
  frontendBaseUrl: string;
  machineIp: string;
  machineID: number;
}

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private config: AppConfig = {
    apiBaseUrl: '',
    frontendBaseUrl: '',
    machineIp: '',
    machineID: 0,
  };

  load(http: HttpClient): Promise<void> {
    return http.get<AppConfig>('/assets/config.json')
      .toPromise()
      .then(c => { this.config = c!; });
  }

  get apiBaseUrl(): string     { return this.config.apiBaseUrl; }
  get frontendBaseUrl(): string { return this.config.frontendBaseUrl; }
  get machineIp(): string      { return this.config.machineIp; }
  get machineID(): number      { return this.config.machineID; }
}
