import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-pop-up',
  imports: [CommonModule],
  templateUrl: './pop-up.component.html',
  styleUrl: './pop-up.component.scss',
})
export class PopUpComponent implements OnChanges, OnDestroy {
  @Input() visible = false;
  @Output() confirmed = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();

  @ViewChild('previewVideo') videoRef?: ElementRef<HTMLVideoElement>;

  private stream: MediaStream | null = null;
  cameraError = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']) {
      if (this.visible) {
        setTimeout(() => this.startCamera(), 100);
      } else {
        this.stopCamera();
      }
    }
  }

  ngOnDestroy(): void {
    this.stopCamera();
  }

  private startCamera(): void {
    this.cameraError = false;
    navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 180 }, audio: false })
      .then(stream => {
        this.stream = stream;
        if (this.videoRef?.nativeElement) {
          this.videoRef.nativeElement.srcObject = stream;
        }
      })
      .catch(() => {
        this.cameraError = true;
      });
  }

  private stopCamera(): void {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
  }

  onConfirm(): void {
    this.stopCamera();
    this.confirmed.emit();
  }

  onCancel(): void {
    this.stopCamera();
    this.cancelled.emit();
  }
}
