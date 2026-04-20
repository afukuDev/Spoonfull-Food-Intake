import { Injectable } from '@angular/core';
import { AppConfigService } from './app-config.service';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class WeightService {
  private get baseUrl(): string { return this.appConfig.apiBaseUrl; }
  // private baseUrl = `https://h3vkhzth-8000.asse.devtunnels.ms`;
  private get apiUrl(): string { return `${this.baseUrl}/api/weights/get-net-weight/`; }

  constructor(private http: HttpClient, private appConfig: AppConfigService) {}

  getNetWeight(): Observable<{ net_weight: number; raw_weight: number; container: string }> {
    return this.http.get<{ net_weight: number; raw_weight: number; container: string }>(this.apiUrl);
  }
}
