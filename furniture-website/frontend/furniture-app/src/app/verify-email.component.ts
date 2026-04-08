import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './verify-email.component.html',
  styleUrl: './verify-email.component.css'
})
export class VerifyEmailComponent implements OnInit {
  status: 'loading' | 'success' | 'error' | 'resend' = 'loading';
  message = '';
  email = '';
  resendLoading = false;
  resendSuccess = false;
  resendCooldown = 0;
  private cooldownInterval: any;

  constructor(private route: ActivatedRoute, private router: Router) {}

  ngOnInit() {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (token) {
      this.verifyToken(token);
    } else {
      this.status = 'resend';
      this.message = 'No verification token found. Enter your email to resend the link.';
    }
  }

  async verifyToken(token: string) {
    try {
      const res = await fetch(`${environment.apiUrl}/verify-email?token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (data.success) {
        this.status = 'success';
        this.message = data.message;
      } else {
        this.status = 'error';
        this.message = data.message || 'Verification failed.';
      }
    } catch {
      this.status = 'error';
      this.message = 'Could not connect to server. Please try again.';
    }
  }

  async resendVerification() {
    if (!this.email || this.resendCooldown > 0) return;
    this.resendLoading = true;
    this.resendSuccess = false;
    try {
      const res = await fetch(`${environment.apiUrl}/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.email })
      });
      const data = await res.json();
      this.resendSuccess = true;
      this.message = data.message;
      this.startCooldown();
    } catch {
      this.message = 'Failed to resend. Please try again.';
    } finally {
      this.resendLoading = false;
    }
  }

  private startCooldown() {
    this.resendCooldown = 60;
    this.cooldownInterval = setInterval(() => {
      this.resendCooldown--;
      if (this.resendCooldown <= 0) clearInterval(this.cooldownInterval);
    }, 1000);
  }

  goToLogin() { this.router.navigate(['/login']); }
  onSearch(_: string) {}
  openCart() {}
  openWishlist() {}
  openNotifications() {}
  onNewsletterSubscribe(_: string) {}
}
