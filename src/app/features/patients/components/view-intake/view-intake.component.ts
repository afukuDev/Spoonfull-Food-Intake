import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Component, OnDestroy, OnInit, AfterViewChecked, ViewChild, ElementRef } from '@angular/core';
import { Router } from '@angular/router';
import { interval, Subscription } from 'rxjs';
import { switchMap, takeWhile } from 'rxjs/operators';
import { Chart, registerables } from 'chart.js';

import { IntakeService } from '../../../../core/services/intake.service';
import { IntakeRecord, VlmStatus } from '../../../../core/models/food-intake.model';

Chart.register(...registerables);

@Component({
  selector: 'app-view-intake',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './view-intake.component.html',
  styleUrl: './view-intake.component.scss',
})
export class ViewIntakeComponent implements OnInit, OnDestroy, AfterViewChecked {

  @ViewChild('dishChart') dishChartRef?: ElementRef<HTMLCanvasElement>;
  private dishChart?: Chart;
  private dishChartBuilt = false;

  ltcPatientId = 0;
  intakeId = 0;

  loading = true;
  error: string | null = null;

  beforeIntake: IntakeRecord | null = null;
  afterIntake: IntakeRecord | null = null;

  editingWeightPhase: '前' | '後' | null = null;
  manualWeight: number | null = null;
  savingWeight = false;

  private pollSub: Subscription | null = null;

  constructor(
    private intakeService: IntakeService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    const url = this.router.url;
    const m = url.match(/patient-info\/(\d+)\/intakes\/(\d+)\/view/);
    if (m) {
      this.ltcPatientId = parseInt(m[1], 10);
      this.intakeId     = parseInt(m[2], 10);
      this.loadPairedIntake();
    } else {
      this.loading = false;
      this.error = '無法解析頁面 ID（URL: ' + url + '）';
    }
  }

  ngAfterViewChecked(): void {
    if (!this.dishChartBuilt && this.dishChartRef && this.afterIntake?.vlm_status === 'done') {
      this.dishChartBuilt = true;
      this.buildDishChart();
    }
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
    this.dishChart?.destroy();
  }

  startEditWeight(phase: '前' | '後'): void {
    this.editingWeightPhase = phase;
    this.manualWeight = phase === '前'
      ? (this.beforeIntake?.weight_g ?? null)
      : (this.afterIntake?.weight_g ?? null);
  }

  cancelEditWeight(): void {
    this.editingWeightPhase = null;
    this.manualWeight = null;
  }

  saveWeight(): void {
    if (this.manualWeight === null || this.savingWeight) return;
    const intake = this.editingWeightPhase === '前' ? this.beforeIntake : this.afterIntake;
    if (!intake) return;
    this.savingWeight = true;
    this.intakeService.patchIntake(intake.id, { weight_g: this.manualWeight }).subscribe({
      next: (updated: IntakeRecord) => {
        if (this.editingWeightPhase === '前') this.beforeIntake = updated;
        else this.afterIntake = updated;
        this.editingWeightPhase = null;
        this.manualWeight = null;
        this.savingWeight = false;
      },
      error: () => { this.savingWeight = false; }
    });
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

  get leftoverRate(): number {
    const before = this.beforeIntake?.weight_g ?? 0;
    if (before === 0) return 0;
    return Math.round((this.consumedWeight / before) * 10000) / 100;
  }

  get scaleRemainingRate(): number | null {
    const before = this.beforeIntake?.weight_g ?? 0;
    const after  = this.afterIntake?.weight_g  ?? 0;
    if (before <= 0) return null;
    return Math.round((after / before) * 1000) / 10;
  }

  get vlmStatus(): VlmStatus {
    return this.afterIntake?.vlm_status ?? null;
  }

  get vlmStatusLabel(): string {
    switch (this.vlmStatus) {
      case 'pending':    return '排隊等待 AI 分析中... 請稍候 ⏳';
      case 'processing': return 'AI 分析進行中... 請稍候 🔄';
      case 'done':       return 'AI 分析完成 ✅';
      case 'failed':     return 'AI 分析失敗，請聯絡管理員 ❌';
      default:           return '尚未上傳餐後資料';
    }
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

        if (intake.meal_phase === '餐前') {
          this.beforeIntake = intake;
        } else {
          this.afterIntake = intake;
        }

        this.intakeService
          .getIntakesByPatientDateAndMealPeriod(this.ltcPatientId, mealPeriod, intakeDate)
          .subscribe({
            next: intakes => {
              if (!this.beforeIntake) {
                this.beforeIntake = intakes.find(i => i.meal_phase === '餐前') ?? null;
              }
              if (!this.afterIntake) {
                this.afterIntake = intakes.find(i => i.meal_phase === '餐後') ?? null;
              }
              this.loading = false;
              this.startPollingIfNeeded();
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

  private startPollingIfNeeded(): void {
    if (!this.afterIntake) return;
    const status = this.afterIntake.vlm_status;
    if (status === 'done' || status === 'failed') return;

    this.pollSub = interval(15000).pipe(
      switchMap(() => this.intakeService.getIntakeById(this.afterIntake!.id)),
      takeWhile(intake => {
        const s = intake?.vlm_status;
        return s !== 'done' && s !== 'failed' && s !== null;
      }, true)
    ).subscribe({
      next: intake => {
        if (intake) {
          this.afterIntake = intake;
          if (intake.vlm_status === 'done') {
            this.dishChartBuilt = false; // 觸發 ngAfterViewChecked 重建
          }
        }
      }
    });
  }

  buildDishChart(): void {
    const items = this.afterIntake?.vlm_result?.after?.food_items;
    if (!items?.length || !this.dishChartRef) return;

    this.dishChart?.destroy();

    const labels = items.map((i: any) => i.name);
    const data   = items.map((i: any) => i.remaining_percent ?? 0);
    const colors = data.map((v: number) =>
      v <= 20 ? 'rgba(46,125,50,0.85)' :
      v <= 50 ? 'rgba(230,81,0,0.85)' :
               'rgba(198,40,40,0.85)'
    );

    const height = Math.max(60, labels.length * 48 + 40);
    this.dishChartRef.nativeElement.parentElement!.style.height = `${height}px`;

    this.dishChart = new Chart(this.dishChartRef.nativeElement, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: '剩食率 %', data, backgroundColor: colors, borderRadius: 6, barThickness: 22, minBarLength: 4 }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, max: 100, title: { display: true, text: '剩食率 (%)' }, ticks: { font: { size: 11 } } },
          y: { ticks: { font: { size: 13 }, color: '#00313C' } }
        }
      }
    });
  }
}
