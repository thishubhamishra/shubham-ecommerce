document.addEventListener('DOMContentLoaded', async () => {
  const { api, formatMoney, escapeHtml, syncHeaderState } = window.Atelier;

  const bannerEl = document.getElementById('confirmation-banner');
  const rootEl = document.getElementById('orders-root');
  const confirmedOrderNum = new URLSearchParams(window.location.search).get('confirmed');

  const { user } = await syncHeaderState();

  if (!user) {
    rootEl.innerHTML = `
      <div class="empty-state">
        <h3>Sign in to view your orders</h3>
        <p>Your order history is tied to your Atelier account.</p>
        <a href="/account?next=/orders" class="btn btn-primary">Sign In</a>
      </div>
    `;
    return;
  }

  if (confirmedOrderNum) {
    bannerEl.innerHTML = `
      <div class="alert alert-success">
        <strong>Order ${escapeHtml(confirmedOrderNum)} confirmed!</strong> Thank you for shopping with Atelier Goods. Your inventory has been reserved and your receipt is below.
      </div>
    `;
  }

  try {
    const { orders } = await api('/api/orders');
    if (!orders.length) {
      rootEl.innerHTML = `
        <div class="empty-state">
          <h3>No orders placed yet</h3>
          <p>When you check out, your order confirmation and receipt will appear here.</p>
          <a href="/" class="btn btn-primary">Browse Catalog</a>
        </div>
      `;
      return;
    }

    rootEl.innerHTML = `
      <div class="orders-list">
        ${orders
          .map((order) => {
            const isHighlighted = confirmedOrderNum && order.order_number === confirmedOrderNum;
            const itemsHtml = (order.items || [])
              .map(
                (item) => `
                <div class="order-item-row">
                  <span>
                    <strong>${item.quantity}×</strong>
                    ${
                      item.slug
                        ? `<a href="/product/${encodeURIComponent(item.slug)}" style="text-decoration: underline;">${escapeHtml(item.product_name)}</a>`
                        : escapeHtml(item.product_name)
                    }
                    <span style="color: var(--ink-subtle);">(${formatMoney(item.unit_price_cents)} each)</span>
                  </span>
                  <strong>${formatMoney(item.line_total_cents)}</strong>
                </div>
              `
              )
              .join('');

            return `
              <article class="order-card" style="${isHighlighted ? 'border-color: var(--success);' : ''}">
                <div class="order-head">
                  <div>
                    <div style="font-weight: 700;">Order ${escapeHtml(order.order_number)}</div>
                    <div style="font-size: 0.84rem; color: var(--ink-subtle);">
                      Placed ${escapeHtml(order.created_at)} UTC
                    </div>
                  </div>
                  <div style="display: flex; align-items: center; gap: 0.9rem;">
                    <span class="stock-tag stock-in">${escapeHtml(order.status)}</span>
                    <strong style="font-size: 1.05rem;">${formatMoney(order.total_cents)}</strong>
                  </div>
                </div>
                <div class="order-body">
                  <div style="margin-bottom: 0.9rem; font-size: 0.88rem; color: var(--ink-muted);">
                    <strong>Ship to:</strong> ${escapeHtml(order.shipping_name)} —
                    ${escapeHtml(order.shipping_address)}, ${escapeHtml(order.shipping_city)} ${escapeHtml(order.shipping_postal)}
                    (${escapeHtml(order.shipping_email)})
                  </div>
                  <div>${itemsHtml}</div>
                  <div style="margin-top: 0.8rem; padding-top: 0.7rem; border-top: 1px solid var(--surface-alt); display: flex; justify-content: flex-end; gap: 1.5rem; font-size: 0.88rem; color: var(--ink-muted);">
                    <span>Subtotal: ${formatMoney(order.subtotal_cents)}</span>
                    <span>Shipping: ${order.shipping_cents === 0 ? 'Free' : formatMoney(order.shipping_cents)}</span>
                    <strong style="color: var(--ink);">Total: ${formatMoney(order.total_cents)}</strong>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  } catch (err) {
    rootEl.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
  }
});
