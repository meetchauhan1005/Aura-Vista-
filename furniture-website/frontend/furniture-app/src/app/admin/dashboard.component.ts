import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { trigger, transition, style, animate, query, stagger } from '@angular/animations';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
  animations: [
    trigger('pageEnter', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(12px)' }),
        animate('350ms cubic-bezier(0.4,0,0.2,1)', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ]),
    trigger('fadeInUp', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(20px)' }),
        animate('320ms cubic-bezier(0.4,0,0.2,1)', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ]),
    trigger('staggerCards', [
      transition(':enter', [
        query('.stat-card', [
          style({ opacity: 0, transform: 'translateY(24px)' }),
          stagger(70, [
            animate('300ms cubic-bezier(0.4,0,0.2,1)', style({ opacity: 1, transform: 'translateY(0)' }))
          ])
        ], { optional: true })
      ])
    ]),
    trigger('staggerRows', [
      transition(':enter', [
        query('.activity-item, .notif-item, tr', [
          style({ opacity: 0, transform: 'translateX(-10px)' }),
          stagger(40, [
            animate('250ms cubic-bezier(0.4,0,0.2,1)', style({ opacity: 1, transform: 'translateX(0)' }))
          ])
        ], { optional: true })
      ])
    ]),
    trigger('scaleIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'scale(0.92)' }),
        animate('300ms cubic-bezier(0.4,0,0.2,1)', style({ opacity: 1, transform: 'scale(1)' }))
      ])
    ])
  ]
})
export class DashboardComponent implements OnInit {
  stats: any = {};
  analytics: any = { revenueData: new Array(12).fill(0), ordersData: new Array(12).fill(0), topProducts: [] };
  recentOrders: any[] = [];
  recentUsers: any[] = [];
  notifications: any[] = [];
  loading = true;
  backendError = false;
  animatedBars = false;
  hoveredRevIdx = -1;
  hoveredOrdIdx = -1;

  readonly AREA_W = 460;
  readonly AREA_H = 140;
  readonly AREA_PAD_X = 10;
  readonly AREA_PAD_Y = 14;

  // Orders Trend wave chart
  readonly OT_W = 460;
  readonly OT_H = 120;
  readonly OT_PAD_X = 12;
  readonly OT_PAD_Y = 12;

  months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  // Last-7-days line chart
  last7Labels: string[] = [];
  last7Revenue: number[] = [];

  // Donut chart
  donutSegments: { label: string; value: number; color: string; offset: number; dash: number }[] = [];
  donutTotal = 0;
  donutAnimated = false;
  readonly DONUT_R = 62;
  readonly DONUT_CIRC = 2 * Math.PI * 62; // ≈ 389.6

  constructor(private svc: AdminService, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.cache.get('dashboard', this.svc.getDashboard()).subscribe({
      next: d => { this.stats = d; this.loading = false; this.backendError = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.backendError = true; this.cdr.detectChanges(); }
    });

    this.cache.get('analytics', this.svc.getAnalytics()).subscribe({
      next: d => {
        this.analytics = {
          revenueData: d.revenueData?.length ? d.revenueData : new Array(12).fill(0),
          ordersData:  d.ordersData?.length  ? d.ordersData  : new Array(12).fill(0),
          topProducts: d.topProducts || []
        };
        this.buildLast7Days();
        setTimeout(() => { this.animatedBars = true; this.cdr.detectChanges(); }, 100);
        this.cdr.detectChanges();
      },
      error: () => {}
    });

    this.cache.get('orders', this.svc.getOrders()).subscribe({
      next: (o: any[]) => {
        this.recentOrders = o.slice(0, 8);
        this.buildDonut(o);
        this.buildLast7Days();
        this.cdr.detectChanges();
        setTimeout(() => { this.donutAnimated = true; this.cdr.detectChanges(); }, 120);
      },
      error: () => {}
    });

    this.cache.get('users', this.svc.getUsers()).subscribe({
      next: (u: any[]) => { this.recentUsers = u.slice(0, 5); this.cdr.detectChanges(); },
      error: () => {}
    });

    this.cache.get('notifications', this.svc.getNotifications()).subscribe({
      next: (n: any[]) => { this.notifications = n.slice(0, 5); this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  // ── Last 7 days revenue from orders ──────────────────────────────────────
  private buildLast7Days() {
    const days: { label: string; rev: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), rev: 0 });
    }
    this.recentOrders.forEach(o => {
      const od = new Date(o.orderDate);
      const diff = Math.floor((Date.now() - od.getTime()) / 86400000);
      if (diff >= 0 && diff < 7) days[6 - diff].rev += o.total || 0;
    });
    // Fallback: spread monthly data across last 7 days if no orders
    if (days.every(d => d.rev === 0) && this.analytics.revenueData) {
      const m = new Date().getMonth();
      const monthly = this.analytics.revenueData[m] || 0;
      days.forEach((d, i) => d.rev = Math.round(monthly * (0.05 + Math.random() * 0.2)));
    }
    this.last7Labels = days.map(d => d.label);
    this.last7Revenue = days.map(d => d.rev);
  }

  // ── SVG polyline for line chart ───────────────────────────────────────────
  get linePoints(): string {
    const W = 520, H = 160, pad = 30;
    const max = Math.max(...this.last7Revenue, 1);
    return this.last7Revenue.map((v, i) => {
      const x = pad + (i / 6) * (W - pad * 2);
      const y = H - pad - ((v / max) * (H - pad * 2));
      return `${x},${y}`;
    }).join(' ');
  }

  get areaPoints(): string {
    if (!this.last7Revenue.length) return '';
    const W = 520, H = 160, pad = 30;
    const max = Math.max(...this.last7Revenue, 1);
    const pts = this.last7Revenue.map((v, i) => {
      const x = pad + (i / 6) * (W - pad * 2);
      const y = H - pad - ((v / max) * (H - pad * 2));
      return `${x},${y}`;
    });
    const firstX = pts[0].split(',')[0];
    const lastX  = pts[pts.length - 1].split(',')[0];
    return `${pts[0]} ${pts.join(' ')} ${lastX},${H - pad} ${firstX},${H - pad}`;
  }

  lineX(i: number): number { return 30 + (i / 6) * (520 - 60); }
  lineY(v: number): number {
    const max = Math.max(...this.last7Revenue, 1);
    return 160 - 30 - ((v / max) * (160 - 60));
  }

  // ── Donut chart ───────────────────────────────────────────────────────────
  private buildDonut(orders: any[]) {
    const counts: Record<string, number> = { pending: 0, processing: 0, shipped: 0, delivered: 0, completed: 0, cancelled: 0 };
    orders.forEach(o => { if (counts[o.status] !== undefined) counts[o.status]++; });
    const groups = [
      { label: 'Pending',   value: counts['pending'] + counts['processing'], color: '#F59E0B' },
      { label: 'Shipped',   value: counts['shipped'],                         color: '#3B82F6' },
      { label: 'Delivered', value: counts['delivered'] + counts['completed'], color: '#10B981' },
      { label: 'Cancelled', value: counts['cancelled'],                       color: '#EF4444' },
    ].filter(g => g.value > 0);

    this.donutTotal = groups.reduce((s, g) => s + g.value, 0) || 1;
    let offset = 0;
    this.donutSegments = groups.map(g => {
      const dash = (g.value / this.donutTotal) * this.DONUT_CIRC;
      const seg = { ...g, dash, offset: this.DONUT_CIRC - offset };
      offset += dash;
      return seg;
    });
    if (this.donutSegments.length === 0) {
      this.donutSegments = [{ label: 'No Data', value: 1, color: '#E5E7EB', offset: 0, dash: this.DONUT_CIRC }];
    }
  }

  get maxRevenue(): number { return Math.max(...(this.analytics.revenueData || [1]), 1); }
  get maxOrders(): number  { return Math.max(...(this.analytics.ordersData  || [1]), 1); }
  get totalRevenue(): number { return (this.analytics.revenueData || []).reduce((a: number, b: number) => a + b, 0); }
  get totalOrders(): number  { return (this.analytics.ordersData  || []).reduce((a: number, b: number) => a + b, 0); }

  // Area chart helpers
  areaX(i: number, len: number): number {
    return this.AREA_PAD_X + (i / (len - 1)) * (this.AREA_W - this.AREA_PAD_X * 2);
  }
  areaY(val: number, max: number): number {
    return this.AREA_H - this.AREA_PAD_Y - ((val / max) * (this.AREA_H - this.AREA_PAD_Y * 2));
  }
  tooltipX(i: number, len: number): number {
    const x = this.areaX(i, len);
    return Math.min(Math.max(x - 40, 0), this.AREA_W - 80);
  }
  get revenueLinePath(): string {
    const d = this.analytics.revenueData;
    if (!d?.length) return '';
    return d.map((v: number, i: number) => {
      const x = this.areaX(i, d.length), y = this.areaY(v, this.maxRevenue);
      if (i === 0) return `M${x},${y}`;
      const px = this.areaX(i - 1, d.length), py = this.areaY(d[i - 1], this.maxRevenue);
      const cpx = (px + x) / 2;
      return `C${cpx},${py} ${cpx},${y} ${x},${y}`;
    }).join(' ');
  }
  get revenueAreaPath(): string {
    const d = this.analytics.revenueData;
    if (!d?.length) return '';
    const bottom = this.AREA_H - this.AREA_PAD_Y;
    const firstX = this.areaX(0, d.length);
    const lastX  = this.areaX(d.length - 1, d.length);
    return `${this.revenueLinePath} L${lastX},${bottom} L${firstX},${bottom} Z`;
  }
  get revenueYTicks(): number[] {
    const max = this.maxRevenue;
    return [0, 0.25, 0.5, 0.75, 1].map(t => Math.round(max * t));
  }
  formatINRShort(n: number): string {
    if (n >= 1e7) return '₹' + (n / 1e7).toFixed(1) + 'Cr';
    if (n >= 1e5) return '₹' + (n / 1e5).toFixed(1) + 'L';
    if (n >= 1e3) return '₹' + (n / 1e3).toFixed(0) + 'K';
    return '₹' + n;
  }

  get avgOrdersPerMonth(): number {
    const d = this.analytics.ordersData || [];
    const nonZero = d.filter((v: number) => v > 0);
    return nonZero.length ? Math.round(nonZero.reduce((a: number, b: number) => a + b, 0) / nonZero.length) : 0;
  }

  // Orders Trend wave helpers
  otX(i: number): number {
    const len = (this.analytics.ordersData || []).length || 12;
    return this.OT_PAD_X + (i / (len - 1)) * (this.OT_W - this.OT_PAD_X * 2);
  }
  otY(val: number): number {
    return this.OT_H - this.OT_PAD_Y - ((val / this.maxOrders) * (this.OT_H - this.OT_PAD_Y * 2.2));
  }
  otTooltipX(i: number): number {
    const x = this.otX(i);
    return Math.min(Math.max(x - 26, 0), this.OT_W - 52);
  }
  get ordersLinePath(): string {
    const d = this.analytics.ordersData;
    if (!d?.length) return '';
    return d.map((v: number, i: number) => {
      const x = this.otX(i), y = this.otY(v);
      if (i === 0) return `M${x},${y}`;
      const px = this.otX(i - 1), py = this.otY(d[i - 1]);
      const cpx = (px + x) / 2;
      return `C${cpx},${py} ${cpx},${y} ${x},${y}`;
    }).join(' ');
  }
  get ordersAreaPath(): string {
    const d = this.analytics.ordersData;
    if (!d?.length) return '';
    const bottom = this.OT_H - this.OT_PAD_Y;
    return `${this.ordersLinePath} L${this.otX(d.length - 1)},${bottom} L${this.otX(0)},${bottom} Z`;
  }

  // Lollipop color cycle (kept for analytics page)
  ordersBarColor(i: number): string {
    const colors = ['#6366F1','#10B981','#F59E0B','#3B82F6','#EF4444','#8B5CF6','#06B6D4','#F97316','#EC4899','#14B8A6','#84CC16','#A78BFA'];
    return colors[i % colors.length];
  }

  barHeight(val: number, max: number): number { return max > 0 ? Math.round((val / max) * 100) : 0; }

  formatINR(amount: number): string {
    return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount || 0);
  }

  statusClass(s: string): string {
    const m: Record<string,string> = {
      pending:'badge-warn', processing:'badge-info', shipped:'badge-blue',
      delivered:'badge-success', completed:'badge-success', cancelled:'badge-danger'
    };
    return m[s] || 'badge-info';
  }

  markRead(n: any) {
    if (n.read) return;
    this.svc.markRead(n._id).subscribe({ next: () => { n.read = true; this.cdr.detectChanges(); }, error: () => {} });
  }
}
