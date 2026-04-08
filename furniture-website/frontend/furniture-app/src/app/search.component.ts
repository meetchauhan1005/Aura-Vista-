import {
  Component, OnInit, OnDestroy, OnChanges, ViewChild, ElementRef,
  Input, Output, EventEmitter, ChangeDetectorRef, ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { SearchService, SearchResults } from './search.service';
import { CATEGORIES } from './categories';

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SearchComponent implements OnInit, OnDestroy, OnChanges {
  @Input() isOpen = false;
  @Output() closeSearch = new EventEmitter<void>();
  @ViewChild('searchInput') searchInput!: ElementRef<HTMLInputElement>;

  query = '';
  results: SearchResults = { products: [], categories: [], suggestions: [] };
  recentSearches: string[] = [];
  popularSearches: string[] = [];
  isSearching = false;
  showDropdown = false;

  private querySubject = new Subject<string>();
  private subs = new Subscription();

  constructor(
    private searchService: SearchService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.popularSearches = this.searchService.popularSearches;

    this.subs.add(
      this.searchService.recentSearches$.subscribe(r => {
        this.recentSearches = r;
        this.cdr.markForCheck();
      })
    );

    this.subs.add(
      this.querySubject.pipe(debounceTime(250), distinctUntilChanged()).subscribe(q => {
        this.runSearch(q);
      })
    );

    this.searchService.ensureLoaded();
  }

  ngOnChanges() {
    if (this.isOpen) {
      this.showDropdown = true;
      setTimeout(() => this.searchInput?.nativeElement.focus(), 80);
    } else {
      this.showDropdown = false;
      this.query = '';
      this.results = { products: [], categories: [], suggestions: [] };
    }
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }

  onInput() {
    this.isSearching = !!this.query;
    this.querySubject.next(this.query);
  }

  private async runSearch(q: string) {
    await this.searchService.ensureLoaded();
    this.results = this.searchService.search(q);
    this.isSearching = false;
    this.cdr.markForCheck();
  }

  onEnter() {
    const q = this.query.trim();
    if (!q) return;
    this.searchService.addRecentSearch(q);
    this.close();
    this.router.navigate(['/products'], { queryParams: { q } });
  }

  selectSuggestion(term: string) {
    this.query = term;
    this.searchService.addRecentSearch(term);
    this.close();
    this.router.navigate(['/products'], { queryParams: { q: term } });
  }

  goToProduct(p: { id: string }) {
    this.searchService.addRecentSearch(this.query.trim());
    this.close();
    this.router.navigate(['/product', p.id]);
  }

  goToCategory(cat: string) {
    const found = CATEGORIES.find(c => c.name === cat);
    this.close();
    if (found) this.router.navigate(['/category', found.slug]);
    else this.router.navigate(['/products'], { queryParams: { q: cat } });
  }

  clearQuery() {
    this.query = '';
    this.results = { products: [], categories: [], suggestions: [] };
    this.searchInput?.nativeElement.focus();
    this.cdr.markForCheck();
  }

  clearRecent() {
    this.searchService.clearRecentSearches();
  }

  close() {
    this.closeSearch.emit();
  }

  onBackdropClick(e: MouseEvent) {
    if ((e.target as HTMLElement).classList.contains('search-backdrop')) this.close();
  }

  highlight(text: string, query: string): string {
    if (!query) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(`(${escaped})`, 'gi'), '<mark>$1</mark>');
  }
}
