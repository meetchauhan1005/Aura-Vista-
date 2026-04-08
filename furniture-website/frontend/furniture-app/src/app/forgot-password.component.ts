import { Component, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { interval, Subscription } from 'rxjs';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.css'
})
export class ForgotPasswordComponent implements OnDestroy {
  // Steps: 1=Email, 2=OTP, 3=New Password
  currentStep = 1;

  // Step 1
  email = '';
  emailError = '';

  // Step 2
  otp = '';
  otpError = '';
  resendCooldown = 0;
  otpExpiry = 600; // 10 min in seconds
  private otpTimer?: Subscription;
  private resendTimer?: Subscription;

  // Step 3
  password = '';
  confirmPassword = '';
  passwordError = '';
  confirmPasswordError = '';
  showPassword = false;
  showConfirmPassword = false;
  strengthPercent = 0;
  strengthText = '';
  strengthClass = '';
  requirements = { length: false, upper: false, lower: false, number: false, special: false };

  // Shared
  loading = false;
  message = '';
  messageType: 'success' | 'error' | 'info' = 'info';

  currentSlide = 0;
  private slideTimer: any;

  fpSlides = [
    {
      image: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Secure Recovery', eyebrowIcon: 'fas fa-shield-alt',
      title: 'Your Account is Safe With Us',
      desc: 'Reset your password securely with a real-time OTP delivered straight to your inbox.',
      pills: [
        { icon: 'fas fa-lock', label: 'OTP Verified' },
        { icon: 'fas fa-clock', label: 'Expires in 10 min' },
        { icon: 'fas fa-user-shield', label: 'One-Time Use' }
      ],
      stats: [{ num: '256-bit', lbl: 'Encryption' }, { num: '<10s', lbl: 'OTP Delivery' }, { num: '100%', lbl: 'Secure' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Email Verification', eyebrowIcon: 'fas fa-envelope-open-text',
      title: 'Check Your Inbox',
      desc: 'We deliver a 6-digit code directly to your registered email address within seconds.',
      pills: [
        { icon: 'fas fa-paper-plane', label: 'Instant Delivery' },
        { icon: 'fas fa-search', label: 'Check Spam Too' },
        { icon: 'fas fa-redo', label: 'Resend Anytime' }
      ],
      stats: [{ num: '6-Digit', lbl: 'OTP Code' }, { num: '60s', lbl: 'Resend Timer' }, { num: 'Gmail', lbl: 'Supported' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Strong Password', eyebrowIcon: 'fas fa-key',
      title: 'Create a Password You Trust',
      desc: 'Use our real-time strength meter to build a password that keeps your account protected.',
      pills: [
        { icon: 'fas fa-tachometer-alt', label: 'Strength Meter' },
        { icon: 'fas fa-check-circle', label: 'Live Validation' },
        { icon: 'fas fa-fingerprint', label: 'bcrypt Encrypted' }
      ],
      stats: [{ num: '5', lbl: 'Requirements' }, { num: 'Real-time', lbl: 'Feedback' }, { num: 'bcrypt', lbl: 'Hashing' }]
    }
  ];

  private readonly API = environment.apiUrl;
  private readonly EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  private readonly SPECIAL = /[!@#$%^&*(),.?":{}|<>]/;

  constructor(private router: Router, private http: HttpClient, private cdr: ChangeDetectorRef) {
    this.startSlider();
  }

  startSlider() {
    this.slideTimer = setInterval(() => {
      this.currentSlide = (this.currentSlide + 1) % this.fpSlides.length;
    }, 4500);
  }

  goToSlide(i: number) {
    this.currentSlide = i;
    clearInterval(this.slideTimer);
    this.startSlider();
  }

  ngOnDestroy() {
    this.otpTimer?.unsubscribe();
    this.resendTimer?.unsubscribe();
  }

  // ── Step 1: Send OTP ──────────────────────────────────────────────────────
  validateEmail(): boolean {
    if (!this.email) { this.emailError = 'Email is required'; return false; }
    if (!this.EMAIL_RE.test(this.email)) { this.emailError = 'Enter a valid email address'; return false; }
    this.emailError = '';
    return true;
  }

  sendOtp(): void {
    if (!this.validateEmail()) return;
    this.loading = true;
    this.clearMessage();
    this.cdr.detectChanges();

    this.http.post(`${this.API}/forgot-password`, { email: this.email }).subscribe({
      next: () => {
        this.loading = false;
        this.currentStep = 2;
        this.startOtpTimer();
        this.startResendCooldown();
        this.showMessage('OTP sent to your email. Please check your inbox (and spam folder).', 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.showMessage(err.error?.message || 'Failed to send OTP. Please try again.', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  // ── Step 2: Verify OTP ────────────────────────────────────────────────────
  verifyOtp(): void {
    if (!this.otp || this.otp.length !== 6) {
      this.otpError = 'Please enter the 6-digit OTP';
      return;
    }
    this.otpError = '';
    this.loading = true;
    this.clearMessage();
    this.cdr.detectChanges();

    this.http.post(`${this.API}/verify-otp`, { email: this.email, otp: this.otp }).subscribe({
      next: () => {
        this.loading = false;
        this.otpTimer?.unsubscribe();
        this.currentStep = 3;
        this.showMessage('OTP verified! Please set your new password.', 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.otpError = err.error?.message || 'Invalid or expired OTP.';
        this.cdr.detectChanges();
      }
    });
  }

  resendOtp(): void {
    if (this.resendCooldown > 0) return;
    this.loading = true;
    this.clearMessage();
    this.cdr.detectChanges();

    this.http.post(`${this.API}/forgot-password`, { email: this.email }).subscribe({
      next: () => {
        this.loading = false;
        this.otp = '';
        this.otpError = '';
        this.otpExpiry = 600;
        this.startOtpTimer();
        this.startResendCooldown();
        this.showMessage('A new OTP has been sent to your email.', 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.showMessage(err.error?.message || 'Failed to resend OTP.', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  // ── Step 3: Reset Password ────────────────────────────────────────────────
  validatePassword(): void {
    this.requirements = {
      length: this.password.length >= 8,
      upper: /[A-Z]/.test(this.password),
      lower: /[a-z]/.test(this.password),
      number: /[0-9]/.test(this.password),
      special: this.SPECIAL.test(this.password)
    };
    const met = Object.values(this.requirements).filter(Boolean).length;
    this.strengthPercent = met * 20;
    if (met <= 2) { this.strengthText = 'Weak'; this.strengthClass = 'weak'; }
    else if (met === 3) { this.strengthText = 'Fair'; this.strengthClass = 'fair'; }
    else if (met === 4) { this.strengthText = 'Good'; this.strengthClass = 'good'; }
    else { this.strengthText = 'Strong'; this.strengthClass = 'strong'; }

    if (!this.password) { this.passwordError = 'Password is required'; return; }
    if (!this.requirements.length) { this.passwordError = 'At least 8 characters required'; return; }
    if (!this.requirements.upper) { this.passwordError = 'At least one uppercase letter required'; return; }
    if (!this.requirements.lower) { this.passwordError = 'At least one lowercase letter required'; return; }
    if (!this.requirements.number) { this.passwordError = 'At least one number required'; return; }
    if (!this.requirements.special) { this.passwordError = 'At least one special character required'; return; }
    this.passwordError = '';
    if (this.confirmPassword) this.validateConfirm();
  }

  validateConfirm(): void {
    this.confirmPasswordError = this.password !== this.confirmPassword ? 'Passwords do not match' : '';
  }

  isPasswordValid(): boolean {
    return Object.values(this.requirements).every(Boolean) && !this.passwordError;
  }

  resetPassword(): void {
    this.validatePassword();
    this.validateConfirm();
    if (this.passwordError || this.confirmPasswordError || !this.isPasswordValid()) return;

    this.loading = true;
    this.clearMessage();
    this.cdr.detectChanges();

    this.http.post(`${this.API}/reset-password`, {
      email: this.email,
      otp: this.otp,
      password: this.password,
      confirmPassword: this.confirmPassword
    }).subscribe({
      next: () => {
        this.loading = false;
        this.showMessage('Password successfully updated! Redirecting to login...', 'success');
        this.cdr.detectChanges();
        setTimeout(() => this.router.navigate(['/login']), 2500);
      },
      error: (err) => {
        this.loading = false;
        this.showMessage(err.error?.message || 'Failed to reset password. Please try again.', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  // ── Timers ────────────────────────────────────────────────────────────────
  private startOtpTimer(): void {
    this.otpTimer?.unsubscribe();
    this.otpExpiry = 600;
    this.otpTimer = interval(1000).subscribe(() => {
      this.otpExpiry--;
      if (this.otpExpiry <= 0) {
        this.otpTimer?.unsubscribe();
        this.showMessage('OTP has expired. Please request a new one.', 'error');
      }
      this.cdr.detectChanges();
    });
  }

  private startResendCooldown(): void {
    this.resendCooldown = 60;
    this.resendTimer?.unsubscribe();
    this.resendTimer = interval(1000).subscribe(() => {
      this.resendCooldown--;
      if (this.resendCooldown <= 0) this.resendTimer?.unsubscribe();
      this.cdr.detectChanges();
    });
  }

  formatTime(s: number): string {
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  private showMessage(msg: string, type: 'success' | 'error' | 'info'): void {
    this.message = msg;
    this.messageType = type;
    this.cdr.detectChanges();
  }

  private clearMessage(): void { this.message = ''; }

  goToLogin(): void { this.router.navigate(['/login']); }

  // Navbar stubs
  onSearch(_: string) {}
  openCart() {}
  openWishlist() {}
  openNotifications() {}
  onNewsletterSubscribe(_: string) {}
}
