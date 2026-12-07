const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');

function extractCookie(res, currentCookie = '') {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) return currentCookie;
  return setCookie.split(';')[0];
}

test('E-commerce end-to-end API & page tests', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-test-'));
  const dbPath = path.join(tmpDir, 'test-store.db');
  const app = createApp({ dbPath });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
    try {
      app.locals.db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error on Windows handle release
    }
  });

  await t.test('serves HTML pages with 200 status', async () => {
    for (const route of ['/', '/product/kanso-ceramic-pour-over', '/cart', '/orders', '/account']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      const html = await res.text();
      assert.match(html, /Atelier Goods/);
    }
  });

  await t.test('lists, filters, searches, and sorts products', async () => {
    const resAll = await fetch(`${baseUrl}/api/products`);
    assert.equal(resAll.status, 200);
    const dataAll = await resAll.json();
    assert.equal(dataAll.products.length, 9);
    assert.ok(dataAll.categories.includes('Workspace'));

    const resCat = await fetch(`${baseUrl}/api/products?category=Workspace&sort=price_asc`);
    const dataCat = await resCat.json();
    assert.equal(dataCat.products.length, 2);
    assert.ok(dataCat.products[0].price_cents <= dataCat.products[1].price_cents);

    const resSearch = await fetch(`${baseUrl}/api/products?q=Merino`);
    const dataSearch = await resSearch.json();
    assert.equal(dataSearch.products.length, 1);
    assert.equal(dataSearch.products[0].slug, 'merino-ribbed-throw-blanket');
  });

  await t.test('fetches product details and 404s on missing slug', async () => {
    const res = await fetch(`${baseUrl}/api/products/kanso-ceramic-pour-over`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.product.name, 'Kanso Ceramic Pour-Over Set');
    assert.equal(body.related.length, 3);

    const resMissing = await fetch(`${baseUrl}/api/products/does-not-exist`);
    assert.equal(resMissing.status, 404);
  });

  await t.test('guest cart -> registration merge -> checkout -> stock decrement -> order history', async () => {
    let cookie = '';

    // 1. Add 1 pour-over set ($68 -> $8 shipping = $76) as guest
    const addRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 1, quantity: 1 })
    });
    assert.equal(addRes.status, 200);
    cookie = extractCookie(addRes, cookie);
    const cartAfterAdd = await addRes.json();
    assert.equal(cartAfterAdd.item_count, 1);
    assert.equal(cartAfterAdd.subtotal_cents, 6800);
    assert.equal(cartAfterAdd.shipping_cents, 800);
    assert.equal(cartAfterAdd.total_cents, 7600);

    // 2. Reject quantity exceeding stock
    const overStockRes = await fetch(`${baseUrl}/api/cart/items/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ quantity: 999 })
    });
    assert.equal(overStockRes.status, 400);

    // 3. Reject unauthenticated order placement
    const unauthOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        shippingName: 'Test User',
        shippingEmail: 'test@example.com',
        shippingAddress: '123 Main',
        shippingCity: 'Seattle',
        shippingPostal: '98101'
      })
    });
    assert.equal(unauthOrderRes.status, 401);

    // 4. Register user -> guest cart merges into persistent DB cart
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        name: 'Elena Vance',
        email: 'elena@example.com',
        password: 'password123'
      })
    });
    assert.equal(regRes.status, 201);
    cookie = extractCookie(regRes, cookie);

    // Duplicate registration should fail with 409
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Elena Vance',
        email: 'elena@example.com',
        password: 'password123'
      })
    });
    assert.equal(dupRes.status, 409);

    // 5. Update cart quantity to 2 ($136 -> free shipping!)
    const patchRes = await fetch(`${baseUrl}/api/cart/items/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ quantity: 2 })
    });
    assert.equal(patchRes.status, 200);
    const updatedCart = await patchRes.json();
    assert.equal(updatedCart.item_count, 2);
    assert.equal(updatedCart.shipping_cents, 0);
    assert.equal(updatedCart.total_cents, 13600);

    // 6. Place order
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        shippingName: 'Elena Vance',
        shippingEmail: 'elena@example.com',
        shippingAddress: '742 Evergreen Terrace',
        shippingCity: 'Portland',
        shippingPostal: '97205'
      })
    });
    assert.equal(orderRes.status, 201);
    const { order } = await orderRes.json();
    assert.match(order.order_number, /^ATL-\d{4}-[A-F0-9]{6}$/);
    assert.equal(order.total_cents, 13600);
    assert.equal(order.items.length, 1);
    assert.equal(order.items[0].quantity, 2);

    // 7. Verify stock decremented from 18 to 16 and cart cleared
    const prodRes = await fetch(`${baseUrl}/api/products/1`);
    const { product } = await prodRes.json();
    assert.equal(product.stock, 16);

    const emptyCartRes = await fetch(`${baseUrl}/api/cart`, {
      headers: { Cookie: cookie }
    });
    const emptyCart = await emptyCartRes.json();
    assert.equal(emptyCart.item_count, 0);

    // 8. Verify order history retrieval
    const ordersRes = await fetch(`${baseUrl}/api/orders`, {
      headers: { Cookie: cookie }
    });
    assert.equal(ordersRes.status, 200);
    const { orders } = await ordersRes.json();
    assert.equal(orders.length, 1);
    assert.equal(orders[0].order_number, order.order_number);
  });
});
