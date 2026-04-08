import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';

@Component({
  selector: 'app-admin-discounts',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast" [class.toast-error]="toastType==='error'">{{ toast }}</div>
  <div class="modal-overlay" *ngIf="deleteConfirm" (click)="deleteConfirm=null">
    <div class="confirm-modal" (click)="$event.stopPropagation()">
      <h3>Delete Coupon?</h3><p>Delete <strong>{{ deleteConfirm.code }}</strong>?</p>
      <div class="confirm-actions"><button class="btn btn-ghost" (click)="deleteConfirm=null">Cancel</button><button class="btn btn-danger" (click)="doDelete()">Delete</button></div>
    </div>
  </div>
  <div class="modal-overlay" *ngIf="showModal" (click)="showModal=false">
    <div class="modal" (click)="$event.stopPropagation()">
      <div class="modal-header"><h3>{{ editMode ? 'Edit' : 'Add' }} Coupon</h3><button class="close-btn" (click)="showModal=false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="field"><label>Code *</label><input type="text" [(ngModel)]="form.code" placeholder="SAVE20" style="text-transform:uppercase"/></div>
          <div class="field"><label>Description</label><input type="text" [(ngModel)]="form.description" placeholder="20% off all items"/></div>
          <div class="field"><label>Discount Type</label><select [(ngModel)]="form.discountType"><option value="percentage">Percentage (%)</option><option value="fixed">Fixed (₹)</option></select></div>
          <div class="field"><label>Discount Value</label><input type="number" [(ngModel)]="form.discountValue" placeholder="20"/></div>
          <div class="field"><label>Min Purchase (₹)</label><input type="number" [(ngModel)]="form.minPurchase" placeholder="0"/></div>
          <div class="field"><label>Max Discount (₹)</label><input type="number" [(ngModel)]="form.maxDiscount" placeholder="Optional"/></div>
          <div class="field"><label>Valid From</label><input type="date" [(ngModel)]="form.validFrom"/></div>
          <div class="field"><label>Valid Until</label><input type="date" [(ngModel)]="form.validUntil"/></div>
          <div class="field"><label>Usage Limit</label><input type="number" [(ngModel)]="form.usageLimit" placeholder="Unlimited"/></div>
          <div class="field checkboxes"><label class="checkbox-label"><input type="checkbox" [(ngModel)]="form.isActive"/> Active</label></div>
        </div>
      </div>
      <div class="modal-footer"><button class="btn btn-ghost" (click)="showModal=false">Cancel</button><button class="btn btn-primary" (click)="save()" [disabled]="saving"><span *ngIf="!saving">Save</span><span *ngIf="saving" class="spinner-sm"></span></button></div>
    </div>
  </div>
  <div class="skeleton-table" *ngIf="loading"><div class="skeleton-row" *ngFor="let i of [1,2,3]"></div></div>
  <div class="card" *ngIf="!loading">
    <div style="display:flex;justify-content:flex-end;padding:12px 16px 0">
      <button class="btn btn-primary" (click)="openAdd()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add Coupon</button>
    </div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Code</th><th>Description</th><th>Discount</th><th>Min Purchase</th><th>Used</th><th>Valid Until</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          <tr *ngFor="let d of discounts">
            <td><code style="font-weight:700;color:var(--accent)">{{ d.code }}</code></td>
            <td class="text-muted">{{ d.description }}</td>
            <td><strong>{{ d.discountType==='percentage' ? d.discountValue+'%' : '₹'+d.discountValue }}</strong></td>
            <td>₹{{ d.minPurchase || 0 }}</td>
            <td>{{ d.usedCount || 0 }}{{ d.usageLimit ? '/'+d.usageLimit : '' }}</td>
            <td class="text-muted">{{ d.validUntil | date:'dd MMM yyyy' }}</td>
            <td><span class="badge" [ngClass]="d.isActive ? 'badge-success' : 'badge-danger'">{{ d.isActive ? 'Active' : 'Inactive' }}</span></td>
            <td><div class="action-btns">
              <button class="icon-btn edit-btn" (click)="openEdit(d)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button class="icon-btn delete-btn" (click)="deleteConfirm=d"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div></td>
          </tr>
          <tr *ngIf="discounts.length===0"><td colspan="8" class="empty-row">No coupons yet</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</div>`,
  styleUrls: ['./products.component.css']
})
export class AdminDiscountsComponent implements OnInit {
  discounts: any[] = [];
  loading = true;
  showModal = false;
  editMode = false;
  saving = false;
  toast = '';
  toastType = 'success';
  deleteConfirm: any = null;
  form: any = { code:'', description:'', discountType:'percentage', discountValue:0, minPurchase:0, maxDiscount:null, validFrom:'', validUntil:'', usageLimit:null, isActive:true };

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { this.load(); }
  load() { this.loading = true; this.cache.get('discounts', this.svc.getDiscounts()).subscribe({ next: (d: any[]) => { this.discounts = d; this.loading = false; this.cdr.detectChanges(); }, error: () => { this.loading = false; this.cdr.detectChanges(); } }); }
  openAdd() { this.form = { code:'', description:'', discountType:'percentage', discountValue:0, minPurchase:0, maxDiscount:null, validFrom:'', validUntil:'', usageLimit:null, isActive:true }; this.editMode = false; this.showModal = true; this.cdr.detectChanges(); }
  openEdit(d: any) { this.form = { ...d }; this.editMode = true; this.showModal = true; this.cdr.detectChanges(); }
  save() {
    this.saving = true;
    const obs = this.editMode ? this.svc.updateDiscount(this.form._id, this.form) : this.svc.addDiscount(this.form);
    obs.subscribe({ next: () => { this.saving = false; this.showModal = false; this.cache.invalidate('discounts'); this.load(); this.showToast('Saved!'); this.cdr.detectChanges(); }, error: () => { this.saving = false; this.showToast('Error', 'error'); this.cdr.detectChanges(); } });
  }
  doDelete() { this.svc.deleteDiscount(this.deleteConfirm._id).subscribe({ next: () => { this.deleteConfirm = null; this.cache.invalidate('discounts'); this.load(); this.showToast('Deleted'); this.cdr.detectChanges(); }, error: () => this.showToast('Error', 'error') }); }
  showToast(msg: string, type = 'success') { this.toast = msg; this.toastType = type; this.cdr.detectChanges(); setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000); }
}
