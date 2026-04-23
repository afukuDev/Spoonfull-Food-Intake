import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { IntakeService } from '../../../../core/services/intake.service';
import { IntakeRecord } from '../../../../core/models/food-intake.model';

@Component({
  selector: 'app-view-intake',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './view-intake.component.html',
  styleUrl: './view-intake.component.scss',
})
export class ViewIntakeComponent implements OnInit {

  loading = true;
  error: string | null = null;

  ltcPatientId!: number;
  intakeId!: number;

  beforeIntake: IntakeRecord | null = null;
  afterIntake: IntakeRecord | null = null;

  constructor(
    private intakeService: IntakeService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.ltcPatientId = Number(this.route.snapshot.paramMap.get('id'));
    this.intakeId = Number(this.route.snapshot.paramMap.get('intakeId'));
    this.loadPairedIntake();
  }

  get consumedWeight(): number {
    const before = this.beforeIntake?.weight_g ?? 0;
    const after  = this.afterIntake?.weight_g  ?? 0;
    return Math.max(0, before - after);
  }

  get consumedVolume(): number {
    const before = this.beforeIntake?.volume_ml ?? 0;
    const after  = this.afterIntake?.volume_ml  ?? 0;
    return Math.max(0, before - after);
  }

  // 剩食率 = (餐前 - 餐後) / 餐前 × 100%
  get leftoverRate(): number {
    const before = this.beforeIntake?.weight_g ?? 0;
    if (before === 0) return 0;
    return Math.round((this.consumedWeight / before) * 10000) / 100;
  }

  private loadPairedIntake(): void {
    this.intakeService.getIntakeById(this.intakeId).subscribe({
      next: intake => {
        if (!intake) {
          this.error = '找不到攝取紀錄';
          this.loading = false;
          return;
        }

        const mealPeriod = intake.meal_detail.meal_time as '午餐' | '晚餐';
        const intakeDate = new Date(intake.recorded_at);

        if (intake.meal_phase === '前') {
          this.beforeIntake = intake;
        } else {
          this.afterIntake = intake;
        }

        this.intakeService
          .getIntakesByPatientDateAndMealPeriod(this.ltcPatientId, mealPeriod, intakeDate)
          .subscribe({
            next: intakes => {
              if (!this.beforeIntake) {
                this.beforeIntake = intakes.find(i => i.meal_phase === '前') ?? null;
              }
              if (!this.afterIntake) {
                this.afterIntake = intakes.find(i => i.meal_phase === '後') ?? null;
              }
              this.loading = false;
            },
            error: () => { this.loading = false; }
          });
      },
      error: () => {
        this.error = '載入失敗';
        this.loading = false;
      }
    });
  }
}
