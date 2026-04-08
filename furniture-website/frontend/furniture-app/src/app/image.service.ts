import { Injectable } from '@angular/core';

const BACKEND_URL = 'http://localhost:5000';

@Injectable({ providedIn: 'root' })
export class ImageService {

  /**
   * Single source of truth for resolving a product image URL.
   * Priority: featuredImage → image → imageUrl → first media image
   * Relative paths are prefixed with the backend URL.
   * Backend-hosted images get a cache-bust ?v= param using updatedAt.
   */
  resolve(product: any): string {
    if (!product) return 'assets/placeholder.png';

    let url =
      product.featuredImage ||
      product.image ||
      product.imageUrl ||
      '';

    if (!url && Array.isArray(product.media)) {
      const img = product.media.find((m: any) => m.type === 'image' && m.url);
      url = img ? img.url : '';
    }

    if (!url) return 'assets/placeholder.png';

    // Fix relative paths (e.g. "uploads/file.jpg" → "http://localhost:5000/uploads/file.jpg")
    if (!url.startsWith('http') && !url.startsWith('data:') && !url.startsWith('/assets')) {
      url = `${BACKEND_URL}/${url.replace(/^\//, '')}`;
    }

    // Cache-bust backend-hosted images so stale browser cache never shows old images
    if (url.includes('/uploads/')) {
      const ts = product.updatedAt || product._updatedAt || product.createdAt || '';
      const v  = ts ? new Date(ts).getTime() : '';
      if (v) url += (url.includes('?') ? '&' : '?') + `v=${v}`;
    }

    return url;
  }

  /** Returns all media (images + videos) for a product (used in product detail gallery) */
  resolveAll(product: any): string[] {
    const mediaUrls: string[] = Array.isArray(product?.media)
      ? product.media
          .filter((m: any) => m.url)
          .map((m: any) => this.fixPath(m.url))
      : [];

    if (mediaUrls.length) return mediaUrls;

    const primary = this.resolve(product);
    return primary !== 'assets/placeholder.png' ? [primary] : [];
  }

  private fixPath(url: string): string {
    if (!url) return '';
    if (url.startsWith('http') || url.startsWith('data:')) return url;
    return `${BACKEND_URL}/${url.replace(/^\//, '')}`;
  }
}
