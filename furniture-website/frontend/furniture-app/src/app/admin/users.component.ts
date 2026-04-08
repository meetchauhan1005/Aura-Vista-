import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './users.component.html',
  styleUrls: ['./products.component.css']
})
export class AdminUsersComponent implements OnInit {
  users: any[] = [];
  filtered: any[] = [];
  adminUsers: any[] = [];
  search = '';
  loading = true;
  toast = '';
  toastType = 'success';
  viewMode: 'users' | 'roles' | 'permissions' = 'users';
  gridView = false;
  showRoleModal = false;
  roleForm: any = { name:'', email:'', role:'Editor', status:'Active' };
  editRoleMode = false;
  saving = false;
  deleteConfirm: any = null;
  selectedUser: any = null;
  editUserMode = false;
  editUserForm: any = {};
  savingUser = false;

  roles = ['Super Admin','Manager','Editor','Support','Analyst','Viewer'];
  permissions: Record<string, string[]> = {
    'Super Admin': ['All permissions'],
    'Manager': ['View Dashboard','Manage Products','Manage Orders','Manage Users','View Analytics'],
    'Editor': ['View Dashboard','Manage Products','Manage Content'],
    'Support': ['View Dashboard','View Orders','View Users'],
    'Analyst': ['View Dashboard','View Analytics','View Reports'],
    'Viewer': ['View Dashboard']
  };

  constructor(private svc: AdminService, private route: ActivatedRoute, private cdr: ChangeDetectorRef, private http: HttpClient, private cache: AdminCacheService) {}

  ngOnInit() {
    this.route.url.subscribe(segments => {
      const last = segments[segments.length - 1]?.path;
      if (last === 'roles') this.viewMode = 'roles';
      else if (last === 'permissions') this.viewMode = 'permissions';
      else this.viewMode = 'users';
      this.load();
    });
  }

  load() {
    this.loading = true;
    if (this.viewMode === 'roles') {
      this.cache.get('adminUsers', this.svc.getAdminUsers()).subscribe({
        next: (u: any[]) => { this.adminUsers = u; this.loading = false; this.cdr.detectChanges(); },
        error: (err) => { console.error('Admin users load error:', err); this.loading = false; this.showToast('Failed to load. Is the backend running?', 'error'); this.cdr.detectChanges(); }
      });
    } else {
      this.cache.get('users', this.svc.getUsers()).subscribe({
        next: (u: any[]) => { this.users = u; this.applyFilter(); this.loading = false; this.cdr.detectChanges(); },
        error: (err) => { console.error('Users load error:', err); this.loading = false; this.showToast('Failed to load users. Is the backend running?', 'error'); this.cdr.detectChanges(); }
      });
    }
  }

  applyFilter() {
    let r = [...this.users];
    if (this.search) r = r.filter(u => u.name?.toLowerCase().includes(this.search.toLowerCase()) || u.email?.toLowerCase().includes(this.search.toLowerCase()));
    this.filtered = r;
  }

  toggleUser(u: any) {
    this.svc.toggleUser(u.id).subscribe({
      next: (res: any) => { u.active = res.active; this.showToast(`User ${res.active ? 'unblocked' : 'blocked'}`); this.cdr.detectChanges(); },
      error: () => this.showToast('Error', 'error')
    });
  }

  deleteUser(u: any) {
    this.svc.deleteUser(u.id).subscribe({
      next: () => { this.users = this.users.filter(x => x.id !== u.id); this.applyFilter(); this.showToast('User deleted'); this.deleteConfirm = null; this.cdr.detectChanges(); },
      error: () => this.showToast('Error', 'error')
    });
  }

  openAddRole() { this.roleForm = { name:'', email:'', role:'Editor', status:'Active' }; this.editRoleMode = false; this.showRoleModal = true; this.cdr.detectChanges(); }
  openEditRole(u: any) { this.roleForm = { ...u }; this.editRoleMode = true; this.showRoleModal = true; this.cdr.detectChanges(); }

  openEditUser(u: any) {
    this.editUserForm = {
      id: u.id,
      fullname: u.name || '',
      email: u.email || '',
      phoneno: u.phone || u.phoneno || '',
      address: u.location || ''
    };
    this.editUserMode = true;
    this.selectedUser = null;
    this.cdr.detectChanges();
  }

  saveUser() {
    this.savingUser = true;
    this.svc.updateUser(this.editUserForm.id, {
      fullname: this.editUserForm.fullname,
      email: this.editUserForm.email,
      phoneno: this.editUserForm.phoneno,
      address: this.editUserForm.address
    }).subscribe({
      next: () => {
        // Reflect changes in the local list immediately
        const u = this.users.find(x => x.id === this.editUserForm.id);
        if (u) {
          u.name = this.editUserForm.fullname;
          u.email = this.editUserForm.email;
          u.phone = this.editUserForm.phoneno;
          u.location = this.editUserForm.address;
        }
        this.applyFilter();
        this.savingUser = false;
        this.editUserMode = false;
        this.showToast('User updated successfully');
        this.cdr.detectChanges();
      },
      error: () => { this.savingUser = false; this.showToast('Failed to update user', 'error'); this.cdr.detectChanges(); }
    });
  }

  saveRole() {
    this.saving = true;
    const obs = this.editRoleMode ? this.svc.updateAdminUser(this.roleForm._id, this.roleForm) : this.svc.addAdminUser(this.roleForm);
    obs.subscribe({
      next: () => { this.saving = false; this.showRoleModal = false; this.cache.invalidate('adminUsers'); this.load(); this.showToast('Saved!'); this.cdr.detectChanges(); },
      error: () => { this.saving = false; this.showToast('Error', 'error'); this.cdr.detectChanges(); }
    });
  }

  deleteAdminUser(u: any) {
    this.svc.deleteAdminUser(u._id).subscribe({
      next: () => { this.adminUsers = this.adminUsers.filter(x => x._id !== u._id); this.showToast('Deleted'); this.deleteConfirm = null; this.cdr.detectChanges(); },
      error: () => this.showToast('Error', 'error')
    });
  }

  quickUpgrade(u: any) {
    const plan = prompt('Plan type: monthly or yearly?', 'monthly');
    if (!plan || !['monthly','yearly'].includes(plan)) return;
    this.http.put(`${environment.apiUrl}/admin/subscriptions/user/${u.id}`, { isPremium: true, planType: plan }).subscribe({
      next: (r: any) => {
        u.isPremium = true; u.premiumPlan = plan;
        this.showToast(`${u.name} upgraded to ${plan} premium`);
        this.cdr.detectChanges();
      },
      error: (e) => this.showToast(e.error?.message || 'Failed to upgrade', 'error')
    });
  }

  quickDowngrade(u: any) {
    if (!confirm(`Remove premium from ${u.name}?`)) return;
    this.http.put(`${environment.apiUrl}/admin/subscriptions/user/${u.id}`, { isPremium: false }).subscribe({
      next: () => {
        u.isPremium = false; u.premiumPlan = '';
        this.showToast(`${u.name} downgraded from premium`);
        this.cdr.detectChanges();
      },
      error: (e) => this.showToast(e.error?.message || 'Failed to downgrade', 'error')
    });
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type;
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
