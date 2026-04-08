import { HttpClientModule } from '@angular/common/http';
import { Component, OnInit, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { CATEGORIES, getCategoryBySlug } from './categories';
import { AuthService } from './auth.service';
import { DataCacheService } from './data-cache.service';
import { FurnitureService } from './furniture.service';
import { ImageService } from './image.service';
import { PremiumViewService } from './premium-view.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HttpClientModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './products.component.html',
  styleUrl: './products.component.css',
  changeDetection: ChangeDetectionStrategy.Default
})
export class ProductsComponent implements OnInit {
  
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;
  searchQuery = '';
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  
  categories: any[] = [];
  categoryList: string[] = CATEGORIES.map(c => c.name);

  products: any[] = [];
  filteredProducts: any[] = [];
  isLoading = true;
  activeCategorySlug = '';
  activeCategoryName = '';
  private _pendingFeatured = false;

  brands = ['IKEA', 'Herman Miller', 'West Elm', 'Ashley', 'Wayfair'];
  materials = ['Wood', 'Metal', 'Fabric', 'Leather', 'Glass', 'Rattan'];
  roomTypes = ['Living Room', 'Bedroom', 'Dining', 'Office', 'Outdoor'];
  colors = [
    { name: 'Black',  value: '#000000' },
    { name: 'White',  value: '#FFFFFF' },
    { name: 'Brown',  value: '#8B4513' },
    { name: 'Gray',   value: '#808080' },
    { name: 'Blue',   value: '#0000FF' },
    { name: 'Green',  value: '#2D6A4F' }
  ];

  mobileFilterOpen = false;

  styles = ['Modern', 'Minimalist', 'Luxury', 'Classic', 'Scandinavian', 'Industrial'];

  pricePresets = [
    { label: 'Under ₹10K',   min: 0,      max: 10000  },
    { label: '₹10K-₹30K', min: 10000,  max: 30000  },
    { label: '₹30K-₹75K', min: 30000,  max: 75000  },
    { label: '₹75K+',          min: 75000,  max: 150000 }
  ];

  isFilterPanelCollapsed = true;

  filters = {
    inStock: false,
    outOfStock: false,
    minPrice: 0,
    maxPrice: 150000,
    selectedBrands: {} as any,
    selectedCategories: {} as any,
    selectedColors: {} as any,
    selectedMaterials: {} as any,
    selectedStyles: {} as any,
    selectedRoomTypes: {} as any
  };

  activeFilters = {
    availability: true,
    price: true,
    category: true,
    material: true,
    color: true,
    style: false,
    roomType: false,
    brand: false
  };

  sortBy = 'default';
  viewMode: 'grid' | 'list' = 'grid';
  premiumView = false;
  currentPage = 1;
  itemsPerPage = 12;
  recentlyViewed: any[] = [];

  constructor(public router: Router, private route: ActivatedRoute, private cdr: ChangeDetectorRef, private authService: AuthService, private dataCache: DataCacheService, private furnitureService: FurnitureService, private imageService: ImageService, private pvService: PremiumViewService) {}

  get activeFilterTags(): { label: string; key: string; value: string }[] {
    const tags: { label: string; key: string; value: string }[] = [];
    if (this.filters.inStock)    tags.push({ label: 'In Stock',     key: 'inStock',    value: '' });
    if (this.filters.outOfStock) tags.push({ label: 'Out of Stock', key: 'outOfStock', value: '' });
    if (this.filters.minPrice > 0 || this.filters.maxPrice < 150000)
      tags.push({ label: `₹${this.filters.minPrice.toLocaleString('en-IN')} - ₹${this.filters.maxPrice.toLocaleString('en-IN')}`, key: 'price', value: '' });
    Object.keys(this.filters.selectedCategories).filter(k => this.filters.selectedCategories[k])
      .forEach(k => tags.push({ label: k, key: 'category', value: k }));
    Object.keys(this.filters.selectedMaterials).filter(k => this.filters.selectedMaterials[k])
      .forEach(k => tags.push({ label: `Material: ${k}`, key: 'material', value: k }));
    Object.keys(this.filters.selectedRoomTypes).filter(k => this.filters.selectedRoomTypes[k])
      .forEach(k => tags.push({ label: `Room: ${k}`, key: 'roomType', value: k }));
    Object.keys(this.filters.selectedColors).filter(k => this.filters.selectedColors[k])
      .forEach(k => tags.push({ label: `Color: ${k}`, key: 'color', value: k }));
    Object.keys(this.filters.selectedStyles || {}).filter(k => this.filters.selectedStyles[k])
      .forEach(k => tags.push({ label: `Style: ${k}`, key: 'style', value: k }));
    Object.keys(this.filters.selectedBrands).filter(k => this.filters.selectedBrands[k])
      .forEach(k => tags.push({ label: `Brand: ${k}`, key: 'brand', value: k }));
    return tags;
  }

  get activeFilterCount(): number {
    return this.activeFilterTags.length;
  }

  removeFilterTag(tag: { key: string; value: string }) {
    if (tag.key === 'inStock')         this.filters.inStock = false;
    else if (tag.key === 'outOfStock') this.filters.outOfStock = false;
    else if (tag.key === 'price')      { this.filters.minPrice = 0; this.filters.maxPrice = 150000; }
    else if (tag.key === 'category')   this.filters.selectedCategories[tag.value] = false;
    else if (tag.key === 'material')   this.filters.selectedMaterials[tag.value] = false;
    else if (tag.key === 'color')      this.filters.selectedColors[tag.value] = false;
    else if (tag.key === 'style')      this.filters.selectedStyles[tag.value] = false;
    else if (tag.key === 'roomType')   this.filters.selectedRoomTypes[tag.value] = false;
    else if (tag.key === 'brand')      this.filters.selectedBrands[tag.value] = false;
    this.applyFilters();
  }

  toggleMobileFilter() {
    this.mobileFilterOpen = !this.mobileFilterOpen;
    document.body.style.overflow = this.mobileFilterOpen ? 'hidden' : '';
    if (this.mobileFilterOpen) this.isFilterPanelCollapsed = false;
  }

  closeMobileFilter() {
    this.mobileFilterOpen = false;
    document.body.style.overflow = '';
  }

  toggleFilterPanel() {
    this.isFilterPanelCollapsed = !this.isFilterPanelCollapsed;
  }

  get paginatedProducts() {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    return this.filteredProducts.slice(start, start + this.itemsPerPage);
  }

  get totalPages() {
    return Math.ceil(this.filteredProducts.length / this.itemsPerPage);
  }

  getPagesArray(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get Math() {
    return Math;
  }

  getProductImage(product: any): string {
    return this.imageService.resolve(product);
  }

  ngOnInit() {
    window.scrollTo(0, 0);
    this.checkAuthStatus();
    this.loadRecentlyViewed();
    this.loadViewMode();

    // Render from cache instantly (synchronous — no flicker)
    const cachedAll = this.dataCache.allProducts;
    if (cachedAll.length > 0) {
      this.products = cachedAll;
      this.filteredProducts = [...this.products];
      this.initializeFilters();
      this.isLoading = false;
    }

    // Subscribe to premium view toggle
    this.pvService.enabled$.subscribe(v => {
      this.premiumView = v;
      this.cdr.detectChanges();
    });

    // Load categories (cached)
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
        this.categoryList = this.categories.map(c => c.name);
        this.initializeFilters();
        this.cdr.detectChanges();
      },
      error: () => {
        this.categories = CATEGORIES;
        this.categoryList = CATEGORIES.map(c => c.name);
      }
    });

    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.userProfileImage = user.profileImage || localStorage.getItem('userProfileImage') || '';
        this.userName = user.fullname || localStorage.getItem('userName') || 'User';
        this.userEmail = user.email || localStorage.getItem('userEmail') || 'user@example.com';
        this.cdr.detectChanges();
      }
    });

    this.route.paramMap.subscribe(params => {
      const slug = params.get('slug');
      if (slug) {
        const cat = getCategoryBySlug(slug);
        if (cat) {
          this.activeCategorySlug = slug;
          this.activeCategoryName = cat.name;
          if (this.products.length > 0) this.applyCategoryFilter(cat.name);
        }
      } else {
        this.activeCategorySlug = '';
        this.activeCategoryName = '';
      }
    });

    this.route.queryParamMap.subscribe(params => {
      const catName = params.get('category');
      const searchQ = params.get('q');
      const featured = params.get('featured');
      if (searchQ) {
        this.searchQuery = searchQ;
        if (this.products.length > 0) this.applySearchQuery(searchQ);
      } else if (featured === 'true') {
        this.searchQuery = '';
        if (this.products.length > 0) this.applyFeaturedFilter();
        else this._pendingFeatured = true;
      } else if (catName) {
        this.activeCategoryName = catName;
        if (this.products.length > 0) this.applyCategoryFilter(catName);
      }
    });

    // Always refresh from DB in background (stale-while-revalidate)
    this.loadProductsFromDatabase();
  }

  loadProductsFromDatabase() {
    // Only show spinner if we have nothing to display yet
    if (this.products.length === 0) {
      this.isLoading = true;
      this.cdr.detectChanges();
    }

    this.furnitureService.getFurniture().subscribe({
      next: (data: any[]) => {
        const backendUrl = 'http://localhost:5000';
        const mapped = data.map((p: any) => ({
          ...p,
          id: p._id || p.id,
          image: this.resolveImage(p, backendUrl),
          brand: p.brand || 'Aura Vista',
          color: p.color || 'Brown',
          material: p.material || 'Wood',
          rating: p.rating || 4.5,
          inStock: p.inStock !== undefined ? p.inStock : true
        }));
        this.products = mapped;
        this.filteredProducts = [...this.products];
        this.initializeFilters();
        if (this._pendingFeatured) { this._pendingFeatured = false; this.applyFeaturedFilter(); }
        else if (this.searchQuery) this.applySearchQuery(this.searchQuery);
        else if (this.activeCategoryName) this.applyCategoryFilter(this.activeCategoryName);
        this.isLoading = false;
        // Update shared cache so home page benefits
        this.dataCache['_allProducts$'].next(this.products);
        try { localStorage.setItem('cachedProducts', JSON.stringify(this.products)); } catch (_) {}
        this.cdr.detectChanges();
      },
      error: () => {
        if (this.products.length === 0) {
          try {
            const cached = localStorage.getItem('cachedProducts');
            if (cached) {
              this.products = JSON.parse(cached);
              this.filteredProducts = [...this.products];
              this.initializeFilters();
            }
          } catch (_) {}
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private resolveImage(product: any, _backendUrl: string): string {
    return this.imageService.resolve(product);
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    
    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
      
      const cart = JSON.parse(localStorage.getItem('cart') || '[]');
      this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);
      
      const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
      this.wishlistItems = wishlist.length;
      this.wishlist = wishlist;
      
      this.notifications = parseInt(localStorage.getItem('notifications') || '0');
    }
  }

  navigateToHome() {
    this.router.navigate(['/']);
  }

  navigateToProducts() {
    // Already on products page
  }

  navigateToBlog() {
    console.log('Navigate to blog');
  }

  navigateToContact() {
    console.log('Navigate to contact');
  }

  openCart() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    this.router.navigate(['/cart']);
  }

  openWishlist() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    this.router.navigate(['/wishlist']);
  }

  openNotifications() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    console.log('Open notifications');
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }

  logout() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userProfileImage');
    localStorage.removeItem('userName');
    localStorage.removeItem('userEmail');
    this.isLoggedIn = false;
    this.userProfileImage = '';
    this.userName = '';
    this.userEmail = '';
    this.router.navigate(['/']);
  }

  clearSearch() {
    this.searchQuery = '';
    this.filteredProducts = [...this.products];
    this.router.navigate(['/products']);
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

  initializeFilters() {
    this.brands.forEach(b => this.filters.selectedBrands[b] = false);
    this.categoryList.forEach(c => this.filters.selectedCategories[c] = false);
    this.colors.forEach(c => this.filters.selectedColors[c.name] = false);
    this.materials.forEach(m => this.filters.selectedMaterials[m] = false);
    this.styles.forEach(s => this.filters.selectedStyles[s] = false);
    this.roomTypes.forEach(r => this.filters.selectedRoomTypes[r] = false);
  }

  applyPricePreset(min: number, max: number) {
    this.filters.minPrice = min;
    this.filters.maxPrice = max;
    this.applyFilters();
  }

  onMinRangeInput(event: Event) {
    const val = +(event.target as HTMLInputElement).value;
    if (val < this.filters.maxPrice) { this.filters.minPrice = val; this.applyFilters(); }
  }

  onMaxRangeInput(event: Event) {
    const val = +(event.target as HTMLInputElement).value;
    if (val > this.filters.minPrice) { this.filters.maxPrice = val; this.applyFilters(); }
  }

  onMinPriceInput(event: Event) {
    const val = Math.min(+(event.target as HTMLInputElement).value, this.filters.maxPrice - 1000);
    this.filters.minPrice = Math.max(0, val);
    this.applyFilters();
  }

  onMaxPriceInput(event: Event) {
    const val = Math.max(+(event.target as HTMLInputElement).value, this.filters.minPrice + 1000);
    this.filters.maxPrice = Math.min(150000, val);
    this.applyFilters();
  }

  toggleFilter(filterName: string) {
    this.activeFilters[filterName as keyof typeof this.activeFilters] = 
      !this.activeFilters[filterName as keyof typeof this.activeFilters];
  }

  toggleColor(colorName: string) {
    this.filters.selectedColors[colorName] = !this.filters.selectedColors[colorName];
    this.applyFilters();
  }

  selectCategory(slug: string) {
    this.router.navigate(['/category', slug]);
  }

  applyFeaturedFilter() {
    this.filteredProducts = this.products.filter(p => p.featured === true);
    this.sortProducts();
    this.currentPage = 1;
    this.cdr.detectChanges();
  }

  applySearchQuery(q: string) {
    const query = q.trim().toLowerCase();
    if (!query) { this.filteredProducts = [...this.products]; return; }
    this.filteredProducts = this.products.filter(p => {
      const name = (p.name || '').toLowerCase();
      const cat = (p.category || '').toLowerCase();
      const desc = (p.description || '').toLowerCase();
      return name.includes(query) || cat.includes(query) || desc.includes(query);
    });
    this.sortProducts();
    this.currentPage = 1;
    this.cdr.detectChanges();
  }

  applyCategoryFilter(categoryName: string) {
    Object.keys(this.filters.selectedCategories).forEach(k => {
      this.filters.selectedCategories[k] = false;
    });
    this.filters.selectedCategories[categoryName] = true;
    this.activeFilters.category = true;
    this.applyFilters();
  }

  applyFilters() {
    const result = this.products.filter(product => {
      if (this.filters.inStock && !product.inStock) return false;
      if (this.filters.outOfStock && product.inStock) return false;
      if (product.price < this.filters.minPrice || product.price > this.filters.maxPrice) return false;
      const selectedBrands = Object.keys(this.filters.selectedBrands).filter(b => this.filters.selectedBrands[b]);
      if (selectedBrands.length > 0 && !selectedBrands.includes(product.brand)) return false;
      const selectedCategories = Object.keys(this.filters.selectedCategories).filter(c => this.filters.selectedCategories[c]);
      if (selectedCategories.length > 0 && !selectedCategories.includes(product.category)) return false;
      const selectedColors = Object.keys(this.filters.selectedColors).filter(c => this.filters.selectedColors[c]);
      if (selectedColors.length > 0 && !selectedColors.includes(product.color)) return false;
      const selectedMaterials = Object.keys(this.filters.selectedMaterials).filter(m => this.filters.selectedMaterials[m]);
      if (selectedMaterials.length > 0 && !selectedMaterials.includes(product.material)) return false;
      const selectedRooms = Object.keys(this.filters.selectedRoomTypes).filter(r => this.filters.selectedRoomTypes[r]);
      const productRoom = product.roomType || product.room || product.category || '';
      if (selectedRooms.length > 0 && !selectedRooms.includes(productRoom)) return false;
      const selectedStyles = Object.keys(this.filters.selectedStyles || {}).filter(s => this.filters.selectedStyles[s]);
      if (selectedStyles.length > 0 && !selectedStyles.includes(product.style)) return false;
      return true;
    });
    this.filteredProducts = result;
    this.sortProducts();
    this.currentPage = 1;
    this.cdr.detectChanges();
  }

  sortProducts() {
    switch (this.sortBy) {
      case 'aToZ':
        this.filteredProducts.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'zToA':
        this.filteredProducts.sort((a, b) => b.name.localeCompare(a.name));
        break;
      case 'priceLowToHigh':
        this.filteredProducts.sort((a, b) => a.price - b.price);
        break;
      case 'priceHighToLow':
        this.filteredProducts.sort((a, b) => b.price - a.price);
        break;
      case 'bestRating':
        this.filteredProducts.sort((a, b) => b.rating - a.rating);
        break;
      case 'bestDiscount':
        this.filteredProducts.sort((a, b) => b.discount - a.discount);
        break;
      default:
        // Default sorting by id
        this.filteredProducts.sort((a, b) => a.id - b.id);
    }
  }

  clearAllFilters() {
    this.filters = {
      inStock: false,
      outOfStock: false,
      minPrice: 0,
      maxPrice: 150000,
      selectedBrands: {} as any,
      selectedCategories: {} as any,
      selectedColors: {} as any,
      selectedMaterials: {} as any,
      selectedStyles: {} as any,
      selectedRoomTypes: {} as any
    };
    this.activeCategorySlug = '';
    this.activeCategoryName = '';
    this.initializeFilters();
    this.sortBy = 'default';
    this.filteredProducts = [...this.products];
  }

  viewProduct(productId: string, event?: MouseEvent) {
    console.log('Navigating to product:', productId);
    
    if (!productId) {
      console.error('Product ID is undefined');
      return;
    }
    
    this.addToRecentlyViewed(productId);
    
    // Check if Ctrl/Cmd key or middle mouse button is pressed
    if (event && (event.ctrlKey || event.metaKey || event.button === 1)) {
      // Open in new tab
      window.open(`/product/${productId}`, '_blank');
    } else {
      // Normal navigation
      this.router.navigate(['/product', productId]);
    }
  }

  toggleViewMode(mode: 'grid' | 'list') {
    this.viewMode = mode;
    localStorage.setItem('viewMode', mode);
  }

  loadViewMode() {
    const saved = localStorage.getItem('viewMode');
    if (saved === 'grid' || saved === 'list') {
      this.viewMode = saved;
    }
  }

  changePage(page: number) {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Keep the filter UI from popping open when changing pages.
      // Close mobile filter overlay and collapse the panel if it was open.
      this.mobileFilterOpen = false;
      document.body.style.overflow = '';
      this.isFilterPanelCollapsed = true;
    }
  }

  addToRecentlyViewed(productId: string) {
    const product = this.products.find(p => p.id === productId);
    if (product) {
      this.recentlyViewed = this.recentlyViewed.filter(p => p.id !== productId);
      this.recentlyViewed.unshift(product);
      this.recentlyViewed = this.recentlyViewed.slice(0, 6);
      localStorage.setItem('recentlyViewed', JSON.stringify(this.recentlyViewed));
    }
  }

  loadRecentlyViewed() {
    const saved = localStorage.getItem('recentlyViewed');
    if (saved) {
      this.recentlyViewed = JSON.parse(saved);
    }
  }

  addToCart(product: any) {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existingItem = cart.find((item: any) => item.id === product.id);
    
    if (existingItem) {
      existingItem.quantity++;
    } else {
      cart.push({ ...product, quantity: 1 });
    }
    
    localStorage.setItem('cart', JSON.stringify(cart));
    this.cartItems = cart.reduce((total: number, item: any) => total + item.quantity, 0);
    localStorage.setItem('cartItems', this.cartItems.toString());
  }

  wishlist: any[] = [];

  private loadWishlist(): void {
    this.wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
  }

  isInWishlist(product: any): boolean {
    return this.wishlist.some((item: any) => item.id === product.id || item.id === product._id);
  }

  addToWishlist(product: any) {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const idx = wishlist.findIndex((item: any) => item.id === product.id || item.id === product._id);
    if (idx > -1) {
      wishlist.splice(idx, 1);
    } else {
      wishlist.push(product);
    }
    localStorage.setItem('wishlist', JSON.stringify(wishlist));
    this.wishlist = wishlist;
    this.wishlistItems = wishlist.length;
    localStorage.setItem('wishlistItems', this.wishlistItems.toString());
    this.cdr.detectChanges();
  }

  shareProduct(product: any) {
    const url = `${window.location.origin}/product/${product.id}`;
    const text = `Check out ${product.name} - &#8377;${product.price}`;
    
    if (navigator.share) {
      navigator.share({ title: product.name, text, url }).catch(() => {});
    } else {
      const shareOptions = [
        { name: 'WhatsApp', url: `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}` },
        { name: 'Facebook', url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
        { name: 'Twitter', url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}` },
        { name: 'Copy Link', url: '' }
      ];
      
      const choice = prompt(`Share via:\n1. WhatsApp\n2. Facebook\n3. Twitter\n4. Copy Link\n\nEnter choice (1-4):`);
      
      if (choice === '1') window.open(shareOptions[0].url, '_blank');
      else if (choice === '2') window.open(shareOptions[1].url, '_blank');
      else if (choice === '3') window.open(shareOptions[2].url, '_blank');
      else if (choice === '4') {
        navigator.clipboard.writeText(url);
        console.log('Link copied to clipboard');
      }
    }
  }
}