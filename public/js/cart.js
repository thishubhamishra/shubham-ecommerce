document.addEventListener('DOMContentLoaded', async () => {
  const { api, formatMoney, escapeHtml, showToast, updateCartBadge, syncHeaderState } =
    window.Atelier;

  const rootEl = document.getElementById('cart-root');
  let currentUser = null;
  let currentCart = null;

  function renderCart() {
    updateCartBadge(currentCart.item_count);

    if (!currentCart.items.length) {
      rootEl.innerHTML = `
        <div class="empty-state">
          <h3>Your cart is empty</h3>
          <p>Browse our catalog to add stoneware, workspace tools, or home objects.</p>
          <a href="/" class="btn btn-primary">Explore Catalog</a>
        </div>
      `;
      return;
    }

    const threshold = currentCart.free_shipping_threshold_cents || 10000;
    const remaining = Math.max(0, threshold - currentCart.subtotal_cents);
    const pct = Math.min(100, Math.round((currentCart.subtotal_cents / threshold) * 100));

    const itemsHtml = currentCart.items
      .map(
        (item) => `
        <div class="cart-item" data-product-id="${item.product_id}">
          <a href="/product/${encodeURIComponent(item.slug)}">
            <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.name)}" class="cart-item-img" />
          </a>
          <div>
            <a href="/product/${encodeURIComponent(item.slug)}" class="cart-item-title">${escapeHtml(item.name)}</a>
            <div class="cart-item-meta">
              ${escapeHtml(item.category)} · ${formatMoney(item.price_cents)} each
            </div>
            <div class="cart-item-meta">In stock: ${item.stock}</div>
          </div>
          <div class="cart-item-actions">
            <strong>${formatMoney(item.line_total_cents)}</strong>
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <div class="qty-stepper" style="height: 34px;">
                <button type="button" class="qty-btn" data-action="dec" data-id="${item.product_id}" style="height:34px; width:30px;">−</button>
                <span style="min-width:28px; font-size:0.9rem;">${item.quantity}</span>
                <button type="button" class="qty-btn" data-action="inc" data-id="${item.product_id}" style="height:34px; width:30px;">+</button>
              </div>
              <button type="button" class="btn btn-danger-ghost" data-remove-id="${item.product_id}">Remove</button>
            </div>
          </div>
        </div>
      `
      )
      .join('');

    const authCheckoutHtml = currentUser
      ? `
        <form id="checkout-form" class="form-stack">
          <div id="checkout-error"></div>
          <div class="field-group">
            <label for="shipping-name">Full Name</label>
            <input id="shipping-name" name="shippingName" class="input-field" required value="${escapeHtml(currentUser.name)}" />
          </div>
          <div class="field-group">
            <label for="shipping-email">Confirmation Email</label>
            <input id="shipping-email" name="shippingEmail" type="email" class="input-field" required value="${escapeHtml(currentUser.email)}" />
          </div>
          <div class="field-group">
            <label for="shipping-address">Street Address</label>
            <input id="shipping-address" name="shippingAddress" class="input-field" required placeholder="420 Studio Way, Apt 3B" />
          </div>
          <div class="form-row-2">
            <div class="field-group">
              <label for="shipping-city">City</label>
              <input id="shipping-city" name="shippingCity" class="input-field" required placeholder="Portland" />
            </div>
            <div class="field-group">
              <label for="shipping-postal">Postal Code</label>
              <input id="shipping-postal" name="shippingPostal" class="input-field" required placeholder="97205" />
            </div>
          </div>
          <button type="submit" id="place-order-btn" class="btn btn-accent" style="width: 100%; margin-top: 0.3rem;">
            Place Order · ${formatMoney(currentCart.total_cents)}
          </button>
        </form>
      `
      : `
        <div class="alert alert-info">
          Sign in or register to complete your order and save your receipt to your account. Your cart items will stay saved.
        </div>
        <a href="/account?next=/cart" class="btn btn-primary" style="width: 100%;">
          Sign In / Register to Checkout
        </a>
      `;

    rootEl.innerHTML = `
      <div class="cart-layout">
        <div class="panel">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.1rem;">
            <h2 style="margin:0; font-size:1.1rem;">Items (${currentCart.item_count})</h2>
            <button type="button" id="clear-cart-btn" class="btn btn-danger-ghost">Clear Cart</button>
          </div>
          <div>${itemsHtml}</div>
        </div>

        <div class="panel">
          <h2 style="margin:0 0 1rem; font-size:1.15rem;">Order Summary</h2>
          <div class="shipping-progress">
            <div>
              ${
                remaining === 0
                  ? 'You unlocked <strong>free shipping</strong>!'
                  : `Add <strong>${formatMoney(remaining)}</strong> more for free shipping.`
              }
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${pct}%;"></div>
            </div>
          </div>

          <div class="summary-row">
            <span>Subtotal</span>
            <span>${formatMoney(currentCart.subtotal_cents)}</span>
          </div>
          <div class="summary-row">
            <span>Shipping</span>
            <span>${currentCart.shipping_cents === 0 ? 'Free' : formatMoney(currentCart.shipping_cents)}</span>
          </div>
          <div class="summary-total" style="margin-bottom: 1.35rem;">
            <span>Total</span>
            <span>${formatMoney(currentCart.total_cents)}</span>
          </div>

          ${authCheckoutHtml}
        </div>
      </div>
    `;

    rootEl.querySelectorAll('.qty-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const productId = Number(btn.dataset.id);
        const item = currentCart.items.find((i) => i.product_id === productId);
        if (!item) return;
        const delta = btn.dataset.action === 'inc' ? 1 : -1;
        const nextQty = item.quantity + delta;
        try {
          currentCart = await api(`/api/cart/items/${productId}`, {
            method: 'PATCH',
            body: { quantity: nextQty }
          });
          renderCart();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });

    rootEl.querySelectorAll('[data-remove-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const productId = Number(btn.dataset.removeId);
        try {
          currentCart = await api(`/api/cart/items/${productId}`, { method: 'DELETE' });
          showToast('Item removed from cart.');
          renderCart();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });

    document.getElementById('clear-cart-btn')?.addEventListener('click', async () => {
      try {
        currentCart = await api('/api/cart', { method: 'DELETE' });
        showToast('Cart cleared.');
        renderCart();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById('checkout-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errBox = document.getElementById('checkout-error');
      const submitBtn = document.getElementById('place-order-btn');
      errBox.innerHTML = '';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Processing order...';

      const payload = {
        shippingName: form.shippingName.value.trim(),
        shippingEmail: form.shippingEmail.value.trim(),
        shippingAddress: form.shippingAddress.value.trim(),
        shippingCity: form.shippingCity.value.trim(),
        shippingPostal: form.shippingPostal.value.trim()
      };

      try {
        const { order } = await api('/api/orders', {
          method: 'POST',
          body: payload
        });
        window.location.href = `/orders?confirmed=${encodeURIComponent(order.order_number)}`;
      } catch (err) {
        errBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
        submitBtn.disabled = false;
        submitBtn.textContent = `Place Order · ${formatMoney(currentCart.total_cents)}`;
      }
    });
  }

  const state = await syncHeaderState();
  currentUser = state.user;
  currentCart = state.cart;
  renderCart();
});
