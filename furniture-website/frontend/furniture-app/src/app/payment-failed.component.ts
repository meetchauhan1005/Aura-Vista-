import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';

@Component({
  selector: 'app-payment-failed',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './payment-failed.component.html',
  styleUrls: ['./payment-failed.component.css']
})
export class PaymentFailedComponent implements OnInit {
  cartItems    = 0;
  wishlistItems = 0;
  errorCode    = '';
  errorMessage = '';
  orderId      = '';

  readonly reasons = [
    { icon: 'fas fa-credit-card', title: 'Incorrect Card Details',  desc: 'Card number, expiry, or CVV may be wrong.' },
    { icon: 'fas fa-wifi',        title: 'Network Interruption',     desc: 'Your connection dropped during the transaction.' },
    { icon: 'fas fa-ban',         title: 'Bank Declined',            desc: 'Your bank blocked the transaction for security.' },
    { icon: 'fas fa-clock',       title: 'Session Timeout',          desc: 'The payment session expired before completion.' }
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private logoutService: LogoutService
  ) {}

  ngOnInit() {
    window.scrollTo(0, 0);
    this.cartItems    = JSON.parse(localStorage.getItem('cart') || '[]')
                          .reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;

    this.route.queryParams.subscribe(p => {
      this.errorCode    = p['code']    || '';
      this.errorMessage = p['message'] || 'Your payment could not be processed.';
      this.orderId      = p['orderId'] || '';
    });
  }

  retryPayment()     { this.router.navigate(['/checkout']); }
  continueShopping() { this.router.navigate(['/products']); }
  goHome()           { this.router.navigate(['/']); }
  goOrders()         { this.router.navigate(['/my-orders']); }
  goSupport()        { this.router.navigate(['/support']); }
  logout()           { this.logoutService.performLogout('/'); }
}
