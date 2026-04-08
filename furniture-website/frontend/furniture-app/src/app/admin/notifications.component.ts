import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-admin-notifications',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast">{{ toast }}</div>

  <!-- Summary badges -->
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px" *ngIf="!loading">
    <button class="notif-type-btn" [class.active]="typeFilter===''" (click)="typeFilter='';applyFilter()">
      All <span class="notif-count-badge">{{ all.length }}</span>
    </button>
    <button class="notif-type-btn orders" [class.active]="typeFilter==='Orders'" (click)="typeFilter='Orders';applyFilter()">
      Orders <span class="notif-count-badge">{{ countByType('Orders') }}</span>
    </button>
    <button class="notif-type-btn stock" [class.active]="typeFilter==='Stock'" (click)="typeFilter='Stock';applyFilter()">
      Stock <span class="notif-count-badge">{{ countByType('Stock') }}</span>
    </button>
    <button class="notif-type-btn returns" [class.active]="typeFilter==='Returns'" (click)="typeFilter='Returns';applyFilter()">
      Returns <span class="notif-count-badge">{{ countByType('Returns') }}</span>
    </button>
    <button class="notif-type-btn system" [class.active]="typeFilter==='System'" (click)="typeFilter='System';applyFilter()">
      System <span class="notif-count-badge">{{ countByType('System') }}</span>
    </button>
  </div>

  <!-- Filters bar -->
  <div class="filters-bar" style="margin-bottom:16px">
    <div class="search-wrap" style="flex:1;min-width:200px">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input type="text" [(ngModel)]="searchQ" (ngModelChange)="applyFilter()" placeholder="Search notifications…"/>
    </div>
    <select [(ngModel)]="readFilter" (ngModelChange)="applyFilter()">
      <option value="">All Status</option>
      <option value="unread">Unread only</option>
      <option value="read">Read only</option>
    </select>
    <select [(ngModel)]="sortOrder" (ngModelChange)="applyFilter()">
      <option value="newest">Newest First</option>
      <option value="oldest">Oldest First</option>
    </select>
  </div>

  <div class="skeleton-table" *ngIf="loading"><div class="skeleton-row" *ngFor="let i of [1,2,3,4,5]"></div></div>

  <div class="card" *ngIf="!loading" style="padding:0">
    <div class="notif-full-list">
      <div class="notif-full-item" *ngFor="let n of filtered"
           [class.unread]="!n.read" (click)="markOne(n)">
        <div class="notif-dot"
             [class.dot-order]="n.type==='Orders'"
             [class.dot-stock]="n.type==='Stock'"
             [class.dot-return]="n.type==='Returns'"></div>
        <div class="notif-body">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <p class="notif-title">{{ n.title }}</p>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
              <span class="badge"
                [ngClass]="n.type==='Orders' ? 'badge-info' : n.type==='Stock' ? 'badge-warn' : n.type==='Returns' ? 'badge-blue' : 'badge-success'"
                style="font-size:10px">{{ n.type }}</span>
              <span class="badge" [ngClass]="n.read ? 'badge-success' : 'badge-danger'" style="font-size:10px">
                {{ n.read ? 'Read' : 'Unread' }}
              </span>
            </div>
          </div>
          <p class="notif-text">{{ n.body }}</p>
          <span class="notif-time">{{ n.createdAt | date:'dd MMM yyyy, HH:mm' }}</span>
        </div>
      </div>
      <div class="empty-row" *ngIf="filtered.length===0 && !loading">
        No notifications match your filters
      </div>
    </div>
  </div>
</div>`,
  styleUrls: ['./products.component.css']
})
export class AdminNotificationsComponent implements OnInit {
  all: any[] = [];
  filtered: any[] = [];
  loading = true;
  toast = '';
  searchQ = '';
  typeFilter = '';
  readFilter = '';
  sortOrder = 'newest';

  private readonly base = environment.apiUrl;

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef, private http: HttpClient) {}

  ngOnInit() { this.load(); this.svc.refreshUnreadCount(); }

  load() {
    this.loading = true;
    this.cache.get('notifications', this.svc.getNotifications()).subscribe({
      next: (n: any[]) => { this.all = n; this.applyFilter(); this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilter() {
    let list = [...this.all];
    if (this.searchQ.trim()) {
      const q = this.searchQ.toLowerCase();
      list = list.filter(n => n.title?.toLowerCase().includes(q) || n.body?.toLowerCase().includes(q));
    }
    if (this.typeFilter) list = list.filter(n => n.type === this.typeFilter);
    if (this.readFilter === 'unread') list = list.filter(n => !n.read);
    if (this.readFilter === 'read')   list = list.filter(n => n.read);
    list.sort((a, b) => {
      const da = new Date(a.createdAt).getTime();
      const db = new Date(b.createdAt).getTime();
      return this.sortOrder === 'newest' ? db - da : da - db;
    });
    this.filtered = list;
    this.cdr.detectChanges();
  }

  get unread(): number { return this.all.filter(n => !n.read).length; }
  get readCount(): number { return this.all.filter(n => n.read).length; }
  countByType(type: string): number { return this.all.filter(n => n.type === type).length; }

  markAll() {
    this.svc.markAllRead().subscribe({
      next: () => { this.all.forEach(n => n.read = true); this.cache.invalidate('notifications'); this.applyFilter(); this.showToast('All marked as read'); },
      error: () => {}
    });
  }

  markOne(n: any) {
    if (n.read) return;
    this.svc.markRead(n._id).subscribe({
      next: () => { n.read = true; this.applyFilter(); },
      error: () => {}
    });
  }

  clearRead() {
    const readIds = this.all.filter(n => n.read).map(n => n._id);
    if (!readIds.length) return;
    // Delete read notifications one by one using the admin notifications endpoint
    let done = 0;
    readIds.forEach(id => {
      this.http.delete(`${this.base}/admin/notifications/${id}`).subscribe({
        next: () => {
          done++;
          if (done === readIds.length) {
            this.all = this.all.filter(n => !n.read);
            this.applyFilter();
            this.showToast(`Cleared ${readIds.length} read notification(s)`);
          }
        },
        error: () => {
          done++;
          if (done === readIds.length) {
            // Reload to get accurate state
            this.load();
            this.showToast('Some notifications could not be deleted');
          }
        }
      });
    });
  }

  showToast(msg: string) {
    this.toast = msg; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
