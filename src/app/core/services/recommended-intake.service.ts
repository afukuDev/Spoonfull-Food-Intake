import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { RecommendedIntakeApiResponse } from '../models/recommended-intake-api.model';
import { AppConfigService } from './app-config.service';

@Injectable({
  providedIn: 'root'
})
export class RecommendedIntakeService {
  private get baseUrl(): string { return this.appConfig.apiBaseUrl; }
  private get apiUrl(): string { return `${this.baseUrl}/api/ltc-patients/`; }

  constructor(private http: HttpClient, private appConfig: AppConfigService) {}

  // getRecommendedIntake(patientId: number): Observable<RecommendedIntakeApiResponse> {
  //   return this.http.get<RecommendedIntakeApiResponse>(`${this.apiUrl}${patientId}/recommended-intake/`);
  // }

  getRecommendedIntake(patientId: number): Observable<RecommendedIntakeApiResponse> {
    return this.http.post<RecommendedIntakeApiResponse>(
      `${this.apiUrl}${patientId}/recommended-intake/`,
      {} // required body
    );
  }
}
