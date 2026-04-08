import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { AuthService } from './auth.service';
import { environment } from '../environments/environment';

declare var jsPDF: any;

@Component({
  selector: 'app-invoice',
  standalone: true,
  imports: [CommonModule, HttpClientModule],
  templateUrl: './invoice.component.html',
  styleUrls: ['./invoice.component.css']
})
export class InvoiceComponent implements OnInit {
  orderId: string = '';
  invoiceData: any = null;
  loading = true;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.orderId = this.route.snapshot.params['orderId'] || 'ORD001';
    this.loadInvoiceData();
    this.loadJsPDF();
  }

  loadJsPDF() {
    if (typeof jsPDF === 'undefined') {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      document.head.appendChild(script);
    }
  }

  loadInvoiceData() {
    const orders = JSON.parse(localStorage.getItem('orders') || '[]');
    const order = orders.find((o: any) => o.orderId === this.orderId);
    const userId = this.authService.getCurrentUser()?.id;

    const buildInvoice = (order: any, dbUser?: any) => {
      this.loading = false;
      const subtotal = order.total || order.items.reduce((sum: number, item: any) => sum + (item.price * item.quantity), 0);
      const totalTax = Math.round(subtotal * 0.18);
      const cgst = Math.round(totalTax / 2);
      const sgst = Math.round(totalTax / 2);

      const shippingAddr = typeof order.shippingAddress === 'string'
        ? order.shippingAddress
        : (order.shippingAddress?.street || '');
      const shippingCity = typeof order.shippingAddress === 'object'
        ? (order.shippingAddress?.city || '')
        : '';

      this.invoiceData = {
        invoiceNumber: `INV-${this.orderId}-${Date.now()}`,
        orderNumber: this.orderId,
        invoiceDate: order.orderDate || new Date().toISOString(),
        dueDate: order.orderDate || new Date().toISOString(),
        company: {
          name: 'Aura Vista Furniture',
          address: '123 Furniture Street, Design District',
          city: 'Mumbai, Maharashtra 400001',
          phone: '+91 98765 43210',
          email: 'orders@auravistafurniture.com',
          gst: 'GST123456789',
          website: 'www.auravistafurniture.com'
        },
        customer: {
          name: dbUser?.fullname || order.customerName || 'Customer',
          email: dbUser?.email || order.customerEmail || '',
          phone: dbUser?.phoneno || order.customerPhone || order.phone || '',
          address: dbUser?.address || shippingAddr || '',
          city: shippingCity
        },
        items: order.items.map((item: any) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unitPrice: item.price,
          total: item.price * item.quantity,
          hsn: '9401'
        })),
        subtotal,
        discount: 0,
        shippingCharges: 0,
        cgst,
        sgst,
        igst: 0,
        totalTax,
        grandTotal: subtotal + totalTax,
        paymentMethod: order.paymentMethod || 'Online Payment',
        paymentStatus: order.paymentStatus || 'Paid',
        transactionId: order.transactionId || order.paymentId || order.razorpayPaymentId || 'TXN' + Date.now()
      };
    };

    const fetchUserAndBuild = (ord: any) => {
      if (userId) {
        this.http.get(`${environment.apiUrl}/profile/${userId}`).subscribe({
          next: (dbUser: any) => { buildInvoice(ord, dbUser); this.cdr.detectChanges(); },
          error: () => { buildInvoice(ord); this.cdr.detectChanges(); }
        });
      } else {
        buildInvoice(ord);
        this.cdr.detectChanges();
      }
    };

    if (order) {
      fetchUserAndBuild(order);
    } else {
      // Order not in localStorage — fetch from backend
      const lookupId = userId || this.authService.getCurrentUser()?.email || '';
      if (lookupId) {
        this.http.get<any[]>(`${environment.apiUrl}/orders/${encodeURIComponent(lookupId)}`).subscribe({
          next: (orders: any[]) => {
            const backendOrder = orders.find((o: any) => o.orderId === this.orderId);
            if (backendOrder) {
              fetchUserAndBuild(backendOrder);
            } else {
              this.loading = false;
              this.cdr.detectChanges();
            }
          },
          error: () => { this.loading = false; this.cdr.detectChanges(); }
        });
      } else {
        this.loading = false;
        this.cdr.detectChanges();
      }
    }
  }

  downloadPDF() {
    const d = this.invoiceData;
    const fmt = (n: number) => '\u20B9' + n.toLocaleString('en-IN');
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html><html><head>
        <meta charset="utf-8">
        <title>Invoice — ${d.orderNumber}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;600&family=DM+Sans:wght@400;600;700&display=swap');
          *{box-sizing:border-box;margin:0;padding:0}
          body{font-family:'DM Sans',Arial,sans-serif;background:#F7F2EA;padding:2rem}
          .wrap{max-width:820px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.12)}
          .hdr{display:flex;justify-content:space-between;align-items:flex-start;gap:2rem;padding:2rem 2.5rem;background:#1A1208;border-bottom:3px solid #C9A84C}
          .hdr-l p{font-size:.75rem;color:rgba(255,255,255,.5);margin:2px 0;line-height:1.6}
          .hdr-r{text-align:right}
          .inv-title{font-family:'Cormorant Garamond',Georgia,serif;font-size:2.6rem;font-weight:300;letter-spacing:.15em;color:#C9A84C;margin-bottom:1rem}
          .hdr-r p{font-size:.8rem;color:rgba(255,255,255,.65);margin:4px 0}
          .hdr-r strong{color:rgba(255,255,255,.4);margin-right:.3rem}
          .badge{display:inline-block;background:#DCFCE7;color:#166534;padding:.15rem .6rem;border-radius:999px;font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
          .cust{display:flex;gap:2rem;padding:1.75rem 2.5rem;background:#FDFAF6;border-bottom:1px solid #F0E8DC}
          .cust-col{flex:1}
          .cust-col h3{font-size:.68rem;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#8B5E3C;margin-bottom:.75rem;padding-bottom:.4rem;border-bottom:1.5px solid #DDD0BC}
          .cust-col p{font-size:.8rem;color:#5C4A35;margin:3px 0;line-height:1.6}
          .cust-col p strong{color:#1A1208;font-weight:600}
          .txn{font-size:.72rem;color:#9C8B78;word-break:break-all}
          table{width:100%;border-collapse:collapse;margin:1.5rem 2.5rem 0;width:calc(100% - 5rem)}
          thead tr{background:#1A1208}
          th{padding:.75rem 1rem;text-align:left;font-size:.68rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.6)}
          th:last-child,td:last-child{text-align:right}
          td{padding:.85rem 1rem;border-bottom:1px solid #F0E8DC;font-size:.82rem;color:#2E2015}
          td strong{display:block;font-size:.85rem;font-weight:600;color:#1A1208}
          td small{font-size:.7rem;color:#9C8B78;text-transform:uppercase;letter-spacing:.05em}
          .price{font-family:'Cormorant Garamond',Georgia,serif;font-size:.95rem;font-weight:600}
          .totals{padding:1.25rem 2.5rem 1.75rem;background:#FDFAF6;border-top:1px solid #F0E8DC}
          .t-row{display:flex;justify-content:space-between;padding:.45rem 0;border-bottom:1px solid #F0E8DC;font-size:.82rem;color:#5C4A35}
          .t-row span:last-child{font-weight:600;color:#1A1208}
          .t-grand{background:#1A1208;color:#fff;padding:.8rem 1.25rem;border-radius:8px;margin-top:.6rem;border-bottom:none!important}
          .t-grand span{font-size:.75rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.5)}
          .t-grand span:last-child{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.3rem;font-weight:600;color:#C9A84C}
          .footer{display:flex;justify-content:space-between;gap:2rem;padding:1.5rem 2.5rem;border-top:1px solid #F0E8DC}
          .terms h4{font-size:.68rem;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:#8B5E3C;margin-bottom:.6rem}
          .terms li{font-size:.72rem;color:#9C8B78;margin-bottom:.25rem;list-style:none;padding-left:.75rem;position:relative}
          .terms li::before{content:'—';position:absolute;left:0;color:#8B5E3C;font-size:.6rem}
          .sig{text-align:center;min-width:160px}
          .sig p{font-size:.7rem;color:#9C8B78;margin:3px 0}
          .sig-line{height:44px;border-bottom:1.5px solid #DDD0BC;margin:.6rem 0 .4rem}
          .strip{padding:.75rem 2.5rem;background:#1A1208;display:flex;align-items:center;justify-content:center;gap:.5rem}
          .strip span{font-size:.7rem;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.35)}
          .dot{width:4px;height:4px;border-radius:50%;background:#C9A84C;display:inline-block}
        </style>
      </head><body>
        <div class="wrap">
          <div class="hdr">
            <div class="hdr-l">
              <div style="font-family:'Cormorant Garamond',Georgia,serif;font-size:1.4rem;font-weight:400;color:#C9A84C;letter-spacing:.08em;margin-bottom:.75rem">AURA VISTA</div>
              <p>${d.company.address}</p>
              <p>${d.company.city}</p>
              <p>${d.company.phone} · ${d.company.email}</p>
              <p>GSTIN: ${d.company.gst}</p>
            </div>
            <div class="hdr-r">
              <div class="inv-title">INVOICE</div>
              <p><strong>Invoice #</strong>${d.invoiceNumber}</p>
              <p><strong>Order #</strong>${d.orderNumber}</p>
              <p><strong>Date</strong>${new Date(d.invoiceDate).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</p>
              <p><strong>Status</strong><span class="badge">${d.paymentStatus}</span></p>
            </div>
          </div>
          <div class="cust">
            <div class="cust-col">
              <h3>Bill To</h3>
              <p><strong>${d.customer.name}</strong></p>
              <p>${d.customer.address}</p>
              <p>${d.customer.city}</p>
              <p>${d.customer.phone}</p>
              <p>${d.customer.email}</p>
            </div>
            <div class="cust-col">
              <h3>Payment Details</h3>
              <p><strong>Method:</strong> ${d.paymentMethod}</p>
              <p><strong>Status:</strong> <span class="badge">${d.paymentStatus}</span></p>
              <p><strong>Transaction ID:</strong></p>
              <p class="txn">${d.transactionId}</p>
            </div>
          </div>
          <table>
            <thead><tr>
              <th>#</th><th>Item Description</th><th>HSN</th><th>Qty</th><th>Unit Price</th><th>Total</th>
            </tr></thead>
            <tbody>
              ${d.items.map((item: any, i: number) => `
              <tr>
                <td>${i+1}</td>
                <td><strong>${item.name}</strong><small>${item.category}</small></td>
                <td>${item.hsn}</td>
                <td>${item.quantity}</td>
                <td class="price">${fmt(item.unitPrice)}</td>
                <td class="price">${fmt(item.total)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
          <div class="totals">
            <div style="max-width:300px;margin-left:auto">
              <div class="t-row"><span>Subtotal</span><span>${fmt(d.subtotal)}</span></div>
              ${d.discount>0?`<div class="t-row"><span>Discount</span><span>−${fmt(d.discount)}</span></div>`:''}
              ${d.shippingCharges>0?`<div class="t-row"><span>Shipping</span><span>${fmt(d.shippingCharges)}</span></div>`:''}
              ${d.cgst>0?`<div class="t-row"><span>CGST (9%)</span><span>${fmt(d.cgst)}</span></div>`:''}
              ${d.sgst>0?`<div class="t-row"><span>SGST (9%)</span><span>${fmt(d.sgst)}</span></div>`:''}
              ${d.igst>0?`<div class="t-row"><span>IGST (18%)</span><span>${fmt(d.igst)}</span></div>`:''}
              <div class="t-row t-grand"><span>Grand Total</span><span>${fmt(d.grandTotal)}</span></div>
            </div>
          </div>
          <div class="footer">
            <div class="terms">
              <h4>Terms &amp; Conditions</h4>
              <ul>
                <li>Payment is due within 30 days of invoice date</li>
                <li>All items are subject to availability</li>
                <li>Delivery charges may apply for remote locations</li>
                <li>Returns accepted within 30 days with original packaging</li>
              </ul>
            </div>
            <div class="sig">
              <p>Authorized Signature</p>
              <div class="sig-line"></div>
              <p><strong style="font-family:'Cormorant Garamond',Georgia,serif;font-size:.9rem;color:#1A1208">${d.company.name}</strong></p>
            </div>
          </div>
          <div class="strip">
            <span>Thank you for shopping with us</span>
            <span class="dot"></span>
            <span>Aura Vista Furniture</span>
            <span class="dot"></span>
            <span>www.auravistafurniture.com</span>
          </div>
        </div>
      </body></html>
    `);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 500);
  }

  goBack() {
    this.router.navigate(['/my-orders']);
  }
}