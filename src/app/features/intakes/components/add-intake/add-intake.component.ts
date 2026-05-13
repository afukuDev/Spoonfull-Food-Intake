import { Component, ElementRef, Input, Output, EventEmitter, ViewChild, OnDestroy, OnInit, SimpleChanges, OnChanges } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { MealAssignment } from '../../../../core/models/meal-assignment.model';
import { Meal } from '../../../../core/models/meal.model';
import { LTCPatient } from '../../../../core/models/ltc-patient.model';
import { IntakeRecord } from '../../../../core/models/food-intake.model';
import { toISODate, isAssignmentForToday } from '../../../../core/utils/meal.utils';
import { MealAssignmentService } from '../../../../core/services/meal-assignment.service';
import { PatientService } from '../../../../core/services/patient.service';
import { IntakeService } from '../../../../core/services/intake.service';
import { DateService } from '../../../../core/services/date.service';
import { SettingsService } from '../../../../core/services/settings.service';
import { NotificationService } from '../../../../features/engineering/services/notification.service';
import { Auth } from '@angular/fire/auth';
import { ScannerService } from '../../../../core/services/scanner.service';
import { MealPeriodResolverService } from '../../../../core/services/meal-period-resolver.service';
import { CaptureService, CaptureZipResult } from '../../../../core/services/capture.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PopUpComponent } from '../../../../shared/components/pop-up/pop-up.component';

@Component({
  selector: 'app-add-intake',
  templateUrl: './add-intake.component.html',
  styleUrl: './add-intake.component.scss',
  imports: [CommonModule, FormsModule, PopUpComponent]
})
export class AddIntakeComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
  @Input()  scannedPatientId: number | null = null;
  @Output() intakeCompleted = new EventEmitter<void>();

  // Patient
  patient: LTCPatient | null = null;
  intakes: IntakeRecord[] = [];

  // Assignments
  mealAssignments: MealAssignment[] = [];
  selectedMealAssignmentId: number | 0 = 0;
  loadingAssignments = false;
  assignmentError: string | null = null;

  // UI state
  checking = true;
  showCapturePopup = false;
  showScanner = false;
  isLoadingPhase = false;
  isProcessing = false;
  mealPhaseStatus: '前' | '後' | 'done' | null = null;
  selectedMealType: 'Before' | 'After' | null = null;
  mealSelectionStep = false;
  currentSelectedDate: Date = new Date();

  // Error dialog
  showErrorDialog = false;
  errorDialogTitle = '伺服器錯誤';
  errorDialogDetails: string[] = [];

  // BLE error dialog
  showBleErrorDialog = false;
  bleErrorConfirmed = false;
  private pendingZipResult: CaptureZipResult | null = null;
  private pendingAssignment: MealAssignment | null = null;
  private pendingMealPhase: '前' | '後' = '前';

  private scanSub: Subscription | null = null;
  private dayCycle: number | null = null;

  constructor(
    private router: Router,
    private mealAssignmentService: MealAssignmentService,
    private patientService: PatientService,
    private intakeService: IntakeService,
    private dateService: DateService,
    private notificationService: NotificationService,
    private auth: Auth,
    public settingsService: SettingsService,
    private scanner: ScannerService,
    public periodResolver: MealPeriodResolverService,
    private captureService: CaptureService,
    private snackBar: MatSnackBar,
  ) {}

  async ngOnInit(): Promise<void> {
    if (!this.settingsService.settings) {
      await this.settingsService.load();
    }
    this.periodResolver.resolve();
    this.dayCycle = this.dateService.calculateDayCycleForDate(this.currentSelectedDate);

    // When scannedPatientId is provided via @Input (bed-select flow, no QR scanner),
    // trigger the same load flow that stopScanner() would normally handle.
    if (this.scannedPatientId !== null) {
      this.isLoadingPhase = true;
      this.loadFilteredMeals();
      this.patientService.getLTCPatient(this.scannedPatientId).subscribe({
        next: p => { this.patient = p; },
        error: err => console.error('Failed to load patient:', err)
      });
      if (this.periodResolver.mealTimePeriod !== 0) {
        this.refreshMealPhaseStatus();
      }
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['scannedPatientId'] && !changes['scannedPatientId'].firstChange
        && this.scannedPatientId !== null) {
      this.isLoadingPhase = true;
      this.checking = true;
      this.loadFilteredMeals();
      this.patientService.getLTCPatient(this.scannedPatientId).subscribe({
        next: p => { this.patient = p; },
        error: err => console.error('Failed to load patient:', err)
      });
      if (this.periodResolver.mealTimePeriod !== 0) {
        this.refreshMealPhaseStatus();
      }
    }
  }

  ngOnDestroy(): void {
    this.stopScanner();
  }

  // ── Scanner ────────────────────────────────────────────────────────────────

  toggleScanner(): void {
    this.showScanner ? this.stopScanner() : this.startScanner();
  }

  startScanner(): void {
    this.showScanner = true;
    this.scanSub = this.scanner.start(this.videoElement.nativeElement)
      .subscribe(qrData => this.onQRScanned(qrData));
  }

  stopScanner(): void {
    this.showScanner = false;
    this.scanner.stop();
    this.scanSub?.unsubscribe();
    this.scanSub = null;

    if (this.scannedPatientId !== null) {
      this.isLoadingPhase = true;
      this.loadFilteredMeals();
      this.patientService.getLTCPatient(this.scannedPatientId).subscribe({
        next: p => { this.patient = p; },
        error: err => console.error('Failed to load patient:', err)
      });
      if (this.periodResolver.mealTimePeriod !== 0) {
        this.refreshMealPhaseStatus();
      }
    }
  }

  private onQRScanned(result: string): void {
    const patientId = parseInt(result, 10);
    if (isNaN(patientId)) return;

    this.scannedPatientId = patientId;
    this.mealAssignments = [];
    this.selectedMealAssignmentId = 0;
    this.periodResolver.reset();
    this.mealPhaseStatus = null;
    this.selectedMealType = null;
    this.checking = true;
    this.stopScanner();
  }

  // ── Meal period & assignments ───────────────────────────────────────────────

  private loadFilteredMeals(): void {
    if (!this.scannedPatientId || !this.dayCycle) return;

    this.mealAssignmentService
      .getMealAssignmentsByLTCPatient(this.scannedPatientId)
      .subscribe(assignments => {
        const filtered = this.periodResolver.filterAssignments(
          assignments, this.currentSelectedDate, this.dayCycle!
        );
        this.mealAssignments = filtered;

        if (filtered.length > 0) {
          this.selectedMealAssignmentId = filtered[0].id;
          if (this.periodResolver.mealTimePeriod === 0) {
            this.periodResolver.resolveFromAssignment(filtered[0]);
            if (this.periodResolver.effectiveMealPeriod) {
              this.loadPatientData();
              this.refreshMealPhaseStatus();
            }
          }
        }
        this.checking = false;
      });
  }

  private loadPatientData(): void {
    if (this.scannedPatientId === null) return;
    const period = this.periodResolver.getActive();
    if (!period) return;
    this.intakeService.getIntakesByMealPeriod(this.scannedPatientId, period)
      .subscribe(intakes => { this.intakes = intakes; });
  }

  private refreshMealPhaseStatus(): void {
    if (this.scannedPatientId === null) return;
    const period = this.periodResolver.getActive();
    if (!period) { this.isLoadingPhase = false; return; }
    this.intakeService.getMealPhasesForDate(this.scannedPatientId, period)
      .subscribe(phase => { this.mealPhaseStatus = phase; this.isLoadingPhase = false; });
  }

  async setMealType(type: 'Before' | 'After'): Promise<void> {
    if (!(await this.ensureMealAssignment())) { this.selectedMealType = null; return; }
    this.selectedMealType = type;
  }

  goBackToSelection(): void {
    this.mealSelectionStep = true;
    this.selectedMealType = null;
    this.stopScanner();
  }

  private resolveAssignment(): MealAssignment | null {
    if (!this.mealAssignments.length) return null;
    const exact = this.mealAssignments.find(a => a.id === this.selectedMealAssignmentId);
    if (exact) return exact;
    const fallback = this.mealAssignments[0];
    if (fallback) this.selectedMealAssignmentId = fallback.id;
    return fallback ?? null;
  }

  private async ensureMealAssignment(): Promise<boolean> {
    if (this.checking || this.loadingAssignments) {
      this.showErr('膳食指派載入中', ['目前正在檢查此住民的膳食指派，請稍候再試一次。']);
      return false;
    }
    if (this.resolveAssignment()) return true;
    const label = this.patient
      ? `${this.patient.room_number} 房-${this.patient.bed_number} 床` : '目前住民';
    this.showErr('目前住民沒有指定餐點', [
      `${label} 目前沒有可用的膳食指派。`,
      '請先到住民資料或膳食分配頁面確認並指定餐點後，再進行餐前或餐後拍照。'
    ]);
    return false;
  }

  get hasAvailableAssignment(): boolean { return this.resolveAssignment() !== null; }
  // Template alias: truthy when a patient has been scanned
  get scanResult(): number | null { return this.scannedPatientId; }
  get activeMealPeriodLabel(): string { return this.periodResolver.getActive() ?? ''; }
  get activeAssignment(): MealAssignment | null { return this.resolveAssignment(); }

  get mealPeriodAssignmentLabel(): string {
    const period = this.periodResolver.getActive();
    if (!period) return '';
    const meal = this.activeAssignment;
    return meal ? `${period} - ${meal.meal_name}` : period;
  }

  // === 查看配餐 modal ===
  patientMenuVisible = false;
  patientMenuDateLabel = '';
  patientTodayLunchMeals: Meal[] = [];
  patientTodayDinnerMeals: Meal[] = [];

  openPatientMenu(): void {
    const mode = this.settingsService.menuMode;
    const todayISO = toISODate(this.dateService.getTodayDate());
    const todayCycleDay = this.dateService.calculateDayCycleForDate(this.currentSelectedDate).toString();

    this.patientMenuDateLabel = mode === 'open' ? todayISO : `第 ${todayCycleDay} 天（${todayISO}）`;

    const todaysAssignments = this.mealAssignments.filter(a =>
      isAssignmentForToday(a, mode, todayISO, todayCycleDay)
    );

    const extractMealsByTime = (mealTime: '午餐' | '晚餐'): Meal[] => {
      const seen = new Set<number>();
      const meals: Meal[] = [];
      for (const a of todaysAssignments) {
        const m = a.meal_detail;
        if (!m || m.meal_time !== mealTime) continue;
        if (m.id == null || seen.has(m.id)) continue;
        seen.add(m.id);
        meals.push(m as Meal);
      }
      return meals;
    };

    this.patientTodayLunchMeals = extractMealsByTime('午餐');
    this.patientTodayDinnerMeals = extractMealsByTime('晚餐');
    this.patientMenuVisible = true;
  }

  closePatientMenu(): void {
    this.patientMenuVisible = false;
  }
  getMealTypeDisplayText(): string { return this.selectedMealType === 'Before' ? '餐前' : '餐後'; }
  getCurrentDayInCycle(): number { return this.dateService.calculateDayCycleForDate(this.currentSelectedDate); }

  getMealsByDayCycle(): { [key: string]: MealAssignment[] } {
    const grouped: { [key: string]: MealAssignment[] } = {};
    this.mealAssignments.forEach(a => {
      const day = a.day_cycle?.toString() || 'Unknown';
      if (!grouped[day]) grouped[day] = [];
      grouped[day].push(a);
    });
    try {
      const today = this.dateService.getTodaysCycleDay().toString();
      return grouped[today] ? { [today]: grouped[today] } : {};
    } catch { return {}; }
  }

  dayCycleSort = (
    a: { key: string; value: MealAssignment[] },
    b: { key: string; value: MealAssignment[] }
  ): number => Number(a.key) - Number(b.key);

  getMealsByType(assignments: MealAssignment[], type: string): MealAssignment[] {
    return assignments.filter(a => a.meal_type === type);
  }

  hasMealsForToday(): boolean {
    return Object.keys(this.getMealsByDayCycle()).length > 0;
  }

  // ── Capture ─────────────────────────────────────────────────────────────────

  async openCapturePopup(): Promise<void> {
    if (!(await this.ensureMealAssignment())) return;
    this.showCapturePopup = true;
  }

  async onCaptureConfirmed(): Promise<void> {
    try {
      if (!(await this.ensureMealAssignment())) { this.showCapturePopup = false; return; }
      await this.doCapture();
      this.showCapturePopup = false;
    } catch (err) {
      console.error('[AddIntake] Capture failed:', err);
    }
  }

  onCaptureCancelled(): void { this.showCapturePopup = false; }

  private async doCapture(): Promise<void> {
    const machineIp = this.settingsService.machineIp;
    if (!machineIp) {
      this.showErr('設定錯誤', ['Machine IP 未設定，請先至設定頁面填寫。']);
      return;
    }
    const assignment = this.resolveAssignment();
    if (!assignment) return;

    const mealPhase: '前' | '後' = this.selectedMealType === 'Before' ? '前' : '後';
    this.isProcessing = true;
    try {
      const zipResult = await this.captureService.captureZip(machineIp);

      if (!zipResult.weightBleOk) {
        this.pendingZipResult = zipResult;
        this.pendingAssignment = assignment;
        this.pendingMealPhase = mealPhase;
        this.bleErrorConfirmed = false;
        this.showBleErrorDialog = true;
        return;
      }

      await this._submitAndNotify(assignment, mealPhase, zipResult);
    } catch (err) {
      const { title, details } = await this.captureService.buildErrorDetails(err, '設備拍攝服務失敗');
      this.showErr(title, details);
    } finally {
      this.isProcessing = false;
    }
  }

  async onBleRetry(): Promise<void> {
    this.showBleErrorDialog = false;
    this.pendingZipResult = null;
    await this.doCapture();
  }

  async onBleConfirm(): Promise<void> {
    this.bleErrorConfirmed = true;
  }

  async onBleConfirmedSubmit(): Promise<void> {
    if (!this.pendingZipResult || !this.pendingAssignment) return;
    this.showBleErrorDialog = false;
    this.isProcessing = true;
    try {
      await this._submitAndNotify(this.pendingAssignment, this.pendingMealPhase, this.pendingZipResult);
    } catch (err) {
      const { title, details } = await this.captureService.buildErrorDetails(err, '設備拍攝服務失敗');
      this.showErr(title, details);
    } finally {
      this.isProcessing = false;
      this.pendingZipResult = null;
      this.pendingAssignment = null;
    }
  }

  onBleDialogClose(): void {
    this.showBleErrorDialog = false;
    this.bleErrorConfirmed = false;
    this.pendingZipResult = null;
    this.pendingAssignment = null;
  }

  private async _submitAndNotify(assignment: MealAssignment, mealPhase: '前' | '後', zipResult: CaptureZipResult): Promise<void> {
    await this.captureService.submitCapture(assignment, mealPhase, zipResult);
    const user = this.auth.currentUser;
    if (user) {
      this.notificationService.addNotification({
        firebase_uid: user.uid,
        title: 'New Task',
        message: `${this.patient!.room_number} 房-${this.patient!.bed_number} 床，已為 ${assignment.meal_name} 餐${mealPhase}提供食物攝取記錄。`,
        read: false,
      });
    }
    this.snackBar.open(`✓ 餐${mealPhase}記錄已上傳完成`, '', {
      duration: 4000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
      panelClass: ['large-snackbar'],
    });
    this.intakeCompleted.emit();
  }

  // ── Error dialog ────────────────────────────────────────────────────────────

  private showErr(title: string, details: string[]): void {
    this.errorDialogTitle = title;
    this.errorDialogDetails = details;
    this.showErrorDialog = true;
  }

  closeErrorDialog(): void {
    this.showErrorDialog = false;
    this.errorDialogTitle = '伺服器錯誤';
    this.errorDialogDetails = [];
  }

  // ── Misc ────────────────────────────────────────────────────────────────────

  resetState(): void {
    this.isProcessing = false;
    this.showScanner = false;
    this.scannedPatientId = null;
    this.periodResolver.reset();
    this.mealPhaseStatus = null;
    this.selectedMealType = null;
    this.closeErrorDialog();
  }
}
