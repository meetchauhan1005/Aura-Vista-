import { Injectable, inject } from '@angular/core';
import { Auth, GoogleAuthProvider, signInWithPopup, signOut, user, User } from '@angular/fire/auth';
import { Observable } from 'rxjs';
import { Router } from '@angular/router';

@Injectable({
  providedIn: 'root'
})
export class FirebaseAuthService {
  private auth: Auth = inject(Auth);
  private router = inject(Router);
  
  // Real-time user stream: Emits null if logged out, or User object if logged in
  user$: Observable<User | null> = user(this.auth);

  constructor() {}

  async loginWithGoogle() {
    const provider = new GoogleAuthProvider();
    provider.addScope('email');
    provider.addScope('profile');
    
    try {
      const result = await signInWithPopup(this.auth, provider);
      const u = result.user;

      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('authToken', await u.getIdToken());
      localStorage.setItem('userId', u.uid);
      localStorage.setItem('userEmail', u.email || '');
      localStorage.setItem('userName', u.displayName || '');
      localStorage.setItem('userProfileImage', u.photoURL || '');
      localStorage.setItem('authMethod', 'firebase-google');
      localStorage.setItem('userData', JSON.stringify({
        id: u.uid,
        email: u.email,
        fullname: u.displayName
      }));
      localStorage.setItem('lastLoginTime', new Date().toISOString());

      this.router.navigate(['']);

    } catch (error: any) {
      if (error.code === 'auth/popup-blocked') {
        console.warn('Popup blocked. Please allow popups for Google Sign-In.');
      } else if (error.code !== 'auth/popup-closed-by-user') {
        console.error('Google login error:', error.message);
      }
    }
  }

  async logout() {
    try {
      await signOut(this.auth);
      localStorage.clear();
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Logout Failed:', error);
    }
  }

  isLoggedIn(): boolean {
    return localStorage.getItem('isLoggedIn') === 'true';
  }

  getCurrentUser(): any {
    if (this.isLoggedIn()) {
      return {
        email: localStorage.getItem('userEmail'),
        name: localStorage.getItem('userName'),
        picture: localStorage.getItem('userPicture'),
        authMethod: localStorage.getItem('authMethod')
      };
    }
    return null;
  }
}