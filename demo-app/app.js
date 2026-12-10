/* TestPilot demo storefront. Contains five deliberately seeded defects (D1-D5). */
const PRODUCTS = [
  { id: 1, name: "Aurora Headphones", price: 42.0, blurb: "Closed-back, 30h battery." },
  { id: 2, name: "Nimbus Keyboard", price: 89.0, blurb: "Low-profile mechanical." },
  { id: 3, name: "Orbit Mouse", price: 25.0, blurb: "Lightweight wireless." },
];

const $ = (sel, root = document) => root.querySelector(sel);
const byTestId = (id, root = document) => root.querySelector(`[data-testid="${id}"]`);
const money = (n) => `$${n.toFixed(2)}`;
const cart = () => JSON.parse(localStorage.getItem("tp_cart") || "[]");
const saveCart = (items) => localStorage.setItem("tp_cart", JSON.stringify(items));

function renderNav() {
  const mount = byTestId("nav");
  if (!mount) return;
  const page = document.body.dataset.page;
  mount.innerHTML = `
    <a href="catalog.html" data-testid="nav-catalog" ${page === "catalog" ? 'aria-current="page"' : ""}>Catalog</a>
    <a href="cart.html" data-testid="nav-cart" ${page === "cart" ? 'aria-current="page"' : ""}>Cart</a>
    <a href="orders.html" data-testid="nav-orders" ${page === "orders" ? 'aria-current="page"' : ""}>Orders</a>
    <a href="search.html" data-testid="nav-search" ${page === "search" ? 'aria-current="page"' : ""}>Search</a>
  `;
}

function initLogin() {
  const form = byTestId("login-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = byTestId("email").value.trim();
    const password = byTestId("password").value;
    const error = byTestId("login-error");
    error.textContent = "";

    if (!email || !password) {
      error.textContent = "Email and password are required.";
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      error.textContent = "Enter a valid email address.";
      return;
    }
    // D1 (seeded): requirements demand >= 8 characters; this accepts 6 or 7.
    const passwordAccepted = password === "demo1234" || (password.length >= 6 && password.length < 8);
    if (email === "demo@testpilot.dev" && passwordAccepted) {
      localStorage.setItem("tp_user", email);
      window.location.href = "catalog.html";
      return;
    }
    error.textContent = "Invalid email or password.";
  });
}

function renderCatalog() {
  const grid = byTestId("catalog-grid");
  if (!grid) return;
  grid.innerHTML = PRODUCTS.map(
    (p) => `
    <article class="card">
      <h3>${p.name}</h3>
      <p class="muted">${p.blurb}</p>
      <p class="price">${money(p.price)}</p>
      <div class="row">
        <a href="product.html?id=${p.id}"><button type="button">View details</button></a>
        <button type="button" class="primary" data-testid="product-add" data-id="${p.id}">Add to cart</button>
      </div>
    </article>`
  ).join("");
  grid.querySelectorAll("[data-testid='product-add']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.id);
      const items = cart();
      items.push(id);
      saveCart(items);
      btn.textContent = "Added";
    });
  });
}

function renderProduct() {
  const mount = byTestId("product-detail");
  if (!mount) return;
  const id = Number(new URLSearchParams(location.search).get("id") || 1);
  const product = PRODUCTS.find((p) => p.id === id) || PRODUCTS[0];
  mount.innerHTML = `
    <h2>${product.name}</h2>
    <p class="muted">${product.blurb}</p>
    <p class="price">${money(product.price)}</p>
    <button class="primary" data-testid="product-add" data-id="${product.id}">Add to cart</button>
  `;
  byTestId("product-add", mount).addEventListener("click", () => {
    const items = cart();
    items.push(product.id);
    saveCart(items);
  });
}

function renderCart() {
  const mount = byTestId("cart-body");
  if (!mount) return;
  const items = cart();
  if (!items.length) {
    mount.innerHTML = `<p class="muted" data-testid="cart-empty">Your cart is empty. <a href="catalog.html">Browse the catalog</a>.</p>`;
    return;
  }
  const counts = items.reduce((acc, id) => ({ ...acc, [id]: (acc[id] || 0) + 1 }), {});
  const rows = Object.entries(counts)
    .map(([id, qty]) => {
      const p = PRODUCTS.find((x) => x.id === Number(id));
      return `<tr><td>${p.name}</td><td>${qty}</td><td>${money(p.price)}</td><td>${money(p.price * qty)}</td></tr>`;
    })
    .join("");
  const subtotal = items.reduce((sum, id) => sum + (PRODUCTS.find((p) => p.id === id)?.price || 0), 0);
  const shipping = 5.0;
  mount.innerHTML = `
    <table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Line</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="totals">
      <tbody>
        <tr><td>Subtotal</td><td data-testid="cart-subtotal">${money(subtotal)}</td></tr>
        <tr><td>Shipping</td><td data-testid="cart-shipping">${money(shipping)}</td></tr>
        <tr><td><strong>Total</strong></td><td><strong data-testid="cart-total">${money(subtotal)}</strong></td></tr>
      </tbody>
    </table>
    <p><a href="checkout.html"><button class="primary" type="button">Proceed to checkout</button></a></p>
  `;
  // D2 (seeded): the total omits shipping; requirement says total = subtotal + 5.00.
}

function initCheckout() {
  const apply = byTestId("coupon-apply");
  if (!apply) return;
  apply.addEventListener("click", () => {
    const value = byTestId("coupon").value.trim();
    // D3 (seeded): an empty coupon silently succeeds; requirement demands a validation error.
    if (value) {
      byTestId("coupon-status").textContent = "Coupon applied.";
    }
  });
  byTestId("checkout-submit").addEventListener("click", () => {
    localStorage.removeItem("tp_cart");
    byTestId("checkout-success").textContent = "Order placed. Thank you!";
  });
}

function initSearch() {
  const form = byTestId("search-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = byTestId("search-input").value.trim();
    const results = byTestId("search-results");
    results.innerHTML = "";
    if (!query) {
      results.innerHTML = `<p class="muted">Enter a search term.</p>`;
      return;
    }
    // D5 (seeded): emoji queries throw, so the results list never renders.
    if (/\p{Extended_Pictographic}/u.test(query)) {
      throw new Error("Search pipeline failed: unsupported grapheme cluster");
    }
    const matches = PRODUCTS.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
    results.innerHTML = matches.length
      ? matches.map((p) => `<div class="card"><h3>${p.name}</h3><p class="price">${money(p.price)}</p></div>`).join("")
      : `<p class="muted">No results for “${query}”.</p>`;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  renderNav();
  const page = document.body.dataset.page;
  if (page === "login") initLogin();
  if (page === "catalog") renderCatalog();
  if (page === "product") renderProduct();
  if (page === "cart") renderCart();
  if (page === "checkout") initCheckout();
  if (page === "search") initSearch();
});
