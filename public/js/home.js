document.addEventListener('DOMContentLoaded', () => {
  const { api, formatMoney, escapeHtml, showToast, stockBadgeHtml, syncHeaderState, addToCart } =
    window.Atelier;

  const gridEl = document.getElementById('product-grid');
  const pillsEl = document.getElementById('category-pills');
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');

  let activeCategory = 'all';
  let categoriesRendered = false;
  let searchTimer = null;

  function renderCategoryPills(categories) {
    if (categoriesRendered) return;
    categoriesRendered = true;
    const allButtons = ['all', ...categories]
      .map((cat) => {
        const label = cat === 'all' ? 'All Objects' : cat;
        const activeClass = cat === activeCategory ? ' active' : '';
        return `<button type="button" class="pill-btn${activeClass}" data-category="${escapeHtml(cat)}">${escapeHtml(label)}</button>`;
      })
      .join('');
    pillsEl.innerHTML = allButtons;

    pillsEl.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.category;
        pillsEl.querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        loadProducts();
      });
    });
  }

  function renderProducts(products) {
    if (!products.length) {
      gridEl.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>No matching products found</h3>
          <p>Try clearing your search term or switching categories.</p>
          <button type="button" class="btn btn-secondary" id="reset-filters-btn">Reset Filters</button>
        </div>
      `;
      document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
        activeCategory = 'all';
        searchInput.value = '';
        sortSelect.value = 'featured';
        pillsEl.querySelectorAll('.pill-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.category === 'all');
        });
        loadProducts();
      });
      return;
    }

    gridEl.innerHTML = products
      .map((p) => {
        const detailHref = `/product/${encodeURIComponent(p.slug)}`;
        const outOfStock = p.stock <= 0;
        return `
          <article class="product-card">
            <a href="${detailHref}" class="product-thumb">
              <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" loading="lazy" />
              ${p.featured ? '<span class="badge-featured">Featured</span>' : ''}
            </a>
            <div class="product-body">
              <div class="product-meta">
                <span>${escapeHtml(p.category)}</span>
                <span>★ ${p.rating.toFixed(1)}</span>
              </div>
              <h2 class="product-title">
                <a href="${detailHref}">${escapeHtml(p.name)}</a>
              </h2>
              <p class="product-desc">${escapeHtml(p.short_description)}</p>
              <div class="product-footer">
                <div>
                  <div class="price">${formatMoney(p.price_cents)}</div>
                  ${stockBadgeHtml(p.stock)}
                </div>
                <button
                  type="button"
                  class="btn btn-primary"
                  data-add-id="${p.id}"
                  ${outOfStock ? 'disabled' : ''}
                >
                  ${outOfStock ? 'Sold Out' : 'Add to Cart'}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    gridEl.querySelectorAll('[data-add-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const productId = Number(btn.dataset.addId);
        const originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Adding...';
        try {
          await addToCart(productId, 1);
          showToast('Added item to your cart.');
        } catch (err) {
          showToast(err.message, true);
        } finally {
          btn.disabled = false;
          btn.textContent = originalText;
        }
      });
    });
  }

  async function loadProducts() {
    const params = new URLSearchParams();
    if (activeCategory && activeCategory !== 'all') params.set('category', activeCategory);
    if (searchInput.value.trim()) params.set('q', searchInput.value.trim());
    if (sortSelect.value) params.set('sort', sortSelect.value);

    try {
      const data = await api(`/api/products?${params.toString()}`);
      renderCategoryPills(data.categories);
      renderProducts(data.products);
    } catch (err) {
      gridEl.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    }
  }

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadProducts, 220);
  });

  sortSelect.addEventListener('change', loadProducts);

  syncHeaderState();
  loadProducts();
});
