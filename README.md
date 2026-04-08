# Aura Vista Furniture - E-commerce Website

A modern, full-featured furniture e-commerce website built with Angular and Node.js.

## Features

### 🛍️ E-commerce Functionality
- Product catalog with search and filtering
- Shopping cart and wishlist
- Real-time payment gateway (Razorpay)
- Order management and tracking
- User authentication and profiles

### 💳 Payment Integration
- Multiple payment methods (Cards, UPI, Net Banking, Wallets, EMI, COD)
- Real-time payment processing
- Secure transaction handling
- Order confirmation and tracking

### 👤 User Management
- User registration and login
- Profile management with settings
- Order history and returns
- Account activity tracking

### 🎨 Modern Design
- Responsive design for all devices
- Professional UI/UX
- Smooth animations and transitions
- Brand-consistent styling

## Tech Stack

- **Frontend**: Angular 21, TypeScript, Bootstrap 5
- **Backend**: Node.js, Express
- **Database**: MongoDB
- **Payment**: Razorpay Gateway
- **Authentication**: Firebase Auth
- **Styling**: CSS3, Font Awesome

## Quick Start

### Prerequisites
- Node.js (v18 or higher)
- npm (v10 or higher)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd "Minor Project"
   ```

2. **Install dependencies**
   ```bash
   cd furniture-website/frontend/furniture-app
   npm install
   ```

3. **Start the development server**
   ```bash
   npm start
   ```

4. **Open your browser**
   Navigate to `http://localhost:3005`

### Backend Setup (Optional)
```bash
cd furniture-website/backend
npm install
npm start
```

## Project Structure

```
Minor Project/
├── database/                 # Database schemas and setup
├── furniture-website/
│   ├── backend/             # Node.js backend server
│   ├── frontend/
│   │   └── furniture-app/   # Angular application
│   └── start.bat           # Quick start script
└── README.md
```

## Available Scripts

- `npm start` - Start development server
- `npm run build` - Build for production
- `npm run watch` - Build and watch for changes
- `npm test` - Run tests

## Key Components

- **Home Page** - Product showcase and hero sections
- **Products** - Product catalog with filtering
- **Product Details** - Individual product pages
- **Shopping Cart** - Cart management
- **Checkout** - Payment processing
- **User Profile** - Account management
- **Orders** - Order history and tracking

## Payment Gateway

The application uses Razorpay for payment processing:
- Test mode is enabled by default
- Replace test keys with live keys for production
- Supports all major Indian payment methods

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is for educational purposes.

---

**Aura Vista Furniture** - Transform your space with premium furniture designs.