import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, catchError, of } from 'rxjs';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { FurnitureService } from './furniture.service';
import { AuthService } from './auth.service';
import { CheckoutService } from './checkout.service';
import { FeatureFlagsService } from './feature-flags.service';
import { SubscriptionService } from './subscription.service';
import { environment } from '../environments/environment';

declare var Razorpay: any;

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.css']
})
export class CheckoutComponent implements OnInit {
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;

  isPremiumUser = false;
  readonly PREMIUM_DELIVERY_CHARGE = 0;
  readonly STANDARD_DELIVERY_CHARGE = 99;

  checkoutForm: FormGroup;
  cartProducts: any[] = [];
  subtotal = 0;
  shipping = 500;
  tax = 0;
  total = 0;
  
  selectedPayment = 'card';
  selectedDelivery = 'standard';
  isProcessing = false;
  orderSuccess = false;
  paymentError = false;
  errorMessage = '';
  orderId = '';
  couponDiscount = 0;
  couponMessage = '';
  couponApplied = false;
  redirectCountdown = 5;
  addressExpanded = false;
  private countdownInterval: any;

  deliveryOptions = [
    {
      id: 'standard',
      name: 'Standard Delivery',
      time: '5–7 business days',
      price: 99,
      icon: 'fas fa-truck',
      description: 'Reliable delivery to your doorstep'
    },
    {
      id: 'express',
      name: 'Express Delivery',
      time: '2–3 business days',
      price: 299,
      icon: 'fas fa-shipping-fast',
      description: 'Faster delivery with live tracking'
    },
    {
      id: 'premium',
      name: 'Priority Delivery',
      time: 'Next business day',
      price: 599,
      icon: 'fas fa-rocket',
      description: 'Priority handling & guaranteed next-day'
    }
  ];

  private allPaymentMethods = [
    { id: 'card',       name: 'Credit/Debit Card', icon: 'fas fa-credit-card',     description: 'Visa, Mastercard, RuPay, American Express', popular: true,  flagKey: 'cardEnabled' },
    { id: 'upi',        name: 'UPI Payment',       icon: 'fas fa-mobile-alt',      description: 'PhonePe, Google Pay, Paytm, BHIM',          popular: true,  flagKey: 'upiEnabled' },
    { id: 'netbanking', name: 'Net Banking',        icon: 'fas fa-university',      description: 'All major banks supported',                 popular: false, flagKey: 'netBankingEnabled' },
    { id: 'wallet',     name: 'Digital Wallet',     icon: 'fas fa-wallet',          description: 'Paytm, PhonePe, Amazon Pay',                popular: false, flagKey: 'walletEnabled' },
    { id: 'emi',        name: 'EMI Options',        icon: 'fas fa-calendar-alt',    description: 'No cost EMI available',                     popular: false, flagKey: 'emiEnabled' },
    { id: 'cod',        name: 'Cash on Delivery',   icon: 'fas fa-money-bill-wave', description: 'Pay when you receive',                      popular: false, flagKey: 'cod' }
  ];
  paymentMethods = [...this.allPaymentMethods];

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private furnitureService: FurnitureService,
    private checkoutService: CheckoutService,
    private authService: AuthService,
    private featureFlags: FeatureFlagsService,
    private subService: SubscriptionService
  ) {
    this.checkoutForm = this.fb.group({
      // Shipping Information
      fullName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required]],
      address: ['', [Validators.required]],
      city: ['', [Validators.required]],
      state: ['', [Validators.required]],
      pincode: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      
      // Payment Information
      cardNumber: [''],
      expiryDate: [''],
      cvv: [''],
      cardName: [''],
      
      // UPI Details
      upiId: [''],
      
      // Net Banking
      bankName: [''],
      
      // EMI Details
      emiTenure: [''],
      
      // Wallet
      walletType: [''],

      // Checkout controls
      couponCode: [''],
      paymentMethod: ['card', [Validators.required]],
      deliveryOption: ['standard', [Validators.required]]
    });
  }

  ngOnInit() {
    window.scrollTo(0, 0);
    this.checkAuthStatus();
    this.loadCartItems();
    this.loadUserProfile();

    // Read premium state immediately from localStorage (set by SubscriptionService)
    this.isPremiumUser = localStorage.getItem('isPremiumUser') === 'true';
    this.calculateTotals();

    // Stay in sync with SubscriptionService BehaviorSubject (already has cached value)
    this.subService.isPremium$.subscribe(isPremium => {
      this.isPremiumUser = isPremium;
      this.calculateTotals();
      this.cdr.detectChanges();
    });

    // Also fetch fresh status from server in background
    const userId = localStorage.getItem('userId') || localStorage.getItem('googleId');
    if (userId) {
      this.subService.getStatus(userId).subscribe({ error: () => {} });
    }

    // Filter payment methods based on feature flags + payment gateway settings
    forkJoin({
      flags: this.featureFlags.load(),
      gateway: this.furnitureService.getPaymentGatewaySettings().pipe(catchError(() => of({})))
    }).subscribe(({ flags, gateway }) => {
      const merged = { ...flags, ...gateway };
      const onlineEnabled = merged['payments'] !== false;
      this.paymentMethods = this.allPaymentMethods.filter(m => {
        if (m.id === 'cod') return merged['cod'] !== false && merged['codEnabled'] !== false;
        return onlineEnabled && merged[m.flagKey] !== false;
      });
      if (!this.paymentMethods.find(m => m.id === this.selectedPayment)) {
        this.selectedPayment = this.paymentMethods[0]?.id || 'cod';
        this.selectPayment(this.selectedPayment);
      }
      this.cdr.detectChanges();
    });

    // Ensure validators are in sync with the selected payment method
    this.selectPayment(this.selectedPayment);

    // Keep the component state in sync with form values
    this.checkoutForm.get('paymentMethod')?.valueChanges.subscribe(val => {
      if (val && val !== this.selectedPayment) {
        this.selectedPayment = val;
        this.selectPayment(val);
      }
    });

    this.checkoutForm.get('deliveryOption')?.valueChanges.subscribe(val => {
      if (val) {
        this.selectedDelivery = val;
        this.calculateTotals();
      }
    });

    // Subscribe to AuthService currentUser changes for real-time updates
    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.userProfileImage = user.profileImage || localStorage.getItem('userProfileImage') || '';
        this.userName = user.fullname || localStorage.getItem('userName') || 'User';
        this.userEmail = user.email || localStorage.getItem('userEmail') || 'user@example.com';
        this.cdr.detectChanges();
      }
    });
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }

    this.userProfileImage = localStorage.getItem('userProfileImage') || '';
    this.userName = localStorage.getItem('userName') || 'User';
    this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
    
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);
    
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    this.wishlistItems = wishlist.length;
    
    this.notifications = parseInt(localStorage.getItem('notifications') || '0');
  }

  loadCartItems() {
    this.cartProducts = JSON.parse(localStorage.getItem('cart') || '[]');
    if (this.cartProducts.length === 0) {
      this.router.navigate(['/cart']);
      return;
    }
    this.calculateTotals();
  }

  loadUserProfile() {
    this.checkoutForm.patchValue({
      fullName: this.userName,
      email: this.userEmail
    });
  }

  calculateTotals() {
    this.subtotal = this.cartProducts.reduce((total, item) => total + (item.price * item.quantity), 0);
    const selectedDeliveryOption = this.deliveryOptions.find(option => option.id === this.selectedDelivery);
    // Premium users get free delivery on standard option
    if (this.isPremiumUser && this.selectedDelivery === 'standard') {
      this.shipping = 0;
    } else {
      this.shipping = selectedDeliveryOption ? selectedDeliveryOption.price : this.STANDARD_DELIVERY_CHARGE;
    }
    this.tax = Math.round(this.subtotal * 0.18);
    this.total = this.subtotal + this.shipping + this.tax - this.couponDiscount;
  }

  applyCoupon() {
    const code = this.checkoutForm.get('couponCode')?.value?.toString().trim();
    if (!code) {
      return;
    }

    this.furnitureService.validateCoupon(code, this.subtotal).subscribe({
      next: (res: any) => {
        this.couponDiscount = res.discount || 0;
        this.couponApplied = true;
        this.couponMessage = `Coupon applied! You save ₹${this.couponDiscount.toLocaleString('en-IN')}`;
        this.calculateTotals();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.couponDiscount = 0;
        this.couponApplied = false;
        this.couponMessage = err.error?.message || 'Invalid coupon code';
        this.calculateTotals();
        this.cdr.detectChanges();
      }
    });
  }

  removeCoupon() {
    this.checkoutForm.get('couponCode')?.setValue('');
    this.couponDiscount = 0;
    this.couponApplied = false;
    this.couponMessage = '';
    this.calculateTotals();
  }

  selectDelivery(deliveryId: string) {
    this.selectedDelivery = deliveryId;
    this.checkoutForm.get('deliveryOption')?.setValue(deliveryId);
    this.calculateTotals();
  }

  selectPayment(method: string) {
    this.selectedPayment = method;
    this.checkoutForm.get('paymentMethod')?.setValue(method, { emitEvent: false });

    // Clear all payment validators first
    this.clearPaymentValidators();

    // Set validators based on payment method
    switch (method) {
      case 'card':
        this.setCardValidators();
        break;
      case 'upi':
        this.checkoutForm.get('upiId')?.setValidators([Validators.required, Validators.pattern(/^[\w.-]+@[\w.-]+$/)]);
        break;
      case 'netbanking':
        this.checkoutForm.get('bankName')?.setValidators([Validators.required]);
        break;
      case 'emi':
        this.setCardValidators();
        this.checkoutForm.get('emiTenure')?.setValidators([Validators.required]);
        break;
      case 'wallet':
        this.checkoutForm.get('walletType')?.setValidators([Validators.required]);
        break;
    }

    this.updateValidators();
  }

  private clearPaymentValidators() {
    ['cardNumber', 'expiryDate', 'cvv', 'cardName', 'upiId', 'bankName', 'emiTenure', 'walletType'].forEach(field => {
      this.checkoutForm.get(field)?.clearValidators();
    });
  }

  private setCardValidators() {
    this.checkoutForm.get('cardNumber')?.setValidators([Validators.required, Validators.pattern(/^\d{16}$/)]);
    this.checkoutForm.get('expiryDate')?.setValidators([Validators.required]);
    this.checkoutForm.get('cvv')?.setValidators([Validators.required, Validators.pattern(/^\d{3}$/)]);
    this.checkoutForm.get('cardName')?.setValidators([Validators.required]);
  }

  private updateValidators() {
    ['cardNumber', 'expiryDate', 'cvv', 'cardName', 'upiId', 'bankName', 'emiTenure', 'walletType'].forEach(field => {
      this.checkoutForm.get(field)?.updateValueAndValidity();
    });
  }

  placeOrder() {
    if (this.checkoutForm.invalid) {
      this.checkoutForm.markAllAsTouched();
      return;
    }

    this.isProcessing = true;
    this.paymentError = false;
    this.errorMessage = '';
    this.cdr.detectChanges();

    const payload = this.buildOrderPayload();

    this.checkoutService.createOrder(payload).subscribe({
      next: (res: any) => {
        this.orderId = res.orderId;

        if (this.selectedPayment === 'cod') {
          this.handleOrderSuccess({ ...res, status: 'pending' });
        } else {
          this.launchRazorpayCheckout(res);
        }
      },
      error: (err: any) => {
        this.isProcessing = false;
        this.paymentError = true;
        this.errorMessage = err.error?.message || 'Unable to create order. Please try again.';
        this.cdr.detectChanges();
      }
    });
  }

  private buildOrderPayload() {
    return {
      userId: localStorage.getItem('userId') || localStorage.getItem('googleId'),
      customerName: this.checkoutForm.get('fullName')?.value,
      customerEmail: this.checkoutForm.get('email')?.value,
      phone: this.checkoutForm.get('phone')?.value,
      shippingAddress: `${this.checkoutForm.get('address')?.value}, ${this.checkoutForm.get('city')?.value}, ${this.checkoutForm.get('state')?.value} - ${this.checkoutForm.get('pincode')?.value}`,
      items: this.cartProducts.map(item => ({
        productId: item.id || item._id,
        name: item.name,
        category: item.category,
        price: item.price,
        quantity: item.quantity,
        image: item.image || item.images?.[0] || item.thumbnail
      })),
      subtotal: this.subtotal,
      shipping: this.shipping,
      deliveryCharge: this.shipping,
      isPremiumApplied: this.isPremiumUser && this.selectedDelivery === 'standard',
      tax: this.tax,
      total: this.total,
      paymentMethod: this.selectedPayment,
      deliveryOption: this.selectedDelivery,
      couponCode: this.checkoutForm.get('couponCode')?.value,
      couponDiscount: this.couponDiscount
    };
  }

  private launchRazorpayCheckout(orderResponse: any) {
    if (typeof Razorpay === 'undefined') {
      this.paymentError = true;
      this.errorMessage = 'Payment gateway is currently unavailable. Please try again later.';
      this.isProcessing = false;
      this.cdr.detectChanges();
      return;
    }

    const options: any = {
      key: environment.razorpayKey,
      amount: orderResponse.amount || Math.round(this.total * 100),
      currency: orderResponse.currency || 'INR',
      name: 'Aura Vista Furniture',
      description: 'Secure Checkout',
      image: environment.razorpayImageUrl,
      order_id: orderResponse.razorpayOrderId,
      prefill: {
        name: this.checkoutForm.get('fullName')?.value,
        email: this.checkoutForm.get('email')?.value,
        contact: this.checkoutForm.get('phone')?.value
      },
      theme: { color: '#8B4513' },
      handler: (response: any) => this.handleRazorpaySuccess(orderResponse.orderId, response),
      modal: {
        ondismiss: () => {
          this.isProcessing = false;
          this.router.navigate(['/payment-failed'], {
            queryParams: { message: 'Payment was cancelled.', orderId: orderResponse.orderId }
          });
        }
      },
      ...this.getPaymentMethodConfig()
    };

    try {
      const rzp = new Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        this.isProcessing = false;
        const msg = resp.error?.description || 'Payment failed. Please try again.';
        this.router.navigate(['/payment-failed'], {
          queryParams: { message: msg, code: resp.error?.code || '', orderId: orderResponse.orderId }
        });
      });
      rzp.open();
    } catch (error) {
      console.error('Razorpay initialization error', error);
      this.paymentError = true;
      this.errorMessage = 'Payment initialization failed. Please reload and try again.';
      this.isProcessing = false;
      this.cdr.detectChanges();
    }
  }

  private getPaymentMethodConfig() {
    const methodMap: Record<string, string> = {
      card: 'card', upi: 'upi', netbanking: 'netbanking',
      wallet: 'wallet', emi: 'emi'
    };
    const method = methodMap[this.selectedPayment] || 'card';
    const config: any = {
      config: {
        display: {
          preferences: { show_default_blocks: false },
          blocks: { [method]: { name: method, instruments: [{ method }] } },
          sequence: [method]
        }
      }
    };
    if (this.selectedPayment === 'upi') {
      config.prefill = { vpa: this.checkoutForm.get('upiId')?.value };
    }
    return config;
  }

  private handleRazorpaySuccess(orderId: string, response: any) {
    this.checkoutService.verifyPayment({
      orderId,
      razorpayPaymentId: response.razorpay_payment_id,
      razorpayOrderId: response.razorpay_order_id,
      razorpaySignature: response.razorpay_signature
    }).subscribe({
      next: () => {
        this.handleOrderSuccess({
          orderId,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpayOrderId: response.razorpay_order_id,
          razorpaySignature: response.razorpay_signature,
          amount: this.total
        });
      },
      error: (err: any) => {
        this.paymentError = true;
        this.errorMessage = err.error?.message || 'Payment verification failed. Please contact support.';
        this.isProcessing = false;
        this.cdr.detectChanges();
      }
    });
  }

  private handleOrderSuccess(orderData: any) {
    this.orderSuccess = true;
    this.isProcessing = false;
    localStorage.removeItem('cart');
    localStorage.setItem('cartItems', '0');
    this.persistOrderLocally(orderData);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.startRedirectCountdown();
    this.cdr.detectChanges();
  }

  private persistOrderLocally(orderData: any) {
    const form = this.checkoutForm.value;
    const orders = JSON.parse(localStorage.getItem('orders') || '[]');
    orders.unshift({
      orderId:         this.orderId || orderData.orderId,
      orderDate:       new Date().toISOString(),
      status:          this.selectedPayment === 'cod' ? 'pending' : 'processing',
      paymentMethod:   this.selectedPayment,
      deliveryOption:  this.selectedDelivery,
      subtotal:        this.subtotal,
      shipping:        this.shipping,
      tax:             this.tax,
      couponDiscount:  this.couponDiscount,
      couponCode:      form.couponCode || '',
      total:           this.total,
      customerName:    form.fullName,
      customerEmail:   form.email,
      phone:           form.phone,
      shippingAddress: {
        fullName: form.fullName,
        address:  form.address,
        city:     form.city,
        state:    form.state,
        pincode:  form.pincode,
        phone:    form.phone,
        email:    form.email
      },
      items: this.cartProducts.map(item => ({
        productId: item.id || item._id,
        name:      item.name,
        category:  item.category,
        price:     item.price,
        quantity:  item.quantity,
        image:     item.image || item.images?.[0] || ''
      })),
      razorpayPaymentId: orderData.razorpayPaymentId || '',
      razorpayOrderId:   orderData.razorpayOrderId   || '',
      returnEligible:    false,
      returns:           []
    });
    localStorage.setItem('orders', JSON.stringify(orders));
  }

  private startRedirectCountdown() {
    this.redirectCountdown = 5;
    this.countdownInterval = setInterval(() => {
      this.redirectCountdown--;
      this.cdr.detectChanges();
      if (this.redirectCountdown <= 0) {
        clearInterval(this.countdownInterval);
        this.router.navigate(['/my-orders']);
      }
    }, 1000);
  }

  cancelRedirect() {
    clearInterval(this.countdownInterval);
    this.redirectCountdown = 0;
  }

  continueShopping() {
    this.router.navigate(['/products']);
  }

  viewOrder() {
    this.router.navigate(['/my-orders']);
  }

  getCurrentDateTime(): string {
    return new Date().toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getEstimatedShipping(): string {
    const date = new Date();
    date.setDate(date.getDate() + 2);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short'
    });
  }

  getEstimatedDelivery(): string {
    const selectedDeliveryOption = this.deliveryOptions.find(option => option.id === this.selectedDelivery);
    const days = selectedDeliveryOption?.id === 'premium' ? 1 : selectedDeliveryOption?.id === 'express' ? 3 : 7;
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short'
    });
  }

  onSearch(query: string) {}
  openCart() { this.router.navigate(['/cart']); }
  openWishlist() { this.router.navigate(['/wishlist']); }
  openNotifications() {}
  goToProfile() { this.router.navigate(['/profile']); }
  goToPremium() { this.router.navigate(['/premium']); }
  logout() { localStorage.clear(); this.router.navigate(['/']); }
  onNewsletterSubscribe(email: string) {}
}