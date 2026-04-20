import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AppConfigService } from './app-config.service';
import { EstimationResult } from '../models/estimation.model';

@Injectable({
  providedIn: 'root'
})
export class EstimationService {

  constructor(private http: HttpClient, private appConfig: AppConfigService) {}

  getResultsByIntakeId(intakeId: number): Observable<EstimationResult[]> {
    return this.http.get<EstimationResult[]>(
      `${this.appConfig.apiBaseUrl}/api/estimate/results/by-intake/${intakeId}/`
    );
  }

  runEstimation(intakeId: number): Observable<EstimationResult> {
    return this.http.post<EstimationResult>(
      `${this.appConfig.apiBaseUrl}/api/estimate/run/${intakeId}/`,
      {}
    );
  }
}
