const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { createDatabase } = require('./db');

const FREE_SHIPPING_THRESHOLD_CENTS = 10000;
const FLAT_SHIPPING_CENTS = 800;

function formatProduct(row) {
  if (!row) return null;
  let specs = {};
  try {
    specs = JSON.parse(row.specs_json || '{}');
  } catch {
    specs = {};
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    price_cents: row.price_cents,
    stock: row.stock,
    short_description: row.short_description,
    description: row.description,
    specs,
    image_url: row.image_url,
    rating: row.rating,
    featured: Boolean(row.featured)
  };
}

function calculateShippingCents(subtotalCents) {
  if (subtotalCents <= 0) return 0;
  return subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : FLAT_SHIPPING_CENTS;
}

function getGuestCart(req) {
  if (!Array.isArray(req.session.cart)) {
    req.session.cart = [];
  }
  return req.session.cart;
}

function mergeGuestCartIntoUser(db, req, userId) {
  const guestCart = getGuestCart(req);
  if (guestCart.length === 0) return;

  const findProduct = db.prepare('SELECT id, stock FROM products WHERE id = ?');
  const findExisting = db.prepare(
    'SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?'
  );
  const upsertItem = db.prepare(`
    INSERT INTO cart_items (user_id, product_id, quantity, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, product_id)
    DO UPDATE SET quantity = excluded.quantity, updated_at = datetime('now')
  `);

  for (const entry of guestCart) {
    const product = findProduct.get(entry.productId);
    if (!product || product.stock <= 0) continue;
    const existing = findExisting.get(userId, entry.productId);
    const mergedQty = Math.min(product.stock, (existing ? existing.quantity : 0) + entry.quantity);
    if (mergedQty > 0) {
      upsertItem.run(userId, entry.productId, mergedQty);
    }
  }
  req.session.cart = [];
}

function buildCartResponse(db, req) {
  let rawItems = [];

  if (req.session.userId) {
    rawItems = db
      .prepare(`
        SELECT c.product_id AS productId, c.quantity,
               p.slug, p.name, p.category, p.price_cents, p.stock, p.image_url
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.user_id = ?
        ORDER BY c.id ASC
      `)
      .all(req.session.userId);
  } else {
    const guestCart = getGuestCart(req);
    const getProduct = db.prepare(
      'SELECT id, slug, name, category, price_cents, stock, image_url FROM products WHERE id = ?'
    );
    for (const item of guestCart) {
      const p = getProduct.get(item.productId);
      if (p) {
        rawItems.push({
          productId: p.id,
          quantity: item.quantity,
          slug: p.slug,
          name: p.name,
          category: p.category,
          price_cents: p.price_cents,
          stock: p.stock,
          image_url: p.image_url
        });
      }
    }
  }

  let subtotalCents = 0;
  let itemCount = 0;
  const items = rawItems.map((row) => {
    const lineTotal = row.price_cents * row.quantity;
    subtotalCents += lineTotal;
    itemCount += row.quantity;
    return {
      product_id: row.productId,
      slug: row.slug,
      name: row.name,
      category: row.category,
      price_cents: row.price_cents,
      stock: row.stock,
      image_url: row.image_url,
      quantity: row.quantity,
      line_total_cents: lineTotal
    };
  });

  const shippingCents = calculateShippingCents(subtotalCents);
  const totalCents = subtotalCents + shippingCents;

  return {
    items,
    item_count: itemCount,
    subtotal_cents: subtotalCents,
    shipping_cents: shippingCents,
    free_shipping_threshold_cents: FREE_SHIPPING_THRESHOLD_CENTS,
    total_cents: totalCents
  };
}

function generateOrderNumber() {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  const year = new Date().getFullYear();
  return `ATL-${year}-${token}`;
}

function createApp(options = {}) {
  const db = createDatabase(options.dbPath);
  const app = express();
  const publicDir = path.join(__dirname, '..', 'public');

  app.use(express.json());
  app.use(
    session({
      secret: process.env.SESSION_SECRET || 'atelier-commerce-dev-secret',
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
      }
    })
  );

  // Attach current authenticated user if session exists
  app.use((req, _res, next) => {
    if (req.session.userId) {
      const user = db
        .prepare('SELECT id, name, email, created_at FROM users WHERE id = ?')
        .get(req.session.userId);
      if (user) {
        req.currentUser = user;
      } else {
        req.session.userId = null;
      }
    }
    next();
  });

  // --- Auth Routes ---
  app.get('/api/auth/me', (req, res) => {
    res.json({ user: req.currentUser || null });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(name, email, passwordHash);

    const user = db
      .prepare('SELECT id, name, email, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);

    req.session.userId = user.id;
    mergeGuestCartIntoUser(db, req, user.id);

    return res.status(201).json({ user });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const userRow = db
      .prepare('SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?')
      .get(email);

    if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    req.session.userId = userRow.id;
    mergeGuestCartIntoUser(db, req, userRow.id);

    return res.json({
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        created_at: userRow.created_at
      }
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: 'Unable to log out right now.' });
      }
      res.clearCookie('connect.sid');
      return res.json({ ok: true });
    });
  });

  // --- Product Routes ---
  app.get('/api/products', (req, res) => {
    const category = String(req.query.category || '').trim();
    const q = String(req.query.q || '').trim();
    const sort = String(req.query.sort || 'featured').trim();

    const conditions = [];
    const params = [];

    if (category && category.toLowerCase() !== 'all') {
      conditions.push('category = ?');
      params.push(category);
    }

    if (q) {
      const pattern = `%${q}%`;
      conditions.push('(name LIKE ? OR short_description LIKE ? OR category LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderClause = 'ORDER BY featured DESC, id ASC';
    if (sort === 'price_asc') orderClause = 'ORDER BY price_cents ASC, id ASC';
    else if (sort === 'price_desc') orderClause = 'ORDER BY price_cents DESC, id ASC';
    else if (sort === 'rating_desc') orderClause = 'ORDER BY rating DESC, id ASC';

    const rows = db
      .prepare(`SELECT * FROM products ${whereClause} ${orderClause}`)
      .all(...params);

    const categories = db
      .prepare('SELECT DISTINCT category FROM products ORDER BY category ASC')
      .all()
      .map((r) => r.category);

    res.json({
      products: rows.map(formatProduct),
      categories
    });
  });

  app.get('/api/products/:idOrSlug', (req, res) => {
    const param = String(req.params.idOrSlug || '').trim();
    const isNumeric = /^\d+$/.test(param);
    const row = isNumeric
      ? db.prepare('SELECT * FROM products WHERE id = ?').get(Number(param))
      : db.prepare('SELECT * FROM products WHERE slug = ?').get(param);

    if (!row) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const relatedRows = db
      .prepare(`
        SELECT * FROM products
        WHERE id != ?
        ORDER BY (category = ?) DESC, featured DESC, id ASC
        LIMIT 3
      `)
      .all(row.id, row.category);

    return res.json({
      product: formatProduct(row),
      related: relatedRows.map(formatProduct)
    });
  });

  // --- Cart Routes ---
  app.get('/api/cart', (req, res) => {
    res.json(buildCartResponse(db, req));
  });

  app.post('/api/cart/items', (req, res) => {
    const productId = Number(req.body?.productId);
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Valid productId is required.' });
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer.' });
    }

    const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (product.stock <= 0) {
      return res.status(400).json({ error: `${product.name} is currently out of stock.` });
    }

    if (req.session.userId) {
      const existing = db
        .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
        .get(req.session.userId, productId);
      const nextQty = (existing ? existing.quantity : 0) + quantity;
      if (nextQty > product.stock) {
        return res.status(400).json({
          error: `Only ${product.stock} unit(s) of ${product.name} available in stock.`
        });
      }
      db.prepare(`
        INSERT INTO cart_items (user_id, product_id, quantity, updated_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(user_id, product_id)
        DO UPDATE SET quantity = excluded.quantity, updated_at = datetime('now')
      `).run(req.session.userId, productId, nextQty);
    } else {
      const guestCart = getGuestCart(req);
      const existing = guestCart.find((i) => i.productId === productId);
      const nextQty = (existing ? existing.quantity : 0) + quantity;
      if (nextQty > product.stock) {
        return res.status(400).json({
          error: `Only ${product.stock} unit(s) of ${product.name} available in stock.`
        });
      }
      if (existing) {
        existing.quantity = nextQty;
      } else {
        guestCart.push({ productId, quantity: nextQty });
      }
    }

    return res.json(buildCartResponse(db, req));
  });

  app.patch('/api/cart/items/:productId', (req, res) => {
    const productId = Number(req.params.productId);
    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Valid productId is required.' });
    }
    if (!Number.isInteger(quantity)) {
      return res.status(400).json({ error: 'Quantity must be an integer.' });
    }

    if (quantity <= 0) {
      if (req.session.userId) {
        db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
          req.session.userId,
          productId
        );
      } else {
        req.session.cart = getGuestCart(req).filter((i) => i.productId !== productId);
      }
      return res.json(buildCartResponse(db, req));
    }

    const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (quantity > product.stock) {
      return res.status(400).json({
        error: `Only ${product.stock} unit(s) of ${product.name} available in stock.`
      });
    }

    if (req.session.userId) {
      const existing = db
        .prepare('SELECT id FROM cart_items WHERE user_id = ? AND product_id = ?')
        .get(req.session.userId, productId);
      if (existing) {
        db.prepare(
          "UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ?"
        ).run(quantity, req.session.userId, productId);
      } else {
        db.prepare(
          'INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)'
        ).run(req.session.userId, productId, quantity);
      }
    } else {
      const guestCart = getGuestCart(req);
      const existing = guestCart.find((i) => i.productId === productId);
      if (existing) {
        existing.quantity = quantity;
      } else {
        guestCart.push({ productId, quantity });
      }
    }

    return res.json(buildCartResponse(db, req));
  });

  app.delete('/api/cart/items/:productId', (req, res) => {
    const productId = Number(req.params.productId);
    if (req.session.userId) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
        req.session.userId,
        productId
      );
    } else {
      req.session.cart = getGuestCart(req).filter((i) => i.productId !== productId);
    }
    return res.json(buildCartResponse(db, req));
  });

  app.delete('/api/cart', (req, res) => {
    if (req.session.userId) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.session.userId);
    } else {
      req.session.cart = [];
    }
    return res.json(buildCartResponse(db, req));
  });

  // --- Order Routes ---
  function requireAuth(req, res, next) {
    if (!req.currentUser) {
      return res.status(401).json({ error: 'Please sign in to place or view orders.' });
    }
    next();
  }

  function hydrateOrder(orderRow) {
    if (!orderRow) return null;
    const items = db
      .prepare(`
        SELECT oi.*, p.slug, p.image_url
        FROM order_items oi
        LEFT JOIN products p ON p.id = oi.product_id
        WHERE oi.order_id = ?
        ORDER BY oi.id ASC
      `)
      .all(orderRow.id);
    return {
      ...orderRow,
      items
    };
  }

  app.get('/api/orders', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
      .all(req.currentUser.id);
    res.json({ orders: rows.map(hydrateOrder) });
  });

  app.get('/api/orders/:orderNumber', requireAuth, (req, res) => {
    const row = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND user_id = ?')
      .get(req.params.orderNumber, req.currentUser.id);
    if (!row) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    return res.json({ order: hydrateOrder(row) });
  });

  app.post('/api/orders', requireAuth, (req, res) => {
    const shippingName = String(req.body?.shippingName || '').trim();
    const shippingEmail = String(req.body?.shippingEmail || '').trim();
    const shippingAddress = String(req.body?.shippingAddress || '').trim();
    const shippingCity = String(req.body?.shippingCity || '').trim();
    const shippingPostal = String(req.body?.shippingPostal || '').trim();

    if (!shippingName || !shippingEmail || !shippingAddress || !shippingCity || !shippingPostal) {
      return res.status(400).json({ error: 'All shipping fields are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(shippingEmail)) {
      return res.status(400).json({ error: 'Please enter a valid shipping email.' });
    }

    const cartRows = db
      .prepare(`
        SELECT c.product_id, c.quantity, p.name, p.price_cents, p.stock
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.user_id = ?
      `)
      .all(req.currentUser.id);

    if (cartRows.length === 0) {
      return res.status(400).json({ error: 'Your shopping cart is empty.' });
    }

    try {
      db.exec('BEGIN IMMEDIATE');

      const decrementStock = db.prepare(
        'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?'
      );

      let subtotalCents = 0;
      const lineItems = [];

      for (const item of cartRows) {
        const stockUpdate = decrementStock.run(item.quantity, item.product_id, item.quantity);
        if (stockUpdate.changes !== 1) {
          throw new Error(`INSUFFICIENT_STOCK:${item.name}`);
        }
        const lineTotal = item.price_cents * item.quantity;
        subtotalCents += lineTotal;
        lineItems.push({
          productId: item.product_id,
          productName: item.name,
          unitPriceCents: item.price_cents,
          quantity: item.quantity,
          lineTotalCents: lineTotal
        });
      }

      const shippingCents = calculateShippingCents(subtotalCents);
      const totalCents = subtotalCents + shippingCents;
      const orderNumber = generateOrderNumber();

      const orderResult = db
        .prepare(`
          INSERT INTO orders (
            order_number, user_id, status,
            shipping_name, shipping_email, shipping_address, shipping_city, shipping_postal,
            subtotal_cents, shipping_cents, total_cents
          ) VALUES (?, ?, 'Confirmed', ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          orderNumber,
          req.currentUser.id,
          shippingName,
          shippingEmail,
          shippingAddress,
          shippingCity,
          shippingPostal,
          subtotalCents,
          shippingCents,
          totalCents
        );

      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_name, unit_price_cents, quantity, line_total_cents
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const li of lineItems) {
        insertOrderItem.run(
          orderResult.lastInsertRowid,
          li.productId,
          li.productName,
          li.unitPriceCents,
          li.quantity,
          li.lineTotalCents
        );
      }

      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.currentUser.id);

      db.exec('COMMIT');

      const createdOrder = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderResult.lastInsertRowid);

      return res.status(201).json({ order: hydrateOrder(createdOrder) });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      if (err.message && err.message.startsWith('INSUFFICIENT_STOCK:')) {
        const productName = err.message.split(':')[1];
        return res.status(409).json({
          error: `Insufficient stock for ${productName}. Please adjust your cart quantity.`
        });
      }
      console.error('Order creation error:', err);
      return res.status(500).json({ error: 'Unable to process order.' });
    }
  });

  // --- Static & Clean Page Routes ---
  app.use(express.static(publicDir));

  app.get('/product/:slug', (_req, res) => {
    res.sendFile(path.join(publicDir, 'product.html'));
  });
  app.get('/cart', (_req, res) => {
    res.sendFile(path.join(publicDir, 'cart.html'));
  });
  app.get('/orders', (_req, res) => {
    res.sendFile(path.join(publicDir, 'orders.html'));
  });
  app.get('/account', (_req, res) => {
    res.sendFile(path.join(publicDir, 'account.html'));
  });

  app.locals.db = db;
  return app;
}

module.exports = { createApp };
