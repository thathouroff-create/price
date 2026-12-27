<div align="center">

# Calc+

**Умный калькулятор выгодных цен и универсальный калькулятор процентов**  
*Быстрое, строго безопасное и полностью автономное PWA без единой внешней зависимости.*

[![Version](https://img.shields.io/badge/Version-v2.4.0-0ea5e9?style=flat-square)](CHANGELOG.md)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-2563eb?style=flat-square&logo=pwa&logoColor=white)](https://thathouroff-create.github.io/price/)
[![Tests](https://img.shields.io/badge/Tests-547%2F547%20Passed-16a34a?style=flat-square)](tests/calc-core.test.html)
[![Security](https://img.shields.io/badge/SAST-0%20Findings-15803d?style=flat-square)](#безопасность-и-приватность)
[![Layout](https://img.shields.io/badge/Layout-Pixel--Perfect%20(320px%2B)-22c55e?style=flat-square)](#дизайн-и-доступность)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20(Vanilla%20JS)-f59e0b?style=flat-square)](#архитектура)
[![Offline](https://img.shields.io/badge/Offline-100%25-6366f1?style=flat-square)](#безопасность-и-приватность)
[![License](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](LICENSE)

[**Открыть приложение →**](https://thathouroff-create.github.io/price/) · [Что нового](#-что-нового-в-v240) · [Возможности](#-возможности) · [Установка](#-установка-на-телефон-и-пк) · [Тесты](#-тестирование-и-контроль-качества) · [Roadmap](ROADMAP.md)

</div>

---

## О проекте

**Calc+** решает две повседневные задачи в одном компактном интерфейсе, который мгновенно открывается даже без интернета (в магазине, метро или авиарежиме):

1. **Сравнение цен** — помогает за секунду понять, какая упаковка на полке действительно выгоднее по цене за килограмм, литр или штуку, с учётом акций, карт лояльности и мультипаков.
2. **Проценты** — 12 математических и финансовых режимов (от скидок и наценки до НДС 20% и сложного процента по вкладам) с пошаговой формулой, точным округлением и историей вычислений.

---

## ✨ Что нового в v2.4.0

- **Точное десятичное округление** `roundHalfUp()` (`0–4` знака после запятой) без артефактов IEEE-754 (`1,005 → 1,01`, `35,855 → 35,86`, `0,1 + 0,2 → 0,3`).
- **Срок вклада (`1–600` мес.)** для расчёта сложного процента и обработка роста цены в расчёте скидки.
- **Умная история вычислений** с дедупликацией (сохраняется по паузе 1 с, потере фокуса или копированию) и восстановлением режима НДС и срока вклада.
- **Контраст WCAG AA во всех темах** (Тёмная, Светлая, Индиго, живая Авто), улучшенные зоны нажатия (`>= 36px`) и выверенная вёрстка на экранах от `320px`.
- **Усиленная безопасность:** строгая CSP (`img-src 'self'`), ноль `innerHTML` и inline-стилей, изоляция кэша Service Worker по префиксу `price-v`, whitelist операций и санитизация `localStorage`.
- **547/547 автотестов** (включая `220` детерминированных property-проверок) + кросс-платформенный E2E (Chrome CDP и Android Chrome в BlueStacks 5).

Полный список изменений — в [CHANGELOG.md](CHANGELOG.md).

---

## 🚀 Возможности

### 🛒 Умное сравнение цен

- **Все популярные единицы:** `кг`, `г`, `л`, `мл`, `шт` — с автоматическим приведением к единой базе (`₽/кг`, `₽/л`, `₽/шт`).
- **Контроль совместимости:** предупреждает, если сравниваются разные категории (например, граммы с миллилитрами или штуками).
- **Мультипаки и наборы:** учитывает количество упаковок/единиц в наборе (например, `6 × 0,5 л`) с мгновенным обновлением счётчика.
- **Скидки и акции:** процентная скидка (`−X%`), цена по карте лояльности, акции **«2 по цене 1»** и **«3 по цене 2»**.
- **Наглядный вердикт:** выделяет самый выгодный товар, показывает разницу в `%` и `₽`, корректно обрабатывает **100%-ную скидку** (без деления на ноль), а также **полную и частичную ничью** (перечисляет все равные лучшие позиции).
- **До 30 товаров** в одном списке с автосохранением в браузере.

### 🧮 Калькулятор процентов Pro (12 режимов)

| # | Операция | Пример | Результат |
| :-: | :--- | :--- | :--- |
| 1 | Найти `%` от числа | `15% от 200` | `30` |
| 2 | Сколько `%` число от числа | `30 от 200` | `15%` |
| 3 | Прибавить `%` к числу | `200 + 15%` | `230` |
| 4 | Вычесть `%` из числа | `200 − 15%` | `170` |
| 5 | На сколько `%` больше | `230 > 200` | `+15%` |
| 6 | На сколько `%` меньше | `170 < 200` | `15%` |
| 7 | Найти `100%` по доле | `30 это 15%` | `200` |
| 8 | Изменение `%` (было → стало) | `200 → 150` | `−25%` |
| 9 | НДС 20% (выделить / начислить) | `120 ₽` (выделить) | `20 ₽` (база `100 ₽`) |
| 10 | Наценка и маржа | `100 ₽`, наценка `25%` | `125 ₽` (маржа `20%`) |
| 11 | Сложный процент (вклад) | `1 000 ₽`, `12%` / `12 мес.` | `1 126,83 ₽` |
| 12 | Скидка (старая → новая) | `200 ₽ → 150 ₽` | Скидка `25%` (`−50 ₽`) |

**Дополнительно на вкладке «Проценты»:**
- мгновенный пересчёт при вводе (debounce `120 мс`) и выбор точности **`0–4` знаков**;
- кнопка обмена значений **`⇄`** (автоматически скрывается в режиме НДС);
- формула и пошаговое пояснение под каждым результатом;
- копирование результата в 1 тап с тактильным откликом (кнопка скрыта при ошибке);
- сворачиваемая история последних 10 уникальных расчётов с восстановлением в один клик.

---

## 📲 Установка на телефон и ПК

Приложение работает как нативное PWA без магазинов приложений:

1. Откройте **[https://thathouroff-create.github.io/price/](https://thathouroff-create.github.io/price/)**.
2. Нажмите кнопку **«Установить»** в баннере/шапке или используйте меню браузера:
   - **Android (Chrome / Edge / Яндекс):** `⋮ → Установить приложение` (или `Добавить на главный экран`).
   - **iOS (Safari 14+):** `Поделиться ⎋ → На экран «Домой»`.
   - **Desktop (Chrome / Edge):** значок установки в адресной строке.

---

## 🏗 Архитектура

Чистое разделение слоёв без фреймворков и сборщиков:

```mermaid
flowchart LR
    HTML["index.html\n(разметка + CSP)"] --> APP["js/app.js\n(вкладки, свайп, темы, SW)"]
    APP --> UP["js/ui-price.js\n(DOM сравнения цен)"]
    APP --> UQ["js/ui-percent.js\n(DOM процентов)"]
    APP --> ST["js/storage.js\n(валидация price.v2.*)"]
    UP --> CORE["js/calc-core.js\n(чистая математика, 0 DOM)"]
    UQ --> CORE
    SW["sw.js\n(price-v2.4.0, offline)"] -. кэш .- HTML
```

- **Нулевые внешние зависимости:** нет CDN, шрифтов, библиотек или аналитики — только локальный Vanilla JS, CSS и SVG/PNG-иконки.
- **Чистое ядро `calc-core.js`:** не обращается к DOM или `localStorage`, полностью детерминировано и покрыто `508` модульными и property-тестами.
- **Защита от сбоев `storage.js`:** неймспейс `price.v2.*`, миграция со старых v1-ключей с их очисткой, защита от `QuotaExceededError`, проверка схемы и whitelist значений.

---

## 🎨 Дизайн и доступность

- **4 темы:** Тёмная, Светлая, Индиго и живая **Авто** (`prefers-color-scheme`) с автоматическим обновлением `<meta name="theme-color">`.
- **WCAG AA:** проверенный контраст основного, вторичного, приглушённого и семантического текста во всех темах и на акцентных кнопках; разрешено масштабирование (`pinch-to-zoom`).
- **Адаптивность `320px–1440px+`:** без горизонтальной прокрутки и обрезания символов, поддержка `100dvh` и `env(safe-area-inset-*)`, выровненная сетка ввода, компактный icon-only режим кнопки установки на `≤ 360px`.
- **Управление:** полноэкранный свайп между вкладками (порог `24px`), навигация с клавиатуры (`ArrowLeft`/`ArrowRight`/`Home`/`End`), `role="tab"`, `aria-live="polite"`, `aria-expanded`, `prefers-reduced-motion`, зоны нажатия `>= 36px`.

---

## 🔒 Безопасность и приватность

- **Strict CSP:**
  ```text
  default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self';
  font-src 'self'; manifest-src 'self'; connect-src 'self';
  base-uri 'none'; form-action 'none'; object-src 'none';
  ```
- **Защита от DOM XSS:** 0 вызовов `innerHTML`, 0 inline `style=` в HTML, 0 `.style.*` мутаций в JS; все пользовательские строки выводятся через `textContent`/`value`, SVG-иконки создаются через `createElementNS`.
- **Безопасность на общем origin `*.github.io`:**
  - Service Worker очищает только кэши с префиксом `price-v`, кэширует исключительно `GET` same-origin ответы (`res.type === 'basic'`, `http(s):`), поддерживает неразрушающее обновление (`reg.waiting` + тост «Обновить»).
  - `localStorage` трактуется как недоверенный ввод: whitelist операций `1–12`, `hasOwnProperty` при обращениях к словарям, фильтрация и ограничение записей истории.
- **Приватность:** все расчёты выполняются локально в браузере, данные никуда не отправляются.

---

## 🧪 Тестирование и контроль качества

Релиз **v2.4.0** прошёл полный цикл проверок:

| Набор / шлюз | Результат |
| :--- | :---: |
| `tests/calc-core.test.html` (векторы, крайние случаи, округление, 220 property-тестов) | **508 / 508 PASS** |
| `tests/percent-layout.test.html` (сетка процентов, очистка, компактность) | **25 / 25 PASS** |
| `tests/swipe-and-tabs.test.html` (переключение вкладок и свайп) | **14 / 14 PASS** |
| **Итого автотестов** | **547 / 547 PASS** |
| `web_sast_scan.ps1` / `price_audit.ps1` (SAST, CSP, XSS, секреты) | **0 находок (PASSED)** |
| `audit_pwa.ps1` / `pwa_collision_check.ps1` (PWA, 320px/375px/135%) | **PIXEL_PERFECT** |
| Chrome CDP Matrix (`1440/768/375/320`) + BlueStacks 5 Android Chrome | **0 JS / CSP ошибок** |

### Локальный запуск проверок (PowerShell)

```powershell
# Автотесты в headless Chrome (547 проверок)
powershell -ExecutionPolicy Bypass -File "D:\Antigravity\.agents\scripts\run_web_tests.ps1" -ProjectDir "."

# Аудит архитектуры и безопасности
powershell -ExecutionPolicy Bypass -File "D:\Antigravity\.agents\skills\price-calc-architecture\scripts\price_audit.ps1" -ProjectDir "."
powershell -ExecutionPolicy Bypass -File "D:\Antigravity\.agents\skills\web-security-adversarial-audit\scripts\web_sast_scan.ps1" -ProjectDir "."

# Проверка PWA и коллизий вёрстки
powershell -ExecutionPolicy Bypass -File "D:\Antigravity\.agents\skills\pwa-offline-resilience\scripts\audit_pwa.ps1" -ProjectDir "."
powershell -ExecutionPolicy Bypass -File "D:\Antigravity\.agents\scripts\pwa_collision_check.ps1" -ProjectDir "."

# Релизная проверка и доступность прода
powershell -ExecutionPolicy Bypass -File "D:\Antigravity\.agents\skills\web\web-release-engineer\scripts\publish_web_check.ps1" -ProjectDir "." -LiveUrl "https://thathouroff-create.github.io/price/"
```

---

## 📂 Структура репозитория

```text
price/
├── .github/workflows/
│   └── deploy.yml              # Автодеплой чистого бандла в ветку gh-pages
├── css/
│   └── app.css                 # Дизайн-система, темы, адаптивная сетка и анимации
├── js/
│   ├── calc-core.js            # Чистое математическое ядро (без DOM и storage)
│   ├── storage.js              # Валидируемый менеджер localStorage + миграция v1→v2
│   ├── ui-price.js             # Контроллер сравнения цен
│   ├── ui-percent.js           # Контроллер калькулятора процентов
│   └── app.js                  # Темы, вкладки, свайп, тосты, установка и Service Worker
├── icons/
│   ├── icon.svg                # Векторная иконка
│   ├── icon-maskable.svg       # Maskable-иконка для Android
│   ├── icon-192.png            # PWA-иконка 192×192
│   └── icon-512.png            # PWA-иконка 512×512
├── tests/
│   ├── calc-core.test.html     # 508 юнит- и property-тестов ядра
│   ├── percent-layout.test.html# 25 тестов сетки и очистки процентов
│   └── swipe-and-tabs.test.html# 14 тестов вкладок и жестов
├── .nojekyll                   # Отключение Jekyll на GitHub Pages
├── index.html                  # Разметка приложения и строгий CSP
├── manifest.json               # PWA-манифест (id, scope, icons, shortcuts)
├── sw.js                       # Service Worker (price-v2.4.0)
├── VERSION                     # Текущая версия (2.4.0)
├── CHANGELOG.md                # Подробная история изменений
├── ROADMAP.md                  # Статус спринтов и план развития
├── LICENSE                     # Лицензия MIT
└── README.md
```

---

## 🌐 Совместимость

| Платформа | Браузер | Статус | Установка PWA |
| :--- | :--- | :---: | :---: |
| **Android** | Chrome, Edge, Samsung Internet, Яндекс | ✅ | В 1 тап |
| **iOS / iPadOS** | Safari (14+) | ✅ | На экран «Домой» |
| **Windows / macOS** | Chrome, Edge, Safari, Firefox | ✅ | Настольное окно |

---

## 📄 Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
