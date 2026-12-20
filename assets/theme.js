(function() {
  const WISHLIST_KEY = 'coach_wishlist_items';
  const DEMO_CART_KEY = 'coach_demo_cart_items';

  function getWishlist() {
    try { return JSON.parse(localStorage.getItem(WISHLIST_KEY)) || []; }
    catch { return []; }
  }
  function saveWishlist(list) {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    updateWishlistUI();
  }
  window.toggleWishlist = function(item) {
    let list = getWishlist();
    const exists = list.find(x => String(x.id) === String(item.id));
    if (exists) list = list.filter(x => String(x.id) !== String(item.id));
    else list.push(item);
    saveWishlist(list);
  };
  function updateWishlistUI() {
    const list = getWishlist();
    document.querySelectorAll('[data-wishlist-count]').forEach(el => {
      el.textContent = list.length;
      el.style.display = list.length ? 'inline-flex' : 'none';
    });
    document.querySelectorAll('[data-wishlist-id]').forEach(btn => {
      const id = btn.getAttribute('data-wishlist-id');
      btn.classList.toggle('active', list.some(x => String(x.id) === String(id)));
    });
    const body = document.getElementById('wishlist-drawer-body');
    if (body) {
      if (!list.length) {
        body.innerHTML = '<p style="color:#666;font-size:14px;">Your wishlist is empty. Tap the heart icon on any item to save it here.</p>';
      } else {
        body.innerHTML = list.map(item => `
          <div class="drawer-item">
            <img src="${item.image}" alt="${item.title}">
            <div>
              <a href="${item.url}" style="font-weight:500;font-size:14px;display:block;margin-bottom:4px;">${item.title}</a>
              <div style="font-size:13px;color:#666;margin-bottom:10px;">${item.price}</div>
              <button class="btn-primary" style="padding:7px 14px;font-size:10px;" onclick='window.toggleWishlist(${JSON.stringify(item).replace(/'/g, "&#39;")})'>Remove</button>
            </div>
          </div>
        `).join('');
      }
    }
  }

  function getDemoCart() {
    try { return JSON.parse(localStorage.getItem(DEMO_CART_KEY)) || []; }
    catch { return []; }
  }
  function saveDemoCart(items) {
    localStorage.setItem(DEMO_CART_KEY, JSON.stringify(items));
  }

  function openDrawer(id) {
    document.getElementById('drawer-backdrop')?.classList.add('open');
    document.getElementById(id)?.classList.add('open');
  }
  window.openMobileMenu = function() { openDrawer('mobile-drawer'); };

  window.toggleMobileSearch = function(forceState) {
    var bar = document.getElementById('mobile-search-bar');
    if (!bar) return;
    var nextOpen = typeof forceState === 'boolean' ? forceState : !bar.classList.contains('open');
    bar.classList.toggle('open', nextOpen);
    bar.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
    if (nextOpen) {
      setTimeout(function() {
        var inp = document.getElementById('mobile-search-input');
        if (inp) inp.focus();
      }, 40);
    }
  };

  window.closeAllDrawers = function() {
    document.getElementById('drawer-backdrop')?.classList.remove('open');
    document.querySelectorAll('.side-drawer, .mobile-drawer').forEach(d => d.classList.remove('open'));
  };
  window.openCartDrawer = function() { openDrawer('cart-drawer'); refreshCart(); };
  window.openWishlistDrawer = function() { updateWishlistUI(); openDrawer('wishlist-drawer'); };

  window.addToCartAjax = function(variantId, qty = 1, fallbackItem = null, options = {}) {
    const shouldOpenDrawer = Boolean(options && options.openDrawer);
    const finish = () => {
      window.refreshCart();
      if (shouldOpenDrawer) {
        window.openCartDrawer();
      }
    };
    if (!variantId || String(variantId).startsWith('demo-')) {
      const items = getDemoCart();
      const existing = items.find(i => i.id === variantId);
      if (existing) existing.quantity += qty;
      else if (fallbackItem) items.push({ ...fallbackItem, id: variantId, quantity: qty });
      saveDemoCart(items);
      finish();
      return;
    }
    fetch('/cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: variantId, quantity: qty })
    })
    .then(res => {
      if (!res.ok) throw new Error('Shopify cart error');
      return res.json();
    })
    .then(() => { finish(); })
    .catch(() => {
      if (fallbackItem) {
        const items = getDemoCart();
        items.push({ ...fallbackItem, id: variantId, quantity: qty });
        saveDemoCart(items);
      }
      finish();
    });
  };

  function renderCartDrawer(items, totalCents, isDemo) {
    const count = items.reduce((sum, i) => sum + (i.quantity || 1), 0);
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = count;
      el.style.display = count ? 'inline-flex' : 'none';
    });
    const body = document.getElementById('cart-drawer-body');
    const sub = document.getElementById('cart-drawer-subtotal');
    if (sub) sub.textContent = '$' + (totalCents / 100).toFixed(2);
    if (!body) return;
    if (!items.length) {
      body.innerHTML = '<p style="color:#666;font-size:14px;">Your shopping bag is currently empty.</p>';
      return;
    }
    body.innerHTML = items.map((item, idx) => {
      const linePrice = isDemo ? (item.priceCents * item.quantity) : item.final_line_price;
      const removeAction = isDemo
        ? `window.removeDemoCartItem(${idx})`
        : `window.updateCartLine('${item.key}', 0)`;
      return `
        <div class="drawer-item">
          <img src="${item.image || ''}" alt="${item.title}">
          <div>
            <div style="font-weight:500;font-size:14px;margin-bottom:4px;">${item.title}</div>
            <div style="font-size:13px;color:#666;margin-bottom:8px;">Qty: ${item.quantity} &middot; $${(linePrice / 100).toFixed(2)}</div>
            <button style="background:none;border:none;padding:0;text-decoration:underline;font-size:12px;cursor:pointer;" onclick="${removeAction}">Remove</button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.removeDemoCartItem = function(idx) {
    const items = getDemoCart();
    items.splice(idx, 1);
    saveDemoCart(items);
    refreshCart();
  };

  window.refreshCart = function() {
    fetch('/cart.js')
      .then(r => r.json())
      .then(cart => {
        if (cart && cart.items && cart.items.length > 0) {
          renderCartDrawer(cart.items, cart.total_price, false);
        } else {
          const demo = getDemoCart();
          const total = demo.reduce((s, i) => s + (i.priceCents * i.quantity), 0);
          renderCartDrawer(demo, total, true);
        }
      })
      .catch(() => {
        const demo = getDemoCart();
        const total = demo.reduce((s, i) => s + (i.priceCents * i.quantity), 0);
        renderCartDrawer(demo, total, true);
      });
  };

  window.updateCartLine = function(key, qty) {
    fetch('/cart/change.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: key, quantity: qty })
    }).then(() => refreshCart());
  };

  document.addEventListener('DOMContentLoaded', () => {
    updateWishlistUI();
    refreshCart();
  });
})();
