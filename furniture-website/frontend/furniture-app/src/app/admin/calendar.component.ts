import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

interface CalendarDay {
  date: Date;
  dateStr: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  totalSales: number;
  totalOrders: number;
  totalReturns: number;
  newSignups: number;
  newSignupUsers?: any[];
}

@Component({
  selector: 'app-admin-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './calendar.component.html',
  styleUrls: ['./calendar.component.css']
})
export class AdminCalendarComponent implements OnInit {
  readonly base = environment.apiUrl;

  // Calendar state
  viewDate = new Date();
  weeks: CalendarDay[][] = [];
  calendarData: Record<string, { totalSales: number; totalOrders: number; totalReturns: number; newSignups: number; newSignupUsers?: any[] }> = {};
  loading = true;
  dataLoading = false;

  // Selected date modal
  selectedDate: CalendarDay | null = null;
  modalOrders: any[] = [];
  modalReturns: any[] = [];
  modalSignups: any[] = [];
  modalLoading = false;

  // Filters
  filterStatus = '';
  filterCategory = '';
  filteredOrders: any[] = [];

  weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  statuses = ['pending', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'];

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.loadMonth(); }

  get monthLabel(): string {
    return this.viewDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }

  prevMonth() {
    this.viewDate = new Date(this.viewDate.getFullYear(), this.viewDate.getMonth() - 1, 1);
    this.loadMonth();
  }

  nextMonth() {
    this.viewDate = new Date(this.viewDate.getFullYear(), this.viewDate.getMonth() + 1, 1);
    this.loadMonth();
  }

  goToday() {
    this.viewDate = new Date();
    this.loadMonth();
  }

  loadMonth() {
    this.loading = true;
    const year = this.viewDate.getFullYear();
    const month = this.viewDate.getMonth() + 1;
    this.http.get<any[]>(`${this.base}/admin/calendar-data?year=${year}&month=${month}`).subscribe({
      next: data => {
        this.calendarData = {};
        data.forEach(d => { 
          this.calendarData[d.date] = { 
            totalSales: d.totalSales, 
            totalOrders: d.totalOrders, 
            totalReturns: d.totalReturns, 
            newSignups: d.newSignups || 0,
            newSignupUsers: d.newSignupUsers || []
          }; 
        });
        this.buildCalendar();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.calendarData = {};
        this.buildCalendar();
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private buildCalendar() {
    const year = this.viewDate.getFullYear();
    const month = this.viewDate.getMonth();
    const today = new Date();
    const todayStr = this.toDateStr(today);

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    // Start from Sunday of the week containing firstDay
    const start = new Date(firstDay);
    start.setDate(start.getDate() - start.getDay());

    const days: CalendarDay[] = [];
    const cur = new Date(start);

    // Always render 6 weeks for consistent height
    for (let i = 0; i < 42; i++) {
      const dateStr = this.toDateStr(cur);
      const data = this.calendarData[dateStr] || { totalSales: 0, totalOrders: 0, totalReturns: 0, newSignups: 0 };
      days.push({
        date: new Date(cur),
        dateStr,
        isCurrentMonth: cur.getMonth() === month,
        isToday: dateStr === todayStr,
        isSelected: this.selectedDate?.dateStr === dateStr,
        ...data
      });
      cur.setDate(cur.getDate() + 1);
    }

    // Split into weeks
    this.weeks = [];
    for (let i = 0; i < 42; i += 7) {
      this.weeks.push(days.slice(i, i + 7));
    }
  }

  selectDate(day: CalendarDay) {
    if (!day.isCurrentMonth) return;
    this.selectedDate = day;
    this.filterStatus = '';
    this.filterCategory = '';
    this.modalSignups = day.newSignupUsers || [];
    this.buildCalendar(); // refresh selected state
    this.loadDateDetails(day.dateStr);
  }

  closeModal() {
    this.selectedDate = null;
    this.buildCalendar();
  }

  loadDateDetails(dateStr: string) {
    this.modalLoading = true;
    this.modalOrders = [];
    this.modalReturns = [];

    this.http.get<any[]>(`${this.base}/admin/orders-by-date/${dateStr}`).subscribe({
      next: orders => {
        this.modalOrders = orders;
        this.applyFilters();
        this.modalLoading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.modalLoading = false; this.cdr.detectChanges(); }
    });

    this.http.get<any[]>(`${this.base}/admin/returns-by-date/${dateStr}`).subscribe({
      next: returns => { this.modalReturns = returns; this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  applyFilters() {
    this.filteredOrders = this.modalOrders.filter(o => {
      const statusOk = !this.filterStatus || o.status === this.filterStatus;
      const catOk = !this.filterCategory || (o.items || []).some((i: any) => i.category?.toLowerCase().includes(this.filterCategory.toLowerCase()));
      return statusOk && catOk;
    });
  }

  get modalTotalRevenue(): number {
    return this.filteredOrders.reduce((s, o) => s + (o.total || 0), 0);
  }
formatINR(v: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);
  }

  statusClass(s: string): string {
    const m: Record<string, string> = { pending: 'badge-warn', processing: 'badge-info', shipped: 'badge-blue', delivered: 'badge-success', completed: 'badge-success', cancelled: 'badge-danger' };
    return m[s] || 'badge-info';
  }

  private toDateStr(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
