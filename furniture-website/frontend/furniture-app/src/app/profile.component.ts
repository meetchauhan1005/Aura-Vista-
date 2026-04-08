import { Component, OnInit, HostListener, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';
import { AuthService } from './auth.service';
import { SubscriptionService } from './subscription.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, HttpClientModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent implements OnInit {
  profileForm: FormGroup;
  profileImage: string = '';
  loading = false;
  userId: string = '';
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;
  searchQuery = '';
  isLoggedIn = true;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  activeTab = 'profile';
  saveMessage = '';
  apiUrl = environment.apiUrl;

  // Activity data
  activityStats = {
    totalOrders: 0,
    wishlistItems: 0,
    memberSince: 'January 2024',
    lastLogin: 'Today, 2:30 PM'
  };

  recentActivities = [
    {
      icon: 'fas fa-shopping-cart',
      text: 'Placed order for Modern Sofa Set',
      time: '2 hours ago'
    },
    {
      icon: 'fas fa-heart',
      text: 'Added Office Chair to wishlist',
      time: '1 day ago'
    },
    {
      icon: 'fas fa-user-edit',
      text: 'Updated profile information',
      time: '3 days ago'
    },
    {
      icon: 'fas fa-eye',
      text: 'Viewed Dining Table product',
      time: '5 days ago'
    },
    {
      icon: 'fas fa-star',
      text: 'Left review for Coffee Table',
      time: '1 week ago'
    }
  ];

  privacySettings = {
    profileVisibility: 'public',
    showOnlineStatus: true,
    allowDataCollection: false,
    shareWithPartners: false,
    twoFactorAuth: false,
    twoFactorMethod: 'new_device' as 'every_login' | 'new_device'
  };

  trustedDevices: any[] = [];
  twoFAMethodChanging = false;

  appSettings = {
    theme: 'light',
    language: 'en',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    autoSave: true,
    soundEffects: true,
    defaultView: 'grid'
  };

  notifSettings = {
    orderUpdates: true,
    promotions: true,
    newArrivals: false,
    wishlistAlerts: true,
    accountActivity: true
  };

  commSettings = {
    email: true,
    sms: true,
    whatsapp: false
  };

  securitySettings = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    loginAlerts: true,
    sessionTimeout: 30
  };

  passwordLoading = false;
  passwordSuccess = false;
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  showDeleteModal = false;

  twoFAStep: 'idle' | 'otp' = 'idle';
  twoFAOtp = '';
  twoFALoading = false;
  twoFAMessage = '';
  twoFAError = '';
  twoFAMaskedEmail = '';
  resendCountdown = 0;
  private resendInterval: any;
  userOrders: any[] = [];
  premiumStatus: any = null;

  get premiumDaysLeft(): number {
    if (!this.premiumStatus?.premiumExpiry) return 0;
    return Math.max(0, Math.ceil((new Date(this.premiumStatus.premiumExpiry).getTime() - Date.now()) / 86400000));
  }

  constructor(
    private fb: FormBuilder,
    public router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private logoutService: LogoutService,
    private authService: AuthService,
    private subService: SubscriptionService
  ) {
    this.profileForm = this.fb.group({
      fullName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      dateOfBirth: [''],
      address: ['']
    });
  }

  profileLoading = true; // true only on first load, not on re-renders

  ngOnInit(): void {
    window.scrollTo(0, 0);
    this.passwordSuccess = false;
    this.checkAuthStatus();
    this.getUserId();

    // Hydrate form instantly from localStorage so UI is never blank
    this._hydrateFromStorage();

    // Fire all API calls in parallel
    this.loadUserProfile();
    this.loadUserSettings();
    this.loadActivityData();
    this.loadUserOrders();
    this.loadPremiumStatus();

    this.authService.currentUser$.subscribe(user => {
      if (!user) return;
      if (!this.userName) {
        this.userName = user.fullname || '';
        this.userEmail = user.email || '';
      }
      if (!this.profileImage && user.profileImage) {
        this.profileImage = user.profileImage;
        this.userProfileImage = user.profileImage;
        this.cdr.markForCheck();
      }
    });
  }

  private _hydrateFromStorage() {
    const name  = localStorage.getItem('userName')  || '';
    const email = localStorage.getItem('userEmail') || '';
    const phone = localStorage.getItem('userPhone') || '';
    const dob   = localStorage.getItem('userDateOfBirth') || '';
    const addr  = localStorage.getItem('userAddress') || '';
    const img   = sessionStorage.getItem('userProfileImage')
               || localStorage.getItem('userProfileImage') || '';

    if (name || email) {
      this.profileForm.patchValue({ fullName: name, email, phone, dateOfBirth: dob, address: addr });
      this.userName  = name;
      this.userEmail = email;
    }
    if (img) {
      this.profileImage     = img;
      this.userProfileImage = img;
    }
    // Always clear skeleton — API response will populate the form
    this.profileLoading = false;
  }

  ngOnDestroy() {
    if (this.resendInterval) clearInterval(this.resendInterval);
  }

  loadUserSettings(): void {
    const savedSettings = localStorage.getItem('userSettings');
    if (savedSettings) {
      const settings = JSON.parse(savedSettings);
      this.privacySettings = { ...this.privacySettings, ...settings.privacy, twoFactorMethod: settings.privacy?.twoFactorMethod || 'new_device' };
      this.appSettings    = { ...this.appSettings,    ...settings.app };
      this.notifSettings  = { ...this.notifSettings,  ...settings.notifications };
      this.commSettings   = { ...this.commSettings,   ...settings.communication };
      if (settings.security) {
        this.securitySettings.loginAlerts    = settings.security.loginAlerts    ?? true;
        this.securitySettings.sessionTimeout = settings.security.sessionTimeout ?? 30;
      }
    }
  }

  loadActivityData(): void {
    const orders = JSON.parse(localStorage.getItem('orders') || '[]');
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const userCreated = localStorage.getItem('userCreatedDate') || new Date().toISOString();
    const lastLogin = localStorage.getItem('lastLoginTime') || new Date().toISOString();
    
    this.activityStats = {
      totalOrders: orders.length,
      wishlistItems: wishlist.length,
      memberSince: new Date(userCreated).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      lastLogin: this.formatLastLogin(lastLogin)
    };
    
    this.recentActivities = this.generateRecentActivities(orders);
  }

  loadUserOrders(): void {
    const uid = this.userId;
    if (!uid) return;
    this.http.get(`${environment.apiUrl}/orders/${uid}`).subscribe({
      next: (orders: any) => {
        this.userOrders = Array.isArray(orders) ? orders : [];
        this.activityStats.totalOrders = this.userOrders.length;
        this.cdr.detectChanges();
      },
      error: () => { this.userOrders = []; this.activityStats.totalOrders = 0; }
    });
  }

  loadPremiumStatus(): void {
    const uid = this.userId;
    if (!uid) return;
    this.subService.getStatus(uid).subscribe({
      next: (s) => { this.premiumStatus = s; this.cdr.detectChanges(); },
      error: () => { this.premiumStatus = { isPremium: false }; }
    });
  }

  cancelSubscription(): void {
    if (!confirm('Are you sure you want to cancel your premium subscription?')) return;
    this.subService.cancelSubscription(this.userId).subscribe({
      next: () => {
        this.premiumStatus = { isPremium: false };
        this.cdr.detectChanges();
      },
      error: (e: any) => alert(e.error?.message || 'Failed to cancel subscription.')
    });
  }

  viewOrderDetails(order: any): void {
    this.router.navigate(['/my-orders'], { queryParams: { orderId: order.orderId } });
  }

  formatLastLogin(timestamp: string): string {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 60) return diffMins < 1 ? 'Just now' : `${diffMins} minutes ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    return date.toLocaleDateString();
  }

  generateRecentActivities(orders: any[]): any[] {
    const activities: any[] = [];
    
    orders.slice(0, 3).forEach(order => {
      activities.push({
        icon: 'fas fa-shopping-cart',
        text: `Placed order ${order.orderId}`,
        time: this.formatLastLogin(order.orderDate)
      });
    });
    
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    if (wishlist.length > 0) {
      activities.push({
        icon: 'fas fa-heart',
        text: `Added ${wishlist[wishlist.length - 1].name} to wishlist`,
        time: 'Recently'
      });
    }
    
    const lastProfileUpdate = localStorage.getItem('lastProfileUpdate');
    if (lastProfileUpdate) {
      activities.push({
        icon: 'fas fa-user-edit',
        text: 'Updated profile information',
        time: this.formatLastLogin(lastProfileUpdate)
      });
    }
    
    return activities.slice(0, 5);
  }

  setActiveTab(tab: string): void {
    this.activeTab = tab;
  }

  checkAuthStatus() {
    // Read once — no deferred setState to avoid NG0100
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    if (this.isLoggedIn) {
      this.cartItems     = JSON.parse(localStorage.getItem('cart') || '[]')
                            .reduce((t: number, i: any) => t + i.quantity, 0);
      this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;
    }
  }

  navigateToHome() {
    this.router.navigate(['/']);
  }

  navigateToProducts() {
    this.router.navigate(['/products']);
  }

  navigateToBlog() {}

  navigateToContact() {}

  openCart() {
    this.router.navigate(['/cart']);
  }

  openWishlist() {
    this.router.navigate(['/wishlist']);
  }

  openNotifications() {
    console.log('Open notifications');
  }

  onSearch(query: string) {
    if (query.trim()) {
      console.log('Searching for:', query);
    }
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }

  logout() {
    this.logoutService.performLogout('/');
  }

  getUserId() {
    console.log('=== Getting User ID ===');
    const userData = localStorage.getItem('userData');
    const authMethod = localStorage.getItem('authMethod');
    const authToken = localStorage.getItem('authToken');
    
    console.log('userData:', userData);
    console.log('authMethod:', authMethod);
    console.log('authToken exists:', !!authToken);

    if (userData) {
      const user = JSON.parse(userData);
      this.userId = user.id || '';
      console.log('userId from userData:', this.userId);
      return;
    }

    // Only try JWT decode for email/password users
    if (authMethod !== 'google') {
      const token = localStorage.getItem('authToken');
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          this.userId = payload.userId || '';
          console.log('userId from JWT token:', this.userId);
        } catch (e) {
          console.error('JWT decode error:', e);
          this.router.navigate(['/login']);
        }
      } else {
        console.log('No auth token found, redirecting to login');
        this.router.navigate(['/login']);
      }
    } else {
      console.log('Google user detected, userId should be in userData');
    }
    
    console.log('Final userId:', this.userId);
  }

  loadUserProfile() {
    if (!this.userId) {
      console.log('No userId available, skipping profile load');
      return;
    }
    this.loading = true;
    this.http.get(`${environment.apiUrl}/profile/${this.userId}`).subscribe({
      next: (user: any) => {
        console.log('Profile data received:', user);
        // DB is the single source of truth — overwrite everything
        this.profileForm.patchValue({
          fullName: user.fullname || '',
          email: user.email || '',
          phone: user.phoneno || '',
          dateOfBirth: user.dateOfBirth ? user.dateOfBirth.split('T')[0] : '',
          address: user.address || ''
        });
        this.userName = user.fullname || '';
        this.userEmail = user.email || '';
        const dbImage = (user.profileImage && user.profileImage.trim()) ? user.profileImage : '';
        this.syncImage(dbImage);
        // Sync 2FA status from DB
        if (user.settings?.privacy?.twoFactorAuth !== undefined) {
          this.privacySettings.twoFactorAuth = user.settings.privacy.twoFactorAuth;
        }
        if (user.settings?.privacy?.twoFactorMethod) {
          this.privacySettings.twoFactorMethod = user.settings.privacy.twoFactorMethod;
        }
        // Set member since from DB
        if (user.createdAt) {
          this.activityStats.memberSince = new Date(user.createdAt)
            .toLocaleString('en-IN', { month: 'short', year: 'numeric' });
        }
        // Sync localStorage so navbar stays consistent
        if (this.userName) localStorage.setItem('userName', this.userName);
        if (this.userEmail) localStorage.setItem('userEmail', this.userEmail);
        // Update AuthService so navbar reflects correct user
        this.authService.setCurrentUser({
          id: this.userId,
          email: this.userEmail,
          fullname: this.userName,
          profileImage: dbImage
        });
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Profile load error:', error);
        // DB unreachable — fall back to storage
        this.profileForm.patchValue({
          fullName: localStorage.getItem('userName') || '',
          email: localStorage.getItem('userEmail') || '',
          phone: localStorage.getItem('userPhone') || '',
          dateOfBirth: localStorage.getItem('userDateOfBirth') || '',
          address: localStorage.getItem('userAddress') || ''
        });
        this.userName = localStorage.getItem('userName') || '';
        this.userEmail = localStorage.getItem('userEmail') || '';
        // Check sessionStorage first (base64), then localStorage (URL)
        const fallbackImg =
          sessionStorage.getItem('userProfileImage') ||
          localStorage.getItem('userProfileImage') || '';
        this.syncImage(fallbackImg);
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Image state ──────────────────────────────────────────────
  imageUploading = false;
  imageError = '';
  imageSuccess = '';
  showImagePreview = false;

  @ViewChild('imageInput') imageInputRef!: ElementRef<HTMLInputElement>;

  onAvatarError(event: Event) {
    // Image URL is broken — clear it so the letter placeholder renders instead
    this.profileImage = '';
    this.userProfileImage = '';
    localStorage.removeItem('userProfileImage');
    sessionStorage.removeItem('userProfileImage');
    this.cdr.detectChanges();
  }

  triggerImageUpload() {
    this.imageInputRef?.nativeElement.click();
  }

  openImagePreview(event: Event) {
    if (!this.profileImage) return;
    event.stopPropagation();
    this.showImagePreview = true;
  }

  closeImagePreview() {
    this.showImagePreview = false;
  }

  private syncImage(imageValue: string) {
    // Normalize through AuthService so relative paths become absolute
    const normalized = this.authService.normalizeImageUrl(imageValue);
    this.profileImage = normalized;
    this.userProfileImage = normalized;

    // Route to correct storage: base64 → sessionStorage, URL → localStorage
    // Use AuthService.setCurrentUser which calls persistImage internally
    // Just update local display state here; storage is handled by setCurrentUser callers
    const storageValue = normalized.startsWith('data:') ? '' : normalized;
    try {
      if (normalized.startsWith('data:')) {
        // base64: store in sessionStorage only
        try { sessionStorage.setItem('userProfileImage', normalized); } catch {}
        localStorage.removeItem('userProfileImage');
      } else if (storageValue) {
        localStorage.setItem('userProfileImage', storageValue);
        sessionStorage.removeItem('userProfileImage');
      } else {
        localStorage.removeItem('userProfileImage');
        sessionStorage.removeItem('userProfileImage');
      }
    } catch { localStorage.removeItem('userProfileImage'); }

    try {
      const raw = localStorage.getItem('userData');
      if (raw) {
        const u = JSON.parse(raw);
        u.profileImage = storageValue; // never store base64 in userData
        localStorage.setItem('userData', JSON.stringify(u));
      }
    } catch {}

    this.cdr.markForCheck();
  }

  onImageSelect(event: any) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.imageError = 'Only JPG, PNG, or WEBP images are allowed.';
      this.imageSuccess = '';
      this.cdr.detectChanges();
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.imageError = 'Image must be smaller than 10MB.';
      this.imageSuccess = '';
      this.cdr.detectChanges();
      return;
    }

    this.imageError = '';
    this.imageSuccess = '';
    this.imageUploading = true;
    this.cdr.detectChanges();

    // Send to backend for sharp processing (1200px, 95% mozjpeg)
    const formData = new FormData();
    formData.append('image', file);

    this.http.post<{ image: string }>(`${environment.apiUrl}/upload/profile-image`, formData).subscribe({
      next: (res) => {
        this.syncImage(res.image);
        this.imageUploading = false;
        this.cdr.detectChanges();
        this.saveImageToDB(res.image);
      },
      error: () => {
        // Fallback to client-side compression if server endpoint fails
        this.compressImage(file).then(base64 => {
          this.syncImage(base64);
          this.imageUploading = false;
          this.cdr.detectChanges();
          this.saveImageToDB(base64);
        }).catch(() => {
          this.imageError = 'Failed to process image. Please try again.';
          this.imageUploading = false;
          this.cdr.detectChanges();
        });
      }
    });
  }

  private saveImageToDB(base64: string) {
    if (!this.userId) return;
    this.imageSuccess = 'Saving...';
    this.cdr.detectChanges();
    const body = {
      fullname: this.profileForm.value.fullName || localStorage.getItem('userName') || '',
      email: this.profileForm.value.email || localStorage.getItem('userEmail') || '',
      phoneno: this.profileForm.value.phone || localStorage.getItem('userPhone') || '',
      dateOfBirth: this.profileForm.value.dateOfBirth || null,
      address: this.profileForm.value.address || '',
      profileImage: base64
    };
    this.http.put(`${environment.apiUrl}/profile/${this.userId}`, body).subscribe({
      next: (response: any) => {
        // Use the DB-confirmed image (URL or base64 echo) as the source of truth
        const saved = response?.user?.profileImage || base64;
        // syncImage handles base64 vs URL correctly
        this.syncImage(saved);
        // Push to navbar via AuthService — setCurrentUser strips base64 from localStorage
        this.authService.setCurrentUser({
          id: this.userId,
          email: body.email,
          fullname: body.fullname,
          profileImage: saved
        });
        this.imageSuccess = 'Profile picture saved!';
        this.cdr.detectChanges();
        setTimeout(() => { this.imageSuccess = ''; this.cdr.detectChanges(); }, 3000);
      },
      error: () => {
        // DB save failed — keep base64 in memory for display but don’t persist to localStorage
        this.imageError = 'Could not save to server. Changes are temporary until you click Save Changes.';
        this.cdr.detectChanges();
        setTimeout(() => { this.imageError = ''; this.cdr.detectChanges(); }, 4000);
      }
    });
  }

  private compressImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          // 1200px — sharp on retina/HiDPI at any avatar or profile size
          const MAX = 1200;
          let w = img.width, h = img.height;
          if (w > h && w > MAX) { h = Math.round((h * MAX) / w); w = MAX; }
          else if (h > MAX) { w = Math.round((w * MAX) / h); h = MAX; }
          // Never upscale — keep original size if smaller than MAX
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d')!;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.95));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  deleteImage() {
    if (!confirm('Are you sure you want to remove your profile picture?')) return;
    this.syncImage('');
    this.imageError = '';
    this.imageSuccess = '';
    // Update AuthService to notify navbar immediately
    this.authService.setCurrentUser({
      id: this.userId,
      email: this.userEmail,
      fullname: this.userName,
      profileImage: ''
    });
    // Persist removal to DB immediately so it doesn't come back on refresh
    if (this.userId) {
      const profileData = {
        fullname: this.profileForm.value.fullName,
        email: this.profileForm.value.email,
        phoneno: this.profileForm.value.phone,
        dateOfBirth: this.profileForm.value.dateOfBirth || null,
        address: this.profileForm.value.address || '',
        profileImage: ''
      };
      this.http.put(`${environment.apiUrl}/profile/${this.userId}`, profileData).subscribe();
    }
  }

  onSubmit() {
    if (this.profileForm.valid && this.userId) {
      this.loading = true;
      this.imageError = '';

      const profileData = {
        fullname: this.profileForm.value.fullName,
        email: this.profileForm.value.email,
        phoneno: this.profileForm.value.phone,
        dateOfBirth: this.profileForm.value.dateOfBirth || null,
        address: this.profileForm.value.address || '',
        profileImage: this.profileImage  // always use current in-memory image
      };

      this.http.put(`${environment.apiUrl}/profile/${this.userId}`, profileData).subscribe({
        next: (response: any) => {
          this.loading = false;
          // Use DB-confirmed image as source of truth
          const confirmedImg = (response?.user?.profileImage !== undefined)
            ? response.user.profileImage
            : profileData.profileImage;
          this.syncImage(confirmedImg);
          localStorage.setItem('userName', profileData.fullname);
          localStorage.setItem('userEmail', profileData.email);
          localStorage.setItem('userPhone', profileData.phoneno || '');
          localStorage.setItem('userDateOfBirth', profileData.dateOfBirth || '');
          localStorage.setItem('userAddress', profileData.address || '');
          localStorage.setItem('lastProfileUpdate', new Date().toISOString());
          this.userName = profileData.fullname;
          this.userEmail = profileData.email;
          // Update AuthService to notify navbar immediately
          this.authService.setCurrentUser({
            id: this.userId,
            email: profileData.email,
            fullname: profileData.fullname,
            profileImage: confirmedImg
          });
          this.imageSuccess = '';
          this.saveMessage = 'Profile saved successfully!';
          setTimeout(() => { this.saveMessage = ''; this.cdr.detectChanges(); }, 3000);
          this.loadActivityData();
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.loading = false;
          const msg = error.error?.message || 'Error updating profile. Please try again.';
          this.saveMessage = '';
          this.imageError = msg;
          this.cdr.detectChanges();
        }
      });
    } else {
      this.profileForm.markAllAsTouched();
      this.saveMessage = '';
      this.imageError = 'Please fill in all required fields.';
    }
  }

  goBack() {
    this.router.navigate(['/']);
  }

  onNewsletterSubscribe(email: string) {
    console.log('Newsletter subscription:', email);
  }

  // ── 2FA ──────────────────────────────────────────────────────
  toggle2FA(): void {
    this.twoFAStep = 'otp';
    this.twoFAOtp = '';
    this.twoFAMessage = '';
    this.twoFAError = '';
    this.twoFALoading = true;
    this.http.post(`${this.apiUrl}/2fa/send-otp`, { userId: this.userId }).subscribe({
      next: (res: any) => {
        this.twoFALoading = false;
        this.twoFAMaskedEmail = res.email || '';
        this.twoFAMessage = `OTP sent to ${this.twoFAMaskedEmail}`;
        this.startResendCountdown();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.twoFALoading = false;
        this.twoFAStep = 'idle';
        this.twoFAError = err.error?.message || 'Failed to send OTP.';
        this.cdr.detectChanges();
      }
    });
  }

  startResendCountdown() {
    this.resendCountdown = 60;
    if (this.resendInterval) clearInterval(this.resendInterval);
    this.resendInterval = setInterval(() => {
      this.resendCountdown--;
      if (this.resendCountdown <= 0) {
        clearInterval(this.resendInterval);
      }
      this.cdr.detectChanges();
    }, 1000);
  }

  resend2FAOTP(): void {
    if (this.resendCountdown > 0) return;
    this.twoFALoading = true;
    this.twoFAError = '';
    this.http.post(`${this.apiUrl}/2fa/send-otp`, { userId: this.userId }).subscribe({
      next: (res: any) => {
        this.twoFALoading = false;
        this.twoFAMessage = 'New code sent!';
        this.startResendCountdown();
        this.cdr.detectChanges();
        setTimeout(() => { this.twoFAMessage = ''; this.cdr.detectChanges(); }, 3000);
      },
      error: (err) => {
        this.twoFALoading = false;
        this.twoFAError = err.error?.message || 'Failed to resend OTP.';
        this.cdr.detectChanges();
      }
    });
  }

  verify2FAOTP(): void {
    if (!this.twoFAOtp.trim()) return;
    this.twoFALoading = true;
    this.twoFAError = '';
    this.http.post(`${this.apiUrl}/2fa/verify-otp`, { userId: this.userId, otp: this.twoFAOtp }).subscribe({
      next: (res: any) => {
        this.twoFALoading = false;
        this.twoFAStep = 'idle';
        this.privacySettings.twoFactorAuth = res.twoFactorAuth;
        this.twoFAMessage = res.message;
        this.twoFAOtp = '';
        this.cdr.detectChanges();
        setTimeout(() => { this.twoFAMessage = ''; this.cdr.detectChanges(); }, 4000);
      },
      error: (err) => {
        this.twoFALoading = false;
        this.twoFAError = err.error?.message || 'Invalid OTP.';
        this.cdr.detectChanges();
      }
    });
  }

  cancel2FA(): void {
    this.twoFAStep = 'idle';
    this.twoFAOtp = '';
    this.twoFAError = '';
    this.twoFAMessage = '';
  }

  saveSettings(): void {
    this.loading = true;
    const settingsData = {
      privacy:       this.privacySettings,
      app:           this.appSettings,
      notifications: this.notifSettings,
      communication: this.commSettings,
      security: {
        loginAlerts:    this.securitySettings.loginAlerts,
        sessionTimeout: this.securitySettings.sessionTimeout
      }
    };
    this.http.put(`${environment.apiUrl}/profile/${this.userId}/settings`, settingsData).subscribe({
      next: () => {
        localStorage.setItem('userSettings', JSON.stringify(settingsData));
        this.loading = false;
        this.saveMessage = 'Settings saved successfully!';
        setTimeout(() => this.saveMessage = '', 3000);
      },
      error: () => {
        localStorage.setItem('userSettings', JSON.stringify(settingsData));
        this.loading = false;
        this.saveMessage = 'Settings saved locally!';
        setTimeout(() => this.saveMessage = '', 3000);
      }
    });
  }

  changePassword(): void {
    if (!this.securitySettings.currentPassword || !this.securitySettings.newPassword || !this.securitySettings.confirmPassword) {
      return; // UI shows inline validation;
      return;
    }
    if (this.securitySettings.newPassword !== this.securitySettings.confirmPassword) {
      return; // UI shows inline validation;
      return;
    }
    
    this.passwordLoading = true;
    this.passwordSuccess = false;
    this.cdr.detectChanges();
    
    const passwordData = {
      currentPassword: this.securitySettings.currentPassword,
      newPassword: this.securitySettings.newPassword
    };
    
    this.http.put(`${environment.apiUrl}/profile/${this.userId}/password`, passwordData).subscribe({
      next: (response: any) => {
        this.passwordLoading = false;
        this.passwordSuccess = true;
        this.securitySettings.currentPassword = '';
        this.securitySettings.newPassword = '';
        this.securitySettings.confirmPassword = '';
        this.cdr.detectChanges();
        
        setTimeout(() => {
          this.passwordSuccess = false;
          this.cdr.detectChanges();
        }, 5000);
      },
      error: (error) => {
        this.passwordLoading = false;
        this.passwordSuccess = false;
        this.cdr.detectChanges();
        
        if (error.status === 400) {
          console.error('Current password is incorrect');;
        } else if (error.status === 404) {
          console.error('User not found');;
        } else {
          console.error('Error changing password.');;
        }
      }
    });
  }

  exportData(): void {
    this.router.navigate(['/data-export']);
  }

  resetSettings(): void {
    if (confirm('Reset all settings to default values? This will clear your preferences but keep your profile data.')) {
      this.privacySettings = { profileVisibility: 'public', showOnlineStatus: true, allowDataCollection: false, shareWithPartners: false, twoFactorAuth: false, twoFactorMethod: 'new_device' };
      this.appSettings     = { theme: 'light', language: 'en', currency: 'INR', timezone: 'Asia/Kolkata', autoSave: true, soundEffects: true, defaultView: 'grid' };
      this.notifSettings   = { orderUpdates: true, promotions: true, newArrivals: false, wishlistAlerts: true, accountActivity: true };
      this.commSettings    = { email: true, sms: true, whatsapp: false };
      this.saveSettings();
    }
  }

  deleteAccount(): void {
    const confirmation = confirm('⚠️ WARNING: Are you sure you want to delete your account?\n\nThis will permanently delete:\n- Your profile information\n- All your orders\n- Your wishlist\n- All saved data\n\nThis action CANNOT be undone!');
    
    if (confirmation) {
      const finalConfirmation = prompt('Type "DELETE" in capital letters to confirm account deletion:');
      
      if (finalConfirmation === 'DELETE') {
        localStorage.clear();
        console.log('Account deleted');;
        this.router.navigate(['/']).then(() => {
          window.location.reload();
        });
      } else if (finalConfirmation !== null) {
        return; // UI shows inline validation;
      }
    }
  }

  confirmDelete(): void {
    this.showDeleteModal = false;
    
    if (this.userId) {
      this.http.delete(`${environment.apiUrl}/profile/${this.userId}`).subscribe({
        next: () => {
          localStorage.clear();
          sessionStorage.clear();
          this.router.navigate(['/']).then(() => {
            window.location.reload();
          });
        },
        error: (error) => {
          console.error('Error deleting account:', error);
          localStorage.clear();
          sessionStorage.clear();
          this.router.navigate(['/']).then(() => {
            window.location.reload();
          });
        }
      });
    } else {
      localStorage.clear();
      sessionStorage.clear();
      this.router.navigate(['/']).then(() => {
        window.location.reload();
      });
    }
  }
}