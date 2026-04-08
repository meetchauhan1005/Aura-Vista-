import { Component, Input, Output, EventEmitter, HostListener, OnInit, OnDestroy, NgZone, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { UserNotificationsService, UserNotification } from './user-notifications.service';
import { SubscriptionService } from './subscription.service';
import { PremiumViewService } from './premium-view.service';
import { SearchComponent } from './search.component';
import { environment } from '../environments/environment';
import { Subscription } from 'rxjs';

export interface NavFeaturedProduct {
  id: string;
  name: string;
  price: number;
  image: string;
  category: string;
}

@Component({
  selector: 'app-shared-navbar',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchComponent],
  templateUrl: './shared-navbar.component.html',
  styleUrls: ['./shared-navbar.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SharedNavbarComponent implements OnInit, OnDestroy {
  // Derived from AuthService — NOT from @Input() to avoid NG0100
  isLoggedIn: boolean = !!localStorage.getItem('authToken');
  profileImageUrl: string | null = null;  // null = loading skeleton, '' = no image, string = URL
  userName: string = '';
  userEmail: string = '';

  // These remain as @Input() for cart/wishlist counts (set by parent)
  @Input()
  set cartItems(val: number) {
    const prev = this._cartItems;
    this._cartItems = val;
    if (this._cartInitialized && val !== prev) this.showCartBadge();
    else this._cartInitialized = true;
  }
  get cartItems(): number { return this._cartItems; }
  private _cartItems = 0;
  private _cartInitialized = false;
  @Input()
  set wishlistItems(val: number) {
    const prev = this._wishlistItems;
    this._wishlistItems = val;
    if (this._wishlistInitialized && val !== prev) this.showWishlistBadge();
    else this._wishlistInitialized = true;
  }
  get wishlistItems(): number { return this._wishlistItems; }
  private _wishlistItems = 0;
  private _wishlistInitialized = false;
  @Input() notifications: number = 0;
  @Input() currentRoute: string = '';

  @Output() cartClick = new EventEmitter<void>();
  @Output() wishlistClick = new EventEmitter<void>();
  @Output() notificationClick = new EventEmitter<void>();
  @Output() profileClick = new EventEmitter<void>();
  @Output() logoutEvent = new EventEmitter<void>();

  mobileMenuOpen: boolean = false;
  mobileCatsOpen: boolean = false;
  profileMenuOpen: boolean = false;
  searchOpen: boolean = false;
  showMegaMenu: boolean = false;
  isScrolled: boolean = false;
  isDarkTheme: boolean = false;

  toggleDarkMode() {
    this.isDarkTheme = !this.isDarkTheme;
    document.body.classList.toggle('dark-mode', this.isDarkTheme);
    localStorage.setItem('darkMode', this.isDarkTheme ? '1' : '0');
  }
  featuredProducts: NavFeaturedProduct[] = [];
  featuredLoading = true;

  isPremiumUser = false;
  premiumViewEnabled = false;
  showUpgradeModal = false;
  pvToast: string | null = null;
  private pvToastTimer: any;
  private scrollListener: () => void;
  private userSubscription?: Subscription;
  private premiumSub?: Subscription;
  private pvSub?: Subscription;

  // Notification panel
  notifPanelOpen = false;
  userNotifications: UserNotification[] = [];
  unreadCount = 0;
  private notifSub?: Subscription;
  private notifCountSub?: Subscription;
  private authPollSub?: Subscription;

  constructor(private router: Router, private authService: AuthService, private notificationService: NotificationService, private userNotifService: UserNotificationsService, private subService: SubscriptionService, private pvService: PremiumViewService, private ngZone: NgZone, private cdr: ChangeDetectorRef) {
    this.scrollListener = () => {
      const scrolled = window.scrollY > 50;
      if (scrolled !== this.isScrolled) {
        this.ngZone.run(() => {
          this.isScrolled = scrolled;
          this.cdr.markForCheck();
        });
      }
    };
  }

  ngOnInit() {
    this.isDarkTheme = localStorage.getItem('darkMode') === '1';
    document.body.classList.toggle('dark-mode', this.isDarkTheme);

    window.addEventListener('scroll', this.scrollListener, { passive: true });

    // Single source of truth: AuthService BehaviorSubject
    this.userSubscription = this.authService.currentUser$.subscribe(user => {
      this.isLoggedIn    = this.authService.isLoggedIn();
      this.userName      = user?.fullname ?? localStorage.getItem('userName') ?? '';
      this.userEmail     = user?.email    ?? localStorage.getItem('userEmail') ?? '';
      if (user) {
        const incoming = user.profileImage || '';
        if (incoming) {
          this.profileImageUrl = incoming;
        } else if (this.profileImageUrl === null) {
          this.profileImageUrl = '';
        }
        this.userNotifService.startPolling();
      } else {
        this.profileImageUrl = null;
        this.isPremiumUser   = false;
        this.userNotifService.stopPolling();
      }
      this.cdr.markForCheck();
    });
    // Premium state comes only from the SubscriptionService subject — no HTTP in subscription
    this.premiumSub = this.subService.isPremium$.subscribe(v => {
      this.isPremiumUser = v;
      if (!v && this.isLoggedIn) this.pvService.disable();
      this.cdr.markForCheck();
    });

    this.pvSub = this.pvService.enabled$.subscribe(v => {
      this.premiumViewEnabled = v;
      this.cdr.markForCheck();
    });

    // Handle blocked toggle attempts
    this.pvService.blocked$.subscribe(reason => {
      if (reason === 'guest') {
        this.router.navigate(['/login'], { queryParams: { redirect: '/' } });
      } else {
        this.showUpgradeModal = true;
      }
      this.cdr.markForCheck();
    });

    // Show toast on premium view toggle — auto-hide after 2 seconds
    this.pvService.toast$.subscribe(msg => {
      this.pvToast = msg;
      clearTimeout(this.pvToastTimer);
      this.pvToastTimer = setTimeout(() => {
        this.pvToast = null;
        this.cdr.markForCheck();
      }, 2000);
      this.cdr.markForCheck();
    });

    this.loadFeaturedProducts();

    // Subscribe to user notifications
    this.notifSub = this.userNotifService.notifications$.subscribe(list => {
      this.userNotifications = list;
      this.cdr.markForCheck();
    });
    this.notifCountSub = this.userNotifService.unreadCount$.subscribe(count => {
      this.unreadCount = count;
      this.cdr.markForCheck();
    });
  }

  private async loadFeaturedProducts() {
    try {
      const res = await fetch(`${environment.apiUrl}/furniture`);
      if (res.ok) {
        const data: any[] = await res.json();
        this.featuredProducts = data
          .filter(p => p.featured && p.image && p.image.startsWith('http'))
          .slice(0, 6)
          .map(p => ({
            id: p._id || p.id,
            name: p.name,
            price: p.price,
            image: p.image,
            category: p.category
          }));
        // fallback: if no featured products, show first 6 with images
        if (!this.featuredProducts.length) {
          this.featuredProducts = data
            .filter(p => p.image && p.image.startsWith('http'))
            .slice(0, 6)
            .map(p => ({ id: p._id || p.id, name: p.name, price: p.price, image: p.image, category: p.category }));
        }
      }
    } catch {}
    this.featuredLoading = false;
    this.cdr.markForCheck();
  }

  viewFeaturedProduct(id: string) {
    this.router.navigate(['/product', id]);
    this.showMegaMenu = false;
  }

  // Cart badge: shows for 2 seconds then hides
  cartBadgeVisible = false;
  private cartBadgeTimer: any;

  showCartBadge() {
    this.cartBadgeVisible = true;
    this.cdr.markForCheck();
    clearTimeout(this.cartBadgeTimer);
    this.cartBadgeTimer = setTimeout(() => {
      this.cartBadgeVisible = false;
      this.cdr.markForCheck();
    }, 2000);
  }

  // Wishlist badge: shows for 2 seconds then hides
  wishlistBadgeVisible = false;
  private wishlistBadgeTimer: any;

  showWishlistBadge() {
    this.wishlistBadgeVisible = true;
    this.cdr.markForCheck();
    clearTimeout(this.wishlistBadgeTimer);
    this.wishlistBadgeTimer = setTimeout(() => {
      this.wishlistBadgeVisible = false;
      this.cdr.markForCheck();
    }, 2000);
  }

  onPremiumToggleClick() {
    const userId = this.authService.getCurrentUser()?.id;
    this.pvService.tryToggle(this.isLoggedIn, this.isPremiumUser, userId);
  }

  togglePremiumView() {
    this.pvService.toggle();
  }

  goToPremium() {
    this.router.navigate(['/premium']);
    this.closeMobileMenu();
    this.profileMenuOpen = false;
  }

  ngOnDestroy() {
    window.removeEventListener('scroll', this.scrollListener);
    this.userSubscription?.unsubscribe();
    this.premiumSub?.unsubscribe();
    this.pvSub?.unsubscribe();
    this.notifSub?.unsubscribe();
    this.notifCountSub?.unsubscribe();
    this.authPollSub?.unsubscribe();
    this.userNotifService.stopPolling();
    clearTimeout(this.pvToastTimer);
    clearTimeout(this.cartBadgeTimer);
    clearTimeout(this.wishlistBadgeTimer);
  }

  onImgError(event: Event) {
    // Clear broken image so the default-avatar fallback renders immediately
    this.profileImageUrl = '';
    this.cdr.markForCheck();
    // Clear both storage tiers so stale/broken URL doesn’t persist
    localStorage.removeItem('userProfileImage');
    sessionStorage.removeItem('userProfileImage');
    // Force a fresh fetch from DB — image may have changed or URL may have expired
    const userId = this.authService.getCurrentUser()?.id;
    if (userId) {
      this.authService.refreshProfileImageFromDB(userId);
    }
  }

  navigateToHome() {
    this.router.navigate(['/']);
    this.closeMobileMenu();
  }

  navigateToProducts() {
    this.router.navigate(['/products']);
    this.closeMobileMenu();
  }

  navigateToBlog() {
    this.router.navigate(['/blog']);
    this.closeMobileMenu();
  }

  navigateToAbout() {
    this.router.navigate(['/about']);
    this.closeMobileMenu();
  }

  navigateToPremiumCollection() {
    this.router.navigate(['/premium-collection']);
    this.closeMobileMenu();
  }

  navigateToFeatured() {
    this.router.navigate(['/products'], { queryParams: { featured: 'true' } });
    this.closeMobileMenu();
    this.showMegaMenu = false;
  }

  navigateToContact() {
    this.router.navigate(['/contact']);
    this.closeMobileMenu();
  }

  selectCategory(slug: string) {
    this.router.navigate(['/category', slug]);
    this.closeMobileMenu();
    this.showMegaMenu = false;
  }

  openCart() {
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login'], { queryParams: { redirect: '/cart' } });
      return;
    }
    this.router.navigate(['/cart']);
  }

  openWishlist() {
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login'], { queryParams: { redirect: '/wishlist' } });
      return;
    }
    this.router.navigate(['/wishlist']);
  }

  onNotifHover() {
    this.notifPanelOpen = true;
    this.profileMenuOpen = false;
    this.userNotifService.fetch();
  }

  goToNotifications() {
    this.router.navigate(['/notifications']);
    this.notifPanelOpen = false;
  }

  onNotifClick(notif: UserNotification) {
    if (!notif.isRead) this.userNotifService.markRead(notif._id);
    this.notifPanelOpen = false;
    if (notif.link) this.router.navigate([notif.link]);
  }

  markAllRead() {
    this.userNotifService.markAllRead();
  }

  timeAgo(date: string): string {
    return this.userNotifService.timeAgo(date);
  }

  notifIcon(type: string): string {
    return this.userNotifService.typeIcon(type);
  }

  goToProfile() {
    this.router.navigate(['/profile']);
    this.profileMenuOpen = false;
  }

  goToOrders() {
    this.router.navigate(['/my-orders']);
    this.profileMenuOpen = false;
  }

  goToWishlist() {
    this.router.navigate(['/wishlist']);
    this.profileMenuOpen = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    const target = event.target as HTMLElement;

    if (!target.closest('.account-section')) this.profileMenuOpen = false;
    if (!target.closest('.dropdown')) this.showMegaMenu = false;
    // Close mobile menu when clicking outside the sidebar
    if (this.mobileMenuOpen && !target.closest('.mobile-menu') && !target.closest('.mobile-toggle')) {
      this.closeMobileMenu();
    }
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }

  logout() {
    this.logoutEvent.emit();
    this.profileMenuOpen = false;
  }

  toggleMobileMenu() {
    this.mobileMenuOpen = !this.mobileMenuOpen;
    if (this.mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
  }

  closeMobileMenu() {
    this.mobileMenuOpen = false;
    this.mobileCatsOpen = false;
    document.body.style.overflow = '';
  }

  isMobile(): boolean {
    return window.innerWidth <= 768;
  }

  toggleProfileMenu() {
    this.profileMenuOpen = !this.profileMenuOpen;
  }

  toggleSearch() {
    this.searchOpen = !this.searchOpen;
    document.body.style.overflow = this.searchOpen ? 'hidden' : '';
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(event: Event) {
    const keyboardEvent = event as KeyboardEvent;
    if (this.searchOpen) {
      this.toggleSearch();
    }
    if (this.mobileMenuOpen) {
      this.toggleMobileMenu();
    }
  }
}