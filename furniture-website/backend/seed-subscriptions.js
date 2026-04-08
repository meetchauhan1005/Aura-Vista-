require('dotenv').config();
const mongoose = require('mongoose');

// ── Schemas (minimal, matching server.js) ────────────────────────────────────
const userSchema = new mongoose.Schema({
  fullname: String, email: { type: String, unique: true },
  password: String, emailVerified: { type: Boolean, default: true },
  isPremium: { type: Boolean, default: false },
  premiumPlan: String, premiumExpiry: Date,
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

const subscriptionPlanSchema = new mongoose.Schema({
  name: String, planType: { type: String, unique: true },
  price: Number, durationDays: Number, isActive: Boolean
});
const SubscriptionPlan = mongoose.model('SubscriptionPlan', subscriptionPlanSchema);

const subscriptionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  planType: String, amount: Number,
  paymentId: String, orderId: String, signature: String,
  status: String, startDate: Date, expiryDate: Date,
  createdAt: { type: Date, default: Date.now }
});
const Subscription = mongoose.model('Subscription', subscriptionSchema);

// ── Seed data ────────────────────────────────────────────────────────────────
const bcrypt = require('bcryptjs');

const sampleUsers = [
  { fullname: 'Arjun Sharma',    email: 'arjun.sharma@example.com',    plan: 'yearly',   monthsAgo: 10 },
  { fullname: 'Priya Patel',     email: 'priya.patel@example.com',     plan: 'monthly',  monthsAgo: 9  },
  { fullname: 'Rahul Verma',     email: 'rahul.verma@example.com',     plan: 'monthly',  monthsAgo: 8  },
  { fullname: 'Sneha Iyer',      email: 'sneha.iyer@example.com',      plan: 'yearly',   monthsAgo: 7  },
  { fullname: 'Vikram Singh',    email: 'vikram.singh@example.com',    plan: 'monthly',  monthsAgo: 6  },
  { fullname: 'Ananya Gupta',    email: 'ananya.gupta@example.com',    plan: 'yearly',   monthsAgo: 5  },
  { fullname: 'Karan Mehta',     email: 'karan.mehta@example.com',     plan: 'monthly',  monthsAgo: 4  },
  { fullname: 'Divya Nair',      email: 'divya.nair@example.com',      plan: 'monthly',  monthsAgo: 3  },
  { fullname: 'Rohan Joshi',     email: 'rohan.joshi@example.com',     plan: 'yearly',   monthsAgo: 2  },
  { fullname: 'Meera Reddy',     email: 'meera.reddy@example.com',     plan: 'monthly',  monthsAgo: 1  },
  { fullname: 'Aditya Kumar',    email: 'aditya.kumar@example.com',    plan: 'monthly',  monthsAgo: 1  },
  { fullname: 'Pooja Desai',     email: 'pooja.desai@example.com',     plan: 'yearly',   monthsAgo: 0  },
  { fullname: 'Suresh Pillai',   email: 'suresh.pillai@example.com',   plan: 'monthly',  monthsAgo: 0  },
  { fullname: 'Kavya Menon',     email: 'kavya.menon@example.com',     plan: 'yearly',   monthsAgo: 0  },
  { fullname: 'Nikhil Bose',     email: 'nikhil.bose@example.com',     plan: 'monthly',  monthsAgo: 2  },
];

function daysAgo(months, extraDays = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(d.getDate() - extraDays);
  return d;
}

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  // Get plans
  const monthlyPlan = await SubscriptionPlan.findOne({ planType: 'monthly' });
  const yearlyPlan  = await SubscriptionPlan.findOne({ planType: 'yearly' });

  if (!monthlyPlan || !yearlyPlan) {
    console.error('Subscription plans not found. Start the server once first to seed plans.');
    process.exit(1);
  }

  const hashedPw = await bcrypt.hash('Test@1234', 10);
  let created = 0, skipped = 0;

  for (const u of sampleUsers) {
    try {
      // Upsert user
      let user = await User.findOne({ email: u.email });
      if (!user) {
        const plan = u.plan === 'yearly' ? yearlyPlan : monthlyPlan;
        const startDate  = daysAgo(u.monthsAgo, Math.floor(Math.random() * 10));
        const expiryDate = new Date(startDate.getTime() + plan.durationDays * 86400000);
        const isActive   = expiryDate > new Date();

        user = await User.create({
          fullname: u.fullname, email: u.email,
          password: hashedPw, emailVerified: true,
          isPremium: isActive, premiumPlan: u.plan,
          premiumExpiry: expiryDate,
          createdAt: startDate
        });
        console.log(`  ✔ Created user: ${u.fullname}`);
      } else {
        console.log(`  ↷ User exists: ${u.fullname}`);
      }

      // Check if subscription already exists
      const existing = await Subscription.findOne({ userId: user._id, status: 'success' });
      if (existing) { skipped++; continue; }

      const plan = u.plan === 'yearly' ? yearlyPlan : monthlyPlan;
      const startDate  = daysAgo(u.monthsAgo, Math.floor(Math.random() * 10));
      const expiryDate = new Date(startDate.getTime() + plan.durationDays * 86400000);

      await Subscription.create({
        userId:    user._id,
        planType:  u.plan,
        amount:    plan.price,
        paymentId: 'pay_seed_' + Math.random().toString(36).slice(2, 12),
        orderId:   'order_seed_' + Math.random().toString(36).slice(2, 12),
        signature: 'sig_seed_' + Math.random().toString(36).slice(2, 20),
        status:    'success',
        startDate,
        expiryDate,
        createdAt: startDate
      });

      // Update user premium status
      const isActive = expiryDate > new Date();
      await User.findByIdAndUpdate(user._id, {
        isPremium: isActive, premiumPlan: u.plan, premiumExpiry: expiryDate
      });

      created++;
      console.log(`  ✔ Subscription: ${u.fullname} — ${u.plan} (${isActive ? 'active' : 'expired'})`);
    } catch (e) {
      console.log(`  ✖ ${u.fullname}: ${e.message}`);
      skipped++;
    }
  }

  console.log(`\nDone — ${created} subscriptions seeded, ${skipped} skipped.`);
  console.log('Login credentials for seeded users: password = Test@1234');
  await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });
