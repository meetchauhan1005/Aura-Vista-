import { Injectable, ApplicationRef, ComponentRef, createComponent, EnvironmentInjector } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Component, Input, OnDestroy } from '@angular/core';

/* ── Inline Toast Component ── */
@Component({
  selector: 'app-toast-outlet',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    .toast-stack {
      position: fixed; bottom: 24px; right: 24px;
      z-index: 99999; display: flex; flex-direction: column; gap: 10px;
      pointer-events: none;
    }
    .toast-item {
      display: flex; align-items: center; gap: 10px;
      padding: 12px 16px; border-radius: 12px;
      font-size: 13px; font-weight: 500;
      min-width: 260px; max-width: 380px;
      box-shadow: 0 8px 32px rgba(0,0,0,.18);
      pointer-events: auto;
      animation: toastIn .3s cubic-bezier(.4,0,.2,1) both;
    }
    .toast-item.removing { animation: toastOut .25s ease forwards; }
    @keyframes toastIn  { from { opacity:0; transform:translateX(40px); } to { opacity:1; transform:translateX(0); } }
    @keyframes toastOut { from { opacity:1; transform:translateX(0); } to { opacity:0; transform:translateX(40px); } }
    .t-success { background:#F0FDF4; color:#166534; border:1.5px solid #BBF7D0; }
    .t-error   { background:#FEF2F2; color:#991B1B; border:1.5px solid #FECACA; }
    .t-info    { background:#EFF6FF; color:#1E40AF; border:1.5px solid #BFDBFE; }
    .t-warn    { background:#FFFBEB; color:#92400E; border:1.5px solid #FDE68A; }
    .t-icon { font-size:1rem; flex-shrink:0; }
    .t-msg  { flex:1; line-height:1.4; }
    .t-close {
      margin-left:auto; background:none; border:none;
      cursor:pointer; opacity:.5; color:inherit;
      font-size:14px; padding:2px; flex-shrink:0; line-height:1;
    }
    .t-close:hover { opacity:1; }
  `],
  template: `
    <div class="toast-stack">
      <div *ngFor="let t of toasts" class="toast-item" [ngClass]="'t-' + t.type" [class.removing]="t.removing">
        <span class="t-icon">
          <span *ngIf="t.type==='success'">✓</span>
          <span *ngIf="t.type==='error'">✕</span>
          <span *ngIf="t.type==='info'">ℹ</span>
          <span *ngIf="t.type==='warn'">⚠</span>
        </span>
        <span class="t-msg">{{ t.message }}</span>
        <button class="t-close" (click)="dismiss(t)">✕</button>
      </div>
    </div>
  `
})
export class ToastOutletComponent {
  toasts: Array<{ id: number; message: string; type: string; removing?: boolean }> = [];
  private _id = 0;

  add(message: string, type: string, duration = 4500) {
    const id = ++this._id;
    this.toasts.push({ id, message, type });
    setTimeout(() => this.dismiss({ id, message, type }), duration);
  }

  dismiss(t: { id: number; message: string; type: string; removing?: boolean }) {
    const item = this.toasts.find(x => x.id === t.id);
    if (!item || item.removing) return;
    item.removing = true;
    setTimeout(() => { this.toasts = this.toasts.filter(x => x.id !== t.id); }, 260);
  }
}

/* ── Service ── */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private _ref: ComponentRef<ToastOutletComponent> | null = null;

  constructor(private appRef: ApplicationRef, private injector: EnvironmentInjector) {}

  private get outlet(): ToastOutletComponent {
    if (!this._ref) {
      this._ref = createComponent(ToastOutletComponent, { environmentInjector: this.injector });
      this.appRef.attachView(this._ref.hostView);
      document.body.appendChild(this._ref.location.nativeElement);
    }
    return this._ref.instance;
  }

  showSuccess(message: string)              { this.outlet.add(message, 'success'); }
  showError(message: string)                { this.outlet.add(message, 'error'); }
  showInfo(message: string)                 { this.outlet.add(message, 'info'); }
  showWarn(message: string)                 { this.outlet.add(message, 'warn'); }
  showLoginRequired(feature: string)        { this.outlet.add(`Please login to access ${feature}`, 'info'); }
  show(message: string, type = 'info')      { this.outlet.add(message, type); }
}
