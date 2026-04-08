import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast" [class.toast-error]="toastType==='error'">{{ toast }}</div>

  <!-- Tabs -->
  <div class="settings-tabs">
    <button class="settings-tab" [class.active]="activeTab==='store'" (click)="activeTab='store'">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
      Store Info
    </button>
    <button class="settings-tab" [class.active]="activeTab==='orders'" (click)="activeTab='orders'">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/></svg>
      Orders &amp; Shipping
    </button>
    <button class="settings-tab" [class.active]="activeTab==='admins'" (click)="activeTab='admins';loadAdminUsers()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      Admin Users
    </button>
  </div>

  <!-- Store Info Tab -->
  <div *ngIf="activeTab==='store'">
    <div class="settings-grid">
      <div class="card" style="padding:24px">
        <div class="card-header" style="padding:0 0 16px"><h3>Store Information</h3></div>
        <div class="form-grid">
          <div class="field full"><label>Store Name</label><input type="text" [(ngModel)]="settings.storeName" placeholder="Aura Vista Furniture"/></div>
          <div class="field full"><label>Store Email</label><input type="email" [(ngModel)]="settings.storeEmail" placeholder="contact@auravista.com"/></div>
          <div class="field full"><label>Store Phone</label><input type="text" [(ngModel)]="settings.storePhone" placeholder="+91 XXXXX XXXXX"/></div>
          <div class="field full"><label>Store Address</label><textarea [(ngModel)]="settings.storeAddress" rows="2" placeholder="123 Main Street, City, State"></textarea></div>
          <div class="field">
            <label>Currency</label>
            <select [(ngModel)]="settings.currency">
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
          <div class="field">
            <label>Timezone</label>
            <select [(ngModel)]="settings.timezone">
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York (EST)</option>
            </select>
          </div>
        </div>
        <div style="margin-top:20px;display:flex;gap:8px">
          <button class="btn btn-primary" [disabled]="saving" (click)="save()">{{ saving ? 'Saving…' : 'Save Store Info' }}</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Orders & Shipping Tab -->
  <div *ngIf="activeTab==='orders'">
    <div class="settings-grid">
      <div class="card" style="padding:24px">
        <div class="card-header" style="padding:0 0 16px"><h3>Order &amp; Shipping Settings</h3></div>
        <div class="form-grid">
          <div class="field">
            <label>Free Shipping Above (₹)</label>
            <input type="number" [(ngModel)]="settings.freeShippingThreshold" placeholder="999" min="0"/>
          </div>
          <div class="field">
            <label>Standard Shipping Fee (₹)</label>
            <input type="number" [(ngModel)]="settings.standardShipping" placeholder="99" min="0"/>
          </div>
          <div class="field">
            <label>Express Shipping Fee (₹)</label>
            <input type="number" [(ngModel)]="settings.expressShipping" placeholder="199" min="0"/>
          </div>
          <div class="field">
            <label>Return Window (days)</label>
            <input type="number" [(ngModel)]="settings.returnWindow" placeholder="7" min="1" max="30"/>
          </div>
          <div class="field">
            <label>Tax Rate (%)</label>
            <input type="number" [(ngModel)]="settings.taxRate" placeholder="18" min="0" max="100"/>
          </div>
          <div class="field checkboxes" style="display:flex;flex-direction:column;gap:10px;padding-top:8px">
            <label class="checkbox-label">
              <input type="checkbox" [(ngModel)]="settings.codEnabled"/> Cash on Delivery (COD)
            </label>
            <label class="checkbox-label">
              <input type="checkbox" [(ngModel)]="settings.onlinePayEnabled"/> Online Payments (Razorpay)
            </label>
            <label class="checkbox-label">
              <input type="checkbox" [(ngModel)]="settings.emiEnabled"/> EMI Options
            </label>
          </div>
        </div>
        <div style="margin-top:20px">
          <button class="btn btn-primary" [disabled]="saving" (click)="save()">{{ saving ? 'Saving…' : 'Save Order Settings' }}</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Admin Users Tab -->
  <div *ngIf="activeTab==='admins'">
    <div class="card" style="margin-bottom:20px;padding:24px">
      <div class="card-header" style="padding:0 0 16px">
        <h3>{{ editingAdmin ? 'Edit Admin User' : 'Add Admin User' }}</h3>
      </div>
      <div class="form-grid">
        <div class="field full"><label>Full Name</label><input type="text" [(ngModel)]="adminForm.name" placeholder="Admin Name"/></div>
        <div class="field full"><label>Email</label><input type="email" [(ngModel)]="adminForm.email" placeholder="admin@auravista.com"/></div>
        <div class="field">
          <label>Role</label>
          <select [(ngModel)]="adminForm.role">
            <option value="Super Admin">Super Admin</option>
            <option value="Manager">Manager</option>
            <option value="Editor">Editor</option>
            <option value="Support">Support</option>
            <option value="Analyst">Analyst</option>
            <option value="Viewer">Viewer</option>
          </select>
        </div>
        <div class="field">
          <label>Status</label>
          <select [(ngModel)]="adminForm.status">
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>
      <div style="margin-top:16px;display:flex;gap:8px">
        <button class="btn btn-primary" [disabled]="savingAdmin" (click)="saveAdminUser()">
          {{ savingAdmin ? 'Saving…' : (editingAdmin ? 'Update User' : 'Add User') }}
        </button>
        <button class="btn btn-ghost" *ngIf="editingAdmin" (click)="cancelEdit()">Cancel</button>
      </div>
    </div>

    <div class="skeleton-table" *ngIf="loadingAdmins"><div class="skeleton-row" *ngFor="let i of [1,2,3]"></div></div>

    <div class="card" *ngIf="!loadingAdmins">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last Login</th><th>Actions</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let u of adminUsers">
              <td><strong>{{ u.name }}</strong></td>
              <td>{{ u.email }}</td>
              <td>
                <span class="badge"
                  [ngClass]="u.role==='Super Admin' ? 'badge-danger' : u.role==='Manager' ? 'badge-info' : 'badge-success'">
                  {{ u.role }}
                </span>
              </td>
              <td>
                <span class="badge" [ngClass]="u.status==='Active' ? 'badge-success' : 'badge-warn'">{{ u.status }}</span>
              </td>
              <td style="font-size:12px;color:var(--text-2)">{{ u.lastLogin | date:'dd MMM yyyy' }}</td>
              <td>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-ghost" style="padding:4px 10px;font-size:12px" (click)="editAdmin(u)">Edit</button>
                  <button class="btn btn-ghost" style="padding:4px 10px;font-size:12px;color:var(--red)" (click)="deleteAdmin(u._id)">Delete</button>
                </div>
              </td>
            </tr>
            <tr *ngIf="adminUsers.length===0"><td colspan="6" class="empty-row">No admin users found</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>`,
  styleUrls: ['./products.component.css']
})
export class AdminSettingsComponent implements OnInit {
  toast = '';
  toastType = 'success';
  saving = false;
  activeTab = 'store';

  settings: any = {
    storeName: 'Aura Vista Furniture',
    storeEmail: 'contact@auravista.com',
    storePhone: '',
    storeAddress: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    freeShippingThreshold: 999,
    standardShipping: 99,
    expressShipping: 199,
    returnWindow: 7,
    taxRate: 18,
    codEnabled: true,
    onlinePayEnabled: true,
    emiEnabled: false
  };

  adminUsers: any[] = [];
  loadingAdmins = false;
  savingAdmin = false;
  editingAdmin: any = null;
  adminForm: any = { name: '', email: '', role: 'Editor', status: 'Active' };

  constructor(private svc: AdminService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.loadSettings(); }

  loadSettings() {
    this.svc.getSeoSettings().subscribe({
      next: (data: any) => {
        if (data?.storeSettings) {
          this.settings = { ...this.settings, ...data.storeSettings };
        } else if (data) {
          this.settings = { ...this.settings, ...data };
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  save() {
    this.saving = true;
    this.svc.saveSeoSettings({ storeSettings: this.settings }).subscribe({
      next: () => { this.saving = false; this.showToast('Settings saved successfully!'); this.cdr.detectChanges(); },
      error: () => { this.saving = false; this.showToast('Failed to save settings', 'error'); this.cdr.detectChanges(); }
    });
  }

  loadAdminUsers() {
    this.loadingAdmins = true;
    this.svc.getAdminUsers().subscribe({
      next: (u: any[]) => { this.adminUsers = u; this.loadingAdmins = false; this.cdr.detectChanges(); },
      error: () => { this.loadingAdmins = false; this.cdr.detectChanges(); }
    });
  }

  editAdmin(u: any) {
    this.editingAdmin = u;
    this.adminForm = { name: u.name, email: u.email, role: u.role, status: u.status };
  }

  cancelEdit() { this.editingAdmin = null; this.adminForm = { name: '', email: '', role: 'Editor', status: 'Active' }; }

  saveAdminUser() {
    if (!this.adminForm.name || !this.adminForm.email) { this.showToast('Name and email are required', 'error'); return; }
    this.savingAdmin = true;
    const obs = this.editingAdmin
      ? this.svc.updateAdminUser(this.editingAdmin._id, this.adminForm)
      : this.svc.addAdminUser(this.adminForm);
    obs.subscribe({
      next: (u: any) => {
        if (this.editingAdmin) {
          const idx = this.adminUsers.findIndex(x => x._id === this.editingAdmin._id);
          if (idx >= 0) this.adminUsers[idx] = u;
        } else {
          this.adminUsers.unshift(u);
        }
        this.savingAdmin = false;
        this.cancelEdit();
        this.showToast(this.editingAdmin ? 'User updated' : 'Admin user added');
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.savingAdmin = false;
        this.showToast(err?.error?.message || 'Failed to save user', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  deleteAdmin(id: string) {
    if (!confirm('Delete this admin user?')) return;
    this.svc.deleteAdminUser(id).subscribe({
      next: () => { this.adminUsers = this.adminUsers.filter(u => u._id !== id); this.showToast('User deleted'); this.cdr.detectChanges(); },
      error: () => this.showToast('Failed to delete user', 'error')
    });
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
