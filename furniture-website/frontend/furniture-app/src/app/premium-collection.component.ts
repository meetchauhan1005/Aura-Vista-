import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { FurnitureService } from './furniture.service';
import { AuthService } from './auth.service';
import { SubscriptionService } from './subscription.service';
import { ImageService } from './image.service';
import { LogoutService } from './logout.service';

@Component({
  selector: 'app-premium-collection',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './premium-collection.component.html',
  styleUrls: ['./premium-collection.component.css']
})
export class PremiumCollectionComponent implements OnInit {
  cartItems = 0;
  wishlistItems = 0;
  isPremiumUser = false;
  isLoggedIn = false;

  allProducts: any[] = [];
  filteredProducts: any[] = [];
  loading = true;

  activeCategory = 'all';
  sortBy = 'featured';

  categories = [
    { id: 'all',              label: 'All Collections' },
    { id: 'sofas-seating',    label: 'Sofas & Seating' },
    { id: 'bedroom-furniture',label: 'Bedroom' },
    { id: 'dining-kitchen-furniture', label: 'Dining' },
    { id: 'home-decor',       label: 'Home Decor' },
    { id: 'storage-cabinets', label: 'Storage' },
  ];

  constructor(
    private furnitureService: FurnitureService,
    private authService: AuthService,
    private subService: SubscriptionService,
    private imageService: ImageService,
    private logoutService: LogoutService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    window.scrollTo(0, 0);
    this.isLoggedIn = !!localStorage.getItem('authToken');
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]')
      .reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;

    const userId = localStorage.getItem('userId') || localStorage.getItem('googleId');
    if (userId) {
      this.subService.getStatus(userId).subscribe({
        next: (s: any) => { this.isPremiumUser = s.isPremium || false; this.cdr.detectChanges(); },
        error: () => {}
      });
    }

    this.furnitureService.getFurniture().subscribe({
      next: (data: any[]) => {
        // Only show products marked as premiumCollection in admin
        this.allProducts = data.filter(p => p.premiumCollection);
        // Fallback to featured products if none are marked
        if (!this.allProducts.length) this.allProducts = data.filter(p => p.featured);
        this.applyFilters();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; }
    });
  }

  setCategory(cat: string) {
    this.activeCategory = cat;
    this.applyFilters();
  }

  setSort(sort: string) {
    this.sortBy = sort;
    this.applyFilters();
  }

  applyFilters() {
    let result = [...this.allProducts];
    if (this.activeCategory !== 'all') {
      result = result.filter(p =>
        (p.category || '').toLowerCase().replace(/\s+/g, '-').includes(this.activeCategory.replace(/-furniture$/, ''))
      );
    }
    switch (this.sortBy) {
      case 'price-asc':  result.sort((a, b) => a.price - b.price); break;
      case 'price-desc': result.sort((a, b) => b.price - a.price); break;
      case 'name':       result.sort((a, b) => a.name.localeCompare(b.name)); break;
      default:           result.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }
    this.filteredProducts = result;
  }

  getImage(product: any): string {
    return this.imageService.resolve(product);
  }

  getPremiumPrice(price: number): number {
    return Math.round(price * 0.85); // 15% discount for premium
  }

  viewProduct(id: string) {
    this.router.navigate(['/product', id]);
  }

  addToCart(item: any, event: Event) {
    event.stopPropagation();
    if (!this.isLoggedIn) { this.router.navigate(['/login']); return; }
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existing = cart.find((c: any) => c.id === (item.id || item._id));
    if (existing) { existing.quantity++; } else { cart.push({ ...item, id: item.id || item._id, quantity: 1 }); }
    localStorage.setItem('cart', JSON.stringify(cart));
    this.cartItems = cart.reduce((t: number, i: any) => t + i.quantity, 0);
    this.cdr.detectChanges();
  }

  goToPremium() { this.router.navigate(['/premium']); }
  openCart() { this.router.navigate(['/cart']); }
  openWishlist() { this.router.navigate(['/wishlist']); }
  openNotifications() {}
  goToProfile() { this.router.navigate(['/profile']); }
  logout() { this.logoutService.performLogout('/'); }
  onNewsletterSubscribe(email: string) {}
}
