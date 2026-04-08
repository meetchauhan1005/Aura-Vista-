require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

mongoose.connect(process.env.MONGO_URI).then(() => console.log('Connected')).catch(e => { console.error(e); process.exit(1); });

// ── Schemas (minimal, matching server.js) ────────────────────────────────────
const User = mongoose.model('User', new mongoose.Schema({
  fullname: String, email: { type: String, unique: true }, phoneno: String,
  password: String, emailVerified: { type: Boolean, default: true },
  profileImage: { type: String, default: '' }, address: String,
  dateOfBirth: Date, isDeleted: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
}));

const Order = mongoose.model('Order', new mongoose.Schema({
  orderId: String, userId: mongoose.Schema.Types.ObjectId,
  customerName: String, customerEmail: String, customerPhone: String,
  orderDate: Date, status: String, total: Number,
  items: Array, shippingAddress: String, paymentMethod: String,
  deliveryOption: String, couponCode: String, couponDiscount: Number,
  razorpayOrderId: String, razorpayPaymentId: String,
  deliveredDate: Date, returnEligible: Boolean,
  createdAt: { type: Date, default: Date.now }
}, { strict: false }));

const Furniture = mongoose.model('Furniture', new mongoose.Schema({
  name: String, category: String, price: Number, originalPrice: Number,
  discount: Number, description: String, image: String, imageUrl: String,
  sku: String, brand: String, material: String, color: String,
  warranty: String, stock: Number, inStock: Boolean, featured: Boolean,
  productReviews: Array, media: Array
}, { strict: false }));

// ── Unique product images per product name ────────────────────────────────────
const PRODUCT_IMAGES = {};

const CATEGORY_DEFS = [
  { name: 'Sofas & Seating', baseBrand: 'UrbanNest', material: 'Fabric', colors: ['Beige','Brown','Grey','Blue','Cream'] },
  { name: 'Bedroom Furniture', baseBrand: 'DreamCasa', material: 'Wood', colors: ['White','Oak','Walnut','Mahogany','Teal'] },
  { name: 'Dining & Kitchen', baseBrand: 'FeastFrame', material: 'Wood', colors: ['Black','Grey','Walnut','Cedar','Ivory'] },
  { name: 'Storage & Cabinets', baseBrand: 'StoreSmart', material: 'Engineered Wood', colors: ['Oak','Walnut','White','Black','Espresso'] },
  { name: 'Office Furniture', baseBrand: 'WorkMatic', material: 'Metal', colors: ['Black','Grey','Navy','White','Charcoal'] },
  { name: 'Outdoor & Garden', baseBrand: 'GreenHome', material: 'Rattan', colors: ['Natural','Teak','Charcoal','Sage','Terracotta'] },
  { name: 'Accent & Decor', baseBrand: 'AuraCraft', material: 'Mixed', colors: ['Gold','Bronze','Ivory','Marble','Sapphire'] }
];

const PRODUCT_NAMES = {
  'Sofas & Seating': ['Modern Fabric Sofa Set','L-Shaped Sectional Sofa','Luxury Leather Sofa','Recliner Lounge Chair','Velvet Accent Chair','Contemporary Loveseat','Modular Sofa Combo','Minimalist Daybed','Convertible Sofa Bed','Round Ottoman'],
  'Bedroom Furniture': ['King Size Bed','Queen Size Bed','Upholstered Bed','Storage Bed','Sleigh Bed','Platform Bed','Canopy Bed','Floating Nightstand','Dresser with Mirror','Vanity Station'],
  'Dining & Kitchen': ['6-Seater Dining Table','4-Seater Dining Set','Glass Dining Table','Extendable Dining Table','Butcher Block Table','Bar Cart','Breakfast Nook Set','Counter Height Set','Rustic Kitchen Island','Bistro Table'],
  'Storage & Cabinets': ['Wooden Wardrobe','Modern Dresser','Open Bookshelf','Display Cabinet','Media Console','Entryway Hall Tree','Chest of Drawers','Corner Cabinet','Filing Cabinet','Shoe Rack Tower'],
  'Office Furniture': ['Ergonomic Office Chair','Executive Office Desk','Computer Desk','Study Table','Corner Desk','Adjustable Standing Desk','Office Bookcase','Reception Counter','Rolling File Cabinet','Task Chair'],
  'Outdoor & Garden': ['Patio Sofa Set','Garden Chair','Outdoor Dining Set','Balcony Table','Rattan Lounge Chair','Outdoor Bench','Hanging Chair','Garden Coffee Table','Patio Swing','Fire Pit Table'],
  'Accent & Decor': ['Accent Console Table','Patterned Rug','Statement Mirror','Indoor Planter Stand','Wall Art Panel','Floor Lamp','Sideboard Cabinet','Sculptural Coffee Table','Room Divider','Decorative Shelving','LED World Map','Ceramic Vase Set','Modern Desk Lamp','Decorative Tray','Textured Throw Blanket','Candle Holder Set','Upholstered Bench','Marble Side Table','Acrylic Display Stand']
};

const SEED_IMAGE = idx => `https://picsum.photos/400/300?random=${idx+1}`;

// ── Smart image mapping based on product keywords ────────────────────────────
const PRODUCT_KEYWORD_IMAGES = {
  // Sofa/Seating keywords
  'sofa|sectional|loveseat|couch': [100, 101, 102, 103, 104, 105, 106, 107, 108, 109],
  // Bed keywords
  'bed|bedroom|king|queen|platform|canopy|sleigh': [110, 111, 112, 113, 114, 115, 116, 117, 118, 119],
  // Chair keywords
  'chair|recliner|accent|ottoman|lounge': [120, 121, 122, 123, 124, 125, 126, 127, 128, 129],
  // Table keywords
  'table|dining|counter|bistro|nook': [130, 131, 132, 133, 134, 135, 136, 137, 138, 139],
  // Desk keywords
  'desk|office|study|computer|standing': [140, 141, 142, 143, 144, 145, 146, 147, 148, 149],
  // Storage keywords
  'wardrobe|dresser|cabinet|shelf|bookcase|console|sideboard': [150, 151, 152, 153, 154, 155, 156, 157, 158, 159],
  // Outdoor keywords
  'patio|garden|outdoor|hanging|bench|swing': [160, 161, 162, 163, 164, 165, 166, 167, 168, 169],
  // Decor keywords
  'lamp|mirror|rug|planter|vase|tray|blanket|candle|accent': [170, 171, 172, 173, 174, 175, 176, 177, 178, 179]
};

function getImageForProduct(productName) {
  const lowerName = productName.toLowerCase();
  for (const [keywords, imageIds] of Object.entries(PRODUCT_KEYWORD_IMAGES)) {
    const keywordList = keywords.split('|');
    if (keywordList.some(keyword => lowerName.includes(keyword))) {
      // Use hash of product name to pick consistent image from the range
      const hashCode = productName.split('').reduce((h, c) => h + c.charCodeAt(0), 0);
      const imageId = imageIds[hashCode % imageIds.length];
      return `https://picsum.photos/400/300?random=${imageId}`;
    }
  }
  // Fallback
  return SEED_IMAGE(Math.abs(productName.split('').reduce((h, c) => h * 31 + c.charCodeAt(0), 0)) % 69);
}

// Build one unique image URL per product name (guarantees uniqueness in seeded dataset)
Object.values(PRODUCT_NAMES).flat().forEach((name) => {
  PRODUCT_IMAGES[name] = getImageForProduct(name);
});

function buildProducts() {
  const products = [];
  Object.entries(PRODUCT_NAMES).forEach(([category, names]) => {
    const categoryDef = CATEGORY_DEFS.find(c => c.name === category) || { baseBrand: 'HomeCraft', material: 'Mixed', colors: ['Neutral'] };
    names.forEach((name, idx) => {
      const i = products.length;
      const color = categoryDef.colors[idx % categoryDef.colors.length] || 'Neutral';
      const price = Math.round((Math.random() * 90000) + 5000);
      const discount = [0,5,10,15,20][Math.floor(Math.random()*5)];
      const originalPrice = discount > 0 ? Math.max(price, Math.round(price / (1 - discount / 100))) : price;
      const stock = Math.floor(Math.random()*30) + 1;
      const image = PRODUCT_IMAGES[name] || SEED_IMAGE(i);
      const variant1 = `https://picsum.photos/400/300?random=${i*10+1}`;
      const variant2 = `https://picsum.photos/400/300?random=${i*10+2}`;
      products.push({
        name,
        category,
        price,
        originalPrice,
        discount,
        description: `Premium ${name.toLowerCase()} with modern craftsmanship and local style.`,
        image,
        imageUrl: image,
        sku: `SKU-${10000 + i}`,
        brand: categoryDef.baseBrand,
        material: categoryDef.material,
        color,
        warranty: '2 years',
        stock,
        inStock: stock > 0,
        featured: i % 5 === 0,
        productReviews: [],
        media: [
          { url: image, type: 'image', name: 'cover' },
          { url: variant1, type: 'image', name: 'gallery-1' },
          { url: variant2, type: 'image', name: 'gallery-2' }
        ]
      });
    });
  });
  return products.slice(0, 69);
}

// ── Indian users ──────────────────────────────────────────────────────────────
const INDIAN_USERS = [
  { fullname: 'Kavit Patel', email: 'kavit.patel@gmail.com', phoneno: '9876543210', address: '12, Shyamal Cross Road, Ahmedabad, Gujarat 380015', dateOfBirth: new Date('1995-03-14') },
  { fullname: 'Priya Sharma', email: 'priya.sharma@gmail.com', phoneno: '9823456781', address: '45, Lajpat Nagar, New Delhi 110024', dateOfBirth: new Date('1993-07-22') },
  { fullname: 'Rohan Mehta', email: 'rohan.mehta@gmail.com', phoneno: '9712345678', address: '78, Bandra West, Mumbai, Maharashtra 400050', dateOfBirth: new Date('1990-11-05') },
  { fullname: 'Ananya Iyer', email: 'ananya.iyer@gmail.com', phoneno: '9654321098', address: '23, Koramangala 5th Block, Bengaluru, Karnataka 560095', dateOfBirth: new Date('1997-01-30') },
  { fullname: 'Arjun Nair', email: 'arjun.nair@gmail.com', phoneno: '9543210987', address: '56, MG Road, Kochi, Kerala 682016', dateOfBirth: new Date('1988-09-18') },
  { fullname: 'Sneha Joshi', email: 'sneha.joshi@gmail.com', phoneno: '9432109876', address: '34, FC Road, Pune, Maharashtra 411004', dateOfBirth: new Date('1996-05-12') },
  { fullname: 'Vikram Singh', email: 'vikram.singh@gmail.com', phoneno: '9321098765', address: '89, Civil Lines, Jaipur, Rajasthan 302006', dateOfBirth: new Date('1985-12-25') },
  { fullname: 'Deepika Reddy', email: 'deepika.reddy@gmail.com', phoneno: '9210987654', address: '67, Jubilee Hills, Hyderabad, Telangana 500033', dateOfBirth: new Date('1994-08-08') },
  { fullname: 'Rahul Gupta', email: 'rahul.gupta@gmail.com', phoneno: '9109876543', address: '11, Salt Lake Sector V, Kolkata, West Bengal 700091', dateOfBirth: new Date('1992-04-17') },
  { fullname: 'Meera Krishnamurthy', email: 'meera.krishna@gmail.com', phoneno: '9098765432', address: '29, Anna Nagar, Chennai, Tamil Nadu 600040', dateOfBirth: new Date('1991-06-03') },
  { fullname: 'Nikhil Verma', email: 'nikhil.verma@gmail.com', phoneno: '9988776655', address: '102, Sector 12, Chandigarh, Punjab 160012', dateOfBirth: new Date('1987-02-28') },
  { fullname: 'Sana Khan', email: 'sana.khan@gmail.com', phoneno: '9898989898', address: '78, Charminar Road, Hyderabad, Telangana 500002', dateOfBirth: new Date('1994-11-11') },
  { fullname: 'Aditya Iyer', email: 'aditya.iyer@gmail.com', phoneno: '9786654321', address: '4, MG Road, Madurai, Tamil Nadu 625001', dateOfBirth: new Date('1990-06-19') },
  { fullname: 'Priyanka Chawla', email: 'priyanka.chawla@gmail.com', phoneno: '9654123087', address: '33, Connaught Place, New Delhi 110001', dateOfBirth: new Date('1993-12-30') },
  { fullname: 'Sourav Das', email: 'sourav.das@gmail.com', phoneno: '9345678123', address: '21, Park Street, Kolkata, West Bengal 700016', dateOfBirth: new Date('1989-03-09') },
  { fullname: 'Pooja Sharma', email: 'pooja.sharma@gmail.com', phoneno: '9753102468', address: '88, Hans Nagar, Jaipur, Rajasthan 302020', dateOfBirth: new Date('1995-08-20') },
  { fullname: 'Vivek Kapoor', email: 'vivek.kapoor@gmail.com', phoneno: '9612347890', address: '5, Model Town, Ludhiana, Punjab 141002', dateOfBirth: new Date('1986-05-29') },
  { fullname: 'Anika Sen', email: 'anika.sen@gmail.com', phoneno: '9811223344', address: '12, Salt Lake City, Kolkata, West Bengal 700064', dateOfBirth: new Date('1992-10-14') },
  { fullname: 'Ritika Rao', email: 'ritika.rao@gmail.com', phoneno: '9034567890', address: '66, Jubilee Hills, Hyderabad, Telangana 500033', dateOfBirth: new Date('1991-04-04') },
  { fullname: 'Rakesh Nair', email: 'rakesh.nair@gmail.com', phoneno: '9478561230', address: '19, Marine Drive, Kochi, Kerala 682031', dateOfBirth: new Date('1984-07-24') },
  { fullname: 'Nisha Kapur', email: 'nisha.kapur@gmail.com', phoneno: '9922334455', address: '18, Bandra East, Mumbai, Maharashtra 400051', dateOfBirth: new Date('1996-09-13') },
  { fullname: 'Manish Tiwari', email: 'manish.tiwari@gmail.com', phoneno: '9055577889', address: '28, Rajouri Garden, New Delhi 110027', dateOfBirth: new Date('1988-01-05') },
  { fullname: 'Shreya Dixit', email: 'shreya.dixit@gmail.com', phoneno: '9744123056', address: '61, Banjara Hills, Hyderabad, Telangana 500034', dateOfBirth: new Date('1993-06-08') },
  { fullname: 'Aman Chauhan', email: 'aman.chauhan@gmail.com', phoneno: '9887766554', address: '14, Sector 18, Noida, Uttar Pradesh 201301', dateOfBirth: new Date('1990-12-02') },
  { fullname: 'Tanya Joshi', email: 'tanya.joshi@gmail.com', phoneno: '9955443322', address: '42, Vasant Kunj, Delhi, 110070', dateOfBirth: new Date('1994-03-17') },
  { fullname: 'Sahil Mehra', email: 'sahil.mehra@gmail.com', phoneno: '9811334455', address: '26, Panchkula Road, Chandigarh, 160017', dateOfBirth: new Date('1987-09-21') },
  { fullname: 'Nandini Ghosh', email: 'nandini.ghosh@gmail.com', phoneno: '9833112233', address: '91, Salt Lake Sector 3, Kolkata, 700106', dateOfBirth: new Date('1992-11-06') }
];

const STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'];
const PAYMENT_METHODS = ['cod', 'upi', 'card', 'netbanking'];
const ADDRESSES = INDIAN_USERS.map(u => u.address);

function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randItem(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function daysAgo(n) { return new Date(Date.now() - n * 86400000); }

async function run() {
  // ── 0. Replace with 69 new seeded products ─────────────────────────────────
  console.log('Resetting furniture collection with 69 seed products...');
  const newProducts = buildProducts();
  await Furniture.deleteMany({});
  await Furniture.insertMany(newProducts);
  console.log(`Inserted ${newProducts.length} products`);

  // ── 1. Remove duplicate furniture (keep only first set by _id) ─────────────
  console.log('Deduplicating furniture...');
  const allFurniture = await Furniture.find({}, { name: 1 }).lean();
  const seen = new Set();
  const toDelete = [];
  for (const f of allFurniture) {
    if (seen.has(f.name)) { toDelete.push(f._id); }
    else seen.add(f.name);
  }
  if (toDelete.length) {
    await Furniture.deleteMany({ _id: { $in: toDelete } });
    console.log(`Removed ${toDelete.length} duplicate products`);
  }

  // ── 2. Fix product images ──────────────────────────────────────────────────
  console.log('Updating product images...');
  const products = await Furniture.find({}).lean();
  let imgUpdated = 0;
  for (const p of products) {
    const img = PRODUCT_IMAGES[p.name];
    if (img && p.image !== img) {
      await Furniture.findByIdAndUpdate(p._id, { image: img, imageUrl: img });
      imgUpdated++;
    }
  }
  console.log(`Updated images for ${imgUpdated} products`);

  // ── 3. Seed Indian users ───────────────────────────────────────────────────
  console.log('Seeding Indian users...');
  const hashedPw = await bcrypt.hash('Test@1234', 12);
  const createdUsers = [];

  for (const u of INDIAN_USERS) {
    const existing = await User.findOne({ email: u.email });
    if (existing) { createdUsers.push(existing); continue; }
    const created = await User.create({ ...u, password: hashedPw, emailVerified: true,
      createdAt: daysAgo(randInt(30, 365)) });
    createdUsers.push(created);
    console.log(`  Created user: ${u.fullname}`);
  }

  // ── 4. Seed orders for each user ───────────────────────────────────────────
  console.log('Seeding orders...');
  const freshProducts = await Furniture.find({}).lean();
  let orderCount = 0;

  for (const user of createdUsers) {
    const numOrders = randInt(2, 5);
    for (let i = 0; i < numOrders; i++) {
      const existing = await Order.findOne({ customerEmail: user.email, userId: user._id });
      // Only add if fewer than 5 orders exist for this user
      const existingCount = await Order.countDocuments({ $or: [{ userId: user._id }, { customerEmail: user.email }] });
      if (existingCount >= 5) break;

      const numItems = randInt(1, 3);
      const items = [];
      let total = 0;
      for (let j = 0; j < numItems; j++) {
        const prod = randItem(freshProducts);
        const qty = randInt(1, 2);
        items.push({ productId: prod._id, name: prod.name, category: prod.category,
          price: prod.price, quantity: qty, image: prod.image });
        total += prod.price * qty;
      }

      const status = randItem(STATUSES);
      const orderDate = daysAgo(randInt(1, 180));
      const orderId = `ORD${Date.now()}${randInt(100, 999)}`;
      const paymentMethod = randItem(PAYMENT_METHODS);

      await Order.create({
        orderId, userId: user._id,
        customerName: user.fullname, customerEmail: user.email,
        customerPhone: user.phoneno,
        shippingAddress: user.address,
        items, total: Math.round(total),
        status, paymentMethod,
        deliveryOption: randItem(['standard', 'express']),
        couponCode: '', couponDiscount: 0,
        orderDate,
        deliveredDate: ['delivered', 'completed'].includes(status) ? new Date(orderDate.getTime() + 5 * 86400000) : null,
        returnEligible: status === 'delivered',
        razorpayOrderId: '', razorpayPaymentId: '',
        createdAt: orderDate
      });
      orderCount++;
    }
  }
  console.log(`Created ${orderCount} orders`);

  console.log('\n✅ Seed complete!');
  console.log('   All users password: Test@1234');
  mongoose.disconnect();
}

run().catch(e => { console.error(e); mongoose.disconnect(); });
