import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AdminService {
  readonly base = environment.apiUrl;

  constructor(private http: HttpClient, private router: Router) {}

  private handle(obs: Observable<any>): Observable<any> {
    return obs.pipe(
      catchError((err: HttpErrorResponse) => {
        console.error('[AdminService]', err.status, err.message);
        return throwError(() => err);
      })
    );
  }

  login(email: string, password: string): Observable<any> {
    return this.handle(this.http.post(`${this.base}/login`, { email, password }));
  }

  logout() {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');
    localStorage.removeItem('adminOpenDropdown');
    this.router.navigate(['/admin/login']);
  }

  isLoggedIn(): boolean { return !!localStorage.getItem('adminToken'); }

  getAdminUser(): any {
    const u = localStorage.getItem('adminUser');
    return u ? JSON.parse(u) : null;
  }

  // ── Dashboard ──────────────────────────────────────────────────────────────
  getDashboard(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/dashboard`)); }
  getAnalytics(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/analytics`)); }

  // ── Products ───────────────────────────────────────────────────────────────
  getProducts(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/products`)); }
  addProduct(data: any): Observable<any> { return this.handle(this.http.post(`${this.base}/furniture`, data)); }
  updateProduct(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/products/${id}`, data)); }
  deleteProduct(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/products/${id}`)); }

  // ── Categories ─────────────────────────────────────────────────────────────
  getCategories(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/categories`)); }
  addCategory(data: any): Observable<any> { return this.handle(this.http.post(`${this.base}/admin/categories`, data)); }
  updateCategory(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/categories/${id}`, data)); }
  deleteCategory(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/categories/${id}`)); }

  // ── Inventory ──────────────────────────────────────────────────────────────
  getInventory(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/inventory`)); }
  updateInventory(id: string, stock: number): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/inventory/${id}`, { stock })); }

  // ── Orders ─────────────────────────────────────────────────────────────────
  getOrders(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/orders`)); }
  updateOrderStatus(id: string, status: string, extra: any = {}): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/orders/${id}`, { status, ...extra })); }
  approveReturn(returnId: string): Observable<any> { return this.handle(this.http.put(`${this.base}/returns/${returnId}/approve`, {})); }
  rejectReturn(returnId: string): Observable<any> { return this.handle(this.http.put(`${this.base}/returns/${returnId}/reject`, {})); }
  processRefund(returnId: string, amount?: number): Observable<any> { return this.handle(this.http.post(`${this.base}/returns/${returnId}/refund`, amount ? { amount } : {})); }

  // ── Users ──────────────────────────────────────────────────────────────────
  getUsers(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/users`)); }
  toggleUser(id: string): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/users/${id}/toggle`, {})); }
  updateUser(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/profile/${id}`, data)); }
  deleteUser(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/users/${id}`)); }

  // ── Admin Users ────────────────────────────────────────────────────────────
  getAdminUsers(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/admin-users`)); }
  addAdminUser(data: any): Observable<any> { return this.handle(this.http.post(`${this.base}/admin/admin-users`, data)); }
  updateAdminUser(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/admin-users/${id}`, data)); }
  deleteAdminUser(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/admin-users/${id}`)); }

  // ── Banners ────────────────────────────────────────────────────────────────
  getBanners(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/banners`)); }
  addBanner(data: any): Observable<any> { return this.handle(this.http.post(`${this.base}/admin/banners`, data)); }
  updateBanner(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/banners/${id}`, data)); }
  deleteBanner(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/banners/${id}`)); }

  // ── Reviews ────────────────────────────────────────────────────────────────
  getReviews(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/reviews`)); }
  updateReview(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/reviews/${id}`, data)); }
  deleteReview(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/reviews/${id}`)); }

  // ── Lookbook ────────────────────────────────────────────────────────────────
  getLookbook(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/lookbook`)); }
  addLookbookItem(data: any): Observable<any> { return this.handle(this.http.post(`${this.base}/admin/lookbook`, data)); }
  updateLookbookItem(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/lookbook/${id}`, data)); }
  deleteLookbookItem(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/lookbook/${id}`)); }

  // ── SEO / Site Settings ────────────────────────────────────────────────────
  getSeoSettings(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/settings/seo`)); }
  saveSeoSettings(data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/settings/seo`, data)); }

  // ── Feature Flags ──────────────────────────────────────────────────────────
  getFeatureFlags(): Observable<any[]> { return this.handle(this.http.get<any[]>(`${this.base}/admin/feature-flags`)); }
  toggleFeatureFlag(key: string, enabled: boolean, updatedBy = 'Admin'): Observable<any> {
    return this.handle(this.http.patch(`${this.base}/admin/feature-flags/${key}`, { enabled, updatedBy }));
  }

  // ── Notifications ──────────────────────────────────────────────────────────
  unreadCount$ = new BehaviorSubject<number>(0);

  getNotifications(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/notifications`)); }

  refreshUnreadCount() {
    this.getNotifications().subscribe({
      next: (n: any[]) => this.unreadCount$.next(n.filter((x: any) => !x.read).length),
      error: () => {}
    });
  }

  markAllRead(): Observable<any> {
    return this.handle(this.http.put(`${this.base}/admin/notifications/read-all`, {})).pipe(
      tap(() => this.unreadCount$.next(0))
    );
  }

  markRead(id: string): Observable<any> {
    return this.handle(this.http.put(`${this.base}/admin/notifications/${id}/read`, {})).pipe(
      tap(() => this.unreadCount$.next(Math.max(0, this.unreadCount$.value - 1)))
    );
  }

  // ── Logs ───────────────────────────────────────────────────────────────────
  getLogs(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/logs`)); }
  clearLogs(): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/logs`)); }

  // ── Discounts ──────────────────────────────────────────────────────────────
  getDiscounts(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/discounts`)); }
  addDiscount(data: any): Observable<any> { return this.handle(this.http.post(`${this.base}/admin/discounts`, data)); }
  updateDiscount(id: string, data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/discounts/${id}`, data)); }
  deleteDiscount(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/discounts/${id}`)); }

  // ── File Upload ────────────────────────────────────────────────────────────
  uploadFile(file: File): Observable<any> {
    const fd = new FormData();
    fd.append('file', file);
    return this.handle(this.http.post(`${this.base}/upload`, fd));
  }

  // ── Messages & Subscribers ────────────────────────────────────────────────
  getMessages(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/messages`)); }
  updateMessage(id: string, status: string): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/messages/${id}`, { status })); }
  deleteMessage(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/messages/${id}`)); }
  getSubscribers(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/subscribers`)); }
  deleteSubscriber(id: string): Observable<any> { return this.handle(this.http.delete(`${this.base}/admin/subscribers/${id}`)); }

  // ── Payment Gateway ────────────────────────────────────────────────────────
  getPaymentGateway(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/payment-gateway`)); }
  savePaymentGateway(data: any): Observable<any> { return this.handle(this.http.put(`${this.base}/admin/payment-gateway`, data)); }
  getPaymentTransactions(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/payment-transactions`)); }
  getPaymentStats(): Observable<any> { return this.handle(this.http.get(`${this.base}/admin/payment-stats`)); }
}
