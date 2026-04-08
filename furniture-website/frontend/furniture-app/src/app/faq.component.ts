import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';

interface FaqItem { q: string; a: string; open: boolean; }

@Component({
  selector: 'app-faq',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './faq.component.html',
  styleUrls: ['./faq.component.css']
})
export class FaqComponent implements OnInit {
  isLoggedIn = false; userProfileImage = ''; userName = ''; userEmail = '';
  cartItems = 0; wishlistItems = 0;
  constructor(private router: Router, private logoutService: LogoutService) {}
  ngOnInit() {
    this.isLoggedIn = !!localStorage.getItem('authToken');
    this.userProfileImage = localStorage.getItem('userProfileImage') || '';
    this.userName = localStorage.getItem('userName') || '';
    this.userEmail = localStorage.getItem('userEmail') || '';
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]').reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;
  }
  logout() { this.logoutService.performLogout('/'); }
  toggle(item: FaqItem) { item.open = !item.open; }

  faqOrders: FaqItem[] = [
    { q: 'How do I place an order?', a: 'Browse our product catalogue, add items to your cart, and proceed to checkout. You\'ll need to create an account or log in to complete your purchase.', open: false },
    { q: 'Can I modify or cancel my order after placing it?', a: 'You can cancel or modify your order within 24 hours of placement by contacting our support team. After 24 hours, the order may already be in processing and changes may not be possible.', open: false },
    { q: 'How will I know my order has been confirmed?', a: 'You\'ll receive an order confirmation email with your order ID and summary within a few minutes of placing your order. You can also view your order status in your account dashboard.', open: false },
    { q: 'Can I order without creating an account?', a: 'Currently, an account is required to place orders. This allows us to keep your order history, manage returns, and provide personalised support.', open: false },
    { q: 'What if an item I ordered is out of stock?', a: 'If an item becomes unavailable after your order is placed, we\'ll notify you immediately and offer a full refund or the option to wait for restocking.', open: false },
  ];

  faqShipping: FaqItem[] = [
    { q: 'How long does delivery take?', a: 'Standard delivery takes 5–7 business days for metro cities, 7–10 days for tier-2 cities, and 10–14 days for other locations. Express delivery (3–5 days) is available in select cities.', open: false },
    { q: 'Do you offer free shipping?', a: 'Yes! We offer free standard shipping on all orders above &#8377;25,000. Orders below this threshold incur a flat &#8377;499 shipping fee.', open: false },
    { q: 'Do you deliver across India?', a: 'We deliver to 18,000+ pin codes across India. Enter your pin code at checkout to confirm availability for your location.', open: false },
    { q: 'Can I track my order?', a: 'Yes. Once your order is dispatched, you\'ll receive a tracking number via email and SMS. You can also track your order in real time from your account dashboard.', open: false },
    { q: 'What happens if I miss my delivery?', a: 'Our delivery team will attempt to contact you. If you\'re unavailable, we\'ll reschedule for the next available slot. Please contact us at least 24 hours in advance if you need to reschedule.', open: false },
  ];

  faqReturns: FaqItem[] = [
    { q: 'What is your return policy?', a: 'We accept returns within 30 days of delivery for eligible items in their original, unused condition with all original packaging intact.', open: false },
    { q: 'How do I initiate a return?', a: 'Log in to your account, go to "My Orders", select the item, and click "Request Return". Our team will review your request within 2 business days.', open: false },
    { q: 'Is return shipping free?', a: 'Return pickup is free for defective or incorrect items. For change-of-mind returns, a &#8377;499 logistics fee applies.', open: false },
    { q: 'How long does a refund take?', a: 'Refunds are processed within 5–7 business days after we receive and inspect the returned item. The timeline varies by payment method.', open: false },
    { q: 'Can I exchange a product instead of returning it?', a: 'Yes, we offer exchanges for a different colour, size, or product within 30 days of delivery. Visit our Returns & Exchanges page for full details.', open: false },
  ];

  faqProducts: FaqItem[] = [
    { q: 'Are your products made from solid wood?', a: 'Many of our products use solid wood construction. Each product page clearly states the materials used. Look for the "Solid Wood" tag or check the specifications section.', open: false },
    { q: 'Do you offer customisation options?', a: 'Yes, select products are available in custom sizes, colours, and finishes. Look for the "Customisable" badge on product pages or contact us for bespoke requests.', open: false },
    { q: 'How do I care for my furniture?', a: 'Care instructions are included with every product and available on the product page. Generally, avoid direct sunlight, use coasters, and clean with a dry or slightly damp cloth.', open: false },
    { q: 'Are product dimensions accurate?', a: 'Yes, all dimensions listed are accurate to within ±2cm. We recommend measuring your space carefully before ordering. Our team can also assist with space planning.', open: false },
    { q: 'Do products require assembly?', a: 'Some products require assembly and come with detailed instructions and all necessary hardware. Professional assembly is available as an add-on service at checkout.', open: false },
  ];

  faqPayments: FaqItem[] = [
    { q: 'What payment methods do you accept?', a: 'We accept credit and debit cards (Visa, Mastercard, Amex), UPI, Net Banking, digital wallets (Paytm, PhonePe, Google Pay), EMI, and Cash on Delivery.', open: false },
    { q: 'Is it safe to pay on your website?', a: 'Absolutely. All payments are processed through Razorpay, a PCI-DSS compliant payment gateway. Your card details are never stored on our servers.', open: false },
    { q: 'Can I pay in instalments (EMI)?', a: 'Yes, EMI options are available on orders above &#8377;5,000 through select banks and credit cards. EMI options are displayed at checkout based on your card.', open: false },
    { q: 'Is Cash on Delivery available?', a: 'COD is available for orders up to &#8377;50,000 in select locations. Availability is shown at checkout based on your pin code.', open: false },
    { q: 'What if my payment fails?', a: 'If your payment fails, your order will not be placed. Please try again with a different payment method or contact your bank. If the amount was debited, it will be refunded within 5–7 business days.', open: false },
  ];

  faqAccount: FaqItem[] = [
    { q: 'How do I create an account?', a: 'Click "Sign Up" on the top navigation bar, enter your name, email, and password, and verify your email address. You can also sign up using your Google account.', open: false },
    { q: 'I forgot my password. What should I do?', a: 'Click "Forgot Password" on the login page and enter your registered email address. You\'ll receive a password reset link within a few minutes.', open: false },
    { q: 'How do I update my address or contact details?', a: 'Log in to your account, go to "Profile Settings", and update your personal information. Changes are saved immediately.', open: false },
    { q: 'Can I delete my account?', a: 'Yes, you can request account deletion by contacting our support team at privacy@auravista.com. Please note that order history required for legal purposes will be retained for 7 years.', open: false },
  ];
}
