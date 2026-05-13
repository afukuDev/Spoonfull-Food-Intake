import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { interval, Subscription } from 'rxjs';
import { switchMap, startWith } from 'rxjs/operators';
import { MenuBarComponent } from '../../../../shared/components/menu-bar/menu-bar.component';
import { DeviceService } from '../../../../core/services/device.service';
import { Device } from '../../../../core/models/device.model';

@Component({
  selector: 'app-device-list',
  standalone: true,
  imports: [CommonModule, MenuBarComponent],
  templateUrl: './device-list.component.html',
  styleUrl: './device-list.component.scss',
})
export class DeviceListComponent implements OnInit, OnDestroy {
  devices: Device[] = [];
  loading = true;
  error = '';
  deletingId: number | null = null;

  private pollSub?: Subscription;

  constructor(private deviceService: DeviceService, private router: Router) {}

  ngOnInit(): void {
    // 每 30 秒自動刷新
    this.pollSub = interval(30000).pipe(
      startWith(0),
      switchMap(() => this.deviceService.list()),
    ).subscribe({
      next: (data) => { this.devices = data; this.loading = false; },
      error: (e) => { this.error = '無法載入機台清單'; this.loading = false; },
    });
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
  }

  get pendingDevices(): Device[] {
    return this.devices.filter(d => d.status === 'pending');
  }

  get activeDevices(): Device[] {
    return this.devices.filter(d => d.status !== 'pending');
  }

  goToDetail(device: Device): void {
    this.router.navigate(['/devices', device.id]);
  }

  goToWizard(): void {
    this.router.navigate(['/devices/register']);
  }

  goToWizardForDevice(device: Device): void {
    this.router.navigate(['/devices/register'], { state: { device } });
  }

  async deleteDevice(device: Device): Promise<void> {
    if (!confirm(`確定要移除機台「${device.display_name || device.serial}」？`)) return;
    this.deletingId = device.id;
    this.deviceService.delete(device.id).subscribe({
      next: () => {
        this.devices = this.devices.filter(d => d.id !== device.id);
        this.deletingId = null;
      },
      error: () => { this.deletingId = null; },
    });
  }

  statusLabel(d: Device): string {
    if (d.status === 'pending') return '待審核';
    if (d.is_online) return '上線中';
    return '離線';
  }

  statusClass(d: Device): string {
    if (d.status === 'pending') return 'status-pending';
    if (d.is_online) return 'status-online';
    return 'status-offline';
  }

  lastSeenLabel(d: Device): string {
    if (!d.last_seen) return '從未連線';
    const diff = Math.floor((Date.now() - new Date(d.last_seen).getTime()) / 1000);
    if (diff < 60) return `${diff} 秒前`;
    if (diff < 3600) return `${Math.floor(diff / 60)} 分鐘前`;
    return `${Math.floor(diff / 3600)} 小時前`;
  }
}
