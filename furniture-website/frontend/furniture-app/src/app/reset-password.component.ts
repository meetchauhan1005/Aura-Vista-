import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule],
  template: '<div></div>'
})
export class ResetPasswordComponent implements OnInit {
  constructor(private router: Router) {}
  ngOnInit() { this.router.navigate(['/forgot-password']); }
}
