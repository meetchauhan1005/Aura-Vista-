import { Component, OnInit, AfterViewInit, OnDestroy, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { FurnitureService } from './furniture.service';
import { DataCacheService } from './data-cache.service';
import { ImageService } from './image.service';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';
import { AuthService } from './auth.service';
import { PremiumViewService } from './premium-view.service';
import { SubscriptionService } from './subscription.service';
import { CATEGORIES } from './categories';
import { environment } from '../environments/environment';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { FeatureFlagsService } from './feature-flags.service';

declare var bootstrap: any;

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css', './home-user.css']
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  title = 'AURA VISTA FURNITURE';
  furniture: any[] = [];
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;
  searchQuery = '';
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  newsletterEmail = '';
  showWelcomeBanner = false;
  wishlist: any[] = [];
  showLookbook = false;
  lookbookItems: any[] = [];
  currentBookIndex = 0;
  bookPages: { url: string; type: string }[] = [];
  bookPage = 0;
  pageEntering = false;

  flags: Record<string, boolean> = {};

  get showLookbookSection(): boolean { return this.flags['lookbook'] !== false; }
  get showProductsSection(): boolean { return this.flags['product_listings'] !== false; }
  get showReviewsSection(): boolean  { return this.flags['product_reviews'] !== false; }
  get showNewsletterSection(): boolean { return this.flags['newsletter'] !== false; }
  get cartEnabled(): boolean  { return this.flags['shopping_cart'] !== false; }
  get wishlistEnabled(): boolean { return this.flags['wishlist'] !== false; }

  get currentBook(): any { return this.lookbookItems[this.currentBookIndex] || null; }

  categories: any[] = [];

  private loadCategoriesFromApi() {
    this.furnitureService.getCategories().subscribe({
      next: (cats: any[]) => {
        if (cats && cats.length) {
          const seen = new Set<string>();
          this.categories = cats
            .filter(c => c.status === 'Active')
            .filter(c => c.image && !c.image.includes('img-fallback'))
            .filter(c => {
              const key = (c.name || '').toLowerCase().trim();
              return seen.has(key) ? false : (seen.add(key), true);
            });
        } else {
          this.categories = CATEGORIES;
        }
        Promise.resolve().then(() => this.cdr.detectChanges());
      },
      error: () => { this.categories = CATEGORIES; Promise.resolve().then(() => this.cdr.detectChanges()); }
    });
  }

  galleryImages = [
    { url: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&h=400&fit=crop&q=80', alt: 'Living Room' },
    { url: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=400&h=400&fit=crop&q=80', alt: 'Bedroom' },
    { url: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=400&h=400&fit=crop&q=80', alt: 'Interior' },
    { url: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=400&h=400&fit=crop&q=80', alt: 'Dining' },
    { url: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=400&fit=crop&q=80', alt: 'Sofa' },
    { url: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=400&h=400&fit=crop&q=80', alt: 'Office' }
  ];

  // ── Premium View ──
  isPremiumView = false;
  isPremiumUser = false;
  private pvSub?: Subscription;
  private premiumSub?: Subscription;

  // Premium hero content
  readonly premiumHero = {
    eyebrow: '✦ Exclusive Members Collection · 2026',
    headline: 'Luxury Living',
    accent: 'Redefined',
    subline: 'Curated exclusively for our premium members — where opulence meets craftsmanship.',
    support: 'Unlock access to limited-edition pieces, white-glove delivery, and bespoke design consultations reserved only for Aura Vista Premium members.',
    cta: 'Shop Exclusive Collection'
  };

  readonly standardHero = {
    eyebrow: 'New Season · 2026 Collection',
    headline: 'Design a Home',
    accent: 'That Inspires',
    subline: 'Discover thoughtfully crafted furniture that blends comfort, craftsmanship, and modern living.',
    support: 'From statement pieces to everyday essentials, our collections are designed to elevate your space with timeless style.',
    cta: 'Explore Collection'
  };

  get hero() { return this.isPremiumView ? this.premiumHero : this.standardHero; }

  constructor(private furnitureService: FurnitureService, private router: Router, private logoutService: LogoutService, private authService: AuthService, private cdr: ChangeDetectorRef, private dataCache: DataCacheService, private featureFlags: FeatureFlagsService, private imageService: ImageService, private pvService: PremiumViewService, private subService: SubscriptionService) {
    // Synchronous init — first render sees correct values immediately
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
    }
    // Hydrate flags from service snapshot (already loaded from localStorage)
    this.flags = this.featureFlags.snapshot;
  }

  ngOnInit() {
    window.scrollTo(0, 0);

    // Subscribe to premium view toggle
    this.pvSub = this.pvService.enabled$.subscribe(v => {
      this.isPremiumView = v;
      Promise.resolve().then(() => this.cdr.detectChanges());
    });

    // Subscribe to premium user status
    this.premiumSub = this.subService.isPremium$.subscribe(v => {
      this.isPremiumUser = v;
      Promise.resolve().then(() => this.cdr.detectChanges());
    });

    // Show toast on toggle — now handled globally by shared-navbar
    this.pvService.toast$.subscribe(() => {});

    this.featureFlags.load().subscribe(flags => {
      this.flags = flags;
      this.cdr.detectChanges();
    });
    // Fire all data fetches in parallel on init
    this.loadFeaturedProducts();
    this.loadLookbookItems();
    this.loadFeaturedReviews();
    this.loadCategoriesFromApi();
    this.checkAuthStatus();
    
    // Subscribe to AuthService currentUser changes for real-time updates
    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.userProfileImage = user.profileImage || localStorage.getItem('userProfileImage') || '';
        this.userName = user.fullname || localStorage.getItem('userName') || 'User';
        this.userEmail = user.email || localStorage.getItem('userEmail') || 'user@example.com';
        Promise.resolve().then(() => this.cdr.detectChanges());
      }
    });
    
    // Re-check auth on every navigation so state is always fresh after login/logout
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.checkAuthStatus();
      Promise.resolve().then(() => this.cdr.detectChanges());
    });
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;

    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
      this.notifications = parseInt(localStorage.getItem('notifications') || '0');

      const cart = JSON.parse(localStorage.getItem('cart') || '[]');
      this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);

      const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
      this.wishlistItems = wishlist.length;
      this.wishlist = wishlist;

      if (!this.userProfileImage) {
        this.fetchUserProfile();
      }
    } else {
      this.userProfileImage = '';
      this.userName = '';
      this.userEmail = '';
    }
  }

  async fetchUserProfile() {
    const userData = localStorage.getItem('userData');
    if (userData) {
      const user = JSON.parse(userData);
      try {
        const response = await fetch(`${environment.apiUrl}/profile/${user.id}`);
        const profileData = await response.json();
        if (profileData.profileImage) {
          this.userProfileImage = profileData.profileImage;
          localStorage.setItem('userProfileImage', profileData.profileImage);
        }
      } catch (error) {
        console.log('Could not fetch profile image');
      }
    }
  }

  ngAfterViewInit() {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); observer.unobserve(e.target); } }),
      { threshold: 0.12 }
    );
    document.querySelectorAll('.fade-in-up').forEach(el => observer.observe(el));
  }

  productsLoading = true;
  reviewsLoading = true;
  featuredReviews: any[] = [];

  loadFeaturedProducts() {
    // 1. Render instantly from localStorage cache (synchronous)
    const cached = this.dataCache.featuredProducts;
    if (cached.length > 0) {
      this.furniture = cached;
      this.productsLoading = false;
    }

    // 2. Subscribe for live updates from the BehaviorSubject
    this.dataCache.featuredProducts$.subscribe((data: any[]) => {
      if (data.length > 0) {
        this.furniture = data;
        this.productsLoading = false;
        Promise.resolve().then(() => this.cdr.detectChanges());
      }
    });
  }

  loadFeaturedReviews() {
    this.reviewsLoading = true;
    this.dataCache.getCached<any[]>(
      `${environment.apiUrl}/reviews/featured`,
      'cachedFeaturedReviews'
    ).subscribe({
      next: (data) => {
        this.featuredReviews = data || [];
        this.reviewsLoading = false;
        Promise.resolve().then(() => this.cdr.detectChanges());
      },
      error: () => { this.reviewsLoading = false; }
    });
  }

  loadLookbookItems() {
    // Fetch lookbook items from API
    fetch(`${environment.apiUrl}/lookbook`)
      .then(response => response.json())
      .then(data => {
        this.lookbookItems = data.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
        Promise.resolve().then(() => this.cdr.detectChanges());
      })
      .catch(error => {
        console.error('Error loading lookbook items:', error);
        // Fallback to default lookbook items if API fails
        this.lookbookItems = [
          {
            title: 'The Linen Cloud Sofa',
            description: 'Sink into comfort with our signature sofa crafted in natural linen with solid oak legs.',
            category: 'Living Room',
            image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=700&h=900&fit=crop&q=85',
            featured: true,
            order: 0
          },
          {
            title: 'Serene Sleep Collection',
            description: 'Walnut bed frames and soft linen bedding for restful, beautiful nights.',
            category: 'Bedroom',
            image: 'https://images.unsplash.com/photo-1616594039964-ae9021a400a0?w=700&h=500&fit=crop&q=85',
            featured: false,
            order: 1
          },
          {
            title: 'The Gather Table',
            description: 'A solid oak dining table that turns every meal into a cherished moment.',
            category: 'Dining',
            image: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=700&h=500&fit=crop&q=85',
            featured: false,
            order: 2
          }
        ];
        Promise.resolve().then(() => this.cdr.detectChanges());
      });
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }

  logout() {
    this.logoutService.performLogout('/');
    this.isLoggedIn = false;
    this.userProfileImage = '';
    this.userName = '';
    this.userEmail = '';
    this.cartItems = 0;
    this.wishlistItems = 0;
  }

  shopNow() {
    if (this.isLoggedIn) {
      this.router.navigate(['/products']);
    } else {
      this.router.navigate(['/signup']);
    }
  }

  navigateToHome() {}
  navigateToProducts() {
    this.router.navigate(['/products']);
  }
  navigateToFeatured() {
    this.router.navigate(['/products'], { queryParams: { featured: 'true' } });
  }
  navigateToBlog() {
    this.router.navigate(['/blog']);
  }
  navigateToContact() {
    this.router.navigate(['/contact']);
  }
  
  openCart() {
    if (!this.cartEnabled) return;
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    this.router.navigate(['/cart']);
  }

  openWishlist() {
    if (!this.wishlistEnabled) return;
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    this.router.navigate(['/wishlist']);
  }

  getProductImage(product: any): string {
    return this.imageService.resolve(product);
  }
  
  openNotifications() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    console.log('Opening notifications...');
    // You can create a notifications component and navigate to it
    // this.router.navigate(['/notifications']);
  }

  get featuredFurniture(): any[] { return this.furniture.filter(p => p.featured); }
  get simpleFurniture(): any[] { return this.furniture.filter(p => !p.featured); }

  get totalItems(): number {
    return this.categories.reduce((sum, cat) => sum + cat.itemCount, 0);
  }

  trackByCategory(index: number, category: any): any {
    return category.id;
  }
  
  onSearch(query: string) {
    if (query.trim()) {
      console.log('Searching for:', query);
      // Implement search functionality
    }
  }

  onNewsletterSubscribe(email: string) {
    console.log('Newsletter subscription:', email);
    // Implement newsletter subscription
  }

  subscribeNewsletter() {
    if (!this.newsletterEmail.trim() || !this.isValidEmail(this.newsletterEmail)) {
      return; // invalid email — UI should show inline validation
    }
    fetch(`${environment.apiUrl}/subscribers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: this.newsletterEmail, name: this.userName || '' })
    }).then(() => {
      this.newsletterEmail = '';
    }).catch(err => console.error('Newsletter subscription failed', err));
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  selectCategory(slug: string) {
    this.router.navigate(['/category', slug]);
  }

  viewProduct(productId: number) {
    this.router.navigate(['/product', productId]);
  }

  addToCart(item?: any) {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    if (item) {
      const cart = JSON.parse(localStorage.getItem('cart') || '[]');
      const existingItem = cart.find((cartItem: any) => cartItem.id === item.id);
      
      if (existingItem) {
        existingItem.quantity++;
      } else {
        cart.push({ ...item, quantity: 1 });
      }
      
      localStorage.setItem('cart', JSON.stringify(cart));
      this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);
      localStorage.setItem('cartItems', this.cartItems.toString());
    }
  }

  isInWishlist(item: any): boolean {
    return this.wishlist.some((w: any) => w.id === item.id || w.id === item._id);
  }

  addToWishlist(item?: any) {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    if (item) {
      const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
      const idx = wishlist.findIndex((w: any) => w.id === item.id || w.id === item._id);
      if (idx > -1) {
        wishlist.splice(idx, 1);
      } else {
        wishlist.push(item);
      }
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      this.wishlist = wishlist;
      this.wishlistItems = wishlist.length;
      localStorage.setItem('wishlistItems', this.wishlistItems.toString());
      this.cdr.detectChanges();
    }
  }

  // Hero Slider Methods - Removed in new design
  // currentSlideIndex = 0;
  // private slideInterval: any;

  // ngOnDestroy() {
  //   if (this.slideInterval) {
  //     clearInterval(this.slideInterval);
  //   }
  // }

  // startSlideShow() {
  //   this.slideInterval = setInterval(() => {
  //     this.nextSlide();
  //   }, 5000);
  // }

  // prevSlide() {
  //   this.currentSlideIndex = (this.currentSlideIndex - 1 + 3) % 3;
  //   this.updateSlides();
  // }

  // nextSlide() {
  //   this.currentSlideIndex = (this.currentSlideIndex + 1) % 3;
  //   this.updateSlides();
  // }

  // goToSlide(index: number) {
  //   this.currentSlideIndex = index;
  //   this.updateSlides();
  // }

  // private updateSlides() {
  //   const slides = document.querySelectorAll('.hero-slide');
  //   const indicators = document.querySelectorAll('.hero-indicator');

  //   slides.forEach((slide, index) => {
  //     if (index === this.currentSlideIndex) {
  //       slide.classList.add('active');
  //     } else {
  //       slide.classList.remove('active');
  //     }
  //   });

  //   indicators.forEach((indicator, index) => {
  //     if (index === this.currentSlideIndex) {
  //       indicator.classList.add('active');
  //     } else {
  //       indicator.classList.remove('active');
  //     }
  //   });
  // }

  scrollToFeatures() {
    document.querySelector('.categories-section')?.scrollIntoView({ behavior: 'smooth' });
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if (!this.showLookbook) return;
    if (e.key === 'ArrowRight') this.nextPage();
    else if (e.key === 'ArrowLeft') this.prevPage();
    else if (e.key === 'Escape') this.closeLookbook();
  }

  openLookbook() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: '/products' } });
      return;
    }
    this.currentBookIndex = 0;
    this.loadBookPages();
    this.showLookbook = true;
    document.body.style.overflow = 'hidden';
  }

  openLookbookAt(index: number) {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: '/products' } });
      return;
    }
    this.currentBookIndex = index;
    this.loadBookPages();
    this.showLookbook = true;
    document.body.style.overflow = 'hidden';
  }

  closeLookbook() {
    this.showLookbook = false;
    document.body.style.overflow = '';
  }

  private loadBookPages() {
    const item = this.currentBook;
    if (!item) { this.bookPages = []; return; }
    this.bookPages = Array.isArray(item.media) && item.media.length
      ? item.media.map((m: any) => ({ url: m.url, type: m.type || 'image' }))
      : item.image ? [{ url: item.image, type: 'image' }] : [];
    this.bookPage = 0;
  }

  nextPage() {
    if (this.bookPage < this.bookPages.length - 1) {
      this.bookPage++; this.triggerPageAnim();
    }
  }

  prevPage() {
    if (this.bookPage > 0) {
      this.bookPage--; this.triggerPageAnim();
    }
  }

  goToPage(i: number) { this.bookPage = i; this.triggerPageAnim(); }

  nextBook() {
    if (this.currentBookIndex < this.lookbookItems.length - 1) {
      this.currentBookIndex++; this.loadBookPages();
    }
  }

  prevBook() {
    if (this.currentBookIndex > 0) {
      this.currentBookIndex--; this.loadBookPages();
    }
  }

  private triggerPageAnim() {
    this.pageEntering = true;
    setTimeout(() => { this.pageEntering = false; }, 300);
  }

  ngOnDestroy() {
    document.body.style.overflow = '';
    this.pvSub?.unsubscribe();
    this.premiumSub?.unsubscribe();
  }

  goToPremium() { this.router.navigate(['/premium']); }

  navigateToPremiumCollection() {
    this.router.navigate(['/premium-collection']);
  }

  zoomImage(imageUrl: string) {
    // Create a simple image zoom modal
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.9);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      cursor: pointer;
    `;

    const img = document.createElement('img');
    img.src = imageUrl;
    img.style.cssText = `
      max-width: 90%;
      max-height: 90%;
      object-fit: contain;
      border-radius: 8px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.5);
    `;

    modal.appendChild(img);
    document.body.appendChild(modal);

    modal.addEventListener('click', () => {
      document.body.removeChild(modal);
    });

    // Prevent body scroll when modal is open
    document.body.style.overflow = 'hidden';
    modal.addEventListener('click', () => {
      document.body.style.overflow = '';
    });
  }

  // Interior Inspiration Methods
  viewInspiration(inspirationId: number) {
    // Navigate to inspiration detail page or open modal
    console.log('Viewing inspiration:', inspirationId);
    // For now, navigate to products with inspiration filter
    this.router.navigate(['/products'], { queryParams: { inspiration: inspirationId } });
  }

  consultDesigner() {
    // Open designer consultation modal or navigate to contact page
    console.log('Opening designer consultation');
    this.router.navigate(['/contact'], { queryParams: { service: 'design-consultation' } });
  }

  viewAllInspirations() {
    // Navigate to inspirations gallery page
    console.log('Viewing all inspirations');
    this.router.navigate(['/inspirations']);
  }
}