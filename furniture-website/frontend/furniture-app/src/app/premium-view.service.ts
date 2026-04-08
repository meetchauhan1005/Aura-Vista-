import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class PremiumViewService {
  private readonly STORAGE_KEY = 'premiumViewEnabled';

  // Start as false — the real value is restored from DB via restoreFromDB().
  // localStorage is only used as a fast-path hint AFTER DB confirms premium status.
  private _enabled = new BehaviorSubject<boolean>(false);

  /** Emits a toast message whenever the view is toggled */
  toast$ = new Subject<string>();

  /**
   * Emits the reason the toggle was blocked:
   * 'guest'   → user is not logged in
   * 'upgrade' → user is logged in but not premium
   */
  blocked$ = new Subject<'guest' | 'upgrade'>();

  enabled$ = this._enabled.asObservable();

  get isEnabled(): boolean {
    return this._enabled.value;
  }

  /**
   * Called once per session when subscription status loads from DB.
   * Restores the user's last-saved view mode.
   * - If user is NOT premium → always force standard (false).
   * - If user IS premium → restore their saved preference:
   *     1. DB preferredMode wins (cross-device).
   *     2. Falls back to localStorage (same device, offline).
   */
  restoreFromDB(preferredMode: 'standard' | 'premium', isPremium: boolean): void {
    if (!isPremium) {
      // Non-premium: always standard, clear any stale storage
      if (this._enabled.value) this._enabled.next(false);
      localStorage.removeItem(this.STORAGE_KEY);
      return;
    }

    // Premium user — DB mode is the source of truth
    let shouldEnable = preferredMode === 'premium';

    // If DB returned 'standard' but localStorage says 'true', the user may have
    // toggled on this device before the DB synced — trust localStorage as fallback
    // only when DB mode is explicitly 'standard' and local says true.
    // This handles the case where the PUT to DB failed (fire-and-forget).
    if (!shouldEnable && localStorage.getItem(this.STORAGE_KEY) === 'true') {
      shouldEnable = true;
    }

    if (this._enabled.value === shouldEnable) return; // no change needed
    this._enabled.next(shouldEnable);
    localStorage.setItem(this.STORAGE_KEY, String(shouldEnable));
    // Silent restore — no toast
  }

  /**
   * Directly enable premium view (called automatically after subscription).
   */
  enable(): void {
    this._enabled.next(true);
    localStorage.setItem(this.STORAGE_KEY, 'true');
    this.toast$.next('✨ Premium Mode Activated');
  }

  /**
   * Call this from the toggle button.
   */
  tryToggle(isLoggedIn: boolean, isPremium: boolean, userId?: string): void {
    if (!isLoggedIn) {
      this.blocked$.next('guest');
      return;
    }
    if (!isPremium) {
      this.blocked$.next('upgrade');
      return;
    }
    this.toggle(userId);
  }

  toggle(userId?: string): void {
    const next = !this._enabled.value;
    this._enabled.next(next);
    localStorage.setItem(this.STORAGE_KEY, String(next));
    this.toast$.next(next ? '✨ Premium Mode Activated' : '🔄 Switched to Standard Mode');
    if (userId) {
      this._persistToDB(userId, next ? 'premium' : 'standard');
    }
  }

  /** Called when user loses premium status (subscription expired / cancelled). */
  disable(): void {
    this._enabled.next(false);
    localStorage.removeItem(this.STORAGE_KEY);
  }

  private _persistToDB(userId: string, mode: 'standard' | 'premium'): void {
    fetch(`${environment.apiUrl}/user/preferred-mode`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, mode })
    }).catch(() => {});
  }
}
