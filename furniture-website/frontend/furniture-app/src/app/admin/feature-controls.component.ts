import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';

interface FeatureFlag {
  _id: string; key: string; label: string; description: string;
  group: string; enabled: boolean; critical: boolean;
  updatedAt: string; updatedBy: string;
}

@Component({
  selector: 'app-feature-controls',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './feature-controls.component.html',
  styleUrls: ['./feature-controls.component.css']
})
export class FeatureControlsComponent implements OnInit {
  flags: FeatureFlag[] = [];
  loading = true;
  saving: Record<string, boolean> = {};
  toast = '';
  toastType: 'success' | 'error' | 'warn' = 'success';

  confirmFlag: FeatureFlag | null = null;
  confirmNewValue = false;

  searchQuery = '';
  activeGroup = 'All';

  readonly groupOrder = ['All', 'System', 'User Management', 'Financial System', 'Content & Listings'];

  readonly groupIcons: Record<string, string> = {
    'All':                `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`,
    'System':             `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    'User Management':    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    'Financial System':   `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
    'Content & Listings': `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
  };

  constructor(private svc: AdminService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.svc.getFeatureFlags().subscribe({
      next: flags => { this.flags = flags; this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.showToast('Failed to load feature flags', 'error'); this.cdr.detectChanges(); }
    });
  }

  get groups(): string[] {
    const present = [...new Set(this.flags.map(f => f.group))];
    return ['All', ...this.groupOrder.slice(1).filter(g => present.includes(g))
      .concat(present.filter(g => !this.groupOrder.includes(g)))];
  }

  get filteredFlags(): FeatureFlag[] {
    let list = this.activeGroup === 'All' ? this.flags : this.flags.filter(f => f.group === this.activeGroup);
    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      list = list.filter(f => f.label.toLowerCase().includes(q) || f.description.toLowerCase().includes(q) || f.key.toLowerCase().includes(q));
    }
    // maintenance_mode always excluded from main list (shown in hero)
    return list.filter(f => f.key !== 'maintenance_mode');
  }

  get maintenanceFlag(): FeatureFlag | undefined { return this.flags.find(f => f.key === 'maintenance_mode'); }
  get enabledCount(): number  { return this.flags.filter(f => f.enabled && f.key !== 'maintenance_mode').length; }
  get disabledCount(): number { return this.flags.filter(f => !f.enabled && f.key !== 'maintenance_mode').length; }
  get criticalCount(): number { return this.flags.filter(f => f.critical && f.key !== 'maintenance_mode').length; }

  countInGroup(group: string): number {
    const list = group === 'All' ? this.flags : this.flags.filter(f => f.group === group);
    return list.filter(f => f.key !== 'maintenance_mode').length;
  }

  groupedFlags(group: string): FeatureFlag[] {
    return this.filteredFlags.filter(f => group === 'All' ? true : f.group === group);
  }

  get visibleGroups(): string[] {
    if (this.activeGroup !== 'All') return [this.activeGroup];
    const present = [...new Set(this.filteredFlags.map(f => f.group))];
    return this.groupOrder.slice(1).filter(g => present.includes(g))
      .concat(present.filter(g => !this.groupOrder.includes(g)));
  }

  allEnabledInGroup(group: string): boolean {
    const list = this.flags.filter(f => f.group === group && f.key !== 'maintenance_mode');
    return list.length > 0 && list.every(f => f.enabled);
  }

  bulkToggleGroup(group: string, enable: boolean) {
    const targets = this.flags.filter(f => f.group === group && f.key !== 'maintenance_mode' && !f.critical);
    targets.forEach(f => this.doToggle(f, enable));
  }

  requestToggle(flag: FeatureFlag, newValue: boolean) {
    if (flag.critical) { this.confirmFlag = flag; this.confirmNewValue = newValue; this.cdr.detectChanges(); }
    else this.doToggle(flag, newValue);
  }

  confirmToggle() {
    if (!this.confirmFlag) return;
    this.doToggle(this.confirmFlag, this.confirmNewValue);
    this.confirmFlag = null; this.cdr.detectChanges();
  }

  cancelConfirm() { this.confirmFlag = null; this.cdr.detectChanges(); }

  doToggle(flag: FeatureFlag, newValue: boolean) {
    this.saving = { ...this.saving, [flag.key]: true };
    const adminUser = JSON.parse(localStorage.getItem('adminUser') || '{}');
    const updatedBy = adminUser?.fullname || adminUser?.email || 'Admin';
    this.svc.toggleFeatureFlag(flag.key, newValue, updatedBy).subscribe({
      next: updated => {
        const idx = this.flags.findIndex(f => f.key === flag.key);
        if (idx !== -1) this.flags = [...this.flags.slice(0, idx), updated, ...this.flags.slice(idx + 1)];
        this.saving = { ...this.saving, [flag.key]: false };
        this.showToast(`"${flag.label}" ${newValue ? 'enabled' : 'disabled'}`, 'success');
        this.cdr.detectChanges();
      },
      error: () => {
        this.saving = { ...this.saving, [flag.key]: false };
        this.showToast(`Failed to update "${flag.label}"`, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  showToast(msg: string, type: 'success' | 'error' | 'warn' = 'success') {
    this.toast = msg; this.toastType = type; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3500);
  }

  formatDate(d: string): string {
    if (!d) return '—';
    return new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  trackByKey(_: number, f: FeatureFlag) { return f.key; }
}
