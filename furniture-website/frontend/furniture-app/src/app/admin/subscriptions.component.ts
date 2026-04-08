import { Component, OnInit, OnDestroy, ChangeDetectorRef, ElementRef, ViewChild, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AdminCacheService } from './admin-cache.service';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-admin-subscriptions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './subscriptions.component.html',
  styleUrls: ['./subscriptions.component.css']
})
export class AdminSubscriptionsComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('growthCanvas')  growthCanvasRef!:  ElementRef<HTMLCanvasElement>;
  @ViewChild('revenueCanvas') revenueCanvasRef!: ElementRef<HTMLCanvasElement>;
  private growthChart:  any = null;
  private revenueChart: any = null;
  private chartBuilt = false;

  stats: any = null;
  subscriptions: any[] = [];
  filteredSubs: any[] = [];
  plans: any[] = [];
  editingPlan: any = null;
  upgradeUserId = '';
  upgradePlanType = 'monthly';
  actionLoading = false;
  searchLog = '';
  premiumUsers: any[] = [];
  allUsers: any[] = [];
  donutAnimated = false;
  subsLoaded = false;

  readonly DONUT_R = 54;
  readonly DONUT_CIRC = 2 * Math.PI * 54;
  readonly months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  readonly currentMonth = new Date().getMonth();

  private api = environment.apiUrl;

  constructor(private http: HttpClient, private cache: AdminCacheService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.loadAll(); }

  ngAfterViewChecked() {
    if (this.subsLoaded && !this.chartBuilt && this.growthCanvasRef?.nativeElement && this.revenueCanvasRef?.nativeElement) {
      this.chartBuilt = true;
      this.buildGrowthChart();
      this.buildRevenueChart();
    }
  }

  ngOnDestroy() {
    if (this.growthChart)  { this.growthChart.destroy(); }
    if (this.revenueChart) { this.revenueChart.destroy(); }
  }

  loadAll() {
    this.cache.get('subStats', this.http.get(`${this.api}/admin/subscriptions/stats`) as Observable<any>)
      .subscribe((s: any) => {
        this.stats = s;
        setTimeout(() => { this.donutAnimated = true; this.cdr.detectChanges(); }, 100);
        this.cdr.detectChanges();
      });
    this.cache.get('subList', this.http.get<any[]>(`${this.api}/admin/subscriptions`) as Observable<any[]>)
      .subscribe(s => {
        this.subscriptions = s;
        this.filteredSubs = s;
        this.subsLoaded = true;
        this.chartBuilt = false; // allow rebuild on reload
        this.cdr.detectChanges();
      });
    this.cache.get('subPlans', this.http.get<any[]>(`${this.api}/admin/subscription-plans`) as Observable<any[]>)
      .subscribe(p => { this.plans = p; this.cdr.detectChanges(); });
    this.cache.get('users', this.http.get<any[]>(`${this.api}/admin/users`) as Observable<any[]>)
      .subscribe(u => {
        this.allUsers = u;
        this.premiumUsers = u.filter((x: any) => x.isPremium);
        this.cdr.detectChanges();
      });
  }

  // ── Donut chart ──
  get donutTotal(): number { return (this.stats?.activeMonthly || 0) + (this.stats?.activeYearly || 0); }

  get donutSegments(): { label: string; value: number; color: string; dash: number; offset: number }[] {
    const total = this.donutTotal || 1;
    const segs = [
      { label: 'Monthly', value: this.stats?.activeMonthly || 0, color: '#2563EB' },
      { label: 'Yearly',  value: this.stats?.activeYearly  || 0, color: '#F59E0B' },
      { label: 'Expired', value: this.stats?.expiredCount  || 0, color: '#EF4444' },
    ];
    let cumulative = 0;
    return segs.map(s => {
      const dash = (s.value / total) * this.DONUT_CIRC;
      const offset = this.DONUT_CIRC - cumulative;
      cumulative += dash;
      return { ...s, dash, offset };
    });
  }

  // ── Bar chart ──
  get monthlyRevenue(): number[] {
    const arr = new Array(12).fill(0);
    this.subscriptions.forEach(s => {
      if (s.createdAt) arr[new Date(s.createdAt).getMonth()] += s.amount || 0;
    });
    return arr;
  }
  get maxMonthlyRev(): number { return Math.max(...this.monthlyRevenue, 1); }
  barPct(val: number): number { return Math.max(3, Math.round((val / this.maxMonthlyRev) * 100)); }

  // ── Growth data ──
  get monthlySubs(): number[] {
    const arr = new Array(12).fill(0);
    this.subscriptions.forEach(s => {
      if (s.createdAt) arr[new Date(s.createdAt).getMonth()]++;
    });
    return arr;
  }

  get cumulativeSubs(): number[] {
    let cum = 0;
    return this.monthlySubs.map(v => { cum += v; return cum; });
  }

  // ── Build Chart.js growth chart ──
  buildGrowthChart() {
    const Chart = (window as any)['Chart'];
    if (!Chart || !this.growthCanvasRef?.nativeElement) return;

    if (this.growthChart) { this.growthChart.destroy(); this.growthChart = null; }

    const canvas = this.growthCanvasRef.nativeElement;
    const ctx = canvas.getContext('2d')!;
    const isDark = document.documentElement.getAttribute('data-admin-theme') === 'dark';

    const grad = ctx.createLinearGradient(0, 0, 0, 260);
    grad.addColorStop(0,   'rgba(139,92,246,0.4)');
    grad.addColorStop(0.5, 'rgba(139,92,246,0.1)');
    grad.addColorStop(1,   'rgba(139,92,246,0)');

    const gridColor  = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    const labelColor = isDark ? '#64748B' : '#94A3B8';
    const tooltipBg  = isDark ? '#1E293B' : '#1E1B4B';

    this.growthChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: this.months,
        datasets: [
          {
            label: 'Total Subscribers',
            data: this.cumulativeSubs,
            fill: true,
            backgroundColor: grad,
            borderColor: '#8B5CF6',
            borderWidth: 2.5,
            pointBackgroundColor: '#8B5CF6',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointHoverBackgroundColor: '#7C3AED',
            pointHoverBorderColor: '#fff',
            pointHoverBorderWidth: 2.5,
            tension: 0.45,
          },
          {
            label: 'New / Month',
            data: this.monthlySubs,
            fill: false,
            borderColor: 'rgba(167,139,250,0.5)',
            borderWidth: 1.5,
            borderDash: [5, 4],
            pointBackgroundColor: 'rgba(139,92,246,0.6)',
            pointBorderColor: '#fff',
            pointBorderWidth: 1.5,
            pointRadius: 3,
            pointHoverRadius: 5,
            tension: 0.4,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 1200, easing: 'easeInOutQuart' },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
              color: labelColor,
              font: { size: 11, family: "'Inter','Poppins',sans-serif" },
              boxWidth: 8, boxHeight: 8,
              borderRadius: 4,
              padding: 16,
              usePointStyle: true,
              pointStyle: 'circle',
            }
          },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: '#E2E8F0',
            bodyColor: '#94A3B8',
            borderColor: 'rgba(139,92,246,0.5)',
            borderWidth: 1,
            padding: 12,
            cornerRadius: 10,
            titleFont: { size: 12, weight: 'bold', family: "'Inter',sans-serif" },
            bodyFont: { size: 11, family: "'Inter',sans-serif" },
            callbacks: {
              title: (items: any[]) => this.months[items[0].dataIndex],
              label: (item: any) => {
                const label = item.datasetIndex === 0 ? '  Total' : '  New';
                return `${label}: ${item.raw} subscribers`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { color: gridColor, drawTicks: false },
            border: { display: false },
            ticks: {
              color: labelColor,
              font: { size: 10, family: "'Inter',sans-serif" },
              padding: 8,
            }
          },
          y: {
            grid: { color: gridColor, drawTicks: false },
            border: { display: false },
            ticks: {
              color: labelColor,
              font: { size: 10, family: "'Inter',sans-serif" },
              padding: 8,
              stepSize: 1,
              maxTicksLimit: 6,
            },
            beginAtZero: true,
          }
        }
      }
    });
  }

  // ── Build Chart.js revenue chart ──
  buildRevenueChart() {
    const Chart = (window as any)['Chart'];
    if (!Chart || !this.revenueCanvasRef?.nativeElement) return;

    if (this.revenueChart) { this.revenueChart.destroy(); this.revenueChart = null; }

    const canvas = this.revenueCanvasRef.nativeElement;
    const ctx = canvas.getContext('2d')!;
    const isDark = document.documentElement.getAttribute('data-admin-theme') === 'dark';

    const grad = ctx.createLinearGradient(0, 0, 0, 220);
    grad.addColorStop(0,   'rgba(245,158,11,0.85)');
    grad.addColorStop(1,   'rgba(245,158,11,0.15)');

    const gridColor  = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    const labelColor = isDark ? '#64748B' : '#94A3B8';
    const tooltipBg  = isDark ? '#1E293B' : '#1C1917';

    this.revenueChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: this.months,
        datasets: [{
          label: 'Revenue',
          data: this.monthlyRevenue,
          backgroundColor: grad,
          borderColor: '#F59E0B',
          borderWidth: 0,
          borderRadius: 6,
          borderSkipped: false,
          hoverBackgroundColor: '#D97706',
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 1000, easing: 'easeInOutQuart' },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: '#E2E8F0',
            bodyColor: '#94A3B8',
            borderColor: 'rgba(245,158,11,0.4)',
            borderWidth: 1,
            padding: 12,
            cornerRadius: 10,
            titleFont: { size: 12, weight: 'bold', family: "'Inter',sans-serif" },
            bodyFont: { size: 11, family: "'Inter',sans-serif" },
            callbacks: {
              title: (items: any[]) => this.months[items[0].dataIndex],
              label: (item: any) => `  Revenue: ${this.formatINR(item.raw)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: labelColor,
              font: { size: 10, family: "'Inter',sans-serif" },
              padding: 6,
            }
          },
          y: {
            grid: { color: gridColor, drawTicks: false },
            border: { display: false },
            ticks: {
              color: labelColor,
              font: { size: 10, family: "'Inter',sans-serif" },
              padding: 8,
              maxTicksLimit: 5,
              callback: (val: any) => {
                if (val >= 100000) return '\u20b9' + (val/100000).toFixed(1) + 'L';
                if (val >= 1000)   return '\u20b9' + (val/1000).toFixed(0) + 'K';
                return '\u20b9' + val;
              }
            },
            beginAtZero: true,
          }
        }
      }
    });
  }

  filterLogs() {
    const q = this.searchLog.toLowerCase();
    this.filteredSubs = q
      ? this.subscriptions.filter(s =>
          s.userId?.fullname?.toLowerCase().includes(q) ||
          s.userId?.email?.toLowerCase().includes(q) ||
          s.planType?.includes(q) ||
          s.paymentId?.toLowerCase().includes(q))
      : [...this.subscriptions];
  }

  savePlan(plan: any) {
    this.http.put(`${this.api}/admin/subscription-plans/${plan._id}`, plan).subscribe({
      next: () => { this.editingPlan = null; this.cache.invalidate('subPlans'); this.loadAll(); },
      error: (e) => alert(e.error?.message || 'Failed to save plan')
    });
  }

  manualUpgrade() {
    if (!this.upgradeUserId.trim()) { alert('Select a user'); return; }
    this.actionLoading = true;
    this.http.put(`${this.api}/admin/subscriptions/user/${this.upgradeUserId}`, {
      isPremium: true, planType: this.upgradePlanType
    }).subscribe({
      next: (r: any) => {
        this.actionLoading = false; alert(r.message);
        this.upgradeUserId = '';
        this.cache.invalidate('subList'); this.cache.invalidate('users'); this.loadAll();
      },
      error: (e) => { this.actionLoading = false; alert(e.error?.message || 'Failed'); }
    });
  }

  manualDowngrade(userId: string) {
    if (!confirm('Remove premium from this user?')) return;
    this.http.put(`${this.api}/admin/subscriptions/user/${userId}`, { isPremium: false }).subscribe({
      next: () => { this.cache.invalidate('subList'); this.cache.invalidate('users'); this.loadAll(); },
      error: (e) => alert(e.error?.message || 'Failed')
    });
  }

  isExpired(expiry: string): boolean { return expiry ? new Date(expiry) < new Date() : true; }
  daysLeft(expiry: string): number {
    if (!expiry) return 0;
    return Math.max(0, Math.ceil((new Date(expiry).getTime() - Date.now()) / 86400000));
  }

  formatINR(n: number): string {
    return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n || 0);
  }
}
