import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-messages',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  styleUrls: ['./products.component.css'],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast" [class.toast-error]="toastType==='error'">{{ toast }}</div>

  <!-- Delete confirm -->
  <div class="modal-overlay" *ngIf="deleteConfirm" (click)="deleteConfirm=null">
    <div class="confirm-modal" (click)="$event.stopPropagation()">
      <h3>Confirm Delete</h3>
      <p>Delete this {{ activeTab === 'messages' ? 'message' : 'subscriber' }}?</p>
      <div class="confirm-actions">
        <button class="btn btn-ghost" (click)="deleteConfirm=null">Cancel</button>
        <button class="btn btn-danger" (click)="doDelete()">Delete</button>
      </div>
    </div>
  </div>

  <!-- Tabs -->
  <div class="tabs" style="margin-bottom:20px">
    <button class="tab" [class.active]="activeTab==='messages'" (click)="activeTab='messages'; applyFilter()">
      Contact Messages
      <span class="msg-count-badge" *ngIf="unreadCount > 0">{{ unreadCount }}</span>
    </button>
    <button class="tab" [class.active]="activeTab==='subscribers'" (click)="activeTab='subscribers'; applyFilter()">
      Newsletter Subscribers
    </button>
  </div>

  <!-- Search + filter bar -->
  <div class="filters-bar">
    <div class="search-wrap">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input type="text" [placeholder]="activeTab==='messages' ? 'Search by name, email or message…' : 'Search by email…'"
             [(ngModel)]="search" (ngModelChange)="applyFilter()"/>
    </div>
    <select *ngIf="activeTab==='messages'" [(ngModel)]="statusFilter" (ngModelChange)="applyFilter()">
      <option value="">All Status</option>
      <option value="unread">Unread</option>
      <option value="read">Read</option>
      <option value="replied">Replied</option>
    </select>
  </div>

  <!-- Skeleton -->
  <div class="skeleton-table" *ngIf="loading">
    <div class="skeleton-row" *ngFor="let i of [1,2,3,4,5]"></div>
  </div>

  <!-- ══ CONTACT MESSAGES TABLE ══ -->
  <div class="card" *ngIf="!loading && activeTab==='messages'">
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Sender</th>
            <th>Subject / Topic</th>
            <th>Message</th>
            <th>Date</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let m of filtered" [class.msg-unread]="m.status==='unread'">
            <td>
              <div class="product-cell">
                <!-- Profile image if user has an account, else initial avatar -->
                <div class="msg-avatar-wrap">
                  <img *ngIf="m.userProfileImage"
                       [src]="m.userProfileImage"
                       [alt]="m.name"
                       class="msg-avatar-img"
                       (error)="m.userProfileImage=''"/>
                  <div *ngIf="!m.userProfileImage" class="msg-avatar">{{ m.name?.charAt(0)?.toUpperCase() }}</div>
                  <span class="msg-registered-dot" *ngIf="m.userProfileImage" title="Registered user"></span>
                </div>
                <div>
                  <span class="product-name">{{ m.name }}</span>
                  <span class="product-sku">{{ m.email }}</span>
                  <span class="product-sku" *ngIf="m.phone">{{ m.phone }}</span>
                </div>
              </div>
            </td>
            <td>
              <div>
                <span class="msg-subject">{{ m.subject || '—' }}</span>
                <span class="badge badge-info" *ngIf="m.category" style="margin-top:3px;display:block;width:fit-content">{{ m.category }}</span>
              </div>
            </td>
            <td class="msg-preview">{{ m.message | slice:0:80 }}{{ m.message?.length > 80 ? '…' : '' }}</td>
            <td class="text-muted" style="white-space:nowrap">{{ m.createdAt | date:'dd MMM yyyy, h:mm a' }}</td>
            <td>
              <select class="status-select" [(ngModel)]="m.status" (change)="updateStatus(m)">
                <option value="unread">Unread</option>
                <option value="read">Read</option>
                <option value="replied">Replied</option>
              </select>
            </td>
            <td>
              <div class="action-btns">
                <button class="icon-btn view-btn" (click)="openMessage(m)" title="View full message">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
                <a [href]="'mailto:' + m.email + '?subject=Re: ' + (m.subject || 'Your message')" class="icon-btn edit-btn" title="Reply via email">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                </a>
                <button class="icon-btn delete-btn" (click)="deleteConfirm=m" title="Delete">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                </button>
              </div>
            </td>
          </tr>
          <tr *ngIf="filtered.length===0"><td colspan="6" class="empty-row">No messages found</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- ══ SUBSCRIBERS TABLE ══ -->
  <div class="card" *ngIf="!loading && activeTab==='subscribers'">
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>#</th><th>Email</th><th>Name</th><th>Status</th><th>Joined</th><th>Actions</th></tr>
        </thead>
        <tbody>
          <tr *ngFor="let s of filtered; let i = index">
            <td class="text-muted">{{ i + 1 }}</td>
            <td><strong>{{ s.email }}</strong></td>
            <td class="text-muted">{{ s.name || '—' }}</td>
            <td><span class="badge" [ngClass]="s.status==='Subscribed' ? 'badge-success' : 'badge-danger'">{{ s.status }}</span></td>
            <td class="text-muted" style="white-space:nowrap">{{ s.joined | date:'dd MMM yyyy' }}</td>
            <td>
              <button class="icon-btn delete-btn" (click)="deleteConfirm=s" title="Delete">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>
            </td>
          </tr>
          <tr *ngIf="filtered.length===0"><td colspan="6" class="empty-row">No subscribers found</td></tr>
        </tbody>
      </table>
    </div>
    <div class="pagination-wrapper" *ngIf="filtered.length > 0">
      <span class="pag-text">{{ filtered.length }} subscriber{{ filtered.length !== 1 ? 's' : '' }}</span>
    </div>
  </div>

  <!-- View Message Modal -->
  <div class="modal-overlay" *ngIf="selectedMessage" (click)="selectedMessage=null">
    <div class="modal" style="max-width:560px" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <div class="msg-modal-sender">
          <div class="msg-avatar-wrap">
            <img *ngIf="selectedMessage.userProfileImage"
                 [src]="selectedMessage.userProfileImage"
                 [alt]="selectedMessage.name"
                 class="msg-avatar-img msg-avatar-img--lg"
                 (error)="selectedMessage.userProfileImage=''"/>
            <div *ngIf="!selectedMessage.userProfileImage" class="msg-avatar msg-avatar--lg">{{ selectedMessage.name?.charAt(0)?.toUpperCase() }}</div>
          </div>
          <div>
            <h3 style="margin:0;font-size:15px">{{ selectedMessage.name }}</h3>
            <span style="font-size:12px;color:var(--text-2)">{{ selectedMessage.email }}</span>
          </div>
        </div>
        <button class="close-btn" (click)="selectedMessage=null">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="modal-body">
        <div class="msg-detail-grid">
          <div class="msg-detail-row"><span class="msg-detail-label">Name</span><span>{{ selectedMessage.name }}</span></div>
          <div class="msg-detail-row"><span class="msg-detail-label">Email</span><a [href]="'mailto:'+selectedMessage.email">{{ selectedMessage.email }}</a></div>
          <div class="msg-detail-row" *ngIf="selectedMessage.phone"><span class="msg-detail-label">Phone</span><span>{{ selectedMessage.phone }}</span></div>
          <div class="msg-detail-row" *ngIf="selectedMessage.subject"><span class="msg-detail-label">Subject</span><span>{{ selectedMessage.subject }}</span></div>
          <div class="msg-detail-row" *ngIf="selectedMessage.category"><span class="msg-detail-label">Topic</span><span class="badge badge-info">{{ selectedMessage.category }}</span></div>
          <div class="msg-detail-row"><span class="msg-detail-label">Date</span><span>{{ selectedMessage.createdAt | date:'dd MMM yyyy, h:mm a' }}</span></div>
        </div>
        <div class="msg-body-text">{{ selectedMessage.message }}</div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" (click)="selectedMessage=null">Close</button>
        <a class="btn btn-primary" [href]="'mailto:' + selectedMessage.email + '?subject=Re: ' + (selectedMessage.subject || 'Your message')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          Reply via Email
        </a>
      </div>
    </div>
  </div>
</div>
  `
})
export class AdminMessagesComponent implements OnInit {
  activeTab: 'messages' | 'subscribers' = 'messages';
  messages: any[] = [];
  subscribers: any[] = [];
  filtered: any[] = [];
  search = '';
  statusFilter = '';
  loading = true;
  toast = '';
  toastType = 'success';
  deleteConfirm: any = null;
  selectedMessage: any = null;

  get unreadCount(): number {
    return this.messages.filter(m => m.status === 'unread').length;
  }

  constructor(private svc: AdminService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    // Load both in parallel
    this.svc.getMessages().subscribe({
      next: (m: any[]) => { this.messages = m; this.applyFilter(); this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.showToast('Failed to load messages', 'error'); this.cdr.detectChanges(); }
    });
    this.svc.getSubscribers().subscribe({
      next: (s: any[]) => { this.subscribers = s; if (this.activeTab === 'subscribers') this.applyFilter(); this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  applyFilter() {
    const src = this.activeTab === 'messages' ? this.messages : this.subscribers;
    let r = [...src];
    if (this.search.trim()) {
      const q = this.search.trim().toLowerCase();
      r = r.filter(x =>
        (x.email || '').toLowerCase().includes(q) ||
        (x.name || '').toLowerCase().includes(q) ||
        (x.message || '').toLowerCase().includes(q) ||
        (x.subject || '').toLowerCase().includes(q)
      );
    }
    if (this.activeTab === 'messages' && this.statusFilter) {
      r = r.filter(x => x.status === this.statusFilter);
    }
    this.filtered = r;
    this.cdr.detectChanges();
  }

  openMessage(m: any) {
    this.selectedMessage = m;
    if (m.status === 'unread') this.updateStatus({ ...m, status: 'read' });
    this.cdr.detectChanges();
  }

  updateStatus(m: any) {
    this.svc.updateMessage(m._id, m.status).subscribe({
      next: () => {
        const idx = this.messages.findIndex(x => x._id === m._id);
        if (idx > -1) this.messages[idx].status = m.status;
        this.applyFilter();
        this.cdr.detectChanges();
      },
      error: () => this.showToast('Failed to update status', 'error')
    });
  }

  doDelete() {
    const item = this.deleteConfirm;
    this.deleteConfirm = null;
    if (this.activeTab === 'messages') {
      this.svc.deleteMessage(item._id).subscribe({
        next: () => { this.messages = this.messages.filter(x => x._id !== item._id); this.applyFilter(); this.showToast('Message deleted'); },
        error: () => this.showToast('Delete failed', 'error')
      });
    } else {
      this.svc.deleteSubscriber(item._id).subscribe({
        next: () => { this.subscribers = this.subscribers.filter(x => x._id !== item._id); this.applyFilter(); this.showToast('Subscriber removed'); },
        error: () => this.showToast('Delete failed', 'error')
      });
    }
    this.cdr.detectChanges();
  }

  exportCsv() {
    const rows = [['Email', 'Name', 'Status', 'Joined']];
    this.subscribers.forEach(s => rows.push([s.email, s.name || '', s.status, new Date(s.joined).toLocaleDateString()]));
    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `subscribers_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type;
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
