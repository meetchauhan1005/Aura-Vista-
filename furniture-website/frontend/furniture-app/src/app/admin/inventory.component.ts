import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast" [class.toast-error]="toastType==='error'">{{ toast }}</div>

  <!-- Summary Cards -->
  <div class="stats-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px" *ngIf="!loading">
    <div class="stat-card red" style="cursor:pointer" (click)="stockFilter='out';applyFilter()">
      <div class="stat-body">
        <span class="stat-label">Out of Stock</span>
        <span class="stat-value">{{ outCount }}</span>
        <span class="stat-meta">Needs restocking</span>
      </div>
      <div class="stat-icon-wrap red">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
      </div>
    </div>
    <div class="stat-card orange" style="cursor:pointer" (click)="stockFilter='low';applyFilter()">
      <div class="stat-body">
        <span class="stat-label">Low Stock</span>
        <span class="stat-value">{{ lowCount }}</span>
        <span class="stat-meta">1–5 units remaining</span>
      </div>
      <div class="stat-icon-wrap orange">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      </div>
    </div>
    <div class="stat-card green" style="cursor:pointer" (click)="stockFilter='ok';applyFilter()">
      <div class="stat-body">
        <span class="stat-label">In Stock</span>
        <span class="stat-value">{{ okCount }}</span>
        <span class="stat-meta">6+ units available</span>
      </div>
      <div class="stat-icon-wrap green">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
      </div>
    </div>
    <div class="stat-card blue" style="cursor:pointer" (click)="stockFilter='';applyFilter()">
      <div class="stat-body">
        <span class="stat-label">Total Products</span>
        <span class="stat-value">{{ products.length }}</span>
        <span class="stat-meta">All categories</span>
      </div>
      <div class="stat-icon-wrap blue">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
      </div>
    </div>
  </div>

  <!-- Filters -->
  <div class="filters-bar">
    <div class="search-wrap">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input type="text" placeholder="Search products..." [(ngModel)]="search" (ngModelChange)="applyFilter()"/>
    </div>
    <select [(ngModel)]="categoryFilter" (ngModelChange)="applyFilter()">
      <option value="">All Categories</option>
      <option *ngFor="let c of categories" [value]="c">{{ c }}</option>
    </select>
    <select [(ngModel)]="stockFilter" (ngModelChange)="applyFilter()">
      <option value="">All Stock</option>
      <option value="out">Out of Stock</option>
      <option value="low">Low Stock (1–5)</option>
      <option value="ok">In Stock (6+)</option>
    </select>
    <button class="btn btn-ghost" *ngIf="stockFilter || search || categoryFilter" (click)="clearFilters()">Clear filters</button>
  </div>

  <div class="skeleton-table" *ngIf="loading"><div class="skeleton-row" *ngFor="let i of [1,2,3,4,5]"></div></div>

  <div class="card" *ngIf="!loading">
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>SKU</th>
            <th>Category</th>
            <th>Price</th>
            <th>Current Stock</th>
            <th>Status</th>
            <th>Update Stock</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let p of filtered" [class.row-danger]="p.stock <= 0" [class.row-warn]="p.stock > 0 && p.stock <= 5">
            <td><strong>{{ p.name }}</strong></td>
            <td><code style="font-size:11px;background:var(--muted-bg);padding:2px 6px;border-radius:4px">{{ p.sku || '—' }}</code></td>
            <td><span class="badge badge-info">{{ p.category }}</span></td>
            <td>₹{{ p.price | number:'1.0-0' }}</td>
            <td>
              <span class="badge" [ngClass]="p.stock<=0 ? 'badge-danger' : p.stock<=5 ? 'badge-warn' : 'badge-success'">
                {{ p.stock }}
              </span>
            </td>
            <td>
              <span class="badge" [ngClass]="p.inStock ? 'badge-success' : 'badge-danger'">
                {{ p.inStock ? 'In Stock' : 'Out of Stock' }}
              </span>
            </td>
            <td>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="number" [(ngModel)]="p._newStock" min="0"
                  [placeholder]="p.stock"
                  style="width:72px;padding:6px 8px;border:1px solid var(--card-border);border-radius:7px;font-size:12px;background:var(--card-bg);color:var(--text-primary);outline:none"/>
                <button class="btn btn-primary" style="padding:6px 12px;font-size:12px"
                  [disabled]="p._saving"
                  (click)="updateStock(p)">
                  {{ p._saving ? '…' : 'Update' }}
                </button>
              </div>
            </td>
          </tr>
          <tr *ngIf="filtered.length===0">
            <td colspan="7" class="empty-row">No products match your filters</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</div>`,
  styleUrls: ['./products.component.css', './inventory.component.css']
})
export class AdminInventoryComponent implements OnInit {
  products: any[] = [];
  filtered: any[] = [];
  search = '';
  stockFilter = '';
  categoryFilter = '';
  loading = true;
  toast = '';
  toastType = 'success';

  get categories(): string[] {
    return [...new Set(this.products.map(p => p.category).filter(Boolean))].sort();
  }
  get outCount(): number { return this.products.filter(p => p.stock <= 0).length; }
  get lowCount(): number { return this.products.filter(p => p.stock > 0 && p.stock <= 5).length; }
  get okCount():  number { return this.products.filter(p => p.stock > 5).length; }

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.cache.get('inventory', this.svc.getInventory()).subscribe({
      next: (p: any[]) => { this.products = p; this.applyFilter(); this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilter() {
    let r = [...this.products];
    if (this.search) r = r.filter(p => p.name?.toLowerCase().includes(this.search.toLowerCase()) || p.sku?.toLowerCase().includes(this.search.toLowerCase()));
    if (this.categoryFilter) r = r.filter(p => p.category === this.categoryFilter);
    if (this.stockFilter === 'out') r = r.filter(p => p.stock <= 0);
    else if (this.stockFilter === 'low') r = r.filter(p => p.stock > 0 && p.stock <= 5);
    else if (this.stockFilter === 'ok') r = r.filter(p => p.stock > 5);
    this.filtered = r;
  }

  clearFilters() { this.search = ''; this.stockFilter = ''; this.categoryFilter = ''; this.applyFilter(); }

  updateStock(p: any) {
    const stock = Number(p._newStock);
    if (isNaN(stock) || stock < 0) { this.showToast('Invalid stock value', 'error'); return; }
    p._saving = true;
    this.svc.updateInventory(p._id, stock).subscribe({
      next: () => {
        p.stock = stock;
        p.inStock = stock > 0;
        p._newStock = null;
        p._saving = false;
        this.cache.invalidate('inventory');
        this.showToast(`Stock updated to ${stock} for "${p.name}"`);
        this.cdr.detectChanges();
      },
      error: () => { p._saving = false; this.showToast('Failed to update stock', 'error'); this.cdr.detectChanges(); }
    });
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
