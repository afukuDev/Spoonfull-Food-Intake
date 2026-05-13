import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { interval, Subscription } from 'rxjs';
import { startWith, switchMap } from 'rxjs/operators';
import { MenuBarComponent } from '../../../../shared/components/menu-bar/menu-bar.component';
import { DeviceService } from '../../../../core/services/device.service';
import { Device } from '../../../../core/models/device.model';

@Component({
  selector: 'app-device-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, MenuBarComponent],
  templateUrl: './device-detail.component.html',
  styleUrl: './device-detail.component.scss',
})
export class DeviceDetailComponent implements OnInit, OnDestroy {
  device: Device | null = null;
  loading = true;
  error = '';

  editing = false;
  editName = '';
  saving = false;
  saveError = '';

  collapsed: Record<string, boolean> = {
    identity: false,
    connection: false,
    timestamps: true,   // 時間記錄預設收合
  };

  toggle(section: string): void {
    this.collapsed[section] = !this.collapsed[section];
  }

  private pollSub?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private deviceService: DeviceService,
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.pollSub = interval(15000).pipe(
      startWith(0),
      switchMap(() => this.deviceService.getOne(id)),
    ).subscribe({
      next: (d) => { this.device = d; this.loading = false; },
      error: () => { this.error = '無法載入機台資訊'; this.loading = false; },
    });
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
  }

  // ── 編輯模式 ─────────────────────────────────────
  startEdit(): void {
    this.editName  = this.device?.display_name ?? '';
    this.saveError = '';
    this.editing   = true;
  }

  cancelEdit(): void {
    this.editing = false;
  }

  save(): void {
    if (!this.device) return;
    this.saving = true;
    this.deviceService.update(this.device.id, this.editName.trim()).subscribe({
      next: (d) => {
        this.device  = d;
        this.editing = false;
        this.saving  = false;
      },
      error: () => {
        this.saveError = '儲存失敗，請重試';
        this.saving    = false;
      },
    });
  }

  // ── 刪除 ─────────────────────────────────────────
  deleteDevice(): void {
    if (!this.device) return;
    if (!confirm(`確定要移除機台「${this.device.display_name || this.device.serial}」？`)) return;
    this.deviceService.delete(this.device.id).subscribe({
      next: () => this.router.navigate(['/devices']),
    });
  }

  back(): void {
    this.router.navigate(['/devices']);
  }

  // ── 顯示工具 ─────────────────────────────────────
  statusLabel(): string {
    if (!this.device) return '';
    if (this.device.status === 'pending') return '待審核';
    return this.device.is_online ? '上線中' : '離線';
  }

  statusClass(): string {
    if (!this.device) return '';
    if (this.device.status === 'pending') return 'pending';
    return this.device.is_online ? 'online' : 'offline';
  }

  lastSeenLabel(): string {
    if (!this.device?.last_seen) return '從未連線';
    if (this.device.is_online) return '上線中';
    const diff = Math.floor((Date.now() - new Date(this.device.last_seen).getTime()) / 1000);
    if (diff < 60) return `${diff} 秒前`;
    if (diff < 3600) return `${Math.floor(diff / 60)} 分鐘前`;
    return `${Math.floor(diff / 3600)} 小時前`;
  }

  formatDate(dt: string | null): string {
    if (!dt) return '—';
    return new Date(dt).toLocaleString('zh-TW', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    });
  }
}
