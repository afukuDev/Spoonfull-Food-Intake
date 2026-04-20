import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import jsQR from 'jsqr';

@Injectable({ providedIn: 'root' })
export class ScannerService {
  private stream: MediaStream | null = null;
  private scanInterval: ReturnType<typeof setInterval> | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private qrResult$ = new Subject<string>();

  get isActive(): boolean { return !!this.stream; }

  // Returns observable that emits raw QR data strings
  start(videoEl: HTMLVideoElement): Observable<string> {
    this.videoEl = videoEl;
    this.qrResult$ = new Subject<string>();

    navigator.mediaDevices.getUserMedia({ video: true })
      .then(tempStream => {
        tempStream.getTracks().forEach(t => t.stop());
        return navigator.mediaDevices.enumerateDevices();
      })
      .then(devices => {
        const cameras = devices.filter(d => d.kind === 'videoinput');
        const selected =
          cameras.find(d => d.label.toLowerCase().includes('web cam 1080p')) ??
          cameras.find(d => d.label && !d.label.toLowerCase().includes('intel') && !d.label.toLowerCase().includes('realsense')) ??
          cameras.find(d => !!d.deviceId);

        if (selected?.deviceId) {
          return navigator.mediaDevices.getUserMedia({
            video: { deviceId: selected.deviceId, width: { ideal: 1280 }, height: { ideal: 720 } }
          });
        }
        return navigator.mediaDevices.getUserMedia({ video: true });
      })
      .then(stream => {
        this.stream = stream;
        videoEl.srcObject = stream;
        videoEl.play();
        this.startDetection(videoEl);
      })
      .catch(err => {
        console.error('Camera error:', err.name, err.message);
        alert(`Camera Error\nname: ${err.name}\nmessage: ${err.message}`);
        this.qrResult$.error(err);
      });

    return this.qrResult$.asObservable();
  }

  stop(): void {
    if (this.scanInterval !== null) clearInterval(this.scanInterval);
    if (this.videoEl?.srcObject) {
      (this.videoEl.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      this.videoEl.srcObject = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    this.videoEl = null;
  }

  private startDetection(videoEl: HTMLVideoElement): void {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    this.scanInterval = setInterval(() => {
      if (videoEl.readyState !== 4 || !ctx) return;
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      try {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code?.data) this.qrResult$.next(code.data);
      } catch (err) {
        console.error('QR detection error:', err);
      }
    }, 100);
  }
}
