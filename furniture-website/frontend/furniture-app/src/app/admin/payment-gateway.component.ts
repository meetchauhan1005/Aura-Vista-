import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-payment-gateway',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styleUrls: ['./products.component.css'],
  template: `
<div class="page">
  <div class="toast" [class.show]="toast" [class.toast-error]="toastType==='error'">{{ toast }}</div>

  <!-- Stats row -->
  <div class="stats-row" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;margin-bottom:24px">
    <div class="stat-card card" style="padding:20px">
      <div class="stat-label" style="font-size:12px;color:var(--text-2);margin-bottom:6px">Total Revenue</div>
      <div class="stat-value" style="font-size:22px;font-weight:700">₹{{ (stats.totalRevenue||0) | number:'1.0-0' }}</div>
    </div>
    <div class="stat-card card" style="padding:20px">
      <div class="stat-label" style="font-size:12px;color:var(--text-2);margin-bottom:6px">Online Revenue</div>
      <div class="stat-value" style="font-size:22px;font-weight:700;color:#8B5E3C">₹{{ (stats.onlineRevenue||0) | number:'1.0-0' }}</div>
    </div>
    <div class="stat-card card" style="padding:20px">
      <div class="stat-label" style="font-size:12px;color:var(--text-2);margin-bottom:6px">Online Orders</div>
      <div class="stat-value" style="font-size:22px;font-weight:700">{{ stats.onlineOrders || 0 }}</div>
    </div>
    <div class="stat-card card" style="padding:20px">
      <div class="stat-label" style="font-size:12px;color:var(--text-2);margin-bottom:6px">COD Orders</div>
      <div class="stat-value" style="font-size:22px;font-weight:700">{{ stats.codOrders || 0 }}</div>
    </div>
  </div>

  <!-- Tabs -->
  <div class="settings-tabs" style="margin-bottom:20px">
    <button class="settings-tab" [class.active]="tab==='config'" (click)="tab='config'">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
      Configuration
    </button>
    <button class="settings-tab" [class.active]="tab==='methods'" (click)="tab='methods'">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
      Payment Methods
    </button>
    <button class="settings-tab" [class.active]="tab==='transactions'" (click)="tab='transactions'">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
      Transactions
    </button>
  </div>

  <!-- ── Configuration Tab ── -->
  <div *ngIf="tab==='config'">
    <div class="card" style="padding:24px;max-width:640px">
      <div class="card-header" style="padding:0 0 16px"><h3>Razorpay API Keys</h3></div>

      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;padding:12px 16px;border-radius:8px;background:var(--bg-2,#f5f5f5)">
        <label class="checkbox-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0">
          <input type="checkbox" [(ngModel)]="cfg.testMode" style="width:16px;height:16px"/>
          <span style="font-weight:600">Test Mode</span>
        </label>
        <span style="font-size:12px;color:var(--text-2)">— Use Razorpay test keys (no real charges)</span>
        <span class="badge" [ngClass]="cfg.testMode ? 'badge-warn' : 'badge-success'" style="margin-left:auto">
          {{ cfg.testMode ? 'TEST' : 'LIVE' }}
        </span>
      </div>

      <div class="form-grid">
        <div class="field full">
          <label>Key ID</label>
          <input type="text" [(ngModel)]="cfg.keyId" placeholder="rzp_test_XXXXXXXXXXXX" autocomplete="off"/>
          <small style="color:var(--text-2);font-size:11px">Starts with rzp_test_ (test) or rzp_live_ (live)</small>
        </div>
        <div class="field full">
          <label>Key Secret</label>
          <div style="position:relative">
            <input [type]="showSecret ? 'text' : 'password'" [(ngModel)]="cfg.keySecret"
              placeholder="Enter new secret to update" autocomplete="new-password"
              style="padding-right:40px;width:100%;box-sizing:border-box"/>
            <button type="button" (click)="showSecret=!showSecret"
              style="position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:var(--text-2)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path *ngIf="!showSecret" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle *ngIf="!showSecret" cx="12" cy="12" r="3"/>
                <path *ngIf="showSecret" d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line *ngIf="showSecret" x1="1" y1="1" x2="23" y2="23"/>
              </svg>
            </button>
          </div>
          <small style="color:var(--text-2);font-size:11px">Leave blank to keep existing secret</small>
        </div>
        <div class="field full">
          <label>Webhook Secret <span style="font-size:11px;color:var(--text-2)">(optional)</span></label>
          <input type="password" [(ngModel)]="cfg.webhookSecret" placeholder="Enter webhook secret" autocomplete="new-password"/>
        </div>
      </div>

      <div style="margin-top:20px;display:flex;gap:8px">
        <button class="btn btn-primary" [disabled]="saving" (click)="saveConfig()">
          {{ saving ? 'Saving…' : 'Save Configuration' }}
        </button>
        <button class="btn btn-ghost" (click)="loadConfig()">Reset</button>
      </div>
    </div>
  </div>

  <!-- ── Payment Methods Tab ── -->
  <div *ngIf="tab==='methods'">
    <div class="card" style="padding:24px;max-width:500px">
      <div class="card-header" style="padding:0 0 16px"><h3>Enabled Payment Methods</h3></div>
      <div style="display:flex;flex-direction:column;gap:16px">
        <div *ngFor="let m of methods" style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:8px;background:var(--bg-2,#f5f5f5)">
          <div style="display:flex;align-items:center;gap:12px">
            <span [innerHTML]="m.icon" style="color:var(--text-2)"></span>
            <div>
              <div style="font-weight:600;font-size:14px">{{ m.label }}</div>
              <div style="font-size:12px;color:var(--text-2)">{{ m.desc }}</div>
            </div>
          </div>
          <label style="position:relative;display:inline-block;width:42px;height:24px;cursor:pointer">
            <input type="checkbox" [(ngModel)]="cfg[m.key]" style="opacity:0;width:0;height:0"/>
            <span [style.background]="cfg[m.key] ? '#8B5E3C' : '#ccc'"
              style="position:absolute;inset:0;border-radius:24px;transition:.2s"></span>
            <span [style.left]="cfg[m.key] ? '20px' : '2px'"
              style="position:absolute;top:2px;width:20px;height:20px;background:#fff;border-radius:50%;transition:.2s"></span>
          </label>
        </div>
      </div>
      <div style="margin-top:20px">
        <button class="btn btn-primary" [disabled]="saving" (click)="saveConfig()">
          {{ saving ? 'Saving…' : 'Save Methods' }}
        </button>
      </div>
    </div>
  </div>

  <!-- ── Transactions Tab ── -->
  <div *ngIf="tab==='transactions'">
    <div class="skeleton-table" *ngIf="loadingTx"><div class="skeleton-row" *ngFor="let i of [1,2,3,4,5]"></div></div>

    <div class="card" *ngIf="!loadingTx">
      <div style="padding:16px 20px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border)">
        <span style="font-weight:600">Recent Online Transactions</span>
        <span style="font-size:12px;color:var(--text-2)">{{ transactions.length }} records</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Razorpay Payment ID</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let tx of transactions">
              <td><strong>{{ tx.orderId }}</strong></td>
              <td>
                <div>{{ tx.customerName }}</div>
                <div style="font-size:11px;color:var(--text-2)">{{ tx.customerEmail }}</div>
              </td>
              <td><strong>₹{{ (tx.total||0) | number:'1.0-0' }}</strong></td>
              <td>
                <span class="badge badge-info" style="text-transform:uppercase;font-size:10px">{{ tx.paymentMethod }}</span>
              </td>
              <td style="font-size:12px;font-family:monospace;color:var(--text-2)">
                {{ tx.razorpayPaymentId || '—' }}
              </td>
              <td>
                <span class="badge"
                  [ngClass]="tx.status==='completed'||tx.status==='delivered' ? 'badge-success' :
                             tx.status==='processing' ? 'badge-info' :
                             tx.status==='cancelled' ? 'badge-danger' : 'badge-warn'">
                  {{ tx.status }}
                </span>
              </td>
              <td style="font-size:12px;color:var(--text-2)">{{ tx.orderDate | date:'dd MMM yyyy' }}</td>
            </tr>
            <tr *ngIf="transactions.length===0">
              <td colspan="7" class="empty-row">No online transactions found</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>`
})
export class PaymentGatewayComponent implements OnInit {
  tab = 'config';
  toast = '';
  toastType = 'success';
  saving = false;
  loadingTx = false;
  showSecret = false;

  stats: any = {};
  transactions: any[] = [];

  cfg: any = {
    keyId: '', keySecret: '', webhookSecret: '',
    testMode: true,
    codEnabled: true, upiEnabled: true, cardEnabled: true,
    netBankingEnabled: true, emiEnabled: false, walletEnabled: true
  };

  methods = [
    { key: 'cardEnabled',       label: 'Credit / Debit Card', desc: 'Visa, Mastercard, Rupay', icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>' },
    { key: 'upiEnabled',        label: 'UPI',                 desc: 'GPay, PhonePe, Paytm UPI', icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>' },
    { key: 'netBankingEnabled', label: 'Net Banking',         desc: 'All major Indian banks',   icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>' },
    { key: 'walletEnabled',     label: 'Wallets',             desc: 'Paytm, Mobikwik, Freecharge', icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12V22H4V12"/><path d="M22 7H2v5h20V7z"/><path d="M12 22V7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>' },
    { key: 'emiEnabled',        label: 'EMI',                 desc: 'No-cost EMI on cards',     icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>' },
    { key: 'codEnabled',        label: 'Cash on Delivery',    desc: 'Pay when order arrives',   icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>' },
  ];

  constructor(private svc: AdminService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loadConfig();
    this.loadStats();
    this.loadTransactions();
  }

  loadConfig() {
    this.svc.getPaymentGateway().subscribe({
      next: (d: any) => {
        this.cfg = { ...this.cfg, ...d, keyId: d.keyIdFull || d.keyId || '', keySecret: '', webhookSecret: '' };
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  loadStats() {
    this.svc.getPaymentStats().subscribe({
      next: (d: any) => { this.stats = d; this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  loadTransactions() {
    this.loadingTx = true;
    this.svc.getPaymentTransactions().subscribe({
      next: (d: any[]) => { this.transactions = d; this.loadingTx = false; this.cdr.detectChanges(); },
      error: () => { this.loadingTx = false; this.cdr.detectChanges(); }
    });
  }

  saveConfig() {
    this.saving = true;
    this.svc.savePaymentGateway(this.cfg).subscribe({
      next: () => {
        this.saving = false;
        this.showToast('Payment gateway settings saved!');
        this.loadConfig();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.saving = false;
        this.showToast(err?.error?.message || 'Failed to save settings', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type; this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }
}
