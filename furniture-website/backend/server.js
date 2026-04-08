require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Razorpay = require('razorpay');
const sharp = require('sharp');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 5000;

// ── In-memory cache ──────────────────────────────────────────────────────────
const cache = new Map();
function setCache(key, data, ttlMs = 60000) {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}
function getCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) { cache.delete(key); return null; }
  return entry.data;
}

// ── Response-time logger ─────────────────────────────────────────────────────
function responseTimeLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    if (ms > 500) console.warn(`[SLOW] ${req.method} ${req.originalUrl} — ${ms}ms`);
  });
  next();
}

// ── Rate limiters ─────────────────────────────────────────────────────────────
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 500,
  standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' }
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many auth attempts, please try again later.' }
});
const uploadLimiter = rateLimit({
  windowMs: 60 * 1000, max: 10,
  message: { message: 'Too many uploads, please slow down.' }
});

let razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || '',
  key_secret: process.env.RAZORPAY_KEY_SECRET || ''
});

async function reloadRazorpay() {
  try {
    const doc = await SiteSettings.findOne({ key: 'payment_gateway' });
    if (doc?.value?.keyId && doc?.value?.keySecret) {
      razorpay = new Razorpay({ key_id: doc.value.keyId, key_secret: doc.value.keySecret });
      console.log(`Razorpay reloaded — mode: ${doc.value.testMode ? 'TEST' : 'LIVE'}`);
    }
  } catch (_) {}
}

// Use /tmp/uploads on Vercel (only writable dir in serverless), local uploads/ otherwise
const UPLOADS_DIR = process.env.VERCEL === '1' ? '/tmp/uploads' : 'uploads';
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Multer configuration for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOADS_DIR + '/')
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname)
  }
});

const upload = multer({ storage: storage, limits: { fileSize: 200 * 1024 * 1024 } });

// Middleware
app.use(compression({ level: 6, threshold: 1024 })); // gzip all responses > 1KB
app.use(responseTimeLogger);
// CORS must come BEFORE rate limiters so 429 responses still include the
// Access-Control-Allow-Origin header (otherwise the browser reports a false CORS error)
const allowedOrigins = [
  'http://localhost:3005',
  'http://localhost:4200',
  'http://127.0.0.1:3005',
  'http://127.0.0.1:4200',
  'https://aura-vista.vercel.app',
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || /\.vercel\.app$/.test(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET','POST','PUT','DELETE','PATCH','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-Requested-With','Cache-Control','Pragma','Expires'],
  credentials: true
}));
app.options('*', cors());
app.use(generalLimiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// EJS view engine (views folder available for any server-rendered pages)
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// MongoDB connection
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 30000,
  socketTimeoutMS: 60000,
  heartbeatFrequencyMS: 10000,
}).catch(err => {
  console.error('MongoDB connection error:', err.message);
  console.log('Server will continue running without database connection');
});

const db = mongoose.connection;
db.on('error', (err) => {
  console.error('MongoDB error:', err.message);
});
db.once('open', () => {
  console.log('Connected to MongoDB database: Minor');
});

// OTP Schema for password reset
const otpSchema = new mongoose.Schema({
  email: { type: String, required: true },
  otp: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 600 }, // auto-delete after 10 min
  expiresAt: { type: Date, required: true },
  used: { type: Boolean, default: false },
  attempts: { type: Number, default: 0 }
});

const OTP = mongoose.model('OTP', otpSchema);

// User Schema
const userSchema = new mongoose.Schema({
  fullname: { type: String, default: '' },
  email: { type: String, required: true, unique: true },
  phoneno: { type: String, default: '' },
  password: { type: String, required: true },
  googleId: { type: String, default: '' },
  emailVerified: { type: Boolean, default: false },
  verificationToken: { type: String },
  verificationTokenExpiry: { type: Date },
  profileImage: { type: String, default: '' },
  dateOfBirth: { type: Date },
  address: { type: String, default: '' },
  lastPasswordChange: { type: Date, default: Date.now },
  failedLoginAttempts: { type: Number, default: 0 },
  accountLocked: { type: Boolean, default: false },
  lockUntil: Date,
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date },
  isPremium: { type: Boolean, default: false },
  premiumPlan: { type: String, default: '' },
  premiumExpiry: { type: Date, default: null },
  preferredMode: { type: String, enum: ['standard', 'premium'], default: 'standard' },
  trustedDevices: [{
    deviceId: { type: String, required: true },
    deviceName: { type: String, default: 'Unknown Device' },
    browser: { type: String, default: '' },
    os: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
    lastUsed: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } // 30 days
  }],
  settings: {
    notifications: {
      emailNotifications: { type: Boolean, default: true },
      smsNotifications: { type: Boolean, default: false },
      pushNotifications: { type: Boolean, default: true },
      orderUpdates: { type: Boolean, default: true },
      promotionalEmails: { type: Boolean, default: false },
      weeklyNewsletter: { type: Boolean, default: true },
      priceAlerts: { type: Boolean, default: true }
    },
    privacy: {
      profileVisibility: { type: String, default: 'public' },
      showOnlineStatus: { type: Boolean, default: true },
      allowDataCollection: { type: Boolean, default: false },
      shareWithPartners: { type: Boolean, default: false },
      twoFactorAuth: { type: Boolean, default: false },
      twoFactorMethod: { type: String, enum: ['every_login', 'new_device'], default: 'new_device' }
    },
    app: {
      theme: { type: String, default: 'light' },
      language: { type: String, default: 'en' },
      currency: { type: String, default: 'USD' },
      timezone: { type: String, default: 'UTC' },
      autoSave: { type: Boolean, default: true },
      soundEffects: { type: Boolean, default: true }
    },
    security: {
      loginAlerts: { type: Boolean, default: true },
      sessionTimeout: { type: Number, default: 30 }
    }
  },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);

// Furniture Schema
const furnitureSchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, required: true },
  price: { type: Number, required: true },
  originalPrice: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  description: String,
  image: String,
  media: { type: mongoose.Schema.Types.Mixed, default: [] },
  sku: String,
  brand: String,
  weight: String,
  dimensions: String,
  material: String,
  color: String,
  warranty: String,
  stock: { type: Number, default: 0 },
  inStock: { type: Boolean, default: true },
  featured: { type: Boolean, default: false },
  featuredImage: String,
  premiumCollection: { type: Boolean, default: false },
  imageUrl: String,
  productReviews: { type: Array, default: [] }
}, { strict: false });

// Order Schema
const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  customerName: { type: String, required: true },
  customerEmail: { type: String },
  customerPhone: { type: String, default: '' },
  orderDate: { type: Date, default: Date.now },
  deliveredDate: { type: Date },
  status: { type: String, enum: ['pending', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'], default: 'pending' },
  returnEligible: { type: Boolean, default: false },
  total: { type: Number, required: true },
  items: [{
    productId: mongoose.Schema.Types.Mixed,
    name: String,
    category: String,
    price: Number,
    quantity: Number,
    image: String
  }],
  returns: [{
    returnId: String,
    itemId: String,
    reason: String,
    description: String,
    status: { type: String, enum: ['requested', 'approved', 'rejected', 'completed'], default: 'requested' },
    requestDate: Date,
    approvedDate: Date,
    completedDate: Date,
    refundId: { type: String, default: '' },
    refundAmount: { type: Number, default: 0 },
    refundDate: { type: Date }
  }],
  shippingAddress: String,
  deliveryOption: { type: String, default: 'standard' },
  couponCode: { type: String, default: '' },
  couponDiscount: { type: Number, default: 0 },
  deliveryCharge: { type: Number, default: 0 },
  isPremiumApplied: { type: Boolean, default: false },
  paymentMethod: { type: String, default: 'cod' },
  razorpayOrderId: { type: String, default: '' },
  razorpayPaymentId: { type: String, default: '' },
  razorpaySignature: { type: String, default: '' },
  razorpayAmount: { type: Number },
  razorpayCurrency: { type: String, default: 'INR' },
  createdAt: { type: Date, default: Date.now }
});

const Order = mongoose.model('Order', orderSchema);

const Furniture = mongoose.model('Furniture', furnitureSchema);

// Coupon Schema
const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  description: { type: String, required: true },
  discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
  discountValue: { type: Number, required: true },
  minPurchase: { type: Number, default: 0 },
  maxDiscount: { type: Number },
  validFrom: { type: Date, required: true },
  validUntil: { type: Date, required: true },
  usageLimit: { type: Number, default: null },
  usedCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  applicableProducts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Furniture' }],
  applicableCategories: [String],
  createdAt: { type: Date, default: Date.now }
});

const Coupon = mongoose.model('Coupon', couponSchema);

// Review Schema
const reviewSchema = new mongoose.Schema({
  productId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Furniture', required: true },
  productName:  { type: String },
  productImage: { type: String, default: '' },
  customer:     { type: String, required: true },
  userId:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userImage:    { type: String, default: '' },
  rating:       { type: Number, required: true, min: 1, max: 5 },
  text:         { type: String, required: true },
  status:       { type: String, enum: ['Pending','Approved','Rejected','Featured'], default: 'Pending' },
  date:         { type: Date, default: Date.now }
});
const Review = mongoose.model('Review', reviewSchema);

// Category Schema
const categorySchema = new mongoose.Schema({
  name:        { type: String, required: true },
  slug:        { type: String, required: true, unique: true },
  parent:      { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
  description: { type: String, default: '' },
  icon:        { type: String, default: '' },
  image:       { type: String, default: '' },
  status:      { type: String, enum: ['Active','Inactive'], default: 'Active' },
  createdAt:   { type: Date, default: Date.now }
});
const Category = mongoose.model('Category', categorySchema);

const DEFAULT_CATEGORIES_SEED = [
  { name: 'Sofas & Seating',    slug: 'sofas-seating',            icon: 'fas fa-couch',       image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=400&fit=crop&q=90',    description: 'Sofas, sectionals, armchairs & accent seating',       status: 'Active' },
  { name: 'Bedroom Furniture',  slug: 'bedroom-furniture',        icon: 'fas fa-bed',         image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=600&h=400&fit=crop&q=90',  description: 'Beds, wardrobes, dressers & bedside tables',           status: 'Active' },
  { name: 'Dining & Kitchen',   slug: 'dining-kitchen-furniture', icon: 'fas fa-utensils',    image: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=600&h=400&fit=crop&q=90',  description: 'Dining tables, chairs, bar stools & kitchen sets',     status: 'Active' },
  { name: 'Storage & Cabinets', slug: 'storage-cabinets',         icon: 'fas fa-archive',     image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=600&h=400&fit=crop&q=90',  description: 'Cabinets, shelves, bookcases & storage units',         status: 'Active' },
  { name: 'Office Furniture',   slug: 'office-furniture',         icon: 'fas fa-briefcase',   image: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=600&h=400&fit=crop&q=90',  description: 'Desks, office chairs, workstations & accessories',     status: 'Active' },
  { name: 'Outdoor & Garden',   slug: 'outdoor-garden-furniture', icon: 'fas fa-leaf',        image: 'https://images.unsplash.com/photo-1600210492493-0946911123ea?w=600&h=400&fit=crop&q=90',  description: 'Outdoor seating, patio sets & garden furniture',       status: 'Active' },
  { name: 'Home Decor',         slug: 'home-decor',               icon: 'fas fa-paint-brush', image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=600&h=400&fit=crop&q=90',  description: 'Lamps, rugs, wall art, mirrors & decorative accents',  status: 'Active' },
];

async function seedCategories() {
  for (const cat of DEFAULT_CATEGORIES_SEED) {
    await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $setOnInsert: cat },
      { upsert: true, new: false }
    );
  }
  // Patch existing records that are missing icon/image
  for (const cat of DEFAULT_CATEGORIES_SEED) {
    await Category.updateOne(
      { slug: cat.slug, $or: [{ icon: { $in: ['', null] } }, { image: { $in: ['', null] } }] },
      { $set: { icon: cat.icon, image: cat.image } }
    );
  }
}

// Campaign Schema
const campaignSchema = new mongoose.Schema({
  name:        { type: String, required: true },
  type:        { type: String, required: true },
  status:      { type: String, enum: ['Active','Scheduled','Ended','Draft'], default: 'Draft' },
  budget:      { type: Number, default: 0 },
  spent:       { type: Number, default: 0 },
  reach:       { type: Number, default: 0 },
  conversions: { type: Number, default: 0 },
  start:       { type: Date },
  end:         { type: Date },
  createdAt:   { type: Date, default: Date.now }
});
const Campaign = mongoose.model('Campaign', campaignSchema);

// Promotion Schema
const promotionSchema = new mongoose.Schema({
  name:    { type: String, required: true },
  type:    { type: String, required: true },
  status:  { type: String, enum: ['Active','Scheduled','Ended'], default: 'Active' },
  applies: { type: String, default: 'All Products' },
  start:   { type: Date },
  end:     { type: Date },
  createdAt: { type: Date, default: Date.now }
});
const Promotion = mongoose.model('Promotion', promotionSchema);

// ContactMessage Schema
const contactMessageSchema = new mongoose.Schema({
  name:    { type: String, required: true, trim: true },
  email:   { type: String, required: true, trim: true, lowercase: true },
  phone:   { type: String, default: '' },
  subject: { type: String, default: '' },
  category:{ type: String, default: '' },
  message: { type: String, required: true },
  status:  { type: String, enum: ['unread','read','replied'], default: 'unread' },
  createdAt: { type: Date, default: Date.now }
});
const ContactMessage = mongoose.model('ContactMessage', contactMessageSchema);

// Subscriber Schema
const subscriberSchema = new mongoose.Schema({
  email:  { type: String, required: true, unique: true },
  name:   { type: String, default: '' },
  status: { type: String, enum: ['Subscribed','Unsubscribed'], default: 'Subscribed' },
  tags:   [{ type: String }],
  joined: { type: Date, default: Date.now }
});
const Subscriber = mongoose.model('Subscriber', subscriberSchema);

// ShippingZone Schema
const shippingZoneSchema = new mongoose.Schema({
  name:    { type: String, required: true },
  regions: [{ type: String }],
  methods: [{
    name:    String,
    carrier: String,
    rate:    { type: Number, default: 0 },
    minDays: { type: Number, default: 1 },
    maxDays: { type: Number, default: 7 },
    enabled: { type: Boolean, default: true }
  }],
  createdAt: { type: Date, default: Date.now }
});
const ShippingZone = mongoose.model('ShippingZone', shippingZoneSchema);

// MediaFile Schema
const mediaFileSchema = new mongoose.Schema({
  name:     { type: String, required: true },
  type:     { type: String, enum: ['image','video'], default: 'image' },
  url:      { type: String, required: true },
  size:     { type: String },
  uploadedAt: { type: Date, default: Date.now }
});
const MediaFile = mongoose.model('MediaFile', mediaFileSchema);

// AdminLog Schema
const adminLogSchema = new mongoose.Schema({
  user:   { type: String, default: 'Admin User' },
  action: { type: String, required: true },
  type:   { type: String, enum: ['Auth','Order','Product','Settings','User','Stock','Return'], default: 'Settings' },
  ip:     { type: String, default: 'System' },
  level:  { type: String, enum: ['info','success','warning','error'], default: 'info' },
  time:   { type: Date, default: Date.now }
});
const AdminLog = mongoose.model('AdminLog', adminLogSchema);

// Admin Notification Schema (existing — for admin panel)
const notificationSchema = new mongoose.Schema({
  title: { type: String, required: true },
  body:  { type: String, required: true },
  type:  { type: String, enum: ['Orders','Stock','System','Returns'], default: 'System' },
  icon:  { type: String, default: 'system' },
  read:  { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});
const Notification = mongoose.model('Notification', notificationSchema);

// User Notification Schema (for end-users)
const userNotificationSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  message:   { type: String, required: true },
  type:      { type: String, enum: ['order','system','activity','premium'], default: 'system' },
  isRead:    { type: Boolean, default: false },
  link:      { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});
const UserNotification = mongoose.model('UserNotification', userNotificationSchema);

// Banner Schema
const bannerSchema = new mongoose.Schema({
  name:     { type: String, required: true },
  type:     { type: String, enum: ['Hero','Promotional','Slider','Category'], default: 'Hero' },
  status:   { type: String, enum: ['Active','Scheduled','Inactive'], default: 'Active' },
  position: { type: String, default: 'Homepage Hero' },
  imageUrl: { type: String, default: '' },
  colour:   { type: String, default: '#8B5E3C' },
  link:     { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now }
});
const Banner = mongoose.model('Banner', bannerSchema);

// Lookbook Schema
const lookbookSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  category: { type: String, default: 'General' },
  media: [{
    type: { type: String, enum: ['image', 'video'], default: 'image' },
    url: { type: String, required: true },
    alt: { type: String, default: '' }
  }],
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});
const Lookbook = mongoose.model('Lookbook', lookbookSchema);

// ─── SUBSCRIPTION SCHEMAS ────────────────────────────────────────────────────
const subscriptionPlanSchema = new mongoose.Schema({
  name:         { type: String, required: true },
  planType:     { type: String, enum: ['monthly', 'yearly'], required: true, unique: true },
  price:        { type: Number, required: true },
  durationDays: { type: Number, required: true },
  features:     { type: [String], default: [] },
  isActive:     { type: Boolean, default: true },
  createdAt:    { type: Date, default: Date.now }
});
const SubscriptionPlan = mongoose.model('SubscriptionPlan', subscriptionPlanSchema);

const subscriptionSchema = new mongoose.Schema({
  userId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  planType:   { type: String, enum: ['monthly', 'yearly'], required: true },
  amount:     { type: Number, required: true },
  paymentId:  { type: String, default: '' },
  orderId:    { type: String, default: '' },
  signature:  { type: String, default: '' },
  status:     { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
  startDate:  { type: Date },
  expiryDate: { type: Date },
  createdAt:  { type: Date, default: Date.now }
});
const Subscription = mongoose.model('Subscription', subscriptionSchema);

async function seedSubscriptionPlans() {
  const plans = [
    {
      name: 'Monthly Premium',
      planType: 'monthly',
      price: 99,
      durationDays: 30,
      features: ['Exclusive furniture products', 'Special discounts (10-25%)', 'Free delivery', 'Priority shipping', 'Early access to sales', 'Unlimited wishlist', 'Premium badge', 'Advanced filtering']
    },
    {
      name: 'Yearly Premium',
      planType: 'yearly',
      price: 999,
      durationDays: 365,
      features: ['All Monthly features', 'Best value — save ₹189', 'Exclusive furniture products', 'Special discounts (10-25%)', 'Free delivery', 'Priority shipping', 'Early access to sales', 'Unlimited wishlist', 'Premium badge', 'Advanced filtering', 'Dedicated support']
    }
  ];
  for (const plan of plans) {
    await SubscriptionPlan.findOneAndUpdate(
      { planType: plan.planType },
      { $setOnInsert: plan },
      { upsert: true, new: false }
    );
  }
}

// SiteSettings Schema
const siteSettingsSchema = new mongoose.Schema({
  key:   { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
  updatedAt: { type: Date, default: Date.now }
});
const SiteSettings = mongoose.model('SiteSettings', siteSettingsSchema);

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Verify SMTP connection on startup
transporter.verify((err) => {
  if (err) console.error('SMTP connection failed:', err.message);
  else console.log('SMTP ready — emails will be delivered via', process.env.EMAIL_USER);
});

// Rate limiting for password reset
const resetAttempts = new Map();

function checkRateLimit(email, maxAttempts = 3, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const attempts = resetAttempts.get(email) || [];
  
  // Remove old attempts outside the window
  const recentAttempts = attempts.filter(time => now - time < windowMs);
  
  if (recentAttempts.length >= maxAttempts) {
    return false;
  }
  
  recentAttempts.push(now);
  resetAttempts.set(email, recentAttempts);
  return true;
}

// Password strength validation
function validatePasswordStrength(password) {
  const minLength = 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
  
  const errors = [];
  
  if (password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters long`);
  }
  if (!hasUpperCase) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!hasLowerCase) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!hasNumbers) {
    errors.push('Password must contain at least one number');
  }
  if (!hasSpecialChar) {
    errors.push('Password must contain at least one special character');
  }
  
  // Check for common weak patterns
  const commonPatterns = [
    /^(.)\1+$/, // All same character
    /^(012|123|234|345|456|567|678|789|890|abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz)/i,
    /^(password|123456|qwerty|admin|letmein|welcome|monkey|dragon)/i
  ];
  
  for (const pattern of commonPatterns) {
    if (pattern.test(password)) {
      errors.push('Password is too common or predictable');
      break;
    }
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
}

// ─── ROOT ROUTE (prevents 404 on base URL) ──────────────────────────────────
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Aura Vista API is running', version: '1.0.0' });
});

// ─── ADMIN LOGIN ─────────────────────────────────────────────────────────────
app.post('/api/admin/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPass  = process.env.ADMIN_PASSWORD;
    if (!adminEmail || !adminPass) {
      return res.status(500).json({ message: 'Admin credentials not configured on server' });
    }
    if (email !== adminEmail || password !== adminPass) {
      return res.status(401).json({ message: 'Invalid admin credentials' });
    }
    const token = jwt.sign(
      { role: 'admin', email },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );
    try { await AdminLog.create({ action: `Admin login: ${email}`, type: 'Auth', level: 'info' }); } catch (_) {}
    res.json({ token, admin: { fullname: 'Admin', email, role: 'Super Admin' } });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ─── ADMIN TOKEN VERIFY ───────────────────────────────────────────────────────
function verifyAdminToken(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return res.status(401).json({ valid: false, message: 'No token provided' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.role !== 'admin') return res.status(403).json({ valid: false, message: 'Not an admin token' });
    req.admin = decoded;
    next();
  } catch {
    return res.status(401).json({ valid: false, message: 'Invalid or expired token' });
  }
}

app.get('/api/admin/verify', verifyAdminToken, (req, res) => {
  res.json({ valid: true });
});

// User Routes
app.post('/api/register', authLimiter, async (req, res) => {
  try {
    const { fullname, email, phoneno, password } = req.body;
    
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ message: 'Password does not meet security requirements', errors: passwordValidation.errors });
    }
    
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 12);
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenExpiry = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    
    const user = new User({
      fullname, email, phoneno,
      password: hashedPassword,
      emailVerified: true,   // auto-verify so forgot-password works immediately
      verificationToken: null,
      verificationTokenExpiry: null
    });
    
    const savedUser = await user.save();
    
    // Send welcome email (no verification gate)
    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <div style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
          <h1 style="margin:0;font-size:24px">Welcome to Aura Vista!</h1>
          <p style="margin:8px 0 0;opacity:.85">Aura Vista Furniture</p>
        </div>
        <div style="padding:30px;background:#fafafa;border:1px solid #eee;border-radius:0 0 8px 8px">
          <p>Hello <strong>${fullname}</strong>,</p>
          <p>Your account has been created successfully. You can now log in and start shopping.</p>
          <div style="text-align:center;margin:30px 0">
            <a href="${process.env.FRONTEND_URL}/login" style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);color:white;padding:14px 32px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block">Login to Your Account</a>
          </div>
          <p style="color:#666;font-size:13px">If you did not create this account, please ignore this email.</p>
        </div>
      </div>`;
    
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: email,
        subject: 'Welcome to Aura Vista Furniture!',
        html: emailHtml
      });
    } catch (emailErr) {
      console.error('Welcome email failed:', emailErr.message);
    }
    
    res.status(201).json({ 
      message: 'Registration successful! You can now log in.',
      requiresVerification: false,
      user: { id: savedUser._id, fullname: savedUser.fullname, email: savedUser.email }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Verify Email Route
app.get('/api/verify-email', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ message: 'Verification token is required' });
    
    const user = await User.findOne({
      verificationToken: token,
      verificationTokenExpiry: { $gt: new Date() }
    });
    
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification link. Please request a new one.' });
    }
    
    user.emailVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpiry = undefined;
    await user.save();
    
    res.json({ message: 'Email verified successfully! You can now log in.', success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Resend Verification Email Route
app.post('/api/resend-verification', async (req, res) => {
  try {
    const { email } = req.body;
    if (!checkRateLimit(email + '_verify', 3, 10 * 60 * 1000)) {
      return res.status(429).json({ message: 'Too many requests. Please wait before trying again.' });
    }
    
    const user = await User.findOne({ email });
    if (!user || user.emailVerified) {
      return res.json({ message: 'If this email exists and is unverified, a new link has been sent.' });
    }
    
    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.verificationToken = verificationToken;
    user.verificationTokenExpiry = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    
    const verifyURL = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;
    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <div style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
          <h1 style="margin:0;font-size:24px">Verify Your Email</h1>
        </div>
        <div style="padding:30px;background:#fafafa;border:1px solid #eee">
          <p>Hello <strong>${user.fullname}</strong>,</p>
          <p>Here is your new email verification link:</p>
          <div style="text-align:center;margin:30px 0">
            <a href="${verifyURL}" style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);color:white;padding:14px 32px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block">Verify Email Address</a>
          </div>
          <p style="color:#666;font-size:13px">This link expires in <strong>30 minutes</strong>.</p>
        </div>
      </div>`;
    
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"Aura Vista Furniture" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'New Verification Link — Aura Vista Furniture',
        html: emailHtml
      });
    } catch (emailErr) {
      console.error('Resend verification email failed:', emailErr.message);
    }
    
    res.json({ message: 'A new verification link has been sent to your email.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/login', authLimiter, async (req, res) => {
  try {
    const { email, password, deviceId, deviceName, browser, os, ipAddress } = req.body;
    
    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }
    
    // Check if account is locked
    if (user.accountLocked && user.lockUntil && user.lockUntil > Date.now()) {
      return res.status(423).json({ 
        message: 'Account is temporarily locked due to too many failed login attempts',
        lockUntil: user.lockUntil
      });
    }
    
    // Check email verification
    if (!user.emailVerified) {
      return res.status(403).json({ 
        message: 'Please verify your email address before logging in.',
        requiresVerification: true,
        email: user.email
      });
    }
    
    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      // Increment failed attempts
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      
      if (user.failedLoginAttempts >= 5) {
        user.accountLocked = true;
        user.lockUntil = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
      }
      
      await user.save();
      return res.status(400).json({ message: 'Invalid email or password' });
    }
    
    // Reset failed attempts on successful login
    if (user.failedLoginAttempts > 0) {
      user.failedLoginAttempts = 0;
      user.accountLocked = false;
      user.lockUntil = undefined;
      await user.save();
    }

    // Check if 2FA is enabled
    if (user.settings?.privacy?.twoFactorAuth) {
      const twoFactorMethod = user.settings?.privacy?.twoFactorMethod || 'new_device';
      let requires2FA = false;
      let isNewDevice = false;

      if (twoFactorMethod === 'every_login') {
        // Always require 2FA
        requires2FA = true;
      } else if (twoFactorMethod === 'new_device' && deviceId) {
        // Check if device is trusted
        const trustedDevice = user.trustedDevices?.find(
          d => d.deviceId === deviceId && new Date(d.expiresAt) > new Date()
        );
        
        if (!trustedDevice) {
          requires2FA = true;
          isNewDevice = true;
        } else {
          // Update last used time
          trustedDevice.lastUsed = new Date();
          await user.save();
        }
      } else {
        // No deviceId provided or default behavior
        requires2FA = true;
      }

      if (requires2FA) {
        // Send OTP and hold login
        await OTP.deleteMany({ email: user.email + '_2fa_login' });
        const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
        const hashedOtp = crypto.createHash('sha256').update(otpCode).digest('hex');
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        await OTP.create({ email: user.email + '_2fa_login', otp: hashedOtp, expiresAt });

        const maskedEmail = user.email.replace(/(.{2}).+(@.+)/, '$1***$2');
        const emailHtml = `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
            <div style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
              <h1 style="margin:0;font-size:24px">Login Verification</h1>
              <p style="margin:8px 0 0;opacity:.85">Aura Vista Furniture</p>
            </div>
            <div style="padding:30px;background:#fafafa;border:1px solid #eee;border-radius:0 0 8px 8px">
              <p>Hello <strong>${user.fullname}</strong>,</p>
              <p>${isNewDevice ? 'We detected a login from a new device.' : 'Your login verification code is:'}</p>
              <div style="text-align:center;margin:30px 0">
                <div style="display:inline-block;background:#f3f4f6;border:2px dashed #8B5E3C;border-radius:12px;padding:20px 40px">
                  <span style="font-size:36px;font-weight:700;letter-spacing:10px;color:#8B5E3C">${otpCode}</span>
                </div>
              </div>
              <p style="color:#666;font-size:13px">This code expires in <strong>10 minutes</strong>.</p>
              <p style="color:#666;font-size:13px">If you did not attempt to log in, please secure your account immediately.</p>
            </div>
          </div>`;

        try {
          await transporter.sendMail({
            from: process.env.EMAIL_FROM || `"Aura Vista Furniture" <${process.env.EMAIL_USER}>`,
            to: user.email,
            subject: 'Your Login Verification Code — Aura Vista Furniture',
            html: emailHtml
          });
        } catch (emailErr) {
          console.error('2FA login OTP email failed:', emailErr.message);
          return res.status(500).json({ message: 'Failed to send verification code. Please try again.' });
        }

        return res.json({
          requires2FA: true,
          maskedEmail,
          userId: user._id,
          deviceId: deviceId || null,
          isNewDevice
        });
      }
    }
    
    // Generate JWT token
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '24h' });

    // Send login notification if loginAlerts is enabled
    if (user.settings?.security?.loginAlerts !== false) {
      createUserNotification(user._id,
        `New login to your account. If this wasn't you, please secure your account immediately.`,
        'system').catch(() => {});
    }

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        fullname: user.fullname,
        email: user.email,
        phoneno: user.phoneno || '',
        dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().split('T')[0] : '',
        address: user.address || '',
        profileImage: user.profileImage || ''
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Check if a user (by email) has 2FA enabled — used by Google login flow
app.post('/api/login/check-2fa', async (req, res) => {
  try {
    const { email, deviceId } = req.body;
    if (!email) return res.status(400).json({ message: 'email is required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const twoFAEnabled = user.settings?.privacy?.twoFactorAuth || false;
    if (!twoFAEnabled) return res.json({ requires2FA: false });

    const twoFactorMethod = user.settings?.privacy?.twoFactorMethod || 'new_device';
    let requires2FA = true;
    let isNewDevice = false;

    if (twoFactorMethod === 'new_device' && deviceId) {
      const trusted = user.trustedDevices?.find(
        d => d.deviceId === deviceId && new Date(d.expiresAt) > new Date()
      );
      if (trusted) {
        trusted.lastUsed = new Date();
        await user.save();
        return res.json({ requires2FA: false });
      }
      isNewDevice = true;
    }

    // Send OTP
    await OTP.deleteMany({ email: user.email + '_2fa_login' });
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = crypto.createHash('sha256').update(otpCode).digest('hex');
    await OTP.create({ email: user.email + '_2fa_login', otp: hashedOtp, expiresAt: new Date(Date.now() + 10 * 60 * 1000) });

    const maskedEmail = user.email.replace(/(.{2}).+(@.+)/, '$1***$2');
    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <div style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
          <h1 style="margin:0;font-size:24px">Login Verification</h1>
          <p style="margin:8px 0 0;opacity:.85">Aura Vista Furniture</p>
        </div>
        <div style="padding:30px;background:#fafafa;border:1px solid #eee;border-radius:0 0 8px 8px">
          <p>Hello <strong>${user.fullname}</strong>,</p>
          <p>${isNewDevice ? 'We detected a login from a new device.' : 'Your login verification code is:'}</p>
          <div style="text-align:center;margin:30px 0">
            <div style="display:inline-block;background:#f3f4f6;border:2px dashed #8B5E3C;border-radius:12px;padding:20px 40px">
              <span style="font-size:36px;font-weight:700;letter-spacing:10px;color:#8B5E3C">${otpCode}</span>
            </div>
          </div>
          <p style="color:#666;font-size:13px">This code expires in <strong>10 minutes</strong>.</p>
          <p style="color:#666;font-size:13px">If you did not attempt to log in, please secure your account immediately.</p>
        </div>
      </div>`;

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"Aura Vista Furniture" <${process.env.EMAIL_USER}>`,
        to: user.email,
        subject: 'Your Login Verification Code — Aura Vista Furniture',
        html: emailHtml
      });
    } catch (emailErr) {
      console.error('2FA check-2fa OTP email failed:', emailErr.message);
      return res.status(500).json({ message: 'Failed to send verification code. Please try again.' });
    }

    res.json({ requires2FA: true, maskedEmail, userId: user._id, isNewDevice });
  } catch (error) {
    console.error('check-2fa error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Verify 2FA OTP during login and return token
app.post('/api/login/verify-2fa', async (req, res) => {
  try {
    const { userId, otp, trustDevice, deviceId, deviceName, browser, os, ipAddress } = req.body;
    if (!userId || !otp) return res.status(400).json({ message: 'userId and otp are required' });

    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const otpRecord = await OTP.findOne({ email: user.email + '_2fa_login', used: false });
    if (!otpRecord) return res.status(400).json({ message: 'Invalid or expired OTP. Please log in again.' });

    if (new Date() > otpRecord.expiresAt) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'OTP has expired. Please log in again.' });
    }

    if (otpRecord.attempts >= 5) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({ message: 'Too many incorrect attempts. Please log in again.' });
    }

    const hashedInput = crypto.createHash('sha256').update(otp.trim()).digest('hex');
    if (hashedInput !== otpRecord.otp) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ message: `Invalid OTP. ${5 - otpRecord.attempts} attempt(s) remaining.` });
    }

    await OTP.deleteOne({ _id: otpRecord._id });

    // Add device to trusted devices if requested
    if (trustDevice && deviceId) {
      if (!user.trustedDevices) user.trustedDevices = [];
      
      // Remove existing device with same ID
      user.trustedDevices = user.trustedDevices.filter(d => d.deviceId !== deviceId);
      
      // Add new trusted device
      user.trustedDevices.push({
        deviceId,
        deviceName: deviceName || 'Unknown Device',
        browser: browser || '',
        os: os || '',
        ipAddress: ipAddress || '',
        lastUsed: new Date(),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
      });
      
      await user.save();
    }

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '24h' });
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        fullname: user.fullname,
        email: user.email,
        phoneno: user.phoneno || '',
        dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().split('T')[0] : '',
        address: user.address || '',
        profileImage: user.profileImage || ''
      }
    });
  } catch (error) {
    console.error('2FA login verify error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Send OTP for password reset
app.post('/api/forgot-password', authLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    // Rate limiting: max 3 OTP requests per 15 min per email
    if (!checkRateLimit(email)) {
      return res.status(429).json({ message: 'Too many requests. Please wait 15 minutes before trying again.' });
    }

    const user = await User.findOne({ email });
    // Always respond the same way to prevent email enumeration
    if (!user) {
      return res.json({ message: 'If an account with that email exists, an OTP has been sent.' });
    }

    // Delete any existing unused OTPs for this email
    await OTP.deleteMany({ email });

    // Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = crypto.createHash('sha256').update(otpCode).digest('hex');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await OTP.create({ email, otp: hashedOtp, expiresAt });

    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <div style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
          <h1 style="margin:0;font-size:24px">Password Reset OTP</h1>
          <p style="margin:8px 0 0;opacity:.85">Aura Vista Furniture</p>
        </div>
        <div style="padding:30px;background:#fafafa;border:1px solid #eee;border-radius:0 0 8px 8px">
          <p>Hello <strong>${user.fullname}</strong>,</p>
          <p>Your password reset verification code is:</p>
          <div style="text-align:center;margin:30px 0">
            <div style="display:inline-block;background:#f3f4f6;border:2px dashed #8B5E3C;border-radius:12px;padding:20px 40px">
              <span style="font-size:36px;font-weight:700;letter-spacing:10px;color:#8B5E3C">${otpCode}</span>
            </div>
          </div>
          <p style="color:#666;font-size:13px">This code will expire in <strong>10 minutes</strong>.</p>
          <p style="color:#666;font-size:13px">If you did not request a password reset, please ignore this email.</p>
          <hr style="border:none;border-top:1px solid #ddd;margin:20px 0">
          <p style="font-size:11px;color:#999">Do not share this code with anyone. Aura Vista Furniture will never ask for your OTP.</p>
        </div>
      </div>`;

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"Aura Vista Furniture" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Password Reset OTP — Aura Vista Furniture',
        html: emailHtml
      });
    } catch (emailErr) {
      console.error('OTP email failed:', emailErr.message);
      return res.status(500).json({ message: 'Failed to send OTP email. Please try again.' });
    }

    console.log(`OTP sent to ${email}`);
    res.json({ message: 'If an account with that email exists, an OTP has been sent.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Verify OTP
app.post('/api/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP are required' });

    const otpRecord = await OTP.findOne({ email, used: false });
    if (!otpRecord) {
      return res.status(400).json({ message: 'Invalid or expired OTP. Please request a new one.' });
    }

    // Check expiry
    if (new Date() > otpRecord.expiresAt) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    // Max 5 attempts
    if (otpRecord.attempts >= 5) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({ message: 'Too many incorrect attempts. Please request a new OTP.' });
    }

    const hashedInput = crypto.createHash('sha256').update(otp.trim()).digest('hex');
    if (hashedInput !== otpRecord.otp) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      const remaining = 5 - otpRecord.attempts;
      return res.status(400).json({ message: `Invalid OTP. ${remaining} attempt(s) remaining.` });
    }

    // Mark OTP as verified (not yet used — will be consumed on password reset)
    otpRecord.used = true;
    await otpRecord.save();

    res.json({ message: 'OTP verified successfully.', verified: true });
  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Reset Password (after OTP verification)
app.post('/api/reset-password', async (req, res) => {
  try {
    const { email, otp, password, confirmPassword } = req.body;

    if (!email || !otp || !password || !confirmPassword) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match' });
    }

    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ message: passwordValidation.errors[0] });
    }

    // Re-verify OTP (must be marked used=true from verify-otp step)
    const otpRecord = await OTP.findOne({ email, used: true });
    if (!otpRecord) {
      return res.status(400).json({ message: 'OTP not verified. Please complete OTP verification first.' });
    }

    if (new Date() > otpRecord.expiresAt) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'OTP session expired. Please start over.' });
    }

    const hashedInput = crypto.createHash('sha256').update(otp.trim()).digest('hex');
    if (hashedInput !== otpRecord.otp) {
      return res.status(400).json({ message: 'Invalid OTP.' });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const hashedPassword = await bcrypt.hash(password, 12);
    await User.findByIdAndUpdate(user._id, {
      password: hashedPassword,
      lastPasswordChange: new Date(),
      failedLoginAttempts: 0,
      accountLocked: false,
      lockUntil: undefined
    });

    // Consume OTP
    await OTP.deleteOne({ _id: otpRecord._id });

    console.log(`Password reset successful for ${email}`);
    res.json({ message: 'Password has been reset successfully.', success: true });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Change Password Route (for logged-in users)
app.post('/api/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword, userId, timestamp } = req.body;
    
    // Validate input
    if (!currentPassword || !newPassword || !userId) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    
    // Validate new password strength
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ 
        message: 'New password does not meet security requirements',
        errors: passwordValidation.errors
      });
    }
    
    // Find user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.password);
    if (!isValidPassword) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    
    // Check if new password is different from current
    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    if (isSamePassword) {
      return res.status(400).json({ message: 'New password must be different from current password' });
    }
    
    // Hash new password
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);
    
    // Update password
    await User.findByIdAndUpdate(userId, {
      password: hashedNewPassword,
      lastPasswordChange: new Date()
    });
    
    // Invalidate any OTPs for this user
    await OTP.deleteMany({ email: (await User.findById(userId))?.email });
    
    res.json({ message: 'Password changed successfully' });
    
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Order Routes

app.post('/api/create-order', async (req, res) => {
  try {
    const {
      userId,
      customerName,
      customerEmail,
      phone,
      shippingAddress,
      items,
      subtotal,
      shipping,
      tax,
      total,
      paymentMethod,
      deliveryOption,
      couponCode,
      couponDiscount
    } = req.body;

    if (!customerName || !customerEmail || !items?.length || !total) {
      return res.status(400).json({ message: 'Missing required order fields' });
    }

    const orderId = `ORD${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;

    // Resolve userId to a valid ObjectId
    let resolvedUserId = null;
    if (userId) {
      if (isValidObjectId(userId)) {
        resolvedUserId = userId;
      } else {
        const userDoc = await User.findOne({ googleId: userId })
                     || await User.findOne({ email: customerEmail });
        if (userDoc) resolvedUserId = userDoc._id;
      }
    } else if (customerEmail) {
      const userDoc = await User.findOne({ email: customerEmail });
      if (userDoc) resolvedUserId = userDoc._id;
    }

    const orderPayload = {
      orderId,
      userId: resolvedUserId,
      customerName,
      customerEmail,
      phone,
      shippingAddress,
      items,
      subtotal,
      shipping,
      tax,
      total,
      paymentMethod,
      deliveryOption,
      couponCode,
      couponDiscount,
      status: paymentMethod === 'cod' ? 'pending' : 'processing',
      returnEligible: false
    };

    let razorpayOrder = null;
    if (paymentMethod !== 'cod') {
      if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        return res.status(500).json({ message: 'Razorpay configuration is missing' });
      }

      const razorpayPayload = {
        amount: Math.round(total * 100),
        currency: 'INR',
        receipt: orderId,
        payment_capture: 1,
        notes: {
          customerEmail,
          paymentMethod: paymentMethod || 'card'
        }
      };

      razorpayOrder = await razorpay.orders.create(razorpayPayload);
      orderPayload.razorpayOrderId = razorpayOrder.id;
      orderPayload.razorpayAmount = razorpayOrder.amount;
      orderPayload.razorpayCurrency = razorpayOrder.currency;
    }

    const savedOrder = await Order.create(orderPayload);

    res.status(201).json({
      orderId: savedOrder.orderId,
      razorpayOrderId: savedOrder.razorpayOrderId,
      amount: savedOrder.razorpayAmount || Math.round(total * 100),
      currency: savedOrder.razorpayCurrency || 'INR',
      key: process.env.RAZORPAY_KEY_ID || ''
    });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ message: error.message || 'Failed to create order' });
  }
});

app.post('/api/verify-payment', async (req, res) => {
  try {
    const { orderId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = req.body;

    if (!orderId || !razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
      return res.status(400).json({ message: 'Missing payment verification data' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSignature !== razorpaySignature) {
      return res.status(400).json({ message: 'Invalid payment signature' });
    }

    const order = await Order.findOne({ orderId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    order.status = 'processing';
    order.razorpayPaymentId = razorpayPaymentId;
    order.razorpaySignature = razorpaySignature;
    await order.save();

    res.json({ message: 'Payment verified and order updated' });
  } catch (error) {
    console.error('Verify payment error:', error);
    res.status(500).json({ message: 'Payment verification failed' });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const orderData = req.body;
    console.log('Creating new order:', orderData.orderId);

    // Resolve userId: if it's not a valid ObjectId (e.g. Google ID), look up the real _id
    const isValidObjId = (id) => mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
    if (orderData.userId && !isValidObjId(orderData.userId)) {
      const user = await User.findOne({ googleId: orderData.userId })
               || await User.findOne({ email: orderData.customerEmail });
      if (user) {
        orderData.userId = user._id;
      } else {
        // Cannot resolve to ObjectId — omit userId so order still saves
        delete orderData.userId;
      }
    }

    const order = new Order(orderData);
    const savedOrder = await order.save();

    // Increment coupon usedCount if a coupon was applied
    if (orderData.couponCode) {
      try { await Coupon.findOneAndUpdate({ code: orderData.couponCode.toUpperCase() }, { $inc: { usedCount: 1 } }); } catch (_) {}
    }

    // Update product stock when order is confirmed
    if (orderData.items && orderData.items.length > 0) {
      for (const item of orderData.items) {
        if (item.productId) {
          await Furniture.findByIdAndUpdate(item.productId, {
            $inc: { stock: -item.quantity }
          });
          
          // Update inStock status if stock reaches 0
          const product = await Furniture.findById(item.productId);
          if (product && product.stock <= 0) {
            await Furniture.findByIdAndUpdate(item.productId, { inStock: false });
          }
        }
      }
    }
    
    console.log('Order saved successfully:', savedOrder.orderId);

    // Auto-create notification for new order
    try {
      await Notification.create({
        title: 'New Order Received',
        body: `Order ${savedOrder.orderId} placed by ${savedOrder.customerName} for ₹${(savedOrder.total||0).toLocaleString('en-IN')}.`,
        type: 'Orders', icon: 'order'
      });
      await AdminLog.create({ action: `New order ${savedOrder.orderId} created`, type: 'Order', level: 'info' });
      // Notify the user
      if (savedOrder.userId) {
        await createUserNotification(savedOrder.userId,
          `Your order ${savedOrder.orderId} has been placed successfully! Total: ₹${(savedOrder.total||0).toLocaleString('en-IN')}.`,
          'order', '/my-orders');
      }
    } catch (_) {}

    // Check for low stock after order
    try {
      for (const item of (orderData.items || [])) {
        if (item.productId) {
          const prod = await Furniture.findById(item.productId);
          if (prod && prod.stock > 0 && prod.stock <= 5) {
            await Notification.create({
              title: 'Low Stock Alert',
              body: `${prod.name} has only ${prod.stock} unit(s) remaining.`,
              type: 'Stock', icon: 'stock'
            });
          }
        }
      }
    } catch (_) {}

    res.status(201).json({ message: 'Order created successfully', order: savedOrder });
  } catch (error) {
    console.error('Order creation error:', error);
    res.status(500).json({ message: error.message });
  }
});

app.get('/api/orders/:userId', async (req, res) => {
  try {
    // Prevent browser/proxy caching so status updates are always fresh
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.set('Pragma', 'no-cache');

    const param = req.params.userId;
    let query = {};

    // Determine query: MongoDB ObjectId, email address, or Google ID
    if (isValidObjectId(param)) {
      // Standard email/password user — query by userId OR customerEmail (covers old orders)
      const user = await User.findById(param).select('email').lean();
      query = user
        ? { $or: [{ userId: param }, { customerEmail: user.email }] }
        : { userId: param };
    } else if (param.includes('@')) {
      // Fallback: look up by customerEmail (covers orders where userId wasn't resolved)
      query = { customerEmail: param };
    } else {
      // Google user — resolve their googleId to a MongoDB _id first
      const user = await User.findOne({ googleId: param });
      if (!user) return res.json([]);
      // Match by userId OR by customerEmail to catch all their orders
      query = { $or: [{ userId: user._id }, { customerEmail: user.email }] };
    }

    const orders = await Order.find(query).sort({ orderDate: -1 });

    // Enrich items with product images if missing
    const enriched = await Promise.all(orders.map(async order => {
      const o = order.toObject();
      o.items = await Promise.all((o.items || []).map(async (item) => {
        if (!item.image && item.productId) {
          try {
            const prod = await Furniture.findById(item.productId).select('image imageUrl media').lean();
            if (prod) {
              const mediaImg = Array.isArray(prod.media)
                ? (prod.media.find((m) => m.type === 'image' && m.url)?.url || '')
                : '';
              item.image = prod.image || prod.imageUrl || mediaImg || '';
            }
          } catch (_) {}
        }
        return item;
      }));
      return o;
    }));

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update order status and handle stock
app.put('/api/orders/:orderId/status', async (req, res) => {
  try {
    const { status } = req.body;
    const order = await Order.findOne({ orderId: req.params.orderId });
    
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    const oldStatus = order.status;
    order.status = status;
    
    // Set delivered date when status changes to delivered
    if (status === 'delivered' && oldStatus !== 'delivered') {
      order.deliveredDate = new Date();
      order.returnEligible = true;
    }
    
    await order.save();
    res.json({ message: 'Order status updated', order });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Return request route
app.post('/api/orders/:orderId/return', async (req, res) => {
  try {
    const { itemId, reason, description } = req.body;
    const order = await Order.findOne({ orderId: req.params.orderId });
    
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    // Check if order is eligible for return
    if (order.status !== 'delivered' && order.status !== 'completed') {
      return res.status(400).json({ message: 'Only delivered orders can be returned' });
    }
    
    const deliveredDate = new Date(order.deliveredDate || order.orderDate);
    const daysSinceDelivery = Math.floor((Date.now() - deliveredDate.getTime()) / (1000 * 3600 * 24));
    
    if (daysSinceDelivery > 7) {
      return res.status(400).json({ message: 'Return period has expired (7 days)' });
    }
    
    // Create return request
    const returnId = `RET${Date.now()}`;
    const returnRequest = {
      returnId,
      orderId: order.orderId,
      itemId,
      reason,
      description,
      status: 'requested',
      requestDate: new Date()
    };
    
    // Add return request to order
    if (!order.returns) order.returns = [];
    order.returns.push(returnRequest);
    await order.save();

    // Notify admin of new return request
    try {
      await Notification.create({
        title: 'New Return Request',
        body: `Return requested for order ${order.orderId}. Reason: ${reason}.`,
        type: 'Returns', icon: 'return'
      });
      await AdminLog.create({ action: `Return requested for order ${order.orderId} (${returnId})`, type: 'Return', level: 'warning' });
    } catch (_) {}

    res.json({ message: 'Return request submitted successfully', returnId, returnRequest });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Process return and restore stock
app.put('/api/returns/:returnId/approve', async (req, res) => {
  try {
    const order = await Order.findOne({ 'returns.returnId': req.params.returnId });
    
    if (!order) {
      return res.status(404).json({ message: 'Return request not found' });
    }
    
    const returnRequest = order.returns.find(r => r.returnId === req.params.returnId);
    returnRequest.status = 'approved';
    returnRequest.approvedDate = new Date();

    // Restore stock for returned item
    const item = order.items.find(i => i._id.toString() === returnRequest.itemId || String(i.productId) === returnRequest.itemId);
    if (item && item.productId) {
      await Furniture.findByIdAndUpdate(item.productId, {
        $inc: { stock: item.quantity },
        inStock: true
      });
      try { await AdminLog.create({ action: `Stock restored: +${item.quantity} for product ${item.productId} (return ${req.params.returnId})`, type: 'Stock', level: 'info' }); } catch (_) {}
    }

    // Change order status to returned
    order.status = 'completed';
    await order.save();

    try {
      await Notification.create({
        title: 'Return Approved',
        body: `Return ${req.params.returnId} for order ${order.orderId} has been approved and stock restored.`,
        type: 'Returns', icon: 'return'
      });
      await AdminLog.create({ action: `Return ${req.params.returnId} approved for order ${order.orderId}`, type: 'Return', level: 'success' });
    } catch (_) {}

    res.json({ message: 'Return approved and stock restored', returnRequest });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Reject return request
app.put('/api/returns/:returnId/reject', async (req, res) => {
  try {
    const order = await Order.findOne({ 'returns.returnId': req.params.returnId });
    if (!order) return res.status(404).json({ message: 'Return request not found' });

    const returnRequest = order.returns.find(r => r.returnId === req.params.returnId);
    returnRequest.status = 'rejected';
    await order.save();

    try {
      await Notification.create({
        title: 'Return Rejected',
        body: `Return ${req.params.returnId} for order ${order.orderId} has been rejected.`,
        type: 'Returns', icon: 'return'
      });
      await AdminLog.create({ action: `Return ${req.params.returnId} rejected for order ${order.orderId}`, type: 'Return', level: 'warning' });
    } catch (_) {}

    res.json({ message: 'Return request rejected', returnRequest });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── PROCESS REFUND ───────────────────────────────────────────────────────────
app.post('/api/returns/:returnId/refund', async (req, res) => {
  try {
    const { amount } = req.body; // optional override; defaults to order total
    const order = await Order.findOne({ 'returns.returnId': req.params.returnId });
    if (!order) return res.status(404).json({ message: 'Return request not found' });

    const returnRequest = order.returns.find(r => r.returnId === req.params.returnId);
    if (!returnRequest) return res.status(404).json({ message: 'Return entry not found' });
    if (returnRequest.status === 'completed') return res.status(400).json({ message: 'Refund already processed' });
    if (returnRequest.status !== 'approved') return res.status(400).json({ message: 'Return must be approved before refund' });

    const refundAmount = amount || order.total;
    let refundId = '';
    let refundMode = 'manual';

    // Attempt Razorpay refund if a payment ID exists
    if (order.razorpayPaymentId && order.razorpayPaymentId !== '') {
      try {
        const refund = await razorpay.payments.refund(order.razorpayPaymentId, {
          amount: Math.round(refundAmount * 100), // paise
          speed: 'normal',
          notes: { returnId: req.params.returnId, orderId: order.orderId }
        });
        refundId = refund.id;
        refundMode = 'razorpay';
      } catch (rzErr) {
        console.error('Razorpay refund error:', rzErr.error || rzErr.message);
        return res.status(502).json({
          message: 'Razorpay refund failed: ' + (rzErr.error?.description || rzErr.message || 'Unknown error')
        });
      }
    } else {
      // COD or no payment ID — manual refund, just record it
      refundId = `MANUAL_${Date.now()}`;
      refundMode = 'manual';
    }

    // Update return entry
    returnRequest.status = 'completed';
    returnRequest.completedDate = new Date();
    returnRequest.refundId = refundId;
    returnRequest.refundAmount = refundAmount;
    returnRequest.refundDate = new Date();

    // Update order status to completed
    order.status = 'completed';
    await order.save();

    try {
      await Notification.create({
        title: 'Refund Processed',
        body: `Refund of ₹${refundAmount.toLocaleString('en-IN')} processed for order ${order.orderId} (${refundMode}).`,
        type: 'Returns', icon: 'return'
      });
      await AdminLog.create({
        action: `Refund ${refundId} processed for return ${req.params.returnId} (order ${order.orderId}) — ₹${refundAmount} via ${refundMode}`,
        type: 'Return', level: 'success'
      });
    } catch (_) {}

    res.json({
      message: `Refund processed successfully via ${refundMode}`,
      refundId,
      refundAmount,
      refundMode,
      returnRequest
    });
  } catch (error) {
    console.error('Refund error:', error);
    res.status(500).json({ message: error.message });
  }
});

// Admin API Routes
app.get('/api/admin/stats', async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalProducts = await Furniture.countDocuments();
    const totalOrders = await Order.countDocuments();
    const totalRevenue = await Order.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]);
    
    res.json({
      users: totalUsers,
      products: totalProducts,
      orders: totalOrders,
      revenue: totalRevenue[0]?.total || 0
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get('/api/admin/orders', async (req, res) => {
  try {
    const orders = await Order.find()
      .populate('userId', 'fullname email phoneno')
      .sort({ createdAt: -1, orderDate: -1 });
    
    const formattedOrders = await Promise.all(orders.map(async order => {
      const user = order.userId;
      // Enrich items with product images if missing
      const enrichedItems = await Promise.all((order.items || []).map(async item => {
        if ((!item.image || item.image === '') && item.productId) {
          try {
            const product = await Furniture.findById(item.productId).select('image imageUrl media').lean();
            if (product) {
              item = { ...item.toObject ? item.toObject() : item };
              const mediaImg = Array.isArray(product.media)
                ? (product.media.find(function(m) { return m.type === 'image' && m.url; })?.url || '')
                : '';
              item.image = product.image || product.imageUrl || mediaImg || '';
            }
          } catch (_) {}
        }
        return item;
      }));
      return {
        _id: order._id,
        id: order.orderId,
        orderId: order.orderId,
        customerName: order.customerName || user?.fullname || 'Unknown',
        customerEmail: user?.email || order.customerEmail || 'N/A',
        customerPhone: order.customerPhone || user?.phoneno || order.phone || '',
        userId: user?._id,
        total: order.total,
        status: order.status,
        paymentMethod: order.paymentMethod || 'N/A',
        paymentStatus: order.status === 'completed' ? 'paid' : 'pending',
        date: order.orderDate,
        orderDate: order.orderDate,
        createdAt: order.createdAt,
        items: enrichedItems,
        itemCount: enrichedItems.length,
        shippingAddress: order.shippingAddress,
        returns: order.returns || [],
        razorpayPaymentId: order.razorpayPaymentId || ''
      };
    }));
    
    const totalReturns = formattedOrders.reduce((s, o) => s + (o.returns?.length || 0), 0);
    const pendingReturns = formattedOrders.reduce((s, o) => s + (o.returns?.filter((r) => r.status === 'requested').length || 0), 0);
    console.log(`Admin orders API: ${formattedOrders.length} orders | ${totalReturns} returns (${pendingReturns} pending)`);
    res.json(formattedOrders);
  } catch (error) {
    console.error('Admin orders API error:', error);
    res.status(500).json({ message: error.message });
  }
});

app.get('/api/admin/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    
    // Get order counts for each user
    const usersWithStats = await Promise.all(users.map(async (user) => {
      const userOrders = await Order.find({ $or: [{ userId: user._id }, { customerEmail: user.email }] });
      const completedOrders = userOrders.filter(o => o.status === 'completed' || o.status === 'delivered');
      const pendingOrders = userOrders.filter(o => o.status === 'pending' || o.status === 'processing');
      const totalSpent = completedOrders.reduce((sum, order) => sum + order.total, 0);
      
      return {
        id: user._id,
        name: user.fullname,
        email: user.email,
        phone: user.phoneno,
        profileImage: user.profileImage,
        location: user.address || 'Not provided',
        joinDate: user.createdAt.toISOString().split('T')[0],
        active: !user.accountLocked && !user.isDeleted,
        isDeleted: user.isDeleted || false,
        deletedAt: user.deletedAt,
        isPremium: user.isPremium && user.premiumExpiry && new Date(user.premiumExpiry) > new Date() ? true : false,
        premiumPlan: user.premiumPlan || '',
        premiumExpiry: user.premiumExpiry || null,
        isVerified: true,
        orderCount: userOrders.length,
        completedOrders: completedOrders.length,
        pendingOrders: pendingOrders.length,
        totalSpent: totalSpent,
        loginCount: 0,
        lastActive: user.createdAt.toISOString()
      };
    }));
    
    res.json(usersWithStats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get('/api/admin/products', async (req, res) => {
  try {
    const products = await Furniture.find().sort({ _id: -1 });
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.put('/api/admin/orders/:id', async (req, res) => {
  try {
    const { status, shippingAddress, customerPhone } = req.body;
    const id = req.params.id;
    let order = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      order = await Order.findById(id);
    }
    if (!order) {
      order = await Order.findOne({ orderId: id });
    }
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const oldStatus = order.status;
    if (status) order.status = status;
    if (shippingAddress !== undefined) order.shippingAddress = shippingAddress;
    if (customerPhone !== undefined) order.customerPhone = customerPhone;

    if (order.status === 'delivered' && oldStatus !== 'delivered') {
      order.deliveredDate = new Date();
      order.returnEligible = true;
    }

    const updated = await order.save();

    try { await AdminLog.create({ action: `Order ${order.orderId} status changed to ${order.status}`, type: 'Order', level: 'info' }); } catch (_) {}
    try {
      await Notification.create({
        title: 'Order Status Updated',
        body: `Order ${order.orderId} status changed to ${order.status}.`,
        type: 'Orders', icon: 'order'
      });
      // Notify the user about their order status change
      if (updated.userId) {
        await createUserNotification(updated.userId,
          `Your order ${order.orderId} status has been updated to "${order.status}".`,
          'order', '/my-orders');
      }
    } catch (_) {}
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.put('/api/admin/users/:id/toggle', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    user.accountLocked = !user.accountLocked;
    await user.save();
    try { await AdminLog.create({ action: `User ${user.email} ${user.accountLocked ? 'blocked' : 'unblocked'}`, type: 'User', level: user.accountLocked ? 'warning' : 'info' }); } catch (_) {}
    res.json({ message: 'User status updated', active: !user.accountLocked });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.put('/api/admin/users/:id', async (req, res) => {
  try {
    const { fullname, email, phoneno, address } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { fullname, email, phoneno, address },
      { new: true }
    ).select('-password');
    res.json({ message: 'User updated successfully', user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.delete('/api/admin/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const email = user.email;
    await Promise.all([
      Order.deleteMany({ $or: [{ userId: user._id }, { customerEmail: email }] }),
      Review.deleteMany({ userId: user._id }),
      OTP.deleteMany({ email }),
      Furniture.updateMany(
        { 'productReviews.userName': user.fullname },
        { $pull: { productReviews: { userName: user.fullname } } }
      ),
      User.findByIdAndDelete(user._id)
    ]);
    try { await AdminLog.create({ action: `User ${email} hard-deleted by admin`, type: 'User', level: 'warning' }); } catch (_) {}
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.delete('/api/admin/products/:id', async (req, res) => {
  try {
    const product = await Furniture.findByIdAndDelete(req.params.id);
    try { if (product) await AdminLog.create({ action: `Product deleted: ${product.name}`, type: 'Product', level: 'warning' }); } catch (_) {}
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.put('/api/admin/products/:id', async (req, res) => {
  try {
    console.log('Updating product:', req.params.id, req.body);
    const product = await Furniture.findByIdAndUpdate(
      req.params.id, 
      req.body, 
      { new: true, runValidators: false }
    );
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    try { await AdminLog.create({ action: `Product updated: ${product.name}`, type: 'Product', level: 'info' }); } catch (_) {}
    console.log('Product updated successfully:', product);
    res.json(product);
  } catch (error) {
    console.error('Product update error:', error);
    res.status(500).json({ message: error.message });
  }
});

// File upload endpoint
app.post('/api/upload', uploadLimiter, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }
  const fileUrl = `${process.env.BACKEND_URL || ''}/uploads/${req.file.filename}`;
  res.json({ url: fileUrl, type: req.file.mimetype.startsWith('video') ? 'video' : 'image', name: req.file.originalname });
});

// High-quality profile image upload — processes with sharp for maximum clarity
const uploadMemory = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.post('/api/upload/profile-image', uploadMemory.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No image uploaded' });

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(req.file.mimetype)) {
      return res.status(400).json({ message: 'Only JPG, PNG, or WEBP images are allowed.' });
    }

    // Process with sharp: resize to 1200px max, high quality, strip metadata
    const processed = await sharp(req.file.buffer)
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 95, mozjpeg: true })
      .toBuffer();

    const base64 = `data:image/jpeg;base64,${processed.toString('base64')}`;
    res.json({ image: base64 });
  } catch (err) {
    console.error('Profile image upload error:', err);
    res.status(500).json({ message: 'Failed to process image.' });
  }
});

app.get('/api/furniture/premium-collection', async (req, res) => {
  try {
    const cached = getCache('furniture:premium-collection');
    if (cached) { res.set('X-Cache', 'HIT'); return res.json(cached); }
    const furniture = await Furniture.find({ premiumCollection: true })
      .select('name category price originalPrice image imageUrl featuredImage media inStock featured premiumCollection _id')
      .lean();
    const normalized = furniture.map((p) => {
      const image = p.featuredImage || p.image || p.imageUrl || (Array.isArray(p.media) ? (p.media.find((m) => m.type === 'image' && m.url)?.url || '') : '');
      return { ...p, image, imageUrl: image || p.imageUrl, id: p._id || p.id };
    });
    setCache('furniture:premium-collection', normalized, 2 * 60 * 1000);
    res.set('Cache-Control', 'public, max-age=120');
    return res.json(normalized);
  } catch (error) { res.status(500).json({ message: error.message }); }
});

app.get('/api/furniture/featured', async (req, res) => {
  try {
    const cached = getCache('furniture:featured');
    if (cached) { res.set('X-Cache', 'HIT'); return res.json(cached); }
    const furniture = await Furniture.find({ featured: true })
      .select('name category price originalPrice image imageUrl featuredImage media inStock featured _id')
      .lean();
    const normalized = furniture.map((p) => {
      const image = p.featuredImage || p.image || p.imageUrl || (Array.isArray(p.media) ? (p.media.find((m) => m.type === 'image' && m.url)?.url || '') : '');
      return { ...p, image, imageUrl: image || p.imageUrl, featuredImage: p.featuredImage || image, id: p._id || p.id };
    });
    setCache('furniture:featured', normalized, 2 * 60 * 1000);
    res.set('Cache-Control', 'public, max-age=120');
    res.set('X-Cache', 'MISS');
    return res.json(normalized);
  } catch (error) { res.status(500).json({ message: error.message }); }
});

app.get('/api/furniture', async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 0);
    const limit = Math.min(100, parseInt(req.query.limit) || 0);
    const isPaginated = page > 0 && limit > 0;
    const cacheKey = isPaginated ? `furniture:page:${page}:${limit}` : 'furniture:all';
    const cached = getCache(cacheKey);
    if (cached) { res.set('X-Cache', 'HIT'); return res.json(cached); }
    const q = Furniture.find()
      .select('name category price originalPrice image imageUrl featuredImage media inStock featured _id')
      .lean();
    if (isPaginated) q.skip((page - 1) * limit).limit(limit);
    const furniture = await q;
    const normalized = furniture.map((p) => {
      const image = p.featuredImage || p.image || p.imageUrl || (Array.isArray(p.media) ? (p.media.find((m) => m.type === 'image' && m.url)?.url || '') : '');
      return { ...p, image, imageUrl: image || p.imageUrl, featuredImage: p.featuredImage || image, id: p._id || p.id };
    });
    setCache(cacheKey, normalized, 2 * 60 * 1000);
    res.set('Cache-Control', 'public, max-age=120');
    res.set('X-Cache', 'MISS');
    return res.json(normalized);
  } catch (error) { res.status(500).json({ message: error.message }); }
});

app.post('/api/furniture', async (req, res) => {
  try {
    const furniture = new Furniture(req.body);
    const savedFurniture = await furniture.save();
    cache.delete('furniture:all'); cache.delete('furniture:featured'); cache.delete('furniture:premium-collection');;
    try { await AdminLog.create({ action: `Product created: ${savedFurniture.name}`, type: 'Product', level: 'info' }); } catch (_) {}
    res.status(201).json(savedFurniture);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.get('/api/furniture/:id', async (req, res) => {
  try {
    const furniture = await Furniture.findById(req.params.id).lean();
    if (!furniture) return res.status(404).json({ message: 'Furniture not found' });
    // Normalize image fields — same logic as the list endpoint
    const image = furniture.featuredImage || furniture.image || furniture.imageUrl ||
      (Array.isArray(furniture.media) ? (furniture.media.find(m => m.type === 'image' && m.url)?.url || '') : '');
    res.json({
      ...furniture,
      image,
      imageUrl: image || furniture.imageUrl,
      featuredImage: furniture.featuredImage || image,
      id: furniture._id
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/furniture/:id/review', async (req, res) => {
  try {
    const { userName, userImage, rating, comment, date } = req.body;
    const furniture = await Furniture.findById(req.params.id);
    
    if (!furniture) return res.status(404).json({ message: 'Product not found' });
    
    if (!furniture.productReviews) {
      furniture.productReviews = [];
    }
    
    furniture.productReviews.unshift({ userName, userImage, rating, comment, date });
    await furniture.save();
    
    // Also save to Review collection for admin panel
    try {
      // Resolve userId: Google users send their googleId (numeric string), not a MongoDB ObjectId
      let resolvedUserId = null;
      const rawUserId = req.body.userId;
      if (rawUserId) {
        if (isValidObjectId(rawUserId)) {
          resolvedUserId = rawUserId;
        } else {
          // Google user — look up their real MongoDB _id
          const userDoc = await User.findOne({ googleId: rawUserId }).select('_id');
          if (userDoc) resolvedUserId = userDoc._id;
        }
      }
      // Resolve the best product image and save it directly on the Review document
      const resolveImg = (p) => {
        let img = p.featuredImage || p.image || p.imageUrl || '';
        if (!img && Array.isArray(p.media)) {
          const m = p.media.find(m => m.type === 'image' && m.url);
          if (m) img = m.url;
        }
        if (img && !img.startsWith('http') && !img.startsWith('data:')) {
          img = `${process.env.BACKEND_URL||''}/${img.replace(/^\//, '')}`;
        }
        return img;
      };
      const adminReview = new Review({
        productId:    req.params.id,
        productName:  furniture.name,
        productImage: resolveImg(furniture),
        customer:     userName,
        userId:       resolvedUserId,
        rating:       rating,
        text:         comment,
        userImage:    userImage || '',
        status:       'Pending',
        date:         date || new Date()
      });
      await adminReview.save();
    } catch (reviewError) {
      console.error('Error saving to Review collection:', reviewError);
      // Don't fail the request if admin review save fails
    }
    
    res.json({ message: 'Review submitted successfully', review: { userName, userImage, rating, comment, date } });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get product reviews
app.get('/api/furniture/:id/reviews', async (req, res) => {
  try {
    const furniture = await Furniture.findById(req.params.id);
    if (!furniture) return res.status(404).json({ message: 'Product not found' });
    
    const reviews = furniture.productReviews || [];
    res.json(reviews);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Helper: find user by MongoDB _id OR by googleId (for Google-login users)
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

async function findUserById(userId) {
  if (isValidObjectId(userId)) {
    return await User.findById(userId);
  }
  // Google users have a numeric googleId stored in userData.id
  return await User.findOne({ googleId: userId });
}

async function updateUserById(userId, update, options = {}) {
  if (isValidObjectId(userId)) {
    return await User.findByIdAndUpdate(userId, update, { new: true, ...options });
  }
  return await User.findOneAndUpdate({ googleId: userId }, update, { new: true, ...options });
}

// Profile Routes
app.get('/api/profile/:userId', async (req, res) => {
  try {
    console.log('Profile request for userId:', req.params.userId);
    let user = await findUserById(req.params.userId);
    // For Google users not yet in DB, return empty profile (not 404)
    if (!user && !isValidObjectId(req.params.userId)) {
      console.log('Google user not in DB yet, returning empty profile');
      return res.json({ profileImage: '', fullname: '', email: '', phoneno: '', address: '', dateOfBirth: null, settings: {} });
    }
    if (!user) {
      console.log('User not found in database');
      // Return empty profile instead of 404 to prevent frontend errors
      return res.json({ profileImage: '', fullname: '', email: '', phoneno: '', address: '', dateOfBirth: null, settings: {} });
    }
    const u = user.toObject();
    delete u.password;
    console.log('Profile loaded successfully for:', u.email);
    res.json(u);
  } catch (error) {
    console.error('Profile load error:', error);
    res.status(500).json({ message: error.message });
  }
});

app.put('/api/profile/:userId', async (req, res) => {
  try {
    const { fullname, email, phoneno, profileImage, dateOfBirth, address } = req.body;
    const update = { fullname, email, phoneno, profileImage: profileImage || '', dateOfBirth: dateOfBirth || null, address: address || '' };

    let updatedUser;

    if (isValidObjectId(req.params.userId)) {
      // Normal email/password user — update by _id
      updatedUser = await User.findByIdAndUpdate(req.params.userId, update, { new: true, runValidators: false });
    } else {
      // Google user — try to find existing record by googleId first, then by email
      let existingUser = await User.findOne({ googleId: req.params.userId })
                      || await User.findOne({ email });

      if (existingUser) {
        // Merge googleId into existing record and update profile fields
        updatedUser = await User.findByIdAndUpdate(
          existingUser._id,
          { $set: { ...update, googleId: req.params.userId } },
          { new: true, runValidators: false }
        );
      } else {
        // Truly new Google user — create fresh record
        updatedUser = await User.findOneAndUpdate(
          { googleId: req.params.userId },
          {
            $set: { ...update, googleId: req.params.userId },
            $setOnInsert: { password: 'google-oauth', emailVerified: true }
          },
          { new: true, upsert: true, runValidators: false, setDefaultsOnInsert: true }
        );
      }
    }

    if (!updatedUser) return res.status(404).json({ message: 'User not found' });
    const u = updatedUser.toObject();
    delete u.password;
    res.json({ message: 'Profile updated successfully', user: u });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ message: 'Error updating profile: ' + error.message });
  }
});

// Password change route
app.put('/api/profile/:userId/password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const isValidPassword = await bcrypt.compare(currentPassword, user.password);
    if (!isValidPassword) return res.status(400).json({ message: 'Current password is incorrect' });
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);
    await updateUserById(req.params.userId, { password: hashedNewPassword, lastPasswordChange: new Date() });
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Settings route
app.put('/api/profile/:userId/settings', async (req, res) => {
  try {
    const updatedUser = await updateUserById(
      req.params.userId,
      { settings: req.body },
      {}
    );
    if (!updatedUser) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'Settings saved successfully', settings: updatedUser.settings });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Delete user account permanently (hard delete)
app.delete('/api/profile/:userId', async (req, res) => {
  try {
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const email = user.email;

    // Hard delete all associated data
    await Promise.all([
      Order.deleteMany({ $or: [{ userId: user._id }, { customerEmail: email }] }),
      Review.deleteMany({ userId: user._id }),
      OTP.deleteMany({ email }),
      Furniture.updateMany(
        { 'productReviews.userName': user.fullname },
        { $pull: { productReviews: { userName: user.fullname } } }
      ),
      User.findByIdAndDelete(user._id)
    ]);

    console.log(`User account hard-deleted: ${email}`);
    res.json({ message: 'Account permanently deleted', success: true });
  } catch (error) {
    console.error('Account deletion error:', error);
    res.status(500).json({ message: error.message });
  }
});

// OTP expiry is handled automatically by MongoDB TTL index (expires: 600 on createdAt field)

// ─── ADMIN USERS (panel staff, not website customers) ───────────────────────
const adminUserSchema = new mongoose.Schema({
  name:      { type: String, required: true },
  email:     { type: String, required: true, unique: true },
  role:      { type: String, enum: ['Super Admin','Manager','Editor','Support','Analyst','Viewer'], default: 'Editor' },
  status:    { type: String, enum: ['Active','Inactive'], default: 'Active' },
  lastLogin: { type: Date, default: Date.now },
  activityPct: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});
const AdminUser = mongoose.model('AdminUser', adminUserSchema);

app.get('/api/admin/admin-users', async (req, res) => {
  try {
    const users = await AdminUser.find().sort({ createdAt: -1 });
    res.json(users);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/admin-users', async (req, res) => {
  try {
    const user = new AdminUser(req.body);
    await user.save();
    await AdminLog.create({ action: `Admin user created: ${user.email}`, type: 'User', level: 'info' }).catch(() => {});
    res.status(201).json(user);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/admin-users/:id', async (req, res) => {
  try {
    const user = await AdminUser.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!user) return res.status(404).json({ message: 'User not found' });
    await AdminLog.create({ action: `Admin user updated: ${user.email}`, type: 'User', level: 'info' }).catch(() => {});
    res.json(user);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/admin-users/:id', async (req, res) => {
  try {
    const user = await AdminUser.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    await AdminLog.create({ action: `Admin user deleted: ${user.email}`, type: 'User', level: 'warning' }).catch(() => {});
    res.json({ message: 'User deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});


app.get('/api/admin/reviews', async (req, res) => {
  try {
    const reviews = await Review.find()
      .populate('productId', 'name price image imageUrl featuredImage category media')
      .populate('userId', 'fullname profileImage')
      .sort({ date: -1 });
    
    const enrichedReviews = reviews.map(r => {
      const review = r.toObject ? r.toObject() : r;

      // ── Resolve product name ──────────────────────────────────────────────
      if (review.productId && review.productId.name && !review.productName) {
        review.productName = review.productId.name;
      }

      // ── Resolve product image (populate first, stored productImage as fallback) ──
      if (review.productId && typeof review.productId === 'object') {
        const prod = review.productId;
        let img = prod.featuredImage || prod.image || prod.imageUrl || '';
        if (!img && Array.isArray(prod.media)) {
          const mediaImg = prod.media.find((m) => m.type === 'image' && m.url);
          if (mediaImg) img = mediaImg.url;
        }
        // Fix relative paths
        if (img && !img.startsWith('http') && !img.startsWith('data:')) {
          img = `${process.env.BACKEND_URL||''}/${img.replace(/^\//, '')}`;
        }
        // Fall back to the productImage stored directly on the review document
        review.productId.image = img || review.productImage || '';
      } else if (!review.productId || typeof review.productId === 'string') {
        // productId not populated — use the stored productImage field
        review.productId = {
          _id: review.productId,
          name: review.productName || 'Unknown Product',
          image: review.productImage || '',
          category: '',
          price: 0
        };
      }

      // ── Resolve user avatar ───────────────────────────────────────────────
      if (!review.userId?.profileImage && review.userImage) {
        if (!review.userId) review.userId = {};
        review.userId.profileImage = review.userImage;
      }

      return review;
    });
    
    res.json(enrichedReviews);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/reviews', async (req, res) => {
  try {
    const review = new Review(req.body);
    await review.save();
    res.status(201).json(review);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/reviews/:id', async (req, res) => {
  try {
    const review = await Review.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(review);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/reviews/:id', async (req, res) => {
  try {
    await Review.findByIdAndDelete(req.params.id);
    res.json({ message: 'Review deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── GET FEATURED/APPROVED REVIEWS FOR HOME PAGE ──────────────────────────────
app.get('/api/reviews/featured', async (req, res) => {
  try {
    const reviews = await Review.find({ status: { $in: ['Approved', 'Featured'] } }).sort({ date: -1 }).limit(10);
    res.json(reviews);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── CATEGORIES ──────────────────────────────────────────────────────────────
// Public endpoint — used by navbar, home page, products page
app.get('/api/categories', async (req, res) => {
  try {
    const cats = await Category.find({ status: 'Active' }).sort({ createdAt: 1 });
    res.json(cats);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/admin/categories', async (req, res) => {
  try {
    const cats = await Category.find().sort({ createdAt: 1 });
    res.json(cats);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/categories', async (req, res) => {
  try {
    const cat = new Category(req.body);
    await cat.save();
    res.status(201).json(cat);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/categories/:id', async (req, res) => {
  try {
    const cat = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(cat);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/categories/:id', async (req, res) => {
  try {
    await Category.findByIdAndDelete(req.params.id);
    res.json({ message: 'Category deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── CAMPAIGNS ───────────────────────────────────────────────────────────────
app.get('/api/admin/campaigns', async (req, res) => {
  try {
    const campaigns = await Campaign.find().sort({ createdAt: -1 });
    res.json(campaigns);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/campaigns', async (req, res) => {
  try {
    const campaign = new Campaign(req.body);
    await campaign.save();
    res.status(201).json(campaign);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/campaigns/:id', async (req, res) => {
  try {
    const campaign = await Campaign.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(campaign);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/campaigns/:id', async (req, res) => {
  try {
    await Campaign.findByIdAndDelete(req.params.id);
    res.json({ message: 'Campaign deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── PROMOTIONS ───────────────────────────────────────────────────────────────
app.get('/api/admin/promotions', async (req, res) => {
  try {
    const promos = await Promotion.find().sort({ createdAt: -1 });
    res.json(promos);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/promotions', async (req, res) => {
  try {
    const promo = new Promotion(req.body);
    await promo.save();
    res.status(201).json(promo);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/promotions/:id', async (req, res) => {
  try {
    const promo = await Promotion.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(promo);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/promotions/:id', async (req, res) => {
  try {
    await Promotion.findByIdAndDelete(req.params.id);
    res.json({ message: 'Promotion deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── DISCOUNT CODES (Coupon) ──────────────────────────────────────────────────
app.get('/api/admin/discounts', async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json(coupons);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/discounts', async (req, res) => {
  try {
    const coupon = new Coupon(req.body);
    await coupon.save();
    res.status(201).json(coupon);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/discounts/:id', async (req, res) => {
  try {
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(coupon);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/discounts/:id', async (req, res) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ message: 'Discount deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── SUBSCRIBERS ─────────────────────────────────────────────────────────────
app.get('/api/admin/subscribers', async (req, res) => {
  try {
    const subs = await Subscriber.find().sort({ joined: -1 });
    res.json(subs);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/subscribers', async (req, res) => {
  try {
    const { email, name } = req.body;
    const existing = await Subscriber.findOne({ email });
    if (existing) {
      existing.status = 'Subscribed';
      await existing.save();
      return res.json({ message: 'Already subscribed.' });
    }
    const sub = new Subscriber({ email, name });
    await sub.save();
    res.status(201).json({ message: 'Subscribed successfully.' });
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/subscribers/:id', async (req, res) => {
  try {
    const sub = await Subscriber.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(sub);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/subscribers/:id', async (req, res) => {
  try {
    await Subscriber.findByIdAndDelete(req.params.id);
    res.json({ message: 'Subscriber removed' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── SHIPPING ZONES ───────────────────────────────────────────────────────────
app.get('/api/admin/shipping', async (req, res) => {
  try {
    const zones = await ShippingZone.find().sort({ createdAt: -1 });
    res.json(zones);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/shipping', async (req, res) => {
  try {
    const zone = new ShippingZone(req.body);
    await zone.save();
    res.status(201).json(zone);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/shipping/:id', async (req, res) => {
  try {
    const zone = await ShippingZone.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(zone);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/shipping/:id', async (req, res) => {
  try {
    await ShippingZone.findByIdAndDelete(req.params.id);
    res.json({ message: 'Shipping zone deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── MEDIA FILES ──────────────────────────────────────────────────────────────
app.get('/api/admin/media', async (req, res) => {
  try {
    const files = await MediaFile.find().sort({ uploadedAt: -1 });
    res.json(files);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/media', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const url = `${process.env.BACKEND_URL || ''}/uploads/${req.file.filename}`;
    const mediaFile = new MediaFile({
      name: req.file.originalname.replace(/\.[^.]+$/, ''),
      type: req.file.mimetype.startsWith('video') ? 'video' : 'image',
      url,
      size: (req.file.size / (1024 * 1024)).toFixed(1) + ' MB'
    });
    await mediaFile.save();
    res.status(201).json(mediaFile);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/media/:id', async (req, res) => {
  try {
    await MediaFile.findByIdAndDelete(req.params.id);
    res.json({ message: 'File deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── ADMIN LOGS ───────────────────────────────────────────────────────────────
app.get('/api/admin/logs', async (req, res) => {
  try {
    const logs = await AdminLog.find().sort({ time: -1 }).limit(200);
    res.json(logs);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/logs', async (req, res) => {
  try {
    const log = new AdminLog(req.body);
    await log.save();
    res.status(201).json(log);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.delete('/api/admin/logs', async (req, res) => {
  try {
    await AdminLog.deleteMany({});
    res.json({ message: 'Logs cleared' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────
app.get('/api/admin/notifications', async (req, res) => {
  try {
    const notifs = await Notification.find().sort({ createdAt: -1 });
    res.json(notifs);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/admin/notifications/read-all', async (req, res) => {
  try {
    await Notification.updateMany({}, { read: true });
    res.json({ message: 'All notifications marked as read' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/admin/notifications/:id/read', async (req, res) => {
  try {
    const notif = await Notification.findByIdAndUpdate(req.params.id, { read: true }, { new: true });
    res.json(notif);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/notifications/:id', async (req, res) => {
  try {
    await Notification.findByIdAndDelete(req.params.id);
    res.json({ message: 'Notification deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── BANNERS ──────────────────────────────────────────────────────────────────
app.get('/api/admin/banners', async (req, res) => {
  try {
    const banners = await Banner.find().sort({ updatedAt: -1 });
    res.json(banners);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/banners/active', async (req, res) => {
  try {
    const banners = await Banner.find({ status: 'Active' });
    res.json(banners);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/banners', async (req, res) => {
  try {
    const banner = new Banner(req.body);
    await banner.save();
    res.status(201).json(banner);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/banners/:id', async (req, res) => {
  try {
    const banner = await Banner.findByIdAndUpdate(req.params.id, { ...req.body, updatedAt: new Date() }, { new: true });
    res.json(banner);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/banners/:id', async (req, res) => {
  try {
    await Banner.findByIdAndDelete(req.params.id);
    res.json({ message: 'Banner deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── LOOKBOOK ──────────────────────────────────────────────────────────────────
app.get('/api/admin/lookbook', async (req, res) => {
  try {
    const lookbookItems = await Lookbook.find({ isActive: true }).sort({ order: 1 });
    res.json(lookbookItems);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/lookbook', async (req, res) => {
  try {
    const lookbookItems = await Lookbook.find({ isActive: true }).sort({ order: 1 });
    res.json(lookbookItems);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/admin/lookbook', async (req, res) => {
  try {
    const lookbookItem = new Lookbook(req.body);
    await lookbookItem.save();
    try { await AdminLog.create({ action: `Lookbook item created: ${lookbookItem.title}`, type: 'Product', level: 'info' }); } catch (_) {}
    res.status(201).json(lookbookItem);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

app.put('/api/admin/lookbook/:id', async (req, res) => {
  try {
    const lookbookItem = await Lookbook.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: new Date() },
      { new: true }
    );
    if (!lookbookItem) return res.status(404).json({ message: 'Lookbook item not found' });
    try { await AdminLog.create({ action: `Lookbook item updated: ${lookbookItem.title}`, type: 'Product', level: 'info' }); } catch (_) {}
    res.json(lookbookItem);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/lookbook/:id', async (req, res) => {
  try {
    const lookbookItem = await Lookbook.findByIdAndDelete(req.params.id);
    if (!lookbookItem) return res.status(404).json({ message: 'Lookbook item not found' });
    try { await AdminLog.create({ action: `Lookbook item deleted: ${lookbookItem.title}`, type: 'Product', level: 'warning' }); } catch (_) {}
    res.json({ message: 'Lookbook item deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── INVENTORY (products with stock info) ────────────────────────────────────
app.get('/api/admin/inventory', async (req, res) => {
  try {
    const products = await Furniture.find({}, 'name category stock sku price inStock').sort({ stock: 1 });
    res.json(products);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/admin/inventory/:id', async (req, res) => {
  try {
    const { stock } = req.body;
    const product = await Furniture.findByIdAndUpdate(
      req.params.id,
      { stock, inStock: stock > 0 },
      { new: true }
    );
    res.json(product);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── ANALYTICS ──────────────────────────────────────────────────────────────
app.get('/api/admin/analytics', async (req, res) => {
  try {
    const orders = await Order.find().sort({ orderDate: 1 });
    const rev = new Array(12).fill(0);
    const ord = new Array(12).fill(0);
    orders.forEach(o => {
      const m = new Date(o.orderDate).getMonth();
      ord[m]++;
      if (['completed','delivered'].includes(o.status)) rev[m] += o.total || 0;
    });
    const productMap = {};
    orders.forEach(o => {
      (o.items || []).forEach(item => {
        const key = item.name || 'Unknown';
        if (!productMap[key]) productMap[key] = { name: key, revenue: 0, orders: 0 };
        productMap[key].revenue += (item.price || 0) * (item.quantity || 1);
        productMap[key].orders += item.quantity || 1;
      });
    });
    const maxRev = Math.max(...Object.values(productMap).map(p => p.revenue), 1);
    const topProducts = Object.values(productMap)
      .sort((a, b) => b.revenue - a.revenue).slice(0, 5)
      .map(p => ({ ...p, pct: Math.round((p.revenue / maxRev) * 100) }));
    res.json({ revenueData: rev, ordersData: ord, topProducts });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── CALENDAR DATA ──────────────────────────────────────────────────────────────
app.get('/api/admin/calendar-data', async (req, res) => {
  try {
    const year  = parseInt(req.query.year)  || new Date().getFullYear();
    const month = parseInt(req.query.month) || new Date().getMonth() + 1;
    const start = new Date(year, month - 1, 1);
    const end   = new Date(year, month, 1);
    const orders = await Order.find({ orderDate: { $gte: start, $lt: end } });
    const users = await User.find({ createdAt: { $gte: start, $lt: end }, isDeleted: { $ne: true } });
    const map = {};
    orders.forEach(o => {
      const d = new Date(o.orderDate);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      if (!map[key]) map[key] = { date: key, totalSales: 0, totalOrders: 0, totalReturns: 0, newSignups: 0, newSignupUsers: [] };
      map[key].totalSales  += o.total || 0;
      map[key].totalOrders += 1;
      map[key].totalReturns += (o.returns || []).length;
    });
    users.forEach(u => {
      const d = new Date(u.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      if (!map[key]) map[key] = { date: key, totalSales: 0, totalOrders: 0, totalReturns: 0, newSignups: 0, newSignupUsers: [] };
      map[key].newSignups += 1;
      map[key].newSignupUsers.push({
        _id: u._id,
        name: u.fullname || 'Unknown',
        email: u.email,
        signupDate: u.createdAt
      });
    });
    res.json(Object.values(map));
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/admin/orders-by-date/:date', async (req, res) => {
  try {
    const d = new Date(req.params.date);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    const orders = await Order.find({ orderDate: { $gte: d, $lt: next } })
      .populate('userId', 'fullname email').sort({ orderDate: -1 });
    const result = orders.map(o => ({
      _id: o._id, orderId: o.orderId,
      customerName:  o.customerName  || o.userId?.fullname || 'Unknown',
      customerEmail: o.customerEmail || o.userId?.email    || 'N/A',
      total: o.total, status: o.status,
      paymentMethod: o.paymentMethod,
      items: o.items || [], orderDate: o.orderDate
    }));
    res.json(result);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/admin/returns-by-date/:date', async (req, res) => {
  try {
    const d = new Date(req.params.date);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    // Query by requestDate inside returns array (returns can be filed days after order)
    const orders = await Order.find({
      returns: { $elemMatch: { requestDate: { $gte: d, $lt: next } } }
    });
    const returns = [];
    orders.forEach(o => {
      (o.returns || []).forEach(r => {
        const rd = new Date(r.requestDate);
        if (rd >= d && rd < next) {
          const item = (o.items || []).find(i => String(i._id) === r.itemId || String(i.productId) === r.itemId);
          returns.push({ ...r.toObject ? r.toObject() : r, orderId: o.orderId, itemName: item?.name || r.itemId });
        }
      });
    });
    res.json(returns);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── ENHANCED ADMIN STATS ─────────────────────────────────────────────────────
app.get('/api/admin/dashboard', async (req, res) => {
  try {
    const [totalUsers, totalProducts, totalOrders, revenueAgg,
           pendingOrders, lowStockProducts, totalReviews, pendingReviews] = await Promise.all([
      User.countDocuments({ isDeleted: { $ne: true } }),
      Furniture.countDocuments(),
      Order.countDocuments(),
      Order.aggregate([{ $match: { status: { $in: ['completed','delivered'] } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.countDocuments({ status: 'pending' }),
      Furniture.countDocuments({ stock: { $gt: 0, $lte: 5 } }),
      Review.countDocuments(),
      Review.countDocuments({ status: 'Pending' })
    ]);
    res.json({
      totalUsers, totalProducts, totalOrders,
      totalRevenue: revenueAgg[0]?.total || 0,
      pendingOrders, lowStockProducts, totalReviews, pendingReviews
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── GOOGLE USER CHECK ───────────────────────────────────────────────────────
app.get('/api/check-google-user', async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) return res.status(400).json({ exists: false });
    // Return exists:true for ANY account with this email (Google or email/password)
    // The profile PUT endpoint will merge/link the googleId on first Google login
    const user = await User.findOne({ email });
    res.json({ exists: !!user });
  } catch (e) { res.status(500).json({ exists: false }); }
});

// ─── COUPON VALIDATION (public) ───────────────────────────────────────────────
app.post('/api/coupons/validate', async (req, res) => {
  try {
    const { code, cartTotal } = req.body;
    const coupon = await Coupon.findOne({ code: code.toUpperCase(), isActive: true });
    if (!coupon) return res.status(404).json({ message: 'Invalid coupon code' });
    if (new Date() > coupon.validUntil) return res.status(400).json({ message: 'Coupon has expired' });
    if (new Date() < coupon.validFrom) return res.status(400).json({ message: 'Coupon is not yet active' });
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return res.status(400).json({ message: 'Coupon usage limit reached' });
    if (cartTotal < coupon.minPurchase) return res.status(400).json({ message: `Minimum purchase of ₹${coupon.minPurchase} required` });
    let discount = coupon.discountType === 'percentage' ? (cartTotal * coupon.discountValue / 100) : coupon.discountValue;
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    res.json({ valid: true, discount, coupon: { code: coupon.code, description: coupon.description, discountType: coupon.discountType, discountValue: coupon.discountValue } });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── FEATURE FLAGS ───────────────────────────────────────────────────────────
const featureFlagSchema = new mongoose.Schema({
  key:         { type: String, required: true, unique: true },
  label:       { type: String, required: true },
  description: { type: String, default: '' },
  group:       { type: String, default: 'General' },
  enabled:     { type: Boolean, default: true },
  critical:    { type: Boolean, default: false },
  updatedAt:   { type: Date, default: Date.now },
  updatedBy:   { type: String, default: 'Admin' }
});
const FeatureFlag = mongoose.model('FeatureFlag', featureFlagSchema);

const DEFAULT_FLAGS = [
  { key: 'maintenance_mode',    label: 'Maintenance Mode',       description: 'Disables the entire public website. Admin panel remains accessible.', group: 'System',     enabled: false, critical: true },
  { key: 'user_registration',   label: 'User Registration',      description: 'Allow new users to create accounts.',                                  group: 'User Management', enabled: true, critical: false },
  { key: 'login_system',        label: 'Login System',           description: 'Allow users to log in. Disabling locks out all users.',                group: 'User Management', enabled: true, critical: true },
  { key: 'product_listings',    label: 'Product Listings',       description: 'Show products on the storefront.',                                     group: 'Content & Listings', enabled: true, critical: false },
  { key: 'product_reviews',     label: 'Product Reviews',        description: 'Allow customers to submit and view product reviews.',                  group: 'Content & Listings', enabled: true, critical: false },
  { key: 'lookbook',            label: 'Lookbook',               description: 'Show the lookbook section on the home page.',                          group: 'Content & Listings', enabled: true, critical: false },
  { key: 'shopping_cart',       label: 'Shopping Cart',          description: 'Allow users to add items to cart.',                                    group: 'Financial System', enabled: true, critical: false },
  { key: 'checkout',            label: 'Checkout & Orders',      description: 'Allow users to place orders.',                                         group: 'Financial System', enabled: true, critical: false },
  { key: 'payments',            label: 'Online Payments',        description: 'Enable Razorpay payment gateway.',                                     group: 'Financial System', enabled: true, critical: false },
  { key: 'cod',                 label: 'Cash on Delivery',       description: 'Allow cash on delivery as a payment option.',                          group: 'Financial System', enabled: true, critical: false },
  { key: 'coupons',             label: 'Coupons & Discounts',    description: 'Allow coupon codes to be applied at checkout.',                        group: 'Financial System', enabled: true, critical: false },
  { key: 'wishlist',            label: 'Wishlist',               description: 'Allow users to save items to a wishlist.',                             group: 'User Management', enabled: true, critical: false },
  { key: 'order_tracking',      label: 'Order Tracking',         description: 'Allow users to view and track their orders.',                          group: 'User Management', enabled: true, critical: false },
  { key: 'returns',             label: 'Returns & Refunds',      description: 'Allow customers to request returns on delivered orders.',              group: 'User Management', enabled: true, critical: false },
  { key: 'notifications',       label: 'Notifications',          description: 'Send system and order notifications to users.',                        group: 'User Management', enabled: true, critical: false },
  { key: 'newsletter',          label: 'Newsletter Signup',      description: 'Show newsletter subscription form.',                                   group: 'Content & Listings', enabled: true, critical: false },
  { key: 'blog',                label: 'Blog',                   description: 'Show the blog section and articles.',                                  group: 'Content & Listings', enabled: true, critical: false },
  { key: 'contact_form',        label: 'Contact Form',           description: 'Allow users to submit contact enquiries.',                             group: 'Content & Listings', enabled: true, critical: false },
  { key: 'admin_reports',       label: 'Admin Reports & Analytics', description: 'Enable analytics and reporting in the admin panel.',               group: 'System',     enabled: true, critical: false },
];

async function seedFeatureFlags() {
  for (const flag of DEFAULT_FLAGS) {
    await FeatureFlag.findOneAndUpdate(
      { key: flag.key },
      { $setOnInsert: flag },
      { upsert: true, new: false }
    );
  }
}


// ── DB Indexes for performance ────────────────────────────────
async function ensureIndexes() {
  try {
    await Furniture.collection.createIndex({ featured: 1 });
    await Furniture.collection.createIndex({ category: 1 });
    await Furniture.collection.createIndex({ inStock: 1 });
    await Furniture.collection.createIndex({ price: 1 });
    await Order.collection.createIndex({ userId: 1, orderDate: -1 });
    await Order.collection.createIndex({ customerEmail: 1 });
    await Order.collection.createIndex({ status: 1 });
    await User.collection.createIndex({ email: 1 }, { unique: true });
    await User.collection.createIndex({ isPremium: 1 });
    console.log('DB indexes ensured');
  } catch (e) { console.error('Index error:', e.message); }
}

mongoose.connection.once('open', () => {
  ensureIndexes();
  seedFeatureFlags().catch(err => console.error('Feature flag seed error:', err.message));
  seedCategories().catch(err => console.error('Category seed error:', err.message));
  seedSubscriptionPlans().catch(err => console.error('Subscription plan seed error:', err.message));
  reloadRazorpay();
});

// GET all feature flags
app.get('/api/admin/feature-flags', async (req, res) => {
  try {
    const flags = await FeatureFlag.find().sort({ group: 1, label: 1 });
    res.json(flags);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET public feature flags (for frontend feature checks)
app.get('/api/feature-flags', async (req, res) => {
  try {
    const flags = await FeatureFlag.find({}, 'key enabled');
    const map = {};
    flags.forEach(f => { map[f.key] = f.enabled; });
    res.json(map);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// PATCH a single feature flag
app.patch('/api/admin/feature-flags/:key', async (req, res) => {
  try {
    const { enabled, updatedBy } = req.body;
    const flag = await FeatureFlag.findOneAndUpdate(
      { key: req.params.key },
      { enabled, updatedAt: new Date(), updatedBy: updatedBy || 'Admin' },
      { new: true }
    );
    if (!flag) return res.status(404).json({ message: 'Feature flag not found' });
    try {
      await AdminLog.create({
        action: `Feature "${flag.label}" ${enabled ? 'enabled' : 'disabled'} by ${updatedBy || 'Admin'}`,
        type: 'Settings', level: enabled ? 'success' : 'warning'
      });
    } catch (_) {}
    res.json(flag);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── SITE SETTINGS (generic key/value store) ───────────────────────────────────────
app.get('/api/admin/settings/:key', async (req, res) => {
  try {
    const doc = await SiteSettings.findOne({ key: req.params.key });
    res.json(doc ? doc.value : null);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/admin/settings/:key', async (req, res) => {
  try {
    const doc = await SiteSettings.findOneAndUpdate(
      { key: req.params.key },
      { value: req.body, updatedAt: new Date() },
      { upsert: true, new: true }
    );
    try { await AdminLog.create({ action: `Settings updated: ${req.params.key}`, type: 'Settings', level: 'info' }); } catch (_) {}
    res.json(doc.value);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── PAYMENT GATEWAY ─────────────────────────────────────────────────────────
// GET Razorpay config (masked)
app.get('/api/admin/payment-gateway', async (req, res) => {
  try {
    const doc = await SiteSettings.findOne({ key: 'payment_gateway' });
    const cfg = doc ? doc.value : {};
    res.json({
      keyId: cfg.keyId ? cfg.keyId.replace(/.(?=.{4})/g, '*') : '',
      keyIdFull: cfg.keyId || '',
      webhookSecret: cfg.webhookSecret ? '••••••••' : '',
      testMode: cfg.testMode !== undefined ? cfg.testMode : true,
      codEnabled: cfg.codEnabled !== undefined ? cfg.codEnabled : true,
      upiEnabled: cfg.upiEnabled !== undefined ? cfg.upiEnabled : true,
      cardEnabled: cfg.cardEnabled !== undefined ? cfg.cardEnabled : true,
      netBankingEnabled: cfg.netBankingEnabled !== undefined ? cfg.netBankingEnabled : true,
      emiEnabled: cfg.emiEnabled !== undefined ? cfg.emiEnabled : false,
      walletEnabled: cfg.walletEnabled !== undefined ? cfg.walletEnabled : true,
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// PUT Razorpay config
app.put('/api/admin/payment-gateway', async (req, res) => {
  try {
    const { keyId, keySecret, webhookSecret, testMode, codEnabled, upiEnabled, cardEnabled, netBankingEnabled, emiEnabled, walletEnabled } = req.body;
    const existing = await SiteSettings.findOne({ key: 'payment_gateway' });
    const prev = existing ? existing.value : {};
    const updated = {
      keyId: keyId || prev.keyId || '',
      keySecret: keySecret || prev.keySecret || '',
      webhookSecret: webhookSecret || prev.webhookSecret || '',
      testMode: testMode !== undefined ? testMode : (prev.testMode !== undefined ? prev.testMode : true),
      codEnabled: codEnabled !== undefined ? codEnabled : (prev.codEnabled !== undefined ? prev.codEnabled : true),
      upiEnabled: upiEnabled !== undefined ? upiEnabled : (prev.upiEnabled !== undefined ? prev.upiEnabled : true),
      cardEnabled: cardEnabled !== undefined ? cardEnabled : (prev.cardEnabled !== undefined ? prev.cardEnabled : true),
      netBankingEnabled: netBankingEnabled !== undefined ? netBankingEnabled : (prev.netBankingEnabled !== undefined ? prev.netBankingEnabled : true),
      emiEnabled: emiEnabled !== undefined ? emiEnabled : (prev.emiEnabled !== undefined ? prev.emiEnabled : false),
      walletEnabled: walletEnabled !== undefined ? walletEnabled : (prev.walletEnabled !== undefined ? prev.walletEnabled : true),
    };
    await SiteSettings.findOneAndUpdate(
      { key: 'payment_gateway' },
      { value: updated, updatedAt: new Date() },
      { upsert: true, new: true }
    );
    // Re-initialize Razorpay instance with new keys immediately
    if (updated.keyId && updated.keySecret) {
      razorpay = new Razorpay({ key_id: updated.keyId, key_secret: updated.keySecret });
      console.log(`Razorpay re-initialized — mode: ${updated.testMode ? 'TEST' : 'LIVE'}`);
    }
    try { await AdminLog.create({ action: `Payment gateway settings updated (${updated.testMode ? 'TEST' : 'LIVE'} mode)`, type: 'Settings', level: 'info' }); } catch (_) {}
    res.json({ message: 'Payment gateway settings saved' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET payment transactions (from orders)
app.get('/api/admin/payment-transactions', async (req, res) => {
  try {
    const orders = await Order.find(
      { paymentMethod: { $ne: 'cod' }, razorpayPaymentId: { $ne: '' } },
      'orderId customerName customerEmail total paymentMethod razorpayPaymentId razorpayOrderId status orderDate'
    ).sort({ orderDate: -1 }).limit(100);
    res.json(orders);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET payment stats
app.get('/api/admin/payment-stats', async (req, res) => {
  try {
    const [onlineOrders, codOrders, totalRevAgg, onlineRevAgg] = await Promise.all([
      Order.countDocuments({ paymentMethod: { $ne: 'cod' } }),
      Order.countDocuments({ paymentMethod: 'cod' }),
      Order.aggregate([{ $match: { status: { $in: ['completed','delivered','processing'] } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.aggregate([{ $match: { paymentMethod: { $ne: 'cod' }, status: { $in: ['completed','delivered','processing'] } } }, { $group: { _id: null, total: { $sum: '$total' } } }])
    ]);
    const methodAgg = await Order.aggregate([
      { $group: { _id: '$paymentMethod', count: { $sum: 1 }, revenue: { $sum: '$total' } } }
    ]);
    res.json({
      onlineOrders,
      codOrders,
      totalRevenue: totalRevAgg[0]?.total || 0,
      onlineRevenue: onlineRevAgg[0]?.total || 0,
      byMethod: methodAgg
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── TWO-FACTOR AUTHENTICATION ──────────────────────────────────────────────
// Send 2FA OTP to user's email
app.post('/api/2fa/send-otp', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ message: 'userId is required' });

    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!checkRateLimit(user.email + '_2fa', 3, 10 * 60 * 1000)) {
      return res.status(429).json({ message: 'Too many requests. Please wait before trying again.' });
    }

    await OTP.deleteMany({ email: user.email + '_2fa' });

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = crypto.createHash('sha256').update(otpCode).digest('hex');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await OTP.create({ email: user.email + '_2fa', otp: hashedOtp, expiresAt });

    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <div style="background:linear-gradient(135deg,#8B5E3C,#5C3D2E);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
          <h1 style="margin:0;font-size:24px">Two-Factor Authentication</h1>
          <p style="margin:8px 0 0;opacity:.85">Aura Vista Furniture</p>
        </div>
        <div style="padding:30px;background:#fafafa;border:1px solid #eee;border-radius:0 0 8px 8px">
          <p>Hello <strong>${user.fullname}</strong>,</p>
          <p>Your verification code to ${user.settings?.privacy?.twoFactorAuth ? 'disable' : 'enable'} Two-Factor Authentication is:</p>
          <div style="text-align:center;margin:30px 0">
            <div style="display:inline-block;background:#f3f4f6;border:2px dashed #8B5E3C;border-radius:12px;padding:20px 40px">
              <span style="font-size:36px;font-weight:700;letter-spacing:10px;color:#8B5E3C">${otpCode}</span>
            </div>
          </div>
          <p style="color:#666;font-size:13px">This code expires in <strong>10 minutes</strong>.</p>
          <p style="color:#666;font-size:13px">If you did not request this, please ignore this email.</p>
        </div>
      </div>`;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `"Aura Vista Furniture" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Your 2FA Verification Code — Aura Vista Furniture',
      html: emailHtml
    });

    res.json({ message: 'OTP sent to your email.', email: user.email.replace(/(.{2}).+(@.+)/, '$1***$2') });
  } catch (error) {
    console.error('2FA send OTP error:', error);
    res.status(500).json({ message: 'Failed to send OTP. Please try again.' });
  }
});

// Verify 2FA OTP and toggle twoFactorAuth
app.post('/api/2fa/verify-otp', async (req, res) => {
  try {
    const { userId, otp } = req.body;
    if (!userId || !otp) return res.status(400).json({ message: 'userId and otp are required' });

    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const otpRecord = await OTP.findOne({ email: user.email + '_2fa', used: false });
    if (!otpRecord) return res.status(400).json({ message: 'Invalid or expired OTP. Please request a new one.' });

    if (new Date() > otpRecord.expiresAt) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    if (otpRecord.attempts >= 5) {
      await OTP.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({ message: 'Too many incorrect attempts. Please request a new OTP.' });
    }

    const hashedInput = crypto.createHash('sha256').update(otp.trim()).digest('hex');
    if (hashedInput !== otpRecord.otp) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ message: `Invalid OTP. ${5 - otpRecord.attempts} attempt(s) remaining.` });
    }

    await OTP.deleteOne({ _id: otpRecord._id });

    // Toggle 2FA
    const current2FA = user.settings?.privacy?.twoFactorAuth || false;
    const newValue = !current2FA;
    
    // If disabling 2FA, clear all trusted devices
    if (!newValue) {
      user.trustedDevices = [];
    }
    
    await updateUserById(userId, { 
      'settings.privacy.twoFactorAuth': newValue,
      ...(newValue ? {} : { trustedDevices: [] })
    });

    res.json({ 
      message: `Two-Factor Authentication ${newValue ? 'enabled' : 'disabled'} successfully.`, 
      twoFactorAuth: newValue 
    });
  } catch (error) {
    console.error('2FA verify OTP error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Update 2FA method (every_login or new_device)
app.put('/api/2fa/method', async (req, res) => {
  try {
    const { userId, method } = req.body;
    if (!userId || !method) return res.status(400).json({ message: 'userId and method are required' });
    if (!['every_login', 'new_device'].includes(method)) {
      return res.status(400).json({ message: 'Invalid method. Must be "every_login" or "new_device"' });
    }

    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    await updateUserById(userId, { 'settings.privacy.twoFactorMethod': method });

    res.json({ 
      message: '2FA method updated successfully', 
      method 
    });
  } catch (error) {
    console.error('2FA method update error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get trusted devices
app.get('/api/2fa/devices/:userId', async (req, res) => {
  try {
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Filter out expired devices
    const activeDevices = (user.trustedDevices || []).filter(
      d => new Date(d.expiresAt) > new Date()
    );

    res.json(activeDevices);
  } catch (error) {
    console.error('Get devices error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Remove trusted device
app.delete('/api/2fa/devices/:userId/:deviceId', async (req, res) => {
  try {
    const { userId, deviceId } = req.params;
    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.trustedDevices = (user.trustedDevices || []).filter(d => d.deviceId !== deviceId);
    await user.save();

    res.json({ message: 'Device removed successfully' });
  } catch (error) {
    console.error('Remove device error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Remove all trusted devices
app.delete('/api/2fa/devices/:userId', async (req, res) => {
  try {
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.trustedDevices = [];
    await user.save();

    res.json({ message: 'All devices removed successfully' });
  } catch (error) {
    console.error('Remove all devices error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// ─── CONTACT FORM (public) ───────────────────────────────────────────────────
app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, phone, subject, category, message } = req.body;
    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      return res.status(400).json({ message: 'Name, email and message are required.' });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    const msg = await ContactMessage.create({ name: name.trim(), email: email.trim().toLowerCase(), phone: phone || '', subject: subject || '', category: category || '', message: message.trim() });
    try { await AdminLog.create({ action: `New contact message from ${email}`, type: 'Settings', level: 'info' }); } catch (_) {}
    try {
      await Notification.create({
        title: 'New Contact Message',
        body: `${name} (${email}) sent a message: "${message.substring(0, 80)}${message.length > 80 ? '...' : ''}"`,
        type: 'System', icon: 'system'
      });
    } catch (_) {}
    res.status(201).json({ message: 'Message sent successfully! We will get back to you within 24 hours.', id: msg._id });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── ADMIN — CONTACT MESSAGES ─────────────────────────────────────────────────
app.get('/api/admin/messages', async (req, res) => {
  try {
    const msgs = await ContactMessage.find().sort({ createdAt: -1 }).lean();
    // Enrich each message with the sender's profile image if they have an account
    const enriched = await Promise.all(msgs.map(async (m) => {
      const user = await User.findOne({ email: m.email }).select('profileImage').lean();
      return { ...m, userProfileImage: user?.profileImage || '' };
    }));
    res.json(enriched);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/admin/messages/:id', async (req, res) => {
  try {
    const msg = await ContactMessage.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!msg) return res.status(404).json({ message: 'Message not found' });
    res.json(msg);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/admin/messages/:id', async (req, res) => {
  try {
    await ContactMessage.findByIdAndDelete(req.params.id);
    res.json({ message: 'Message deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── SUBSCRIPTION PLANS (public) ────────────────────────────────────────────
app.get('/api/subscription/plans', async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find({ isActive: true });
    res.json(plans);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── CREATE SUBSCRIPTION ORDER ───────────────────────────────────────────────
app.post('/api/subscription/create-order', async (req, res) => {
  try {
    const { userId, planType } = req.body;
    if (!userId || !planType) return res.status(400).json({ message: 'userId and planType are required' });

    const plan = await SubscriptionPlan.findOne({ planType, isActive: true });
    if (!plan) return res.status(404).json({ message: 'Plan not found' });

    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const receipt = `sub_${userId}_${Date.now()}`;
    const razorpayOrder = await razorpay.orders.create({
      amount: plan.price * 100,
      currency: 'INR',
      receipt,
      notes: { userId: String(userId), planType }
    });

    // Create pending subscription record
    await Subscription.create({
      userId: user._id,
      planType,
      amount: plan.price,
      orderId: razorpayOrder.id,
      status: 'pending'
    });

    res.json({
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      key: process.env.RAZORPAY_KEY_ID,
      planName: plan.name,
      planType,
      price: plan.price
    });
  } catch (e) {
    console.error('Subscription create-order error:', e);
    res.status(500).json({ message: e.message });
  }
});

// ─── VERIFY SUBSCRIPTION PAYMENT ─────────────────────────────────────────────
app.post('/api/subscription/verify-payment', async (req, res) => {
  try {
    const { userId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    if (!userId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ message: 'Missing payment verification data' });
    }

    // Verify signature
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSig !== razorpaySignature) {
      await Subscription.findOneAndUpdate(
        { orderId: razorpayOrderId },
        { status: 'failed', paymentId: razorpayPaymentId }
      );
      return res.status(400).json({ message: 'Invalid payment signature' });
    }

    const sub = await Subscription.findOne({ orderId: razorpayOrderId });
    if (!sub) return res.status(404).json({ message: 'Subscription record not found' });

    const plan = await SubscriptionPlan.findOne({ planType: sub.planType });
    const startDate = new Date();
    const expiryDate = new Date(startDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

    // Update subscription record
    sub.status = 'success';
    sub.paymentId = razorpayPaymentId;
    sub.signature = razorpaySignature;
    sub.startDate = startDate;
    sub.expiryDate = expiryDate;
    await sub.save();

    // Update user premium fields
    const user = await findUserById(userId);
    await User.findByIdAndUpdate(user._id, {
      isPremium: true,
      premiumPlan: sub.planType,
      premiumExpiry: expiryDate
    });

    // Send confirmation email
    try {
      const updatedUser = await User.findById(user._id);
      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: updatedUser.email,
        subject: '🎉 Welcome to Aura Vista Premium!',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
            <div style="background:linear-gradient(135deg,#B8860B,#FFD700);padding:30px;text-align:center;color:white;border-radius:8px 8px 0 0">
              <h1 style="margin:0;font-size:26px">👑 You're Now Premium!</h1>
              <p style="margin:8px 0 0;opacity:.9">Aura Vista Furniture</p>
            </div>
            <div style="padding:30px;background:#fafafa;border:1px solid #eee;border-radius:0 0 8px 8px">
              <p>Hello <strong>${updatedUser.fullname}</strong>,</p>
              <p>Your <strong>${plan.name}</strong> subscription is now active.</p>
              <table style="width:100%;border-collapse:collapse;margin:20px 0">
                <tr><td style="padding:8px;border:1px solid #ddd;background:#f9f9f9"><strong>Plan</strong></td><td style="padding:8px;border:1px solid #ddd">${plan.name}</td></tr>
                <tr><td style="padding:8px;border:1px solid #ddd;background:#f9f9f9"><strong>Amount Paid</strong></td><td style="padding:8px;border:1px solid #ddd">₹${sub.amount}</td></tr>
                <tr><td style="padding:8px;border:1px solid #ddd;background:#f9f9f9"><strong>Valid Until</strong></td><td style="padding:8px;border:1px solid #ddd">${expiryDate.toDateString()}</td></tr>
                <tr><td style="padding:8px;border:1px solid #ddd;background:#f9f9f9"><strong>Payment ID</strong></td><td style="padding:8px;border:1px solid #ddd">${razorpayPaymentId}</td></tr>
              </table>
              <div style="text-align:center;margin:25px 0">
                <a href="${process.env.FRONTEND_URL}/premium" style="background:linear-gradient(135deg,#B8860B,#FFD700);color:white;padding:14px 32px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block">Explore Premium Benefits</a>
              </div>
            </div>
          </div>`
      });
    } catch (emailErr) { console.error('Premium email failed:', emailErr.message); }

    try {
      await AdminLog.create({ action: `User ${user.email} subscribed to ${sub.planType} plan (₹${sub.amount})`, type: 'User', level: 'success' });
      await Notification.create({ title: 'New Premium Subscription', body: `${user.fullname || user.email} subscribed to ${plan.name} for ₹${sub.amount}.`, type: 'System', icon: 'system' });
      await createUserNotification(user._id,
        `👑 Welcome to Premium! Your ${plan.name} is now active until ${expiryDate.toDateString()}.`,
        'premium', '/premium');
    } catch (_) {}

    res.json({ message: 'Subscription activated successfully', expiryDate, planType: sub.planType });
  } catch (e) {
    console.error('Subscription verify-payment error:', e);
    res.status(500).json({ message: e.message });
  }
});

// ─── SUBSCRIPTION STATUS ──────────────────────────────────────────────────────
app.get('/api/subscription/status/:userId', async (req, res) => {
  try {
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const now = new Date();
    const isPremium = user.isPremium && user.premiumExpiry && new Date(user.premiumExpiry) > now;

    // Auto-expire if past expiry
    if (user.isPremium && user.premiumExpiry && new Date(user.premiumExpiry) <= now) {
      await User.findByIdAndUpdate(user._id, { isPremium: false, premiumPlan: '', premiumExpiry: null });
    }

    const lastSub = await Subscription.findOne({ userId: user._id, status: 'success' }).sort({ createdAt: -1 });

    res.json({
      isPremium: !!isPremium,
      premiumPlan: isPremium ? user.premiumPlan : null,
      premiumExpiry: isPremium ? user.premiumExpiry : null,
      preferredMode: isPremium ? (user.preferredMode || 'standard') : 'standard',
      lastSubscription: lastSub || null
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── CANCEL SUBSCRIPTION ─────────────────────────────────────────────────────
app.post('/api/subscription/cancel', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ message: 'userId is required' });
    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    await User.findByIdAndUpdate(user._id, { isPremium: false, premiumPlan: '', premiumExpiry: null });
    try { await AdminLog.create({ action: `User ${user.email} cancelled premium subscription`, type: 'User', level: 'info' }); } catch (_) {}
    res.json({ message: 'Subscription cancelled successfully' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── PREMIUM MIDDLEWARE ───────────────────────────────────────────────────────
function checkPremiumAccess(req, res, next) {
  const userId = req.params.userId || req.body.userId || req.query.userId;
  if (!userId) return res.status(401).json({ message: 'Authentication required' });
  findUserById(userId).then(user => {
    if (!user) return res.status(404).json({ message: 'User not found' });
    const isPremium = user.isPremium && user.premiumExpiry && new Date(user.premiumExpiry) > new Date();
    if (!isPremium) return res.status(403).json({ message: 'Premium subscription required', requiresPremium: true });
    req.user = user;
    next();
  }).catch(e => res.status(500).json({ message: e.message }));
}

// ─── ADMIN: SUBSCRIPTION DASHBOARD ───────────────────────────────────────────
app.get('/api/admin/subscriptions', async (req, res) => {
  try {
    const subs = await Subscription.find({ status: 'success' })
      .populate('userId', 'fullname email')
      .sort({ createdAt: -1 });
    res.json(subs);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/admin/subscriptions/stats', async (req, res) => {
  try {
    const now = new Date();
    const [totalPremium, activeMonthly, activeYearly, totalRevAgg, allSubs] = await Promise.all([
      User.countDocuments({ isPremium: true, premiumExpiry: { $gt: now } }),
      User.countDocuments({ isPremium: true, premiumPlan: 'monthly', premiumExpiry: { $gt: now } }),
      User.countDocuments({ isPremium: true, premiumPlan: 'yearly', premiumExpiry: { $gt: now } }),
      Subscription.aggregate([{ $match: { status: 'success' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Subscription.find({ status: 'success' }).sort({ createdAt: -1 }).limit(10).populate('userId', 'fullname email')
    ]);
    const expiredCount = await User.countDocuments({ isPremium: false, premiumExpiry: { $lt: now, $ne: null } });
    res.json({
      totalPremium,
      activeMonthly,
      activeYearly,
      expiredCount,
      totalRevenue: totalRevAgg[0]?.total || 0,
      recentSubscriptions: allSubs
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// Admin: manually upgrade/downgrade user
app.put('/api/admin/subscriptions/user/:userId', async (req, res) => {
  try {
    const { isPremium, planType } = req.body;
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (isPremium) {
      const plan = await SubscriptionPlan.findOne({ planType: planType || 'monthly' });
      const expiry = new Date(Date.now() + (plan?.durationDays || 30) * 24 * 60 * 60 * 1000);
      await User.findByIdAndUpdate(user._id, { isPremium: true, premiumPlan: planType || 'monthly', premiumExpiry: expiry });
      try { await AdminLog.create({ action: `Admin manually upgraded ${user.email} to ${planType || 'monthly'} premium`, type: 'User', level: 'success' }); } catch (_) {}
      res.json({ message: 'User upgraded to premium', premiumExpiry: expiry });
    } else {
      await User.findByIdAndUpdate(user._id, { isPremium: false, premiumPlan: '', premiumExpiry: null });
      try { await AdminLog.create({ action: `Admin manually downgraded ${user.email} from premium`, type: 'User', level: 'warning' }); } catch (_) {}
      res.json({ message: 'User downgraded from premium' });
    }
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// Admin: manage plans
app.get('/api/admin/subscription-plans', async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find();
    res.json(plans);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/admin/subscription-plans/:id', async (req, res) => {
  try {
    const plan = await SubscriptionPlan.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!plan) return res.status(404).json({ message: 'Plan not found' });
    try { await AdminLog.create({ action: `Subscription plan updated: ${plan.name}`, type: 'Settings', level: 'info' }); } catch (_) {}
    res.json(plan);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── PREFERRED MODE (premium/standard toggle persistence) ───────────────────
app.put('/api/user/preferred-mode', async (req, res) => {
  try {
    const { userId, mode } = req.body;
    if (!userId || !['standard', 'premium'].includes(mode)) {
      return res.status(400).json({ message: 'userId and valid mode (standard|premium) are required' });
    }
    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    // Security: only premium users can set premium mode
    const isPremium = user.isPremium && user.premiumExpiry && new Date(user.premiumExpiry) > new Date();
    const resolvedMode = (mode === 'premium' && !isPremium) ? 'standard' : mode;
    await User.findByIdAndUpdate(user._id, { preferredMode: resolvedMode });
    res.json({ mode: resolvedMode });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/user/preferred-mode/:userId', async (req, res) => {
  try {
    const user = await findUserById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const isPremium = user.isPremium && user.premiumExpiry && new Date(user.premiumExpiry) > new Date();
    // If user lost premium, force standard
    const mode = (user.preferredMode === 'premium' && !isPremium) ? 'standard' : (user.preferredMode || 'standard');
    res.json({ mode, isPremium: !!isPremium });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ─── USER NOTIFICATIONS ──────────────────────────────────────────────────────
// Middleware: verify user JWT or Google OAuth token
function verifyUserToken(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return res.status(401).json({ message: 'Authentication required' });

  // Google OAuth token — resolve user by googleId (sub)
  if (token.startsWith('google-')) {
    const googleSub = token.slice(7);
    User.findOne({ googleId: googleSub })
      .then(user => {
        if (!user) return res.status(401).json({ message: 'Google user not found' });
        req.userId = user._id;
        next();
      })
      .catch(() => res.status(500).json({ message: 'Internal server error' }));
    return;
  }

  // Standard JWT
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// PUT /api/user/notifications/read-all — MUST be before /:id/read to avoid route conflict
app.put('/api/user/notifications/read-all', verifyUserToken, async (req, res) => {
  try {
    await UserNotification.updateMany({ userId: req.userId, isRead: false }, { isRead: true });
    res.json({ message: 'All notifications marked as read' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET /api/user/notifications — fetch latest 20 for logged-in user
app.get('/api/user/notifications', verifyUserToken, async (req, res) => {
  try {
    const notifs = await UserNotification.find({ userId: req.userId })
      .sort({ createdAt: -1 }).limit(20).lean();
    res.json(notifs);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// POST /api/user/notifications — create a notification
app.post('/api/user/notifications', verifyUserToken, async (req, res) => {
  try {
    const { message, type, link } = req.body;
    if (!message) return res.status(400).json({ message: 'message is required' });
    const notif = await UserNotification.create({ userId: req.userId, message, type: type || 'system', link: link || '' });
    res.status(201).json(notif);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// PUT /api/user/notifications/:id/read — mark single as read
app.put('/api/user/notifications/:id/read', verifyUserToken, async (req, res) => {
  try {
    const notif = await UserNotification.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { isRead: true }, { new: true }
    );
    if (!notif) return res.status(404).json({ message: 'Notification not found' });
    res.json(notif);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// Internal helper: create a user notification (called from order/subscription flows)
async function createUserNotification(userId, message, type = 'system', link = '') {
  try {
    if (!userId) return;
    const resolvedId = isValidObjectId(String(userId)) ? userId : null;
    if (!resolvedId) return;
    await UserNotification.create({ userId: resolvedId, message, type, link });
  } catch (_) {}
}

// Export for Vercel serverless; also listen locally when not in serverless env
if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
