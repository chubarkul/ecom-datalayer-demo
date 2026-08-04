# DL·Shop — демо-магазин с ecommerce-событиями в dataLayer

Статический трёхстраничный магазин для проверки ecommerce-разметки Яндекс.Метрики.
Никакой сборки и бэкенда — три HTML-файла, один CSS, один JS. Состояние корзины и заказа живёт в `localStorage`.

| Страница | Файл | Что там |
|---|---|---|
| Товар | `index.html` | Карточка товара, выбор количества, «Добавить в корзину», тост, popup корзины |
| Оформление | `checkout.html` | ФИО, телефон, выбор оплаты (наличные / кредитная карта), «Далее» |
| Оплата | `purchase.html` | Сводка заказа и кнопка «Купить» |

Внизу каждой страницы — панель **dataLayer**: разворачивается кликом и показывает JSON каждого пуша в порядке от нового к старому. Удобно проверять payload не открывая DevTools.

## Ecommerce-события

Формат — как в [ecommerce Метрики](https://yandex.ru/support/metrica/ecommerce/data.html):

```js
dataLayer.push({
  event: 'add_to_cart',
  ecommerce: {
    currencyCode: 'RUB',
    add: { products: [{ id, name, price, brand, category, variant, quantity }] }
  }
});
```

Ключ `event` добавлен сверху для GTM-триггеров — Метрика его игнорирует.

| Действие пользователя | `ecommerce`-действие | `event` |
|---|---|---|
| Открытие карточки товара | `detail` | `product_detail` |
| «Добавить в корзину» | `add` | `add_to_cart` |
| `+` в popup корзины | `add` (quantity: 1) | `add_to_cart` |
| `−` в popup корзины | `remove` (quantity: 1) | `remove_from_cart` |
| «Удалить» в popup | `remove` (весь quantity) | `remove_from_cart` |
| Открытие popup корзины | `cart` * | `cart_view` |
| «Перейти к покупке» | — | `begin_checkout_click` |
| Загрузка чекаута | `checkout` step 1 | `checkout_step_1` |
| Выбор способа оплаты | `checkout` step 2 + `option` | `add_payment_info` |
| «Далее» (валидация прошла) | `checkout` step 3 | `checkout_step_3` |
| «Далее» (ошибки в форме) | — | `checkout_form_error` |
| Загрузка страницы оплаты | `checkout` step 4 | `checkout_step_4_confirm` |
| **«Купить»** | `purchase` + `actionField.id/revenue` | `purchase` |

Метрика штатно обрабатывает только `impressions`, `detail`, `add`, `remove`, `purchase`.
`checkout` и `cart` (*) она не считает — они здесь для GTM/GA-совместимости и чтобы воронку было видно в панели отладки. Чтобы шаги воронки доходили до Метрики, продублированы вызовы `reachGoal` — включаются заполнением `SHOP.counterId` в [assets/shop.js](assets/shop.js).

## Подключить свой счётчик

В [assets/shop.js](assets/shop.js):

```js
const SHOP = { currency: 'RUB', counterId: 12345678 };
```

и добавь на страницы стандартный код счётчика с `ecommerce: "dataLayer"`. Товар, цена и характеристики правятся в объекте `PRODUCT` там же.

## Запуск

Локально — любой статик-сервер (нужен из-за `localStorage` и относительных путей):

```sh
python3 -m http.server 8000
```

и открыть http://localhost:8000

Картинка товара тянется с `picsum.photos` по случайному сиду, который сохраняется в `localStorage` — поэтому она одинаковая на всех трёх страницах, но новая после очистки хранилища.
