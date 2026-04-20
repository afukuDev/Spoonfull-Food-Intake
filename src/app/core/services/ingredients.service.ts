import { Injectable } from '@angular/core';
import { AppConfigService } from './app-config.service';
import { HttpClient } from '@angular/common/http';
import { Ingredient } from '../models/ingredient.model';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class IngredientsService {
  private get baseUrl(): string { return this.appConfig.apiBaseUrl; }
  private get apiUrl(): string { return `${this.baseUrl}/api/ingredients/`; }

  constructor(private http: HttpClient, private appConfig: AppConfigService) {}

  getIngredient(id: number): Observable<Ingredient> {
    return this.http.get<Ingredient>(`${this.apiUrl}${id}/`);
  }
  
  getIngredients(): Observable<Ingredient[]> {
    return this.http.get<Ingredient[]>(this.apiUrl);
  }
}
