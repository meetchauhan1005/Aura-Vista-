import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-verify-2fa',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="verify-2fa-page">
      <div class="verify-container">
        <div class="verify-card">
          <div class="icon-wrapper">
            <i class="fas fa-shield-alt"></i>
          </div>
          <h1>Two-Factor Authentication</h1>
          <p class="subtitle">Enter the 6-digit code sent to {{maskedEmail}}</p>

          <div class="otp-input-group">
            <input *ngFor="let digit of otpDigits; let i = index"
              type="text" maxlength="1" class="otp-digit"
              [(ngModel)]="otpDigits[i]"
              (input)="onOtpInput($event, i)"
              (keydown)="onKeyDown($event, i)"
              [attr.data-index]="i">
          </div>

          <div class="alert alert-error" *ngIf="errorMessage">
            <i class="fas fa-exclamation-circle"></i>
            {{errorMessage}}
          </div>

          <button class="btn-verify" (click)="verifyOTP()" [disabled]="loading || !isOtpComplete()">
            <i class="fas fa-spinner fa-spin" *ngIf="loading"></i>
            <i class="fas fa-check-circle" *ngIf="!loading"></i>
            {{loading ? 'Verifying...' : 'Verify & Continue'}}
          </button>

          <div class="resend-section">
            <p *ngIf="countdown > 0">Resend code in {{countdown}}s</p>
            <button *ngIf="countdown === 0" class="btn-link" (click)="resendOTP()">
              <i class="fas fa-redo"></i> Resend Code
            </button>
          </div>

          <button class="btn-back" (click)="goBack()">
            <i class="fas fa-arrow-left"></i> Back to Login
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .verify-2fa-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
    }

    .verify-container {
      width: 100%;
      max-width: 480px;
    }

    .verify-card {
      background: white;
      border-radius: 16px;
      padding: 48px 40px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      text-align: center;
    }

    .icon-wrapper {
      width: 80px;
      height: 80px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px;
    }

    .icon-wrapper i {
      font-size: 36px;
      color: white;
    }

    h1 {
      font-size: 28px;
      font-weight: 700;
      color: #1a202c;
      margin-bottom: 8px;
    }

    .subtitle {
      color: #718096;
      font-size: 15px;
      margin-bottom: 32px;
    }

    .otp-input-group {
      display: flex;
      gap: 12px;
      justify-content: center;
      margin-bottom: 24px;
    }

    .otp-digit {
      width: 56px;
      height: 64px;
      font-size: 28px;
      font-weight: 700;
      text-align: center;
      border: 2px solid #e2e8f0;
      border-radius: 12px;
      outline: none;
      transition: all 0.3s;
    }

    .otp-digit:focus {
      border-color: #667eea;
      box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
    }

    .alert {
      padding: 12px 16px;
      border-radius: 8px;
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
    }

    .alert-error {
      background: #fee;
      color: #c53030;
      border: 1px solid #fc8181;
    }

    .btn-verify {
      width: 100%;
      padding: 16px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 12px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.3s;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .btn-verify:hover:not(:disabled) {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(102, 126, 234, 0.4);
    }

    .btn-verify:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .resend-section {
      margin: 20px 0;
      color: #718096;
      font-size: 14px;
    }

    .btn-link {
      background: none;
      border: none;
      color: #667eea;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .btn-back {
      background: none;
      border: none;
      color: #718096;
      font-size: 14px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: 16px;
    }

    @media (max-width: 640px) {
      .verify-card {
        padding: 32px 24px;
      }
      .otp-digit {
        width: 48px;
        height: 56px;
        font-size: 24px;
      }
    }
  `]
})
export class Verify2FAComponent implements OnInit {
  otpDigits: string[] = ['', '', '', '', '', ''];
  loading = false;
  errorMessage = '';
  maskedEmail = '';
  userId = '';
  countdown = 60;
  private countdownInterval: any;

  constructor(
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      this.maskedEmail = params['email'] || '';
      this.userId = params['userId'] || '';
    });
    this.startCountdown();
  }

  ngOnDestroy() {
    if (this.countdownInterval) clearInterval(this.countdownInterval);
  }

  startCountdown() {
    this.countdown = 60;
    this.countdownInterval = setInterval(() => {
      this.countdown--;
      if (this.countdown <= 0) {
        clearInterval(this.countdownInterval);
      }
    }, 1000);
  }

  onOtpInput(event: any, index: number) {
    const value = event.target.value;
    if (value && index < 5) {
      const nextInput = document.querySelector(`input[data-index="${index + 1}"]`) as HTMLInputElement;
      nextInput?.focus();
    }
  }

  onKeyDown(event: KeyboardEvent, index: number) {
    if (event.key === 'Backspace' && !this.otpDigits[index] && index > 0) {
      const prevInput = document.querySelector(`input[data-index="${index - 1}"]`) as HTMLInputElement;
      prevInput?.focus();
    }
  }

  isOtpComplete(): boolean {
    return this.otpDigits.every(d => d.length === 1);
  }

  verifyOTP() {
    if (!this.isOtpComplete()) return;

    this.loading = true;
    this.errorMessage = '';
    const otp = this.otpDigits.join('');

    this.http.post(`${environment.apiUrl}/login/verify-2fa`, {
      userId: this.userId,
      otp
    }).subscribe({
      next: (response: any) => {
        localStorage.setItem('authToken', response.token);
        localStorage.setItem('userData', JSON.stringify(response.user));
        localStorage.setItem('userName', response.user.fullname);
        localStorage.setItem('userEmail', response.user.email);
        this.router.navigate(['/']);
      },
      error: (error) => {
        this.loading = false;
        this.errorMessage = error.error?.message || 'Invalid OTP. Please try again.';
        this.otpDigits = ['', '', '', '', '', ''];
        const firstInput = document.querySelector('input[data-index="0"]') as HTMLInputElement;
        firstInput?.focus();
      }
    });
  }

  resendOTP() {
    this.http.post(`${environment.apiUrl}/login`, {
      email: this.maskedEmail.replace(/\*+/, ''),
      resend2FA: true
    }).subscribe({
      next: () => {
        this.startCountdown();
        this.errorMessage = '';
      },
      error: () => {
        this.errorMessage = 'Failed to resend code. Please try again.';
      }
    });
  }

  goBack() {
    this.router.navigate(['/login']);
  }
}
