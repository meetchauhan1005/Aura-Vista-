import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PremiumViewService } from './premium-view.service';
import { SubscriptionService } from './subscription.service';

@Injectable({ providedIn: 'root' })
export class LogoutService {
  constructor(
    private router: Router,
    private authService: AuthService,
    private pvService: PremiumViewService,
    private subService: SubscriptionService
  ) {}

  performLogout(redirectPath: string = '/'): void {
    // Clear auth state immediately — navbar updates via BehaviorSubject
    this.authService.clearUser();
    // Reset to guest mode: disable premium view + clear premium subscription state
    this.pvService.disable();
    this.subService.setPremiumState(false);
    // Clear persisted premium state
    localStorage.removeItem('isPremiumUser');
    // Clear cached feature flags so next session fetches fresh
    localStorage.removeItem('featureFlags');

    // Show toast
    this.showToast();

    // Navigate after brief delay so toast is visible
    setTimeout(() => this.router.navigate([redirectPath]), 900);
  }

  private showToast(): void {
    const existing = document.querySelector('.av-logout-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'av-logout-toast';
    toast.innerHTML = `
      <div class="av-logout-toast__icon"><i class="fas fa-sign-out-alt"></i></div>
      <div class="av-logout-toast__text">
        <span class="av-logout-toast__title">Logged Out</span>
        <span class="av-logout-toast__sub">See you next time!</span>
      </div>
      <div class="av-logout-toast__bar"></div>
    `;

    const style = document.createElement('style');
    style.id = 'av-logout-toast-style';
    style.textContent = `
      .av-logout-toast {
        position: fixed; top: 24px; right: 24px; z-index: 99999;
        display: flex; align-items: center; gap: 12px;
        padding: 14px 20px; background: #fff;
        border: 1.5px solid #e2e8f0; border-left: 4px solid #8B5E3C;
        border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.12);
        min-width: 260px; overflow: hidden;
        animation: avToastIn .3s cubic-bezier(.4,0,.2,1);
      }
      .av-logout-toast.hide { animation: avToastOut .3s cubic-bezier(.4,0,.2,1) forwards; }
      .av-logout-toast__icon { font-size: 1.4rem; color: #8B5E3C; flex-shrink: 0; }
      .av-logout-toast__text { display: flex; flex-direction: column; gap: 2px; }
      .av-logout-toast__title { font-size: .95rem; font-weight: 700; color: #1e293b; }
      .av-logout-toast__sub { font-size: .8rem; color: #64748b; }
      .av-logout-toast__bar {
        position: absolute; bottom: 0; left: 0; height: 3px;
        background: #8B5E3C; border-radius: 0 2px 2px 0;
        animation: avToastBar 1.4s linear forwards;
      }
      @keyframes avToastIn  { from{opacity:0;transform:translateX(40px)} to{opacity:1;transform:translateX(0)} }
      @keyframes avToastOut { from{opacity:1;transform:translateX(0)} to{opacity:0;transform:translateX(40px)} }
      @keyframes avToastBar { from{width:100%} to{width:0%} }
    `;

    if (!document.getElementById('av-logout-toast-style')) {
      document.head.appendChild(style);
    }
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('hide');
      setTimeout(() => toast.remove(), 300);
    }, 1500);
  }

  showLoginToast(name: string = ''): void {
    const existing = document.querySelector('.av-login-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'av-login-toast';
    toast.innerHTML = `
      <div class="av-login-toast__icon"><i class="fas fa-check-circle"></i></div>
      <div class="av-login-toast__text">
        <span class="av-login-toast__title">Welcome back${name ? ', ' + name.split(' ')[0] : ''}!</span>
        <span class="av-login-toast__sub">You are now logged in.</span>
      </div>
      <div class="av-login-toast__bar"></div>
    `;

    const style = document.createElement('style');
    style.id = 'av-login-toast-style';
    style.textContent = `
      .av-login-toast {
        position: fixed; top: 24px; right: 24px; z-index: 99999;
        display: flex; align-items: center; gap: 12px;
        padding: 14px 20px; background: #fff;
        border: 1.5px solid #d1fae5; border-left: 4px solid #10B981;
        border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.12);
        min-width: 260px; overflow: hidden;
        animation: avLoginIn .3s cubic-bezier(.4,0,.2,1);
      }
      .av-login-toast.hide { animation: avLoginOut .3s cubic-bezier(.4,0,.2,1) forwards; }
      .av-login-toast__icon { font-size: 1.4rem; color: #10B981; flex-shrink: 0; }
      .av-login-toast__text { display: flex; flex-direction: column; gap: 2px; }
      .av-login-toast__title { font-size: .95rem; font-weight: 700; color: #1e293b; }
      .av-login-toast__sub { font-size: .8rem; color: #64748b; }
      .av-login-toast__bar {
        position: absolute; bottom: 0; left: 0; height: 3px;
        background: #10B981; border-radius: 0 2px 2px 0;
        animation: avLoginBar 1.4s linear forwards;
      }
      @keyframes avLoginIn  { from{opacity:0;transform:translateX(40px)} to{opacity:1;transform:translateX(0)} }
      @keyframes avLoginOut { from{opacity:1;transform:translateX(0)} to{opacity:0;transform:translateX(40px)} }
      @keyframes avLoginBar { from{width:100%} to{width:0%} }
    `;

    if (!document.getElementById('av-login-toast-style')) {
      document.head.appendChild(style);
    }
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('hide');
      setTimeout(() => toast.remove(), 300);
    }, 1500);
  }
}
