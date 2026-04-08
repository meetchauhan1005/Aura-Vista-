import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { SubscriptionService } from './subscription.service';
import { AuthService } from './auth.service';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';
import { PremiumViewService } from './premium-view.service';

declare var Razorpay: any;

@Component({
  selector: 'app-premium-plans',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './premium-plans.component.html',
  styleUrls: ['./premium-plans.component.css']
})
export class PremiumPlansComponent implements OnInit {
  plans: any[] = [];
  status: any = null;
  loading = false;
  processingPlan = '';
  user: any = null;
  cartItems = 0;
  wishlistItems = 0;

  constructor(
    private subService: SubscriptionService,
    private authService: AuthService,
    private router: Router,
    private logoutService: LogoutService,
    private pvService: PremiumViewService
  ) {}

  ngOnInit() {
    this.user = this.authService.getCurrentUser();
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]')
      .reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;
    this.subService.getPlans().subscribe(p => this.plans = p);
    if (this.user?.id) {
      this.subService.getStatus(this.user.id).subscribe(s => this.status = s);
    }
  }

  subscribe(plan: any) {
    if (!this.user) { this.router.navigate(['/login']); return; }
    if (!plan) return;
    this.loading = true;
    this.processingPlan = plan.planType;

    this.subService.createOrder(this.user.id, plan.planType).subscribe({
      next: (order) => {
        this.loading = false;
        this.openRazorpay(order, plan);
      },
      error: (e) => {
        this.loading = false;
        this.processingPlan = '';
        alert(e.error?.message || 'Failed to create order. Please try again.');
      }
    });
  }

  private openRazorpay(order: any, plan: any) {
    const options = {
      key: order.key,
      amount: order.amount,
      currency: order.currency,
      name: 'Aura Vista Furniture',
      description: `${order.planName} Subscription`,
      image: '/favicon.svg',
      order_id: order.orderId,
      prefill: {
        name: this.user.fullname || '',
        email: this.user.email || ''
      },
      theme: { color: '#8B5E3C' },
      handler: (response: any) => { this.verifyPayment(response, order); },
      modal: { ondismiss: () => { this.processingPlan = ''; } }
    };

    const rzp = new Razorpay(options);
    rzp.on('payment.failed', (resp: any) => {
      this.processingPlan = '';
      alert('Payment failed: ' + (resp.error?.description || 'Unknown error'));
    });
    rzp.open();
  }

  private verifyPayment(response: any, order: any) {
    this.loading = true;
    const payload = {
      userId: this.user.id,
      razorpayOrderId: response.razorpay_order_id,
      razorpayPaymentId: response.razorpay_payment_id,
      razorpaySignature: response.razorpay_signature
    };

    this.subService.verifyPayment(payload).subscribe({
      next: (res) => {
        this.loading = false;
        this.processingPlan = '';
        // Auto-enable premium view immediately after successful subscription
        this.subService.setPremiumState(true);
        this.pvService.enable();
        this.router.navigate(['/payment-success'], {
          queryParams: {
            plan: order.planType,
            expiry: res.expiryDate,
            paymentId: response.razorpay_payment_id
          }
        });
      },
      error: (e) => {
        this.loading = false;
        this.processingPlan = '';
        alert(e.error?.message || 'Payment verification failed.');
      }
    });
  }

  cancelSubscription() {
    if (!confirm('Are you sure you want to cancel your premium subscription?')) return;
    this.subService.cancelSubscription(this.user.id).subscribe({
      next: () => {
        this.status = { isPremium: false };
        alert('Subscription cancelled successfully.');
      },
      error: (e) => alert(e.error?.message || 'Failed to cancel.')
    });
  }

  logout() { this.logoutService.performLogout('/'); }

  goToLogin() { this.router.navigate(['/login'], { queryParams: { redirect: '/premium' } }); }

  scrollToPlans() {
    document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth' });
  }

  get daysLeft(): number {
    if (!this.status?.premiumExpiry) return 0;
    return Math.max(0, Math.ceil((new Date(this.status.premiumExpiry).getTime() - Date.now()) / 86400000));
  }
}
