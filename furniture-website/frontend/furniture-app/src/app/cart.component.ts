import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { FurnitureService } from './furniture.service';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.css']
})
export class CartComponent implements OnInit {
  isLoggedIn = true;
  userProfileImage = 'assets/profile-placeholder.jpg';
  userName = 'John Doe';
  userEmail = 'john@example.com';
  cartItems: any[] = [];
  wishlistItems: any[] = [];
  notifications: any[] = [];
  shippingCost = 500;
  taxRate = 0.18;
  furniture: any[] = [];
  loading = false;
  error = false;
  suggestedProducts: any[] = [];
  recentlyViewed: any[] = [];
  promoCode = '';
  promoMessage = '';
  promoSuccess = false;
  promoDiscount = 0;
  selectedProduct: any = null;

  constructor(private router: Router, private furnitureService: FurnitureService, private authService: AuthService) {
    this.loadFurniture();
    this.loadSuggestedProducts();
    this.loadRecentlyViewed();
  }

  ngOnInit(): void {
    window.scrollTo(0, 0);
    this.checkAuthStatus();
    this.loadCartFromStorage();
    this.loadWishlistFromStorage();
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



  loadFurniture() {
    this.loading = true;
    this.error = false;
    
    const mockFurniture = [
      {
        id: 1,
        name: 'Modern Sofa Set',
        description: 'Comfortable 3-seater sofa with premium fabric',
        price: 45000,
        category: 'Living Room',
        inStock: true,
        image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=300&h=250&fit=crop'
      },
      {
        id: 2,
        name: 'Office Chair',
        description: 'Ergonomic office chair with lumbar support',
        price: 15000,
        category: 'Office',
        inStock: true,
        image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=300&h=250&fit=crop'
      },
      {
        id: 3,
        name: 'Dining Table',
        description: '6-seater wooden dining table',
        price: 35000,
        category: 'Dining Room',
        inStock: false,
        image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=300&h=250&fit=crop'
      }
    ];
    
    setTimeout(() => {
      this.furniture = mockFurniture;
      this.loading = false;
    }, 500);
    
    this.furnitureService.getFurniture().subscribe({
      next: (data) => {
        if (data && data.length > 0) {
          this.furniture = data;
        }
        this.loading = false;
      },
      error: (err) => {
        console.log('Backend not available, using mock data');
      }
    });
  }

  loadSuggestedProducts() {
    this.suggestedProducts = [
      {
        id: 4,
        name: 'Coffee Table',
        category: 'Living Room',
        price: 18000,
        originalPrice: 22000,
        discount: 18,
        image: 'https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237?w=300'
      },
      {
        id: 5,
        name: 'Bookshelf',
        category: 'Office',
        price: 12000,
        image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300'
      },
      {
        id: 6,
        name: 'Floor Lamp',
        category: 'Living Room',
        price: 8000,
        originalPrice: 10000,
        discount: 20,
        image: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=300'
      }
    ];
  }

  loadRecentlyViewed() {
    this.recentlyViewed = [
      {
        id: 7,
        name: 'Wardrobe',
        price: 35000,
        image: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=200'
      },
      {
        id: 8,
        name: 'Nightstand',
        price: 8500,
        image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=200'
      }
    ];
  }

  onSearch(query: string): void {
    console.log('Search:', query);
  }

  openCart(): void { }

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

  increaseQuantity(item: any): void {
    item.quantity++;
    this.saveCart();
  }

  decreaseQuantity(item: any): void {
    if (item.quantity > 1) {
      item.quantity--;
      this.saveCart();
    }
  }

  saveCart(): void {
    localStorage.setItem('cart', JSON.stringify(this.cartItems));
    this.syncNavbarCounts();
  }

  removeItem(item: any): void {
    this.cartItems = this.cartItems.filter((cartItem: any) => cartItem.id !== item.id);
    this.saveCart();
    this.syncNavbarCounts();
  }

  getSubtotal(): number {
    return this.cartItems.reduce((total, item) => total + (item.price * item.quantity), 0);
  }

  getTax(): number {
    return Math.round(this.getSubtotal() * this.taxRate * 100) / 100;
  }

  getDiscount(): number {
    return Math.round((this.getSubtotal() * this.promoDiscount) / 100);
  }

  getTotal(): number {
    return this.getSubtotal() + this.shippingCost + this.getTax() - this.getDiscount();
  }

  addSuggestionToCart(item: any) {
    const existingItem = this.cartItems.find((cartItem: any) => cartItem.id === item.id);
    
    if (existingItem) {
      existingItem.quantity++;
    } else {
      this.cartItems.push({ ...item, quantity: 1 });
    }
    
    this.saveCart();
  }

  addToCart(item: any) {
    this.addSuggestionToCart(item);
  }

  moveToWishlist(item: any) {
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const idx = wishlist.findIndex((w: any) => w.id === item.id || w.id === item._id);
    if (idx > -1) {
      wishlist.splice(idx, 1);
    } else {
      wishlist.push(item);
    }
    localStorage.setItem('wishlist', JSON.stringify(wishlist));
    this.wishlistItems = wishlist;
    localStorage.setItem('wishlistItems', wishlist.length.toString());
  }

  applyPromoCode() {
    const validCodes: { [key: string]: number } = {
      'SAVE10': 10,
      'WELCOME15': 15,
      'FURNITURE20': 20
    };
    
    const code = this.promoCode.toUpperCase();
    if (validCodes[code]) {
      this.promoDiscount = validCodes[code];
      this.promoMessage = `Promo code applied! ${this.promoDiscount}% discount`;
      this.promoSuccess = true;
    } else {
      this.promoMessage = 'Invalid promo code';
      this.promoSuccess = false;
      this.promoDiscount = 0;
    }
  }

  openProductModal(product: any) {
    this.selectedProduct = product;
  }

  closeProductModal() {
    this.selectedProduct = null;
  }

  viewProductDetails(item: any) {
    this.router.navigate(['/product', item.id]);
  }

  isInWishlist(item: any): boolean {
    return this.wishlistItems.some((w: any) => w.id === item.id || w.id === item._id);
  }

  addToWishlist(item: any) {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    
    const exists = this.wishlistItems.some((w: any) => w.id === item.id);
    if (!exists) {
      this.wishlistItems.push(item);
      localStorage.setItem('wishlist', JSON.stringify(this.wishlistItems));
    }
  }

  trackByFn(index: number, item: any): any {
    return item.id;
  }

  isLast(item: any): boolean {
    return this.cartItems.indexOf(item) === this.cartItems.length - 1;
  }

  getTotalItems(): number {
    return this.cartItems.reduce((total, item) => total + item.quantity, 0);
  }

  proceedToCheckout(): void {
    if (this.cartItems.length === 0) {
      // cart is empty — button should be disabled, but guard anyway
      return;
    }
    
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    
    // Save cart to localStorage for checkout
    localStorage.setItem('cart', JSON.stringify(this.cartItems));
    localStorage.setItem('cartItems', this.cartItems.length.toString());
    
    // Navigate to checkout
    this.router.navigate(['/checkout']);
  }

  loadCartFromStorage() {
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]');
  }

  loadWishlistFromStorage() {
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]');
  }

  syncNavbarCounts() {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    this.cartItems = cart;
    this.wishlistItems = wishlist;
    localStorage.setItem('cartItems', cart.reduce((t: number, i: any) => t + i.quantity, 0).toString());
    localStorage.setItem('wishlistItems', wishlist.length.toString());
  }
}