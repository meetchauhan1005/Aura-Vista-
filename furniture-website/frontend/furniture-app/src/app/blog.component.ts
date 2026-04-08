import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';

@Component({
  selector: 'app-blog',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './blog.component.html',
  styleUrls: ['./blog.component.css']
})
export class BlogComponent implements OnInit {
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;

  blogPosts = [
    {
      id: 1,
      title: 'Modern Living Room Design Trends 2024',
      excerpt: 'Discover the latest trends in modern living room design that will transform your space.',
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=250&fit=crop',
      date: 'March 15, 2024',
      category: 'Design Trends'
    },
    {
      id: 2,
      title: 'Choosing the Perfect Dining Table',
      excerpt: 'A comprehensive guide to selecting the right dining table for your home.',
      image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=400&h=250&fit=crop',
      date: 'March 12, 2024',
      category: 'Buying Guide'
    },
    {
      id: 3,
      title: 'Small Space, Big Style',
      excerpt: 'Maximize your small living space with these clever furniture arrangement tips.',
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&h=250&fit=crop',
      date: 'March 10, 2024',
      category: 'Interior Tips'
    },
    {
      id: 4,
      title: 'Sustainable Furniture Choices',
      excerpt: 'Learn about eco-friendly furniture options that are good for you and the planet.',
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=250&fit=crop',
      date: 'March 8, 2024',
      category: 'Sustainability'
    },
    {
      id: 5,
      title: 'Office Furniture for Productivity',
      excerpt: 'Create a productive workspace with the right office furniture selections.',
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&h=250&fit=crop',
      date: 'March 5, 2024',
      category: 'Office Design'
    },
    {
      id: 6,
      title: 'Bedroom Makeover Ideas',
      excerpt: 'Transform your bedroom into a peaceful sanctuary with these design ideas.',
      image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=400&h=250&fit=crop',
      date: 'March 3, 2024',
      category: 'Bedroom Design'
    }
  ];

  constructor(private router: Router) {}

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
    }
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
}