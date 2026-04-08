import { HttpInterceptorFn, HttpRequest, HttpHandlerFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { catchError, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  const router      = inject(Router);
  const authService = inject(AuthService);

  const isAdminApi = req.url.includes('/api/admin');
  const token = isAdminApi
    ? localStorage.getItem('adminToken')
    : localStorage.getItem('authToken');

  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) {
        if (isAdminApi) {
          localStorage.removeItem('adminToken');
          localStorage.removeItem('adminUser');
          router.navigate(['/admin/login']);
        } else {
          // Use AuthService so BehaviorSubject is cleared and navbar updates
          authService.clearUser();
          router.navigate(['/login']);
        }
      }
      return throwError(() => err);
    })
  );
};
