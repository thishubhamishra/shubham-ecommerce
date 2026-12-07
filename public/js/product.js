document.addEventListener('DOMContentLoaded', async () => {
  const { api, formatMoney, escapeHtml, showToast, stockBadgeHtml, syncHeaderState, addToCart } =
    window.Atelier;

  const rootEl = document.getElementById('product-detail-root');
  const breadcrumbEl = document.getElementById('breadcrumb');
  const relatedSection = document.getElementById('related-section');
  const relatedGrid = document.getElementById('related-grid');

  function resolveProductSlug() {
    const querySlug = new URLSearchParams(window.location.search).get('slug');
    if (querySlug) return querySlug;
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts[0] === 'product' && parts[1]) return decodeURIComponent(parts[1]);
    return '';
  }

  function renderRelated(related) {
    if (!related || !related.length) return;
    relatedSection.style.display = 'block';
    relatedGrid.innerHTML = related
      .map(
        (p) => `
        <article class="product-card">
          <a href="/product/${encodeURIComponent(p.slug)}" class="product-thumb">
            <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" />
          </a>
          <div class="product-body">
            <div class="product-meta">
              <span>${escapeHtml(p.category)}</span>
              <span>★ ${p.rating.toFixed(1)}</span>
            </div>
            <h3 class="product-title">
              <a href="/product/${encodeURIComponent(p.slug)}">${escapeHtml(p.name)}</a>
            </h3>
            <div class="product-footer">
              <span class="price">${formatMoney(p.price_cents)}</span>
              <a href="/product/${encodeURIComponent(p.slug)}" class="btn btn-secondary">View Details</a>
            </div>
          </div>
        </article>
      `
      )
      .join('');
  }

  function renderProduct(product) {
    document.title = `${product.name} — Atelier Goods`;
    breadcrumbEl.innerHTML = `
      <a href="/">Catalog</a>
      <span>/</span>
      <span>${escapeHtml(product.category)}</span>
      <span>/</span>
      <span>${escapeHtml(product.name)}</span>
    `;

    const outOfStock = product.stock <= 0;
    let selectedQty = 1;

    const specsRows = Object.entries(product.specs || {})
      .map(
        ([k, v]) => `
        <div class="spec-row">
          <span class="spec-key">${escapeHtml(k)}</span>
          <span class="spec-val">${escapeHtml(v)}</span>
        </div>
      `
      )
      .join('');

    rootEl.innerHTML = `
      <div class="product-detail-layout">
        <div class="detail-gallery">
          <img src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name)}" />
        </div>
        <div class="detail-info">
          <div class="product-meta" style="justify-content: flex-start; gap: 1rem;">
            <span>${escapeHtml(product.category)}</span>
            <span>★ ${product.rating.toFixed(1)} rating</span>
          </div>
          <h1>${escapeHtml(product.name)}</h1>
          <div class="detail-price-row">
            <span class="detail-price">${formatMoney(product.price_cents)}</span>
            ${stockBadgeHtml(product.stock)}
          </div>
          <p class="detail-copy">${escapeHtml(product.description)}</p>

          <div class="purchase-row">
            <div class="qty-stepper" aria-label="Quantity">
              <button type="button" id="qty-dec" ${outOfStock ? 'disabled' : ''}>−</button>
              <span id="qty-val">${outOfStock ? 0 : 1}</span>
              <button type="button" id="qty-inc" ${outOfStock ? 'disabled' : ''}>+</button>
            </div>
            <button type="button" id="add-to-cart-btn" class="btn btn-primary" ${outOfStock ? 'disabled' : ''}>
              ${outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </button>
            <button type="button" id="buy-now-btn" class="btn btn-accent" ${outOfStock ? 'disabled' : ''}>
              Buy Now
            </button>
          </div>

          <div class="specs-card">
            <h3>Specifications</h3>
            <div class="specs-list">
              ${specsRows || '<div class="spec-row"><span>Standard edition</span></div>'}
            </div>
          </div>
        </div>
      </div>
    `;

    if (outOfStock) return;

    const qtyValEl = document.getElementById('qty-val');
    document.getElementById('qty-dec').addEventListener('click', () => {
      if (selectedQty > 1) {
        selectedQty -= 1;
        qtyValEl.textContent = String(selectedQty);
      }
    });

    document.getElementById('qty-inc').addEventListener('click', () => {
      if (selectedQty < product.stock) {
        selectedQty += 1;
        qtyValEl.textContent = String(selectedQty);
      } else {
        showToast(`Maximum ${product.stock} available in stock.`, true);
      }
    });

    document.getElementById('add-to-cart-btn').addEventListener('click', async () => {
      try {
        await addToCart(product.id, selectedQty);
        showToast(`Added ${selectedQty} × ${product.name} to cart.`);
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById('buy-now-btn').addEventListener('click', async () => {
      try {
        await addToCart(product.id, selectedQty);
        window.location.href = '/cart';
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  syncHeaderState();

  const slug = resolveProductSlug();
  if (!slug) {
    rootEl.innerHTML = `
      <div class="empty-state">
        <h3>Product not specified</h3>
        <p>Return to the catalog to browse available objects.</p>
        <a href="/" class="btn btn-primary">Browse Catalog</a>
      </div>
    `;
    return;
  }

  try {
    const data = await api(`/api/products/${encodeURIComponent(slug)}`);
    renderProduct(data.product);
    renderRelated(data.related);
  } catch (err) {
    rootEl.innerHTML = `
      <div class="empty-state">
        <h3>Product not found</h3>
        <p>${escapeHtml(err.message)}</p>
        <a href="/" class="btn btn-primary">Return to Catalog</a>
      </div>
    `;
  }
});
