import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../environments/environment';

export interface SearchProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  image: string;
  inStock: boolean;
}

export interface SearchResults {
  products: SearchProduct[];
  categories: string[];
  suggestions: string[];
}

const POPULAR_SEARCHES = ['Sofa', 'Bed', 'Dining Table', 'Wardrobe', 'Office Chair', 'Bookshelf', 'Coffee Table', 'Storage Cabinet'];
const MAX_RECENT = 8;
const RECENT_KEY = 'av_recent_searches';

@Injectable({ providedIn: 'root' })
export class SearchService {
  private allProducts: SearchProduct[] = [];
  private loaded = false;

  recentSearches$ = new BehaviorSubject<string[]>(this.loadRecent());
  popularSearches = POPULAR_SEARCHES;

  async ensureLoaded() {
    if (this.loaded) return;
    try {
      const res = await fetch(`${environment.apiUrl}/furniture`);
      if (res.ok) {
        const data = await res.json();
        this.allProducts = data.map((p: any) => ({
          id: p._id || p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          image: p.image,
          inStock: p.inStock !== undefined ? p.inStock : true
        }));
        this.loaded = true;
      }
    } catch {}
  }

  search(query: string, limit = 6): SearchResults {
    const q = query.trim().toLowerCase();
    if (!q) return { products: [], categories: [], suggestions: [] };

    const scored = this.allProducts
      .map(p => ({ p, score: this.score(p, q) }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(x => x.p);

    const catSet = new Set<string>();
    this.allProducts.forEach(p => {
      if (p.category.toLowerCase().includes(q)) catSet.add(p.category);
    });

    const suggestions = this.buildSuggestions(q);

    return { products: scored, categories: [...catSet].slice(0, 3), suggestions };
  }

  private score(p: SearchProduct, q: string): number {
    const name = p.name.toLowerCase();
    const cat = p.category.toLowerCase();
    if (name === q) return 100;
    if (name.startsWith(q)) return 80;
    if (name.includes(q)) return 60;
    if (cat.includes(q)) return 40;
    if (this.fuzzyMatch(name, q)) return 20;
    return 0;
  }

  private fuzzyMatch(str: string, pattern: string): boolean {
    if (pattern.length < 3) return false;
    let si = 0, pi = 0, matches = 0;
    while (si < str.length && pi < pattern.length) {
      if (str[si] === pattern[pi]) { matches++; pi++; }
      si++;
    }
    return matches / pattern.length >= 0.7;
  }

  private buildSuggestions(q: string): string[] {
    const names = this.allProducts
      .filter(p => p.name.toLowerCase().includes(q))
      .map(p => p.name)
      .slice(0, 5);
    return [...new Set(names)];
  }

  addRecentSearch(term: string) {
    const t = term.trim();
    if (!t) return;
    let recent = this.loadRecent().filter(r => r.toLowerCase() !== t.toLowerCase());
    recent.unshift(t);
    recent = recent.slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    this.recentSearches$.next(recent);
  }

  clearRecentSearches() {
    localStorage.removeItem(RECENT_KEY);
    this.recentSearches$.next([]);
  }

  private loadRecent(): string[] {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
  }
}
