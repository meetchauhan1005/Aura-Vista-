import { Component, OnInit, ChangeDetectorRef, ChangeDetectionStrategy, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';
import { ImageService } from '../image.service';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './products.component.html',
  styleUrls: ['./products.component.css'],
  changeDetection: ChangeDetectionStrategy.Default
})
export class AdminProductsComponent implements OnInit {
  products: any[] = [];
  filtered: any[] = [];
  search = '';
  categoryFilter = '';
  featuredFilter = ''; // '' | 'navbar' | 'homepage' | 'both' | 'normal'
  stockFilter = '';   // '' | 'instock' | 'outofstock' | 'lowstock'
  togglingId: string | null = null; // tracks which product is being quick-toggled
  loading = true;
  showModal = false;
  editMode = false;
  saving = false;
  toast = '';
  toastType = 'success';
  deleteConfirm: any = null;
  viewMode: 'add' | 'list' = 'list';
  gridView = false;
  viewProduct: any = null;
  viewMediaIndex = 0;
  @ViewChild('videoPlayer') videoPlayer?: ElementRef<HTMLVideoElement>;
  mediaFiles: { url: string; type: 'image' | 'video'; name: string }[] = [];
  uploadingMedia = false;

  // Pagination properties
  currentPage = 1;
  itemsPerPage = 10;

  categories: string[] = [];

  form: any = this.emptyForm();

  constructor(private svc: AdminService, private route: ActivatedRoute, public cdr: ChangeDetectorRef, private imageService: ImageService, private cache: AdminCacheService) {}

  ngOnInit() {
    this.route.url.subscribe(segments => {
      this.viewMode = segments.some(s => s.path === 'add') ? 'add' : 'list';
      if (this.viewMode === 'add') { this.form = this.emptyForm(); }
      this.load();
    });
    this.loadCategories();
  }

  loadCategories() {
    this.cache.get('categories', this.svc.getCategories()).subscribe({
      next: (cats: any[]) => {
        this.categories = cats.filter(c => c.status === 'Active').map(c => c.name);
        if (!this.categories.length) this.categories = ['Sofas & Seating','Bedroom Furniture','Dining & Kitchen','Storage & Cabinets','Office Furniture','Outdoor & Garden','Home Decor'];
        this.cdr.detectChanges();
      },
      error: () => {
        this.categories = ['Sofas & Seating','Bedroom Furniture','Dining & Kitchen','Storage & Cabinets','Office Furniture','Outdoor & Garden','Home Decor'];
      }
    });
  }

  load() {
    this.loading = true;
    this.cache.get('products', this.svc.getProducts()).subscribe({
      next: (p: any[]) => { this.products = p.map(item => ({ ...item })); this.applyFilter(); this.loading = false; this.cdr.detectChanges(); },
      error: (err) => { console.error('Products load error'); this.loading = false; this.showToast('Failed to load products. Is the backend running?', 'error'); this.cdr.detectChanges(); }
    });
  }

  emptyForm() {
    return { name:'', category:'', price:0, originalPrice:0, discount:0, description:'', image:'', featuredImage:'', sku:'', brand:'', stock:0, inStock:true, featured:false, featuredFor:'none', premiumCollection:false, material:'', color:'', weight:'', dimensions:'', warranty:'', media:[] };
  }

  applyFilter() {
    let r = [...this.products];
    if (this.search) r = r.filter(p => p.name?.toLowerCase().includes(this.search.toLowerCase()) || p.sku?.toLowerCase().includes(this.search.toLowerCase()));
    if (this.categoryFilter) r = r.filter(p => p.category === this.categoryFilter);
    // Featured filter — split by destination
    if (this.featuredFilter === 'navbar')    r = r.filter(p => p.featured && (p.featuredFor === 'navbar' || p.featuredFor === 'both'));
    else if (this.featuredFilter === 'homepage') r = r.filter(p => p.featured && (p.featuredFor === 'homepage' || p.featuredFor === 'both'));
    else if (this.featuredFilter === 'both')   r = r.filter(p => p.featured && p.featuredFor === 'both');
    else if (this.featuredFilter === 'featured') r = r.filter(p => p.featured);
    else if (this.featuredFilter === 'normal')   r = r.filter(p => !p.featured);
    // Stock filter
    if (this.stockFilter === 'instock')    r = r.filter(p => p.inStock && p.stock > 5);
    else if (this.stockFilter === 'lowstock')  r = r.filter(p => p.inStock && p.stock > 0 && p.stock <= 5);
    else if (this.stockFilter === 'outofstock') r = r.filter(p => !p.inStock || p.stock <= 0);
    this.filtered = r;
    this.currentPage = 1;
  }

  clearFilters() {
    this.search = '';
    this.categoryFilter = '';
    this.featuredFilter = '';
    this.stockFilter = '';
    this.applyFilter();
  }

  get activeFilterCount(): number {
    return [this.search, this.categoryFilter, this.featuredFilter, this.stockFilter].filter(Boolean).length;
  }

  // Quick-toggle featured directly from list/grid without opening modal
  quickToggleFeatured(p: any) {
    if (this.togglingId === p._id) return;
    this.togglingId = p._id;
    const newFeatured = !p.featured;
    const newFeaturedFor = newFeatured ? (p.featuredFor && p.featuredFor !== 'none' ? p.featuredFor : 'both') : 'none';
    this.svc.updateProduct(p._id, { featured: newFeatured, featuredFor: newFeaturedFor }).subscribe({
      next: () => {
        p.featured = newFeatured;
        p.featuredFor = newFeaturedFor;
        this.togglingId = null;
        this.showToast(newFeatured ? '★ Marked as Featured' : 'Removed from Featured');
        this.applyFilter();
        this.cdr.detectChanges();
      },
      error: () => { this.togglingId = null; this.showToast('Toggle failed', 'error'); this.cdr.detectChanges(); }
    });
  }

  getFeaturedForLabel(p: any): string {
    if (!p.featured) return '';
    const map: Record<string, string> = { navbar: 'Navbar', homepage: 'Home', both: 'Navbar+Home', none: '' };
    return map[p.featuredFor] || 'Featured';
  }

  openAdd() {
    this.form = this.emptyForm();
    this.mediaFiles = [];
    this.editMode = false;
    this.showModal = true;
    this.cdr.detectChanges();
  }

  openEdit(p: any) {
    this.form = { ...p }; // spread prevents mutating the list item directly
    this.mediaFiles = Array.isArray(p.media) ? p.media.map((m: any) => ({ ...m })) : (p.image ? [{ url: p.image, type: 'image', name: 'cover' }] : []);
    this.editMode = true;
    this.showModal = true;
    this.cdr.detectChanges();
  }

  openView(p: any) { this.viewProduct = p; this.viewMediaIndex = 0; this.cdr.detectChanges(); }
  closeView() {
    this.videoPlayer?.nativeElement?.pause();
    this.viewProduct = null;
    this.viewMediaIndex = 0;
    this.cdr.detectChanges();
  }

  selectViewMedia(i: number) {
    this.videoPlayer?.nativeElement?.pause();
    this.viewMediaIndex = i;
    this.cdr.detectChanges();
  }
  closeModal() { this.showModal = false; this.cdr.detectChanges(); }

  save() {
    if (!this.form.name || !this.form.category || !this.form.price) { this.showToast('Fill required fields', 'error'); return; }
    this.form.media = this.mediaFiles;
    if (!this.form.image && this.mediaFiles.length > 0) {
      this.form.image = this.mediaFiles.find(m => m.type === 'image')?.url || '';
    }
    if (!this.form.featuredImage && this.mediaFiles.length > 0) {
      this.form.featuredImage = this.mediaFiles.find(m => m.type === 'image')?.url || '';
    }
    this.saving = true;
    const obs = this.editMode ? this.svc.updateProduct(this.form._id, this.form) : this.svc.addProduct(this.form);
    obs.subscribe({
      next: () => { this.saving = false; this.showModal = false; this.cache.invalidate('products'); this.load(); this.showToast(this.editMode ? 'Product updated!' : 'Product added!'); this.cdr.detectChanges(); },
      error: () => { this.saving = false; this.showToast('Error saving product', 'error'); this.cdr.detectChanges(); }
    });
  }

  confirmDelete(p: any) { this.deleteConfirm = p; this.cdr.detectChanges(); }
  cancelDelete() { this.deleteConfirm = null; this.cdr.detectChanges(); }
  doDelete() {
    this.svc.deleteProduct(this.deleteConfirm._id).subscribe({
      next: () => { this.deleteConfirm = null; this.cache.invalidate('products'); this.load(); this.showToast('Product deleted'); this.cdr.detectChanges(); },
      error: () => { this.deleteConfirm = null; this.showToast('Error deleting', 'error'); this.cdr.detectChanges(); }
    });
  }

  onMediaUpload(e: any) {
    const files: FileList = e.target.files;
    if (!files?.length) return;
    this.uploadingMedia = true;
    let done = 0;
    Array.from(files).forEach(file => {
      this.svc.uploadFile(file).subscribe({
        next: (r: any) => {
          this.mediaFiles.push({ url: r.url, type: r.type === 'video' ? 'video' : 'image', name: file.name });
          done++;
          if (done === files.length) { this.uploadingMedia = false; }
          this.cdr.detectChanges();
        },
        error: () => { done++; if (done === files.length) this.uploadingMedia = false; this.showToast('Upload failed', 'error'); }
      });
    });
    e.target.value = '';
  }

  removeMedia(i: number) { this.mediaFiles.splice(i, 1); this.cdr.detectChanges(); }
  setCover(i: number) { this.form.image = this.mediaFiles[i].url; this.cdr.detectChanges(); }
  setFeatured(i: number) { this.form.featuredImage = this.mediaFiles[i].url; this.cdr.detectChanges(); }

  onDiscountChange() {
    const orig = +this.form.originalPrice;
    const disc = +this.form.discount;
    if (orig > 0 && disc > 0 && disc <= 100) {
      this.form.price = Math.round(orig - (orig * disc / 100));
    } else if (orig > 0 && disc === 0) {
      this.form.price = orig;
    }
    this.cdr.detectChanges();
  }

  onImageUpload(e: any) {
    const file = e.target.files[0];
    if (!file) return;
    this.svc.uploadFile(file).subscribe({ next: (r: any) => { this.form.image = r.url; this.cdr.detectChanges(); }, error: () => this.showToast('Upload failed', 'error') });
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type;
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }

  get uniqueCategories(): string[] { return [...new Set(this.products.map(p => p.category).filter(Boolean))]; }

  getProductImage(product: any): string {
    return this.imageService.resolve(product);
  }

  // Pagination methods
  get totalPages(): number {
    return Math.ceil(this.filtered.length / this.itemsPerPage);
  }

  get paginatedItems(): any[] {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    const end = start + this.itemsPerPage;
    return this.filtered.slice(start, end);
  }

  get pageNumbers(): number[] {
    const pages: number[] = [];
    const maxVisible = 9; // Show at most 9 page numbers
    let startPage = Math.max(1, this.currentPage - 4);
    let endPage = Math.min(this.totalPages, startPage + maxVisible - 1);
    
    if (endPage - startPage + 1 < maxVisible) {
      startPage = Math.max(1, endPage - maxVisible + 1);
    }
    
    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }
    return pages;
  }

  goToPage(page: number) {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.cdr.detectChanges();
    }
  }

  previousPage() {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.cdr.detectChanges();
    }
  }

  nextPage() {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.cdr.detectChanges();
    }
  }
}
