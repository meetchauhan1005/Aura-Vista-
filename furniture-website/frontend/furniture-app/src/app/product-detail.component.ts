import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { DataCacheService } from './data-cache.service';
import { ImageService } from './image.service';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './product-detail.component.html',
  styleUrls: ['./product-detail.component.css']
})
export class ProductDetailComponent implements OnInit {
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;
  
  showCartSidebar = false;
  sidebarCartItems: any[] = [];
  cartTotal = 0;

  product: any = { images: [], features: [], productReviews: [] };
  selectedImage = 0;
  quantity = 1;
  suggestedProducts: any[] = [];
  isInWishlist = false;
  isLoading = true;
  loadError = '';
  
  showZoom = false;
  zoomImageSrc = '';
  
  // Tab management
  activeTab = 'description';

  // Review properties
  newReview = { rating: 0, comment: '' };
  hoverRating = 0;
  showScrollTop = false;

  constructor(private route: ActivatedRoute, private router: Router, private cdr: ChangeDetectorRef, private dataCache: DataCacheService, private imageService: ImageService) {}

  ngOnInit() {
    window.scrollTo(0, 0);
    this.checkAuthStatus();
    this.loadCartItems();
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) this.loadProduct(id);
    });

    // Add scroll event listener for scroll-to-top button
    window.addEventListener('scroll', () => {
      this.showScrollTop = window.scrollY > 300;
    });
  }

  loadCartItems() {
    this.sidebarCartItems = JSON.parse(localStorage.getItem('cart') || '[]');
    this.updateCartTotal();
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    
    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
      this.cartItems = parseInt(localStorage.getItem('cartItems') || '0');
      this.wishlistItems = parseInt(localStorage.getItem('wishlistItems') || '0');
      this.notifications = parseInt(localStorage.getItem('notifications') || '0');
    }
  }

  async loadProduct(id: string) {
    try {
      this.isLoading = true;
      this.loadError = '';
      this.cdr.detectChanges();
      const response = await fetch(`${environment.apiUrl}/furniture/${id}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!response.ok) {
        this.loadError = 'Product not found.';
        this.isLoading = false;
        this.cdr.detectChanges();
        return;
      }
      const data = await response.json();
      const images = this.imageService.resolveAll(data);
      if (!images.length) {
        const primary = this.imageService.resolve(data);
        if (primary !== 'assets/placeholder.png') images.push(primary);
      }
      this.product = {
        ...data,
        id: data._id || data.id,
        originalPrice: data.originalPrice || data.price,
        discount: data.discount || 0,
        rating: data.rating || 4.5,
        reviews: data.reviews || 0,
        features: data.features || data.description?.split('.').filter((f: string) => f.trim()).slice(0, 4) || ['Premium Quality', 'Modern Design', 'Durable Material', 'Easy Assembly'],
        images,
        inStock: data.inStock !== undefined ? data.inStock : true
      };
      this.checkWishlistStatus();
      this.loadSuggestedProducts(data.category);
      this.loadReviews();
    } catch (error) {
      console.error('Error loading product:', error);
      this.loadError = 'Could not connect to server. Make sure the backend is running.';
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

  loadSuggestedProducts(category: string) {
    const cached = this.dataCache.allProducts;
    if (cached.length > 0) {
      this.suggestedProducts = cached
        .filter((p: any) => p.category === category && p.id !== this.product.id)
        .slice(0, 4);
      this.cdr.detectChanges();
      return;
    }
    this.dataCache.allProducts$.subscribe((data: any[]) => {
      if (data.length > 0) {
        this.suggestedProducts = data
          .filter((p: any) => p.category === category && p.id !== this.product.id)
          .slice(0, 4);
        this.cdr.detectChanges();
      }
    });
  }

  selectImage(index: number) {
    this.selectedImage = index;
  }

  isVideo(url: string): boolean {
    if (!url) return false;
    return url.startsWith('data:video') || url.includes('.mp4') || url.includes('.webm') || url.includes('.mov');
  }

  // Zoom functionality
  openZoom(imageSrc: string) {
    this.zoomImageSrc = imageSrc;
    this.showZoom = true;
    document.body.style.overflow = 'hidden';
  }

  closeZoom() {
    this.showZoom = false;
    this.zoomImageSrc = '';
    document.body.style.overflow = 'auto';
  }

  // Tab management
  setActiveTab(tab: string) {
    this.activeTab = tab;
  }

  // Share product functionality
  shareProduct() {
    if (navigator.share) {
      navigator.share({
        title: this.product.name,
        text: `Check out this ${this.product.name} from Aura Vista Furniture`,
        url: window.location.href
      });
    } else {
      // Fallback: copy to clipboard
      navigator.clipboard.writeText(window.location.href).then(() => {
        console.log('Link copied to clipboard');
      });
    }
  }

  addToCart() {
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    if (!this.product.inStock) return;
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existingItem = cart.find((item: any) => item.id === this.product.id);
    
    if (existingItem) {
      existingItem.quantity += this.quantity;
    } else {
      cart.push({...this.product, quantity: this.quantity});
    }
    
    localStorage.setItem('cart', JSON.stringify(cart));
    this.sidebarCartItems = cart;
    this.updateCartTotal();
    this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);
    localStorage.setItem('cartItems', this.cartItems.toString());
    this.showCartSidebar = true;
  }

  buyNow() {
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    if (!this.product.inStock) return;
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existing = cart.find((item: any) => item.id === this.product.id);
    if (existing) {
      existing.quantity += this.quantity;
    } else {
      cart.push({ ...this.product, quantity: this.quantity });
    }
    localStorage.setItem('cart', JSON.stringify(cart));
    this.cartItems = cart.reduce((t: number, i: any) => t + i.quantity, 0);
    localStorage.setItem('cartItems', this.cartItems.toString());
    this.router.navigate(['/checkout']);
  }

  addToWishlist() {
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const productExists = wishlist.some((item: any) => item.id === this.product.id);
    
    if (!productExists) {
      wishlist.push(this.product);
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      this.wishlistItems = wishlist.length;
      localStorage.setItem('wishlistItems', this.wishlistItems.toString());
      console.log('Added to wishlist');
    } else {
      const index = wishlist.findIndex((item: any) => item.id === this.product.id);
      wishlist.splice(index, 1);
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      this.wishlistItems = wishlist.length;
      localStorage.setItem('wishlistItems', this.wishlistItems.toString());
      console.log('Removed from wishlist');
    }
    
    this.isInWishlist = !this.isInWishlist;
  }
  
  checkWishlistStatus() {
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    this.isInWishlist = wishlist.some((item: any) => item.id === this.product?.id);
  }

  addSuggestedToWishlist(suggested: any) {
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    if (!suggested.inStock) return;
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const productExists = wishlist.some((item: any) => item.id === suggested.id);
    
    if (!productExists) {
      wishlist.push(suggested);
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      this.wishlistItems = wishlist.length;
      localStorage.setItem('wishlistItems', this.wishlistItems.toString());
      console.log(suggested.name + ' added to wishlist');
    }
  }

  addSuggestedToCart(suggested: any) {
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    if (!suggested.inStock) return;
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existingItem = cart.find((item: any) => item.id === suggested.id);
    
    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      cart.push({...suggested, quantity: 1});
    }
    
    localStorage.setItem('cart', JSON.stringify(cart));
    this.sidebarCartItems = cart;
    this.updateCartTotal();
    this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);
    localStorage.setItem('cartItems', this.cartItems.toString());
    this.showCartSidebar = true;
  }

  closeCartSidebar() {
    this.showCartSidebar = false;
  }

  updateCartTotal() {
    this.cartTotal = this.sidebarCartItems.reduce((total: number, item: any) => total + (item.price * item.quantity), 0);
  }

  removeFromCart(item: any) {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const updatedCart = cart.filter((cartItem: any) => cartItem.id !== item.id);
    localStorage.setItem('cart', JSON.stringify(updatedCart));
    this.sidebarCartItems = updatedCart;
    this.updateCartTotal();
  }

  updateQuantity(item: any, change: number) {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const cartItem = cart.find((cartItem: any) => cartItem.id === item.id);
    if (cartItem) {
      cartItem.quantity += change;
      if (cartItem.quantity <= 0) {
        this.removeFromCart(item);
        return;
      }
      localStorage.setItem('cart', JSON.stringify(cart));
      this.sidebarCartItems = cart;
      this.updateCartTotal();
    }
  }

  viewSuggestedProduct(id: string, event: Event) {
    event.preventDefault();
    this.router.navigate(['/product', id]);
  }

  openCart() {
    this.showCartSidebar = true;
  }

  openWishlist() {
    this.router.navigate(['/wishlist']);
  }

  openNotifications() {
    console.log('Open notifications');
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }

  logout() {
    localStorage.clear();
    this.isLoggedIn = false;
    this.router.navigate(['/login']);
  }

  viewCart() {
    this.router.navigate(['/cart']);
  }

  proceedToCheckout() {
    this.router.navigate(['/checkout']);
  }

  onNewsletterSubscribe(email: string) {
    console.log('Newsletter subscription:', email);
    console.log('Subscribed to newsletter');
  }

  // Review system methods
  setRating(rating: number) {
    this.newReview.rating = rating;
  }

  setHoverRating(rating: number) {
    this.hoverRating = rating;
  }

  async submitReview() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    
    if (this.newReview.rating === 0) {
      return; // UI should show inline validation;
      return;
    }
    
    if (!this.newReview.comment.trim()) {
      return; // UI should show inline validation;
      return;
    }

    const userId = localStorage.getItem('userId');
    const review = {
      userName: this.userName,
      userImage: this.userProfileImage,
      rating: this.newReview.rating,
      comment: this.newReview.comment,
      date: new Date().toISOString(),
      userId: userId || null
    };

    if (!this.product.productReviews) {
      this.product.productReviews = [];
    }
    
    this.product.productReviews.unshift(review);
    localStorage.setItem(`reviews_${this.product.id}`, JSON.stringify(this.product.productReviews));
    this.newReview = { rating: 0, comment: '' };
    
    try {
      const response = await fetch(`${environment.apiUrl}/furniture/${this.product.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(review)
      });
      if (response.ok) {
        console.log('Review saved successfully');
      } else {
        console.error('Error saving review:', response.statusText);
      }
    } catch (error) {
      console.error('Error saving review to backend:', error);
    }
  }

  loadReviews() {
    if (!this.product || !this.product.id) return;
    
    // First load from backend to get all reviews
    fetch(`${environment.apiUrl}/furniture/${this.product.id}/reviews`, {
      headers: { 'Cache-Control': 'no-cache' }
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          this.product.productReviews = data;
          this.cdr.detectChanges();
        }
      })
      .catch(err => {
        console.log('Unable to fetch reviews from backend:', err);
        // Fallback to localStorage
        const saved = localStorage.getItem(`reviews_${this.product.id}`);
        if (saved) {
          try {
            this.product.productReviews = JSON.parse(saved);
          } catch (e) {
            this.product.productReviews = [];
          }
        } else {
          this.product.productReviews = [];
        }
        this.cdr.detectChanges();
      });
  }

  get avgRating(): number {
    const reviews = this.product?.productReviews;
    if (!reviews?.length) return this.product?.rating || 0;
    const avg = reviews.reduce((sum: number, r: any) => sum + (r.rating || 0), 0) / reviews.length;
    return Math.round(avg * 10) / 10;
  }

  getStarArray(rating: number): boolean[] {
    return Array(5).fill(false).map((_, i) => i < rating);
  }

  formatReviewDate(date: string): string {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
