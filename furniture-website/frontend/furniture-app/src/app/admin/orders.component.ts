import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { AdminService } from './admin.service';
import { AdminCacheService } from './admin-cache.service';
import { ImageService } from '../image.service';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './orders.component.html',
  styleUrls: ['./products.component.css']
})
export class AdminOrdersComponent implements OnInit {
  orders: any[] = [];
  filtered: any[] = [];
  search = '';
  statusFilter = '';
  loading = true;
  toast = '';
  toastType = 'success';
  selectedOrder: any = null;
  editingOrder = false;
  editForm: any = {};
  viewMode: 'all' | 'pending' | 'completed' | 'returns' = 'all';
  returnStatuses = ['requested', 'approved', 'rejected', 'completed'];
  returnStatusFilter = '';

  statuses = ['pending','processing','shipped','delivered','completed','cancelled'];
  gridView = false;
  isRefunding: Record<string, boolean> = {};
  refundAmounts: Record<string, number> = {};

  constructor(private svc: AdminService, private route: ActivatedRoute, private cdr: ChangeDetectorRef, private imageService: ImageService, private cache: AdminCacheService) {}

  ngOnInit() {
    this.route.url.subscribe(segments => {
      const last = segments[segments.length - 1]?.path;
      if (last === 'pending') { this.viewMode = 'pending'; this.statusFilter = 'pending'; }
      else if (last === 'completed') { this.viewMode = 'completed'; this.statusFilter = 'completed'; }
      else if (last === 'returns') { this.viewMode = 'returns'; this.statusFilter = ''; }
      else { this.viewMode = 'all'; this.statusFilter = ''; }
      this.load();
    });
  }

  load() {
    this.loading = true;
    this.cache.get('orders', this.svc.getOrders()).subscribe({
      next: (o: any[]) => { this.orders = o; this.applyFilter(); this.loading = false; this.cdr.detectChanges(); },
      error: (err) => { console.error('Orders load error:', err); this.loading = false; this.showToast('Failed to load orders. Is the backend running?', 'error'); this.cdr.detectChanges(); }
    });
  }

  applyFilter() {
    let r = [...this.orders];
    if (this.viewMode === 'returns') {
      // Only orders that have at least one return entry matching the return status filter
      r = r.filter(o => (o.returns?.length > 0));
      if (this.returnStatusFilter) {
        r = r.filter(o => o.returns?.some((ret: any) => ret.status === this.returnStatusFilter));
      }
    }
    if (this.search) r = r.filter(o =>
      o.orderId?.toLowerCase().includes(this.search.toLowerCase()) ||
      o.customerName?.toLowerCase().includes(this.search.toLowerCase())
    );
    if (this.statusFilter) r = r.filter(o => o.status === this.statusFilter);
    this.filtered = r;
  }

  updateStatus(order: any, newStatus: string) {
    const prevStatus = order._prevStatus ?? order.status;
    if (prevStatus === newStatus) return;
    const id = order._id || order.orderId;
    // Optimistically update so UI reflects change immediately
    order.status = newStatus;
    order._prevStatus = newStatus;
    this.svc.updateOrderStatus(id, newStatus).subscribe({
      next: () => {
        order.status = newStatus;
        order._prevStatus = newStatus;
        const master = this.orders.find(o => (o._id && o._id === order._id) || o.orderId === order.orderId);
        if (master) { master.status = newStatus; master._prevStatus = newStatus; }
        this.cache.invalidate('orders');
        this.applyFilter();
        this.showToast('Status updated!');
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('updateStatus error:', err);
        // Revert on failure
        order.status = prevStatus;
        order._prevStatus = prevStatus;
        this.showToast('Error updating status: ' + (err?.error?.message || err?.message || 'Server error'), 'error');
        this.cdr.detectChanges();
      }
    });
  }

  viewOrder(o: any) { this.selectedOrder = o; this.editingOrder = false; this.cdr.detectChanges(); }
  closeOrder() { this.selectedOrder = null; this.editingOrder = false; this.cdr.detectChanges(); }
  startEdit() { this.editForm = { status: this.selectedOrder.status, shippingAddress: this.selectedOrder.shippingAddress, customerPhone: this.selectedOrder.customerPhone }; this.editingOrder = true; this.cdr.detectChanges(); }
  cancelEdit() { this.editingOrder = false; this.cdr.detectChanges(); }
  saveEdit() {
    // Always prefer orderId — backend finds by orderId reliably
    const id = this.selectedOrder.orderId || this.selectedOrder._id;
    const extra = { shippingAddress: this.editForm.shippingAddress, customerPhone: this.editForm.customerPhone };
    this.svc.updateOrderStatus(id, this.editForm.status, extra).subscribe({
      next: (updated: any) => {
        const newStatus = updated?.status || this.editForm.status;
        this.selectedOrder.status = newStatus;
        this.selectedOrder._prevStatus = newStatus;
        this.selectedOrder.shippingAddress = updated?.shippingAddress ?? this.editForm.shippingAddress;
        this.selectedOrder.customerPhone = updated?.customerPhone ?? this.editForm.customerPhone;
        const o = this.orders.find(x => x.orderId === this.selectedOrder.orderId);
        if (o) {
          o.status = newStatus;
          o._prevStatus = newStatus;
          o.shippingAddress = this.selectedOrder.shippingAddress;
          o.customerPhone = this.selectedOrder.customerPhone;
        }
        this.applyFilter();
        this.cache.invalidate('orders');
        this.editingOrder = false;
        this.showToast('Order updated!');
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('saveEdit error:', err);
        this.showToast('Error updating order: ' + (err?.error?.message || err?.message || 'Server error'), 'error');
      }
    });
  }

  statusClass(s: string): string {
    const m: Record<string,string> = { pending:'badge-warn', processing:'badge-info', shipped:'badge-blue', delivered:'badge-success', completed:'badge-success', cancelled:'badge-danger' };
    return m[s] || 'badge-info';
  }

  returnStatusClass(s: string): string {
    const m: Record<string,string> = { requested:'badge-warn', approved:'badge-success', rejected:'badge-danger', completed:'badge-info' };
    return m[s] || 'badge-info';
  }

  getReturnItemName(order: any, itemId: string): string {
    const item = order.items?.find((i: any) => i._id === itemId || i.productId === itemId);
    return item?.name || 'Unknown Item';
  }

  approveReturn(orderId: string, returnId: string) {
    this.svc.approveReturn(returnId).subscribe({
      next: () => { this.showToast('Return approved'); this.load(); },
      error: () => this.showToast('Error approving return', 'error')
    });
  }

  rejectReturn(orderId: string, returnId: string) {
    this.svc.rejectReturn(returnId).subscribe({
      next: () => { this.showToast('Return rejected'); this.load(); },
      error: () => this.showToast('Error rejecting return', 'error')
    });
  }

  approveReturnInline(returnId: string) {
    this.svc.approveReturn(returnId).subscribe({
      next: () => {
        const ret = this.selectedOrder?.returns?.find((r: any) => r.returnId === returnId);
        if (ret) { ret.status = 'approved'; ret.approvedDate = new Date().toISOString(); }
        const master = this.orders.find(o => o.orderId === this.selectedOrder?.orderId);
        if (master) master.returns = this.selectedOrder.returns;
        this.showToast('Return approved');
        this.cdr.detectChanges();
      },
      error: () => this.showToast('Error approving return', 'error')
    });
  }

  rejectReturnInline(returnId: string) {
    this.svc.rejectReturn(returnId).subscribe({
      next: () => {
        const ret = this.selectedOrder?.returns?.find((r: any) => r.returnId === returnId);
        if (ret) ret.status = 'rejected';
        const master = this.orders.find(o => o.orderId === this.selectedOrder?.orderId);
        if (master) master.returns = this.selectedOrder.returns;
        this.showToast('Return rejected');
        this.cdr.detectChanges();
      },
      error: () => this.showToast('Error rejecting return', 'error')
    });
  }

  processRefund(returnId: string) {
    if (this.isRefunding[returnId]) return;
    this.isRefunding[returnId] = true;
    const amount = this.refundAmounts[returnId] || undefined;
    this.svc.processRefund(returnId, amount).subscribe({
      next: (res: any) => {
        const ret = this.selectedOrder?.returns?.find((r: any) => r.returnId === returnId);
        if (ret) {
          ret.status = 'completed';
          ret.refundId = res.refundId;
          ret.refundAmount = res.refundAmount;
          ret.refundDate = new Date().toISOString();
          ret.completedDate = new Date().toISOString();
        }
        // Update order status in both selectedOrder and master list
        if (this.selectedOrder) this.selectedOrder.status = 'completed';
        const master = this.orders.find(o => o.orderId === this.selectedOrder?.orderId);
        if (master) {
          master.status = 'completed';
          master._prevStatus = 'completed';
          master.returns = this.selectedOrder.returns;
        }
        this.applyFilter();
        this.isRefunding[returnId] = false;
        const mode = res.refundMode === 'razorpay' ? 'via Razorpay' : '(manual)';
        this.showToast(`Refund of ₹${res.refundAmount?.toLocaleString('en-IN')} processed ${mode}`);
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isRefunding[returnId] = false;
        this.showToast('Refund failed: ' + (err?.error?.message || 'Server error'), 'error');
        this.cdr.detectChanges();
      }
    });
  }

  formatPaymentMethod(method: string): string {
    const map: Record<string, string> = {
      card: 'Card', credit_card: 'Card', upi: 'UPI',
      netbanking: 'Net Banking', wallet: 'Wallet',
      emi: 'EMI', cod: 'Cash on Delivery'
    };
    return map[method] || method?.toUpperCase() || 'COD';
  }

  showToast(msg: string, type = 'success') {
    this.toast = msg; this.toastType = type;
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = ''; this.cdr.detectChanges(); }, 3000);
  }

  getItemImage(order: any, itemId?: string): string {
    const items: any[] = order.items || [];
    const target = itemId
      ? items.find((i: any) => String(i._id) === itemId || String(i.productId) === itemId) || items[0]
      : items[0];
    return target ? this.imageService.resolve(target) : 'assets/placeholder.png';
  }

  get totalReturnCount(): number {
    // Count individual return entries (all statuses) across filtered orders
    return this.filtered.reduce((sum, o) => sum + (o.returns?.length || 0), 0);
  }

  get pendingReturnCount(): number {
    // Count only 'requested' returns across ALL orders (for the badge/subtitle)
    return this.orders.reduce((sum, o) =>
      sum + (o.returns?.filter((r: any) => r.status === 'requested').length || 0), 0);
  }

  get pageTitle(): string {
    const t: Record<string,string> = { all:'All Orders', pending:'Pending Orders', completed:'Completed Orders', returns:'Returns' };
    return t[this.viewMode] || 'Orders';
  }
}
