import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-auth-callback',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:Arial,sans-serif">
      <div style="text-align:center">
        <div *ngIf="!error">
          <div style="width:48px;height:48px;border:4px solid #8B5E3C;border-top-color:transparent;border-radius:50%;animation:spin 0.8s linear infinite;margin:0 auto 16px"></div>
          <p style="color:#555">Completing sign-in…</p>
        </div>
        <div *ngIf="error" style="color:#c0392b">
          <p>{{ error }}</p>
          <p style="font-size:13px">You can close this window.</p>
        </div>
      </div>
    </div>
    <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
  `
})
export class AuthCallbackComponent implements OnInit {
  error = '';

  ngOnInit() {
    // Google returns the token in the URL hash for implicit flow
    const hash = window.location.hash.substring(1);
    const params = new URLSearchParams(hash);

    const accessToken = params.get('access_token');
    const state = params.get('state');
    const storedState = localStorage.getItem('oauth_state');  // shared with opener

    if (!accessToken) {
      this.error = 'No access token received.';
      return;
    }

    if (state !== storedState) {
      this.error = 'State mismatch — possible CSRF attempt.';
      return;
    }

    localStorage.removeItem('oauth_state');

    // Fetch real user info from Google
    fetch(`https://www.googleapis.com/oauth2/v3/userinfo`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    })
      .then(r => r.json())
      .then(async profile => {
        const mode = localStorage.getItem('oauth_mode') || 'login';
        localStorage.removeItem('oauth_mode');

        // Check if this Google account is registered
        const checkRes = await fetch(`http://localhost:5000/api/check-google-user?email=${encodeURIComponent(profile.email)}`);
        const { exists } = await checkRes.json();

        const user = { sub: profile.sub, email: profile.email, name: profile.name, picture: profile.picture };

        if (mode === 'signup') {
          if (exists) {
            // Already registered — just log them in
            window.opener?.postMessage({ type: 'GOOGLE_ALREADY_REGISTERED', user }, window.location.origin);
          } else {
            // New Google signup — create account then log in
            await fetch(`http://localhost:5000/api/profile/${profile.sub}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fullname: profile.name, email: profile.email, profileImage: profile.picture })
            });
            window.opener?.postMessage({ type: 'GOOGLE_AUTH_SUCCESS', user }, window.location.origin);
          }
        } else {
          // Login mode
          if (!exists) {
            window.opener?.postMessage({ type: 'GOOGLE_NOT_REGISTERED' }, window.location.origin);
          } else {
            window.opener?.postMessage({ type: 'GOOGLE_AUTH_SUCCESS', user }, window.location.origin);
          }
        }

        window.close();
      })
      .catch(() => {
        this.error = 'Failed to fetch user info. Please try again.';
      });
  }
}
