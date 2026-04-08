import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';

@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    .page { width: 100%; max-width: 1400px; }

    /* ── Skeleton ── */
    .skeleton-grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 16px; margin-bottom: 20px; }
    .skeleton-card {
      height: 110px;
      background: linear-gradient(90deg, var(--card-border,#E2E8F0) 25%, var(--muted-bg-2,#F1F5F9) 50%, var(--card-border,#E2E8F0) 75%);
      background-size: 400% 100%;
      animation: shimmer 1.6s ease-in-out infinite; border-radius: 12px;
    }
    @keyframes shimmer { 0%{background-position:100% 0} 100%{background-position:-100% 0} }

    /* ── Stat Cards ── */
    .stats-grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 16px; margin-bottom: 20px; }
    .stat-card {
      background: var(--card-bg,#fff);
      border: 1px solid var(--card-border,#E2E8F0);
      border-radius: 12px;
      padding: 18px 16px 14px;
      display: flex; align-items: flex-start; justify-content: space-between;
      box-shadow: var(--shadow-sm,0 1px 3px rgba(0,0,0,.06));
      position: relative; overflow: hidden;
      transition: transform 220ms ease, box-shadow 220ms ease;
      cursor: default;
    }
    .stat-card:hover { transform: translateY(-4px); box-shadow: 0 10px 28px rgba(0,0,0,.12); }
    .stat-card::after { content:''; position:absolute; bottom:0; left:0; right:0; height:3px; border-radius:0 0 12px 12px; }
    .stat-card.blue   { background:#EFF6FF; border-color:#DBEAFE; } .stat-card.blue::after   { background:#2563EB; }
    .stat-card.green  { background:#F0FDF4; border-color:#D1FAE5; } .stat-card.green::after  { background:#10B981; }
    .stat-card.orange { background:#FFFBEB; border-color:#FEF3C7; } .stat-card.orange::after { background:#F59E0B; }
    .stat-card.purple { background:#F5F3FF; border-color:#EDE9FE; } .stat-card.purple::after { background:#8B5CF6; }
    .stat-card.teal   { background:#ECFEFF; border-color:#CFFAFE; } .stat-card.teal::after   { background:#06B6D4; }
    .stat-card.red    { background:#FFF1F2; border-color:#FFE4E6; } .stat-card.red::after    { background:#EF4444; }
    :host-context([data-theme="dark"]) .stat-card.blue   { background:#1E3A5F; border-color:#2A4A7F; }
    :host-context([data-theme="dark"]) .stat-card.green  { background:#064E3B; border-color:#065F46; }
    :host-context([data-theme="dark"]) .stat-card.orange { background:#451A03; border-color:#78350F; }
    :host-context([data-theme="dark"]) .stat-card.purple { background:#2E1065; border-color:#4C1D95; }
    :host-context([data-theme="dark"]) .stat-card.teal   { background:#083344; border-color:#164E63; }
    :host-context([data-theme="dark"]) .stat-card.red    { background:#450A0A; border-color:#7F1D1D; }
    .stat-body { display:flex; flex-direction:column; gap:4px; }
    .stat-label { font-size:11px; font-weight:700; color:var(--text-2,#475569); text-transform:uppercase; letter-spacing:.6px; }
    .stat-value { font-size:26px; font-weight:700; color:var(--text-1,#0F172A); line-height:1.1; }
    .stat-meta  { font-size:11px; color:var(--text-2,#475569); margin-top:2px; }
    .stat-icon-wrap { width:38px; height:38px; border-radius:10px; display:flex; align-items:center; justify-content:center; flex-shrink:0; opacity:.6; }
    .stat-icon-wrap.blue   { color:#2563EB; } .stat-icon-wrap.green  { color:#10B981; }
    .stat-icon-wrap.orange { color:#F59E0B; } .stat-icon-wrap.purple { color:#8B5CF6; }
    .stat-icon-wrap.teal   { color:#06B6D4; } .stat-icon-wrap.red    { color:#EF4444; }
    .rupee-icon { font-size:18px; font-weight:700; line-height:1; font-family:'Noto Sans','Segoe UI',Arial,sans-serif; }

    /* ── Cards ── */
    .card {
      background: var(--card-bg,#fff);
      border: 1px solid var(--card-border,#E2E8F0);
      border-radius: 12px;
      box-shadow: var(--shadow-sm,0 1px 3px rgba(0,0,0,.06));
      overflow: hidden;
      transition: box-shadow 220ms ease, transform 220ms ease;
    }
    .card:hover { box-shadow: 0 6px 20px rgba(0,0,0,.09); transform: translateY(-2px); }
    .card-header { display:flex; align-items:center; justify-content:space-between; padding:18px 20px 0; }
    .card-header h3 { font-size:15px; font-weight:700; color:var(--text-1,#0F172A); margin:0; }
    .card-sub { font-size:12px; color:var(--text-2,#475569); }
    .chart-pill { font-size:11px; font-weight:700; padding:3px 10px; border-radius:20px; }
    .chart-pill.blue   { background:#EEF2FF; color:#6366F1; }
    .chart-pill.green  { background:#ECFDF5; color:#059669; }
    .chart-pill.orange { background:#FFFBEB; color:#D97706; }
    :host-context([data-theme="dark"]) .chart-pill.blue  { background:#1e1b4b; color:#a5b4fc; }
    :host-context([data-theme="dark"]) .chart-pill.green { background:#064E3B; color:#6EE7B7; }
    :host-context([data-theme="dark"]) .chart-pill.orange{ background:#451A03; color:#FCD34D; }

    /* ── Charts row ── */
    .charts-row { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-bottom:20px; }

    /* ── Area chart ── */
    .area-chart-wrap { display:flex; gap:0; padding:12px 16px 4px; }
    .y-axis { display:flex; flex-direction:column-reverse; justify-content:space-between; padding-bottom:22px; padding-right:6px; min-width:44px; font-size:9px; color:var(--text-3,#94A3B8); text-align:right; }
    .area-chart-inner { flex:1; min-width:0; }
    .area-svg { width:100%; height:140px; display:block; overflow:visible; }
    .area-fill { opacity:0; animation: aFade 600ms ease forwards 300ms; }
    .area-line { stroke-dasharray:1200; stroke-dashoffset:1200; animation: aLine 900ms ease forwards 150ms; }
    @keyframes aFade { to { opacity:1; } }
    @keyframes aLine { to { stroke-dashoffset:0; } }
    .area-dot { opacity:0; animation: aDot 200ms ease forwards 800ms; cursor:pointer; transition: r 150ms ease; }
    @keyframes aDot { 0%{opacity:0;r:2} 60%{opacity:1;r:5} 100%{opacity:1;r:4} }
    .area-x-labels { display:flex; justify-content:space-between; padding:4px 0 8px; font-size:9px; color:var(--text-3,#94A3B8); }

    /* ── Bar chart ── */
    .bar-chart-body { padding:16px 20px 8px; }
    .bars-wrap { display:flex; align-items:flex-end; gap:4px; height:130px; }
    .bar-col { display:flex; flex-direction:column; align-items:center; flex:1; gap:3px; }
    .bar-inner { width:100%; border-radius:4px 4px 0 0; min-height:3px; transition: height 500ms ease, filter 200ms ease; cursor:pointer; }
    .bar-inner:hover { filter:brightness(1.2); }
    .bar-lbl { font-size:9px; color:var(--text-3,#94A3B8); }

    /* ── Top products ── */
    .top-products { display:flex; flex-direction:column; gap:12px; padding:16px 20px 20px; }
    .prod-row { display:flex; align-items:center; gap:12px; transition:transform 180ms ease; }
    .prod-row:hover { transform:translateX(3px); }
    .rank { font-size:12px; font-weight:700; color:var(--text-2,#475569); width:22px; flex-shrink:0; }
    .prod-name { font-size:13px; font-weight:500; color:var(--text-1,#0F172A); flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .prod-bar-wrap { flex:2; height:7px; background:var(--card-border,#E2E8F0); border-radius:3px; overflow:hidden; }
    .prod-bar { height:100%; background:linear-gradient(90deg,#2563EB,#93C5FD); border-radius:3px; transition:width 600ms ease; }
    .prod-rev { font-size:12px; font-weight:700; color:var(--text-1,#0F172A); width:100px; text-align:right; flex-shrink:0; }

    /* ── Table ── */
    .bottom-row { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-bottom:20px; }
    .table-wrap { overflow-x:auto; }
    .data-table { width:100%; border-collapse:collapse; font-size:13px; }
    .data-table th { padding:11px 16px; text-align:left; font-size:11px; font-weight:700; color:var(--text-2,#475569); text-transform:uppercase; letter-spacing:.5px; border-bottom:1px solid var(--card-border,#E2E8F0); background:var(--muted-bg,#F8FAFC); }
    .data-table td { padding:12px 16px; border-bottom:1px solid var(--card-border,#E2E8F0); color:var(--text-1,#0F172A); vertical-align:middle; }
    .data-table tr:last-child td { border-bottom:none; }
    .data-table tr:hover td { background:var(--row-hover,#F8FAFC); }

    /* ── Responsive ── */
    @media (max-width:1200px) {
      .stats-grid { grid-template-columns:repeat(2,1fr); }
      .charts-row, .bottom-row { grid-template-columns:1fr; }
      .skeleton-grid { grid-template-columns:repeat(2,1fr); }
    }
  `],
  template: `
    <div class="page">

      <!-- Skeleton -->
      <div *ngIf="loading" class="skeleton-grid">
        <div class="skeleton-card" *ngFor="let i of [1,2,3,4]"></div>
      </div>

      <!-- ── Stat Cards ── -->
      <div class="stats-grid" *ngIf="!loading">
        <div class="stat-card blue">
          <div class="stat-body">
            <span class="stat-label">Total Revenue</span>
            <span class="stat-value">{{ formatINR(totalRevenue) }}</span>
            <span class="stat-meta">All 12 months</span>
          </div>
          <div class="stat-icon-wrap blue">
            <span class="rupee-icon">₹</span>
          </div>
        </div>
        <div class="stat-card green">
          <div class="stat-body">
            <span class="stat-label">Total Orders</span>
            <span class="stat-value">{{ totalOrders }}</span>
            <span class="stat-meta">Avg {{ avgPerMonth }}/month</span>
          </div>
          <div class="stat-icon-wrap green">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
          </div>
        </div>
        <div class="stat-card orange">
          <div class="stat-body">
            <span class="stat-label">Avg Order Value</span>
            <span class="stat-value">{{ formatINR(avgOrderValue) }}</span>
            <span class="stat-meta">Per order</span>
          </div>
          <div class="stat-icon-wrap orange">
            <span class="rupee-icon">₹</span>
          </div>
        </div>
        <div class="stat-card purple">
          <div class="stat-body">
            <span class="stat-label">Best Month</span>
            <span class="stat-value">{{ bestMonth }}</span>
            <span class="stat-meta">{{ formatINR(bestMonthRevenue) }}</span>
          </div>
          <div class="stat-icon-wrap purple">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          </div>
        </div>
      </div>

      <!-- ── Row 1: Revenue Area + Orders Bar ── -->
      <div class="charts-row" *ngIf="!loading">

        <!-- Revenue Area Chart -->
        <div class="card">
          <div class="card-header">
            <h3>Revenue Analytics</h3>
            <div style="display:flex;align-items:center;gap:8px">
              <span class="chart-pill blue">{{ formatINR(totalRevenue) }} total</span>
              <span class="card-sub">Monthly</span>
            </div>
          </div>
          <div class="area-chart-wrap">
            <div class="y-axis">
              <span *ngFor="let t of revenueYTicks">{{ formatShort(t) }}</span>
            </div>
            <div class="area-chart-inner">
              <svg [attr.viewBox]="'0 0 ' + AW + ' ' + AH" preserveAspectRatio="none" class="area-svg">
                <defs>
                  <linearGradient id="aRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#6366F1" stop-opacity="0.35"/>
                    <stop offset="100%" stop-color="#6366F1" stop-opacity="0"/>
                  </linearGradient>
                </defs>
                <line *ngFor="let t of revenueYTicks" x1="0" [attr.y1]="aY(t,maxRevenue)" [attr.x2]="AW" [attr.y2]="aY(t,maxRevenue)" stroke="var(--card-border,#E2E8F0)" stroke-width="1" stroke-dasharray="4,4"/>
                <path [attr.d]="revenueAreaPath" fill="url(#aRevGrad)" class="area-fill"/>
                <path [attr.d]="revenueLinePath" fill="none" stroke="#6366F1" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="area-line"/>
                <circle *ngFor="let v of analytics.revenueData; let i=index"
                  [attr.cx]="aX(i,12)" [attr.cy]="aY(v,maxRevenue)"
                  r="4" fill="#6366F1" stroke="#fff" stroke-width="2" class="area-dot"/>
              </svg>
              <div class="area-x-labels">
                <span *ngFor="let m of months">{{ m }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Orders Bar Chart -->
        <div class="card">
          <div class="card-header">
            <h3>Orders Trend</h3>
            <div style="display:flex;align-items:center;gap:8px">
              <span class="chart-pill green">{{ totalOrders }} total</span>
              <span class="card-sub">Monthly</span>
            </div>
          </div>
          <div class="bar-chart-body">
            <div class="bars-wrap">
              <div class="bar-col" *ngFor="let v of analytics.ordersData; let i=index">
                <div class="bar-inner"
                  [style.height.%]="barPct(v)"
                  [style.background]="barColor(i)"
                  [title]="months[i] + ': ' + v + ' orders'">
                </div>
                <span class="bar-lbl">{{ months[i] }}</span>
              </div>
            </div>
          </div>
        </div>

      </div>

      <!-- ── Row 2: Top Products + Monthly Breakdown ── -->
      <div class="bottom-row" *ngIf="!loading">

        <!-- Top Products -->
        <div class="card" *ngIf="analytics.topProducts?.length">
          <div class="card-header">
            <h3>Top Products by Revenue</h3>
          </div>
          <div class="top-products">
            <div class="prod-row" *ngFor="let p of analytics.topProducts; let i=index">
              <span class="rank">#{{ i+1 }}</span>
              <span class="prod-name">{{ p.name }}</span>
              <div class="prod-bar-wrap">
                <div class="prod-bar" [style.width.%]="maxTopRev > 0 ? (p.revenue/maxTopRev)*100 : 0"></div>
              </div>
              <span class="prod-rev">{{ formatINR(p.revenue) }}</span>
            </div>
          </div>
        </div>

        <!-- Monthly Breakdown Table -->
        <div class="card">
          <div class="card-header">
            <h3>Monthly Breakdown</h3>
            <span class="card-sub">Revenue &amp; Orders</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Month</th><th>Revenue</th><th>Orders</th><th>Avg/Order</th></tr></thead>
              <tbody>
                <tr *ngFor="let m of months; let i=index">
                  <td>{{ m }}</td>
                  <td><strong>{{ formatINR(analytics.revenueData[i] || 0) }}</strong></td>
                  <td>{{ analytics.ordersData[i] || 0 }}</td>
                  <td>{{ analytics.ordersData[i] ? formatINR((analytics.revenueData[i]||0) / analytics.ordersData[i]) : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  `
})
export class AdminAnalyticsComponent implements OnInit {
  analytics: any = { revenueData: new Array(12).fill(0), ordersData: new Array(12).fill(0), topProducts: [] };
  loading = true;

  readonly AW = 520; readonly AH = 140;
  readonly PAD_X = 0; readonly PAD_Y = 12;
  months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.cache.get('analytics', this.svc.getAnalytics()).subscribe({
      next: d => {
        this.analytics = {
          revenueData: d.revenueData?.length ? d.revenueData : new Array(12).fill(0),
          ordersData:  d.ordersData?.length  ? d.ordersData  : new Array(12).fill(0),
          topProducts: d.topProducts || []
        };
        this.loading = false; this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  get totalRevenue(): number { return (this.analytics.revenueData||[]).reduce((a:number,b:number)=>a+b,0); }
  get totalOrders():  number { return (this.analytics.ordersData||[]).reduce((a:number,b:number)=>a+b,0); }
  get avgPerMonth():  number { return Math.round(this.totalOrders / 12); }
  get avgOrderValue():number { return this.totalOrders ? Math.round(this.totalRevenue / this.totalOrders) : 0; }
  get maxRevenue():   number { return Math.max(...(this.analytics.revenueData||[1]),1); }
  get maxOrders():    number { return Math.max(...(this.analytics.ordersData||[1]),1); }
  get bestMonth():    string { const r=this.analytics.revenueData||[]; return this.months[r.indexOf(Math.max(...r))]||'—'; }
  get bestMonthRevenue(): number { return Math.max(...(this.analytics.revenueData||[0])); }
  get maxTopRev(): number { return Math.max(...(this.analytics.topProducts||[]).map((p:any)=>p.revenue),1); }

  get revenueYTicks(): number[] {
    const step = this.maxRevenue / 4;
    return [0,1,2,3,4].map(i => Math.round(step * i));
  }

  aX(i: number, len: number): number {
    return this.PAD_X + (i / (len - 1)) * (this.AW - this.PAD_X * 2);
  }
  aY(val: number, max: number): number {
    return this.AH - this.PAD_Y - ((val / max) * (this.AH - this.PAD_Y * 2.5));
  }

  get revenueLinePath(): string {
    const d = this.analytics.revenueData;
    if (!d?.length) return '';
    return d.map((v:number,i:number) => {
      const x = this.aX(i,12), y = this.aY(v,this.maxRevenue);
      if (i===0) return `M${x},${y}`;
      const px = this.aX(i-1,12), py = this.aY(d[i-1],this.maxRevenue);
      const cpx = (px+x)/2;
      return `C${cpx},${py} ${cpx},${y} ${x},${y}`;
    }).join(' ');
  }

  get revenueAreaPath(): string {
    const d = this.analytics.revenueData;
    if (!d?.length) return '';
    const bot = this.AH - this.PAD_Y;
    return `${this.revenueLinePath} L${this.aX(11,12)},${bot} L${this.aX(0,12)},${bot} Z`;
  }

  barPct(val: number): number { return this.maxOrders > 0 ? Math.max(2, Math.round((val/this.maxOrders)*100)) : 2; }

  barColor(i: number): string {
    const c = ['#6366F1','#10B981','#F59E0B','#3B82F6','#EF4444','#8B5CF6','#06B6D4','#F97316','#EC4899','#14B8A6','#84CC16','#A78BFA'];
    return c[i % c.length];
  }

  formatINR(n: number): string {
    return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n || 0);
  }
  formatShort(n: number): string {
    if (n >= 10000000) return '₹' + (n/10000000).toFixed(1) + 'Cr';
    if (n >= 100000)   return '₹' + (n/100000).toFixed(1) + 'L';
    if (n >= 1000)     return '₹' + (n/1000).toFixed(0) + 'K';
    return '₹' + n;
  }
}
