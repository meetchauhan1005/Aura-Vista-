import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute, Router, NavigationEnd } from '@angular/router';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';
import { ImageService } from '../image.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-admin-website',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './website.component.html',
  styleUrls: ['./products.component.css']
})
export class AdminWebsiteComponent implements OnInit {
  viewMode: 'homepage' | 'banners' | 'reviews' | 'seo' = 'homepage';
  banners: any[] = [];
  reviews: any[] = [];
  toast = '';
  toastType = 'success';
  loading = true;
  showBannerModal = false;
  editBannerMode = false;
  saving = false;
  deleteConfirm: any = null;

  reviewView: 'grouped' | 'cards' = 'grouped';
  reviewSearch = '';
  reviewStatusFilter = '';
  filteredReviews: any[] = [];

  get pendingCount(): number {
    return this.reviews.filter(r => r.status === 'Pending').length;
  }

  applyReviewFilter() {
    let r = [...this.reviews];
    if (this.reviewStatusFilter) r = r.filter(x => x.status === this.reviewStatusFilter);
    if (this.reviewSearch.trim()) {
      const q = this.reviewSearch.trim().toLowerCase();
      r = r.filter(x =>
        (x.customer || '').toLowerCase().includes(q) ||
        (x.productName || '').toLowerCase().includes(q) ||
        (x.text || '').toLowerCase().includes(q)
      );
    }
    this.filteredReviews = r;
    this.cdr.detectChanges();
  }

  get groupedFilteredReviews(): any[] {
    const map = new Map<string, any>();
    for (const r of this.filteredReviews) {
      const pid = r.productId?._id || r.productId || 'unknown';
      const key = String(pid);
      if (!map.has(key)) {
        const prod = r.productId && typeof r.productId === 'object' ? r.productId : {};
        const resolvedImage = this.imageService.resolve(
          Object.keys(prod).length ? prod : { image: r.productImage || '' }
        );
        map.set(key, {
          productId: key,
          productName: r.productName || prod.name || 'Unknown Product',
          productImage: resolvedImage,
          productCategory: prod.category || '',
          productPrice: prod.price || 0,
          reviews: []
        });
      }
      map.get(key).reviews.push(r);
    }
    return Array.from(map.values()).map(g => ({
      ...g,
      avgRating: g.reviews.reduce((s: number, r: any) => s + (r.rating || 0), 0) / g.reviews.length
    }));
  }

  bannerForm: any = { name:'', type:'Hero', status:'Active', position:'Homepage Hero', imageUrl:'', colour:'#8B5E3C', link:'' };
  bannerTypes = ['Hero','Promotional','Slider','Category'];

  seoForm: any = { title:'Aura Vista Furniture', description:'Premium furniture for your home', keywords:'furniture, sofa, chair, table', ogTitle:'', ogDescription:'', ogImage:'' };

  homepageContent: any = { heroTitle:'Transform Your Space', heroSubtitle:'Premium furniture for modern living', heroButtonText:'Shop Now', featuredTitle:'Featured Collection', aboutText:'' };

  constructor(private svc: AdminService, private cache: AdminCacheService, private route: ActivatedRoute, private router: Router, private cdr: ChangeDetectorRef, private imageService: ImageService) {}

  ngOnInit() {
    // Set viewMode immediately from current URL (handles direct navigation & refresh)
    this.setViewModeFromUrl(this.router.url);
    this.load();

    // Re-run whenever the user navigates to a different sub-route
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe((e: any) => {
      const newMode = this.getModeFromUrl(e.urlAfterRedirects);
      if (newMode !== this.viewMode) {
        this.viewMode = newMode;
        this.load();
      }
    });
  }

  private getModeFromUrl(url: string): 'homepage' | 'banners' | 'reviews' | 'seo' {
    if (url.includes('/reviews'))  return 'reviews';
    if (url.includes('/banners'))  return 'banners';
    if (url.includes('/seo'))      return 'seo';
    if (url.includes('/homepage')) return 'homepage';
    return 'homepage';
  }

  private setViewModeFromUrl(url: string) {
    this.viewMode = this.getModeFromUrl(url);
  }

  load() {
    this.loading = true;
    if (this.viewMode === 'banners') {
      this.cache.get('banners', this.svc.getBanners()).subscribe({
        next: (b: any[]) => { this.banners = b; this.loading = false; this.cdr.detectChanges(); },
        error: (err) => { console.error('Banners error:', err); this.loading = false; this.showToast('Failed to load banners', 'error'); this.cdr.detectChanges(); }
      });
    } else if (this.viewMode === 'reviews') {
      this.cache.get('reviews', this.svc.getReviews()).subscribe({
        next: (r: any[]) => { this.reviews = r; this.filteredReviews = r; this.loading = false; this.cdr.detectChanges(); },
        error: (err) => { console.error('Reviews error:', err); this.loading = false; this.showToast('Failed to load reviews', 'error'); this.cdr.detectChanges(); }
      });
    } else if (this.viewMode === 'seo') {
      this.cache.get('seo', this.svc.getSeoSettings()).subscribe({
        next: (s: any) => { if (s) this.seoForm = { ...this.seoForm, ...s }; this.loading = false; this.cdr.detectChanges(); },
        error: () => { this.loading = false; this.cdr.detectChanges(); }
      });
    } else {
      this.cache.get('seo', this.svc.getSeoSettings()).subscribe({
        next: (s: any) => { if (s?.homepageContent) this.homepageContent = s.homepageContent; this.loading = false; this.cdr.detectChanges(); },
        error: () => { this.loading = false; this.cdr.detectChanges(); }
      });
    }
  }

  openAddBanner() { this.bannerForm = { name:'', type:'Hero', status:'Active', position:'Homepage Hero', imageUrl:'', colour:'#8B5E3C', link:'' }; this.editBannerMode = false; this.showBannerModal = true; this.cdr.detectChanges(); }
  openEditBanner(b: any) { this.bannerForm = { ...b }; this.editBannerMode = true; this.showBannerModal = true; this.cdr.detectChanges(); }

  saveBanner() {
    this.saving = true;
    const obs = this.editBannerMode ? this.svc.updateBanner(this.bannerForm._id, this.bannerForm) : this.svc.addBanner(this.bannerForm);
    obs.subscribe({ next: () => { this.saving = false; this.showBannerModal = false; this.cache.invalidate('banners'); this.load(); this.showToast('Banner saved!'); this.cdr.detectChanges(); }, error: () => { this.saving = false; this.showToast('Error', 'error'); this.cdr.detectChanges(); } });
  }

  deleteBanner(b: any) {
    this.svc.deleteBanner(b._id).subscribe({ next: () => { this.banners = this.banners.filter(x => x._id !== b._id); this.cache.invalidate('banners'); this.showToast('Deleted'); this.deleteConfirm = null; this.cdr.detectChanges(); }, error: () => this.showToast('Error', 'error') });
  }

  updateReviewStatus(r: any, status: string) {
    this.svc.updateReview(r._id, { status }).subscribe({ next: () => { r.status = status; this.showToast('Review updated!'); this.cdr.detectChanges(); }, error: () => this.showToast('Error', 'error') });
  }

  deleteReview(r: any) {
    this.svc.deleteReview(r._id).subscribe({ next: () => { this.reviews = this.reviews.filter(x => x._id !== r._id); this.cache.invalidate('reviews'); this.showToast('Deleted'); this.deleteConfirm = null; this.cdr.detectChanges(); }, error: () => this.showToast('Error', 'error') });
  }

  saveSeo() {
    this.saving = true;
    this.svc.saveSeoSettings(this.seoForm).subscribe({ next: () => { this.saving = false; this.showToast('SEO settings saved!'); this.cdr.detectChanges(); }, error: () => { this.saving = false; this.showToast('Error', 'error'); this.cdr.detectChanges(); } });
  }

  saveHomepage() {
    this.saving = true;
    this.svc.saveSeoSettings({ homepageContent: this.homepageContent }).subscribe({ next: () => { this.saving = false; this.showToast('Homepage content saved!'); this.cdr.detectChanges(); }, error: () => { this.saving = false; this.showToast('Error', 'error'); this.cdr.detectChanges(); } });
  }

  onBannerImageUpload(e: any) {
    const file = e.target.files[0];
    if (!file) return;
    this.svc.uploadFile(file).subscribe({ next: (r: any) => this.bannerForm.imageUrl = r.url, error: () => this.showToast('Upload failed', 'error') });
  }

  reviewStatusClass(s: string): string {
    const m: Record<string,string> = { Approved:'badge-success', Pending:'badge-warn', Rejected:'badge-danger', Featured:'badge-info' };
    return m[s] || 'badge-info';
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type;
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
