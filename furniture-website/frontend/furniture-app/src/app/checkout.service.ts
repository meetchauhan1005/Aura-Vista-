import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly apiBase = environment.apiUrl;

  constructor(private http: HttpClient) {}

  createOrder(payload: any): Observable<any> {
    return this.http.post(`${this.apiBase}/create-order`, payload);
  }

  verifyPayment(payload: any): Observable<any> {
    return this.http.post(`${this.apiBase}/verify-payment`, payload);
  }
}
