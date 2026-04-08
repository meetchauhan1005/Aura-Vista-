import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AdminService } from './admin.service';

interface CacheEntry { data: any; ts: number; }
const TTL = 3 * 60 * 1000; // 3 minutes

@Injectable({ providedIn: 'root' })
export class AdminCacheService {
  private mem = new Map<string, CacheEntry>();

  constructor(private svc: AdminService) {}

  /**
   * Returns cached data instantly (from memory → localStorage → HTTP).
   * Always refreshes in background so next call gets fresh data.
   * @param key      localStorage key
   * @param fetch$   the AdminService observable to call for fresh data
   */
  get<T>(key: string, fetch$: Observable<T>): Observable<T> {
    // 1. Memory cache (hot)
    const mem = this.mem.get(key);
    if (mem && Date.now() - mem.ts < TTL) {
      this._refresh(key, fetch$);
      return of(mem.data as T);
    }
    // 2. localStorage cache (warm)
    try {
      const raw = localStorage.getItem('adm_' + key);
      if (raw) {
        const entry: CacheEntry = JSON.parse(raw);
        if (Date.now() - entry.ts < TTL) {
          this.mem.set(key, entry);
          this._refresh(key, fetch$);
          return of(entry.data as T);
        }
      }
    } catch (_) {}
    // 3. Cold — fetch and cache
    return fetch$.pipe(tap(data => this._store(key, data)));
  }

  /** Force-invalidate a key (call after mutations) */
  invalidate(key: string) {
    this.mem.delete(key);
    try { localStorage.removeItem('adm_' + key); } catch (_) {}
  }

  /** Invalidate all admin cache keys */
  invalidateAll() {
    this.mem.clear();
    Object.keys(localStorage)
      .filter(k => k.startsWith('adm_'))
      .forEach(k => { try { localStorage.removeItem(k); } catch (_) {} });
  }

  private _refresh<T>(key: string, fetch$: Observable<T>) {
    fetch$.subscribe({
      next: data => this._store(key, data),
      error: () => {}
    });
  }

  private _store(key: string, data: any) {
    const entry: CacheEntry = { data, ts: Date.now() };
    this.mem.set(key, entry);
    try { localStorage.setItem('adm_' + key, JSON.stringify(entry)); } catch (_) {}
  }
}
