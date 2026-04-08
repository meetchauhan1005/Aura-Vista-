import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';

@Component({
  selector: 'app-blog-detail',
  standalone: true,
  imports: [CommonModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './blog-detail.component.html',
  styleUrls: ['./blog-detail.component.css']
})
export class BlogDetailComponent implements OnInit {
  isLoggedIn = false;
  userProfileImage = '';
  userName = '';
  userEmail = '';
  cartItems = 0;
  wishlistItems = 0;
  notifications = 0;
  blogPost: any = null;

  blogPosts = [
    {
      id: 1,
      title: 'Modern Living Room Design Trends 2024',
      excerpt: 'Discover the latest trends in modern living room design that will transform your space.',
      content: '<p>Modern living room design in 2024 is all about creating spaces that are both functional and aesthetically pleasing. The key trends include minimalist furniture, neutral color palettes, and smart storage solutions.</p><p>One of the biggest trends is the use of natural materials like wood and stone, combined with sleek metal accents. This creates a perfect balance between warmth and sophistication.</p><p>Another important aspect is the integration of technology. Smart lighting systems, wireless charging stations built into furniture, and hidden cable management are becoming standard features in modern living rooms.</p>',
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&h=400&fit=crop',
      date: 'March 15, 2024',
      category: 'Design Trends'
    },
    {
      id: 2,
      title: 'Choosing the Perfect Dining Table',
      excerpt: 'A comprehensive guide to selecting the right dining table for your home.',
      content: '<p>Selecting the perfect dining table is one of the most important furniture decisions you\'ll make. It\'s not just about aesthetics – you need to consider size, material, and functionality.</p><p>First, measure your dining space carefully. You need at least 36 inches of clearance around the table for comfortable seating and movement.</p><p>Material choice is crucial. Solid wood offers durability and timeless appeal, while glass creates an illusion of more space. Consider your lifestyle and maintenance preferences when making this decision.</p>',
      image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=800&h=400&fit=crop',
      date: 'March 12, 2024',
      category: 'Buying Guide'
    },
    {
      id: 3,
      title: 'Small Space, Big Style',
      excerpt: 'Maximize your small living space with these clever furniture arrangement tips.',
      content: '<p>Living in a small space doesn\'t mean compromising on style. With the right furniture choices and arrangement techniques, you can create a space that feels both spacious and stylish.</p><p>Multi-functional furniture is your best friend. Ottoman storage, expandable dining tables, and sofa beds can serve multiple purposes while saving space.</p><p>Use vertical space effectively with tall bookcases and wall-mounted storage. This draws the eye upward and creates the illusion of height.</p>',
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&h=400&fit=crop',
      date: 'March 10, 2024',
      category: 'Interior Tips'
    },
    {
      id: 4,
      title: 'Sustainable Furniture Choices',
      excerpt: 'Learn about eco-friendly furniture options that are good for you and the planet.',
      content: '<p>Sustainable furniture is becoming increasingly important as we become more conscious of our environmental impact. Making eco-friendly choices doesn\'t mean sacrificing style or quality.</p><p>Look for furniture made from reclaimed or sustainably sourced wood. These pieces often have unique character and help reduce deforestation.</p><p>Consider the longevity of your furniture purchases. Investing in high-quality pieces that will last for decades is more sustainable than buying cheap furniture that needs frequent replacement.</p>',
      image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&h=400&fit=crop',
      date: 'March 8, 2024',
      category: 'Sustainability'
    },
    {
      id: 5,
      title: 'Office Furniture for Productivity',
      excerpt: 'Create a productive workspace with the right office furniture selections.',
      content: '<p>The right office furniture can significantly impact your productivity and well-being. Whether you\'re working from home or setting up a corporate office, ergonomics should be your top priority.</p><p>Invest in a quality ergonomic chair that supports your posture throughout long work sessions. Your desk height should allow your arms to rest comfortably at a 90-degree angle.</p><p>Good lighting is essential. Position your desk near a window for natural light, and supplement with task lighting to reduce eye strain.</p>',
      image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&h=400&fit=crop',
      date: 'March 5, 2024',
      category: 'Office Design'
    },
    {
      id: 6,
      title: 'Bedroom Makeover Ideas',
      excerpt: 'Transform your bedroom into a peaceful sanctuary with these design ideas.',
      content: '<p>Your bedroom should be a peaceful retreat from the stresses of daily life. Creating a calming environment starts with choosing the right furniture and color scheme.</p><p>Neutral colors like soft grays, warm whites, and muted blues promote relaxation and better sleep. Avoid bright, stimulating colors in the bedroom.</p><p>Storage is crucial for maintaining a clutter-free, peaceful environment. Consider under-bed storage, built-in wardrobes, and bedside tables with drawers.</p>',
      image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=800&h=400&fit=crop',
      date: 'March 3, 2024',
      category: 'Bedroom Design'
    }
  ];

  constructor(private route: ActivatedRoute, private router: Router) {}

  ngOnInit() {
    this.checkAuthStatus();
    this.loadBlogPost();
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

  loadBlogPost() {
    const id = parseInt(this.route.snapshot.paramMap.get('id') || '0');
    this.blogPost = this.blogPosts.find(post => post.id === id);
  }

  goBack() {
    this.router.navigate(['/blog']);
  }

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