import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { UserNotificationsService, UserNotification } from './user-notifications.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './notifications.component.html',
  styleUrls: ['./notifications.component.css']
})
export class NotificationsComponent implements OnInit, OnDestroy {
  notifications: UserNotification[] = [];
  loading = true;
  filter: 'all' | 'unread' = 'all';
  cartItems = 0;
  wishlistItems = 0;
  private sub?: Subscription;

  constructor(private notifService: UserNotificationsService, private router: Router) {}

  ngOnInit() {
    this.sub = this.notifService.notifications$.subscribe(list => {
      this.notifications = list;
      this.loading = false;
    });
    this.notifService.fetch();
  }

  ngOnDestroy() { this.sub?.unsubscribe(); }

  get filtered(): UserNotification[] {
    return this.filter === 'unread'
      ? this.notifications.filter(n => !n.isRead)
      : this.notifications;
  }

  get unreadCount(): number { return this.notifications.filter(n => !n.isRead).length; }

  markRead(n: UserNotification) {
    if (!n.isRead) this.notifService.markRead(n._id);
    if (n.link) this.router.navigate([n.link]);
  }

  markAllRead() { this.notifService.markAllRead(); }

  timeAgo(d: string) { return this.notifService.timeAgo(d); }
  typeIcon(t: string) { return this.notifService.typeIcon(t); }

  logout() {
    localStorage.clear();
    this.router.navigate(['/login']);
  }
}
