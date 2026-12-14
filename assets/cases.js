/* ==========================================================================
   Учебные кейсы битой ecommerce-разметки.

   Каждый кейс — отдельный «товар». В описании товара — легенда поломки
   (жалоба клиента + что известно). Ответов здесь нет: задача — найти,
   что именно не так в пушах, и починить это маппингом в GTM.

   Как устроен кейс:
     product  — карточка товара (описание = легенда кейса)
     track    — переопределения шагов воронки. Функция получает (ctx, std),
                где std(ctx) — то, что сайт пушит «по умолчанию».
                Может вернуть объект, массив объектов или null.
     emit     — куда физически уходит пуш (по умолчанию dataLayer.push)
     init     — код, который выполняется при загрузке любой страницы
   ========================================================================== */

/* ---------- маленькие помощники для кейсов ---------- */
function _clone(o) { return JSON.parse(JSON.stringify(o)); }

// Имя ecommerce-действия внутри пуша (detail / add / purchase / ...)
function _action(push) {
  if (!push || !push.ecommerce) return null;
  return Object.keys(push.ecommerce).find(function (k) { return k !== 'currencyCode'; }) || null;
}

function _renameAction(push, to) {
  const p = _clone(push);
  const from = _action(p);
  if (!from) return p;
  p.ecommerce[to] = p.ecommerce[from];
  delete p.ecommerce[from];
  return p;
}

// Применить fn к каждому товару в пуше
function _mapProducts(push, fn) {
  const p = _clone(push);
  const a = _action(p);
  if (a && Array.isArray(p.ecommerce[a].products)) {
    p.ecommerce[a].products = p.ecommerce[a].products.map(fn);
  }
  return p;
}

function _numericOrderId() {
  return String(7000000000 + Math.floor(Math.random() * 999999999));
}

/* ==========================================================================
   Кейсы
   ========================================================================== */
const CASES = [
  /* ------------------------------------------------------------------ 01 */
  {
    id: 1,
    chip: 'Наушники',
    level: 'Лёгкий',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: имена ecommerce-действий не по спецификации — <code>detail_2</code>, <code>add_12</code>, <code>remove_3</code>, <code>cart_4</code>, <code>checkout_5</code>, <code>purchase_7</code>. Метрика читает только ключи <code>detail</code> / <code>add</code> / <code>remove</code> / <code>purchase</code>, всё остальное молча игнорирует. <code>event</code> при этом верные, поэтому GTM-триггеры срабатывают и проблема незаметна.',
      "Как чинить в GTM: тег Custom HTML на триггере Initialization — All Pages, который перехватывает <code>dataLayer.push</code>, переименовывает действие по карте (<code>detail_2→detail</code>, <code>add_12→add</code>, <code>remove_3→remove</code>, <code>purchase_7→purchase</code>) и кладёт копию в отдельный массив <code>dataLayerYM</code>; счётчик инициализировать с <code>ecommerce: 'dataLayerYM'</code>.",
    ],
    product: {
      id: 'SKU-1042',
      name: 'Беспроводные наушники Aurora One',
      price: 12490,
      brand: 'Aurora',
      category: 'Электроника/Аудио/Наушники',
      variant: 'Графитовый',
    },
    story: [
      'Жалоба клиента: «Разметку внедрили месяц назад, разработчики клянутся, что всё по документации. GTM-триггеры срабатывают, в превью всё видно — а в Метрике в отчётах по электронной коммерции пусто. Ни просмотров, ни корзин, ни покупок».',
      'Что известно: event-ы для GTM на месте, структура пушей на первый взгляд правильная, товары и цены заполнены.',
      'Задача: сверить пуши со спецификацией Метрики и в GTM привести их к виду, который Метрика примет.',
    ],
    track: {
      detail: function (ctx, std) { return _renameAction(std(ctx), 'detail_2'); },
      add: function (ctx, std) { return _renameAction(std(ctx), 'add_12'); },
      remove: function (ctx, std) { return _renameAction(std(ctx), 'remove_3'); },
      cart: function (ctx, std) { return _renameAction(std(ctx), 'cart_4'); },
      checkout: function (ctx, std) { return _renameAction(std(ctx), 'checkout_5'); },
      confirm: function (ctx, std) { return _renameAction(std(ctx), 'checkout_5'); },
      purchase: function (ctx, std) { return _renameAction(std(ctx), 'purchase_7'); },
    },
  },

  /* ------------------------------------------------------------------ 02 */
  {
    id: 2,
    chip: 'Кофемашина',
    level: 'Средний',
    events: 'Всё после просмотра товара',
    gtm: 'Частично — сначала диагностика',
    solution: [
      'Что не так: через ~1,5 с после загрузки сайт выполняет <code>window.dataLayer = []</code> — создаёт новый массив. GTM и Метрика подписаны на старый (у них перехвачен его <code>push</code>), новый никто не слушает. Поэтому доходит только <code>product_detail</code>, отправленный до пересоздания.',
      'Как проверить: в консоли <code>dataLayer</code> — в нём нет <code>gtm.js</code> / <code>gtm.dom</code> / <code>gtm.load</code> и нет <code>gtm.uniqueEventId</code> у пушей.',
      'Как чинить: это баг сайта, его чинят разработчики — объявлять <code>window.dataLayer = window.dataLayer || []</code> и никогда не присваивать заново. Надёжного решения на стороне GTM нет; правильный ответ кейса — диагностика и грамотное ТЗ разработчику.',
    ],
    product: {
      id: 'BR-5510',
      name: 'Кофемашина Brewline 5510 с капучинатором',
      price: 48990,
      brand: 'Brewline',
      category: 'Бытовая техника/Кухня/Кофемашины',
      variant: 'Серебристый',
    },
    story: [
      'Жалоба клиента: «Просмотры карточек в Метрике есть, а корзин и покупок — ноль. При этом в панели dataLayer на сайте видно, что add и purchase отправляются».',
      'Что известно: в GTM Preview после загрузки страницы приходят Container Loaded, DOM Ready, Window Loaded и product_detail — а дальше, сколько ни кликай, новых событий не появляется. Ошибок в консоли нет. Сайт недавно переехал на новый фронтенд-фреймворк.',
      'Задача: понять, почему GTM «оглох» через пару секунд после загрузки, и решить, что можно сделать на стороне GTM, а что нужно отдавать разработчикам.',
    ],
    init: function () {
      // «Фреймворк» после гидрации заново создаёт dataLayer
      window.addEventListener('load', function () {
        setTimeout(function () { window.dataLayer = []; }, 1500);
      });
    },
  },

  /* ------------------------------------------------------------------ 03 */
  {
    id: 3,
    chip: 'Пылесос',
    level: 'Средний',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: у ecommerce-пушей нет ключа <code>event</code>. Метрика сам объект <code>ecommerce</code> прочитает, но GTM без <code>event</code> не генерирует событие — в Preview пуш виден как «Message», и триггеры «Пользовательское событие» не срабатывают.',
      'Как чинить в GTM: Custom HTML на Initialization — All Pages, перехватывающий <code>dataLayer.push</code>: если в пуше есть <code>ecommerce</code> и нет <code>event</code> — отдельным пушем отправить <code>event</code> по имени действия (<code>detail→product_detail</code>, <code>add→add_to_cart</code>, <code>remove→remove_from_cart</code>, <code>purchase→purchase</code>). Не забыть досканировать уже накопленные пуши — gtm.js грузится асинхронно.',
    ],
    product: {
      id: 'VX-900',
      name: 'Робот-пылесос Vortex X900 с влажной уборкой',
      price: 32990,
      brand: 'Vortex',
      category: 'Бытовая техника/Уборка/Роботы-пылесосы',
      variant: 'Белый',
    },
    story: [
      'Жалоба клиента: «Метрика ecommerce вроде видит, но мы хотим через GTM отправлять покупки ещё в AIR и GA4 — и ни один тег не срабатывает. Создали триггеры „Пользовательское событие“ — мимо».',
      'Что известно: ecommerce-объекты в пушах выглядят корректно. В GTM Preview каждый пуш отображается как «Message», а не как событие с именем.',
      'Задача: заставить теги в GTM срабатывать на просмотр, корзину и покупку.',
    ],
    track: {
      detail: function (ctx, std) { const p = std(ctx); delete p.event; return p; },
      add: function (ctx, std) { const p = std(ctx); delete p.event; return p; },
      remove: function (ctx, std) { const p = std(ctx); delete p.event; return p; },
      purchase: function (ctx, std) { const p = std(ctx); delete p.event; return p; },
    },
  },

  /* ------------------------------------------------------------------ 04 */
  {
    id: 4,
    chip: 'Кроссовки',
    level: 'Средний',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: смешаны два формата. Ключи действий — как у Метрики (<code>detail</code>, <code>add</code>, <code>purchase</code>), а внутри вместо <code>products</code> лежит GA4-шный массив <code>items</code> с полями <code>item_id</code>, <code>item_name</code>, <code>item_brand</code>, <code>item_category</code>, <code>item_variant</code>. Метрика в формате с <code>products</code> такие поля не понимает — товары теряются.',
      'Как чинить в GTM: Custom JavaScript переменная, которая берёт <code>ecommerce.&lt;действие&gt;.items</code> и собирает <code>products</code>: <code>item_id→id</code>, <code>item_name→name</code>, <code>item_brand→brand</code>, <code>item_category→category</code>, <code>item_variant→variant</code>, <code>price</code> и <code>quantity</code> как есть; дальше отдать исправленный объект в <code>dataLayerYM</code>.',
    ],
    product: {
      id: 'RN-2231-42',
      name: 'Беговые кроссовки Stride Pace 3',
      price: 9890,
      brand: 'Stride',
      category: 'Обувь/Мужская/Беговые кроссовки',
      variant: '42 / синий',
    },
    story: [
      'Жалоба клиента: «Сайт переделывали под GA4, разработчик сказал, что „формат теперь универсальный“. GA4 частично что-то видит, Метрика — нет: покупки без товаров, корзины пустые».',
      'Что известно: события приходят, названия действий знакомые, но внутри что-то неуловимо другое.',
      'Задача: найти, где смешались два формата, и в GTM собрать правильный объект для Метрики.',
    ],
    track: (function () {
      function ga4ize(push) {
        const p = _clone(push);
        const a = _action(p);
        if (!a) return p;
        const node = p.ecommerce[a];
        node.items = (node.products || []).map(function (x) {
          const it = { item_id: x.id, item_name: x.name, price: x.price, item_brand: x.brand,
            item_category: x.category, item_variant: x.variant };
          if (x.quantity != null) it.quantity = x.quantity;
          return it;
        });
        delete node.products;
        return p;
      }
      return {
        detail: function (ctx, std) { return ga4ize(std(ctx)); },
        add: function (ctx, std) { return ga4ize(std(ctx)); },
        remove: function (ctx, std) { return ga4ize(std(ctx)); },
        purchase: function (ctx, std) { return ga4ize(std(ctx)); },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 05 */
  {
    id: 5,
    chip: 'Смартфон',
    level: 'Лёгкий',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: <code>price</code> и <code>revenue</code> передаются строкой с пробелами и знаком валюты — <code>"74 990 ₽"</code>. Метрика ждёт число; такую строку не распознаёт, и денежные поля обнуляются.',
      "Как чинить в GTM: Custom JS переменная — убрать всё, кроме цифр и десятичного разделителя (<code>String(v).replace(/[^\\d.,]/g,'').replace(',','.')</code>), привести к <code>Number</code>, подставить в <code>price</code> у каждого товара и в <code>actionField.revenue</code>.",
    ],
    product: {
      id: 'NX-12P-256',
      name: 'Смартфон Nexo 12 Pro 256 ГБ',
      price: 74990,
      brand: 'Nexo',
      category: 'Электроника/Смартфоны',
      variant: 'Титановый',
    },
    story: [
      'Жалоба клиента: «Покупки в Метрике есть, а выручка по ним ноль. Средний чек — ноль. Товары в отчёте есть, цены — пустые».',
      'Что известно: количество заказов сходится с CRM, деньги — нет. Цены вроде бы передаются.',
      'Задача: найти, что не так с денежными полями, и в GTM передать их в нужном виде.',
    ],
    track: (function () {
      function fmt(v) { return v.toLocaleString('ru-RU') + ' ₽'; }
      return {
        detail: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.price = fmt(x.price); return x; }); },
        add: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.price = fmt(x.price); return x; }); },
        remove: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.price = fmt(x.price); return x; }); },
        purchase: function (ctx, std) {
          const p = _mapProducts(std(ctx), function (x) { x.price = fmt(x.price); return x; });
          p.ecommerce.purchase.actionField.revenue = fmt(p.ecommerce.purchase.actionField.revenue);
          return p;
        },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 06 */
  {
    id: 6,
    chip: 'Чайник',
    level: 'Лёгкий',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: все цены и <code>revenue</code> умножены на 100 — бэкенд хранит суммы в копейках и отдаёт их как есть: 3 990 ₽ уходит как <code>399000</code>. Сломано одинаково во всех событиях.',
      'Как чинить в GTM: Custom JS переменная — делить <code>price</code> каждого товара и <code>actionField.revenue</code> на 100. Как найти коэффициент: сравнить цену на витрине с ценой в пуше.',
    ],
    product: {
      id: 'KT-17G',
      name: 'Стеклянный чайник Kettlo G17 с подсветкой',
      price: 3990,
      brand: 'Kettlo',
      category: 'Бытовая техника/Кухня/Чайники',
      variant: 'Прозрачный',
    },
    story: [
      'Жалоба клиента: «По Метрике выходит, что у нас средний чек 400 тысяч рублей. Мы продаём чайники. ДРР в отчётах AIR тоже какой-то сказочный».',
      'Что известно: число заказов сходится, деньги завышены в одно и то же число раз во всех событиях. Бэкенд магазина хранит суммы в целых числах.',
      'Задача: найти коэффициент и исправить суммы в GTM.',
    ],
    track: {
      detail: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.price *= 100; return x; }); },
      add: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.price *= 100; return x; }); },
      remove: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.price *= 100; return x; }); },
      purchase: function (ctx, std) {
        const p = _mapProducts(std(ctx), function (x) { x.price *= 100; return x; });
        p.ecommerce.purchase.actionField.revenue *= 100;
        return p;
      },
    },
  },

  /* ------------------------------------------------------------------ 07 */
  {
    id: 7,
    chip: 'Шины',
    level: 'Средний',
    events: 'add, remove, purchase',
    gtm: 'Да',
    solution: [
      'Что не так: в <code>add</code>, <code>remove</code> и <code>purchase</code> поле <code>price</code> — это сумма строки (цена × количество), а не цена за штуку. Метрика сама умножает <code>price</code> на <code>quantity</code>, поэтому при количестве N товарная выручка завышена в N раз. При <code>quantity: 1</code> ошибку не видно. <code>actionField.revenue</code> правильный.',
      'Как чинить в GTM: <code>price = price / quantity</code> для товаров с <code>quantity</code> (в <code>detail</code> и так цена за штуку).',
    ],
    product: {
      id: 'TR-2055516',
      name: 'Зимняя шина Polar Grip 205/55 R16',
      price: 8450,
      brand: 'Polar',
      category: 'Авто/Шины/Зимние',
      variant: 'Шипованная',
    },
    story: [
      'Жалоба клиента: «Шины покупают комплектом по 4 штуки. В CRM заказ на 33 800 ₽, а в Метрике по товару выходит выручка 135 200 ₽. Когда покупают по одной — всё сходится».',
      'Что известно: проблема только когда количество больше одного. Revenue заказа при этом правильный, врут товарные данные.',
      'Подсказка: положи в корзину 4 штуки и посмотри на пуши внимательно.',
      'Задача: исправить товарные данные в GTM.',
    ],
    track: (function () {
      function lineTotal(push) { return _mapProducts(push, function (x) { if (x.quantity) x.price = x.price * x.quantity; return x; }); }
      return {
        add: function (ctx, std) { return lineTotal(std(ctx)); },
        remove: function (ctx, std) { return lineTotal(std(ctx)); },
        purchase: function (ctx, std) { return lineTotal(std(ctx)); },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 08 */
  {
    id: 8,
    chip: 'Ноутбук',
    level: 'Средний',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    currency: 'KZT',
    symbol: '₸',
    solution: [
      "Что не так: магазин в тенге, суммы в пушах в тенге, но <code>currencyCode</code> захардкожен как <code>'RUB'</code> (остался от российского шаблона). Метрика считает 389 990 рублями и пересчитывает в валюту счётчика по курсу рубля — выручка завышается примерно в 5 раз, ROAS в рекламе врёт.",
      "Как чинить в GTM: подменить <code>ecommerce.currencyCode</code> на <code>'KZT'</code> (константа или lookup по домену/языку сайта). Суммы не трогать.",
    ],
    product: {
      id: 'LB-14A',
      name: 'Ноутбук Lumibook Air 14',
      price: 389990,
      brand: 'Lumibook',
      category: 'Электроника/Ноутбуки',
      variant: '16/512 ГБ',
    },
    story: [
      'Жалоба клиента (Казахстан): «Выручка в Метрике в ~5 раз больше реальной, а рекламная система считает, что ROAS у нас космический, и задирает ставки».',
      'Что известно: магазин работает в тенге — цены на сайте в ₸, суммы в пушах совпадают с ценами на сайте. Сайт сделан на шаблоне российского магазина.',
      'Задача: найти, почему деньги пересчитываются неправильно, и исправить в GTM.',
    ],
    track: (function () {
      function rub(push) { const p = _clone(push); if (p.ecommerce) p.ecommerce.currencyCode = 'RUB'; return p; }
      return {
        detail: function (ctx, std) { return rub(std(ctx)); },
        add: function (ctx, std) { return rub(std(ctx)); },
        remove: function (ctx, std) { return rub(std(ctx)); },
        cart: function (ctx, std) { return rub(std(ctx)); },
        checkout: function (ctx, std) { return rub(std(ctx)); },
        confirm: function (ctx, std) { return rub(std(ctx)); },
        purchase: function (ctx, std) { return rub(std(ctx)); },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 09 */
  {
    id: 9,
    chip: 'Матрас',
    level: 'Лёгкий',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: поля товара названы не по спецификации — <code>sku</code>, <code>title</code>, <code>cost</code>, <code>qty</code> вместо <code>id</code>, <code>name</code>, <code>price</code>, <code>quantity</code>. У товара Метрике обязательно нужен <code>id</code> или <code>name</code>; без них товар отбрасывается, отчёт «Товары» пустой, сопоставления с фидом нет.',
      'Как чинить в GTM: Custom JS переменная — переименовать ключи: <code>sku→id</code>, <code>title→name</code>, <code>cost→price</code>, <code>qty→quantity</code>; <code>brand</code>, <code>category</code>, <code>variant</code> оставить.',
    ],
    product: {
      id: 'DM-160-200',
      name: 'Ортопедический матрас DreamFlex 160×200',
      price: 27900,
      brand: 'DreamFlex',
      category: 'Мебель/Спальня/Матрасы',
      variant: 'Средняя жёсткость',
    },
    story: [
      'Жалоба клиента: «В Метрике покупки считаются, но в отчёте „Товары“ пусто — ни одного наименования. Рекламная система не может сопоставить покупки с товарами из фида».',
      'Что известно: разработчики писали разметку «по памяти», поля у товара есть, данные внутри правильные.',
      'Задача: привести товарный объект в GTM к полям, которые понимает Метрика.',
    ],
    track: (function () {
      function rekey(push) {
        return _mapProducts(push, function (x) {
          const r = { sku: x.id, title: x.name, cost: x.price, brand: x.brand, category: x.category, variant: x.variant };
          if (x.quantity != null) r.qty = x.quantity;
          return r;
        });
      }
      return {
        detail: function (ctx, std) { return rekey(std(ctx)); },
        add: function (ctx, std) { return rekey(std(ctx)); },
        remove: function (ctx, std) { return rekey(std(ctx)); },
        purchase: function (ctx, std) { return rekey(std(ctx)); },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 10 */
  {
    id: 10,
    chip: 'Велосипед',
    level: 'Лёгкий',
    events: 'purchase',
    gtm: 'Да',
    solution: [
      'Что не так: в <code>purchase.actionField</code> нет <code>id</code> — номера заказа. Без него Метрика покупку не засчитывает. Сам номер на месте, но в корне пуша: <code>transaction_id</code>.',
      'Как чинить в GTM: переменная уровня данных <code>transaction_id</code> → записать в <code>ecommerce.purchase.actionField.id</code> при сборке объекта для Метрики.',
    ],
    product: {
      id: 'BK-TRAIL-29',
      name: 'Горный велосипед Ridgeback Trail 29',
      price: 58900,
      brand: 'Ridgeback',
      category: 'Спорт/Велосипеды/Горные',
      variant: 'Рама L',
    },
    story: [
      'Жалоба клиента: «Просмотры и корзины в Метрике есть, а покупок — ноль. Хотя пуш purchase на странице заказа точно отправляется, мы проверяли».',
      'Что известно: товары и сумма в покупке на месте. Номер заказа в пуше тоже есть, его видно в панели.',
      'Задача: найти, чего не хватает покупке, и собрать её в GTM корректно.',
    ],
    track: {
      purchase: function (ctx, std) {
        const p = std(ctx);
        delete p.ecommerce.purchase.actionField.id;
        p.transaction_id = ctx.id;
        return p;
      },
    },
  },

  /* ------------------------------------------------------------------ 11 */
  {
    id: 11,
    chip: 'Духи',
    level: 'Средний',
    events: 'purchase',
    gtm: 'Да',
    solution: [
      'Что не так: в <code>actionField.revenue</code> подставлен номер заказа (длинное число вида 7012345678) вместо суммы — переменную перепутали. Отсюда «миллиарды» выручки и разные значения на каждом заказе. Настоящая сумма заказа лежит в корне пуша в <code>order_total</code>, товары и цены верные.',
      'Как чинить в GTM: <code>actionField.revenue = order_total</code> (или сумма <code>price × quantity</code> по товарам). Проверка: revenue должен совпадать с суммой на странице заказа.',
    ],
    product: {
      id: 'PF-NOIR-50',
      name: 'Парфюмерная вода Maison Noir 50 мл',
      price: 8700,
      brand: 'Maison Noir',
      category: 'Красота/Парфюмерия/Женская',
      variant: '50 мл',
    },
    story: [
      'Жалоба клиента: «Метрика показывает выручку в миллиарды рублей за день, при этом заказов всего десяток. Цифры каждый раз разные и никак не связаны с суммами заказов».',
      'Что известно: товары и цены в покупке правильные. Номера заказов у магазина длинные числовые. Проблема появилась после того, как маркетолог «поправил переменные».',
      'Задача: найти, откуда берётся мусорная выручка, и подставить в GTM настоящую сумму заказа.',
    ],
    track: {
      purchase: function (ctx, std) {
        const p = std(ctx);
        const num = _numericOrderId();
        p.ecommerce.purchase.actionField.id = num;
        p.ecommerce.purchase.actionField.revenue = Number(num);
        p.order_total = ctx.order.revenue;
        return p;
      },
    },
  },

  /* ------------------------------------------------------------------ 12 */
  {
    id: 12,
    chip: 'Пуховик',
    level: 'Средний',
    events: 'purchase',
    gtm: 'Да',
    solution: [
      'Что не так: <code>purchase</code> уходит дважды при оформлении (на клике «Купить» и при показе страницы «Спасибо») и потом снова при каждом обновлении страницы «Спасибо», возврате на неё из истории или открытии из письма — всегда с тем же номером заказа.',
      'Как чинить в GTM: дедупликация по номеру заказа. Custom JS переменная проверяет, отправляли ли уже этот <code>actionField.id</code> (cookie / localStorage), — и блокирующий триггер, если да; после отправки — записать id. В итоге одна покупка = одно событие.',
    ],
    product: {
      id: 'JK-ARC-M',
      name: 'Пуховик Arctica Urban с капюшоном',
      price: 21990,
      brand: 'Arctica',
      category: 'Одежда/Мужская/Пуховики',
      variant: 'M / чёрный',
    },
    story: [
      'Жалоба клиента: «Покупок в Метрике в 2–3 раза больше, чем заказов в CRM. Особенно много „покупок“ с мобильных».',
      'Что известно: после оплаты пользователь попадает на страницу «Спасибо за заказ». Её часто обновляют, возвращаются на неё из истории или открывают из письма.',
      'Подсказка: купи, а потом обнови страницу «Заказ оформлен» пару раз.',
      'Задача: сделать в GTM так, чтобы одна покупка засчитывалась ровно один раз.',
    ],
    track: {
      thankyou: function (ctx) { return STD.purchase(ctx); },
    },
  },

  /* ------------------------------------------------------------------ 13 */
  {
    id: 13,
    chip: 'Кружка',
    level: 'Средний',
    events: 'remove',
    gtm: 'Да',
    solution: [
      'Что не так: удаление из корзины отправляется как действие <code>add</code> с отрицательным <code>quantity</code> (например, <code>-1</code>), хотя <code>event</code> — <code>remove_from_cart</code>. Метрика не знает отрицательных добавлений: удалений ноль, добавлений больше, чем кликов.',
      'Как чинить в GTM: если в <code>add</code> <code>quantity &lt; 0</code> — пересобрать как <code>remove</code> с <code>quantity = Math.abs(quantity)</code>.',
    ],
    product: {
      id: 'MG-TH-450',
      name: 'Термокружка Thermo Go 450 мл',
      price: 1490,
      brand: 'Thermo Go',
      category: 'Дом/Посуда/Термокружки',
      variant: 'Оливковый',
    },
    story: [
      'Жалоба клиента: «В Метрике удалений из корзины ноль, а добавлений в корзину больше, чем кликов по кнопке „В корзину“. Количество товаров в корзинах выглядит странно».',
      'Что известно: на удаление из корзины сайт тоже что-то отправляет — в панели dataLayer видно.',
      'Подсказка: добавь товар, потом нажми «−» и «Удалить» в корзине.',
      'Задача: в GTM превратить эти события в правильные удаления.',
    ],
    track: {
      remove: function (ctx, std) {
        const p = _renameAction(std(ctx), 'add');
        p.ecommerce.add.products.forEach(function (x) { x.quantity = -Math.abs(x.quantity); });
        return p;
      },
    },
  },

  /* ------------------------------------------------------------------ 14 */
  {
    id: 14,
    chip: 'Колонка',
    level: 'Средний',
    events: 'event-имена для GTM',
    gtm: 'Да',
    solution: [
      "Что не так: <code>event</code>-ы не совпадают с ТЗ и между собой: просмотр — <code>productDetail</code>; добавление с карточки — <code>AddToCart</code>, из корзины — <code>add-to-cart</code>; удаление шлёт <code>add_to_cart</code> (копипаста — поэтому корзин «больше, чем надо»); покупка — <code>'purchase '</code> с пробелом на конце. Сами объекты <code>ecommerce</code> правильные, поэтому Метрика в порядке, а теги в GTM — нет.",
      'Как чинить в GTM: не полагаться на <code>event</code>. Триггер «Пользовательское событие» с regex <code>.*</code> + условие на наличие нужного ключа: переменная DL <code>ecommerce.add</code> / <code>ecommerce.remove</code> / <code>ecommerce.purchase</code> не undefined. Либо regex по именам без учёта регистра с <code>\\s*$</code>.',
    ],
    product: {
      id: 'SP-BOOM-2',
      name: 'Портативная колонка Boomcube 2',
      price: 6990,
      brand: 'Boomcube',
      category: 'Электроника/Аудио/Колонки',
      variant: 'Красный',
    },
    story: [
      'Жалоба клиента: «Метрика вроде в порядке, а вот в GA4 и AIR через GTM творится ерунда: корзин то больше, то меньше, чем надо, покупок нет совсем, просмотры товара не приходят».',
      'Что известно: теги в GTM настроены на event-ы из ТЗ: product_detail, add_to_cart, remove_from_cart, purchase. Разные части сайта делали разные команды.',
      'Подсказка: сравни event у добавления с карточки и из корзины, и посмотри на удаление и покупку очень внимательно.',
      'Задача: настроить триггеры в GTM так, чтобы каждый тег срабатывал ровно на своё действие.',
    ],
    track: {
      detail: function (ctx, std) { const p = std(ctx); p.event = 'productDetail'; return p; },
      add: function (ctx, std) { const p = std(ctx); p.event = ctx.source === 'cart_popup' ? 'add-to-cart' : 'AddToCart'; return p; },
      remove: function (ctx, std) { const p = std(ctx); p.event = 'add_to_cart'; return p; },
      purchase: function (ctx, std) { const p = std(ctx); p.event = 'purchase '; return p; },
    },
  },

  /* ------------------------------------------------------------------ 15 */
  {
    id: 15,
    chip: 'Лампа',
    level: 'Средний',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      "Что не так: у одного товара разные ID на разных шагах: просмотр — <code>LM-ARC-2207</code> (как в фиде), добавление — строка <code>'2207'</code>, удаление — число <code>2207</code>, покупка — <code>'lm-arc-2207 '</code> (нижний регистр и пробел). Отчёт разваливает товар на несколько строк, рекламная система не сопоставляет события с фидом.",
      'Как чинить в GTM: нормализация ID — Custom JS / Lookup Table: обрезать пробелы, привести к верхнему регистру, числовой <code>2207</code> → <code>LM-ARC-2207</code>. Эталон — ID из фида.',
    ],
    product: {
      id: 'LM-ARC-2207',
      name: 'Настольная лампа Arcline 2207',
      price: 4590,
      brand: 'Arcline',
      category: 'Дом/Освещение/Настольные лампы',
      variant: 'Латунь',
    },
    story: [
      'Жалоба клиента: «В отчёте по товарам один и тот же товар разваливается на три разных строки. Ретаргетинг по товарам из фида не работает: рекламная система не узнаёт, что смотрели и покупали».',
      'Что известно: в товарном фиде ID = артикул вида LM-ARC-2207 (он же написан на карточке). Карточку, корзину и оформление заказа писали разные разработчики.',
      'Задача: в GTM привести ID товара во всех событиях к одному виду, совпадающему с фидом.',
    ],
    track: {
      add: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.id = '2207'; return x; }); },
      remove: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.id = 2207; return x; }); },
      purchase: function (ctx, std) { return _mapProducts(std(ctx), function (x) { x.id = 'lm-arc-2207 '; return x; }); },
    },
  },

  /* ------------------------------------------------------------------ 16 */
  {
    id: 16,
    chip: 'Рюкзак',
    level: 'Лёгкий',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      'Что не так: <code>products</code> передаётся объектом <code>{...}</code>, а не массивом <code>[{...}]</code>. По спецификации это всегда массив, даже если товар один; объект Метрика не разбирает — события без товаров.',
      'Как чинить в GTM: если <code>products</code> не массив — обернуть: <code>Array.isArray(p) ? p : [p]</code>.',
    ],
    product: {
      id: 'BP-URB-24',
      name: 'Городской рюкзак Urbanpack 24 л',
      price: 5490,
      brand: 'Urbanpack',
      category: 'Аксессуары/Рюкзаки',
      variant: 'Тёмно-серый',
    },
    story: [
      'Жалоба клиента: «Ecommerce-события в Метрике видны, но без товаров. Покупка есть, сумма есть — а что купили, неизвестно».',
      'Что известно: все поля товара на месте и названы правильно. Разработчик говорит: «Товар же один, зачем городить массив».',
      'Задача: в GTM передать товары в той структуре, которую ждёт Метрика.',
    ],
    track: (function () {
      function obj(push) {
        const p = _clone(push);
        const a = _action(p);
        if (a && Array.isArray(p.ecommerce[a].products)) p.ecommerce[a].products = p.ecommerce[a].products[0] || {};
        return p;
      }
      return {
        detail: function (ctx, std) { return obj(std(ctx)); },
        add: function (ctx, std) { return obj(std(ctx)); },
        remove: function (ctx, std) { return obj(std(ctx)); },
        purchase: function (ctx, std) { return obj(std(ctx)); },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 17 */
  {
    id: 17,
    chip: 'Часы',
    level: 'Сложный',
    events: 'purchase',
    gtm: 'Да',
    solution: [
      "Что не так: <code>purchase</code> отправляется при загрузке страницы подтверждения (шаг 3), а не при оплате. Каждый, кто открыл последний шаг, — уже «покупатель», даже если ушёл; на каждый заход — новый номер заказа. Кнопка «Купить» шлёт только <code>{event:'buy_click', order_id}</code> без ecommerce.",
      'Как чинить в GTM: игнорировать <code>purchase</code> со страницы подтверждения (блокирующий триггер), а настоящую покупку собирать на <code>buy_click</code>: товары и сумму взять из последнего пуша purchase (модель dataLayer хранит его), <code>id</code> — из <code>order_id</code> клика.',
    ],
    product: {
      id: 'WT-ORB-S2',
      name: 'Смарт-часы Orbit S2',
      price: 17990,
      brand: 'Orbit',
      category: 'Электроника/Носимые устройства/Смарт-часы',
      variant: '44 мм',
    },
    story: [
      'Жалоба клиента: «Конверсия в покупку по Метрике — почти 100% от дошедших до последнего шага. В CRM доходит до оплаты хорошо если половина. Автостратегия в AIR оптимизируется непонятно на что».',
      'Что известно: последний шаг — страница подтверждения с кнопкой «Купить». Многие на ней передумывают и уходят.',
      'Подсказка: дойди до шага 3 и уйди, не нажимая «Купить». Потом повтори и нажми.',
      'Задача: в GTM сделать так, чтобы покупка засчитывалась только при реальном заказе и с правильными данными.',
    ],
    track: {
      confirm: function (ctx) { return STD.purchase(ctx); },
      purchase: function (ctx) { return { event: 'buy_click', order_id: ctx.id, payment_method: ctx.order.payment }; },
    },
  },

  /* ------------------------------------------------------------------ 18 */
  {
    id: 18,
    chip: 'Сковорода',
    level: 'Лёгкий',
    events: 'Все ecommerce-события',
    gtm: 'Да',
    solution: [
      "Что не так: <code>category</code> передан массивом <code>['Дом','Кухня','Посуда','Сковороды']</code> — Метрика ждёт строку с иерархией через <code>/</code> (до 5 уровней), массив превращается в «Дом,Кухня,…» одной строкой. Бренд лежит в <code>manufacturer</code>, а Метрика знает только <code>brand</code>.",
      "Как чинить в GTM: <code>category = category.join('/')</code>, <code>brand = manufacturer</code>.",
    ],
    product: {
      id: 'PN-CHEF-28',
      name: 'Сковорода ChefLine Pro 28 см',
      price: 3290,
      brand: 'ChefLine',
      category: 'Дом/Кухня/Посуда/Сковороды',
      variant: 'Антипригарное покрытие',
    },
    story: [
      'Жалоба клиента: «В отчёте по категориям товаров у нас одна категория — „Дом,Кухня,Посуда,Сковороды“ одной строкой, без вложенности. Бренда в отчётах нет вообще».',
      'Что известно: в CMS категории хранятся деревом, бренд на карточке написан.',
      'Задача: в GTM привести категорию и бренд к формату Метрики.',
    ],
    track: (function () {
      function cat(push) {
        return _mapProducts(push, function (x) {
          x.category = x.category.split('/');
          x.manufacturer = x.brand;
          delete x.brand;
          return x;
        });
      }
      return {
        detail: function (ctx, std) { return cat(std(ctx)); },
        add: function (ctx, std) { return cat(std(ctx)); },
        remove: function (ctx, std) { return cat(std(ctx)); },
        purchase: function (ctx, std) { return cat(std(ctx)); },
      };
    })(),
  },

  /* ------------------------------------------------------------------ 19 */
  {
    id: 19,
    chip: 'Пауэрбанк',
    level: 'Сложный',
    events: 'Все ecommerce-события',
    gtm: 'Да (Custom HTML)',
    solution: [
      'Что не так: сайт пушит всё в <code>window.shopLayer</code>, а не в <code>window.dataLayer</code>. Формат правильный, но GTM слушает только <code>dataLayer</code>, Метрика — тоже (или тот массив, что указан в настройке <code>ecommerce</code>). Панель внизу честно показывает <code>shopLayer.push</code>.',
      "Как чинить в GTM: Custom HTML на Initialization — All Pages: перехватить <code>shopLayer.push</code> (и досканировать уже накопленные элементы) и копировать каждый пуш в <code>dataLayer</code>. Вариант для Метрики без GTM — указать в счётчике <code>ecommerce: 'shopLayer'</code>.",
    ],
    product: {
      id: 'PB-VOLT-20',
      name: 'Внешний аккумулятор Volt 20 000 мА·ч',
      price: 3790,
      brand: 'Volt',
      category: 'Электроника/Аксессуары/Внешние аккумуляторы',
      variant: 'PD 65 Вт',
    },
    story: [
      'Жалоба клиента: «Разработчики показали в консоли: все ecommerce-события отправляются, формат правильный, всё по документации. Но ни Метрика, ни GTM ничего не видят. В GTM Preview — только системные события».',
      'Что известно: магазин работает на коробочной платформе, и разметку ставил подрядчик платформы. Наберите в консоли браузера window.dataLayer и сравните с тем, что показывает панель внизу.',
      'Задача: в GTM перехватить события и доставить их туда, где их ждут Метрика и теги.',
    ],
    emit: function (ev) {
      window.shopLayer = window.shopLayer || [];
      window.shopLayer.push(ev);
      return 'shopLayer';
    },
  },

  /* ------------------------------------------------------------------ 20 */
  {
    id: 20,
    chip: 'Кресло',
    level: 'Сложный',
    events: 'purchase',
    gtm: 'Да',
    solution: [
      'Что не так: после клика «Купить» сайт пушит <code>purchase</code> и сразу делает <code>location.replace</code> на «Спасибо». Страница выгружается раньше, чем теги успевают сработать и отправить запросы, — доходит только часть покупок (на медленном интернете страница уходит позже, поэтому там «лучше»).',
      'Как чинить в GTM: отправлять покупку на странице «Спасибо»: триггер Page View по URL <code>purchase.html?order=</code>, номер заказа из URL-параметра <code>order</code> (или DOM <code>#thank-you[data-order-id]</code>), сумма — <code>sum</code> / <code>data-order-revenue</code>, товары — из сохранённых данных. Плюс дедуп по номеру заказа, как в кейсе 12.',
    ],
    product: {
      id: 'CH-ERGO-7',
      name: 'Эргономичное кресло ErgoSeat 7',
      price: 34500,
      brand: 'ErgoSeat',
      category: 'Мебель/Офис/Кресла',
      variant: 'Сетка, чёрный',
    },
    story: [
      'Жалоба клиента: «Покупки в Метрике приходят, но очень мало — процентов 10–20 от CRM, и чаще с медленного интернета почему-то больше, чем с быстрого».',
      'Что известно: после нажатия «Купить» сайт сразу переводит пользователя на страницу «Заказ оформлен». В GTM Preview purchase иногда мелькает и тут же пропадает вместе со страницей. На странице «Спасибо» номер заказа и сумма есть и в URL, и в вёрстке.',
      'Задача: в GTM надёжно отправлять покупку, не теряя её при переходе.',
    ],
    redirectAfterPurchase: true,
  },
];
