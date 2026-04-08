import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './wishlist.component.html',
  styleUrls: ['./wishlist.component.css']
})
export class WishlistComponent implements OnInit {
  isLoggedIn = true;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems: any[] = [];
  wishlistItems: any[] = [];
  cartCount = 0;
  notifications = 0;
  selectedProduct: any = null;
  selectedImage = 0;
  suggestedProducts: any[] = [];

  constructor(private router: Router, private authService: AuthService, private cdr: ChangeDetectorRef) { }

  ngOnInit(): void {
    window.scrollTo(0, 0);
    this.checkAuthStatus();
    this.loadWishlistFromStorage();
    this.loadSuggestedProducts();
    this.syncNavbarCounts();
    
    // Subscribe to AuthService currentUser changes for real-time updates
    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.userProfileImage = user.profileImage || localStorage.getItem('userProfileImage') || '';
        this.userName = user.fullname || localStorage.getItem('userName') || 'User';
        this.userEmail = user.email || localStorage.getItem('userEmail') || 'user@example.com';
      }
    });
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    
    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
    }
  }

  onSearch(query: string): void {
    console.log('Search:', query);
  }

  openCart(): void {
    this.router.navigate(['/cart']);
  }

  openWishlist(): void { }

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

  addToCart(item: any): void {
    if (!item.inStock) return;
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existing = cart.find((c: any) => c.id === item.id);
    if (existing) {
      existing.quantity++;
    } else {
      cart.push({ ...item, quantity: 1 });
    }
    localStorage.setItem('cart', JSON.stringify(cart));
    this.cartItems = cart;
    this.syncNavbarCounts();
  }

  removeFromWishlist(item: any): void {
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const updated = wishlist.filter((w: any) => w.id !== item.id);
    localStorage.setItem('wishlist', JSON.stringify(updated));
    this.wishlistItems = updated;
    localStorage.setItem('wishlistItems', updated.length.toString());
    this.loadSuggestedProducts();
    this.cdr.detectChanges();
  }

  openProductModal(product: any) {
    this.selectedProduct = product;
    this.selectedImage = 0;
  }

  closeProductModal() {
    this.selectedProduct = null;
    this.selectedImage = 0;
  }

  selectImage(index: number) {
    this.selectedImage = index;
  }

  viewProductDetails(item: any) {
    this.router.navigate(['/product', item.id]);
  }

  loadSuggestedProducts() {
    const all = JSON.parse(localStorage.getItem('allProducts') || '[]');
    if (all.length > 0) {
      this.suggestedProducts = all.filter((p: any) => !this.wishlistItems.some((w: any) => w.id === p.id)).slice(0, 4);
    }
  }

  addToWishlist(item: any) {
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    if (!item.inStock) return;
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const productExists = wishlist.some((wishItem: any) => wishItem.id === item.id);
    
    if (!productExists) {
      wishlist.push(item);
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      this.wishlistItems = wishlist;
      localStorage.setItem('wishlistItems', wishlist.length.toString());
      this.loadSuggestedProducts();
      this.cdr.detectChanges();
    }
  }

  loadWishlistFromStorage() {
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]');
  }

  syncNavbarCounts() {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    this.cartItems = cart;
    this.wishlistItems = wishlist;
    this.cartCount = cart.reduce((t: number, i: any) => t + i.quantity, 0);
    localStorage.setItem('cartItems', this.cartCount.toString());
    localStorage.setItem('wishlistItems', wishlist.length.toString());
  }
}