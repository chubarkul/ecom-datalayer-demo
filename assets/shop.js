/* ==========================================================================
   Активный кейс: ?case=N в URL → запоминаем в localStorage → по умолчанию 1
   ========================================================================== */
const CASE_KEY = 'demo_case_v2';

const CASE = (function () {
  const fromUrl = Number(new URLSearchParams(location.search).get('case'));
  let id = fromUrl || Number(localStorage.getItem(CASE_KEY)) || 1;
  let c = CASES.find(function (x) { return x.id === id; }) || CASES[0];
  localStorage.setItem(CASE_KEY, String(c.id));
  return c;
})();

/* ==========================================================================
   Конфиг
   ========================================================================== */
const SHOP = {
  currency: CASE.currency || 'RUB',
  symbol: CASE.symbol || '₽',
  // Впиши номер счётчика Метрики, чтобы дублировать шаги воронки в reachGoal.
  // Пуши в dataLayer работают и без него.
  counterId: null,
};

const PRODUCT = CASE.product;

const CART_KEY = 'demo_cart_v2_c' + CASE.id;
const ORDER_KEY = 'demo_order_v2_c' + CASE.id;
const LAST_ORDER_KEY = 'demo_last_order_v2_c' + CASE.id;

if (typeof CASE.init === 'function') CASE.init();

/* ==========================================================================
   dataLayer
   ========================================================================== */
window.dataLayer = window.dataLayer || [];

function pushDL(event) {
  // Снимок до пуша: GTM дописывает в объект служебный gtm.uniqueEventId
  const snapshot = JSON.parse(JSON.stringify(event));
  const target = typeof CASE.emit === 'function' ? CASE.emit(event) : (window.dataLayer.push(event), 'dataLayer');
  renderDebug(snapshot, target || 'dataLayer');
  rememberPush(snapshot, target || 'dataLayer');
  return event;
}

function reachGoal(goal, params) {
  if (!SHOP.counterId || typeof window.ym !== 'function') return;
  window.ym(SHOP.counterId, 'reachGoal', goal, params);
}

// Товар в формате Метрики. quantity не передаём для detail/impressions.
function productPayload(quantity) {
  const p = {
    id: PRODUCT.id,
    name: PRODUCT.name,
    price: PRODUCT.price,
    brand: PRODUCT.brand,
    category: PRODUCT.category,
    variant: PRODUCT.variant,
  };
  if (quantity != null) p.quantity = quantity;
  return p;
}

function ecom(action, payload, extra) {
  return Object.assign({}, extra, {
    ecommerce: Object.assign({ currencyCode: SHOP.currency }, { [action]: payload }),
  });
}

/* То, что сайт пушит на каждом шаге, пока кейс это не переопределил. */
const CHECKOUT_EVENT = { 1: 'checkout_step_1', 2: 'add_payment_info', 3: 'checkout_step_3', 4: 'checkout_step_4_confirm' };

const STD = {
  detail: function () {
    return ecom('detail', { products: [productPayload()] }, { event: 'product_detail' });
  },
  add: function (ctx) {
    return ecom('add', { products: [productPayload(ctx.qty)] }, { event: 'add_to_cart' });
  },
  remove: function (ctx) {
    return ecom('remove', { products: [productPayload(ctx.qty)] }, { event: 'remove_from_cart' });
  },
  cart: function (ctx) {
    return ecom('cart', {
      products: ctx.cart.qty ? [productPayload(ctx.cart.qty)] : [],
      actionField: { revenue: cartTotal(ctx.cart) },
    }, { event: 'cart_view' });
  },
  checkout: function (ctx) {
    const af = { step: ctx.step, revenue: ctx.revenue };
    if (ctx.option) af.option = ctx.option;
    const extra = { event: CHECKOUT_EVENT[ctx.step] };
    if (ctx.payment) extra.payment_method = ctx.payment;
    return ecom('checkout', { products: [productPayload(ctx.qty)], actionField: af }, extra);
  },
  confirm: function (ctx) {
    return STD.checkout({ step: 4, option: ctx.order.paymentLabel, revenue: ctx.order.revenue,
      qty: ctx.order.qty, payment: ctx.order.payment });
  },
  purchase: function (ctx) {
    return ecom('purchase', {
      actionField: { id: ctx.id, revenue: ctx.order.revenue, shipping: 0, tax: 0 },
      products: [productPayload(ctx.order.qty)],
    }, { event: 'purchase', payment_method: ctx.order.payment });
  },
  thankyou: function () { return null; },
  form_error: function (ctx) {
    return { event: 'checkout_form_error', form_errors: ctx.errors.join(',') };
  },
};

// Шаг воронки → пуши текущего кейса
function track(step, ctx) {
  ctx = ctx || {};
  const std = STD[step];
  const own = CASE.track && CASE.track[step];
  let out = own ? own(ctx, std) : std(ctx);
  if (out == null) return;
  if (!Array.isArray(out)) out = [out];
  out.forEach(function (ev) { if (ev) pushDL(ev); });
}

/* ==========================================================================
   Корзина (localStorage, общая для всех трёх страниц)
   ========================================================================== */
function readCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY));
    if (raw && Number(raw.qty) > 0) return { qty: Number(raw.qty) };
  } catch (e) {
    /* пустая или битая корзина */
  }
  return { qty: 0 };
}

function writeCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  syncCartBadge();
}

function cartTotal(cart) {
  return cart.qty * PRODUCT.price;
}

function money(value) {
  return value.toLocaleString('ru-RU') + ' ' + SHOP.symbol;
}

function syncCartBadge() {
  const cart = readCart();
  document.querySelectorAll('[data-cart-count]').forEach((el) => {
    el.textContent = cart.qty;
    el.hidden = cart.qty === 0;
  });
}

/* ==========================================================================
   Картинка товара — рандом, но одна и та же на всех страницах
   ========================================================================== */
function imageSeed() {
  return 'dlcase' + CASE.id;
}

function productImageUrl(size) {
  return 'https://picsum.photos/seed/' + imageSeed() + '/' + size + '/' + size;
}

function mountProductImages() {
  document.querySelectorAll('[data-product-image]').forEach((img) => {
    const size = Number(img.dataset.productImage) || 640;
    img.src = productImageUrl(size);
    img.alt = PRODUCT.name;
    img.addEventListener('error', () => img.classList.add('img--failed'), { once: true });
  });
}

/* ==========================================================================
   Тост
   ========================================================================== */
let toastTimer = null;

function showToast(text) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = text;
  toast.classList.add('toast--visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('toast--visible'), 2600);
}

/* ==========================================================================
   Debug-панель: показывает всё, что улетело в dataLayer
   ========================================================================== */
let pushCount = 0;
const DEBUG_KEY = 'demo_debug_prev_v2';

function debugItem(text, prev) {
  const list = document.getElementById('debug-list');
  if (!list) return;
  const empty = list.querySelector('.debug__empty');
  if (empty) empty.remove();
  const item = document.createElement('pre');
  item.className = 'debug__item' + (prev ? ' debug__item--prev' : '');
  item.textContent = text;
  list.prepend(item);
}

function renderDebug(event, target) {
  pushCount++;
  const stamp = new Date().toLocaleTimeString('ru-RU');
  debugItem(stamp + '  ' + (target || 'dataLayer') + '.push(' + JSON.stringify(event, null, 2) + ')');

  // Считаем только свои пуши — GTM кладёт в dataLayer ещё и gtm.js / gtm.dom / gtm.load.
  const counter = document.getElementById('debug-count');
  if (counter) counter.textContent = pushCount;
}

// Пуши текущей страницы сохраняем, чтобы показать их и после перехода
// (иначе то, что ушло прямо перед переходом, из панели не увидеть).
let pagePushes = [];
function rememberPush(event, target) {
  pagePushes.push({ t: new Date().toLocaleTimeString('ru-RU'), target: target, event: event });
  try {
    sessionStorage.setItem(DEBUG_KEY, JSON.stringify({
      page: location.pathname.split('/').pop() || 'index.html',
      caseId: CASE.id, pushes: pagePushes,
    }));
  } catch (e) { /* ignore */ }
}

function renderPrevPagePushes() {
  let prev = null;
  try { prev = JSON.parse(sessionStorage.getItem(DEBUG_KEY)); } catch (e) { prev = null; }
  sessionStorage.removeItem(DEBUG_KEY);
  if (!prev || prev.caseId !== CASE.id || !prev.pushes || !prev.pushes.length) return;
  prev.pushes.forEach(function (x) {
    debugItem('↩ ' + prev.page + ' · ' + x.t + '  ' + x.target + '.push(' + JSON.stringify(x.event, null, 2) + ')', true);
  });
}

function initDebugPanel() {
  const panel = document.getElementById('debug');
  const toggle = document.getElementById('debug-toggle');
  if (!panel || !toggle) return;
  toggle.addEventListener('click', () => panel.classList.toggle('debug--open'));
}

// Пуши прошлой страницы — до первых пушей этой (скрипты страницы идут ниже shop.js)
renderPrevPagePushes();

/* ==========================================================================
   Общая инициализация
   ========================================================================== */
/* ==========================================================================
   Переключатель кейсов в шапке
   ========================================================================== */
function pad2(n) { return (n < 10 ? '0' : '') + n; }

function renderCaseBar() {
  const header = document.querySelector('.header');
  if (!header) return;
  const bar = document.createElement('nav');
  bar.className = 'cases';
  bar.setAttribute('aria-label', 'Учебные кейсы');
  bar.innerHTML =
    '<div class="cases__in">' +
      '<span class="cases__label">Кейс:</span>' +
      CASES.map(function (c) {
        return '<a class="case-chip' + (c.id === CASE.id ? ' case-chip--on' : '') + '" ' +
          'href="index.html?case=' + c.id + '" title="' + c.product.name + ' · ' + c.level + '">' +
          '<b>' + pad2(c.id) + '</b> ' + c.chip + '</a>';
      }).join('') +
    '</div>';
  header.appendChild(bar);
  const on = bar.querySelector('.case-chip--on');
  if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}

document.addEventListener('DOMContentLoaded', () => {
  renderCaseBar();
  mountProductImages();
  syncCartBadge();
  initDebugPanel();
});
