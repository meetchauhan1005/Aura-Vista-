import { Component, OnInit, OnDestroy, HostListener, ElementRef, ViewChild, ChangeDetectorRef, Renderer2 } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { filter } from 'rxjs/operators';
import { isAdminTokenValid } from './admin.guard';

interface NavItem {
  label: string; icon: string; route?: string;
  children?: { label: string; route: string; icon: string }[];
}

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './admin-shell.component.html',
  styleUrls: ['./admin-shell.component.css']
})
export class AdminShellComponent implements OnInit, OnDestroy {
  @ViewChild('pageContent') pageContentRef!: ElementRef;
  mobileOpen = false;
  darkMode = false;
  themeTransitioning = false;
  private themeTimer: any;
  pageAccent = '#2563EB';
  openDropdown: string | null = null;
  currentRoute = '';
  notifCount = 0;
  adminUser: any = {};
  currentTime = '';
  currentDate = '';
  private clockInterval: any;
  private sessionInterval: any;

  navSections = [
    {
      title: 'MAIN',
      items: [
        { label: 'Dashboard', icon: 'grid', route: '/admin/dashboard' }
      ]
    },
    {
      title: 'CATALOG',
      items: [
        { label: 'Products', icon: 'box', route: '/admin/products', children: [
          { label: 'All Products', route: '/admin/products', icon: 'list' },
          { label: 'Categories',   route: '/admin/categories', icon: 'folder' },
          { label: 'Inventory',    route: '/admin/inventory', icon: 'layers' }
        ]},
        { label: 'Discounts', icon: 'tag', route: '/admin/discounts' }
      ]
    },
    {
      title: 'SALES',
      items: [
        { label: 'Orders', icon: 'shopping-bag', route: '/admin/orders', children: [
          { label: 'All Orders', route: '/admin/orders',           icon: 'list' },
          { label: 'Pending',    route: '/admin/orders/pending',   icon: 'clock' },
          { label: 'Completed',  route: '/admin/orders/completed', icon: 'check-circle' },
          { label: 'Returns',    route: '/admin/orders/returns',   icon: 'rotate-ccw' }
        ]},
        { label: 'Analytics', icon: 'bar-chart', route: '/admin/analytics' },
        { label: 'Calendar',  icon: 'calendar',  route: '/admin/calendar' }
      ]
    },
    {
      title: 'CONTENT',
      items: [
        { label: 'Website', icon: 'globe', route: '/admin/website', children: [
          { label: 'Homepage Editor', route: '/admin/website/homepage', icon: 'layout' },
          { label: 'Reviews',         route: '/admin/website/reviews',  icon: 'star' }
        ]},
        { label: 'Lookbook', icon: 'image', route: '/admin/lookbook' }
      ]
    },
    {
      title: 'ADMINISTRATION',
      items: [
        { label: 'Users', icon: 'users', route: '/admin/users', children: [
          { label: 'All Users',      route: '/admin/users',         icon: 'user' },
          { label: 'Subscriptions',  route: '/admin/subscriptions', icon: 'crown' }
        ]},
        { label: 'Messages',         icon: 'message-square', route: '/admin/messages' },
        { label: 'Feature Controls', icon: 'toggle', route: '/admin/feature-controls' },
        { label: 'Payment Gateway',  icon: 'credit-card', route: '/admin/payment-gateway' },
        { label: 'Logs',     icon: 'file-text', route: '/admin/logs' }
      ]
    }
  ];

  constructor(private adminService: AdminService, private cache: AdminCacheService, private router: Router, private el: ElementRef, private sanitizer: DomSanitizer, private cdr: ChangeDetectorRef, private renderer: Renderer2) {}

  ngOnInit() {
    this.adminUser = this.adminService.getAdminUser() || {};
    this.darkMode = localStorage.getItem('adminDark') === 'true';
    this.applyDark();
    const saved = localStorage.getItem('adminOpenDropdown');
    if (saved) this.openDropdown = saved;

    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe((e: any) => {
      this.currentRoute = e.urlAfterRedirects;
      this.mobileOpen = false;
      // Scroll page content back to top on every navigation
      if (this.pageContentRef?.nativeElement) {
        this.pageContentRef.nativeElement.scrollTop = 0;
      }
    });
    this.currentRoute = this.router.url;

    this.adminService.refreshUnreadCount();
    this.adminService.unreadCount$.subscribe(count => {
      this.notifCount = count;
      this.cdr.detectChanges();
    });

    // Preload all critical data so every child page renders instantly
    this.cache.get('dashboard',     this.adminService.getDashboard()).subscribe();
    this.cache.get('analytics',     this.adminService.getAnalytics()).subscribe();
    this.cache.get('orders',        this.adminService.getOrders()).subscribe();
    this.cache.get('products',      this.adminService.getProducts()).subscribe();
    this.cache.get('users',         this.adminService.getUsers()).subscribe();
    this.cache.get('categories',    this.adminService.getCategories()).subscribe();
    this.cache.get('inventory',     this.adminService.getInventory()).subscribe();
    this.cache.get('notifications', this.adminService.getNotifications()).subscribe();

    this.updateClock();
    this.clockInterval = setInterval(() => this.updateClock(), 1000);

    // Check session validity every 60 seconds — auto-logout if token expired
    this.sessionInterval = setInterval(() => {
      if (!isAdminTokenValid()) {
        clearInterval(this.sessionInterval);
        this.adminService.logout();
      }
    }, 60_000);
  }

  ngOnDestroy() { clearInterval(this.clockInterval); clearInterval(this.sessionInterval); clearTimeout(this.themeTimer); }

  private updateClock() {
    const now = new Date();
    this.currentTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    this.currentDate = now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  get pageTitle(): string {
    const map: Record<string, string> = {
      '/admin/dashboard':        'Dashboard',
      '/admin/products':         'Products',
      '/admin/products/add':     'Add Product',
      '/admin/categories':       'Categories',
      '/admin/inventory':        'Inventory',
      '/admin/discounts':        'Discounts',
      '/admin/orders':           'Orders',
      '/admin/orders/pending':   'Pending Orders',
      '/admin/orders/completed': 'Completed Orders',
      '/admin/orders/returns':   'Returns',
      '/admin/analytics':        'Analytics',
      '/admin/calendar':         'Sales Calendar',
      '/admin/website':          'Website',
      '/admin/website/homepage': 'Homepage Editor',
      '/admin/website/banners':  'Banners',
      '/admin/website/reviews':  'Reviews',
      '/admin/website/seo':      'SEO Settings',
      '/admin/lookbook':         'Lookbook Management',
      '/admin/users':            'Users',
      '/admin/users/roles':      'Admin Roles',
      '/admin/users/permissions':'Permissions',
      '/admin/notifications':    'Notifications',
      '/admin/logs':             'Activity Logs',
      '/admin/settings':         'Settings',
      '/admin/feature-controls': 'Feature Controls',
      '/admin/payment-gateway':  'Payment Gateway',
      '/admin/messages':          'Messages & Subscribers',
      '/admin/subscriptions':     'Premium Subscriptions',
    };
    return map[this.currentRoute] || 'Dashboard';
  }

  toggleDropdown(label: string) {
    this.openDropdown = this.openDropdown === label ? null : label;
    if (this.openDropdown) localStorage.setItem('adminOpenDropdown', this.openDropdown);
    else localStorage.removeItem('adminOpenDropdown');
  }

  isActive(route: string): boolean {
    return this.currentRoute === route || this.currentRoute.startsWith(route + '/');
  }

  isDropdownActive(item: any): boolean {
    if (item.route && this.isActive(item.route)) return true;
    return item.children?.some((c: any) => this.isActive(c.route)) ?? false;
  }

  toggleDark() {
    this.darkMode = !this.darkMode;
    localStorage.setItem('adminDark', String(this.darkMode));
    this.themeTransitioning = true;
    this.cdr.markForCheck();
    clearTimeout(this.themeTimer);
    this.themeTimer = setTimeout(() => {
      this.themeTransitioning = false;
      this.cdr.markForCheck();
    }, 600);
    this.applyDark();
  }

  applyDark() {
    const layout: HTMLElement = this.el.nativeElement.firstElementChild as HTMLElement;
    if (layout) layout.setAttribute('data-theme', this.darkMode ? 'dark' : 'light');
    document.documentElement.setAttribute('data-admin-theme', this.darkMode ? 'dark' : 'light');
  }

  logout() { this.adminService.logout(); }

  @HostListener('window:resize')
  onResize() { if (window.innerWidth > 768) this.mobileOpen = false; }

  getIcon(name: string): SafeHtml {
    const icons: Record<string, string> = {
      'grid': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`,
      'box': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
      'tag': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
      'shopping-bag': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
      'bar-chart': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>`,
      'calendar': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
      'globe': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
      'users': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
      'file-text': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`,
      'settings': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
      'list':         `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`,
      'plus-circle':  `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`,
      'folder':       `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
      'layers':       `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
      'clock':        `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
      'check-circle': `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
      'rotate-ccw':   `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.5"/></svg>`,
      'layout':       `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>`,
      'image':        `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'star':         `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
      'search':       `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
      'user':         `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
      'shield':       `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
      'lock':         `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
      'message-square': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
      'toggle':       `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="5" width="22" height="14" rx="7"/><circle cx="16" cy="12" r="3" fill="currentColor" stroke="none"/></svg>`,
      'credit-card':  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
      'crown': `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 20h20M5 20l-2-12 7 6 5-8 5 8 7-6-2 12"/></svg>`
    };
    return this.sanitizer.bypassSecurityTrustHtml(icons[name] || '');
  }
}
