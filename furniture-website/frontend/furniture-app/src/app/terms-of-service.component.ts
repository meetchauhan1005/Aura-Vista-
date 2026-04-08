import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';
import { LogoutService } from './logout.service';

@Component({
  selector: 'app-terms-of-service',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './terms-of-service.component.html',
  styleUrls: ['./terms-of-service.component.css']
})
export class TermsOfServiceComponent implements OnInit {
  isLoggedIn = false; userProfileImage = ''; userName = ''; userEmail = '';
  cartItems = 0; wishlistItems = 0;
  constructor(private router: Router, private logoutService: LogoutService) {}
  ngOnInit() {
    this.isLoggedIn = !!localStorage.getItem('authToken');
    this.userProfileImage = localStorage.getItem('userProfileImage') || '';
    this.userName = localStorage.getItem('userName') || '';
    this.userEmail = localStorage.getItem('userEmail') || '';
    this.cartItems = JSON.parse(localStorage.getItem('cart') || '[]').reduce((t: number, i: any) => t + i.quantity, 0);
    this.wishlistItems = JSON.parse(localStorage.getItem('wishlist') || '[]').length;
  }
  logout() { this.logoutService.performLogout('/'); }
}
