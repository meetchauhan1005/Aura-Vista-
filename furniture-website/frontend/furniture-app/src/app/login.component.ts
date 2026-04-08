import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { SubscriptionService } from './subscription.service';
import { LogoutService } from './logout.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit, OnDestroy {
  loginForm: FormGroup;
  showPassword = false;
  success = '';
  error = '';
  loading = false;
  get loadingLocal() { return this.loading; }
  loginSuccess = false;

  // Email verification
  needsVerification = false;
  unverifiedEmail = '';
  resendLoading = false;
  resendSuccess = false;
  resendCooldown = 0;
  private cooldownInterval: any;

  // 2FA
  twoFAStep = false;
  twoFAOtp = '';
  twoFALoading = false;
  twoFAError = '';
  twoFAMaskedEmail = '';
  twoFAUserId = '';
  twoFAIsNewDevice = false;
  twoFATrustDevice = false;
  twoFAResendCooldown = 0;
  private twoFACooldownInterval: any;

  // Slider
  currentSlide = 0;
  private slideTimer: any;

  loginSlides = [
    {
      image: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Premium Collection', eyebrowIcon: 'fas fa-star',
      title: 'Design a Home That Inspires',
      desc: 'Discover handcrafted furniture that blends comfort, craftsmanship, and modern living.',
      pills: [
        { icon: 'fas fa-seedling', label: 'Sustainable Materials' },
        { icon: 'fas fa-shield-alt', label: '5-Year Warranty' },
        { icon: 'fas fa-shipping-fast', label: 'Free Delivery' }
      ],
      stats: [{ num: '15K+', lbl: 'Happy Homes' }, { num: '650+', lbl: 'Designs' }, { num: '4.8★', lbl: 'Rating' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Expert Craftsmanship', eyebrowIcon: 'fas fa-tools',
      title: 'Every Piece Tells a Story',
      desc: 'Skilled artisans bring decades of experience to every joint, finish, and fabric choice.',
      pills: [
        { icon: 'fas fa-award', label: 'Award-Winning Design' },
        { icon: 'fas fa-leaf', label: 'Eco-Friendly Wood' },
        { icon: 'fas fa-palette', label: 'Custom Finishes' }
      ],
      stats: [{ num: '25+', lbl: 'Years Experience' }, { num: '200+', lbl: 'Artisans' }, { num: '98%', lbl: 'Satisfaction' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1616594039964-ae9021a400a0?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Transform Your Space', eyebrowIcon: 'fas fa-magic',
      title: 'Your Vision, Our Craft',
      desc: 'From statement sofas to serene bedroom sets — every piece is made to elevate your space.',
      pills: [
        { icon: 'fas fa-ruler-combined', label: 'Custom Dimensions' },
        { icon: 'fas fa-tools', label: 'Pro Installation' },
        { icon: 'fas fa-headset', label: '24/7 Support' }
      ],
      stats: [{ num: '30-Day', lbl: 'Easy Returns' }, { num: '100%', lbl: 'Secure Pay' }, { num: '48hr', lbl: 'Delivery' }]
    }
  ];

  private get deviceId(): string {
    let id = localStorage.getItem('deviceId');
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now();
      localStorage.setItem('deviceId', id);
    }
    return id;
  }

  private get deviceInfo() {
    const ua = navigator.userAgent;
    const browser = /Edg/.test(ua) ? 'Edge' : /Chrome/.test(ua) ? 'Chrome' : /Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'Unknown';
    const os = /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
    return { deviceId: this.deviceId, deviceName: `${browser} on ${os}`, browser, os };
  }

  constructor(
    private fb: FormBuilder,
    public router: Router,
    private route: ActivatedRoute,
    private authService: AuthService,
    private googleAuth: GoogleAuthService,
    private subService: SubscriptionService,
    private logoutService: LogoutService,
    private cdr: ChangeDetectorRef
  ) {
    this.loginForm = this.fb.group({
      email:    ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
  }

  ngOnInit() {
    window.scrollTo(0, 0);
    this.startSlider();

    // If already logged in, redirect away from login page
    if (this.authService.isLoggedIn()) {
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
      this.router.navigateByUrl(returnUrl);
      return;
    }

    this.route.queryParams.subscribe(params => {
      if (params['error']) {
        this.error = decodeURIComponent(params['error']);
        this.cdr.markForCheck();
      }
      if (params['google2fa'] === '1') {
        const pending = sessionStorage.getItem('google_pending_2fa');
        if (pending) {
          try {
            const state = JSON.parse(pending);
            this.twoFAStep        = true;
            this.twoFAUserId      = state.userId;
            this.twoFAMaskedEmail = state.maskedEmail;
            this.twoFAIsNewDevice = state.isNewDevice || false;
            this.twoFATrustDevice = false;
            this.twoFAOtp         = '';
            this.twoFAError       = '';
            this.cdr.markForCheck();
          } catch {}
        }
      }
    });
  }

  ngOnDestroy() {
    clearInterval(this.slideTimer);
    clearInterval(this.cooldownInterval);
    clearInterval(this.twoFACooldownInterval);
  }

  startSlider() {
    this.slideTimer = setInterval(() => {
      this.currentSlide = (this.currentSlide + 1) % this.loginSlides.length;
      this.cdr.markForCheck();
    }, 4500);
  }

  goToSlide(i: number) {
    this.currentSlide = i;
    clearInterval(this.slideTimer);
    this.startSlider();
  }

  onInputChange() {
    this.needsVerification = false;
    this.unverifiedEmail   = '';
    this.resendSuccess     = false;
    this.error             = '';
    this.success           = '';
  }

  togglePassword() { this.showPassword = !this.showPassword; }

  // ── Main submit ───────────────────────────────────────────────
  async onSubmit(): Promise<void> {
    if (this.loginForm.invalid) { this.loginForm.markAllAsTouched(); return; }
    if (this.loading) return;

    this.loading           = true;
    this.error             = '';
    this.success           = '';
    this.needsVerification = false;
    this.cdr.markForCheck();

    const { email, password } = this.loginForm.value;
    const isAdminPage = this.router.url.startsWith('/admin');

    // ── Admin login — try if on admin route ──
    if (isAdminPage) {
      await this.tryAdminLogin(email, password);
      return;
    }

    // ── Always try admin login first from user login page ──
    const adminAttempted = await this.tryAdminLoginFromUserPage(email, password);
    if (adminAttempted) return;

    // ── Normal user login ──────────────────────────────────────
    await this.tryUserLogin(email, password);
  }

  private async tryAdminLogin(email: string, password: string): Promise<void> {
    try {
      const res  = await fetch(`${environment.apiUrl}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (res.ok && data.token) {
        localStorage.setItem('adminToken', data.token);
        localStorage.setItem('adminUser',  JSON.stringify(data.admin));
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/admin/dashboard';
        this.router.navigateByUrl(returnUrl);
      } else {
        this.error = data.message || 'Invalid admin credentials.';
      }
    } catch {
      this.error = 'Cannot reach server. Please check your connection.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  private async tryAdminLoginFromUserPage(email: string, password: string): Promise<boolean> {
    try {
      const res  = await fetch(`${environment.apiUrl}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok && data.token) {
        localStorage.setItem('adminToken', data.token);
        localStorage.setItem('adminUser',  JSON.stringify(data.admin));
        this.loading = false;
        this.cdr.markForCheck();
        this.router.navigateByUrl('/admin/dashboard');
        return true;
      }
      // Not admin credentials — fall through to user login silently
      return false;
    } catch {
      // Server unreachable — fall through to user login to show proper error
      return false;
    }
  }

  private async tryUserLogin(email: string, password: string): Promise<void> {
    try {
      const res  = await fetch(`${environment.apiUrl}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, ...this.deviceInfo })
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.requiresVerification) {
          this.needsVerification = true;
          this.unverifiedEmail   = email;
        }
        this.error = data.message || 'Invalid email or password.';
        this.loading = false;
        this.cdr.markForCheck();
        return;
      }

      if (data.requires2FA) {
        this.twoFAStep        = true;
        this.twoFAUserId      = data.userId;
        this.twoFAMaskedEmail = data.maskedEmail;
        this.twoFAIsNewDevice = data.isNewDevice || false;
        this.twoFATrustDevice = false;
        this.twoFAOtp         = '';
        this.twoFAError       = '';
        this.loading          = false;
        this.cdr.markForCheck();
        return;
      }

      if (data.token && data.user) {
        this.loading = false;
        this.cdr.markForCheck();
        await this.completeLogin(data);
      } else {
        this.error   = data.message || 'Login failed. Please try again.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    } catch {
      this.error   = 'Login failed. Please check if the server is running.';
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  // ── Complete login: store → emit → navigate → background sync ─
  private async completeLogin(data: any): Promise<void> {
    const userId = data.user?.id || data.user?._id || '';
    if (!userId) {
      this.error = 'Login error: user ID missing. Please try again.';
      this.cdr.markForCheck();
      return;
    }

    // 1. Store token + user data synchronously
    localStorage.setItem('authToken',      data.token);
    localStorage.setItem('isLoggedIn',     'true');
    localStorage.setItem('userId',         userId);
    localStorage.setItem('userEmail',      data.user.email      || '');
    localStorage.setItem('userName',       data.user.fullname   || '');
    localStorage.setItem('userPhone',      data.user.phoneno    || '');
    localStorage.setItem('userDateOfBirth',data.user.dateOfBirth|| '');
    localStorage.setItem('userAddress',    data.user.address    || '');
    localStorage.setItem('userData', JSON.stringify({ ...data.user, id: userId }));

    // 2. Update BehaviorSubject so navbar reflects login immediately
    this.authService.setCurrentUser({
      id:           userId,
      email:        data.user.email    || '',
      fullname:     data.user.fullname || '',
      profileImage: data.user.profileImage || ''
    });

    // 3. Show inline success banner then navigate after delay
    this.loginSuccess = true;
    this.cdr.markForCheck();
    const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
    setTimeout(() => this.router.navigateByUrl(returnUrl), 1600);

    // 4. Background: subscription status + full profile (non-blocking)
    this.subService.getStatus(userId).subscribe({ error: () => {} });
    this.syncProfileInBackground(userId, data.user);
  }

  private async syncProfileInBackground(userId: string, loginUser: any): Promise<void> {
    try {
      const res = await fetch(`${environment.apiUrl}/profile/${userId}`);
      if (!res.ok) return;
      const profile = await res.json();

      const finalImage = this.authService.normalizeImageUrl(
        profile.profileImage?.trim() || loginUser.profileImage || ''
      );
      if (profile.phoneno)     localStorage.setItem('userPhone',       profile.phoneno);
      if (profile.dateOfBirth) localStorage.setItem('userDateOfBirth', profile.dateOfBirth.split('T')[0]);
      if (profile.address)     localStorage.setItem('userAddress',     profile.address);

      this.authService.setCurrentUser({
        id:           userId,
        email:        loginUser.email    || '',
        fullname:     loginUser.fullname || '',
        profileImage: finalImage
      });
    } catch {}
  }

  // ── 2FA ───────────────────────────────────────────────────────
  async verify2FAOTP(): Promise<void> {
    if (!this.twoFAOtp.trim() || this.twoFAOtp.length < 6) return;
    this.twoFALoading = true;
    this.twoFAError   = '';
    this.cdr.markForCheck();

    try {
      const res  = await fetch(`${environment.apiUrl}/login/verify-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId:      this.twoFAUserId,
          otp:         this.twoFAOtp,
          trustDevice: this.twoFATrustDevice,
          ...this.deviceInfo
        })
      });
      const data = await res.json();

      if (!res.ok) {
        this.twoFAError   = data.message || 'Invalid OTP.';
        this.twoFALoading = false;
        this.cdr.markForCheck();
        return;
      }

      this.twoFALoading = false;
      this.twoFAStep    = false;
      this.cdr.markForCheck();

      const pendingGoogle = sessionStorage.getItem('google_pending_2fa');
      if (pendingGoogle) {
        sessionStorage.removeItem('google_pending_2fa');
        const state = JSON.parse(pendingGoogle);
        await this.googleAuth.completeGoogleLogin(state.user);
      } else {
        await this.completeLogin(data);
      }
    } catch {
      this.twoFAError   = 'Verification failed. Please try again.';
      this.twoFALoading = false;
      this.cdr.markForCheck();
    }
  }

  async resend2FAOTP(): Promise<void> {
    if (this.twoFAResendCooldown > 0 || this.twoFALoading) return;
    this.twoFALoading = true;
    this.twoFAError   = '';
    this.cdr.markForCheck();

    try {
      const pendingGoogle = sessionStorage.getItem('google_pending_2fa');
      let triggered = false;

      if (pendingGoogle) {
        const state = JSON.parse(pendingGoogle);
        const res   = await fetch(`${environment.apiUrl}/login/check-2fa`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: state.user.email, deviceId: this.deviceInfo.deviceId })
        });
        triggered = (await res.json()).requires2FA;
      } else {
        const res  = await fetch(`${environment.apiUrl}/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...this.loginForm.value, ...this.deviceInfo })
        });
        triggered = (await res.json()).requires2FA;
      }

      if (triggered) {
        this.twoFAResendCooldown = 60;
        this.twoFACooldownInterval = setInterval(() => {
          this.twoFAResendCooldown--;
          if (this.twoFAResendCooldown <= 0) clearInterval(this.twoFACooldownInterval);
          this.cdr.markForCheck();
        }, 1000);
      }
    } catch {
      this.twoFAError = 'Failed to resend OTP. Please try again.';
    } finally {
      this.twoFALoading = false;
      this.cdr.markForCheck();
    }
  }

  cancel2FA(): void {
    this.twoFAStep        = false;
    this.twoFAOtp         = '';
    this.twoFAError       = '';
    this.twoFAUserId      = '';
    this.twoFAIsNewDevice = false;
    this.twoFATrustDevice = false;
    clearInterval(this.twoFACooldownInterval);
    this.twoFAResendCooldown = 0;
  }

  // ── Resend verification email ─────────────────────────────────
  async resendVerification(): Promise<void> {
    if (this.resendCooldown > 0 || this.resendLoading) return;
    this.resendLoading = true;
    this.resendSuccess = false;
    try {
      await fetch(`${environment.apiUrl}/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.unverifiedEmail })
      });
      this.resendSuccess  = true;
      this.resendCooldown = 60;
      this.cooldownInterval = setInterval(() => {
        this.resendCooldown--;
        if (this.resendCooldown <= 0) clearInterval(this.cooldownInterval);
        this.cdr.markForCheck();
      }, 1000);
    } catch {
      this.error = 'Failed to resend. Please try again.';
    } finally {
      this.resendLoading = false;
      this.cdr.markForCheck();
    }
  }

  // ── Google login ──────────────────────────────────────────────
  handleGoogleLogin() { this.googleAuth.signInWithGoogle(); }

  // ── Helpers ───────────────────────────────────────────────────
  getFieldError(fieldName: string): string {
    const field = this.loginForm.get(fieldName);
    if (field?.errors && field.touched) {
      if (field.errors['required']) return `${fieldName.charAt(0).toUpperCase() + fieldName.slice(1)} is required`;
      if (field.errors['email'])    return 'Please enter a valid email address';
    }
    return '';
  }

  goBack()              { this.router.navigate(['/']); }
  navigateToHome()      { this.router.navigate(['/']); }
  navigateToProducts()  { this.router.navigate(['/products']); }
  goToLogin()           {}
  openCart()            {}
  openWishlist()        {}
  openNotifications()   {}
  onNewsletterSubscribe(_email: string) {}
}
