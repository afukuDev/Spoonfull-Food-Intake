import { Component, ElementRef, Input, ViewChild, AfterViewInit, input } from '@angular/core';
import QRCode from 'qrcode';
import { AppConfigService } from '../../../../core/services/app-config.service';

@Component({
  selector: 'app-qr-test',
  templateUrl: './qr-test.component.html',
  styleUrls: ['./qr-test.component.scss']
})
export class QrTestComponent implements AfterViewInit {
  @Input() patientId: number = 1;

  constructor(private appConfig: AppConfigService) {}
  @Input() type: 'Details' | 'Intake' | 'Before' | 'After' | 'PatientID' = 'Details'; 
  @Input() qrSize: number = 100;
  @ViewChild('qrCanvas') qrCanvas!: ElementRef<HTMLCanvasElement>;

  ngAfterViewInit() {
    let qrData: string;
  
  if (this.type === 'PatientID') {
    // Just the patient ID
    qrData = this.patientId.toString();
  } else {
    const detailsUrl = `${this.appConfig.frontendBaseUrl}/patient-info/${this.patientId}`;
    const intakeUrl = `${this.appConfig.apiBaseUrl}/api/patients/${this.patientId}/recommended-intake/`;
    const captureBeforeUrl = `${this.appConfig.apiBaseUrl}/api/segment/before`;
    const captureAfterUrl = `${this.appConfig.apiBaseUrl}/api/segment/after`;
    
    qrData = this.type === 'Intake' ? intakeUrl : 
             this.type === 'Before' ? captureBeforeUrl : 
             this.type === 'After' ? captureAfterUrl : 
             detailsUrl;
  }

  QRCode.toCanvas(this.qrCanvas.nativeElement, qrData, {
    width: this.qrSize,
    margin: 2
  }, (error: any) => {
    if (error) console.error('QR generation error:', error);
  });

    // const ws = new WebSocket("wss://mr7661km-8000.asse.devtunnels.ms/ws/test/"); 
    // //"ws://192.168.0.100:8000/ws/test/" this only works if angular endpoint is currently running on http 
    // //change 192.168.0.100:8000 to <ip address>:<port> of LLM server 
    // //if angular runs on https like utilizing port forwarded endpoint, use wss 
    // //e.g. "wss://mr7661km-8000.asse.devtunnels.ms/ws/test/" -> this worked on both 
  
    // ws.onopen = () => console.log("WS CONNECTED");
    // ws.onerror = (error) => console.error("WS ERROR:", error);
    // ws.onmessage = (msg) => console.log("WS MESSAGE:", msg.data);
  
    // ws.onclose = () => console.log("WS CLOSED");

  }
}
