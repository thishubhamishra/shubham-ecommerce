document.addEventListener('DOMContentLoaded', async () => {
  const { api, escapeHtml, showToast, syncHeaderState } = window.Atelier;

  const rootEl = document.getElementById('account-root');
  const nextUrl = new URLSearchParams(window.location.search).get('next') || '/';

  function renderProfile(user) {
    rootEl.innerHTML = `
      <div class="panel">
        <span class="hero-eyebrow" style="margin-bottom: 0.3rem;">Member Account</span>
        <h1 class="page-title" style="font-size: 1.75rem;">${escapeHtml(user.name)}</h1>
        <p class="page-subtitle" style="margin-bottom: 1.4rem;">${escapeHtml(user.email)}</p>
        <div style="display: grid; gap: 0.75rem;">
          <a href="/orders" class="btn btn-primary">View Order History</a>
          <a href="/cart" class="btn btn-secondary">Go to Shopping Cart</a>
          <button type="button" id="logout-btn" class="btn btn-danger-ghost" style="justify-self: start;">
            Sign Out
          </button>
        </div>
      </div>
    `;

    document.getElementById('logout-btn').addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' });
      showToast('Signed out.');
      await syncHeaderState();
      renderAuthForms('login');
    });
  }

  function renderAuthForms(initialTab = 'login') {
    let activeTab = initialTab;

    rootEl.innerHTML = `
      <div class="panel">
        <div class="auth-tabs">
          <button type="button" class="auth-tab ${activeTab === 'login' ? 'active' : ''}" data-tab="login">Sign In</button>
          <button type="button" class="auth-tab ${activeTab === 'register' ? 'active' : ''}" data-tab="register">Create Account</button>
        </div>

        <div id="auth-error"></div>

        <form id="login-form" class="form-stack" style="display: ${activeTab === 'login' ? 'grid' : 'none'};">
          <div class="field-group">
            <label for="login-email">Email</label>
            <input id="login-email" name="email" type="email" class="input-field" required placeholder="you@example.com" />
          </div>
          <div class="field-group">
            <label for="login-password">Password</label>
            <input id="login-password" name="password" type="password" class="input-field" required placeholder="••••••••" />
          </div>
          <button type="submit" class="btn btn-primary" style="width: 100%;">Sign In</button>
          <button type="button" id="demo-fill-btn" class="btn btn-secondary" style="width: 100%;">
            Use Demo Customer (demo@atelier.shop)
          </button>
        </form>

        <form id="register-form" class="form-stack" style="display: ${activeTab === 'register' ? 'grid' : 'none'};">
          <div class="field-group">
            <label for="reg-name">Full Name</label>
            <input id="reg-name" name="name" type="text" class="input-field" required minlength="2" placeholder="Alex Rivera" />
          </div>
          <div class="field-group">
            <label for="reg-email">Email</label>
            <input id="reg-email" name="email" type="email" class="input-field" required placeholder="alex@example.com" />
          </div>
          <div class="field-group">
            <label for="reg-password">Password (min 6 characters)</label>
            <input id="reg-password" name="password" type="password" class="input-field" required minlength="6" placeholder="Create a password" />
          </div>
          <button type="submit" class="btn btn-accent" style="width: 100%;">Create Account</button>
        </form>
      </div>
    `;

    const errBox = document.getElementById('auth-error');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    rootEl.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeTab = tab.dataset.tab;
        errBox.innerHTML = '';
        rootEl.querySelectorAll('.auth-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === activeTab));
        loginForm.style.display = activeTab === 'login' ? 'grid' : 'none';
        registerForm.style.display = activeTab === 'register' ? 'grid' : 'none';
      });
    });

    document.getElementById('demo-fill-btn').addEventListener('click', () => {
      loginForm.email.value = 'demo@atelier.shop';
      loginForm.password.value = 'demo1234';
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.innerHTML = '';
      try {
        await api('/api/auth/login', {
          method: 'POST',
          body: {
            email: loginForm.email.value.trim(),
            password: loginForm.password.value
          }
        });
        window.location.href = nextUrl;
      } catch (err) {
        errBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });

    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.innerHTML = '';
      try {
        await api('/api/auth/register', {
          method: 'POST',
          body: {
            name: registerForm.name.value.trim(),
            email: registerForm.email.value.trim(),
            password: registerForm.password.value
          }
        });
        window.location.href = nextUrl;
      } catch (err) {
        errBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  const { user } = await syncHeaderState();
  if (user) {
    renderProfile(user);
  } else {
    renderAuthForms('login');
  }
});
