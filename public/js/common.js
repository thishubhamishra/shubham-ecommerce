window.Atelier = (() => {
  function formatMoney(cents) {
    return `$${(Number(cents || 0) / 100).toFixed(2)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function api(url, options = {}) {
    const config = {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    };
    if (config.body && typeof config.body !== 'string') {
      config.body = JSON.stringify(config.body);
    }

    const res = await fetch(url, config);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.error || `Request failed (${res.status})`);
      error.status = res.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function showToast(message, isError = false) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast${isError ? ' error' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  function updateCartBadge(count) {
    const badges = document.querySelectorAll('[data-cart-count]');
    badges.forEach((el) => {
      el.textContent = String(count || 0);
    });
  }

  function stockBadgeHtml(stock) {
    if (stock <= 0) {
      return '<span class="stock-tag stock-out">Out of stock</span>';
    }
    if (stock <= 5) {
      return `<span class="stock-tag stock-low">Only ${stock} left</span>`;
    }
    return `<span class="stock-tag stock-in">In stock (${stock})</span>`;
  }

  async function syncHeaderState() {
    try {
      const [authData, cartData] = await Promise.all([api('/api/auth/me'), api('/api/cart')]);
      updateCartBadge(cartData.item_count);
      const accountLink = document.getElementById('nav-account-link');
      if (accountLink) {
        if (authData.user) {
          accountLink.textContent = authData.user.name.split(' ')[0];
          accountLink.title = `Signed in as ${authData.user.email}`;
        } else {
          accountLink.textContent = 'Sign in';
          accountLink.title = 'Sign in or create an account';
        }
      }
      return { user: authData.user, cart: cartData };
    } catch {
      return { user: null, cart: { item_count: 0, items: [] } };
    }
  }

  async function addToCart(productId, quantity = 1) {
    const cart = await api('/api/cart/items', {
      method: 'POST',
      body: { productId, quantity }
    });
    updateCartBadge(cart.item_count);
    return cart;
  }

  return {
    api,
    formatMoney,
    escapeHtml,
    showToast,
    updateCartBadge,
    stockBadgeHtml,
    syncHeaderState,
    addToCart
  };
})();
