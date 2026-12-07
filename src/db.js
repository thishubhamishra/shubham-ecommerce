const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'store.db');

const SEED_PRODUCTS = [
  {
    slug: 'kanso-ceramic-pour-over',
    name: 'Kanso Ceramic Pour-Over Set',
    category: 'Kitchen & Dining',
    price_cents: 6800,
    stock: 18,
    short_description: 'Hand-glazed stoneware dripper and carafe engineered for clean thermal retention.',
    description:
      'Wheel-thrown in small batches from mineral-rich stoneware clay, the Kanso Pour-Over Set pairs a ribbed cone dripper with a 600 ml server carafe. The internal spiral ridges regulate extraction flow while keeping brew temperature steady from bloom to final pour.',
    specs: {
      Material: 'High-fire stoneware clay',
      Capacity: '600 ml (2–4 cups)',
      Care: 'Dishwasher safe, matte exterior glaze',
      Dimensions: '12.5 cm × 19 cm'
    },
    image_url: '/images/products/pour-over.svg',
    rating: 4.9,
    featured: 1
  },
  {
    slug: 'solis-anodized-desk-lamp',
    name: 'Solis Anodized Desk Lamp',
    category: 'Workspace',
    price_cents: 14500,
    stock: 12,
    short_description: 'Stepless warm-to-daylight architectural task light with weighted brass pivot.',
    description:
      'Machined from brushed aluminum with a solid brass knuckle, the Solis Desk Lamp delivers flicker-free 97 CRI illumination. A capacitive touch dial on the base smoothly adjusts both brightness and color temperature from 2700K amber evening light to crisp 4500K focus lighting.',
    specs: {
      Finish: 'Bead-blasted aluminum & raw brass',
      Light: '97 CRI LED, 2700K–4500K',
      Power: 'USB-C PD braided cable included',
      Weight: '1.6 kg weighted base'
    },
    image_url: '/images/products/desk-lamp.svg',
    rating: 4.8,
    featured: 1
  },
  {
    slug: 'merino-ribbed-throw-blanket',
    name: 'Oslo Merino Throw Blanket',
    category: 'Home Living',
    price_cents: 11800,
    stock: 9,
    short_description: 'Extra-fine 100% Australian merino wool woven in a breathable fisherman rib.',
    description:
      'Lofty without bulk, the Oslo Throw regulates warmth across seasons. Knitted in a tactile wide rib pattern with rolled selvedge edges, it drapes naturally over armchairs or reading nooks.',
    specs: {
      Composition: '100% RWS-certified Merino wool',
      Size: '140 cm × 190 cm',
      Weight: '780 g',
      Origin: 'Knitted in Portugal'
    },
    image_url: '/images/products/merino-throw.svg',
    rating: 4.9,
    featured: 1
  },
  {
    slug: 'nomad-waxed-canvas-tote',
    name: 'Nomad Waxed Canvas Tote',
    category: 'Carry & Travel',
    price_cents: 9400,
    stock: 15,
    short_description: 'Weather-resistant 18oz dry-waxed cotton tote with suspended 16-inch laptop sleeve.',
    description:
      'Built for daily commutes and weekend rail trips, the Nomad Tote stands upright on its own double-layered base. Inside, a padded wool-felt divider secures laptops up to 16 inches alongside quick-access pockets for chargers, notebooks, and bottles.',
    specs: {
      Fabric: '18oz Halley Stevensons dry-waxed canvas',
      Hardware: 'Solid cast brass rivets & YKK Excella zip',
      Capacity: '20 Liters',
      LaptopFit: 'Up to 16-inch MacBook / PC'
    },
    image_url: '/images/products/canvas-tote.svg',
    rating: 4.7,
    featured: 0
  },
  {
    slug: 'arc-mechanical-numpad-keyboard',
    name: 'Arc 75 Wireless Mechanical Keyboard',
    category: 'Audio & Tech',
    price_cents: 17900,
    stock: 7,
    short_description: 'Gasket-mounted CNC aluminum 75% keyboard with hot-swap tactile switches.',
    description:
      'Engineered for quiet, cushioned typing acoustics, the Arc 75 pairs dual silicone dampening layers with pre-lubed tactile switches and dye-sub PBT keycaps. Switch seamlessly across three Bluetooth devices or plug in via low-latency USB-C.',
    specs: {
      Layout: '75% compact ANSI (84 keys + rotary knob)',
      Chassis: 'CNC 6063 anodized aluminum',
      Connectivity: 'Bluetooth 5.3 / 2.4 GHz / USB-C',
      Battery: '4000 mAh (up to 160 hrs)'
    },
    image_url: '/images/products/keyboard.svg',
    rating: 4.9,
    featured: 1
  },
  {
    slug: 'velo-insulated-travel-tumbler',
    name: 'Velo Ceramic-Lined Tumbler',
    category: 'Kitchen & Dining',
    price_cents: 3600,
    stock: 30,
    short_description: 'Vacuum-insulated 380 ml cup with taste-neutral inner ceramic coating.',
    description:
      'Stainless steel travel mugs often leave a metallic aftertaste on delicate filter coffee and matcha. Velo fuses an ultra-thin ceramic glaze onto double-walled steel so every sip tastes pure while staying hot for 6 hours.',
    specs: {
      Volume: '380 ml',
      Interior: 'True-taste ceramic barrier coating',
      Lid: '360° leakproof twist-lock sip lid',
      Fit: 'Standard car & bike cupholders'
    },
    image_url: '/images/products/tumbler.svg',
    rating: 4.6,
    featured: 0
  },
  {
    slug: 'mono-walnut-monitor-riser',
    name: 'Mono Solid Walnut Monitor Shelf',
    category: 'Workspace',
    price_cents: 12900,
    stock: 11,
    short_description: 'American black walnut desk shelf with recessed wool-lined stationery tray.',
    description:
      'Raise your display to ergonomic eye level while reclaiming desk footprint underneath for your keyboard, notebook, or audio interface. Finished in hand-rubbed plant oil to preserve the natural open grain of American walnut.',
    specs: {
      Material: 'FSC-certified American black walnut & steel legs',
      Dimensions: '92 cm × 23 cm × 11 cm',
      LoadCapacity: '25 kg max load',
      Finish: 'Zero-VOC hardwax oil'
    },
    image_url: '/images/products/monitor-shelf.svg',
    rating: 4.8,
    featured: 0
  },
  {
    slug: 'pulse-hi-fi-bookshelf-speaker',
    name: 'Pulse Compact Hi-Fi Speaker',
    category: 'Audio & Tech',
    price_cents: 24900,
    stock: 6,
    short_description: 'Warm acoustic cabinet speaker with aptX HD wireless & optical studio input.',
    description:
      'Tuned for near-field desks and medium living rooms alike, Pulse houses a 4-inch woven Kevlar woofer and silk-dome tweeter inside a resonance-damped wood enclosure. Stream lossless audio over Wi-Fi or connect directly to a turntable preamp.',
    specs: {
      Amplification: '60W Class-D bi-amplified',
      Drivers: '4" Kevlar woofer + 1" silk dome tweeter',
      Inputs: 'USB-C DAC, Optical, 3.5mm Aux, Bluetooth 5.3',
      Dimensions: '15 cm × 24 cm × 18 cm'
    },
    image_url: '/images/products/speaker.svg',
    rating: 4.9,
    featured: 1
  },
  {
    slug: 'terra-stoneware-planter-duo',
    name: 'Terra Fluted Planter Duo',
    category: 'Home Living',
    price_cents: 5400,
    stock: 22,
    short_description: 'Set of two matte architectural planters with integrated drainage saucers.',
    description:
      'Designed for indoor botanicals, the Terra Duo pairs subtle vertical fluting with deep catch trays that protect wood shelves from moisture rings. Includes matching 14 cm and 18 cm pots.',
    specs: {
      Material: 'Unglazed speckled terracotta & stoneware',
      Sizes: '14 cm & 18 cm diameter',
      Drainage: 'Center hole with fitted drip saucer',
      Weight: '2.1 kg combined'
    },
    image_url: '/images/products/planter-duo.svg',
    rating: 4.7,
    featured: 0
  }
];

function createDatabase(dbPath = DEFAULT_DB_PATH) {
  const fs = require('fs');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      specs_json TEXT NOT NULL DEFAULT '{}',
      image_url TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.8,
      featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'Confirmed',
      shipping_name TEXT NOT NULL,
      shipping_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_postal TEXT NOT NULL,
      subtotal_cents INTEGER NOT NULL,
      shipping_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      unit_price_cents INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total_cents INTEGER NOT NULL
    );
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db) {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (countRow.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (
        slug, name, category, price_cents, stock,
        short_description, description, specs_json,
        image_url, rating, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of SEED_PRODUCTS) {
      insertProduct.run(
        p.slug,
        p.name,
        p.category,
        p.price_cents,
        p.stock,
        p.short_description,
        p.description,
        JSON.stringify(p.specs),
        p.image_url,
        p.rating,
        p.featured
      );
    }
  }

  // Seed one demo customer account for quick testing
  const demoUser = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@atelier.shop');
  if (!demoUser) {
    const passwordHash = bcrypt.hashSync('demo1234', 10);
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(
      'Maya Lin',
      'demo@atelier.shop',
      passwordHash
    );
  }
}

module.exports = {
  createDatabase,
  SEED_PRODUCTS
};
