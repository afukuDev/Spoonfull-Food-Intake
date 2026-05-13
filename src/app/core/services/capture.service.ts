import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Auth } from '@angular/fire/auth';
import { firstValueFrom } from 'rxjs';
import JSZip from 'jszip';
import { MealAssignment } from '../models/meal-assignment.model';
import { IntakeRecord } from '../models/food-intake.model';
import { IntakeService } from './intake.service';
import { AppConfigService } from './app-config.service';

export interface CaptureError {
  title: string;
  details: string[];
}

export interface CaptureZipResult {
  rgbBlob: Blob;
  csvBlob: Blob;
  netWeight: number;
  weightBleOk: boolean;
}

@Injectable({ providedIn: 'root' })
export class CaptureService {
  constructor(
    private http: HttpClient,
    private auth: Auth,
    private intakeService: IntakeService,
    private appConfig: AppConfigService,
  ) {}

  async captureZip(machineIp: string): Promise<CaptureZipResult> {
    const zipBlob = await firstValueFrom(
      this.http.post(`${machineIp}/api/capture/meal/`, {}, { responseType: 'blob', withCredentials: false })
    );

    const zip = await new JSZip().loadAsync(zipBlob);

    const rgbBlob = await zip.file('rgb_image.png')?.async('blob');
    if (!rgbBlob) throw new Error('RGB image not found in ZIP');

    const weightBlob = await zip.file('weightdatas.json')?.async('blob');
    if (!weightBlob) throw new Error('weightdatas.json not found in ZIP');

    const csvBlob = await zip.file('depth.csv')?.async('blob');
    if (!csvBlob) throw new Error('depth.csv not found in ZIP');

    let netWeight = 0;
    let weightBleOk = true;
    try {
      const parsed = JSON.parse(await weightBlob.text());
      netWeight = parsed?.net_weight ?? 0;
      weightBleOk = parsed?.weight_ble_ok !== false;
    } catch { /* keep defaults */ }

    return { rgbBlob, csvBlob, netWeight, weightBleOk };
  }

  async submitCapture(
    assignment: MealAssignment,
    mealPhase: '前' | '後',
    zipResult: CaptureZipResult
  ): Promise<IntakeRecord> {
    const { rgbBlob, csvBlob, netWeight } = zipResult;

    const formData = new FormData();
    formData.append('meal', assignment.meal.toString());
    formData.append('ltc_patient', (assignment.ltc_patient || 0).toString());
    formData.append('weight_g', netWeight.toString());

    // volume_ml 由後端或手動輸入決定，前端拍照時不帶入

    formData.append('recorded_at', new Date().toISOString());
    formData.append('meal_phase', mealPhase);
    formData.append('image', new File([rgbBlob], `intake_${Date.now()}.png`, { type: 'image/png' }));
    formData.append('depth_csv', new File([csvBlob], `depth_${Date.now()}.csv`, { type: 'text/csv' }));
    formData.append('machine', this.appConfig.machineID.toString());

    const user = this.auth.currentUser;
    if (!user) throw new Error('Not authenticated');
    formData.append('recorded_by', user.email?.split('@')[0] ?? 'Unknown');

    return await firstValueFrom(this.intakeService.createIntake(formData)) as IntakeRecord;
  }

  async capture(
    machineIp: string,
    assignment: MealAssignment,
    mealPhase: '前' | '後',
    intakes: IntakeRecord[]
  ): Promise<IntakeRecord> {
    const zipResult = await this.captureZip(machineIp);
    return this.submitCapture(assignment, mealPhase, zipResult);
  }

  async buildErrorDetails(error: unknown, fallbackTitle = '伺服器錯誤'): Promise<CaptureError> {
    const details: string[] = [];
    let title = fallbackTitle;

    if (error instanceof HttpErrorResponse) {
      title = `伺服器錯誤 ${error.status || ''}`.trim();
      details.push(`HTTP 狀態碼：${error.status || '未知'}`);
      details.push(`狀態文字：${error.statusText || '未知'}`);
      if (error.url) details.push(`請求網址：${error.url}`);

      if (error.error instanceof Blob) {
        try {
          const text = (await error.error.text()).trim();
          if (text) details.push(`錯誤內容：${text}`);
        } catch { /* ignore */ }
      } else if (typeof error.error === 'string' && error.error.trim()) {
        details.push(`錯誤內容：${error.error.trim()}`);
      } else if (error.message) {
        details.push(`錯誤原因：${error.message}`);
      }
    } else if (error instanceof Error) {
      details.push(`錯誤原因：${error.message}`);
    } else {
      details.push('發生未知錯誤，請檢查設備端服務與網路連線。');
    }

    return { title, details };
  }
}
