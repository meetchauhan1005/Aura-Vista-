require('dotenv').config();
const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  code:               { type: String, required: true, unique: true, uppercase: true },
  description:        { type: String, required: true },
  discountType:       { type: String, enum: ['percentage', 'fixed'], required: true },
  discountValue:      { type: Number, required: true },
  minPurchase:        { type: Number, default: 0 },
  maxDiscount:        { type: Number },
  validFrom:          { type: Date, required: true },
  validUntil:         { type: Date, required: true },
  usageLimit:         { type: Number, default: null },
  usedCount:          { type: Number, default: 0 },
  isActive:           { type: Boolean, default: true },
  applicableCategories: [String],
  createdAt:          { type: Date, default: Date.now }
});

const Coupon = mongoose.model('Coupon', couponSchema);

const now   = new Date();
const plus1 = (months) => new Date(now.getFullYear(), now.getMonth() + months, now.getDate());

const coupons = [
  {
    code: 'WELCOME10',
    description: '10% off on your first order',
    discountType: 'percentage',
    discountValue: 10,
    minPurchase: 5000,
    maxDiscount: 2000,
    validFrom: now,
    validUntil: plus1(6),
    usageLimit: 500,
    isActive: true
  },
  {
    code: 'FLAT500',
    description: 'Flat ₹500 off on orders above ₹10,000',
    discountType: 'fixed',
    discountValue: 500,
    minPurchase: 10000,
    validFrom: now,
    validUntil: plus1(3),
    usageLimit: 300,
    isActive: true
  },
  {
    code: 'FLAT1000',
    description: 'Flat ₹1,000 off on orders above ₹25,000',
    discountType: 'fixed',
    discountValue: 1000,
    minPurchase: 25000,
    validFrom: now,
    validUntil: plus1(3),
    usageLimit: 200,
    isActive: true
  },
  {
    code: 'SAVE15',
    description: '15% off on orders above ₹15,000',
    discountType: 'percentage',
    discountValue: 15,
    minPurchase: 15000,
    maxDiscount: 3000,
    validFrom: now,
    validUntil: plus1(4),
    usageLimit: 150,
    isActive: true
  },
  {
    code: 'BEDROOM20',
    description: '20% off on Bedroom Furniture',
    discountType: 'percentage',
    discountValue: 20,
    minPurchase: 8000,
    maxDiscount: 5000,
    validFrom: now,
    validUntil: plus1(2),
    usageLimit: 100,
    applicableCategories: ['Bedroom Furniture'],
    isActive: true
  },
  {
    code: 'SOFA2500',
    description: 'Flat ₹2,500 off on Sofas & Seating above ₹30,000',
    discountType: 'fixed',
    discountValue: 2500,
    minPurchase: 30000,
    validFrom: now,
    validUntil: plus1(2),
    usageLimit: 80,
    applicableCategories: ['Sofas & Seating'],
    isActive: true
  },
  {
    code: 'FESTIVE25',
    description: '25% off sitewide — Festive Season Sale',
    discountType: 'percentage',
    discountValue: 25,
    minPurchase: 20000,
    maxDiscount: 7500,
    validFrom: now,
    validUntil: plus1(1),
    usageLimit: 250,
    isActive: true
  },
  {
    code: 'NEWUSER200',
    description: 'Flat ₹200 off for new users — no minimum',
    discountType: 'fixed',
    discountValue: 200,
    minPurchase: 0,
    validFrom: now,
    validUntil: plus1(12),
    usageLimit: 1000,
    isActive: true
  },
  {
    code: 'DININGDEAL',
    description: '12% off on Dining & Kitchen orders above ₹12,000',
    discountType: 'percentage',
    discountValue: 12,
    minPurchase: 12000,
    maxDiscount: 2500,
    validFrom: now,
    validUntil: plus1(3),
    usageLimit: 120,
    applicableCategories: ['Dining & Kitchen'],
    isActive: true
  },
  {
    code: 'BIGBUY5000',
    description: 'Flat ₹5,000 off on orders above ₹75,000',
    discountType: 'fixed',
    discountValue: 5000,
    minPurchase: 75000,
    validFrom: now,
    validUntil: plus1(6),
    usageLimit: 50,
    isActive: true
  }
];

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  let inserted = 0, skipped = 0;
  for (const c of coupons) {
    try {
      await Coupon.findOneAndUpdate(
        { code: c.code },
        { $setOnInsert: c },
        { upsert: true, new: false }
      );
      inserted++;
      console.log(`✔  ${c.code}`);
    } catch (e) {
      skipped++;
      console.log(`✖  ${c.code} — ${e.message}`);
    }
  }

  console.log(`\nDone — ${inserted} coupons seeded, ${skipped} skipped.`);
  await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });
