import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FeatureFlagsService } from './feature-flags.service';
import { map, switchMap } from 'rxjs/operators';

export function featureFlagGuard(flagKey: string): CanActivateFn {
  return () => {
    const svc = inject(FeatureFlagsService);
    const router = inject(Router);
    return svc.load().pipe(
      map(flags => {
        if (flags[flagKey] === false) {
          router.navigate(['/']);
          return false;
        }
        return true;
      })
    );
  };
}
