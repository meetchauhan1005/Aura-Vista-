import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';

const DEFAULT_CATEGORIES = [
  { name: 'Sofas & Seating',     slug: 'sofas-seating',             icon: 'fas fa-couch',    image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=400&fit=crop&q=90',    description: 'Sofas, sectionals, armchairs & accent seating', status: 'Active' },
  { name: 'Bedroom Furniture',   slug: 'bedroom-furniture',         icon: 'fas fa-bed',      image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=600&h=400&fit=crop&q=90',  description: 'Beds, wardrobes, dressers & bedside tables',    status: 'Active' },
  { name: 'Dining & Kitchen',    slug: 'dining-kitchen-furniture',  icon: 'fas fa-utensils', image: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=600&h=400&fit=crop&q=90',  description: 'Dining tables, chairs, bar stools & kitchen sets', status: 'Active' },
  { name: 'Storage & Cabinets',  slug: 'storage-cabinets',          icon: 'fas fa-archive',  image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=600&h=400&fit=crop&q=90',  description: 'Cabinets, shelves, bookcases & storage units',  status: 'Active' },
  { name: 'Office Furniture',    slug: 'office-furniture',          icon: 'fas fa-briefcase',image: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=600&h=400&fit=crop&q=90',  description: 'Desks, office chairs, workstations & accessories', status: 'Active' },
  { name: 'Outdoor & Garden',    slug: 'outdoor-garden-furniture',  icon: 'fas fa-leaf',       image: 'https://images.unsplash.com/photo-1600210492493-0946911123ea?w=600&h=400&fit=crop&q=90',  description: 'Outdoor seating, patio sets & garden furniture', status: 'Active' },
  { name: 'Home Decor',          slug: 'home-decor',                icon: 'fas fa-paint-brush', image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=600&h=400&fit=crop&q=90',  description: 'Lamps, rugs, wall art, mirrors & decorative accents', status: 'Active' },
];

@Component({
  selector: 'app-admin-categories',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast" [class.toast-error]="toastType==='error'">{{ toast }}</div>

  <!-- Delete confirm -->
  <div class="modal-overlay" *ngIf="deleteConfirm" (click)="deleteConfirm=null">
    <div class="confirm-modal" (click)="$event.stopPropagation()">
      <h3>Delete Category?</h3><p>Delete <strong>{{ deleteConfirm.name }}</strong>?</p>
      <div class="confirm-actions">
        <button class="btn btn-ghost" (click)="deleteConfirm=null">Cancel</button>
        <button class="btn btn-danger" (click)="doDelete()">Delete</button>
      </div>
    </div>
  </div>

  <!-- Add / Edit modal -->
  <div class="modal-overlay" *ngIf="showModal" (click)="showModal=false">
    <div class="modal" style="max-width:520px" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <h3>{{ editMode ? 'Edit' : 'Add' }} Category</h3>
        <button class="close-btn" (click)="showModal=false">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="modal-body">
        <!-- Image preview + upload -->
        <div class="img-upload-wrap">
          <div class="img-preview" [style.backgroundImage]="form.image ? 'url('+form.image+')' : 'none'">
            <div class="img-placeholder" *ngIf="!form.image">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              <span>No image</span>
            </div>
          </div>
          <div class="img-controls">
            <label class="btn btn-ghost btn-sm" style="cursor:pointer">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              Upload Image
              <input type="file" accept="image/*" style="display:none" (change)="onFileChange($event)"/>
            </label>
            <span class="img-or">or</span>
            <input class="form-input" type="text" [(ngModel)]="form.image" placeholder="Paste image URL…" style="flex:1;min-width:0"/>
            <button *ngIf="form.image" class="btn btn-ghost btn-sm" (click)="form.image=''">Clear</button>
          </div>
        </div>
        <div class="form-grid">
          <div class="field full"><label>Name *</label><input class="form-input" type="text" [(ngModel)]="form.name" placeholder="e.g. Sofas & Seating"/></div>
          <div class="field full"><label>Slug *</label><input class="form-input" type="text" [(ngModel)]="form.slug" placeholder="e.g. sofas-seating"/></div>
          <div class="field full"><label>Description</label><textarea class="form-input" [(ngModel)]="form.description" rows="2" placeholder="Short description…"></textarea></div>
          <div class="field"><label>Status</label><select class="form-input" [(ngModel)]="form.status"><option value="Active">Active</option><option value="Inactive">Inactive</option></select></div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" (click)="showModal=false">Cancel</button>
        <button class="btn btn-primary" (click)="save()" [disabled]="saving">
          <span *ngIf="!saving">Save</span><span *ngIf="saving" class="spinner-sm"></span>
        </button>
      </div>
    </div>
  </div>

  <!-- Toolbar -->
  <div class="page-header">
    <div style="display:flex;gap:10px;align-items:center">
      <div class="search-wrap">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" [(ngModel)]="searchQ" placeholder="Search categories…" (ngModelChange)="applyFilter()"/>
      </div>
      <!-- Status filter -->
      <select class="filter-select" [(ngModel)]="statusFilter" (ngModelChange)="applyFilter()">
        <option value="">All Status</option>
        <option value="Active">Active</option>
        <option value="Inactive">Inactive</option>
      </select>
      <!-- View toggle -->
      <div class="view-toggle">
        <button [class.active]="view==='grid'" (click)="view='grid'" title="Grid view">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
        </button>
        <button [class.active]="view==='list'" (click)="view='list'" title="List view">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
        </button>
      </div>
      <button class="btn btn-primary" (click)="openAdd()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add Category
      </button>
    </div>
  </div>

  <div class="skeleton-table" *ngIf="loading"><div class="skeleton-row" *ngFor="let i of [1,2,3,4]"></div></div>

  <!-- ── GRID VIEW ── -->
  <div class="cat-grid" *ngIf="!loading && view==='grid'">
    <div class="cat-card" *ngFor="let c of filtered">
      <div class="cat-img" [style.backgroundImage]="c.image ? 'url('+c.image+')' : 'none'">
        <div class="cat-img-placeholder" *ngIf="!c.image">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
        </div>
        <div class="cat-overlay">
          <span class="cat-name">{{ c.name }}</span>
        </div>
        <span class="cat-badge" [class.badge-success]="c.status==='Active'" [class.badge-danger]="c.status!=='Active'">{{ c.status }}</span>
      </div>
      <div class="cat-body">
        <p class="cat-desc">{{ c.description || '—' }}</p>
        <div class="cat-actions">
          <button class="icon-btn edit-btn" (click)="openEdit(c)" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="icon-btn delete-btn" (click)="deleteConfirm=c" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </div>
    </div>
    <div class="empty-grid" *ngIf="filtered.length===0">No categories found</div>
  </div>

  <!-- ── LIST VIEW ── -->
  <div class="card" *ngIf="!loading && view==='list'">
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Image</th><th>Name</th><th>Slug</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          <tr *ngFor="let c of filtered">
            <td>
              <div class="list-thumb" [style.backgroundImage]="c.image ? 'url('+c.image+')' : 'none'">
                <svg *ngIf="!c.image" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              </div>
            </td>
            <td><strong>{{ c.name }}</strong></td>
            <td><code style="font-size:12px;background:var(--muted-bg);padding:2px 6px;border-radius:4px">{{ c.slug }}</code></td>
            <td class="text-muted">{{ c.description || '—' }}</td>
            <td><span class="badge" [ngClass]="c.status==='Active' ? 'badge-success' : 'badge-danger'">{{ c.status }}</span></td>
            <td><div class="action-btns">
              <button class="icon-btn edit-btn" (click)="openEdit(c)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button class="icon-btn delete-btn" (click)="deleteConfirm=c"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div></td>
          </tr>
          <tr *ngIf="filtered.length===0"><td colspan="6" class="empty-row">No categories found</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</div>`,
  styles: [`
.search-wrap {
  display: flex; align-items: center; gap: 8px;
  background: var(--card-bg); border: 1px solid var(--card-border);
  border-radius: 8px; padding: 0 12px; height: 36px;
}
.search-wrap svg { color: var(--text-3); flex-shrink: 0; }
.search-wrap input { border: none; background: none; outline: none; font-size: 13px; color: var(--text-1); width: 180px; }
.filter-select {
  height: 36px; padding: 0 10px; border-radius: 8px;
  border: 1px solid var(--card-border); background: var(--card-bg);
  color: var(--text-1); font-size: 13px; cursor: pointer;
}
.view-toggle {
  display: flex; border: 1px solid var(--card-border); border-radius: 8px; overflow: hidden;
}
.view-toggle button {
  background: var(--card-bg); border: none; cursor: pointer;
  color: var(--text-3); padding: 0 10px; height: 36px;
  display: flex; align-items: center; transition: background 150ms, color 150ms;
}
.view-toggle button.active { background: var(--blue); color: #fff; }
.view-toggle button:not(.active):hover { background: var(--muted-bg); color: var(--text-1); }

/* ── Grid ── */
.cat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 18px;
  margin-top: 4px;
}
.cat-card {
  border-radius: 12px; overflow: hidden;
  background: var(--card-bg); border: 1px solid var(--card-border);
  box-shadow: var(--shadow-sm);
  transition: transform 200ms ease, box-shadow 200ms ease;
}
.cat-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-md); }

.cat-img {
  position: relative; height: 180px;
  background-size: cover; background-position: center;
  background-color: var(--muted-bg);
}
.cat-img-placeholder {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  color: var(--text-3);
}
.cat-overlay {
  position: absolute; bottom: 0; left: 0; right: 0;
  background: linear-gradient(to top, rgba(0,0,0,.72) 0%, transparent 100%);
  padding: 28px 14px 12px;
}
.cat-name {
  color: #fff; font-size: 13px; font-weight: 700;
  letter-spacing: .6px; text-transform: uppercase;
}
.cat-badge {
  position: absolute; top: 10px; right: 10px;
  font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 20px;
}
.cat-body { padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cat-desc { font-size: 12px; color: var(--text-2); margin: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cat-actions { display: flex; gap: 6px; flex-shrink: 0; }
.empty-grid { grid-column: 1/-1; text-align: center; padding: 48px; color: var(--text-3); font-size: 14px; }

/* ── List thumb ── */
.list-thumb {
  width: 48px; height: 36px; border-radius: 6px;
  background-size: cover; background-position: center;
  background-color: var(--muted-bg);
  display: flex; align-items: center; justify-content: center;
  color: var(--text-3);
}

/* ── Image upload in modal ── */
.img-upload-wrap { margin-bottom: 16px; }
.img-preview {
  width: 100%; height: 160px; border-radius: 10px;
  background-size: cover; background-position: center;
  background-color: var(--muted-bg); border: 2px dashed var(--card-border);
  display: flex; align-items: center; justify-content: center;
  margin-bottom: 10px; overflow: hidden;
}
.img-placeholder { display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--text-3); font-size: 12px; }
.img-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.img-or { font-size: 12px; color: var(--text-3); flex-shrink: 0; }
.btn-sm { padding: 5px 12px !important; font-size: 12px !important; height: 32px; }
.form-input {
  width: 100%; padding: 8px 12px; border-radius: 8px;
  border: 1px solid var(--card-border); background: var(--input-bg);
  color: var(--text-1); font-size: 13px; outline: none;
  transition: border-color 150ms;
}
.form-input:focus { border-color: var(--blue); }
  `],
  styleUrls: ['./products.component.css']
})
export class AdminCategoriesComponent implements OnInit {
  categories: any[] = [];
  filtered: any[] = [];
  loading = true;
  showModal = false;
  editMode = false;
  saving = false;
  toast = '';
  toastType = 'success';
  deleteConfirm: any = null;
  view: 'grid' | 'list' = 'grid';
  searchQ = '';
  statusFilter = '';
  form: any = { name: '', slug: '', description: '', status: 'Active', image: '' };

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.cache.get('categories', this.svc.getCategories()).subscribe({
      next: (c: any[]) => {
        // Merge backend data with default images where image is missing
        const merged = c.map((cat: any) => {
          if (!cat.image) {
            const def = DEFAULT_CATEGORIES.find(d => d.slug === cat.slug || d.name === cat.name);
            if (def) cat.image = def.image;
          }
          return cat;
        });
        // If backend returns empty, seed with defaults (local only for display)
        this.categories = merged.length ? merged : DEFAULT_CATEGORIES.map((d, i) => ({ ...d, _id: 'local_' + i, createdAt: new Date() }));
        this.applyFilter();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.categories = DEFAULT_CATEGORIES.map((d, i) => ({ ...d, _id: 'local_' + i, createdAt: new Date() }));
        this.applyFilter();
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  applyFilter() {
    let list = [...this.categories];
    if (this.searchQ.trim()) {
      const q = this.searchQ.toLowerCase();
      list = list.filter(c => c.name?.toLowerCase().includes(q) || c.slug?.toLowerCase().includes(q));
    }
    if (this.statusFilter) list = list.filter(c => c.status === this.statusFilter);
    this.filtered = list;
    this.cdr.detectChanges();
  }

  openAdd() {
    this.form = { name: '', slug: '', description: '', status: 'Active', image: '' };
    this.editMode = false; this.showModal = true; this.cdr.detectChanges();
  }

  openEdit(c: any) {
    this.form = { ...c }; this.editMode = true; this.showModal = true; this.cdr.detectChanges();
  }

  onFileChange(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => { this.form.image = e.target?.result as string; this.cdr.detectChanges(); };
    reader.readAsDataURL(file);
  }

  save() {
    if (!this.form.name || !this.form.slug) { this.showToast('Name and slug required', 'error'); return; }
    this.saving = true;
    const isLocal = this.form._id?.toString().startsWith('local_');
    if (isLocal) {
      // Local-only update
      const idx = this.categories.findIndex(c => c._id === this.form._id);
      if (idx > -1) this.categories[idx] = { ...this.form };
      else this.categories.push({ ...this.form, _id: 'local_' + Date.now(), createdAt: new Date() });
      this.saving = false; this.showModal = false; this.applyFilter(); this.showToast('Saved!');
      return;
    }
    const obs = this.editMode ? this.svc.updateCategory(this.form._id, this.form) : this.svc.addCategory(this.form);
    obs.subscribe({
      next: () => { this.saving = false; this.showModal = false; this.cache.invalidate('categories'); this.load(); this.showToast('Saved!'); this.cdr.detectChanges(); },
      error: () => { this.saving = false; this.showToast('Error saving', 'error'); this.cdr.detectChanges(); }
    });
  }

  doDelete() {
    const isLocal = this.deleteConfirm._id?.toString().startsWith('local_');
    if (isLocal) {
      this.categories = this.categories.filter(c => c._id !== this.deleteConfirm._id);
      this.deleteConfirm = null; this.applyFilter(); this.showToast('Deleted');
      return;
    }
    this.svc.deleteCategory(this.deleteConfirm._id).subscribe({
      next: () => { this.deleteConfirm = null; this.cache.invalidate('categories'); this.load(); this.showToast('Deleted'); this.cdr.detectChanges(); },
      error: () => this.showToast('Error', 'error')
    });
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
