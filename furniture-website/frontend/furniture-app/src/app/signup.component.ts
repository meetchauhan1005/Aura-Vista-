import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './signup.component.html',
  styleUrl: './signup.component.css'
})
export class SignupComponent implements OnInit {
  signupForm: FormGroup;
  showPassword = false;
  showConfirmPassword = false;
  loading = false;
  error = '';
  success = '';
  isChecked = false;
  emailSent = false;       // true after successful registration
  registeredEmail = '';    // email to show in the inbox message
  resendLoading = false;
  resendSuccess = false;
  resendCooldown = 0;
  private cooldownInterval: any;

  currentSlide = 0;
  private slideTimer: any;

  signupSlides = [
    {
      image: 'https://images.unsplash.com/photo-1493663284031-b7e3aefcae8e?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Join Our Community', eyebrowIcon: 'fas fa-users',
      title: 'Welcome to Aura Vista',
      desc: 'Become part of an exclusive furniture family and unlock member-only benefits from day one.',
      pills: [
        { icon: 'fas fa-tag', label: 'Member Discounts' },
        { icon: 'fas fa-bolt', label: 'Early Access' },
        { icon: 'fas fa-gift', label: 'Special Offers' }
      ],
      stats: [{ num: '15K+', lbl: 'Members' }, { num: '650+', lbl: 'Products' }, { num: 'Free', lbl: 'Delivery' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Expert Guidance', eyebrowIcon: 'fas fa-compass',
      title: 'Curated Just for You',
      desc: 'Get personalised recommendations from our interior design experts and find your perfect match.',
      pills: [
        { icon: 'fas fa-drafting-compass', label: 'Space Planning' },
        { icon: 'fas fa-paint-brush', label: 'Design Tips' },
        { icon: 'fas fa-star', label: 'Top Picks' }
      ],
      stats: [{ num: '200+', lbl: 'Designers' }, { num: '4.8★', lbl: 'Avg Rating' }, { num: '98%', lbl: 'Satisfaction' }]
    },
    {
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=1400&h=900&fit=crop&q=90',
      eyebrow: 'Premium Experience', eyebrowIcon: 'fas fa-crown',
      title: 'Seamless from Click to Home',
      desc: 'Priority delivery, complimentary installation, and dedicated support — every step of the way.',
      pills: [
        { icon: 'fas fa-truck', label: 'Priority Delivery' },
        { icon: 'fas fa-tools', label: 'Free Installation' },
        { icon: 'fas fa-headset', label: 'Dedicated Support' }
      ],
      stats: [{ num: '48hr', lbl: 'Delivery' }, { num: '30-Day', lbl: 'Returns' }, { num: '100%', lbl: 'Secure' }]
    }
  ];

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private authService: AuthService,
    private googleAuth: GoogleAuthService
  ) {
    this.signupForm = this.fb.group({
      fullname: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      phoneno: ['', [Validators.required, Validators.pattern(/^[0-9]{10}$/)]],
      password: ['', [Validators.required, Validators.minLength(8), this.passwordValidator]],
      confirmpassword: ['', [Validators.required]]
    }, { validators: this.passwordMatchValidator });
  }

  ngOnInit(): void {
    window.scrollTo(0, 0);
    this.startSlider();
  }

  startSlider() {
    this.slideTimer = setInterval(() => {
      this.currentSlide = (this.currentSlide + 1) % this.signupSlides.length;
    }, 4500);
  }

  goToSlide(i: number) {
    this.currentSlide = i;
    clearInterval(this.slideTimer);
    this.startSlider();
  }

  get f() { return this.signupForm.controls; }

  passwordValidator(control: any) {
    const value = control.value;
    if (!value) return null;
    
    const hasUpperCase = /[A-Z]/.test(value);
    const hasLowerCase = /[a-z]/.test(value);
    const hasNumeric = /[0-9]/.test(value);
    const hasSpecial = /[@$!%*?&#]/.test(value);
    
    const valid = hasUpperCase && hasLowerCase && hasNumeric && hasSpecial;
    return valid ? null : { passwordStrength: true };
  }

  passwordMatchValidator(form: any) {
    const password = form.get('password');
    const confirmPassword = form.get('confirmpassword');
    
    if (password && confirmPassword && password.value !== confirmPassword.value) {
      return { passwordMismatch: true };
    }
    return null;
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  toggleConfirmPassword(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  handleGoogleSignup(): void {
    this.googleAuth.signInWithGoogle('signup');
  }

  signUpWithGoogle(): void {
    this.googleAuth.signInWithGoogle('signup');
  }

  navigateToHome() {
    this.router.navigate(['/']);
  }

  navigateToProducts() {
    this.router.navigate(['/products']);
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }

  goBack() {
    this.router.navigate(['/']);
  }

  // Navbar event handlers
  onSearch(query: string) {
    console.log('Search:', query);
  }

  openCart() {
    console.log('Open cart');
  }

  openWishlist() {
    console.log('Open wishlist');
  }

  openNotifications() {
    console.log('Open notifications');
  }

  onNewsletterSubscribe(email: string) {
    console.log('Newsletter subscription:', email);
    // Implement newsletter subscription
  }

  onSubmit(): void {
    this.error = '';
    this.success = '';

    if (this.signupForm.invalid) {
      this.signupForm.markAllAsTouched();
      return;
    }

    this.loading = true;
    const formData = this.signupForm.value;

    fetch(`${environment.apiUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    })
    .then(r => r.json())
    .then(data => {
      this.loading = false;
      if (data.requiresVerification) {
        this.registeredEmail = formData.email;
        this.emailSent = true;
      } else if (data.user) {
        // fallback: no verification required
        this.success = 'Account created! Redirecting to login…';
        setTimeout(() => this.router.navigate(['/login']), 2000);
      } else {
        this.error = data.message || 'Registration failed. Please try again.';
      }
    })
    .catch(() => {
      this.error = 'Registration failed. Please check if the server is running.';
      this.loading = false;
    });
  }

  async resendVerification(): Promise<void> {
    if (this.resendCooldown > 0 || this.resendLoading) return;
    this.resendLoading = true;
    this.resendSuccess = false;
    try {
      const res = await fetch(`${environment.apiUrl}/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.registeredEmail })
      });
      await res.json();
      this.resendSuccess = true;
      this.resendCooldown = 60;
      this.cooldownInterval = setInterval(() => {
        this.resendCooldown--;
        if (this.resendCooldown <= 0) clearInterval(this.cooldownInterval);
      }, 1000);
    } catch {
      this.error = 'Failed to resend. Please try again.';
    } finally {
      this.resendLoading = false;
    }
  }

  getFieldError(fieldName: string): string {
    const field = this.signupForm.get(fieldName);
    if (field?.errors && field.touched) {
      if (field.errors['required']) return `${fieldName} is required`;
      if (field.errors['email']) return 'Please enter a valid email';
      if (field.errors['pattern']) return 'Enter a valid 10-digit phone number';
      if (field.errors['minlength']) return 'Password must be at least 8 characters';
      if (field.errors['passwordStrength']) return 'Password must contain uppercase, lowercase, number, and special character';
    }
    
    if (fieldName === 'confirmpassword' && this.signupForm.errors?.['passwordMismatch'] && field?.touched) {
      return 'Passwords do not match';
    }
    
    return '';
  }
}