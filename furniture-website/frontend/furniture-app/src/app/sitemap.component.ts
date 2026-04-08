import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SharedNavbarComponent } from './shared-navbar.component';
import { SharedFooterComponent } from './shared-footer.component';

@Component({
  selector: 'app-sitemap',
  standalone: true,
  imports: [CommonModule, SharedNavbarComponent, SharedFooterComponent],
  templateUrl: './sitemap.component.html',
  styleUrls: ['./sitemap.component.css']
})
export class SitemapComponent {
}