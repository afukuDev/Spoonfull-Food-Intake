import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MenuBarComponent } from '../../../../shared/components/menu-bar/menu-bar.component';
import { DeviceService } from '../../../../core/services/device.service';
import { Device } from '../../../../core/models/device.model';

@Component({
  selector: 'app-device-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule, MenuBarComponent],
  templateUrl: './device-wizard.component.html',
  styleUrl: './device-wizard.component.scss',
})
export class DeviceWizardComponent implements OnInit {
  step = 1;
  totalSteps = 3;

  // 從 device-list 傳入（審核待審核機台）或空白（手動）
  incomingDevice: Device | null = null;

  // Step 1 — 硬體資訊（唯讀確認）
  serial     = '';
  hostname   = '';
  ip         = '';

  // Step 2 — 指派資訊
  deviceId    = '';
  displayName = '';
  deviceIdError = '';

  // Step 3 — 完成
  saving = false;
  saveError = '';
  result: Device | null = null;

  constructor(private deviceService: DeviceService, private router: Router) {}

  ngOnInit(): void {
    const nav = history.state as { device?: Device };
    if (nav?.device) {
      this.incomingDevice = nav.device;
      this.serial     = nav.device.serial;
      this.hostname   = nav.device.hostname;
      this.ip         = nav.device.tailscale_ip ?? '';
    }
  }

  // ── 步驟控制 ─────────────────────────────────────
  next(): void {
    if (this.step === 1 && !this.validateStep1()) return;
    if (this.step === 2 && !this.validateStep2()) return;
    if (this.step === 2) { this.submit(); return; }
    this.step++;
  }

  back(): void {
    if (this.step > 1) this.step--;
  }

  // ── 驗證 ─────────────────────────────────────────
  validateStep1(): boolean {
    // 新機台必須有序號
    return !!this.incomingDevice || !!this.serial.trim();
  }

  validateStep2(): boolean {
    const id = this.deviceId.trim();
    if (!id) { this.deviceIdError = '機台代號不能為空'; return false; }
    if (!/^[a-z0-9_-]+$/.test(id)) {
      this.deviceIdError = '只能使用小寫英數字、底線、連字號';
      return false;
    }
    this.deviceIdError = '';
    return true;
  }

  // ── 送出 ─────────────────────────────────────────
  submit(): void {
    if (!this.incomingDevice) {
      // 若無 pending device，直接跳到完成說明手動流程
      this.step = 3;
      return;
    }
    this.saving = true;
    this.deviceService.approve(
      this.incomingDevice.id,
      this.deviceId.trim(),
      this.displayName.trim() || this.hostname,
    ).subscribe({
      next: (device) => {
        this.result = device;
        this.saving = false;
        this.step = 3;
      },
      error: (err) => {
        this.saveError = err.error?.error || '指派失敗，請確認代號是否重複';
        this.saving = false;
      },
    });
  }

  // ── 完成 ─────────────────────────────────────────
  finish(): void {
    this.router.navigate(['/devices']);
  }

  backToList(): void {
    this.router.navigate(['/devices']);
  }
}
