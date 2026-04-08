import { Component, signal, OnInit, OnDestroy, NgZone, HostListener, ChangeDetectorRef } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HttpClientModule, HttpClient } from '@angular/common/http';
import { FurnitureService, Furniture } from './furniture.service';
import { DataCacheService } from './data-cache.service';
import { FeatureFlagsService } from './feature-flags.service';
import { AuthService } from './auth.service';
import { SubscriptionService } from './subscription.service';
import { filter } from 'rxjs/operators';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, HttpClientModule],
  providers: [FurnitureService],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {
  protected readonly title = signal('Furniture Store');
  furniture: Furniture[] = [];
  loading = true;
  cartItems = 2;
  showNavbarFooter = true;
  showScrollTop = false;
  maintenanceMode = false;
  private pollInterval: any;

  constructor(
    private furnitureService: FurnitureService,
    private router: Router,
    private dataCache: DataCacheService,
    private featureFlags: FeatureFlagsService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef,
    private http: HttpClient,
    private authService: AuthService,
    private subService: SubscriptionService
  ) {
    // Wire SubscriptionService into AuthService to break circular dependency
    this.authService.setSubscriptionService(this.subService);
    this.dataCache.preload();
    // Preload feature flags immediately so guards never block on first navigation
    this.featureFlags.load().subscribe();
    this.checkRoute();
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => { this.checkRoute(); });
  }

  private checkRoute() {
    const currentUrl = this.router.url;
    this.showNavbarFooter = !currentUrl.includes('/login') &&
                            !currentUrl.includes('/signup') &&
                            !currentUrl.startsWith('/admin');
  }

  private isMaintenanceExempt(url: string): boolean {
    const path = url.split('?')[0];
    return path.startsWith('/admin') || path === '/login';
  }

  private checkMaintenance() {
    const url = this.router.url;
    if (this.isMaintenanceExempt(url)) {
      // Immediately hide maintenance screen — no HTTP call needed
      if (this.maintenanceMode) { this.maintenanceMode = false; this.cdr.detectChanges(); }
      return;
    }
    this.http.get<Record<string, boolean>>(`${environment.apiUrl}/feature-flags`).subscribe({
      next: flags => {
        // Re-check url after async response — user may have navigated to admin by now
        if (this.isMaintenanceExempt(this.router.url)) {
          if (this.maintenanceMode) { this.maintenanceMode = false; this.cdr.detectChanges(); }
          return;
        }
        const isOn = flags['maintenance_mode'] === true;
        if (isOn && this.router.url.split('?')[0] === '/signup') {
          this.router.navigate(['/login']);
          return;
        }
        const prev = this.maintenanceMode;
        this.maintenanceMode = isOn;
        if (prev !== this.maintenanceMode) this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  private applySystemTheme() {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (prefersDark) document.body.classList.add('dark-theme');
  }

  scrollToTop(): void { window.scrollTo({ top: 0, behavior: 'smooth' }); }

  @HostListener('window:scroll')
  onWindowScroll(): void { this.showScrollTop = window.scrollY > 300; }

  ngOnInit() {
    this.applySystemTheme();
    this.showScrollTop = window.scrollY > 300;
    this.checkMaintenance();
    // Poll every 30s so the page auto-recovers when admin turns maintenance off
    this.pollInterval = setInterval(() => this.checkMaintenance(), 30000);
    // Re-check on every navigation (admin may have just toggled it)
    this.router.events.pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.checkMaintenance());
    this.loading = false;
  }

  ngOnDestroy() { clearInterval(this.pollInterval); }

  goToAdminLogin() {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');
    this.router.navigate(['/login']);
  }

  navigateToHome() { document.getElementById('home')?.scrollIntoView({ behavior: 'smooth' }); }
  navigateToProducts() { document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' }); }
  navigateToBlog() {}
  navigateToContact() {}
  openCart() {}
  openUserMenu() { window.open('/login', '_blank'); }
  loadFurniture() {
    this.furnitureService.getFurniture().subscribe({
      next: data => { this.furniture = data; this.loading = false; },
      error: () => { this.loading = false; }
    });
  }
}
