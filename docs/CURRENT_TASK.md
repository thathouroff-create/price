# Контракт текущей задачи (`CURRENT_TASK.md`): Calc+ v2.5.0

- **Каталог**: `D:\Antigravity\git\price`
- **Репозиторий / Ветка**: `thathouroff-create/price` @ `main` (+ `gh-pages` через CI)
- **Live URL**: `https://thathouroff-create.github.io/price/`
- **Уровень (`Tier`)**: `Tier M (Feature/Bugfix)` | **Профиль**: `PWA` | **Попытка (`Attempt`)**: `1 / 2`

## 1. Дословная цель пользователя
> «Для calc+ Кажется что нужно сделать выбор родсчета процентов нативным выпадающим списком, а не через открытие большой страницы с выбором вариантов» → «Делай все предложенные варианты»

## 2. Затрагиваемые файлы и Контракт API/DOM
- **Файлы**: `.gitignore`, `.github/workflows/deploy.yml`, `VERSION`, `CHANGELOG.md`, `ROADMAP.md`, `README.md`, `manifest.json`, `sw.js`, `index.html`, `css/app.css`, `js/theme-init.js`, `js/calc-core.js`, `js/storage.js`, `js/ui-price.js`, `js/ui-percent.js`, `js/app.js`, `icons/icon.svg`, `icons/icon-maskable-512.png`; удалить `deploy_price.ps1`, `qa_screenshots/`.
- **DOM `#id`/классы**: `#pctOpDropdown`, `#pctOpTrigger` (`role="combobox"`), `#pctOpListbox` (`role="listbox"`), `#pctOpSelect` (synced `sr-only` `<select>`), `#pctNdsRateStrip` (`22/20/10/7/5`), `#pctCompModeStrip` (`monthly/yearly/simple`), `#pctPresetsStrip`, `#pctSignToggleBtn`, `#pctShareBtn`, `#priceSortBtn`, `#priceTargetQty`, `#priceTargetSavings`, `#priceShareBtn`, `.qty-presets`, `.promo-warning-hint`.
- **JS API & Storage**: `CalcCore.calcPercent(opId, v1Str, v2Str, roundDecimals, opt3)` (Op 9 default VAT `20` в API / `22` из UI; Op 11 `opt3={months,compMode}` -> `effectiveRate`), `CalcCore.calcTargetSavings(comparison, targetQty, unitKey)`, `window.App.triggerHaptic(ms)`. `price.v2.state`: `+ priceTargetQty, percent.{ndsRate, compMode, recentOps}`.

## 3. Критерии приёмки (`Delta-AC`) и Non-Goals
| ID | Сценарий | Краевой / Офлайн / Ошибка | Проверка |
| :--- | :--- | :--- | :--- |
| **AC-1** | Компактный ARIA Combobox `#pctOpDropdown` + клавиатура + `recentOps` | Повторно кликается, синхронизирован с `#pctOpSelect` | `percent-dropdown.test.html` |
| **AC-2** | НДС (`22/20/10/7/5`, UI=22%, API=20%) и Депозит Pro (`monthly/yearly/simple` + `effectiveRate`) | Дробный/нулевой срок `months`, отмена на `div=0` | `calc-core.test.html` |
| **AC-3** | Цена: сортировка `#priceSortBtn`, целевой объём `#priceTargetSavings`, пресеты, предупреждения промо, share | `>100%` скидка, `cardPrice > price`, ничья с `unit` | `calc-core.test.html` + CDP |
| **AC-4** | Проценты: пресеты `#pctPresetsStrip`, `±` кнопка `#pctSignToggleBtn`, share `#pctShareBtn`, клик по истории без поломки выбора | `-0` -> `0`, русские запятые, кэш `Intl` | `calc-core.test.html` + CDP |
| **AC-5** | PWA/SW: атомарный App Shell (`price-v2.5.0`), `theme-init.js` без FOUC, `icon-maskable-512.png`, `orientation:"any"`, `visibilitychange` update | Офлайн 100%, безопасная миграция v1 -> v2, `storage` sync | `verify_web.ps1 -Mode Full` |
| **AC-6** | UI/A11y/Scale: `rem` + `--font-scale:1.35`, sticky `max(8px,...)`, свайп `>=48px`/`1.5x` мимо `.formula-display`/`#pctOpListbox`, `--red-light:#b91c1c` | `320px..1440px` + `@135%` без overflow и наложений | `verify_web.ps1` + PNG |
| **AC-7** | Производительность/Гигиена/CI: debounced `saveState` + `pagehide`, `defer`, точечный DOM, pinned SHA в `deploy.yml` + тесты до деплоя, `.gitignore`, актуальные README/ROADMAP | Нет inline JS/CSS, ноль `innerHTML`, чистый repo | `verify_web.ps1` + Audit |
- **Non-Goals**: внешние CDN, сборка APK, изменение существующих 12 ID операций (`'1'..'12'`).

## 4. Статусы шлюзов
| Шлюз | Вердикт | Заметки / Блокеры |
| :--- | :--- | :--- |
| `verify_web.ps1` (`.qa_artifacts/verify_report.json`) | `PASSED` | `VERIFY_WEB: PASSED`, `scale135Verified: true`, 825/825 PASS, 0/0 |
| `web_sdet_breaker` (`tests/` + PNG осмотр) | `PASSED` | `SDET_GATE: PASSED`, осмотрены все 7 PNG (`UI-320-01` minor) |
| `web_auditor` (Read-Only Код + AppSec + UX) | `PASSED` | `AUDIT: LGTM`, 0 Critical/Major, строгий CSP & zero `innerHTML` |
| `deploy_github_tree.ps1` (Live SHA-256) | `IN_PROGRESS` | — |
