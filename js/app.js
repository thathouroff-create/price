/**
 * Master Application Coordinator (Calc+ v2.5.1)
 * Tab navigation, strict swipe gestures, keyboard accessibility, theme management,
 * debounced storage persistence + pagehide flush, cross-tab sync, unified haptics,
 * PWA install prompt, and Service Worker lifecycle.
 */
(function() {
  'use strict';

  var state = null;
  var swRegistration = null;
  var initialized = false;
  var pendingUpdateWorker = null;
  var infoToastTimer = null;
  var saveDebounceTimer = null;
  var lastSwUpdateCheck = 0;
  var deferredInstallPrompt = null;
  var SW_UPDATE_THROTTLE_MS = 60000;
  var SAVE_DEBOUNCE_MS = 250;
  var THEMES = ['dark', 'light', 'indigo', 'auto'];
  var THEME_COLORS = {
    dark: '#0a0e17',
    light: '#f8fafc',
    indigo: '#0b0f19'
  };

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
        state = { tab: 'price', theme: 'dark', priceTargetQty: '', products: [], percent: {} };
      }
    } catch (err) {
      console.error('[App]', err);
      state = { tab: 'price', theme: 'dark', priceTargetQty: '', products: [], percent: {} };
    }

    // 2. Setup Theme
    try {
      applyTheme(state.theme);
      setupThemeToggle();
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
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
        return;
      }
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
        return;
      }
      navigator.vibrate(pattern);
    } catch (e) {}
  }

  function handleStorageSync(e) {
    if (!e || !window.StorageManager) return;
    if (e.key === 'price.v2.state' && e.newValue) {
      var nextState = window.StorageManager.loadState();
      state = nextState;
      applyTheme(state.theme);
      if (window.UiPrice && typeof window.UiPrice.updateState === 'function') {
        window.UiPrice.updateState(state);
      }
      if (window.UiPercent && typeof window.UiPercent.updateState === 'function') {
        window.UiPercent.updateState(state);
      }
      switchTab(state.tab || 'price', null, true);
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

  function setupSwipe() {
    var startX = 0;
    var startY = 0;
    var startTime = 0;
    var isSwiping = false;

    document.addEventListener('touchstart', function(e) {
      if (e.touches.length !== 1) return;
      var target = e.target;
      if (target && target.closest && target.closest('input, select, textarea, button, .formula-display, #pctOpListbox, [data-no-swipe], .pill-toggle, .delete-card-btn, .swap-btn, .clear-pct-btn, .pwa-dismiss-btn, .pwa-confirm-btn')) {
        isSwiping = false;
        return;
      }
      isSwiping = true;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
    }, { passive: true });

    document.addEventListener('touchend', function(e) {
      if (!isSwiping || e.changedTouches.length !== 1) return;
      isSwiping = false;

      var endX = e.changedTouches[0].clientX;
      var endY = e.changedTouches[0].clientY;
      var deltaX = endX - startX;
      var deltaY = endY - startY;
      var elapsed = Date.now() - startTime;

      if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5 && elapsed <= 600) {
        if (deltaX < 0) {
          if (state.tab === 'price') {
            switchTab('percent', 'slide-left');
          }
        } else {
          if (state.tab === 'percent') {
            switchTab('price', 'slide-right');
          }
        }
      }
    }, { passive: true });

    document.addEventListener('touchcancel', function() {
      isSwiping = false;
    }, { passive: true });
  }

  /* --- PWA Install to Home Screen --- */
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

    window.addEventListener('beforeinstallprompt', function(e) {
      e.preventDefault();
      deferredInstallPrompt = e;

      if (installBtn) {
        installBtn.classList.remove('is-hidden');
      }

      if (installBanner && !isDismissed) {
        installBanner.classList.remove('is-hidden');
      }
    });

    var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos && !isStandalone) {
      if (installBtn) {
        installBtn.classList.remove('is-hidden');
      }
      if (installBanner && !isDismissed) {
        installBanner.classList.remove('is-hidden');
        var desc = installBanner.querySelector('.pwa-install-desc');
        if (desc) desc.textContent = 'Нажмите «Поделиться» ⎋ и «На экран Домой» ➕';
      }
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
        showInfoToast('Safari: «Поделиться» (⎋) → «На экран „Домой“» ➕');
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
        if (installBanner) installBanner.classList.add('is-hidden');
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

  function switchTab(tabKey, direction, skipSave) {
    if (tabKey !== 'price' && tabKey !== 'percent') tabKey = 'price';
    var prevTab = state.tab;
    state.tab = tabKey;
    if (!skipSave) {
      saveNow();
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
    if (activePanel && prevTab && prevTab !== tabKey) {
      activePanel.classList.add(animClass);
    }

    if (history.replaceState) {
      history.replaceState(null, '', '#' + tabKey);
    }
  }

  function handleHashNavigation() {
    var hash = window.location.hash.replace('#', '').toLowerCase();
    if (hash === 'percent' || hash === 'price') {
      switchTab(hash);
    } else {
      switchTab(state.tab || 'price');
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

  function applyTheme(theme) {
    var rootEl = document.documentElement;
    var themeBtn = document.getElementById('themeToggleBtn');
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    var resolvedTheme = theme;

    if (theme === 'auto') {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      resolvedTheme = prefersDark ? 'dark' : 'light';
      rootEl.setAttribute('data-theme', resolvedTheme);
      if (themeBtn) themeBtn.textContent = '🌓 Авто';
    } else {
      rootEl.setAttribute('data-theme', theme);
      if (themeBtn) {
        if (theme === 'dark') themeBtn.textContent = '🌙 Тёмная';
        else if (theme === 'light') themeBtn.textContent = '☀️ Светлая';
        else if (theme === 'indigo') themeBtn.textContent = '🔮 Индиго';
      }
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

    var toastActionBtn = document.querySelector('#globalToast .toast-action-btn');
    if (toastActionBtn) {
      toastActionBtn.addEventListener('click', function() {
        if (pendingUpdateWorker) {
          pendingUpdateWorker.postMessage({ type: 'SKIP_WAITING' });
        }
      });
    }

    navigator.serviceWorker.register('./sw.js').then(function(reg) {
      swRegistration = reg;
      lastSwUpdateCheck = Date.now();

      if (reg.waiting && navigator.serviceWorker.controller) {
        showUpdateToast(reg.waiting);
      }

      reg.addEventListener('updatefound', function() {
        var newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function() {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateToast(newWorker);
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
    if (pendingUpdateWorker) {
      return;
    }
    var toast = document.getElementById('globalToast');
    if (!toast) return;

    var textEl = toast.querySelector('.toast-text');
    var actionEl = toast.querySelector('.toast-action-btn');

    if (textEl) textEl.textContent = msg;
    if (actionEl) actionEl.classList.add('is-hidden');
    toast.classList.add('show');

    clearTimeout(infoToastTimer);
    infoToastTimer = setTimeout(function() {
      if (!pendingUpdateWorker) {
        toast.classList.remove('show');
      }
    }, typeof durationMs === 'number' ? durationMs : 2800);
  }

  function showUpdateToast(worker) {
    pendingUpdateWorker = worker;
    clearTimeout(infoToastTimer);

    var toast = document.getElementById('globalToast');
    if (!toast) return;

    var textEl = toast.querySelector('.toast-text');
    var actionEl = toast.querySelector('.toast-action-btn');

    if (textEl) textEl.textContent = 'Доступно обновление приложения';
    if (actionEl) {
      actionEl.classList.remove('is-hidden');
      actionEl.textContent = 'Обновить';
    }
    toast.classList.add('show');
  }

  window.App = {
    init: initApp,
    switchTab: switchTab,
    showToast: showInfoToast,
    triggerHaptic: triggerHaptic
  };

})();
