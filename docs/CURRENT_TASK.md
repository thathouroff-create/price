# Контракт текущей задачи (`CURRENT_TASK.md`): Calc+ v2.5.1

- **Каталог**: `D:\Antigravity\git\price`
- **Репозиторий / Ветка**: `thathouroff-create/price` @ `main` (+ `gh-pages` через CI)
- **Live URL**: `https://thathouroff-create.github.io/price/`
- **Уровень (`Tier`)**: `Tier M (Feature/Bugfix)` | **Профиль**: `PWA` | **Попытка (`Attempt`)**: `1 / 2`

## 1. Дословная цель пользователя
> «Не понял как это было проверено, у меня не загружается ничего» *(скриншот: тема «Индиго», вкладки «Цены»/«Проценты», под вкладками пусто при обновлении с кэша v2.4.0 на v2.5.0)*

## 2. Затрагиваемые файлы и Контракт API/DOM
- **Файлы**: `index.html`, `js/ui-price.js`, `js/app.js`, `sw.js`, `VERSION`, `CHANGELOG.md`, `ROADMAP.md`, `README.md`.
- **Изменения**: убрать `defer` у 5 скриптов в конце `<body>` `index.html`; в `ui-price.js` вызывать `card.appendChild(promoPanel)` до `togglePromoInput(card, p.promoType)`; в `app.js` обернуть `applyTheme`/`UiPrice.init`/`UiPercent.init` в `try/catch`, чтобы `setupServiceWorker()` выполнялся всегда; версия `2.5.1`.

## 3. Критерии приёмки (`Delta-AC`) и Non-Goals
| ID | Сценарий | Краевой / Офлайн / Ошибка | Проверка |
| :--- | :--- | :--- | :--- |
| **AC-1** | Удалён `defer` в `index.html` — кэшированный `v2.4.0 js/app.js` видит `readyState === 'loading'` и ждёт `DOMContentLoaded` | Обновление с `v2.4.0` (тема `indigo`) и восстановление после сломанного `v2.5.0` с 1 перезагрузки | Chrome CDP `v2.4.0 SW -> v2.5.1` |
| **AC-2** | `card.appendChild(promoPanel)` до `togglePromoInput` | `.input-promo-val` имеет `.is-hidden` при `promoType === 'none'` с первого рендера | `percent-dropdown.test.html` |
| **AC-3** | `try/catch` вокруг `applyTheme`/`UiPrice.init`/`UiPercent.init` | `setupServiceWorker()` регистрируется даже при сбое подмодуля | Audit + `verify_web.ps1` |
| **AC-4** | SemVer `2.5.1` в `VERSION`, `sw.js` (`APP_VERSION = '2.5.1'`), `CHANGELOG.md`, `README.md` (без упоминаний `defer`) | Нажатие «Обновить» переводит приложение на `v2.5.1` с 0 исключений | `verify_web.ps1 -Mode Full` + CDP |
- **Non-Goals**: не менять математику/стили, не требовать от пользователя сброса кэша.

## 4. Статусы шлюзов
| Шлюз | Вердикт | Заметки / Блокеры |
| :--- | :--- | :--- |
| `verify_web.ps1` (`.qa_artifacts/verify_report.json`) | `PASSED` | `VERIFY_WEB: PASSED` (Full), `832/832` PASS, `0/0`, `scale135Verified: true` |
| `web_sdet_breaker` (`tests/` + SW upgrade + PNG) | `PASSED` | `SDET_GATE: PASSED`, CDP `v2.4.0 -> v2.5.1` & recovery after `v2.5.0` = 0 errors |
| `web_auditor` (Read-Only Код + AppSec + UX) | `PASSED` | `AUDIT: LGTM`, 0 уязвимостей/регрессий |
| `deploy_github_tree.ps1` (Live SHA-256) | `IN_PROGRESS` | — |
