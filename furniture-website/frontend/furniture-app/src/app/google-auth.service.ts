import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { SubscriptionService } from './subscription.service';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class GoogleAuthService {

  private readonly CLIENT_ID = '205057724775-srq2o4t5pmc2iptoalq2ijm0dffnsgio.apps.googleusercontent.com';
  private readonly REDIRECT_URI = `${window.location.origin}/auth/callback`;

  constructor(private router: Router, private authService: AuthService, private subService: SubscriptionService) {}

  signInWithGoogle(mode: 'login' | 'signup' = 'login'): void {
    const state = crypto.randomUUID();
    localStorage.setItem('oauth_state', state);   // localStorage is shared with popup
    localStorage.setItem('oauth_mode', mode);

    const params = new URLSearchParams({
      client_id: this.CLIENT_ID,
      redirect_uri: this.REDIRECT_URI,
      response_type: 'token',   // implicit flow — no backend secret needed
      scope: 'openid email profile',
      state,
      prompt: 'select_account'
    });

    const popup = window.open(
      `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
      'google-signin',
      'width=500,height=600,left=200,top=100'
    );

    if (!popup) {
      console.warn('Popup blocked. Please allow popups for Google Sign-In.');
      return;
    }

    // Listen for the token posted back from auth-callback
    const handler = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === 'GOOGLE_NOT_REGISTERED') {
        window.removeEventListener('message', handler);
        this.router.navigate(['/login'], {
          queryParams: { error: 'No account found for this Google email. Please sign up first.' }
        });
        return;
      }

      if (event.data?.type === 'GOOGLE_ALREADY_REGISTERED') {
        window.removeEventListener('message', handler);
        // Already has an account — just log them in
        this.handleAuthSuccess(event.data.user);
        return;
      }

      if (event.data?.type !== 'GOOGLE_AUTH_SUCCESS') return;
      window.removeEventListener('message', handler);
      this.handleAuthSuccess(event.data.user);
    };

    window.addEventListener('message', handler);
  }

  async handleAuthSuccess(user: { email: string; name: string; picture: string; sub: string }): Promise<void> {
    // Check if this user has 2FA enabled before granting access
    const deviceId: string = localStorage.getItem('deviceId') ??
      (() => {
        const id: string = (crypto as any).randomUUID
          ? (crypto as any).randomUUID()
          : Math.random().toString(36).slice(2) + Date.now();
        localStorage.setItem('deviceId', id);
        return id;
      })();

    try {
      const twoFARes = await fetch(`${environment.apiUrl}/login/check-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, deviceId })
      });
      const twoFAData = await twoFARes.json();

      if (twoFAData.requires2FA) {
        // Store Google user data temporarily, redirect to login with 2FA state
        sessionStorage.setItem('google_pending_2fa', JSON.stringify({
          user,
          userId: String(twoFAData.userId),
          maskedEmail: twoFAData.maskedEmail,
          isNewDevice: twoFAData.isNewDevice || false
        }));
        this.router.navigate(['/login'], { queryParams: { google2fa: '1' } });
        return;
      }
    } catch {
      // If check fails, proceed without 2FA (fail open for Google users)
    }

    await this.completeGoogleLogin(user);
  }

  async completeGoogleLogin(user: { email: string; name: string; picture: string; sub: string }): Promise<void> {
    // 1. Fetch real MongoDB _id + profile BEFORE touching localStorage
    let resolvedUserId = user.sub;
    let finalImage = user.picture;
    let phone = '', dob = '', address = '';

    try {
      const res = await fetch(`${environment.apiUrl}/profile/${user.sub}`);
      if (res.ok) {
        const dbUser = await res.json();
        resolvedUserId = dbUser._id || dbUser.id || user.sub;
        finalImage     = dbUser.profileImage?.trim() || user.picture;
        phone          = dbUser.phoneno || '';
        dob            = dbUser.dateOfBirth ? dbUser.dateOfBirth.split('T')[0] : '';
        address        = dbUser.address || '';
      }
    } catch { /* use Google defaults */ }

    // 2. Preserve keys that must survive the clear
    const darkMode = localStorage.getItem('darkMode');
    const deviceId = localStorage.getItem('deviceId');

    // 3. Clear old session data
    localStorage.clear();
    sessionStorage.removeItem('userProfileImage');

    // 4. Restore preserved keys
    if (darkMode) localStorage.setItem('darkMode', darkMode);
    if (deviceId) localStorage.setItem('deviceId', deviceId);

    // 5. Write ALL auth data atomically before any navigation
    localStorage.setItem('authToken',       `google-${user.sub}`);
    localStorage.setItem('isLoggedIn',      'true');
    localStorage.setItem('userId',          resolvedUserId);
    localStorage.setItem('userEmail',       user.email);
    localStorage.setItem('userName',        user.name);
    localStorage.setItem('userProfileImage',finalImage);
    localStorage.setItem('authMethod',      'google');
    localStorage.setItem('lastLoginTime',   new Date().toISOString());
    localStorage.setItem('userPhone',       phone);
    localStorage.setItem('userDateOfBirth', dob);
    localStorage.setItem('userAddress',     address);
    localStorage.setItem('userData', JSON.stringify({
      id: resolvedUserId, email: user.email, fullname: user.name, profileImage: finalImage
    }));

    // 6. Update BehaviorSubject so navbar reflects login immediately
    this.authService.setCurrentUser({
      id: resolvedUserId, email: user.email, fullname: user.name, profileImage: finalImage
    });

    // 7. Navigate — guard will now see a valid token in localStorage
    this.router.navigate(['/']);

    // 8. Background: subscription status
    this.subService.getStatus(resolvedUserId).subscribe({ error: () => {} });
  }

  signOut(): void {
    localStorage.clear();
    this.router.navigate(['/login']);
  }
}
