import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, interval, Subscription } from 'rxjs';
import { environment } from '../environments/environment';

export interface UserNotification {
  _id: string;
  userId: string;
  message: string;
  type: 'order' | 'system' | 'activity' | 'premium';
  isRead: boolean;
  link: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class UserNotificationsService implements OnDestroy {
  private readonly api = `${environment.apiUrl}/user/notifications`;

  private _notifications = new BehaviorSubject<UserNotification[]>([]);
  notifications$ = this._notifications.asObservable();

  private _unreadCount = new BehaviorSubject<number>(0);
  unreadCount$ = this._unreadCount.asObservable();

  private pollSub?: Subscription;

  constructor(private http: HttpClient) {}

  /** Start polling every 30 s — safe to call multiple times */
  startPolling(): void {
    if (this.pollSub && !this.pollSub.closed) return; // already running
    this.fetch();
    this.pollSub = interval(30_000).subscribe(() => this.fetch());
  }

  stopPolling(): void {
    this.pollSub?.unsubscribe();
    this.pollSub = undefined;
    this._notifications.next([]);
    this._unreadCount.next(0);
  }

  private isRealJwt(): boolean {
    const token = localStorage.getItem('authToken');
    return !!token && !token.startsWith('google-');
  }

  fetch(): void {
    if (!this.isRealJwt()) return;
    this.http.get<UserNotification[]>(this.api).subscribe({
      next: (list) => {
        this._notifications.next(list);
        this._unreadCount.next(list.filter(n => !n.isRead).length);
      },
      error: () => {}
    });
  }

  markRead(id: string): void {
    if (!this.isRealJwt()) return;
    this.http.put<UserNotification>(`${this.api}/${id}/read`, {}).subscribe({
      next: (updated) => {
        const list = this._notifications.value.map(n => n._id === id ? updated : n);
        this._notifications.next(list);
        this._unreadCount.next(list.filter(n => !n.isRead).length);
      },
      error: () => {}
    });
  }

  markAllRead(): void {
    if (!this.isRealJwt()) return;
    this.http.put(`${this.api}/read-all`, {}).subscribe({
      next: () => {
        const list = this._notifications.value.map(n => ({ ...n, isRead: true }));
        this._notifications.next(list);
        this._unreadCount.next(0);
      },
      error: () => {}
    });
  }

  timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  typeIcon(type: string): string {
    const icons: Record<string, string> = {
      order: 'fas fa-box',
      system: 'fas fa-bell',
      activity: 'fas fa-bolt',
      premium: 'fas fa-crown'
    };
    return icons[type] || 'fas fa-bell';
  }

  ngOnDestroy(): void { this.stopPolling(); }
}
