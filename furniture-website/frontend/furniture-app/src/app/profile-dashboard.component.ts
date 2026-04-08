import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';
import { AuthService } from './auth.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-profile-dashboard',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, HttpClientModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './profile-dashboard.component.html',
  styleUrl: './profile-dashboard.component.css'
})
export class ProfileDashboardComponent implements OnInit, OnDestroy {
  // Active section
  activeSection: 'overview' | 'orders' | 'addresses' | 'wishlist' | 'security' = 'overview';
  
  // User data
  userId = '';
  userName = '';
  userEmail = '';
  userPhone = '';
  profileImage = '';
  
  // Forms
  profileForm: FormGroup;
  addressForm: FormGroup;
  passwordForm: FormGroup;
  
  // Loading states
  loading = false;
  savingProfile = false;
  savingAddress = false;
  changingPassword = false;
  
  // Messages
  successMessage = '';
  errorMessage = '';
  
  // Stats
  stats = {
    totalOrders: 0,
    pendingOrders: 0,
    wishlistCount: 0,
    addressCount: 0
  };
  
  // Orders
  orders: any[] = [];
  
  // Addresses
  addresses: any[] = [];
  editingAddressId: string | null = null;
  
  // Wishlist
  wishlistItems: any[] = [];
  
  // 2FA
  is2FAEnabled = false;
  show2FAModal = false;
  twoFAStep: 'send' | 'verify' | 'success' = 'send';
  otpCode = '';
  otpLoading = false;
  otpError = '';
  otpResendTimer = 0;
  private otpTimerInterval: any;
  maskedEmail = '';
  
  // Modals
  showEditProfileModal = false;
  showAddAddressModal = false;
  showPasswordModal = false;
  
  // Image upload
  uploadingImage = false;
  imageError = '';
  memberSince = '—';

  constructor(
    private fb: FormBuilder,
    public router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private logoutService: LogoutService,
    private authService: AuthService
  ) {
    this.profileForm = this.fb.group({
      fullName: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      dateOfBirth: [''],
    });
    
    this.addressForm = this.fb.group({
      label: ['Home', Validators.required],
      fullName: ['', Validators.required],
      phone: ['', Validators.required],
      addressLine1: ['', Validators.required],
      addressLine2: [''],
      city: ['', Validators.required],
      state: ['', Validators.required],
      pincode: ['', Validators.required],
      isDefault: [false]
    });
    
    this.passwordForm = this.fb.group({
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required]
    });
  }

  ngOnInit() {
    // 1. Hydrate from localStorage instantly — no blank flash
    this._hydrateFromStorage();
    // 2. Fire all API calls in parallel
    this.loadUserData();
    this.loadStats();
    this.loadOrders();
    this.loadAddresses();
    this.loadWishlist();
  }

  private _hydrateFromStorage() {
    const userData = localStorage.getItem('userData');
    if (userData) {
      try {
        const user = JSON.parse(userData);
        this.userId       = user.id || '';
        this.userName     = user.fullname || '';
        this.userEmail    = user.email || '';
        this.userPhone    = user.phoneno || '';
        this.profileImage = localStorage.getItem('userProfileImage')
                         || sessionStorage.getItem('userProfileImage')
                         || user.profileImage || '';
        this.profileForm.patchValue({
          fullName: this.userName,
          email:    this.userEmail,
          phone:    this.userPhone
        });
      } catch (_) {}
    }
    // Wishlist & address counts from storage
    const wishlist  = JSON.parse(localStorage.getItem('wishlist')  || '[]');
    const addresses = JSON.parse(localStorage.getItem('addresses') || '[]');
    this.stats.wishlistCount = wishlist.length;
    this.stats.addressCount  = addresses.length;
  }
  
  ngOnDestroy() {
    if (this.otpTimerInterval) clearInterval(this.otpTimerInterval);
  }
  
  loadUserData() {
    const userData = localStorage.getItem('userData');
    if (userData) {
      const user = JSON.parse(userData);
      this.userId = user.id;
      this.userName = user.fullname || '';
      this.userEmail = user.email || '';
      this.userPhone = user.phoneno || '';
      this.profileImage = user.profileImage || '';
      
      this.profileForm.patchValue({
        fullName: this.userName,
        email: this.userEmail,
        phone: this.userPhone
      });
    }
    
    // Load from API
    if (this.userId) {
      this.http.get(`${environment.apiUrl}/profile/${this.userId}`).subscribe({
        next: (user: any) => {
          this.userName = user.fullname || '';
          this.userEmail = user.email || '';
          this.userPhone = user.phoneno || '';
          this.profileImage = user.profileImage || '';
          this.is2FAEnabled = user.settings?.privacy?.twoFactorAuth || false;
          
          if (user.createdAt) {
            const d = new Date(user.createdAt);
            this.memberSince = d.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
          }
          
          this.profileForm.patchValue({
            fullName: this.userName,
            email: this.userEmail,
            phone: this.userPhone,
            dateOfBirth: user.dateOfBirth ? user.dateOfBirth.split('T')[0] : ''
          });
          
          this.cdr.detectChanges();
        }
      });
    }
  }
  
  loadStats() {
    // Load from localStorage and API
    const orders = JSON.parse(localStorage.getItem('orders') || '[]');
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    
    this.stats = {
      totalOrders: orders.length,
      pendingOrders: orders.filter((o: any) => o.status === 'pending').length,
      wishlistCount: wishlist.length,
      addressCount: 0
    };
  }
  
  loadOrders() {
    if (!this.userId) return;
    this.http.get(`${environment.apiUrl}/orders/${this.userId}`).subscribe({
      next: (orders: any) => {
        this.orders = orders;
        this.stats.totalOrders = orders.length;
        this.stats.pendingOrders = orders.filter((o: any) => o.status === 'pending').length;
        this.cdr.detectChanges();
      },
      error: () => {
        this.orders = [];
      }
    });
  }
  
  loadAddresses() {
    // Load addresses from API or localStorage
    const savedAddresses = localStorage.getItem('addresses');
    if (savedAddresses) {
      this.addresses = JSON.parse(savedAddresses);
      this.stats.addressCount = this.addresses.length;
    }
  }
  
  loadWishlist() {
    const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    this.wishlistItems = wishlist;
    this.stats.wishlistCount = wishlist.length;
  }
  
  setActiveSection(section: typeof this.activeSection) {
    this.activeSection = section;
    this.successMessage = '';
    this.errorMessage = '';
  }
  
  // Profile Image
  onImageSelect(event: any) {
    const file = event.target.files?.[0];
    if (!file) return;
    
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.imageError = 'Only JPG, PNG, or WEBP images allowed';
      return;
    }
    
    if (file.size > 2 * 1024 * 1024) {
      this.imageError = 'Image must be smaller than 2MB';
      return;
    }
    
    this.uploadingImage = true;
    this.imageError = '';
    
    this.compressImage(file).then(base64 => {
      this.profileImage = base64;
      this.uploadingImage = false;
      this.saveProfileImage(base64);
    }).catch(() => {
      this.imageError = 'Failed to process image';
      this.uploadingImage = false;
    });
  }
  
  private compressImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX = 400;
          let w = img.width, h = img.height;
          if (w > h && w > MAX) { h = Math.round((h * MAX) / w); w = MAX; }
          else if (h > MAX) { w = Math.round((w * MAX) / h); h = MAX; }
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  
  saveProfileImage(base64: string) {
    if (!this.userId) return;
    
    const body = {
      fullname: this.userName,
      email: this.userEmail,
      phoneno: this.userPhone,
      profileImage: base64
    };
    
    this.http.put(`${environment.apiUrl}/profile/${this.userId}`, body).subscribe({
      next: () => {
        localStorage.setItem('userProfileImage', base64);
        this.showSuccess('Profile picture updated!');
      },
      error: () => {
        this.showError('Failed to update profile picture');
      }
    });
  }
  
  // Profile Edit
  saveProfile() {
    if (this.profileForm.invalid) return;
    
    this.savingProfile = true;
    const formData = this.profileForm.value;
    
    const body = {
      fullname: formData.fullName,
      email: formData.email,
      phoneno: formData.phone,
      dateOfBirth: formData.dateOfBirth || null,
      profileImage: this.profileImage
    };
    
    this.http.put(`${environment.apiUrl}/profile/${this.userId}`, body).subscribe({
      next: () => {
        this.userName = formData.fullName;
        this.userEmail = formData.email;
        this.userPhone = formData.phone;
        localStorage.setItem('userName', this.userName);
        localStorage.setItem('userEmail', this.userEmail);
        this.savingProfile = false;
        this.showEditProfileModal = false;
        this.showSuccess('Profile updated successfully!');
      },
      error: () => {
        this.savingProfile = false;
        this.showError('Failed to update profile');
      }
    });
  }
  
  // Address Management
  openAddAddressModal() {
    this.addressForm.reset({ label: 'Home', isDefault: false });
    this.editingAddressId = null;
    this.showAddAddressModal = true;
  }
  
  editAddress(address: any) {
    this.editingAddressId = address.id;
    this.addressForm.patchValue(address);
    this.showAddAddressModal = true;
  }
  
  saveAddress() {
    if (this.addressForm.invalid) return;
    
    this.savingAddress = true;
    const formData = this.addressForm.value;
    
    if (this.editingAddressId) {
      // Update existing
      const index = this.addresses.findIndex(a => a.id === this.editingAddressId);
      if (index !== -1) {
        this.addresses[index] = { ...formData, id: this.editingAddressId };
      }
    } else {
      // Add new
      const newAddress = { ...formData, id: Date.now().toString() };
      this.addresses.push(newAddress);
    }
    
    localStorage.setItem('addresses', JSON.stringify(this.addresses));
    this.stats.addressCount = this.addresses.length;
    this.savingAddress = false;
    this.showAddAddressModal = false;
    this.showSuccess('Address saved successfully!');
  }
  
  deleteAddress(id: string) {
    if (!confirm('Delete this address?')) return;
    this.addresses = this.addresses.filter(a => a.id !== id);
    localStorage.setItem('addresses', JSON.stringify(this.addresses));
    this.stats.addressCount = this.addresses.length;
    this.showSuccess('Address deleted');
  }
  
  setDefaultAddress(id: string) {
    this.addresses = this.addresses.map(a => ({
      ...a,
      isDefault: a.id === id
    }));
    localStorage.setItem('addresses', JSON.stringify(this.addresses));
    this.showSuccess('Default address updated');
  }
  
  // Password Change
  changePassword() {
    if (this.passwordForm.invalid) return;
    
    const { currentPassword, newPassword, confirmPassword } = this.passwordForm.value;
    
    if (newPassword !== confirmPassword) {
      this.showError('Passwords do not match');
      return;
    }
    
    this.changingPassword = true;
    
    this.http.put(`${environment.apiUrl}/profile/${this.userId}/password`, {
      currentPassword,
      newPassword
    }).subscribe({
      next: () => {
        this.changingPassword = false;
        this.showPasswordModal = false;
        this.passwordForm.reset();
        this.showSuccess('Password changed successfully!');
      },
      error: (err) => {
        this.changingPassword = false;
        this.showError(err.error?.message || 'Failed to change password');
      }
    });
  }
  
  // 2FA
  toggle2FA() {
    if (this.is2FAEnabled) {
      // Disable 2FA
      this.show2FAModal = true;
      this.twoFAStep = 'send';
    } else {
      // Enable 2FA
      this.show2FAModal = true;
      this.twoFAStep = 'send';
    }
  }
  
  send2FAOTP() {
    this.otpLoading = true;
    this.otpError = '';
    
    this.http.post(`${environment.apiUrl}/2fa/send-otp`, { userId: this.userId }).subscribe({
      next: (res: any) => {
        this.otpLoading = false;
        this.maskedEmail = res.email || '';
        this.twoFAStep = 'verify';
        this.startOTPTimer();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.otpLoading = false;
        this.otpError = err.error?.message || 'Failed to send OTP';
        this.cdr.detectChanges();
      }
    });
  }
  
  verify2FAOTP() {
    if (!this.otpCode || this.otpCode.length < 6) return;
    
    this.otpLoading = true;
    this.otpError = '';
    
    this.http.post(`${environment.apiUrl}/2fa/verify-otp`, {
      userId: this.userId,
      otp: this.otpCode
    }).subscribe({
      next: (res: any) => {
        this.otpLoading = false;
        this.is2FAEnabled = res.twoFactorAuth;
        this.twoFAStep = 'success';
        setTimeout(() => {
          this.show2FAModal = false;
          this.otpCode = '';
          this.twoFAStep = 'send';
        }, 2000);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.otpLoading = false;
        this.otpError = err.error?.message || 'Invalid OTP';
        this.cdr.detectChanges();
      }
    });
  }
  
  startOTPTimer() {
    this.otpResendTimer = 30;
    this.otpTimerInterval = setInterval(() => {
      this.otpResendTimer--;
      if (this.otpResendTimer <= 0) {
        clearInterval(this.otpTimerInterval);
      }
      this.cdr.detectChanges();
    }, 1000);
  }
  
  resendOTP() {
    if (this.otpResendTimer > 0) return;
    this.send2FAOTP();
  }
  
  close2FAModal() {
    this.show2FAModal = false;
    this.otpCode = '';
    this.otpError = '';
    this.twoFAStep = 'send';
    if (this.otpTimerInterval) clearInterval(this.otpTimerInterval);
  }
  
  // Wishlist
  removeFromWishlist(productId: string) {
    this.wishlistItems = this.wishlistItems.filter(item => item.id !== productId);
    localStorage.setItem('wishlist', JSON.stringify(this.wishlistItems));
    this.stats.wishlistCount = this.wishlistItems.length;
    this.showSuccess('Removed from wishlist');
  }
  
  moveToCart(product: any) {
    // Add to cart logic
    this.removeFromWishlist(product.id);
    this.showSuccess('Moved to cart');
  }
  
  // Helpers
  showSuccess(message: string) {
    this.successMessage = message;
    this.errorMessage = '';
    setTimeout(() => {
      this.successMessage = '';
      this.cdr.detectChanges();
    }, 3000);
  }
  
  showError(message: string) {
    this.errorMessage = message;
    this.successMessage = '';
    setTimeout(() => {
      this.errorMessage = '';
      this.cdr.detectChanges();
    }, 3000);
  }
  
  logout() {
    this.logoutService.performLogout('/');
  }
  
  // Navbar handlers
  openCart() { this.router.navigate(['/cart']); }
  openWishlist() { this.router.navigate(['/wishlist']); }
  openNotifications() {}
  onSearch(query: string) {}
  onNewsletterSubscribe(email: string) {}
}
