import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, HttpClientModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.css']
})
export class ContactComponent implements OnInit {
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;
  loading = false;
  submitSuccess = false;
  submitError = '';
  contactForm: FormGroup;
  faqs = [
    { id: 1, question: 'What is your return policy?', answer: 'We offer a 30-day return policy for all furniture items in original condition.', open: false },
    { id: 2, question: 'Do you offer free delivery?', answer: 'Yes, we provide free delivery for orders above &#8377;25,000 within the city limits.', open: false },
    { id: 3, question: 'How long does delivery take?', answer: 'Standard delivery takes 5-7 business days. Express delivery is available for an additional fee.', open: false },
    { id: 4, question: 'Do you provide assembly service?', answer: 'Yes, we offer professional assembly service for all furniture items at a nominal charge.', open: false }
  ];

  constructor(private fb: FormBuilder, private router: Router, private http: HttpClient) {
    this.contactForm = this.fb.group({
      name: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      category: [''],
      subject: ['', [Validators.required]],
      message: ['', [Validators.required]]
    });
  }

  ngOnInit() {
    this.checkAuthStatus();
  }

  checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    this.isLoggedIn = !!token;
    
    if (this.isLoggedIn) {
      this.userProfileImage = localStorage.getItem('userProfileImage') || '';
      this.userName = localStorage.getItem('userName') || 'User';
      this.userEmail = localStorage.getItem('userEmail') || 'user@example.com';
      this.cartItems = parseInt(localStorage.getItem('cartItems') || '0');
      this.wishlistItems = parseInt(localStorage.getItem('wishlistItems') || '0');
      this.notifications = parseInt(localStorage.getItem('notifications') || '0');
      
      // Pre-fill form if user is logged in
      this.contactForm.patchValue({
        name: this.userName,
        email: this.userEmail
      });
    }
  }

  onSubmit() {
    if (this.contactForm.invalid) { this.contactForm.markAllAsTouched(); return; }
    this.loading = true;
    this.submitSuccess = false;
    this.submitError = '';
    this.http.post(`${environment.apiUrl}/contact`, this.contactForm.value).subscribe({
      next: () => {
        this.loading = false;
        this.submitSuccess = true;
        this.contactForm.reset();
        setTimeout(() => this.submitSuccess = false, 6000);
      },
      error: (err) => {
        this.loading = false;
        this.submitError = err?.error?.message || 'Something went wrong. Please try again.';
        setTimeout(() => this.submitError = '', 5000);
      }
    });
  }

  onSearch(query: string) {
    console.log('Search:', query);
  }

  openCart() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    this.router.navigate(['/cart']);
  }

  openWishlist() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    this.router.navigate(['/wishlist']);
  }

  openNotifications() {
    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }
    console.log('Open notifications');
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }

  logout() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userProfileImage');
    localStorage.removeItem('userName');
    localStorage.removeItem('userEmail');
    this.isLoggedIn = false;
    this.router.navigate(['/']);
  }

  onNewsletterSubscribe(email: string) {
    console.log('Newsletter subscription:', email);
  }

  toggleFaq(id: number) {
    const faq = this.faqs.find(f => f.id === id);
    if (faq) {
      faq.open = !faq.open;
    }
  }
}