import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-logs',
  standalone: true,
  imports: [CommonModule],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast">{{ toast }}</div>
  <div class="skeleton-table" *ngIf="loading"><div class="skeleton-row" *ngFor="let i of [1,2,3,4,5]"></div></div>
  <div class="card" *ngIf="!loading">
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Level</th><th>Action</th><th>Type</th><th>User</th><th>IP</th><th>Time</th></tr></thead>
        <tbody>
          <tr *ngFor="let l of logs">
            <td><span class="badge" [ngClass]="levelClass(l.level)">{{ l.level }}</span></td>
            <td>{{ l.action }}</td>
            <td><span class="badge badge-info">{{ l.type }}</span></td>
            <td class="text-muted">{{ l.user }}</td>
            <td class="text-muted">{{ l.ip }}</td>
            <td class="text-muted">{{ l.time | date:'dd MMM, HH:mm:ss' }}</td>
          </tr>
          <tr *ngIf="logs.length===0"><td colspan="6" class="empty-row">No logs found</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</div>`,
  styleUrls: ['./products.component.css']
})
export class AdminLogsComponent implements OnInit {
  logs: any[] = [];
  loading = true;
  toast = '';

  constructor(private svc: AdminService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { this.load(); }
  load() { this.loading = true; this.svc.getLogs().subscribe({ next: (l: any[]) => { this.logs = l; this.loading = false; this.cdr.detectChanges(); }, error: () => { this.loading = false; this.cdr.detectChanges(); } }); }
  clearLogs() { this.svc.clearLogs().subscribe({ next: () => { this.logs = []; this.showToast('Logs cleared'); this.cdr.detectChanges(); }, error: () => {} }); }
  levelClass(l: string): string { const m: Record<string,string> = { info:'badge-info', success:'badge-success', warning:'badge-warn', error:'badge-danger' }; return m[l] || 'badge-info'; }
  showToast(msg: string) { this.toast = msg; this.cdr.detectChanges(); setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000); }
}
