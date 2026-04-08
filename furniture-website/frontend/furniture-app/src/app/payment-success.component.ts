import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';
import { AuthService } from './auth.service';
import { SubscriptionService } from './subscription.service';
import { PremiumViewService } from './premium-view.service';

@Component({
  selector: 'app-payment-success',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './payment-success.component.html',
  styleUrls: ['./payment-success.component.css']
})
export class PaymentSuccessComponent implements OnInit {
  plan = '';
  expiry: Date | null = null;
  paymentId = '';
  cartItems = 0;
  wishlistItems = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private logoutService: LogoutService,
    private subService: SubscriptionService,
    private pvService: PremiumViewService
  ) {}

  ngOnInit() {
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]')
      .reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;

    this.route.queryParams.subscribe(p => {
      this.plan      = p['plan']      || 'monthly';
      this.expiry    = p['expiry']    ? new Date(p['expiry']) : null;
      this.paymentId = p['paymentId'] || '';
      if (!p['plan']) {
        this.router.navigate(['/premium']);
      } else {
        // Ensure premium state and view are active on success page
        this.subService.setPremiumState(true);
        this.pvService.enable();
      }
    });
  }

  get planLabel(): string {
    return this.plan === 'yearly' ? 'Yearly Premium' : 'Monthly Premium';
  }

  logout() { this.logoutService.performLogout('/'); }
}
