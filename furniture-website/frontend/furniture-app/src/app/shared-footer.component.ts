import { Component, Output, EventEmitter } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-shared-footer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HttpClientModule],
  templateUrl: './shared-footer.component.html',
  styleUrls: ['./shared-footer.component.css']
})
export class SharedFooterComponent {
  @Output() newsletterSubscribe = new EventEmitter<string>();

  newsletterEmail = '';
  nlStatus: 'idle' | 'loading' | 'success' | 'error' = 'idle';
  nlMessage = '';

  constructor(private router: Router, private http: HttpClient) {}

  navigateToHome() {
    this.router.navigate(['/']);
  }

  navigateToProducts() {
    this.router.navigate(['/products']);
  }

  navigateToProfile() {
    this.router.navigate(['/profile']);
  }

  navigateToOrders() {
    this.router.navigate(['/my-orders']);
  }

  navigateToAbout() {
    this.router.navigate(['/about']);
  }

  navigateToContact() {
    this.router.navigate(['/contact']);
  }

  navigateToBlog() {
    this.router.navigate(['/blog']);
  }

  navigateTo(slug: string) {
    this.router.navigate(['/category', slug]);
  }

  navigateToShipping() {
    this.router.navigate(['/shipping']);
  }

  navigateToReturns() {
    this.router.navigate(['/returns']);
  }

  navigateToWarranty() {
    this.router.navigate(['/warranty']);
  }

  navigateToFaq() {
    this.router.navigate(['/faq']);
  }

  navigateToSupport() {
    this.router.navigate(['/support']);
  }

  navigateToCareers() {
    this.router.navigate(['/careers']);
  }

  navigateToSustainability() {
    this.router.navigate(['/sustainability']);
  }

  navigateToPress() {
    this.router.navigate(['/press']);
  }

  navigateToInvestors() {
    this.router.navigate(['/investors']);
  }

  onNewsletterSubscribe(email: string) {
    const e = email.trim();
    if (!e || !this.isValidEmail(e)) return;
    this.nlStatus = 'loading';
    this.http.post(`${environment.apiUrl}/subscribers`, { email: e }).subscribe({
      next: () => {
        this.nlStatus = 'success';
        this.nlMessage = 'Subscribed! Thank you.';
        this.newsletterEmail = '';
        this.newsletterSubscribe.emit(e);
        setTimeout(() => { this.nlStatus = 'idle'; this.nlMessage = ''; }, 4000);
      },
      error: (err) => {
        this.nlStatus = 'error';
        this.nlMessage = err?.error?.message || 'Already subscribed or invalid email.';
        setTimeout(() => { this.nlStatus = 'idle'; this.nlMessage = ''; }, 4000);
      }
    });
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}