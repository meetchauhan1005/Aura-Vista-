import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class FeatureFlagsService {
  private flags$ = new BehaviorSubject<Record<string, boolean>>({});
  private loaded = false;
  private readonly STORAGE_KEY = 'featureFlags';

  constructor(private http: HttpClient) {
    // Hydrate from localStorage immediately so guards never block on first load
    try {
      const cached = localStorage.getItem(this.STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        this.flags$.next(parsed);
        this.loaded = true;
      }
    } catch (_) {}
  }

  /**
   * Returns cached flags instantly if available, then refreshes in background.
   * Guards use this — it never blocks navigation when flags are cached.
   */
  load(): Observable<Record<string, boolean>> {
    // If already loaded, return cached value immediately and refresh in background
    if (this.loaded) {
      this._refreshInBackground();
      return of(this.flags$.value);
    }
    // First ever load — fetch and cache
    return this.http.get<Record<string, boolean>>(`${environment.apiUrl}/feature-flags`).pipe(
      tap(flags => {
        this.flags$.next(flags);
        this.loaded = true;
        try { localStorage.setItem(this.STORAGE_KEY, JSON.stringify(flags)); } catch (_) {}
      }),
      catchError(() => of(this.flags$.value))
    );
  }

  private _refreshInBackground(): void {
    this.http.get<Record<string, boolean>>(`${environment.apiUrl}/feature-flags`).subscribe({
      next: flags => {
        this.flags$.next(flags);
        try { localStorage.setItem(this.STORAGE_KEY, JSON.stringify(flags)); } catch (_) {}
      },
      error: () => {}
    });
  }

  /** Reactive stream — emits whenever flags are refreshed. */
  getFlags$(): Observable<Record<string, boolean>> {
    return this.flags$.asObservable();
  }

  /** Synchronous check — fail-open (returns true) if flags not yet loaded. */
  isEnabled(key: string): boolean {
    if (!this.loaded) return true;
    return this.flags$.value[key] !== false;
  }

  /** Current snapshot. */
  get snapshot(): Record<string, boolean> {
    return this.flags$.value;
  }
}
