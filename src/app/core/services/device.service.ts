import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AppConfigService } from './app-config.service';
import { Device } from '../models/device.model';

@Injectable({ providedIn: 'root' })
export class DeviceService {

  constructor(private http: HttpClient, private appConfig: AppConfigService) {}

  private get base(): string {
    return `${this.appConfig.apiBaseUrl}/api/devices`;
  }

  list(): Observable<Device[]> {
    return this.http.get<Device[]>(`${this.base}/`);
  }

  getOne(id: number): Observable<Device> {
    return this.http.get<Device>(`${this.base}/${id}/`);
  }

  update(id: number, displayName: string): Observable<Device> {
    return this.http.patch<Device>(`${this.base}/${id}/update/`, {
      display_name: displayName,
    });
  }

  approve(id: number, deviceId: string, displayName: string): Observable<Device> {
    return this.http.post<Device>(`${this.base}/${id}/approve/`, {
      device_id: deviceId,
      display_name: displayName,
    });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}/delete/`);
  }
}
