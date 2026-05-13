import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { Meal } from '../../../../core/models/meal.model';
import {
  MEAL_TIME_OPTIONS,
  DAY_CYCLE_OPTIONS,
  PLATE_TYPE_OPTIONS,
} from '../../../../core/models/meal-constants';
import { MealsService } from '../../../../core/services/meals.service';
import { DateService } from '../../../../core/services/date.service';
import { BulkAssignResponse } from '../../../../core/services/meal-assignment.service';
import { AssignMealDialogComponent } from '../../dialogs/assign-meal-dialog/assign-meal-dialog.component';
import {
  findSlotDuplicates,
  buildSlotDuplicateErrorMessage,
} from '../../../../policies/meal-creation.policy';

/**
 * Single-/batch-add dish form. The + button inserts a new empty slot below;
 * × removes that slot (disabled when only one remains). All non-empty names
 * submit in one batch sharing the same 餐期 / 天數·日期 / 餐盤 fields, and
 * after success the assign-to-residents dialog opens automatically.
 *
 * Split out of add-meal in Phase 8.
 */
@Component({
  selector: 'app-add-meal-form',
  standalone: true,
  imports: [CommonModule, FormsModule, AssignMealDialogComponent],
  templateUrl: './add-meal-form.component.html',
  styleUrl: './add-meal-form.component.scss',
})
export class AddMealFormComponent implements OnInit {
  @Output() back = new EventEmitter<void>();

  readonly mealTimeOptions = MEAL_TIME_OPTIONS;
  readonly dayCycleOptions = DAY_CYCLE_OPTIONS;
  readonly plateTypeOptions = PLATE_TYPE_OPTIONS;

  meal: Partial<Meal> = {
    meal_name: '',
    meal_time: '',
    day_cycle: undefined,
    serve_date: undefined,
    plate_type: '',
    ingredients: [] as number[],
  };

  mealNames: string[] = [''];
  isSubmitting = false;

  allMeals: Meal[] = [];
  knownMealNames: Set<string> = new Set();
  nameConfirmed = false;
  showNewNameDialog = false;

  suggestions: string[][] = [[]];
  activeSuggestionSlot: number = -1;
  pendingNewNameText = '';

  serveDateOptions: { value: string; label: string }[] = [];
  loadingServeDates = false;

  assignDialogOpen = false;
  assignDialogMeals: Meal[] = [];

  constructor(
    private mealsService: MealsService,
    private dateService: DateService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.loadServeDateOptionsIfNeeded();
    this.loadKnownMealNames();
  }

  get menuMode(): 'cyclic' | 'open' {
    return this.dateService.getCurrentMenuMode();
  }

  get menuModeLabel(): string {
    return this.menuMode === 'open' ? '開放模式' : '循環模式';
  }

  get filledNameCount(): number {
    return this.mealNames.reduce((acc, n) => acc + ((n || '').trim() ? 1 : 0), 0);
  }

  trackByIndex(index: number): number { return index; }

  // === Dish-name dynamic list ===

  addMealNameAt(index: number): void {
    this.mealNames.splice(index + 1, 0, '');
    setTimeout(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>('.meal-name-input');
      inputs[index + 1]?.focus();
    }, 0);
  }

  removeMealNameAt(index: number): void {
    if (this.mealNames.length <= 1) return;
    this.mealNames.splice(index, 1);
  }

  /**
   * Enter adds a new row below and jumps focus there. Does NOT submit — submit
   * is only via the explicit bottom button so users don't accidentally POST
   * before filling 餐期 / 日期.
   */
  onMealNameEnter(index: number, event: Event): void {
    event.preventDefault();
    const isLast = index === this.mealNames.length - 1;
    const currentEmpty = !(this.mealNames[index] || '').trim();
    if (isLast && currentEmpty) return;
    if (isLast) {
      this.addMealNameAt(index);
    } else {
      setTimeout(() => {
        const inputs = document.querySelectorAll<HTMLInputElement>('.meal-name-input');
        inputs[index + 1]?.focus();
      }, 0);
    }
  }

  /** 回傳輸入框的狀態：existing = 資料庫有此菜名，new = 新菜名，'' = 空白 */
  getMealNameStatus(name: string): 'existing' | 'new' | '' {
    const trimmed = (name || '').trim();
    if (!trimmed) return '';
    return this.knownMealNames.has(trimmed) ? 'existing' : 'new';
  }

  // === Autocomplete suggestions ===

  onMealNameInput(index: number, event: Event): void {
    this.nameConfirmed = false;
    const q = ((event.target as HTMLInputElement).value || '').trim();
    if (!this.suggestions[index]) this.suggestions[index] = [];
    if (q.length === 0) {
      this.suggestions[index] = [];
      this.activeSuggestionSlot = -1;
      return;
    }
    this.suggestions[index] = Array.from(this.knownMealNames)
      .filter(n => n.includes(q))
      .sort((a, b) => {
        const ai = a.indexOf(q), bi = b.indexOf(q);
        if (ai !== bi) return ai - bi;
        return a.localeCompare(b, 'zh-Hant');
      })
      .slice(0, 8);
    this.activeSuggestionSlot = q.length > 0 ? index : -1;
  }

  selectSuggestion(index: number, name: string): void {
    this.mealNames[index] = name;
    this.suggestions[index] = [];
    this.activeSuggestionSlot = -1;
    this.nameConfirmed = false;
  }

  closeSuggestions(index: number): void {
    setTimeout(() => {
      if (this.suggestions[index]) this.suggestions[index] = [];
      if (this.activeSuggestionSlot === index) this.activeSuggestionSlot = -1;
    }, 150);
  }

  addMealNameAtWithSuggestion(index: number): void {
    if (!this.suggestions[index]) this.suggestions[index] = [];
    this.suggestions.splice(index + 1, 0, []);
    this.addMealNameAt(index);
  }

  removeMealNameAtWithSuggestion(index: number): void {
    this.suggestions.splice(index, 1);
    this.removeMealNameAt(index);
  }

  // === New-name confirmation dialog ===

  onMealNameBlurAt(index: number): void {
    const name = (this.mealNames[index] || '').trim();
    if (!name) return;
    if (this.knownMealNames.has(name)) return;
    if (this.nameConfirmed) return;
    this.pendingNewNameText = name;
    this.showNewNameDialog = true;
  }

  confirmNewName(): void {
    this.nameConfirmed = true;
    this.closeNewNameDialog();
  }

  rejectNewName(): void {
    this.closeNewNameDialog();
  }

  private closeNewNameDialog(): void {
    this.showNewNameDialog = false;
    this.pendingNewNameText = '';
  }

  /** Pre-fetch existing meals for blur-dialog and duplicate detection. */
  private loadKnownMealNames(): void {
    this.mealsService.getMeals().subscribe({
      next: (meals) => {
        this.allMeals = meals;
        this.knownMealNames = new Set(
          meals
            .map(m => (m.meal_name || '').trim())
            .filter((n): n is string => n.length > 0)
        );
      },
      error: () => { this.allMeals = []; this.knownMealNames = new Set(); },
    });
  }


  private loadServeDateOptionsIfNeeded(): void {
    if (this.menuMode !== 'open') return;
    this.loadingServeDates = true;
    this.dateService.getAvailableServeDates().subscribe({
      next: (dates) => {
        this.serveDateOptions = dates;
        this.loadingServeDates = false;
      },
      error: () => {
        this.serveDateOptions = [];
        this.loadingServeDates = false;
      },
    });
  }

  // === Submit ===

  private validateSharedFields(): string | null {
    const names = this.mealNames.map(n => (n || '').trim()).filter(n => n.length > 0);
    if (names.length === 0) return '請至少輸入一道菜名。';
    if (!this.meal.meal_time) return '請選擇餐期。';
    if (this.menuMode === 'cyclic' && (!this.meal.day_cycle || Number(this.meal.day_cycle) < 1)) {
      return '循環模式需要輸入有效的天數（≥1）。';
    }
    if (this.menuMode === 'open' && !this.meal.serve_date) {
      return '開放模式需要選擇日期。';
    }
    return null;
  }

  private buildBasePayload(): Partial<Meal> {
    const base: Partial<Meal> = {
      meal_time: this.meal.meal_time,
      menu_mode: this.menuMode,
      plate_type: this.meal.plate_type || undefined,
      ingredients: [],
    };
    if (this.menuMode === 'cyclic') {
      base.day_cycle = Number(this.meal.day_cycle);
      base.serve_date = null;
    } else {
      base.serve_date = this.meal.serve_date;
      base.day_cycle = undefined;
    }
    return base;
  }

  /**
   * Batch-create one meal per non-empty name; per-request catchError so a
   * partial failure still reports what succeeded. Hands the new meals off to
   * the assign dialog so the user doesn't have to re-find each one.
   */
  submitSingleMeal(): void {
    const err = this.validateSharedFields();
    if (err) { alert(err); return; }

    const names = this.mealNames.map(n => (n || '').trim()).filter(n => n.length > 0);

    // Intra-list duplicate check: user entered the same name twice in the form
    const listDupes = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
    if (listDupes.length > 0) {
      alert(`菜名清單中有重複名稱：${listDupes.join('、')}，請修正後再送出。`);
      return;
    }

    const dupes = findSlotDuplicates(
      names,
      this.allMeals,
      this.menuMode,
      this.meal.meal_time!,
      this.meal.day_cycle,
      this.meal.serve_date,
    );
    if (dupes.length > 0) { alert(buildSlotDuplicateErrorMessage(dupes)); return; }

    const base = this.buildBasePayload();

    this.isSubmitting = true;
    const requests = names.map(name =>
      this.mealsService.addMeal({ ...base, meal_name: name } as unknown as Meal).pipe(
        map(result => ({ ok: true as const, name, result })),
        catchError((e: unknown) => of({ ok: false as const, name, err: e })),
      ),
    );

    forkJoin(requests).subscribe(results => {
      this.isSubmitting = false;
      const success = results.filter(r => r.ok);
      const failed = results.filter(r => !r.ok);

      if (failed.length > 0) {
        const failedLines = failed.map(f => {
          const fe = f.err as { error?: { meal_name?: string[]; detail?: string } };
          const reason = fe?.error?.meal_name?.[0] || fe?.error?.detail || '新增失敗';
          return `${f.name}（${reason}）`;
        }).join('\n');
        alert(`成功 ${success.length} 道、失敗 ${failed.length} 道：\n${failedLines}`);
      }

      if (success.length > 0) {
        this.assignDialogMeals = success.map(s => s.result);
        this.assignDialogOpen = true;
      }
    });
  }

  // === Assign dialog ===

  closeAssignDialog(): void {
    this.assignDialogOpen = false;
    this.assignDialogMeals = [];
    this.router.navigate(['/meal-catalog']);
  }

  onAssignCompleted(res: BulkAssignResponse): void {
    this.assignDialogOpen = false;
    this.assignDialogMeals = [];
    alert(`配餐完成：新建 ${res.created} 筆、略過 ${res.skipped} 筆重複。`);
    this.router.navigate(['/meal-catalog']);
  }

  onBackClick(): void {
    this.back.emit();
  }
}
