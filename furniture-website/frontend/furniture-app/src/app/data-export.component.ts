import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

@Component({
  selector: 'app-data-export',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="export-page">
      <div class="export-container">
        <div class="export-header">
          <div class="company-info">
            <h1>AURA VISTA FURNITURE</h1>
            <p>Premium Furniture Solutions</p>
          </div>
          <div class="export-title">
            <h2>DATA EXPORT REPORT</h2>
            <p>Generated: {{exportDate}}</p>
          </div>
        </div>

        <div class="export-section">
          <h3><i class="fas fa-user"></i> Profile Information</h3>
          <table class="info-table">
            <tr><td>Full Name:</td><td>{{profileData.fullName}}</td></tr>
            <tr><td>Email:</td><td>{{profileData.email}}</td></tr>
            <tr><td>Phone:</td><td>{{profileData.phone}}</td></tr>
            <tr><td>Date of Birth:</td><td>{{profileData.dateOfBirth}}</td></tr>
            <tr><td>Address:</td><td>{{profileData.address}}</td></tr>
          </table>
        </div>

        <div class="export-section">
          <h3><i class="fas fa-chart-line"></i> Account Activity</h3>
          <table class="info-table">
            <tr><td>Total Orders:</td><td>{{activityData.totalOrders}}</td></tr>
            <tr><td>Wishlist Items:</td><td>{{activityData.wishlistItems}}</td></tr>
            <tr><td>Cart Items:</td><td>{{activityData.cartItems}}</td></tr>
            <tr><td>Member Since:</td><td>{{activityData.memberSince}}</td></tr>
            <tr><td>Last Login:</td><td>{{activityData.lastLogin}}</td></tr>
          </table>
        </div>

        <div class="export-section" *ngIf="orders.length > 0">
          <h3><i class="fas fa-shopping-bag"></i> Order History ({{orders.length}})</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Date</th>
                <th>Status</th>
                <th>Items</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let order of orders">
                <td>{{order.orderId}}</td>
                <td>{{formatDate(order.orderDate)}}</td>
                <td><span class="status-badge" [class]="order.status">{{order.status}}</span></td>
                <td>{{order.items.length}}</td>
                <td>&#8377;{{order.total | number}}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="export-section" *ngIf="wishlist.length > 0">
          <h3><i class="fas fa-heart"></i> Wishlist ({{wishlist.length}})</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>Product Name</th>
                <th>Category</th>
                <th>Price</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of wishlist">
                <td>{{item.name}}</td>
                <td>{{item.category}}</td>
                <td>&#8377;{{item.price | number}}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="export-footer">
          <p>This report contains all your personal data stored in our system.</p>
          <p>For any questions, contact us at <strong>info@auravista.com</strong></p>
          <p class="timestamp">Export ID: {{exportId}} | Generated: {{exportTimestamp}}</p>
        </div>

        <div class="export-actions">
          <button class="btn-print" (click)="printExport()">
            <i class="fas fa-print"></i> Print
          </button>
          <button class="btn-download" (click)="downloadPDF()">
            <i class="fas fa-download"></i> Download PDF
          </button>
          <button class="btn-back" (click)="goBack()">
            <i class="fas fa-arrow-left"></i> Back to Profile
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .export-page {
      min-height: 100vh;
      background: var(--bg-primary);
      padding: 40px 20px;
    }

    .export-container {
      max-width: 900px;
      margin: 0 auto;
      background: white;
      padding: 60px;
      box-shadow: 0 10px 40px rgba(0,0,0,.1);
      border-radius: 12px;
      border: 1px solid #DDD0BC;
    }

    .export-header {
      border-bottom: 3px solid #8B4513;
      padding-bottom: 30px;
      margin-bottom: 40px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .company-info h1 {
      color: #8B4513;
      font-size: 28px;
      font-weight: 700;
      margin: 0 0 5px 0;
    }

    .company-info p {
      color: var(--text-secondary);
      margin: 0;
    }

    .export-title {
      text-align: right;
    }

    .export-title h2 {
      color: var(--text-primary);
      font-size: 24px;
      font-weight: 600;
      margin: 0 0 5px 0;
    }

    .export-title p {
      color: var(--text-secondary);
      margin: 0;
      font-size: 14px;
    }

    .export-section {
      margin-bottom: 40px;
      border: 1px solid #DDD0BC;
      border-radius: 10px;
      overflow: hidden;
    }

    .export-section h3 {
      color: #8B4513;
      font-size: 16px;
      font-weight: 700;
      margin: 0;
      padding: 14px 20px;
      background: #FAF6F0;
      border-bottom: 2px solid #DDD0BC;
      border-left: 4px solid #8B4513;
      display: flex;
      align-items: center;
      gap: 10px;
      letter-spacing: .03em;
    }

    .info-table {
      width: 100%;
      border-collapse: collapse;
    }

    .info-table tr {
      border-bottom: 1px solid #EDE5D8;
    }

    .info-table tr:last-child { border-bottom: none; }

    .info-table td {
      padding: 12px 20px;
      color: #1A1208;
      font-size: 14px;
    }

    .info-table td:first-child {
      font-weight: 600;
      width: 200px;
      color: #5C4A35;
      background: #FAF6F0;
      border-right: 1px solid #EDE5D8;
    }

    .data-table {
      width: 100%;
      border-collapse: collapse;
    }

    .data-table thead {
      background: #FAF6F0;
    }

    .data-table th {
      padding: 12px 20px;
      text-align: left;
      font-weight: 700;
      font-size: 13px;
      color: #5C4A35;
      border-bottom: 2px solid #DDD0BC;
      border-right: 1px solid #EDE5D8;
      letter-spacing: .04em;
      text-transform: uppercase;
    }

    .data-table th:last-child { border-right: none; }

    .data-table td {
      padding: 11px 20px;
      color: #1A1208;
      font-size: 14px;
      border-bottom: 1px solid #EDE5D8;
      border-right: 1px solid #EDE5D8;
    }

    .data-table td:last-child { border-right: none; }

    .data-table tbody tr:last-child td { border-bottom: none; }

    .data-table tbody tr:hover { background: #FAF6F0; }

    .status-badge {
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
    }

    .status-badge.pending {
      background: rgba(255, 193, 7, 0.2);
      color: #ffc107;
    }

    .status-badge.delivered {
      background: rgba(40, 167, 69, 0.2);
      color: #28a745;
    }

    .status-badge.cancelled {
      background: rgba(220, 53, 69, 0.2);
      color: #dc3545;
    }

    .export-footer {
      margin-top: 60px;
      padding-top: 30px;
      border-top: 2px solid var(--border-color);
      text-align: center;
      color: var(--text-secondary);
    }

    .export-footer p {
      margin: 8px 0;
      font-size: 14px;
    }

    .export-footer .timestamp {
      font-size: 12px;
      color: var(--text-secondary);
      margin-top: 20px;
    }

    .export-actions {
      display: flex;
      gap: 15px;
      justify-content: center;
      margin-top: 40px;
      padding-top: 30px;
      border-top: 1px solid var(--border-color);
    }

    .export-actions button {
      padding: 12px 24px;
      border: none;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: all 0.3s ease;
    }

    .btn-print {
      background: linear-gradient(135deg, #6c757d, #5a6268);
      color: white;
    }

    .btn-download {
      background: linear-gradient(135deg, #8B4513, #A0522D);
      color: white;
    }

    .btn-back {
      background: var(--bg-secondary);
      color: var(--text-primary);
      border: 1px solid var(--border-color);
    }

    .export-actions button:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 15px rgba(0,0,0,0.2);
    }

    @media print {
      .export-actions {
        display: none;
      }
      .export-page {
        background: white;
      }
      .export-container {
        box-shadow: none;
      }
    }

    @media (max-width: 768px) {
      .export-container {
        padding: 30px 20px;
      }
      .export-header {
        flex-direction: column;
        gap: 20px;
      }
      .export-title {
        text-align: left;
      }
      .export-actions {
        flex-direction: column;
      }
      .export-actions button {
        width: 100%;
        justify-content: center;
      }
    }
  `]
})
export class DataExportComponent implements OnInit {
  exportDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  exportTimestamp = new Date().toISOString();
  exportId = 'EXP' + Date.now();
  
  profileData: any = {};
  activityData: any = {};
  orders: any[] = [];
  wishlist: any[] = [];

  constructor(private router: Router) {}

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    const userData = JSON.parse(localStorage.getItem('userData') || '{}');
    this.profileData = {
      fullName: localStorage.getItem('userName') || 'Not provided',
      email: localStorage.getItem('userEmail') || 'Not provided',
      phone: userData.phone || 'Not provided',
      dateOfBirth: userData.dateOfBirth || 'Not provided',
      address: userData.address || 'Not provided'
    };

    this.orders = JSON.parse(localStorage.getItem('orders') || '[]');
    this.wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');

    this.activityData = {
      totalOrders: this.orders.length,
      wishlistItems: this.wishlist.length,
      cartItems: cart.length,
      memberSince: new Date(localStorage.getItem('userCreatedDate') || new Date()).toLocaleDateString(),
      lastLogin: this.formatDate(localStorage.getItem('lastLoginTime') || new Date().toISOString())
    };
  }

  formatDate(date: string): string {
    return new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  printExport() {
    window.print();
  }

  downloadPDF() {
    window.print();
  }

  goBack() {
    this.router.navigate(['/profile']);
  }
}
