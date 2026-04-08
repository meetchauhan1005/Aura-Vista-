import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { tap, shareReplay } from 'rxjs/operators';
import { environment } from '../environments/environment';

export interface Furniture {
  _id?: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number;
  discount?: number;
  description?: string;
  image?: string;
  imageUrl?: string;
  media?: any[];
  sku?: string;
  brand?: string;
  weight?: string;
  dimensions?: string;
  material?: string;
  color?: string;
  warranty?: string;
  stock?: number;
  inStock?: boolean;
  featured?: boolean;
  featuredImage?: string;
  productReviews?: any[];
}

@Injectable({ providedIn: 'root' })
export class FurnitureService {
  private apiUrl = `${environment.apiUrl}/furniture`;

  // In-memory request cache — avoids duplicate HTTP calls within the same session
  private _cache = new Map<string, { obs: Observable<any>; expiresAt: number }>();
  private readonly TTL = 2 * 60 * 1000;

  constructor(private http: HttpClient) {}

  private _cached<T>(url: string): Observable<T> {
    const hit = this._cache.get(url);
    if (hit && Date.now() < hit.expiresAt) return hit.obs as Observable<T>;
    const obs = this.http.get<T>(url).pipe(shareReplay(1));
    this._cache.set(url, { obs, expiresAt: Date.now() + this.TTL });
    return obs;
  }

  getFurniture(): Observable<Furniture[]> { return this._cached<Furniture[]>(this.apiUrl); }
  getFeaturedFurniture(): Observable<Furniture[]> { return this._cached<Furniture[]>(`${this.apiUrl}/featured`); }
  getFurnitureById(id: string): Observable<Furniture> { return this._cached<Furniture>(`${this.apiUrl}/${id}`); }
  addFurniture(furniture: Furniture): Observable<Furniture> {
    this._cache.clear(); // invalidate on write
    return this.http.post<Furniture>(this.apiUrl, furniture);
  }

  // Public coupon validation
  validateCoupon(code: string, cartTotal: number): Observable<any> {
    return this.http.post(`${environment.apiUrl}/coupons/validate`, { code, cartTotal });
  }

  // Public active banners
  getActiveBanners(): Observable<any[]> { return this._cached<any[]>(`${environment.apiUrl}/banners/active`); }

  // Payment gateway settings (public read)
  getPaymentGatewaySettings(): Observable<any> { return this._cached<any>(`${environment.apiUrl}/admin/payment-gateway`); }

  // Public categories (includes Home Decor and all DB categories)
  getCategories(): Observable<any[]> { return this._cached<any[]>(`${environment.apiUrl}/categories`); }

  // Submit review (public)
  submitReview(productId: string, review: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/${productId}/review`, review);
  }

  /** Invalidate the in-memory cache (call after admin mutations) */
  invalidateCache() { this._cache.clear(); }
}
