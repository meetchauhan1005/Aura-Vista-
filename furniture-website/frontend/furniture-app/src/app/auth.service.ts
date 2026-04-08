import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { environment } from '../environments/environment';

export interface AuthUser {
  id: string;
  email: string;
  fullname: string;
  profileImage: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = environment.apiUrl;
  private readonly backendBase = environment.apiUrl.replace('/api', '');

  private currentUserSubject = new BehaviorSubject<AuthUser | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  // Lazy injection to break circular dependency chain
  private _subService: any = null;
  setSubscriptionService(svc: any) { this._subService = svc; }

  constructor(private http: HttpClient, private router: Router) {
    this.restoreFromStorage();
  }

  // ── Restore session on app boot / page refresh ────────────────
  private restoreFromStorage(): void {
    const token = localStorage.getItem('authToken');
    if (!token) return;

    // Resolve userId — try every possible storage key
    const userId =
      localStorage.getItem('userId') ||
      this.parseStoredUserId('userData') ||
      this.parseStoredUserId('currentUser') ||
      '';

    if (!userId || userId === 'undefined' || userId === 'null') return;

    const email    = localStorage.getItem('userEmail') || this.parseStoredField('userData', 'email') || '';
    const fullname = localStorage.getItem('userName')  || this.parseStoredField('userData', 'fullname') || '';
    const cachedImage = this.normalizeImageUrl(
      sessionStorage.getItem('userProfileImage') ||
      localStorage.getItem('userProfileImage') || ''
    );

    // Emit synchronously so guard sees the user immediately
    this.currentUserSubject.next({ id: userId, email, fullname, profileImage: cachedImage });

    // Background: refresh image + subscription status
    this.refreshProfileImageFromDB(userId);
    setTimeout(() => {
      if (this._subService) {
        this._subService.getStatus(userId).subscribe({ error: () => {} });
      }
    }, 0);
  }

  private parseStoredUserId(key: string): string {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return '';
      const obj = JSON.parse(raw);
      return obj?.id || obj?._id || '';
    } catch { return ''; }
  }

  private parseStoredField(key: string, field: string): string {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return '';
      return JSON.parse(raw)?.[field] || '';
    } catch { return ''; }
  }

  // ── Set user after login / profile update ────────────────────
  setCurrentUser(user: Partial<AuthUser> & { id: string }): void {
    const existing = this.currentUserSubject.value;

    let profileImage: string;
    if (user.profileImage !== undefined) {
      profileImage = this.normalizeImageUrl(user.profileImage);
    } else {
      profileImage =
        existing?.profileImage ||
        this.normalizeImageUrl(sessionStorage.getItem('userProfileImage') || '') ||
        this.normalizeImageUrl(localStorage.getItem('userProfileImage') || '');
    }

    const next: AuthUser = {
      id: user.id,
      email:     user.email     ?? existing?.email     ?? '',
      fullname:  user.fullname  ?? existing?.fullname  ?? '',
      profileImage
    };

    // Persist
    this.safeStore('isLoggedIn', 'true');
    this.safeStore('userId',    next.id);
    this.safeStore('userEmail', next.email);
    this.safeStore('userName',  next.fullname);
    this.persistImage(profileImage);

    try {
      const existing_raw = localStorage.getItem('userData');
      const ud = existing_raw ? JSON.parse(existing_raw) : {};
      localStorage.setItem('userData', JSON.stringify({
        ...ud, ...next,
        profileImage: profileImage.startsWith('data:') ? '' : profileImage
      }));
    } catch {}

    this.currentUserSubject.next(next);
  }

  // ── Background refresh: pull profile image from DB ───────────
  refreshProfileImageFromDB(userId: string): void {
    if (!userId || userId === 'undefined') return;
    fetch(`${this.apiUrl}/profile/${userId}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        const raw = data?.profileImage?.trim();
        const img = raw ? this.normalizeImageUrl(raw) : '';
        const current = this.currentUserSubject.value;
        if (!current) return;
        if (current.profileImage === img) return;
        this.currentUserSubject.next({ ...current, profileImage: img });
        this.persistImage(img);
      })
      .catch(() => {});
  }

  // ── Clear user on logout ─────────────────────────────────────
  clearUser(): void {
    const darkMode = localStorage.getItem('darkMode');
    const deviceId = localStorage.getItem('deviceId');
    localStorage.clear();
    sessionStorage.removeItem('userProfileImage');
    if (darkMode) localStorage.setItem('darkMode', darkMode);
    if (deviceId) localStorage.setItem('deviceId', deviceId);
    this.currentUserSubject.next(null);
  }

  logout(redirectTo = '/'): void {
    this.clearUser();
    this.router.navigate([redirectTo]);
  }

  // ── Getters ──────────────────────────────────────────────────
  getCurrentUser(): AuthUser | null { return this.currentUserSubject.value; }
  getAuthToken(): string | null     { return localStorage.getItem('authToken'); }

  isLoggedIn(): boolean {
    const token = this.getAuthToken();
    if (!token || token === 'undefined' || token === 'null' || token === '') return false;
    // Accept both real JWTs and google-oauth tokens (google-{sub})
    return true;
  }

  // ── Normalize image URL ───────────────────────────────────────
  normalizeImageUrl(url: string): string {
    if (!url || !url.trim()) return '';
    if (url.startsWith('data:')) return url;
    if (url.startsWith('http'))  return url;
    if (url.startsWith('blob:')) return url;
    return `${this.backendBase}/${url.replace(/^\//, '')}`;
  }

  // ── Image persistence ─────────────────────────────────────────
  private persistImage(img: string): void {
    if (!img) {
      localStorage.removeItem('userProfileImage');
      sessionStorage.removeItem('userProfileImage');
      return;
    }
    if (img.startsWith('data:')) {
      try { sessionStorage.setItem('userProfileImage', img); } catch {}
      localStorage.removeItem('userProfileImage');
    } else {
      this.safeStore('userProfileImage', img);
      sessionStorage.removeItem('userProfileImage');
    }
  }

  private safeStore(key: string, value: string): void {
    try {
      if (key === 'userProfileImage' && value.startsWith('data:')) {
        localStorage.removeItem(key);
        return;
      }
      localStorage.setItem(key, value);
    } catch {}
  }

  // ── HTTP helpers ─────────────────────────────────────────────
  login(credentials: { email: string; password: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/login`, credentials);
  }

  register(formData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/register`, formData);
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/forgot-password`, { email });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/change-password`, {
      currentPassword, newPassword,
      userId: this.getCurrentUser()?.id
    });
  }

  validatePasswordStrength(password: string): { score: number; feedback: string[]; isStrong: boolean } {
    const feedback: string[] = [];
    let score = 0;
    if (password.length >= 8)  score++; else feedback.push('Use at least 8 characters');
    if (password.length >= 12) score++;
    if (/[a-z]/.test(password)) score++; else feedback.push('Add lowercase letters');
    if (/[A-Z]/.test(password)) score++; else feedback.push('Add uppercase letters');
    if (/[0-9]/.test(password)) score++; else feedback.push('Add numbers');
    if (/[^a-zA-Z0-9]/.test(password)) score++; else feedback.push('Add special characters');
    return { score: Math.max(0, Math.min(6, score)), feedback, isStrong: score >= 5 };
  }

  isValidEmail(email: string): boolean {
    return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
  }

  private sessionTimeout?: any;
  startSessionTimeout(): void {
    this.clearSessionTimeout();
    this.sessionTimeout = setTimeout(() => this.logout(), 30 * 60 * 1000);
  }
  resetSessionTimeout(): void { if (this.isLoggedIn()) this.startSessionTimeout(); }
  clearSessionTimeout(): void {
    if (this.sessionTimeout) { clearTimeout(this.sessionTimeout); this.sessionTimeout = undefined; }
  }
}
