const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'server.js');
let c = fs.readFileSync(file, 'utf8');

// ── 1. Rate limiters ──────────────────────────────────────────
c = c.replace("app.post('/api/admin/login', async", "app.post('/api/admin/login', authLimiter, async");
c = c.replace("app.post('/api/register', async", "app.post('/api/register', authLimiter, async");
c = c.replace("app.post('/api/login', async", "app.post('/api/login', authLimiter, async");
c = c.replace("app.post('/api/forgot-password', async", "app.post('/api/forgot-password', authLimiter, async");
c = c.replace("app.post('/api/upload', upload.single('file')", "app.post('/api/upload', uploadLimiter, upload.single('file')");

// ── 2. Cache invalidation helper after product mutations ──────
// Insert cache bust after furniture save
c = c.replace(
  "const savedFurniture = await furniture.save();\n    try { await AdminLog.create({ action: `Product created: ${savedFurniture.name}`, type: 'Product', level: 'info' }); } catch (_) {}",
  "const savedFurniture = await furniture.save();\n    cache.delete('furniture:all'); cache.delete('furniture:featured');\n    try { await AdminLog.create({ action: `Product created: ${savedFurniture.name}`, type: 'Product', level: 'info' }); } catch (_) {}"
);

// ── 3. Replace /api/furniture/featured with cached version ────
const oldFeatured = `app.get('/api/furniture/featured', async (req, res) => {`;
const newFeatured = `app.get('/api/furniture/featured', async (req, res) => {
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
  // REPLACED_FEATURED`;

// Find and replace the entire featured route body
const featuredStart = c.indexOf("app.get('/api/furniture/featured', async (req, res) => {");
const featuredEnd = c.indexOf('\n});', featuredStart) + 3;
if (featuredStart !== -1) {
  c = c.slice(0, featuredStart) + newFeatured + '\n' + c.slice(featuredEnd);
}

// ── 4. Replace /api/furniture with cached + paginated version ─
const allStart = c.indexOf("app.get('/api/furniture', async (req, res) => {");
const allEnd = c.indexOf('\n});', allStart) + 3;
const newAll = `app.get('/api/furniture', async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 0);
    const limit = Math.min(100, parseInt(req.query.limit) || 0);
    const isPaginated = page > 0 && limit > 0;
    const cacheKey = isPaginated ? \`furniture:page:\${page}:\${limit}\` : 'furniture:all';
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
});`;
if (allStart !== -1) {
  c = c.slice(0, allStart) + newAll + '\n' + c.slice(allEnd);
}

// ── 5. Add DB indexes on startup ──────────────────────────────
const indexCode = `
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
`;

const onceOpen = "mongoose.connection.once('open', () => {";
c = c.replace(onceOpen, indexCode + '\n' + onceOpen);

// ── 6. Call ensureIndexes inside once('open') ─────────────────
c = c.replace(
  "mongoose.connection.once('open', () => {\n  seedFeatureFlags()",
  "mongoose.connection.once('open', () => {\n  ensureIndexes();\n  seedFeatureFlags()"
);

fs.writeFileSync(file, c, 'utf8');
console.log('✅ All optimizations applied to server.js');
