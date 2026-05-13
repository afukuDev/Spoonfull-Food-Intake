import {
  Component,
  AfterViewInit,
  ViewChild,
  ElementRef,
  OnDestroy,
  OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Chart, registerables } from 'chart.js';
import annotationPlugin from 'chartjs-plugin-annotation';
import { ActivatedRoute } from '@angular/router';
import { PatientService } from '../../../../core/services/patient.service';
import { LTCPatient } from '../../../../core/models/ltc-patient.model';
import { Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { RecommenderService } from '../../../../core/services/recommender.service';
import { IntakeService } from '../../../../core/services/intake.service';
import { DishStat } from '../../../../core/models/food-intake.model';

Chart.register(...registerables, annotationPlugin);

@Component({
  selector: 'app-patient-analysis',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './patient-analysis.component.html',
  styleUrls: ['./patient-analysis.component.scss'],
})
export class PatientAnalysisComponent implements AfterViewInit, OnDestroy, OnInit {

  @ViewChild('lineChart') lineChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('barChart') barChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('dishChart') dishChartRef!: ElementRef<HTMLCanvasElement>;

  selectedPeriod: 'daily' | 'weekly' | 'monthly' = 'weekly';

  readonly Y_MAX = {
  daily: 100,
  weekly: 250,
  monthly: 500
};

  private lineChart!: Chart;
  private barChart!: Chart;
  private dishChart!: Chart;
  private routeSub!: Subscription;

  ltcPatient?: LTCPatient;
  ltcPatientId!: number;

  recommendationText: string = '';
  recommendationLoading: boolean = false;
  recommendationError: string | null = null;

  dishStats: DishStat[] = [];
  dishStatsLoading = false;
  selectedDishPeriod: number = 30;

  constructor(
    private route: ActivatedRoute,
    private patientService: PatientService,
    private recommenderService: RecommenderService,
    private intakeService: IntakeService,
  ) {}

  // 🔥 Listen to route changes
  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe(params => {
      this.ltcPatientId = Number(params.get('id'));
      this.loadPatientData();
    });
  }

  ngAfterViewInit(): void {
    this.createLineChart();
    this.createBarChart();
    this.createDishChart();
  }

  loadPatientData(): void {
    this.patientService.getLTCPatient(this.ltcPatientId).subscribe(patient => {
      this.ltcPatient = patient;
      this.onPeriodChange('daily');
      this.loadDishStats();
    });
  }

  loadDishStats(): void {
    this.dishStatsLoading = true;
    this.intakeService.getDishStats(this.ltcPatientId, this.selectedDishPeriod).subscribe({
      next: stats => {
        this.dishStats = stats;
        this.dishStatsLoading = false;
        this.updateDishChart(stats);
      },
      error: () => { this.dishStatsLoading = false; }
    });
  }

  updateDishChart(stats: DishStat[]): void {
    if (!this.dishChart) return;
    const labels = stats.map(d => d.name);
    const data   = stats.map(d => d.avg_remaining_percent);
    const colors = data.map(v =>
      v <= 20 ? 'rgba(46,125,50,0.8)' :
      v <= 50 ? 'rgba(230,81,0,0.8)' :
               'rgba(198,40,40,0.8)'
    );
    this.dishChart.data.labels = labels;
    this.dishChart.data.datasets[0].data = data;
    (this.dishChart.data.datasets[0] as any).backgroundColor = colors;
    this.dishChart.update();
  }

  createDishChart(): void {
    if (!this.dishChartRef) return;
    this.dishChart = new Chart(this.dishChartRef.nativeElement, {
      type: 'bar',
      data: { labels: [], datasets: [{ label: '平均剩食率 %', data: [], backgroundColor: [], borderRadius: 6 }] },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, max: 100, title: { display: true, text: '剩食率 (%)' } },
          y: { ticks: { font: { size: 13 } } }
        }
      }
    });
  }

  loadRecommendation(period: 'daily' | 'weekly' | 'monthly'): void {
    this.recommendationLoading = true;
    this.recommendationError = null;
    this.recommendationText = '';

    let request$;

    switch (period) {
      case 'daily':
        request$ = this.recommenderService.getDailyRecommendations(this.ltcPatientId);
        break;
      case 'weekly':
        request$ = this.recommenderService.getWeeklyRecommendations(this.ltcPatientId);
        break;
      case 'monthly':
        // no monthly endpoint — fall back to general nutrients
        request$ = this.recommenderService.getGeneralNutrientRecommendations(this.ltcPatientId);
        break;
    }

    request$.subscribe({
      next: (response) => {
        const r = response as Record<string, unknown>;
        this.recommendationText = (r['response'] as string) ?? JSON.stringify(response, null, 2);
        this.recommendationLoading = false;
      },
      error: (err) => {
        console.error('Recommendation error:', err);
        this.recommendationError = '無法載入飲食建議';
        this.recommendationLoading = false;
      }
    });
  }

  // ================================
  // CHART CREATION (EMPTY INIT)
  // ================================

  createLineChart(): void {
    this.lineChart = new Chart(this.lineChartRef.nativeElement, {
      type: 'line',
      data: {
        labels: [],
        datasets: [{
          data: [],
          borderColor: '#40C1AC',
          backgroundColor: 'rgba(64,193,172,0.15)',
          fill: true,
          tension: 0.4,
          borderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, max: this.Y_MAX['weekly'] }
        }
      }
    });
  }

  createBarChart(): void {
    this.barChart = new Chart(this.barChartRef.nativeElement, {
      type: 'bar',
      data: {
        labels: [],
        datasets: [{
          label: 'Score',
          data: [],
          backgroundColor: '#40C1AC',
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          annotation: {
            annotations: {
              thresholdLine: {
                type: 'line',
                yMin: 70,
                yMax: 70,
                borderColor: 'red',
                borderWidth: 2,
                borderDash: [6, 6],
                label: {
                  display: true,
                  position: 'end'
                }
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            max: this.Y_MAX['weekly'] 
          }
        }
      }
    });
  }

  // ================================
  // 🔥 UPDATE CHARTS DYNAMICALLY
  // ================================

  onPeriodChange(period: 'daily' | 'weekly' | 'monthly'): void {
  if (!this.ltcPatient) return;
  this.selectedPeriod = period;
  this.loadRecommendation(period);

  let labels: string[] = [];
  let data: number[] = [];

  switch(period) {
    case 'daily':
      labels = ['Lunch', 'Dinner'];
      data = [50, 65];
      break;
    case 'weekly':
      labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      data = [150, 165, 155, 170, 160, 180, 175];
      break;
    case 'monthly':
      labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
      data = [270, 300, 250, 320];
      break;
  }

  const yMax = this.Y_MAX[period]; // ✅ get y max dynamically

  // Update line chart
  if (this.lineChart) {
    this.lineChart.data.labels = labels;
    this.lineChart.data.datasets[0].data = data;
    ((this.lineChart.options.scales!['y'] as Record<string, unknown>))['max'] = yMax;
    this.lineChart.update();
  }

  // Update bar chart
  if (this.barChart) {
    this.barChart.data.labels = labels;
    this.barChart.data.datasets[0].data = data;
    ((this.barChart.options.scales!['y'] as Record<string, unknown>))['max'] = yMax; 
    this.barChart.update();
  }
}

  ngOnDestroy(): void {
    if (this.lineChart) this.lineChart.destroy();
    if (this.barChart) this.barChart.destroy();
    if (this.dishChart) this.dishChart.destroy();
    if (this.routeSub) this.routeSub.unsubscribe();
  }
}