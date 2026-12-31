# ROADMAP — Calc+ (Калькулятор цен и процентов)

Текущая версия: **v2.6.1** (обновлено 31.12.2026) · Live: [thathouroff-create.github.io/price](https://thathouroff-create.github.io/price/)

## Статус релизов

| Версия | Статус | Ключевой результат |
| :--- | :---: | :--- |
| v1.1.1 | ✅ Завершён | Закрыты базовые уязвимости XSS/Storage/SW, безопасный DOM-рендер, `VERSION` и `CHANGELOG.md` |
| v2.0.0 | ✅ Завершён | Модульная архитектура, `parseNum`/`roundHalfUp`/`formatNum`, локальные иконки, CSP, WCAG, умное сравнение цен, 12 операций процентов |
| v2.3.0 | ✅ Завершён | Компактный бренд `Calc+`, баннер установки `beforeinstallprompt`, SVG-иконки, строгий шрифтовой бюджет |
| v2.4.0 | ✅ Завершён | Точное округление `roundHalfUp`, срок вклада (`1–600` мес.), история с дедупликацией, WCAG AA во всех темах, 547 автотестов |
| v2.5.0 | ✅ Завершён | Компактный ARIA Combobox `#pctOpDropdown` с недавними операциями, НДС `22/20/10/7/5%`, Вклад Pro (`monthly`/`yearly`/`simple` + `effectiveRate`), сортировка и целевой объём в ценах, пресеты, `±`, Web Share, `theme-init.js` без FOUC, `icon-maskable-512.png`, `rem` + `--font-scale`, CI-тесты |
| v2.5.1 | ✅ Завершён | Hotfix обновления с кэша SW `v2.4.0` (последовательная загрузка скриптов в `index.html`, изоляция `initApp()` в `js/app.js` с гарантированным `setupServiceWorker()`, начальное скрытие `.input-promo-val` при `promoType === 'none'`) |
| v2.6.0 | ✅ Завершён | Релиз аудита и 7 улучшений: `js/utils.js`, неблокирующий `#swUpdateBanner`, единый install CTA, банковская капитализация вклада + пополнение и график (`calcDepositSchedule`), безопасный `evalSimpleExpr` + умный ввод, мультисписки `#priceListsBar` (до 5), масштаб `₽/100 г` (`#priceScaleBtn`), цепочка `#pctUseResultBtn`, шаринг по ссылке `#price?d=`, кнопка шрифта `#fontScaleBtn`, WCAG AA во всех темах и оптимизация иконок (`apple-touch-icon-180.png`) |
| **v2.6.1** | ✅ Завершён | Полировка мобильного UI: 6 пресетов процентов в 1 строку (`.pct-presets-strip`), полное скрытие `#globalToast` (`opacity: 0; visibility: hidden;`), компактный заголовок карточек цен (результат в `.card-top`), чтобы 2 карточки помещались на одном экране `375×812` |

## Идеи на будущие релизы (Backlog)

- Экспорт и импорт списков товаров / истории расчётов в JSON со строгой проверкой схемы.
- Опциональная локализация интерфейса (`ru` / `en`).
- Нативный Android APK-обёртка на базе WebViewAssetLoader (при запросе продукта).
