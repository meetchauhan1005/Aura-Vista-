import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

function isAdminTokenValid(): boolean {
  const token = localStorage.getItem('adminToken');
  if (!token) return false;
  try {
    // Decode JWT payload (base64) — no library needed
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.role !== 'admin') return false;
    // Check expiry (exp is in seconds)
    if (payload.exp && Date.now() / 1000 > payload.exp) {
      localStorage.removeItem('adminToken');
      localStorage.removeItem('adminUser');
      return false;
    }
    return true;
  } catch {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');
    return false;
  }
}

export const adminGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  if (isAdminTokenValid()) return true;
  router.navigate(['/admin/login'], { queryParams: { returnUrl: state.url } });
  return false;
};

export { isAdminTokenValid };
