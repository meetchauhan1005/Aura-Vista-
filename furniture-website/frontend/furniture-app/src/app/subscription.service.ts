import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../environments/environment';
import { PremiumViewService } from './premium-view.service';

@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private apiUrl = environment.apiUrl;
  private premiumSubject = new BehaviorSubject<boolean>(
    localStorage.getItem('isPremiumUser') === 'true'
  );
  public isPremium$ = this.premiumSubject.asObservable();

  constructor(private http: HttpClient, private pvService: PremiumViewService) {}

  getPlans(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/subscription/plans`);
  }

  createOrder(userId: string, planType: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/subscription/create-order`, { userId, planType });
  }

  verifyPayment(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/subscription/verify-payment`, payload);
  }

  getStatus(userId: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/subscription/status/${userId}`).pipe(
      tap((res: any) => {
        this.premiumSubject.next(res.isPremium);
        localStorage.setItem('isPremiumUser', res.isPremium ? 'true' : 'false');
        // Restore preferred mode from DB — works across devices and after re-login.
        // If DB has no preferredMode yet (older records), pass 'standard' so
        // restoreFromDB falls back to localStorage automatically.
        const mode: 'standard' | 'premium' = res.preferredMode || 'standard';
        this.pvService.restoreFromDB(mode, res.isPremium);
      })
    );
  }

  cancelSubscription(userId: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/subscription/cancel`, { userId }).pipe(
      tap(() => {
        this.premiumSubject.next(false);
        localStorage.setItem('isPremiumUser', 'false');
      })
    );
  }

  setPremiumState(val: boolean) {
    this.premiumSubject.next(val);
    localStorage.setItem('isPremiumUser', val ? 'true' : 'false');
  }
}
