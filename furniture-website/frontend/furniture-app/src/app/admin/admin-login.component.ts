import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="login-container">
      <div class="login-content">

        <!-- Left — Slider -->
        <div class="login-left-section">
          <div class="av-slider">
            <div class="av-slide" *ngFor="let slide of slides; let i = index"
                 [class.active]="i === currentSlide"
                 [style.background-image]="'url(' + slide.image + ')'">
              <div class="av-slide-scrim"></div>
              <div class="av-slide-body">
                <span class="av-slide-eyebrow">
                  <i [class]="slide.eyebrowIcon"></i> {{ slide.eyebrow }}
                </span>
                <h2 class="av-slide-title">{{ slide.title }}</h2>
                <p class="av-slide-desc">{{ slide.desc }}</p>
                <div class="av-slide-pills">
                  <span class="av-pill" *ngFor="let pill of slide.pills">
                    <i [class]="pill.icon"></i> {{ pill.label }}
                  </span>
                </div>
                <div class="av-slide-stats">
                  <div class="av-stat" *ngFor="let stat of slide.stats">
                    <span class="av-stat-num">{{ stat.num }}</span>
                    <span class="av-stat-lbl">{{ stat.lbl }}</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="av-slider-nav">
              <button class="av-dot" *ngFor="let slide of slides; let i = index"
                      [class.active]="i === currentSlide"
                      (click)="goToSlide(i)">
                <span class="av-dot-progress" *ngIf="i === currentSlide"></span>
              </button>
            </div>
          </div>
        </div>

        <!-- Right — Form -->
        <div class="login-right-section">
          <div class="form-container">
            <div class="login-header">
              <div class="admin-badge"><i class="fas fa-shield-alt"></i></div>
              <h2 class="form-title">Admin Panel</h2>
              <p class="form-subtitle">Sign in with your admin credentials</p>
            </div>

            <!-- Success toast -->
            <div *ngIf="loginSuccess" class="login-success-toast">
              <div class="toast-icon"><i class="fas fa-check-circle"></i></div>
              <div class="toast-text">
                <span class="toast-title">Login Successful!</span>
                <span class="toast-sub">Redirecting to dashboard…</span>
              </div>
              <div class="toast-progress"></div>
            </div>

            <!-- Error -->
            <div *ngIf="error" class="alert alert-danger">
              <span class="alert-icon">⚠️</span>{{ error }}
            </div>

            <form [formGroup]="form" (ngSubmit)="submit()" class="login-form">
              <div class="form-group">
                <div class="input-container">
                  <input type="email" formControlName="email" class="form-input"
                         placeholder="Enter admin email" autocomplete="username"/>
                </div>
              </div>
              <div class="form-group">
                <div class="input-container">
                  <input [type]="showPw ? 'text' : 'password'" formControlName="password"
                         class="form-input" placeholder="Enter password" autocomplete="current-password"/>
                  <i [class]="showPw ? 'fas fa-eye-slash' : 'fas fa-eye'"
                     class="password-toggle" (click)="showPw=!showPw"></i>
                </div>
              </div>
              <div class="btn-container">
                <button type="submit" class="login-btn" [disabled]="loading">
                  <span *ngIf="loading" class="spinner-xs"></span>
                  {{ loading ? 'Signing in…' : 'Sign In' }}
                </button>
              </div>
            </form>
          </div>
        </div>

      </div>
    </div>
  `,
  styles: [`
    /* ── Layout (mirrors login.component.css) ── */
    .login-container { min-height:100vh; display:flex; }
    .login-content   { display:flex; width:100%; min-height:100vh; }

    .login-left-section  { flex:1; position:relative; overflow:hidden; }
    .login-right-section {
      flex:1; background:#faf8f5;
      display:flex; align-items:center; justify-content:center; padding:3rem 2rem;
    }

    /* ── Slider ── */
    .av-slider { position:relative; width:100%; height:100%; overflow:hidden; background:#1a1208; }
    .av-slide {
      position:absolute; inset:0;
      background-size:cover; background-position:center;
      opacity:0; transition:opacity .9s ease, transform .9s ease; transform:scale(1.04);
    }
    .av-slide.active { opacity:1; transform:scale(1); z-index:1; }
    .av-slide-scrim {
      position:absolute; inset:0;
      background:linear-gradient(to top,rgba(10,7,3,.92) 0%,rgba(10,7,3,.45) 45%,rgba(10,7,3,.15) 100%);
    }
    .av-slide-body {
      position:absolute; bottom:0; left:0; right:0; padding:3rem 3.5rem; z-index:2;
      animation:avSlideUp .65s ease both;
    }
    @keyframes avSlideUp { from{opacity:0;transform:translateY(28px)} to{opacity:1;transform:translateY(0)} }

    .av-slide-eyebrow {
      display:inline-flex; align-items:center; gap:.5rem;
      font-size:.68rem; font-weight:700; letter-spacing:.22em; text-transform:uppercase;
      color:#c9a84c; margin-bottom:1rem;
      background:rgba(201,168,76,.12); border:1px solid rgba(201,168,76,.25);
      padding:.3rem .85rem; border-radius:999px;
    }
    .av-slide-title {
      font-size:clamp(2rem,3.5vw,3rem); font-weight:400; color:#fff;
      line-height:1.15; letter-spacing:-.02em; margin-bottom:.85rem;
      text-shadow:0 2px 24px rgba(0,0,0,.4);
    }
    .av-slide-desc { font-size:.95rem; color:rgba(255,255,255,.72); line-height:1.7; margin-bottom:1.4rem; max-width:420px; }
    .av-slide-pills { display:flex; flex-wrap:wrap; gap:.5rem; margin-bottom:1.75rem; }
    .av-pill {
      display:inline-flex; align-items:center; gap:.4rem; padding:.35rem .85rem;
      background:rgba(255,255,255,.1); border:1px solid rgba(255,255,255,.18);
      border-radius:999px; font-size:.72rem; font-weight:600; color:rgba(255,255,255,.9);
      backdrop-filter:blur(6px);
    }
    .av-pill i { color:#c9a84c; font-size:.7rem; }
    .av-slide-stats { display:flex; gap:2rem; padding-top:1.25rem; border-top:1px solid rgba(255,255,255,.12); }
    .av-stat { display:flex; flex-direction:column; gap:.15rem; }
    .av-stat-num { font-size:1.5rem; font-weight:600; color:#fff; line-height:1; }
    .av-stat-lbl { font-size:.65rem; font-weight:600; letter-spacing:.12em; text-transform:uppercase; color:rgba(255,255,255,.45); }

    .av-slider-nav { position:absolute; bottom:1.75rem; right:3.5rem; display:flex; gap:.5rem; z-index:3; }
    .av-dot {
      position:relative; width:28px; height:4px; border-radius:999px;
      background:rgba(255,255,255,.25); border:none; cursor:pointer; overflow:hidden; padding:0;
    }
    .av-dot.active { background:rgba(255,255,255,.35); }
    .av-dot-progress {
      position:absolute; top:0; left:0; height:100%; background:#c9a84c;
      border-radius:999px; animation:dotProgress 4.5s linear forwards;
    }
    @keyframes dotProgress { from{width:0%} to{width:100%} }

    /* ── Form card ── */
    .form-container {
      background:#fff; border-radius:16px; padding:3rem 3.5rem;
      width:100%; max-width:460px;
      box-shadow:0 20px 60px rgba(0,0,0,.12); border:1px solid #ede8e0;
    }
    .login-header { text-align:center; margin-bottom:2rem; }
    .admin-badge {
      width:56px; height:56px; margin:0 auto 1rem;
      background:linear-gradient(135deg,#8B5E3C,#5C3D2E);
      border-radius:50%; display:flex; align-items:center; justify-content:center;
      font-size:1.4rem; color:#fff; box-shadow:0 8px 24px rgba(139,94,60,.3);
    }
    .form-title { font-size:2.2rem; font-weight:500; color:#1a1208; margin-bottom:.4rem; }
    .form-subtitle { font-size:.9rem; color:#888; }

    /* ── Alerts ── */
    .alert {
      display:flex; align-items:center; gap:.75rem; padding:.9rem 1.1rem;
      border-radius:8px; margin-bottom:1.25rem; font-size:.875rem; font-weight:500;
      animation:slideDown .35s ease;
    }
    .alert-danger { background:#FEF2F2; color:#B91C1C; border:1px solid #FECACA; }
    @keyframes slideDown { from{opacity:0;transform:translateY(-8px)} to{opacity:1;transform:translateY(0)} }

    /* ── Form ── */
    .login-form { display:flex; flex-direction:column; gap:1.1rem; }
    .form-group  { display:flex; flex-direction:column; gap:.4rem; }
    .input-container { position:relative; }
    .form-input {
      width:100%; padding:.9rem 1.25rem; border:1.5px solid #ddd; border-radius:8px;
      background:#faf8f5; color:#1a1208; font-size:.95rem; outline:none;
      transition:all .3s ease; box-sizing:border-box;
    }
    .form-input::placeholder { color:#aaa; }
    .form-input:focus { border-color:#8B5E3C; background:#fff; box-shadow:0 0 0 3px rgba(139,94,60,.1); }
    .password-toggle {
      position:absolute; right:1rem; top:50%; transform:translateY(-50%);
      background:none; border:none; color:#aaa; cursor:pointer; font-size:1rem;
      transition:color .25s;
    }
    .password-toggle:hover { color:#8B5E3C; }

    .btn-container { margin-top:.4rem; }
    .login-btn {
      width:100%; padding:1rem; background:#1a1208; color:#fff; border:none;
      border-radius:8px; font-size:.85rem; font-weight:600; letter-spacing:.08em;
      text-transform:uppercase; cursor:pointer; transition:all .35s ease;
      display:flex; align-items:center; justify-content:center; gap:.5rem;
    }
    .login-btn:hover:not(:disabled) { background:#8B5E3C; transform:translateY(-2px); box-shadow:0 8px 24px rgba(139,94,60,.3); }
    .login-btn:disabled { opacity:.6; cursor:not-allowed; }

    /* ── Success toast ── */
    .login-success-toast {
      position:relative; display:flex; align-items:center; gap:1rem;
      padding:1rem 1.25rem; background:#F0FDF4; border:1.5px solid #86EFAC;
      border-radius:8px; margin-bottom:1.25rem; overflow:hidden;
      animation:toastSlideIn .35s ease;
    }
    .toast-icon { font-size:1.6rem; color:#16A34A; flex-shrink:0; animation:popIn .4s .1s both; }
    .toast-text { display:flex; flex-direction:column; gap:.15rem; }
    .toast-title { font-size:.95rem; font-weight:700; color:#166534; }
    .toast-sub   { font-size:.8rem; color:#15803D; }
    .toast-progress {
      position:absolute; bottom:0; left:0; height:3px; background:#16A34A;
      border-radius:0 2px 2px 0; animation:progressBar 1.5s linear forwards;
    }
    @keyframes toastSlideIn { from{opacity:0;transform:translateY(-10px)} to{opacity:1;transform:translateY(0)} }
    @keyframes popIn { 0%{transform:scale(0)} 70%{transform:scale(1.2)} 100%{transform:scale(1)} }
    @keyframes progressBar { from{width:100%} to{width:0%} }

    .spinner-xs {
      width:12px; height:12px; border:2px solid rgba(255,255,255,.3);
      border-top-color:#fff; border-radius:50%; animation:spin 1s linear infinite;
    }
    @keyframes spin { to{transform:rotate(360deg)} }

    @media (max-width:768px) {
      .login-content { flex-direction:column; }
      .login-left-section { min-height:300px; flex:none; }
      .av-slide-body { padding:2rem; }
      .av-slide-title { font-size:1.75rem; }
      .av-slider-nav { right:2rem; bottom:1.25rem; }
      .form-container { padding:2rem 1.75rem; }
    }
  `]
})
export class AdminLoginComponent implements OnInit, OnDestroy {
  form: FormGroup;
  error = '';
  loading = false;
  showPw = false;
  loginSuccess = false;

  currentSlide = 0;
  private slideTimer: any;

  slides = [
    {
      image: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Admin Dashboard', eyebrowIcon: 'fas fa-shield-alt',
      title: 'Manage Your Store with Confidence',
      desc: 'Full control over products, orders, users, and analytics — all in one place.',
      pills: [
        { icon: 'fas fa-chart-line', label: 'Real-time Analytics' },
        { icon: 'fas fa-boxes', label: 'Inventory Control' },
        { icon: 'fas fa-users', label: 'User Management' }
      ],
      stats: [{ num: '15K+', lbl: 'Orders' }, { num: '650+', lbl: 'Products' }, { num: '99.9%', lbl: 'Uptime' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Order Management', eyebrowIcon: 'fas fa-clipboard-list',
      title: 'Track Every Order in Real Time',
      desc: 'Monitor order status, process returns, and keep customers informed effortlessly.',
      pills: [
        { icon: 'fas fa-shipping-fast', label: 'Live Tracking' },
        { icon: 'fas fa-undo', label: 'Easy Returns' },
        { icon: 'fas fa-bell', label: 'Instant Alerts' }
      ],
      stats: [{ num: '48hr', lbl: 'Avg Delivery' }, { num: '98%', lbl: 'Satisfaction' }, { num: '24/7', lbl: 'Support' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Business Insights', eyebrowIcon: 'fas fa-chart-bar',
      title: 'Data-Driven Decisions Made Easy',
      desc: 'Powerful reports and insights to grow your furniture business strategically.',
      pills: [
        { icon: 'fas fa-rupee-sign', label: 'Revenue Reports' },
        { icon: 'fas fa-tags', label: 'Discount Control' },
        { icon: 'fas fa-star', label: 'Top Products' }
      ],
      stats: [{ num: '30%', lbl: 'Growth YoY' }, { num: '200+', lbl: 'Reports' }, { num: '5★', lbl: 'Rated' }]
    }
  ];

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      email:    ['', [Validators.required, Validators.email]],
      password: ['', Validators.required]
    });
  }

  ngOnInit() {
    this.slideTimer = setInterval(() => {
      this.currentSlide = (this.currentSlide + 1) % this.slides.length;
      this.cdr.markForCheck();
    }, 4500);
  }

  ngOnDestroy() { clearInterval(this.slideTimer); }

  goToSlide(i: number) {
    this.currentSlide = i;
    clearInterval(this.slideTimer);
    this.ngOnInit();
  }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();

    this.http.post<any>(`${environment.apiUrl}/admin/login`, this.form.value).subscribe({
      next: (res) => {
        localStorage.setItem('adminToken', res.token);
        localStorage.setItem('adminUser', JSON.stringify(res.admin));
        this.loading = false;
        this.loginSuccess = true;
        this.cdr.markForCheck();
        setTimeout(() => {
          const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/admin/dashboard';
          this.router.navigateByUrl(returnUrl);
        }, 1500);
      },
      error: (err) => {
        this.error = err.error?.message || 'Login failed. Check your credentials.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }
}
