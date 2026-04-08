import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { tap, shareReplay } from 'rxjs/operators';
import { environment } from '../environments/environment';

const BACKEND_URL = 'http://localhost:5000';

@Injectable({ providedIn: 'root' })
export class DataCacheService {

  private _allProducts$ = new BehaviorSubject<any[]>([]);
  private _featuredProducts$ = new BehaviorSubject<any[]>([]);
  private _loaded = false;
  private _loading = false;

  // In-memory TTL cache: key → { data, expiresAt }
  private _memCache = new Map<string, { data: any; expiresAt: number }>();
  private readonly TTL_MS = 2 * 60 * 1000; // 2 minutes

  allProducts$: Observable<any[]> = this._allProducts$.asObservable();
  featuredProducts$: Observable<any[]> = this._featuredProducts$.asObservable();

  constructor(private http: HttpClient) {
    // Hydrate BehaviorSubjects from localStorage immediately so first
    // subscribers get data synchronously before any HTTP call completes.
    this._hydrateFromStorage();
  }

  private _hydrateFromStorage() {
    try {
      const all = localStorage.getItem('cachedProducts');
      if (all) this._allProducts$.next(JSON.parse(all));
    } catch (_) {}
    try {
      const featured = localStorage.getItem('cachedFeatured');
      if (featured) this._featuredProducts$.next(JSON.parse(featured));
    } catch (_) {}
  }

  private _mapProduct(p: any): any {
    return {
      ...p,
      id: p._id || p.id,
      image: resolveProductImage(p, BACKEND_URL),
      brand: p.brand || 'Aura Vista',
      color: p.color || 'Brown',
      material: p.material || 'Wood',
      rating: p.rating || 4.5,
      inStock: p.inStock !== undefined ? p.inStock : true
    };
  }

  /** Call once at app startup — fetches both endpoints in parallel */
  preload(): void {
    // Only skip if already fully loaded — never skip on first visit even if _loading is true
    if (this._loaded) return;
    if (this._loading) return;
    this._loading = true;

    // Parallel fetch — both requests fire simultaneously
    this.http.get<any[]>(`${environment.apiUrl}/furniture`).subscribe({
      next: (data) => {
        const mapped = data.map(p => this._mapProduct(p));
        this._allProducts$.next(mapped);
        try { localStorage.setItem('cachedProducts', JSON.stringify(mapped)); } catch (_) {}
      },
      error: () => {
        try {
          const cached = localStorage.getItem('cachedProducts');
          if (cached) this._allProducts$.next(JSON.parse(cached));
        } catch (_) {}
      }
    });

    this.http.get<any[]>(`${environment.apiUrl}/furniture/featured`).subscribe({
      next: (data) => {
        const mapped = data.map(p => this._mapProduct(p));
        this._featuredProducts$.next(mapped);
        try { localStorage.setItem('cachedFeatured', JSON.stringify(mapped)); } catch (_) {}
        this._loaded = true;
        this._loading = false;
      },
      error: () => {
        try {
          const cached = localStorage.getItem('cachedFeatured');
          if (cached) this._featuredProducts$.next(JSON.parse(cached));
        } catch (_) {}
        this._loading = false;
      }
    });
  }

  /** Generic cached GET — returns cached value instantly, refreshes in background */
  getCached<T>(url: string, storageKey?: string): Observable<T> {
    const mem = this._memCache.get(url);
    if (mem && Date.now() < mem.expiresAt) return of(mem.data as T);

    if (storageKey) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as T;
          this._memCache.set(url, { data: parsed, expiresAt: Date.now() + this.TTL_MS });
          // Refresh in background — don't block the caller
          this.http.get<T>(url).subscribe({
            next: fresh => {
              this._memCache.set(url, { data: fresh, expiresAt: Date.now() + this.TTL_MS });
              try { localStorage.setItem(storageKey, JSON.stringify(fresh)); } catch (_) {}
            },
            error: () => {}
          });
          return of(parsed);
        }
      } catch (_) {}
    }

    return this.http.get<T>(url).pipe(
      tap(data => {
        this._memCache.set(url, { data, expiresAt: Date.now() + this.TTL_MS });
        if (storageKey) try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch (_) {}
      }),
      shareReplay(1)
    );
  }

  /** Instant sync getter — returns current cached value immediately */
  get allProducts(): any[] { return this._allProducts$.getValue(); }
  get featuredProducts(): any[] { return this._featuredProducts$.getValue(); }
  get isLoaded(): boolean { return this._loaded; }

  /** Invalidate a specific cache entry (e.g. after admin update) */
  invalidate(url: string, storageKey?: string) {
    this._memCache.delete(url);
    if (storageKey) try { localStorage.removeItem(storageKey); } catch (_) {}
  }
}

function resolveProductImage(product: any, backendUrl: string): string {
  let img = product.featuredImage || product.image || product.imageUrl || '';
  if (!img && Array.isArray(product.media)) {
    const cover = product.media.find((m: any) => m.type === 'image' && m.url);
    img = cover ? cover.url : '';
  }
  if (img && img.trim()) {
    if (!img.startsWith('http') && !img.startsWith('data:')) {
      img = `${backendUrl}/${img.replace(/^\//, '')}`;
    }
    return img;
  }
  return 'assets/placeholder.png';
}

