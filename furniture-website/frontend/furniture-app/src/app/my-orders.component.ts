import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';
import { AuthService } from './auth.service';
import { environment } from '../environments/environment';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-my-orders',
  standalone: true,
  imports: [CommonModule, TitleCasePipe, FormsModule, RouterModule, HttpClientModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './my-orders.component.html',
  styleUrls: ['./my-orders.component.css']
})
export class MyOrdersComponent implements OnInit {
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems = 0;
  wishlistItems = 0;

  orders: any[] = [];
  filteredOrders: any[] = [];
  loading = true;

  searchQuery = '';
  statusFilter = 'all';
  sortBy = 'latest';

  expandedOrders: Set<string> = new Set();
  trackingOrders: Set<string> = new Set();

  currentPage = 1;
  pageSize = 6;
  viewMode: 'list' | 'grid' = 'list';

  cancelModalOpen = false;
  cancelTargetOrder: any = null;
  cancelReason = '';
  cancelOtherText = '';
  isCancelling = false;

  cancelReasons = [
    { value: 'changed_mind',  icon: 'fas fa-heart-broken', label: 'Changed my mind' },
    { value: 'wrong_item',    icon: 'fas fa-exchange-alt', label: 'Ordered wrong item' },
    { value: 'better_price',  icon: 'fas fa-tag',          label: 'Found better price' },
    { value: 'delay',         icon: 'fas fa-clock',        label: 'Delivery too slow' },
    { value: 'duplicate',     icon: 'fas fa-copy',         label: 'Duplicate order' },
    { value: 'payment_issue', icon: 'fas fa-credit-card',  label: 'Payment issue' },
    { value: 'other',         icon: 'fas fa-edit',         label: 'Other reason' }
  ];

  returnModalOpen = false;
  returnTargetOrder: any = null;
  returnItemId = '';
  returnReason = '';
  returnDescription = '';
  isReturning = false;

  returnReasons = [
    { value: 'damaged',          icon: 'fas fa-box-open',        label: 'Item arrived damaged',        desc: 'Product was broken or damaged during shipping' },
    { value: 'wrong_item',       icon: 'fas fa-exchange-alt',    label: 'Wrong item received',         desc: 'Received a different product than ordered' },
    { value: 'not_as_described', icon: 'fas fa-image',           label: 'Not as described',            desc: 'Product differs from website description or photos' },
    { value: 'defective',        icon: 'fas fa-tools',           label: 'Product is defective',        desc: 'Item has a manufacturing defect or does not work' },
    { value: 'missing_parts',    icon: 'fas fa-puzzle-piece',    label: 'Missing parts/accessories',   desc: 'Package was incomplete or parts were missing' },
    { value: 'quality_issue',    icon: 'fas fa-star-half-alt',   label: 'Poor quality',                desc: 'Product quality does not meet expectations' },
    { value: 'size_fit',         icon: 'fas fa-ruler-combined',  label: 'Size / fit issue',            desc: 'Dimensions do not match what was listed' },
    { value: 'changed_mind',     icon: 'fas fa-heart-broken',    label: 'Changed my mind',             desc: 'No longer need the item' },
    { value: 'other',            icon: 'fas fa-edit',            label: 'Other reason',                desc: 'Something else — please describe below' }
  ];

  returnStep = 1;
  toast: { show: boolean; message: string; type: 'error' | 'success' | 'info' } = { show: false, message: '', type: 'error' };
  private toastTimer: any;

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private logoutService: LogoutService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    window.scrollTo(0, 0);
    this.checkAuth();

    // Show cached orders instantly so the page is never blank
    const cached = localStorage.getItem('orders');
    if (cached) {
      try {
        this.orders = JSON.parse(cached).sort((a: any, b: any) =>
          new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
        );
        this.applyFilters();
        this.loading = false;
      } catch (_) {}
    }

    // Always fetch fresh from DB in background
    this.loadOrders();

    // Re-fetch on navigation back to this page
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd && e.urlAfterRedirects.includes('/my-orders'))
    ).subscribe(() => { this.loadOrders(); });

    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.userProfileImage = user.profileImage || localStorage.getItem('userProfileImage') || '';
        this.userName  = user.fullname || localStorage.getItem('userName') || 'User';
        this.userEmail = user.email    || localStorage.getItem('userEmail') || '';
        this.cdr.detectChanges();
      }
    });
  }

  checkAuth(): void {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    this.userProfileImage = localStorage.getItem('userProfileImage') || '';
    this.userName = localStorage.getItem('userName') || 'User';
    this.userEmail = localStorage.getItem('userEmail') || '';
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]').reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;
  }

  loadOrders(): void {
    const userId    = localStorage.getItem('userId') || localStorage.getItem('googleId');
    const userEmail = localStorage.getItem('userEmail');
    if (!userId && !userEmail) {
      this.orders = [];
      this.applyFilters();
      this.loading = false;
      return;
    }

    const lookupId = userId || userEmail!;
    this.http.get<any[]>(`${environment.apiUrl}/orders/${encodeURIComponent(lookupId)}`, {
      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
    }).subscribe({
      next: (dbOrders) => {
        this.orders = (dbOrders || []).sort((a: any, b: any) =>
          new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
        );
        // Persist fresh data so next visit renders instantly
        try { localStorage.setItem('orders', JSON.stringify(this.orders)); } catch (_) {}
        this.applyFilters();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        if (this.orders.length === 0) {
          this.orders = JSON.parse(localStorage.getItem('orders') || '[]')
            .sort((a: any, b: any) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime());
          this.applyFilters();
        }
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  applyFilters(): void {
    let result = [...this.orders];

    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      result = result.filter(o =>
        o.orderId?.toLowerCase().includes(q) ||
        o.items?.some((i: any) => i.name?.toLowerCase().includes(q))
      );
    }

    if (this.statusFilter !== 'all') {
      result = result.filter(o => o.status === this.statusFilter);
    }

    if (this.sortBy === 'oldest') {
      result.sort((a, b) => new Date(a.orderDate).getTime() - new Date(b.orderDate).getTime());
    } else if (this.sortBy === 'price-high') {
      result.sort((a, b) => b.total - a.total);
    } else if (this.sortBy === 'price-low') {
      result.sort((a, b) => a.total - b.total);
    } else {
      result.sort((a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime());
    }

    this.filteredOrders = result;
    this.currentPage = 1;
  }

  get paginatedOrders(): any[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredOrders.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.ceil(this.filteredOrders.length / this.pageSize);
  }

  get pages(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  // Summary counts
  get totalOrders(): number { return this.orders.length; }
  get deliveredCount(): number { return this.orders.filter(o => o.status === 'delivered' || o.status === 'completed').length; }
  get pendingCount(): number { return this.orders.filter(o => ['pending', 'processing', 'shipped'].includes(o.status)).length; }
  get cancelledCount(): number { return this.orders.filter(o => o.status === 'cancelled').length; }

  toggleExpand(orderId: string): void {
    this.expandedOrders.has(orderId) ? this.expandedOrders.delete(orderId) : this.expandedOrders.add(orderId);
  }

  toggleTracking(orderId: string): void {
    this.trackingOrders.has(orderId) ? this.trackingOrders.delete(orderId) : this.trackingOrders.add(orderId);
  }

  isExpanded(orderId: string): boolean { return this.expandedOrders.has(orderId); }
  isTracking(orderId: string): boolean { return this.trackingOrders.has(orderId); }

  canCancel(order: any): boolean {
    return order.status === 'pending' || order.status === 'processing';
  }

  canReturn(order: any): boolean {
    if (order.status !== 'delivered' && order.status !== 'completed') return false;
    if (order.returns?.length > 0) return false;
    const deliveredDate = new Date(order.deliveredDate || order.orderDate);
    const days = Math.floor((Date.now() - deliveredDate.getTime()) / (1000 * 3600 * 24));
    return days <= 7;
  }

  openReturnModal(order: any): void {
    this.returnTargetOrder = order;
    this.returnItemId = order.items?.[0]?._id || order.items?.[0]?.productId || '';
    this.returnReason = '';
    this.returnDescription = '';
    this.isReturning = false;
    this.returnStep = 1;
    this.returnModalOpen = true;
  }

  closeReturnModal(): void {
    if (this.isReturning) return;
    this.returnModalOpen = false;
    this.returnTargetOrder = null;
    this.returnStep = 1;
  }

  get selectedReturnItem(): any {
    if (!this.returnTargetOrder) return null;
    return this.returnTargetOrder.items?.find((i: any) =>
      (i._id || i.productId) === this.returnItemId
    ) || this.returnTargetOrder.items?.[0];
  }

  get selectedReturnReasonObj(): any {
    return this.returnReasons.find(r => r.value === this.returnReason);
  }

  confirmReturn(): void {
    if (!this.returnReason || this.isReturning) return;
    this.isReturning = true;
    const order = this.returnTargetOrder;
    this.http.post(`${environment.apiUrl}/orders/${order.orderId}/return`, {
      itemId: this.returnItemId,
      reason: this.returnReason,
      description: this.returnDescription.trim()
    }).subscribe({
      next: () => {
        this.isReturning = false;
        this.returnModalOpen = false;
        this.loadOrders();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isReturning = false;
        this.showToast(err?.error?.message || 'Failed to submit return request', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  openCancelModal(order: any): void {
    this.cancelTargetOrder = order;
    this.cancelReason = '';
    this.cancelOtherText = '';
    this.isCancelling = false;
    this.cancelModalOpen = true;
  }

  closeCancelModal(): void {
    if (this.isCancelling) return;
    this.cancelModalOpen = false;
    this.cancelTargetOrder = null;
  }

  confirmCancel(): void {
    if (!this.cancelReason || this.isCancelling) return;
    if (this.cancelReason === 'other' && !this.cancelOtherText.trim()) return;
    this.isCancelling = true;
    const order = this.cancelTargetOrder;
    const reason = this.cancelReason === 'other' ? this.cancelOtherText.trim() : this.cancelReason;
    this.http.put(`${environment.apiUrl}/orders/${order.orderId}/status`, { status: 'cancelled', cancelReason: reason }).subscribe({
      next: () => {
        order.status = 'cancelled';
        this.applyFilters();
        this.isCancelling = false;
        this.cancelModalOpen = false;
        this.cdr.detectChanges();
      },
      error: () => {
        order.status = 'cancelled';
        this.applyFilters();
        this.isCancelling = false;
        this.cancelModalOpen = false;
        this.cdr.detectChanges();
      }
    });
  }

  reorder(order: any): void {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    order.items.forEach((item: any) => {
      const existing = cart.find((c: any) => c.id === item.id || c.id === item.productId);
      if (existing) existing.quantity += item.quantity;
      else cart.push({ id: item.productId || item.id, name: item.name, price: item.price, quantity: item.quantity, image: item.image, category: item.category });
    });
    localStorage.setItem('cart', JSON.stringify(cart));
    localStorage.setItem('cartItems', cart.reduce((t: number, i: any) => t + i.quantity, 0).toString());
    this.router.navigate(['/cart']);
  }

  downloadInvoice(order: any): void {
    this.router.navigate(['/invoice', order.orderId]);
  }

  getStatusStep(status: string): number {
    const steps: Record<string, number> = { pending: 0, processing: 1, shipped: 2, delivered: 3, completed: 3, cancelled: -1 };
    return steps[status] ?? 0;
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: 'Order Placed', processing: 'Processing', shipped: 'Shipped',
      delivered: 'Delivered', completed: 'Delivered', cancelled: 'Cancelled'
    };
    return labels[status] || status;
  }

  getEstimatedDelivery(order: any): string {
    const date = new Date(order.orderDate);
    date.setDate(date.getDate() + 7);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  getFirstItem(order: any): any {
    return order.items?.[0] || {};
  }

  getExtraItemCount(order: any): number {
    return Math.max(0, (order.items?.length || 0) - 1);
  }

  formatDate(date: string | Date): string {
    return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  formatPayment(method: string): string {
    const map: Record<string, string> = {
      card: 'Credit/Debit Card', upi: 'UPI', netbanking: 'Net Banking',
      wallet: 'Wallet', emi: 'EMI', cod: 'Cash on Delivery'
    };
    return map[method] || method || 'Online';
  }

  showToast(message: string, type: 'error' | 'success' | 'info' = 'error') {
    clearTimeout(this.toastTimer);
    this.toast = { show: true, message, type };
    this.cdr.detectChanges();
    this.toastTimer = setTimeout(() => { this.toast.show = false; this.cdr.detectChanges(); }, 4500);
  }

  dismissToast() {
    clearTimeout(this.toastTimer);
    this.toast.show = false;
    this.cdr.detectChanges();
  }

  logout(): void { this.logoutService.performLogout('/'); }
  goToProducts(): void { this.router.navigate(['/products']); }
  openCart(): void { this.router.navigate(['/cart']); }
  openWishlist(): void { this.router.navigate(['/wishlist']); }
  goToProfile(): void { this.router.navigate(['/profile']); }
  onSearch(q: string): void {}
  onNewsletterSubscribe(e: string): void {}
}
