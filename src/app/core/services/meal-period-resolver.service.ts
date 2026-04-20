import { Injectable } from '@angular/core';
import { DateService } from './date.service';
import { MealAssignment } from '../models/meal-assignment.model';

@Injectable({ providedIn: 'root' })
export class MealPeriodResolverService {
  mealTimePeriod: '午餐' | '晚餐' | 0 = 0;
  effectiveMealPeriod: '午餐' | '晚餐' | null = null;

  constructor(private dateService: DateService) {}

  // Resolve from the system clock via DateService
  resolve(): void {
    this.mealTimePeriod = this.dateService.getCurrentMealPeriod();
  }

  // Active period: clock-based wins, falls back to assignment-derived
  getActive(): '午餐' | '晚餐' | null {
    if (this.mealTimePeriod !== 0) return this.mealTimePeriod;
    return this.effectiveMealPeriod;
  }

  // Derive meal period from the first loaded assignment (used when clock returns 0)
  resolveFromAssignment(assignment: MealAssignment): void {
    const derived = assignment.meal_detail?.meal_time as '午餐' | '晚餐' | undefined;
    if (derived) this.effectiveMealPeriod = derived;
  }

  // Mode-aware filter: cyclic matches day_cycle, open matches serve_date
  filterAssignments(
    assignments: MealAssignment[],
    currentDate: Date,
    dayCycle: number
  ): MealAssignment[] {
    const mode = this.dateService.getCurrentMenuMode();
    const todayStr = this.dateService.getMealFilterParamsForDate(currentDate)['serve_date'];

    let filtered = assignments.filter(a => {
      const md: any = a.meal_detail;
      if (!md) return false;
      if (mode === 'open') return md.menu_mode === 'open' && md.serve_date === todayStr;
      return (md.menu_mode ?? 'cyclic') === 'cyclic' && Number(md.day_cycle) === dayCycle;
    });

    if (this.mealTimePeriod !== 0) {
      filtered = filtered.filter(a => a.meal_type === this.mealTimePeriod);
    }

    // Fallback: if nothing matched today, use meal-time matches so user isn't blocked
    if (filtered.length === 0 && assignments.length > 0) {
      const fallback = this.mealTimePeriod === 0
        ? assignments
        : assignments.filter(a => a.meal_type === this.mealTimePeriod);
      if (fallback.length > 0) {
        console.warn('[MealPeriodResolver] No match for today — using meal-time fallback.');
        filtered = fallback;
      }
    }

    return filtered;
  }

  reset(): void {
    this.mealTimePeriod = 0;
    this.effectiveMealPeriod = null;
  }
}
