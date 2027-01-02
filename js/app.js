/**
 * Master Application Coordinator (Calc+ v2.7.1)
 * Tab navigation, strict swipe gestures, keyboard accessibility, theme & font scale management,
 * debounced storage persistence + pagehide flush, cross-tab sync, share-link import,
 * single-CTA PWA install prompt, and non-blocking Service Worker update banner.
 */
(function() {
  'use strict';

  var state = null;
  var swRegistration = null;
  var initialized = false;
  var pendingUpdateWorker = null;
  var infoToastTimer = null;
  var saveDebounceTimer = null;
  var swipeRafId = 0;
  var swipeSnapTimer = null;
  var activeSnapCleanup = null;
  var lastSwUpdateCheck = 0;
  var deferredInstallPrompt = null;
  var SW_UPDATE_THROTTLE_MS = 60000;
  var SAVE_DEBOUNCE_MS = 250;
  var THEMES = ['dark', 'light', 'indigo', 'auto'];
  var FONT_SCALES = ['md', 'lg', 'sm'];
  var FONT_SCALE_META = {
    sm: { text: 'А−', label: 'Размер шрифта: компактный' },
    md: { text: 'А',  label: 'Размер шрифта: обычный' },
    lg: { text: 'А+', label: 'Размер шрифта: крупный' }
  };
  var THEME_COLORS = {
    dark: '#0a0e17',
    light: '#f8fafc',
    indigo: '#0b0f19'
  };
  var VALID_SHARE_UNITS = ['g', 'kg', 'ml', 'l', 'unit'];
  var VALID_SHARE_PROMOS = ['none', 'percent', 'card', 'two_for_one', 'three_for_two'];

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

  function initApp() {
    if (initialized) return;
    initialized = true;

    // 1. Load State
    try {
      if (window.StorageManager) {
        state = window.StorageManager.loadState();
      } else {
        state = { tab: 'price', theme: 'dark', fontScale: 'md', priceTargetQty: '', products: [], percent: {} };
      }
    } catch (err) {
      console.error('[App]', err);
      state = { tab: 'price', theme: 'dark', fontScale: 'md', priceTargetQty: '', products: [], percent: {} };
    }

    // 2. Setup Theme & Font Scale
    try {
      applyTheme(state.theme);
      setupThemeToggle();
      applyFontScale(state.fontScale);
      setupFontScaleToggle();
    } catch (err) {
      console.error('[App]', err);
    }

    // 3. Initialize Tabs, Touch Swipe & Install Prompt
    try {
      setupTabs();
      setupSwipe();
      setupInstallPrompt();
    } catch (err) {
      console.error('[App]', err);
    }

    // 4. Initialize Sub-modules
    var pricePanel = document.getElementById('panelPrice');
    var percentPanel = document.getElementById('panelPercent');

    if (window.UiPrice && pricePanel) {
      try {
        window.UiPrice.init(pricePanel, state, scheduleSave);
      } catch (err) {
        console.error('[App]', err);
      }
    }
    if (window.UiPercent && percentPanel) {
      try {
        window.UiPercent.init(percentPanel, state, scheduleSave);
      } catch (err) {
        console.error('[App]', err);
      }
    }

    // 5. Handle URL Hash & Cross-Tab/Lifecycle Events
    try {
      handleHashNavigation();
    } catch (err) {
      console.error('[App]', err);
    }
    window.addEventListener('hashchange', handleHashNavigation);
    window.addEventListener('pagehide', saveNow);
    window.addEventListener('storage', handleStorageSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 6. Register Service Worker
    try {
      setupServiceWorker();
    } catch (err) {
      console.error('[App]', err);
    }
  }

  function scheduleSave() {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(saveNow, SAVE_DEBOUNCE_MS);
  }

  function saveNow() {
    clearTimeout(saveDebounceTimer);
    if (window.StorageManager && state) {
      window.StorageManager.saveState(state);
    }
  }

  function triggerHaptic(pattern) {
    if (window.AppUtils && typeof window.AppUtils.triggerHaptic === 'function') {
      window.AppUtils.triggerHaptic(pattern);
    }
  }

  function cancelActiveSnap(commitPending) {
    if (swipeRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(swipeRafId);
      swipeRafId = 0;
    }
    if (swipeSnapTimer) {
      clearTimeout(swipeSnapTimer);
      swipeSnapTimer = null;
    }
    if (typeof activeSnapCleanup === 'function') {
      var fn = activeSnapCleanup;
      activeSnapCleanup = null;
      fn(commitPending);
    }
  }

  function handleStorageSync(e) {
    if (!e || !window.StorageManager) return;
    if (e.key === 'price.v2.state' && e.newValue) {
      clearTimeout(saveDebounceTimer);
      cancelActiveSnap(false);
      var localTab = state && state.tab ? state.tab : 'price';
      var nextState = window.StorageManager.loadState();
      state = nextState;
      state.tab = localTab;
      applyTheme(state.theme);
      applyFontScale(state.fontScale);
      if (window.UiPrice && typeof window.UiPrice.updateState === 'function') {
        window.UiPrice.updateState(state);
      }
      if (window.UiPercent && typeof window.UiPercent.updateState === 'function') {
        window.UiPercent.updateState(state);
      }
    } else if (e.key === 'price.v2.history') {
      if (window.UiPercent && typeof window.UiPercent.refreshHistory === 'function') {
        window.UiPercent.refreshHistory();
      }
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState !== 'visible' || !swRegistration) return;
    var now = Date.now();
    if (now - lastSwUpdateCheck >= SW_UPDATE_THROTTLE_MS) {
      lastSwUpdateCheck = now;
      try {
        swRegistration.update().catch(function() {});
      } catch (e) {}
    }
  }

  /* --- Tabs Management & Swipe Navigation --- */
  function setupTabs() {
    var tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(function(btn) {
      btn.addEventListener('click', function() {
        var targetTab = btn.dataset.tab;
        switchTab(targetTab);
      });

      btn.addEventListener('keydown', function(e) {
        var tabList = Array.from(tabs);
        var idx = tabList.indexOf(btn);
        var nextIdx = -1;

        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          nextIdx = (idx + 1) % tabList.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          nextIdx = (idx - 1 + tabList.length) % tabList.length;
        } else if (e.key === 'Home') {
          nextIdx = 0;
        } else if (e.key === 'End') {
          nextIdx = tabList.length - 1;
        }

        if (nextIdx !== -1) {
          e.preventDefault();
          tabList[nextIdx].focus();
          switchTab(tabList[nextIdx].dataset.tab);
        }
      });
    });
  }

  function isSwipeBlockedTarget(target) {
    var el = target && target.nodeType === 3 ? target.parentElement : target;
    if (!el || !el.closest) return false;
    if (el.closest('input[type="range"], .deposit-schedule-wrap, [data-no-swipe]')) {
      return true;
    }
    var listbox = el.closest('#pctOpListbox');
    if (listbox && !listbox.hidden && !listbox.classList.contains('is-hidden')) {
      return true;
    }
    var formula = el.closest('.formula-display');
    if (formula && formula.scrollWidth > formula.clientWidth + 1) {
      return true;
    }
    return false;
  }

  function setupSwipe() {
    var startX = 0;
    var startY = 0;
    var startTime = 0;
    var isSwiping = false;
    var axisLocked = null;
    var currentDragPx = 0;
    var suppressClickUntil = 0;
    var viewport = document.getElementById('panelsViewport');
    var track = document.getElementById('panelsTrack');

    function getSwipeContainers() {
      if (!viewport || !viewport.isConnected) {
        viewport = document.getElementById('panelsViewport');
      }
      if (!track || !track.isConnected) {
        track = document.getElementById('panelsTrack');
      }
      return viewport && track;
    }

    function resetSwipeVisuals() {
      if (swipeRafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(swipeRafId);
        swipeRafId = 0;
      }
      getSwipeContainers();
      if (viewport) viewport.classList.remove('is-swiping');
      if (track) {
        track.classList.remove('is-snapping');
        track.style.transform = '';
      }
    }

    document.addEventListener('keydown', function() {
      suppressClickUntil = 0;
    }, true);

    document.addEventListener('click', function(e) {
      if (e && e.isTrusted && e.detail === 0) {
        suppressClickUntil = 0;
        return;
      }
      if (Date.now() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    document.addEventListener('touchstart', function(e) {
      suppressClickUntil = 0;
      if (e.touches.length !== 1) {
        isSwiping = false;
        axisLocked = null;
        cancelActiveSnap(false);
        resetSwipeVisuals();
        return;
      }
      if (isSwipeBlockedTarget(e.target)) {
        isSwiping = false;
        axisLocked = null;
        return;
      }
      cancelActiveSnap(true);
      isSwiping = true;
      axisLocked = null;
      currentDragPx = 0;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
    }, { passive: true });

    document.addEventListener('touchmove', function(e) {
      if (!isSwiping || e.touches.length !== 1 || axisLocked === 'y') return;

      var touch = e.touches[0];
      var dx = touch.clientX - startX;
      var dy = touch.clientY - startY;

      if (!axisLocked) {
        if (Math.abs(dy) >= 8 && Math.abs(dy) >= Math.abs(dx)) {
          axisLocked = 'y';
          isSwiping = false;
          return;
        } else if (Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          axisLocked = 'x';
          if (window.UiPrice && typeof window.UiPrice.closeDropdowns === 'function') {
            window.UiPrice.closeDropdowns();
          }
        } else {
          return;
        }
      }

      if (!getSwipeContainers()) return;

      var panelWidth = viewport.clientWidth || 375;
      var basePx = state.tab === 'percent' ? -panelWidth : 0;
      var nextPx = basePx + dx;

      if (state.tab === 'price' && dx > 0) {
        nextPx = dx * 0.22;
      } else if (state.tab === 'percent' && dx < 0) {
        nextPx = basePx + dx * 0.22;
      } else {
        nextPx = Math.max(-panelWidth, Math.min(0, nextPx));
      }

      currentDragPx = nextPx;
      track.classList.remove('is-snapping');
      if (!viewport.classList.contains('is-swiping')) {
        track.style.transform = 'translate3d(' + currentDragPx + 'px, 0, 0)';
        viewport.classList.add('is-swiping');
      } else if (typeof requestAnimationFrame === 'function') {
        if (swipeRafId) cancelAnimationFrame(swipeRafId);
        swipeRafId = requestAnimationFrame(function() {
          swipeRafId = 0;
          track.style.transform = 'translate3d(' + currentDragPx + 'px, 0, 0)';
        });
      } else {
        track.style.transform = 'translate3d(' + currentDragPx + 'px, 0, 0)';
      }
    }, { passive: true });

    document.addEventListener('touchend', function(e) {
      if (e.changedTouches.length !== 1) {
        if (isSwiping && e.touches.length === 0) {
          isSwiping = false;
          axisLocked = null;
          cancelActiveSnap(false);
          resetSwipeVisuals();
        }
        return;
      }
      if (!isSwiping) return;
      isSwiping = false;

      var endX = e.changedTouches[0].clientX;
      var endY = e.changedTouches[0].clientY;
      var dx = endX - startX;
      var dy = endY - startY;
      var elapsed = Math.max(1, Date.now() - startTime);
      var vx = dx / elapsed;
      var wasAxisX = axisLocked === 'x';
      var wasAxisY = axisLocked === 'y';
      axisLocked = null;

      if (wasAxisY) return;

      var angleOk = Math.abs(dx) > Math.abs(dy) * 1.2;
      var distOrFlickOk = Math.abs(dx) >= 32 || (Math.abs(dx) >= 20 && Math.abs(vx) >= 0.35);
      var validDir = (dx < 0 && state.tab === 'price') || (dx > 0 && state.tab === 'percent');
      var shouldSwitch = angleOk && distOrFlickOk && validDir;

      if (wasAxisX) {
        suppressClickUntil = Date.now() + 350;
      }
      if (shouldSwitch && document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }

      if (getSwipeContainers() && viewport.classList.contains('is-swiping')) {
        if (swipeRafId && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(swipeRafId);
          swipeRafId = 0;
        }

        var panelWidth = viewport.clientWidth || 375;
        var targetTab = shouldSwitch ? (state.tab === 'price' ? 'percent' : 'price') : state.tab;
        var targetPx = targetTab === 'percent' ? -panelWidth : 0;
        var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var settled = false;

        var finishSnap = function(commit) {
          if (settled) return;
          settled = true;
          activeSnapCleanup = null;
          if (swipeSnapTimer) {
            clearTimeout(swipeSnapTimer);
            swipeSnapTimer = null;
          }
          track.removeEventListener('transitionend', onTransitionEnd);
          resetSwipeVisuals();
          if (commit && shouldSwitch) {
            switchTab(targetTab, null, false, true);
          }
        };

        var onTransitionEnd = function(ev) {
          if (ev && ev.target === track && ev.propertyName === 'transform') {
            finishSnap(true);
          }
        };

        if (reducedMotion || Math.abs(currentDragPx - targetPx) < 0.5) {
          finishSnap(true);
          return;
        }

        activeSnapCleanup = finishSnap;
        track.addEventListener('transitionend', onTransitionEnd);
        track.classList.add('is-snapping');
        track.style.transform = 'translate3d(' + targetPx + 'px, 0, 0)';
        swipeSnapTimer = setTimeout(function() {
          finishSnap(true);
        }, 220);
        return;
      }

      if (shouldSwitch) {
        var nextTab = dx < 0 ? 'percent' : 'price';
        var dir = dx < 0 ? 'slide-left' : 'slide-right';
        switchTab(nextTab, dir);
      }
    }, { passive: true });

    document.addEventListener('touchcancel', function() {
      isSwiping = false;
      axisLocked = null;
      cancelActiveSnap(false);
      resetSwipeVisuals();
    }, { passive: true });
  }

  /* --- PWA Install to Home Screen (Single CTA) --- */
  function setupInstallPrompt() {
    var installBtn = document.getElementById('installAppBtn');
    var installBanner = document.getElementById('pwaInstallBanner');
    var confirmBtn = document.getElementById('pwaInstallConfirm');
    var dismissBtn = document.getElementById('pwaInstallDismiss');

    var isDismissed = false;
    try {
      isDismissed = localStorage.getItem('price.v2.installDismissed') === '1';
    } catch (e) {}

    var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    if (isStandalone) {
      if (installBtn) installBtn.classList.add('is-hidden');
      if (installBanner) installBanner.classList.add('is-hidden');
      return;
    }

    function showSingleInstallCta() {
      if (isDismissed) {
        if (installBanner) installBanner.classList.add('is-hidden');
        if (installBtn) installBtn.classList.remove('is-hidden');
      } else {
        if (installBanner) installBanner.classList.remove('is-hidden');
        if (installBtn) installBtn.classList.add('is-hidden');
      }
    }

    window.addEventListener('beforeinstallprompt', function(e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      showSingleInstallCta();
    });

    var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos && !isStandalone) {
      if (installBanner) {
        var desc = installBanner.querySelector('.pwa-install-desc');
        if (desc) desc.textContent = 'Нажмите «Поделиться» и «На экран Домой»';
      }
      showSingleInstallCta();
    }

    function triggerInstall() {
      if (deferredInstallPrompt) {
        var promptRef = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
          var promptResult = promptRef.prompt();
          if (promptResult && typeof promptResult.catch === 'function') {
            promptResult.catch(function() {});
          }
          if (promptRef.userChoice && typeof promptRef.userChoice.then === 'function') {
            promptRef.userChoice.then(function(choice) {
              if (choice && choice.outcome === 'accepted') {
                if (installBtn) installBtn.classList.add('is-hidden');
                if (installBanner) installBanner.classList.add('is-hidden');
              }
            }).catch(function() {});
          }
        } catch (err) {}
      } else if (isIos) {
        showInfoToast('Safari: «Поделиться» → «На экран „Домой“»');
      } else {
        showInfoToast('Меню браузера (⋮) → «Установить приложение»');
      }
    }

    if (installBtn) {
      installBtn.addEventListener('click', triggerInstall);
    }
    if (confirmBtn) {
      confirmBtn.addEventListener('click', triggerInstall);
    }
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function() {
        isDismissed = true;
        if (installBanner) installBanner.classList.add('is-hidden');
        if (installBtn) installBtn.classList.remove('is-hidden');
        try {
          localStorage.setItem('price.v2.installDismissed', '1');
        } catch (e) {}
      });
    }

    window.addEventListener('appinstalled', function() {
      if (installBtn) installBtn.classList.add('is-hidden');
      if (installBanner) installBanner.classList.add('is-hidden');
      deferredInstallPrompt = null;
    });
  }

  function switchTab(tabKey, direction, skipSave, skipAnim) {
    cancelActiveSnap(false);
    if (window.UiPrice && typeof window.UiPrice.closeDropdowns === 'function') {
      window.UiPrice.closeDropdowns();
    }
    if (tabKey !== 'price' && tabKey !== 'percent') tabKey = 'price';
    var prevTab = state.tab;
    state.tab = tabKey;
    if (!skipSave) {
      scheduleSave();
      triggerHaptic(10);
    }

    var tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(function(btn) {
      var isActive = btn.dataset.tab === tabKey;
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      btn.setAttribute('tabindex', isActive ? '0' : '-1');
    });

    var panelPrice = document.getElementById('panelPrice');
    var panelPercent = document.getElementById('panelPercent');
    var panels = [panelPrice, panelPercent];

    var animClass = direction || (tabKey === 'percent' ? 'slide-left' : 'slide-right');

    panels.forEach(function(p) {
      if (p) {
        p.classList.remove('slide-left', 'slide-right');
      }
    });

    if (panelPrice) panelPrice.classList.toggle('active', tabKey === 'price');
    if (panelPercent) panelPercent.classList.toggle('active', tabKey === 'percent');

    var activePanel = tabKey === 'price' ? panelPrice : panelPercent;
    if (!skipAnim && activePanel && prevTab && prevTab !== tabKey) {
      activePanel.classList.add(animClass);
    }

    if (history.replaceState) {
      var nextHash = '#' + tabKey;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function() {
          history.replaceState(null, '', nextHash);
        });
      } else {
        history.replaceState(null, '', nextHash);
      }
    }
  }

  function importSharedPricePayload(payloadStr) {
    var decoded = window.AppUtils && typeof window.AppUtils.decodeSharePayload === 'function'
      ? window.AppUtils.decodeSharePayload(payloadStr)
      : null;

    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      showInfoToast('Неверная или повреждённая ссылка сравнения');
      return false;
    }

    var rawItems = Array.isArray(decoded.items)
      ? decoded.items
      : (Array.isArray(decoded.products) ? decoded.products : null);

    if (!rawItems || rawItems.length === 0) {
      showInfoToast('Список сравнения в ссылке пуст');
      return false;
    }

    var baseId = Date.now();
    var validItems = [];
    for (var i = 0; i < rawItems.length && validItems.length < 30; i++) {
      var it = rawItems[i];
      if (!it || typeof it !== 'object' || Array.isArray(it)) continue;

      var rawUnit = typeof it.u === 'string' ? it.u : (typeof it.unit === 'string' ? it.unit : 'kg');
      if (rawUnit === 'pack') rawUnit = 'unit';
      if (VALID_SHARE_UNITS.indexOf(rawUnit) === -1) rawUnit = 'kg';

      var rawPromo = typeof it.t === 'string' ? it.t : (typeof it.promoType === 'string' ? it.promoType : 'none');
      if (VALID_SHARE_PROMOS.indexOf(rawPromo) === -1) rawPromo = 'none';

      var rawPack = it.k !== undefined ? parseInt(it.k, 10) : parseInt(it.packCount, 10);
      var packCount = isNaN(rawPack) ? 1 : Math.max(1, Math.min(100, rawPack));

      var name = typeof it.n === 'string' ? it.n.trim().slice(0, 60)
        : (typeof it.name === 'string' ? it.name.trim().slice(0, 60) : '');
      var priceRaw = it.p !== undefined ? it.p : it.price;
      var qtyRaw = it.q !== undefined ? it.q : it.qty;
      var promoValRaw = it.v !== undefined ? it.v : it.promoVal;

      validItems.push({
        id: baseId + i,
        name: name,
        price: (typeof priceRaw === 'string' || typeof priceRaw === 'number') ? String(priceRaw).slice(0, 20) : '',
        qty: (typeof qtyRaw === 'string' || typeof qtyRaw === 'number') ? String(qtyRaw).slice(0, 20) : '',
        unit: rawUnit,
        packCount: packCount,
        promoType: rawPromo,
        promoVal: (typeof promoValRaw === 'string' || typeof promoValRaw === 'number') ? String(promoValRaw).slice(0, 20) : ''
      });
    }

    if (validItems.length === 0) {
      showInfoToast('Не удалось загрузить товары из ссылки');
      return false;
    }

    var importedCount = validItems.length;
    if (validItems.length === 1) {
      validItems.push({
        id: baseId + 100,
        name: '',
        price: '',
        qty: '',
        unit: validItems[0].unit,
        packCount: 1,
        promoType: 'none',
        promoVal: ''
      });
    }

    var targetQty = (typeof decoded.targetQty === 'string' || typeof decoded.targetQty === 'number')
      ? String(decoded.targetQty).slice(0, 20)
      : '';
    var sharedName = (typeof decoded.name === 'string' && decoded.name.trim())
      ? decoded.name.trim().slice(0, 30)
      : '';

    if (!Array.isArray(state.priceLists) || state.priceLists.length === 0) {
      state.priceLists = [{
        id: 'list-1',
        name: 'Список 1',
        targetQty: state.priceTargetQty || '',
        products: Array.isArray(state.products) ? state.products : []
      }];
      state.activeListId = 'list-1';
    }

    var activeList = state.priceLists.find(function(l) { return l.id === state.activeListId; }) || state.priceLists[0];
    var activeHasData = activeList.products.some(function(p) {
      return (p.price && String(p.price).trim() !== '') || (p.qty && String(p.qty).trim() !== '') || (p.name && String(p.name).trim() !== '');
    });

    var hitListLimit = false;
    if (activeHasData && state.priceLists.length < 5) {
      var nextNum = state.priceLists.length + 1;
      var baseTs = Date.now();
      var newId = 'list-' + baseTs;
      var suffix = 1;
      while (state.priceLists.some(function(l) { return l.id === newId; })) {
        newId = 'list-' + baseTs + '-' + suffix;
        suffix += 1;
      }
      var newList = {
        id: newId,
        name: sharedName || ('Список ' + nextNum),
        targetQty: targetQty,
        products: validItems
      };
      state.priceLists.push(newList);
      state.activeListId = newId;
    } else {
      hitListLimit = activeHasData && state.priceLists.length >= 5;
      if (sharedName) activeList.name = sharedName;
      activeList.targetQty = targetQty;
      activeList.products = validItems;
      state.activeListId = activeList.id;
    }

    state.products = validItems;
    state.priceTargetQty = targetQty;
    saveNow();

    if (window.UiPrice && typeof window.UiPrice.updateState === 'function') {
      window.UiPrice.updateState(state);
    }

    if (hitListLimit) {
      showInfoToast('Лимит 5 списков — сравнение загружено в «' + activeList.name + '»');
    } else {
      showInfoToast('Загружено сравнение (' + importedCount + ' поз.)');
    }
    return true;
  }

  function handleHashNavigation() {
    var rawHash = (window.location.hash || '').replace(/^#/, '');
    var lowerHash = rawHash.toLowerCase();

    if (lowerHash.indexOf('price?') === 0) {
      var queryPart = rawHash.slice('price?'.length);
      var payloadStr = '';
      try {
        if (typeof URLSearchParams !== 'undefined') {
          payloadStr = new URLSearchParams(queryPart).get('d') || '';
        } else if (queryPart.indexOf('d=') === 0) {
          payloadStr = decodeURIComponent(queryPart.slice(2).split('&')[0]);
        }
      } catch (e) {
        payloadStr = '';
      }

      if (payloadStr) {
        importSharedPricePayload(payloadStr);
      }
      switchTab('price');
      return;
    }

    if (lowerHash === 'percent' || lowerHash === 'price') {
      switchTab(lowerHash);
    } else {
      switchTab(state.tab || 'price');
    }
  }

  /* --- Font Scale Management --- */
  function setupFontScaleToggle() {
    var btn = document.getElementById('fontScaleBtn');
    if (!btn) return;
    btn.addEventListener('click', function() {
      var idx = FONT_SCALES.indexOf(state.fontScale);
      var nextScale = FONT_SCALES[(idx + 1) % FONT_SCALES.length];
      state.fontScale = nextScale;
      saveNow();
      applyFontScale(nextScale);
      triggerHaptic(10);
    });
  }

  function applyFontScale(scale) {
    var validScale = FONT_SCALES.indexOf(scale) !== -1 ? scale : 'md';
    document.documentElement.setAttribute('data-font-scale', validScale);
    var btn = document.getElementById('fontScaleBtn');
    var meta = FONT_SCALE_META[validScale] || FONT_SCALE_META.md;
    if (btn) {
      btn.textContent = meta.text;
      btn.setAttribute('aria-label', meta.label);
    }
  }

  /* --- Theme Management --- */
  function setupThemeToggle() {
    var themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', function() {
        var currentIdx = THEMES.indexOf(state.theme);
        var nextTheme = THEMES[(currentIdx + 1) % THEMES.length];
        state.theme = nextTheme;
        saveNow();
        applyTheme(nextTheme);
      });
    }

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onSchemeChange = function() {
        if (state && state.theme === 'auto') {
          applyTheme('auto');
        }
      };
      if (mq.addEventListener) {
        mq.addEventListener('change', onSchemeChange);
      } else if (mq.addListener) {
        mq.addListener(onSchemeChange);
      }
    }
  }

  function renderThemeToggleButton(iconName, labelText) {
    var themeBtn = document.getElementById('themeToggleBtn');
    if (!themeBtn) return;
    themeBtn.textContent = '';
    if (window.AppUtils && typeof window.AppUtils.createIcon === 'function') {
      themeBtn.appendChild(window.AppUtils.createIcon(iconName, 14));
    }
    var span = document.createElement('span');
    span.textContent = labelText;
    themeBtn.appendChild(span);
  }

  function applyTheme(theme) {
    var rootEl = document.documentElement;
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    var resolvedTheme = theme;

    if (theme === 'auto') {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      resolvedTheme = prefersDark ? 'dark' : 'light';
      rootEl.setAttribute('data-theme', resolvedTheme);
      renderThemeToggleButton('contrast', 'Авто');
    } else {
      rootEl.setAttribute('data-theme', theme);
      if (theme === 'dark') renderThemeToggleButton('moon', 'Тёмная');
      else if (theme === 'light') renderThemeToggleButton('sun', 'Светлая');
      else if (theme === 'indigo') renderThemeToggleButton('sparkles', 'Индиго');
    }

    if (themeMeta && THEME_COLORS[resolvedTheme]) {
      themeMeta.setAttribute('content', THEME_COLORS[resolvedTheme]);
    }
  }

  /* --- Service Worker & Update Lifecycle --- */
  function setupServiceWorker() {
    var isSecureHost = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!('serviceWorker' in navigator) || !isSecureHost) {
      return;
    }

    var applyBtn = document.getElementById('swUpdateApply');
    var dismissBtn = document.getElementById('swUpdateDismiss');
    var updateBanner = document.getElementById('swUpdateBanner');

    if (applyBtn) {
      applyBtn.addEventListener('click', function() {
        if (pendingUpdateWorker) {
          pendingUpdateWorker.postMessage({ type: 'SKIP_WAITING' });
        }
        if (updateBanner) updateBanner.classList.add('is-hidden');
      });
    }

    if (dismissBtn) {
      dismissBtn.addEventListener('click', function() {
        if (updateBanner) updateBanner.classList.add('is-hidden');
      });
    }

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function(reg) {
      swRegistration = reg;
      lastSwUpdateCheck = Date.now();

      if (reg.waiting && navigator.serviceWorker.controller) {
        showUpdateBanner(reg.waiting);
      }

      reg.addEventListener('updatefound', function() {
        var newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function() {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner(newWorker);
          }
        });
      });
    }).catch(function(err) {
      console.warn('[SW] Registration failed:', err);
    });

    var refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', function() {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }

  function showInfoToast(msg, durationMs) {
    var toast = document.getElementById('globalToast');
    if (!toast) return;

    var textEl = toast.querySelector('.toast-text');
    var actionEl = toast.querySelector('.toast-action-btn');

    if (textEl) textEl.textContent = msg;
    if (actionEl) actionEl.classList.add('is-hidden');
    toast.classList.add('show');

    clearTimeout(infoToastTimer);
    infoToastTimer = setTimeout(function() {
      toast.classList.remove('show');
    }, typeof durationMs === 'number' ? durationMs : 2800);
  }

  function showUpdateBanner(worker) {
    pendingUpdateWorker = worker;
    var updateBanner = document.getElementById('swUpdateBanner');
    if (updateBanner) {
      updateBanner.classList.remove('is-hidden');
    }
  }

  window.App = {
    init: initApp,
    switchTab: switchTab,
    showToast: showInfoToast,
    triggerHaptic: triggerHaptic
  };

})();
