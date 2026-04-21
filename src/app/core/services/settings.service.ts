import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { AppConfigService } from './app-config.service';

export interface MealCycle {
  startDate: string;
  cycleLength: number;
}

export interface MealTimeRanges {
  lunch: { start: string; end: string };
  dinner: { start: string; end: string };
}

export type MenuMode = 'cyclic' | 'open';

interface RawSettings {
  id: number;
  care_center_name: string;
  machine_ip: string | null;
  menu_mode: string;
  meal_cycle_start_date: string;
  meal_cycle_length: number;
  lunch_start: string;
  lunch_end: string;
  dinner_start: string;
  dinner_end: string;
}

export interface LTCSettings {
  id: number;
  careCenterName: string;
  machineIp: string | null;
  menuMode: MenuMode;
  mealCycle: MealCycle;
  mealTimeRanges: MealTimeRanges;
}

@Injectable({ providedIn: 'root' })
export class SettingsService {

  private _settings: LTCSettings | null = null;
  private _menuMode$ = new BehaviorSubject<MenuMode>('cyclic');
  readonly menuMode$ = this._menuMode$.asObservable();

  // Exposed publicly so components can call PUT without accessing private members
  readonly http: HttpClient;

  constructor(http: HttpClient, private appConfig: AppConfigService) {
    this.http = http;
  }

  async load(): Promise<void> {
    const id = this.appConfig.machineID;
    try {
      const raw = await firstValueFrom(
        this.http.get<RawSettings>(`${this.appConfig.apiBaseUrl}/api/settings/${id}/`)
      );

      this._settings = {
        id: raw.id,
        careCenterName: raw.care_center_name,
        machineIp: raw.machine_ip ?? null,
        menuMode: (raw.menu_mode === 'open' ? 'open' : 'cyclic'),
        mealCycle: {
          startDate: raw.meal_cycle_start_date,
          cycleLength: raw.meal_cycle_length,
        },
        mealTimeRanges: {
          lunch:  { start: raw.lunch_start,  end: raw.lunch_end  },
          dinner: { start: raw.dinner_start, end: raw.dinner_end },
        },
      };

      this._menuMode$.next(this._settings.menuMode);
      console.log(`Settings loaded for machine ID ${id}:`, this._settings);

    } catch (error) {
      console.error(`Settings load failed for machine ID ${id}:`, error);
      this._settings = null;
      throw error;
    }
  }

  get settings(): LTCSettings | null { return this._settings; }
  get careCenterName(): string | undefined { return this._settings?.careCenterName; }
  get machineIp(): string | null | undefined { return this._settings?.machineIp; }
  get menuMode(): MenuMode { return this._settings?.menuMode ?? 'cyclic'; }
  get mealCycle(): MealCycle | undefined { return this._settings?.mealCycle; }
  get mealTimeRanges(): MealTimeRanges | undefined { return this._settings?.mealTimeRanges; }

  async updateMenuMode(mode: MenuMode): Promise<void> {
    const id = this.appConfig.machineID;
    await firstValueFrom(
      this.http.patch(`${this.appConfig.apiBaseUrl}/api/settings/${id}/`, { menu_mode: mode })
    );
    if (this._settings) {
      this._settings.menuMode = mode;
      this._menuMode$.next(mode);
    }
  }
}
