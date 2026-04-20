import { Injectable } from '@angular/core';
import { AppConfigService } from './app-config.service';
import { HttpClient } from '@angular/common/http';
import { Nutrient } from '../models/nutrient.model';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class NutrientService {
  private get baseUrl(): string { return this.appConfig.apiBaseUrl; }
  private get apiUrl(): string { return `${this.baseUrl}/api/nutrients/`; }

  constructor(private http: HttpClient, private appConfig: AppConfigService) { }

  getNutrient(id: number): Observable<Nutrient> {
      return this.http.get<Nutrient>(`${this.apiUrl}${id}/`);
  }

  getNutrients(): Observable<Nutrient[]> {
    return this.http.get<Nutrient[]>(this.apiUrl);
  }
}
