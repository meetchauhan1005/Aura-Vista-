import { Component, OnInit, OnDestroy, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';

@Component({
  selector: 'app-admin-lookbook',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './lookbook.component.html',
  styleUrls: ['./lookbook.component.css']
})
export class AdminLookbookComponent implements OnInit, OnDestroy {
  lookbookItems: any[] = [];
  loading = true;
  showModal = false;
  editMode = false;
  saving = false;
  toast = '';
  toastType = 'success';
  deleteConfirm: any = null;
  searchQuery = '';
  filterCategory = '';
  viewMode: 'grid' | 'list' = 'grid';

  mediaFiles: { url: string; type: 'image' | 'video'; name: string }[] = [];
  uploadingMedia = false;

  form: any = this.emptyForm();

  // ── Book viewer ──
  bookItem: any = null;
  bookPages: { url: string; type: 'image' | 'video' }[] = [];
  bookPage = 0;
  pageEntering = false;

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.loadLookbook(); }
  ngOnDestroy() {}

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if (!this.bookItem) return;
    if (e.key === 'ArrowRight') this.nextPage();
    else if (e.key === 'ArrowLeft') this.prevPage();
    else if (e.key === 'Escape') this.closeBook();
  }

  // ── Book viewer methods ──
  openBook(item: any) {
    this.bookItem = item;
    this.bookPages = Array.isArray(item.media) && item.media.length
      ? item.media.map((m: any) => ({ url: m.url, type: m.type || 'image' }))
      : item.image ? [{ url: item.image, type: 'image' as const }] : [];
    this.bookPage = 0;
    this.cdr.detectChanges();
  }

  closeBook() {
    this.bookItem = null;
    this.cdr.detectChanges();
  }

  nextPage() {
    if (this.bookPage < this.bookPages.length - 1) {
      this.bookPage++;
      this.triggerPageAnim();
    }
  }

  prevPage() {
    if (this.bookPage > 0) {
      this.bookPage--;
      this.triggerPageAnim();
    }
  }

  goToPage(i: number) {
    this.bookPage = i;
    this.triggerPageAnim();
  }

  private triggerPageAnim() {
    this.pageEntering = true;
    this.cdr.detectChanges();
    setTimeout(() => { this.pageEntering = false; this.cdr.detectChanges(); }, 300);
  }

  // ── Computed ──
  get filteredItems(): any[] {
    return this.lookbookItems.filter(item => {
      const q = this.searchQuery.toLowerCase();
      const matchSearch = !q || item.title?.toLowerCase().includes(q) || item.description?.toLowerCase().includes(q);
      const matchCat = !this.filterCategory || item.category === this.filterCategory;
      return matchSearch && matchCat;
    });
  }

  get featuredCount(): number { return this.lookbookItems.filter(i => i.featured).length; }
  get mediaCount(): number { return this.lookbookItems.filter(i => i.media?.length > 0).length; }
  get categoryCount(): number { return new Set(this.lookbookItems.map(i => i.category).filter(Boolean)).size; }

  // ── Data ──
  loadLookbook() {
    this.loading = true;
    this.cache.get('lookbook', this.svc.getLookbook()).subscribe({
      next: (items: any[]) => { this.lookbookItems = items; this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.showToast('Failed to load lookbook items', 'error'); this.cdr.detectChanges(); }
    });
  }

  emptyForm() {
    return { title: '', description: '', category: '', image: '', media: [], featured: false, order: 0 };
  }

  openAdd() {
    this.form = this.emptyForm();
    this.mediaFiles = [];
    this.editMode = false;
    this.showModal = true;
    this.cdr.detectChanges();
  }

  openEdit(item: any) {
    this.form = { ...item };
    this.mediaFiles = Array.isArray(item.media) ? [...item.media] : (item.image ? [{ url: item.image, type: 'image', name: 'cover' }] : []);
    this.editMode = true;
    this.showModal = true;
    this.cdr.detectChanges();
  }

  closeModal() { this.showModal = false; this.cdr.detectChanges(); }

  save() {
    if (!this.form.title || !this.form.category) {
      this.showToast('Title and category are required', 'error');
      return;
    }
    this.form.media = this.mediaFiles;
    if (!this.form.image && this.mediaFiles.length > 0) {
      this.form.image = this.mediaFiles.find((m: any) => m.type === 'image')?.url || '';
    }
    this.saving = true;
    const obs = this.editMode ? this.svc.updateLookbookItem(this.form._id, this.form) : this.svc.addLookbookItem(this.form);
    obs.subscribe({
      next: () => {
        this.saving = false; this.showModal = false;
        this.cache.invalidate('lookbook');
        this.loadLookbook();
        this.showToast(this.editMode ? 'Lookbook item updated!' : 'Lookbook item added!');
        this.cdr.detectChanges();
      },
      error: () => { this.saving = false; this.showToast('Error saving lookbook item', 'error'); this.cdr.detectChanges(); }
    });
  }

  confirmDelete(item: any) { this.deleteConfirm = item; this.cdr.detectChanges(); }
  cancelDelete() { this.deleteConfirm = null; this.cdr.detectChanges(); }

  doDelete() {
    this.svc.deleteLookbookItem(this.deleteConfirm._id).subscribe({
      next: () => { this.deleteConfirm = null; this.cache.invalidate('lookbook'); this.loadLookbook(); this.showToast('Lookbook item deleted'); this.cdr.detectChanges(); },
      error: () => { this.deleteConfirm = null; this.showToast('Error deleting lookbook item', 'error'); this.cdr.detectChanges(); }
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
          if (++done === files.length) this.uploadingMedia = false;
          this.cdr.detectChanges();
        },
        error: () => {
          if (++done === files.length) this.uploadingMedia = false;
          this.showToast('Upload failed', 'error');
        }
      });
    });
    e.target.value = '';
  }

  removeMedia(i: number) { this.mediaFiles.splice(i, 1); this.cdr.detectChanges(); }
  setCover(i: number) { this.form.image = this.mediaFiles[i].url; this.cdr.detectChanges(); }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }

  moveUp(item: any) {
    const idx = this.lookbookItems.findIndex((i: any) => i._id === item._id);
    if (idx > 0) this.swapOrder(item, this.lookbookItems[idx - 1]);
  }

  moveDown(item: any) {
    const idx = this.lookbookItems.findIndex((i: any) => i._id === item._id);
    if (idx < this.lookbookItems.length - 1) this.swapOrder(item, this.lookbookItems[idx + 1]);
  }

  private swapOrder(item1: any, item2: any) {
    const tmp = item1.order; item1.order = item2.order; item2.order = tmp;
    this.svc.updateLookbookItem(item1._id, { order: item1.order }).subscribe();
    this.svc.updateLookbookItem(item2._id, { order: item2.order }).subscribe(() => this.loadLookbook());
  }
}
