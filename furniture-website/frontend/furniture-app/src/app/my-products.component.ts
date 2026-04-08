import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-my-products',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './my-products.component.html',
  styleUrls: ['./my-products.component.css']
})
export class MyProductsComponent implements OnInit {
  isLoggedIn = true;
  userProfileImage = 'assets/profile-placeholder.jpg';
  userName = 'John Doe';
  userEmail = 'john@example.com';
  cartItems: any[] = [];
  wishlistItems: any[] = [];
  notifications: any[] = [];
  activeTab = 'all';

  myProducts: any[] = [];

  recommendedProducts = [
    {
      id: 5,
      name: 'Ergonomic Office Chair',
      category: 'Office',
      price: 18000,
      originalPrice: 22000,
      discount: 18,
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400',
      rating: 4.5,
      inStock: true
    },
    {
      id: 6,
      name: 'Modern Bookshelf',
      category: 'Living Room',
      price: 12000,
      originalPrice: 15000,
      discount: 20,
      image: 'https://images.unsplash.com/photo-1594736797933-d0401ba2fe65?w=400',
      rating: 4.3,
      inStock: true
    },
    {
      id: 7,
      name: 'Wooden Wardrobe',
      category: 'Bedroom',
      price: 35000,
      originalPrice: 40000,
      discount: 12,
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400',
      rating: 4.7,
      inStock: true
    }
  ];

  inspiredProducts = [
    {
      id: 8,
      name: 'Luxury Sofa Set',
      category: 'Living Room',
      price: 55000,
      originalPrice: 65000,
      discount: 15,
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400',
      rating: 4.6,
      inStock: true
    },
    {
      id: 9,
      name: 'Glass Coffee Table',
      category: 'Living Room',
      price: 28000,
      originalPrice: 32000,
      discount: 12,
      image: 'https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237?w=400',
      rating: 4.4,
      inStock: true
    }
  ];

  browsingHistory = [
    {
      id: 10,
      name: 'Executive Desk',
      category: 'Office',
      price: 25000,
      image: 'https://images.unsplash.com/photo-1541558869434-2840d308329a?w=400',
      viewedDate: '2024-01-25'
    },
    {
      id: 11,
      name: 'Dining Chair Set',
      category: 'Dining Room',
      price: 18000,
      image: 'https://images.unsplash.com/photo-1449247709967-d4461a6a6103?w=400',
      viewedDate: '2024-01-24'
    },
    {
      id: 12,
      name: 'King Size Bed',
      category: 'Bedroom',
      price: 45000,
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400',
      viewedDate: '2024-01-23'
    }
  ];

  showTracking: { [key: string]: boolean } = {};
  showReturnPolicy: { [key: string]: boolean } = {};
  returnRequests: { [key: string]: any } = {};
  showReviewModal = false;
  selectedReviewItem: any = null;
  reviewForm = { rating: 0, comment: '' };
  showOrderDetails = false;
  selectedOrder: any = null;
  showReturnModal = false;
  selectedReturnItem: any = null;
  returnForm = { reason: '', description: '' };

  constructor(public router: Router, private cdr: ChangeDetectorRef) { }

  ngOnInit(): void {
    this.checkAuthStatus();
    this.loadOrders();
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    
    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
    }
  }

  loadOrders() {
    const userId = localStorage.getItem('userId');

    // Show localStorage orders immediately while backend loads
    const localOrders = JSON.parse(localStorage.getItem('orders') || '[]');
    if (localOrders.length > 0) {
      this.myProducts = localOrders.sort((a: any, b: any) =>
        new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
      );
      this.cdr.detectChanges();
    }

    if (!userId) return;

    fetch(`${environment.apiUrl}/orders/${userId}`)
      .then(res => res.json())
      .then(async (orders) => {
        if (!orders || orders.length === 0) return;

        // Enrich items with product images if missing
        const enriched = await Promise.all(orders.map(async (order: any) => {
          order.items = await Promise.all((order.items || []).map(async (item: any) => {
            if (!item.image && item.productId) {
              try {
                const res = await fetch(`${environment.apiUrl}/furniture/${item.productId}`);
                const prod = await res.json();
                const mediaImg = Array.isArray(prod.media)
                  ? (prod.media.find((m: any) => m.type === 'image' && m.url)?.url || '')
                  : '';
                item.image = prod.image || prod.imageUrl || mediaImg || '';
              } catch (_) {}
            }
            return item;
          }));
          return order;
        }));

        this.myProducts = enriched.sort((a: any, b: any) =>
          new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
        );
        this.cdr.detectChanges();
      })
      .catch(err => console.error('Failed to load orders:', err));
  }

  get filteredProducts() {
    if (this.activeTab === 'all') {
      return this.myProducts;
    }
    return this.myProducts.filter(product => product.status === this.activeTab);
  }

  setActiveTab(tab: string) {
    this.activeTab = tab;
  }

  onSearch(query: string): void {
    console.log('Search:', query);
  }

  openCart(): void {
    this.router.navigate(['/cart']);
  }

  openWishlist(): void {
    this.router.navigate(['/wishlist']);
  }

  openNotifications(): void { }

  goToProfile(): void {
    this.router.navigate(['/profile']);
  }

  logout(): void {
    this.isLoggedIn = false;
    this.router.navigate(['/']);
  }

  onNewsletterSubscribe(email: any): void {
    console.log('Newsletter subscription:', email);
  }

  viewProduct(item: any): void {
    this.selectedOrder = this.myProducts.find(order => 
      order.items.some((i: any) => i.id === item.id || i.name === item.name)
    );
    this.showOrderDetails = true;
  }

  reorder(item: any): void {
    this.cartItems.push({ ...item, quantity: 1 });
    console.log('Reordered:', item.name);
  }

  writeReview(item: any): void {
    this.selectedReviewItem = item;
    this.showReviewModal = true;
  }

  submitReview(): void {
    if (this.reviewForm.rating && this.reviewForm.comment) {
      console.log('Review submitted:', {
        item: this.selectedReviewItem.name,
        rating: this.reviewForm.rating,
        comment: this.reviewForm.comment
      });
      this.showReviewModal = false;
      this.reviewForm = { rating: 0, comment: '' };
      this.selectedReviewItem = null;
      console.log('Review submitted');
    }
  }

  closeReviewModal(): void {
    this.showReviewModal = false;
    this.reviewForm = { rating: 0, comment: '' };
    this.selectedReviewItem = null;
  }

  isStepDone(status: string, step: string): boolean {
    const order = ['pending','processing','shipped','delivered'];
    return order.indexOf(status) >= order.indexOf(step);
  }

  getOrderCount(status: string): number {
    return this.myProducts.filter(order => order.status === status).length;
  }

  getStatusIcon(status: string): string {
    const icons: { [key: string]: string } = {
      'delivered': 'fas fa-check-circle',
      'pending': 'fas fa-clock',
      'cancelled': 'fas fa-times-circle',
      'processing': 'fas fa-cog',
      'shipped': 'fas fa-truck'
    };
    return icons[status] || 'fas fa-box';
  }

  getEmptyMessage(): string {
    const messages: { [key: string]: string } = {
      'all': 'You haven\'t made any purchases yet',
      'delivered': 'No delivered orders found',
      'pending': 'No pending orders at the moment',
      'cancelled': 'No cancelled orders found'
    };
    return messages[this.activeTab] || 'No orders found';
  }

  trackOrder(order: any): void {
    this.showTracking[order.orderId] = true;
    console.log('Tracking order:', order.orderId);
  }

  hideTracking(orderId: string): void {
    this.showTracking[orderId] = false;
  }

  downloadInvoice(order: any): void {
    // Navigate to invoice page with order ID
    this.router.navigate(['/invoice', order.orderId]).catch(err => {
      console.error('Navigation error:', err);
      console.error('Unable to generate invoice.');
    });
  }

  reorderAll(order: any): void {
    order.items.forEach((item: any) => {
      this.cartItems.push({ ...item, quantity: item.quantity });
    });
    console.log('Reordered all items from order:', order.orderId);
  }

  addToCart(product: any): void {
    this.cartItems.push({ ...product, quantity: 1 });
    console.log('Added to cart:', product.name);
  }

  clearBrowsingHistory(): void {
    this.browsingHistory = [];
    console.log('Browsing history cleared');
  }

  getProcessingDate(orderDate: string): Date {
    const date = new Date(orderDate);
    date.setDate(date.getDate() + 1);
    return date;
  }

  getShippingDate(orderDate: string): Date {
    const date = new Date(orderDate);
    date.setDate(date.getDate() + 3);
    return date;
  }

  getDeliveryDate(orderDate: string): Date {
    const date = new Date(orderDate);
    date.setDate(date.getDate() + 7);
    return date;
  }

  navigateToProducts(): void {
    this.router.navigate(['/products']);
  }

  closeOrderDetails(): void {
    this.showOrderDetails = false;
    this.selectedOrder = null;
  }

  getDaysRemaining(order: any): number {
    if (!order.deliveredDate && order.status !== 'delivered') return 0;
    const deliveredDate = new Date(order.deliveredDate || order.orderDate);
    const today = new Date();
    const daysPassed = Math.floor((today.getTime() - deliveredDate.getTime()) / (1000 * 3600 * 24));
    return Math.max(0, 7 - daysPassed);
  }

  canCancelOrder(order: any): boolean {
    return order.status === 'pending' || order.status === 'processing';
  }

  cancelOrder(order: any): void {
    if (!confirm('Are you sure you want to cancel this order?')) return;
    
    fetch(`${environment.apiUrl}/orders/${order.orderId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled' })
    })
    .then(res => res.json())
    .then(data => {
      console.log('Order cancelled');
      order.status = 'cancelled';
      this.loadOrders();
      this.closeOrderDetails();
    })
    .catch(err => {
      console.error('Cancel order error:', err);
      console.error('Failed to cancel order.');
    });
  }

  isReturnEligible(order: any): boolean {
    if (order.status !== 'delivered' || !order.returnEligible) return false;
    const deliveredDate = new Date(order.deliveredDate || order.orderDate);
    const today = new Date();
    const daysDiff = Math.floor((today.getTime() - deliveredDate.getTime()) / (1000 * 3600 * 24));
    return daysDiff <= 7;
  }

  showReturnPolicyModal(orderId: string): void {
    this.showReturnPolicy[orderId] = true;
  }

  hideReturnPolicy(orderId: string): void {
    this.showReturnPolicy[orderId] = false;
  }

  initiateReturn(order: any, item: any): void {
    this.selectedOrder = order;
    this.selectedReturnItem = item;
    this.showReturnModal = true;
    this.hideReturnPolicy(order.orderId);
  }

  closeReturnModal(): void {
    this.showReturnModal = false;
    this.selectedReturnItem = null;
    this.returnForm = { reason: '', description: '' };
  }

  submitReturn(): void {
    if (!this.returnForm.reason) return;
    
    fetch(`${environment.apiUrl}/orders/${this.selectedOrder.orderId}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemId: this.selectedReturnItem._id || this.selectedReturnItem.id,
        reason: this.returnForm.reason,
        description: this.returnForm.description
      })
    })
    .then(res => res.json())
    .then(data => {
      if (data.returnId) {
        this.closeReturnModal();
        this.loadOrders();
      }
    })
    .catch(err => {
      console.error('Return request error:', err);
    });
  }
}