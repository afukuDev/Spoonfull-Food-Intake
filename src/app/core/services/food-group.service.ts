import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { FoodGroup } from '../models/food-group.model';
import { catchError, Observable, retry, throwError } from 'rxjs';
import { AppConfigService } from './app-config.service';

@Injectable({
  providedIn: 'root'
})
export class FoodGroupService {
  private get baseUrl(): string { return this.appConfig.apiBaseUrl; }
  private get apiUrl(): string { return `${this.baseUrl}/api/food-groups/`; }

  constructor(private http: HttpClient, private appConfig: AppConfigService) { }

  getFoodGroup(id: number): Observable<FoodGroup> {
      return this.http.get<FoodGroup>(`${this.apiUrl}${id}/`);
  }

  getFoodGroups(): Observable<FoodGroup[]> {
    return this.http.get<FoodGroup[]>(this.apiUrl);
  }
}
