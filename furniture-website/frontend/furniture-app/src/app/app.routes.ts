import { Routes } from '@angular/router';
import { SignupComponent } from './signup.component';
import { LoginComponent } from './login.component';
import { ForgotPasswordComponent } from './forgot-password.component';
import { ResetPasswordComponent } from './reset-password.component';
import { HomeComponent } from './home.component';
import { ProductsComponent } from './products.component';
import { ProductDetailComponent } from './product-detail.component';
import { AuthCallbackComponent } from './auth-callback.component';
import { ProfileComponent } from './profile.component';
import { BlogComponent } from './blog.component';
import { BlogDetailComponent } from './blog-detail.component';
import { ContactComponent } from './contact.component';
import { CartComponent } from './cart.component';
import { CheckoutComponent } from './checkout.component';
import { WishlistComponent } from './wishlist.component';
import { MyOrdersComponent } from './my-orders.component';
import { InvoiceComponent } from './invoice.component';
import { DataExportComponent } from './data-export.component';
import { PrivacyPolicyComponent } from './privacy-policy.component';
import { TermsOfServiceComponent } from './terms-of-service.component';
import { CookiePolicyComponent } from './cookie-policy.component';
import { SitemapComponent } from './sitemap.component';
import { ShippingComponent } from './shipping.component';
import { ReturnsComponent } from './returns.component';
import { WarrantyComponent } from './warranty.component';
import { FaqComponent } from './faq.component';
import { SupportComponent } from './support.component';
import { CareersComponent } from './careers.component';
import { AccessibilityComponent } from './accessibility.component';
import { AboutComponent } from './about.component';
import { AuthGuard } from './auth.guard';
import { VerifyEmailComponent } from './verify-email.component';
import { Verify2FAComponent } from './verify-2fa.component';
import { featureFlagGuard } from './feature-flag.guard';
import { PremiumPlansComponent } from './premium-plans.component';
import { PremiumCollectionComponent } from './premium-collection.component';
import { PaymentSuccessComponent } from './payment-success.component';
import { PaymentFailedComponent } from './payment-failed.component';
import { NotificationsComponent } from './notifications.component';

// Admin imports
import { AdminShellComponent } from './admin/admin-shell.component';
import { DashboardComponent } from './admin/dashboard.component';
import { AdminProductsComponent } from './admin/products.component';
import { AdminOrdersComponent } from './admin/orders.component';
import { AdminUsersComponent } from './admin/users.component';
import { AdminWebsiteComponent } from './admin/website.component';
import { AdminLookbookComponent } from './admin/lookbook.component';
import { AdminCategoriesComponent } from './admin/categories.component';
import { AdminInventoryComponent } from './admin/inventory.component';
import { AdminAnalyticsComponent } from './admin/analytics.component';
import { AdminNotificationsComponent } from './admin/notifications.component';
import { AdminLogsComponent } from './admin/logs.component';
import { AdminDiscountsComponent } from './admin/discounts.component';
import { AdminSettingsComponent } from './admin/settings.component';
import { AdminCalendarComponent } from './admin/calendar.component';
import { FeatureControlsComponent } from './admin/feature-controls.component';
import { PaymentGatewayComponent } from './admin/payment-gateway.component';
import { AdminMessagesComponent } from './admin/messages.component';
import { AdminSubscriptionsComponent } from './admin/subscriptions.component';
import { adminGuard } from './admin/admin.guard';

export const routes: Routes = [
  // ── Public routes ──
  { path: '', component: HomeComponent },
  { path: 'home', component: HomeComponent },
  { path: 'products', component: ProductsComponent },
  { path: 'category/:slug', component: ProductsComponent },
  { path: 'product/:id', component: ProductDetailComponent },
  { path: 'cart', component: CartComponent, canActivate: [AuthGuard, featureFlagGuard('shopping_cart')] },
  { path: 'checkout', component: CheckoutComponent, canActivate: [AuthGuard, featureFlagGuard('checkout')] },
  { path: 'wishlist', component: WishlistComponent, canActivate: [AuthGuard, featureFlagGuard('wishlist')] },
  { path: 'my-orders', component: MyOrdersComponent, canActivate: [AuthGuard, featureFlagGuard('order_tracking')] },
  { path: 'my-products', redirectTo: 'my-orders', pathMatch: 'full' },
  { path: 'invoice/:orderId', component: InvoiceComponent, canActivate: [AuthGuard] },
  { path: 'data-export', component: DataExportComponent, canActivate: [AuthGuard] },
  { path: 'blog', component: BlogComponent },
  { path: 'blog/:id', component: BlogDetailComponent },
  { path: 'contact', component: ContactComponent },
  { path: 'signup', component: SignupComponent },
  { path: 'login', component: LoginComponent },
  { path: 'verify-2fa', component: Verify2FAComponent },
  { path: 'forgot-password', component: ForgotPasswordComponent },
  { path: 'reset-password', component: ResetPasswordComponent },
  { path: 'verify-email', component: VerifyEmailComponent },
  { path: 'profile', component: ProfileComponent, canActivate: [AuthGuard] },
  { path: 'privacy-policy', component: PrivacyPolicyComponent },
  { path: 'terms-of-service', component: TermsOfServiceComponent },
  { path: 'cookie-policy', component: CookiePolicyComponent },
  { path: 'sitemap', component: SitemapComponent },
  { path: 'shipping', component: ShippingComponent },
  { path: 'returns', component: ReturnsComponent },
  { path: 'warranty', component: WarrantyComponent },
  { path: 'faq', component: FaqComponent },
  { path: 'support', component: SupportComponent },
  { path: 'careers', component: CareersComponent },
  { path: 'accessibility', component: AccessibilityComponent },
  { path: 'about', component: AboutComponent },
  { path: 'auth/callback', component: AuthCallbackComponent },
  { path: 'premium', component: PremiumPlansComponent },
  { path: 'premium-collection', component: PremiumCollectionComponent },
  { path: 'payment-success', component: PaymentSuccessComponent },
  { path: 'payment-failed', component: PaymentFailedComponent },
  { path: 'notifications', component: NotificationsComponent, canActivate: [AuthGuard] },

  // ── Admin routes ──
  { path: 'admin/login', component: LoginComponent },
  {
    path: 'admin',
    component: AdminShellComponent,
    canActivate: [adminGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent },
      { path: 'products', component: AdminProductsComponent },
      { path: 'products/add', component: AdminProductsComponent },
      { path: 'categories', component: AdminCategoriesComponent },
      { path: 'inventory', component: AdminInventoryComponent },
      { path: 'discounts', component: AdminDiscountsComponent },
      { path: 'orders', component: AdminOrdersComponent },
      { path: 'orders/pending', component: AdminOrdersComponent },
      { path: 'orders/completed', component: AdminOrdersComponent },
      { path: 'orders/returns', component: AdminOrdersComponent },
      { path: 'analytics', component: AdminAnalyticsComponent },
      { path: 'calendar', component: AdminCalendarComponent },
      { path: 'website', component: AdminWebsiteComponent },
      { path: 'website/homepage', component: AdminWebsiteComponent },
      { path: 'website/banners', component: AdminWebsiteComponent },
      { path: 'website/reviews', component: AdminWebsiteComponent },
      { path: 'website/seo', component: AdminWebsiteComponent },
      { path: 'lookbook', component: AdminLookbookComponent },
      { path: 'users', component: AdminUsersComponent },
      { path: 'users/roles', component: AdminUsersComponent },
      { path: 'users/permissions', component: AdminUsersComponent },
      { path: 'notifications', component: AdminNotificationsComponent },
      { path: 'logs', component: AdminLogsComponent },
      { path: 'settings', component: AdminSettingsComponent },
      { path: 'feature-controls', component: FeatureControlsComponent },
      { path: 'payment-gateway', component: PaymentGatewayComponent },
      { path: 'messages', component: AdminMessagesComponent },
      { path: 'subscriptions', component: AdminSubscriptionsComponent }
    ]
  },

  { path: '**', redirectTo: '' }
];
