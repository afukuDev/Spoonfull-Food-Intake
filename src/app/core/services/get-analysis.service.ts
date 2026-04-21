import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { AppConfigService } from './app-config.service';

@Injectable({
  providedIn: 'root'
})
export class GetAnalysisService {
  private get baseUrl(): string { return this.appConfig.apiBaseUrl; }
  private get apiUrl(): string { return `${this.baseUrl}/api/recommendations/generate`; }

  constructor(private http: HttpClient, private appConfig: AppConfigService) { }

  // get analysis pass query
  getAnalysis(query: string) : Observable<{ recommendation: string }> {
    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      // Add any other headers from your Postman request
    });
  
    const body = { query: query };
  
    const start = performance.now();

    return this.http.post<{ recommendation: string }>(
      this.apiUrl,
      body,
      { headers }
    ).pipe(
      finalize(() => {
        const latency = performance.now() - start;
        console.log(`getAnalysis latency: ${latency.toFixed(2)} ms`);
      })
    );
  }

  testPing(prompt: string){
    const testUrl = `${this.baseUrl}/api/groq/chat`;
    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
    });
    
    const body = { prompt: prompt }; // Use the actual prompt parameter
    
    return this.http.post<unknown>(testUrl, body, { headers });
  }
}
