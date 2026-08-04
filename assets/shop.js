/* ==========================================================================
   Конфиг
   ========================================================================== */
const SHOP = {
  currency: 'RUB',
  // Впиши номер счётчика Метрики, чтобы дублировать шаги воронки в reachGoal.
  // Пуши в dataLayer работают и без него.
  counterId: null,
};

const PRODUCT = {
  id: 'SKU-1042',
  name: 'Беспроводные наушники Aurora One',
  price: 12490,
  brand: 'Aurora',
  category: 'Электроника/Аудио/Наушники',
  variant: 'Графитовый',
  description:
    'Гибридное активное шумоподавление до 42 дБ, 11-мм титановые драйверы и до 38 часов автономности с кейсом. ' +
    'Multipoint на два устройства, кодек LDAC, защита IPX5 и быстрая зарядка: 10 минут дают 4 часа музыки.',
  specs: [
    ['Тип', 'TWS, внутриканальные'],
    ['Шумоподавление', 'Гибридное ANC, до 42 дБ'],
    ['Автономность', '9 ч + 29 ч с кейсом'],
    ['Кодеки', 'SBC, AAC, LDAC'],
    ['Защита', 'IPX5'],
  ],
};

const CART_KEY = 'demo_cart_v1';
const ORDER_KEY = 'demo_order_v1';
const IMAGE_KEY = 'demo_image_seed_v1';

/* ==========================================================================
   dataLayer
   ========================================================================== */
window.dataLayer = window.dataLayer || [];

function pushDL(event) {
  window.dataLayer.push(event);
  renderDebug(event);
  return event;
}

// Ecommerce-пуш в формате Яндекс.Метрики:
// { ecommerce: { currencyCode, <action>: { products: [...], actionField: {...} } } }
function pushEcommerce(action, payload, extra) {
  return pushDL(
    Object.assign({}, extra, {
      ecommerce: {
        currencyCode: SHOP.currency,
        [action]: payload,
      },
    })
  );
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
  return value.toLocaleString('ru-RU') + ' ₽';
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
  let seed = localStorage.getItem(IMAGE_KEY);
  if (!seed) {
    seed = String(Math.floor(Math.random() * 100000));
    localStorage.setItem(IMAGE_KEY, seed);
  }
  return seed;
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

function renderDebug(event) {
  pushCount++;
  const list = document.getElementById('debug-list');
  if (!list) return;
  const empty = list.querySelector('.debug__empty');
  if (empty) empty.remove();

  const item = document.createElement('pre');
  item.className = 'debug__item';
  const stamp = new Date().toLocaleTimeString('ru-RU');
  item.textContent = stamp + '  dataLayer.push(' + JSON.stringify(event, null, 2) + ')';
  list.prepend(item);

  // Считаем только свои пуши — GTM кладёт в dataLayer ещё и gtm.js / gtm.dom / gtm.load.
  const counter = document.getElementById('debug-count');
  if (counter) counter.textContent = pushCount;
}

function initDebugPanel() {
  const panel = document.getElementById('debug');
  const toggle = document.getElementById('debug-toggle');
  if (!panel || !toggle) return;
  toggle.addEventListener('click', () => panel.classList.toggle('debug--open'));
}

/* ==========================================================================
   Общая инициализация
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  mountProductImages();
  syncCartBadge();
  initDebugPanel();
});
