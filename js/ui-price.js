/**
 * Price Calculator UI Controller (Calc+ v2.6.0)
 * Zero-innerHTML interpolation, targeted DOM updates preserving focus & accordions,
 * multi-list bar (#priceListsBar, up to 5 lists), base/per100 scale (#priceScaleBtn),
 * sort by best deal, target volume savings (with vs-2nd-place), quick qty presets,
 * promo warnings, and share-link / Web Share.
 */
(function(root) {
  'use strict';

  var UiPrice = {};

  var container = null;
  var boundContainer = null;
  var stateRef = null;
  var onStateChange = null;
  var sortByBest = false;
  var targetUnitKey = '';
  var lastComparison = null;
  var localToastTimer = null;
  var openPackIds = {};
  var openPromoIds = {};
  var globalListenersBound = false;

  var MAX_LISTS = 5;

  var UNITS = [
    { key: 'kg', label: 'кг' },
    { key: 'g', label: 'г' },
    { key: 'l', label: 'л' },
    { key: 'ml', label: 'мл' },
    { key: 'unit', label: 'шт' }
  ];

  var UNIT_GROUPS = [
    { id: 'weight', label: 'Вес', units: ['kg', 'g'] },
    { id: 'volume', label: 'Объём', units: ['l', 'ml'] },
    { id: 'count',  label: 'Штуки', units: ['unit'] }
  ];

  var UNIT_CATEGORY_FALLBACK = {
    kg: 'weight',
    g: 'weight',
    l: 'volume',
    ml: 'volume',
    unit: 'count',
    pack: 'count'
  };

  function getUnitCategory(unitKey) {
    if (root.CalcCore && root.CalcCore.UNITS && Object.prototype.hasOwnProperty.call(root.CalcCore.UNITS, unitKey)) {
      return root.CalcCore.UNITS[unitKey].type;
    }
    return UNIT_CATEGORY_FALLBACK[unitKey] || 'count';
  }

  var PROMO_OPTIONS = [
    { key: 'none', label: 'Без скидки' },
    { key: 'percent', label: 'Скидка %' },
    { key: 'card', label: 'Цена по карте' },
    { key: 'two_for_one', label: '2 по цене 1' },
    { key: 'three_for_two', label: '3 по цене 2' }
  ];

  var QTY_PRESETS_BY_UNIT = {
    'g':    ['100', '250', '500', '1000'],
    'ml':   ['100', '250', '500', '1000'],
    'kg':   ['0.5', '1', '1.5', '2'],
    'l':    ['0.5', '1', '1.5', '2'],
    'unit': ['1', '2', '5', '10'],
    'pack': ['1', '2', '5', '10']
  };

  function createDefaultProducts(unit) {
    var u = unit || 'kg';
    var baseId = Date.now();
    return [
      { id: baseId, name: '', price: '', qty: '', unit: u, packCount: 1, promoType: 'none', promoVal: '' },
      { id: baseId + 1, name: '', price: '', qty: '', unit: u, packCount: 1, promoType: 'none', promoVal: '' }
    ];
  }

  function ensurePriceState() {
    if (!stateRef) return;
    if (typeof stateRef.priceTargetQty !== 'string') {
      stateRef.priceTargetQty = '';
    }
    if (stateRef.priceDisplayScale !== 'base' && stateRef.priceDisplayScale !== 'per100') {
      stateRef.priceDisplayScale = 'base';
    }
    if (!Array.isArray(stateRef.products) || stateRef.products.length < 2) {
      stateRef.products = createDefaultProducts('kg');
    }
    if (!Array.isArray(stateRef.priceLists) || stateRef.priceLists.length === 0) {
      stateRef.priceLists = [
        {
          id: 'list-1',
          name: 'Список 1',
          targetQty: stateRef.priceTargetQty,
          products: stateRef.products
        }
      ];
      stateRef.activeListId = 'list-1';
    }
    var active = stateRef.priceLists.find(function(l) { return l.id === stateRef.activeListId; });
    if (!active) {
      active = stateRef.priceLists[0];
      stateRef.activeListId = active.id;
    }
    if (!Array.isArray(active.products) || active.products.length < 2) {
      active.products = stateRef.products;
    }
    stateRef.products = active.products;
    if (typeof active.targetQty !== 'string') {
      active.targetQty = stateRef.priceTargetQty;
    }
    stateRef.priceTargetQty = active.targetQty;
  }

  function syncActiveList() {
    if (!stateRef || !Array.isArray(stateRef.priceLists)) return;
    var active = stateRef.priceLists.find(function(l) { return l.id === stateRef.activeListId; });
    if (!active) return;
    active.products = stateRef.products;
    active.targetQty = stateRef.priceTargetQty;
  }

  UiPrice.init = function(mountEl, state, onChangeCallback) {
    container = mountEl;
    stateRef = state;
    onStateChange = onChangeCallback;
    ensurePriceState();

    if (boundContainer !== container) {
      boundContainer = container;
      container.addEventListener('input', handleInput);
      container.addEventListener('change', handleChange);
      container.addEventListener('click', handleClick);
      container.addEventListener('keydown', handleKeydown);
      container.addEventListener('focusout', handleFocusOut);
    }

    if (!globalListenersBound) {
      globalListenersBound = true;
      document.addEventListener('click', handleDocumentClick);
      document.addEventListener('keydown', handleDocumentKeydown);
    }

    UiPrice.render();
  };

  UiPrice.updateState = function(newState) {
    stateRef = newState;
    ensurePriceState();
    UiPrice.render();
  };

  function triggerHaptic(pattern) {
    if (root.AppUtils && typeof root.AppUtils.triggerHaptic === 'function') {
      root.AppUtils.triggerHaptic(pattern);
      return;
    }
    if (root.App && typeof root.App.triggerHaptic === 'function') {
      root.App.triggerHaptic(pattern);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) {}
    }
  }

  function showToast(msg) {
    if (root.AppUtils && typeof root.AppUtils.showToast === 'function') {
      root.AppUtils.showToast(msg);
      return;
    }
    if (root.App && typeof root.App.showToast === 'function') {
      root.App.showToast(msg);
      return;
    }
    var toast = document.getElementById('globalToast');
    if (!toast) return;
    var toastText = toast.querySelector('.toast-text');
    var actionEl = toast.querySelector('.toast-action-btn');
    if (toastText) toastText.textContent = msg;
    if (actionEl) actionEl.classList.add('is-hidden');
    toast.classList.add('show');
    clearTimeout(localToastTimer);
    localToastTimer = setTimeout(function() {
      toast.classList.remove('show');
    }, 2500);
  }

  function shareOrCopy(title, text, fallbackMsg) {
    if (root.AppUtils && typeof root.AppUtils.shareOrCopy === 'function') {
      root.AppUtils.shareOrCopy(title, text, fallbackMsg);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: title, text: text }).catch(function(err) {
        if (err && err.name === 'AbortError') return;
        fallbackCopyText(text, fallbackMsg);
      });
    } else {
      fallbackCopyText(text, fallbackMsg);
    }
  }

  function fallbackCopyText(text, msg) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        showToast(msg);
      }).catch(function() {
        execCopyTextarea(text, msg);
      });
    } else {
      execCopyTextarea(text, msg);
    }
  }

  function execCopyTextarea(text, msg) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'sr-copy-buffer';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(msg);
    } catch (e) {}
    document.body.removeChild(ta);
  }

  function setBtnContent(btn, iconName, labelText, labelClass, iconSize) {
    if (!btn) return;
    btn.textContent = '';
    if (root.AppUtils && typeof root.AppUtils.createIcon === 'function') {
      btn.appendChild(root.AppUtils.createIcon(iconName, iconSize || 14));
    }
    var span = document.createElement('span');
    if (labelClass) span.className = labelClass;
    span.textContent = labelText;
    btn.appendChild(span);
  }

  function setVerdictTitle(titleEl, iconName, text) {
    if (!titleEl) return;
    titleEl.textContent = '';
    if (root.AppUtils && typeof root.AppUtils.createIcon === 'function') {
      titleEl.appendChild(root.AppUtils.createIcon(iconName, 16));
    }
    var span = document.createElement('span');
    span.textContent = text;
    titleEl.appendChild(span);
  }

  function createSvgIcon(elements) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'pill-svg');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    elements.forEach(function(def) {
      var el = document.createElementNS(ns, def.tag);
      Object.keys(def.attrs).forEach(function(attr) {
        el.setAttribute(attr, def.attrs[attr]);
      });
      svg.appendChild(el);
    });
    return svg;
  }

  function handleInput(e) {
    var target = e.target;

    if (target.id === 'priceTargetQty') {
      stateRef.priceTargetQty = target.value.slice(0, 20);
      syncActiveList();
      notifyChange();
      updateTargetSavings(lastComparison);
      return;
    }

    var card = target.closest('.product-card');
    if (!card) return;
    var id = parseInt(card.dataset.id, 10);
    var item = stateRef.products.find(function(p) { return p.id === id; });
    if (!item) return;

    if (target.classList.contains('input-name')) {
      item.name = target.value.slice(0, 60);
    } else if (target.classList.contains('input-price')) {
      item.price = target.value.slice(0, 20);
    } else if (target.classList.contains('input-qty')) {
      item.qty = target.value.slice(0, 20);
    } else if (target.classList.contains('input-pack-count')) {
      var parsedPack = parseInt(target.value, 10);
      item.packCount = isNaN(parsedPack) ? 1 : Math.max(1, Math.min(100, parsedPack));
      if (target.value !== '' && String(item.packCount) !== target.value) {
        target.value = String(item.packCount);
      }
      var packLabelEl = card.querySelector('.pack-pill-label');
      if (packLabelEl) {
        packLabelEl.textContent = 'Упаковка (' + item.packCount + ' шт)';
      }
    } else if (target.classList.contains('input-promo-val')) {
      item.promoVal = target.value.slice(0, 20);
    }

    syncActiveList();
    notifyChange();
    UiPrice.recalculate();
  }

  function getUnitLabel(unitKey) {
    for (var i = 0; i < UNITS.length; i++) {
      if (UNITS[i].key === unitKey) return UNITS[i].label;
    }
    return 'кг';
  }

  function closeAllUnitDropdowns(restoreTrigger) {
    if (!container) return;
    var openBoxes = container.querySelectorAll('.unit-listbox:not(.is-hidden)');
    openBoxes.forEach(function(lb) {
      lb.hidden = true;
      lb.classList.add('is-hidden');
      var dd = lb.closest('.unit-dropdown');
      if (dd) {
        var tr = dd.querySelector('.unit-trigger');
        if (tr) tr.setAttribute('aria-expanded', 'false');
      }
    });
    var openCards = container.querySelectorAll('.product-card.dropdown-open, .price-target-card.dropdown-open');
    openCards.forEach(function(card) {
      card.classList.remove('dropdown-open');
    });
    if (restoreTrigger && typeof restoreTrigger.focus === 'function') {
      restoreTrigger.focus();
    }
  }

  function openUnitDropdown(dropdown, focusSelected) {
    if (!dropdown) return;
    var trigger = dropdown.querySelector('.unit-trigger');
    var listbox = dropdown.querySelector('.unit-listbox');
    if (!trigger || !listbox) return;

    closeAllUnitDropdowns(null);

    var parentCard = dropdown.closest('.product-card, .price-target-card');
    if (parentCard) parentCard.classList.add('dropdown-open');

    listbox.hidden = false;
    listbox.classList.remove('is-hidden');
    trigger.setAttribute('aria-expanded', 'true');

    if (focusSelected) {
      var selectedEl = listbox.querySelector('.unit-option[aria-selected="true"]') ||
        listbox.querySelector('.unit-option');
      if (selectedEl) selectedEl.focus();
    }
  }

  function syncUnitDropdownUI(dropdown, unitKey) {
    if (!dropdown) return;
    var labelEl = dropdown.querySelector('.unit-trigger-label');
    if (labelEl) labelEl.textContent = getUnitLabel(unitKey);

    var options = dropdown.querySelectorAll('.unit-option');
    options.forEach(function(optBtn) {
      var isSelected = optBtn.dataset.unit === unitKey;
      optBtn.classList.toggle('selected', isSelected);
      optBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });

    var hiddenSelect = dropdown.querySelector('select');
    if (hiddenSelect && hiddenSelect.value !== unitKey) {
      hiddenSelect.value = unitKey;
    }
  }

  function createUnitDropdown(opts) {
    var initialUnit = opts.initialUnit || 'kg';
    var wrapper = document.createElement('div');
    wrapper.className = 'unit-dropdown';

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'unit-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', opts.listboxId);
    trigger.setAttribute('aria-label', opts.ariaLabel);

    var triggerLabel = document.createElement('span');
    triggerLabel.className = 'unit-trigger-label';
    triggerLabel.textContent = getUnitLabel(initialUnit);
    trigger.appendChild(triggerLabel);

    var triggerChevron = document.createElement('span');
    triggerChevron.className = 'unit-trigger-chevron';
    triggerChevron.setAttribute('aria-hidden', 'true');
    triggerChevron.textContent = '▾';
    trigger.appendChild(triggerChevron);
    wrapper.appendChild(trigger);

    var listbox = document.createElement('div');
    listbox.id = opts.listboxId;
    listbox.className = 'unit-listbox is-hidden';
    listbox.setAttribute('role', 'listbox');
    listbox.tabIndex = -1;
    listbox.hidden = true;
    listbox.setAttribute('data-no-swipe', 'true');
    listbox.setAttribute('aria-label', opts.ariaLabel);

    UNIT_GROUPS.forEach(function(grp) {
      var groupEl = document.createElement('div');
      groupEl.className = 'unit-op-group';
      groupEl.setAttribute('role', 'group');
      var grpLabelId = opts.listboxId + '-grp-' + grp.id;
      groupEl.setAttribute('aria-labelledby', grpLabelId);

      var heading = document.createElement('div');
      heading.className = 'unit-op-group-label';
      heading.id = grpLabelId;
      heading.textContent = grp.label;
      groupEl.appendChild(heading);

      grp.units.forEach(function(uKey) {
        var isSel = uKey === initialUnit;
        var optBtn = document.createElement('button');
        optBtn.type = 'button';
        optBtn.className = 'unit-option' + (isSel ? ' selected' : '');
        optBtn.setAttribute('role', 'option');
        optBtn.dataset.unit = uKey;
        optBtn.setAttribute('aria-selected', isSel ? 'true' : 'false');
        optBtn.textContent = getUnitLabel(uKey);
        groupEl.appendChild(optBtn);
      });

      listbox.appendChild(groupEl);
    });
    wrapper.appendChild(listbox);

    var selectEl = document.createElement('select');
    if (opts.selectId) selectEl.id = opts.selectId;
    selectEl.className = opts.selectClassName + ' sr-only';
    selectEl.tabIndex = -1;
    selectEl.hidden = true;
    selectEl.setAttribute('aria-hidden', 'true');
    selectEl.setAttribute('aria-label', opts.ariaLabel);
    UNITS.forEach(function(u) {
      var opt = document.createElement('option');
      opt.value = u.key;
      opt.textContent = u.label;
      if (u.key === initialUnit) opt.selected = true;
      selectEl.appendChild(opt);
    });
    wrapper.appendChild(selectEl);

    return wrapper;
  }

  function handleDocumentClick(e) {
    if (!container) return;
    var openListbox = container.querySelector('.unit-listbox:not(.is-hidden)');
    if (!openListbox) return;
    var openDropdown = openListbox.closest('.unit-dropdown');
    if (openDropdown && !openDropdown.contains(e.target)) {
      closeAllUnitDropdowns(null);
    }
  }

  function handleDocumentKeydown(e) {
    if (!container) return;
    var openListbox = container.querySelector('.unit-listbox:not(.is-hidden)');
    if (!openListbox) return;
    var openDropdown = openListbox.closest('.unit-dropdown');
    var openTrigger = openDropdown ? openDropdown.querySelector('.unit-trigger') : null;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeAllUnitDropdowns(openTrigger);
    } else if (e.key === 'Tab') {
      closeAllUnitDropdowns(null);
    }
  }

  function selectUnitFromOption(optionBtn) {
    var dropdown = optionBtn.closest('.unit-dropdown');
    if (!dropdown) return;
    var unitKey = optionBtn.dataset.unit;
    if (!unitKey) return;

    var trigger = dropdown.querySelector('.unit-trigger');
    var selectEl = dropdown.querySelector('select');
    syncUnitDropdownUI(dropdown, unitKey);
    closeAllUnitDropdowns(trigger);

    if (selectEl) {
      applyUnitSelectChange(selectEl);
    }
  }

  function applyUnitSelectChange(selectEl) {
    if (selectEl.id === 'priceTargetUnit') {
      targetUnitKey = selectEl.value;
      triggerHaptic(10);
      updateTargetSavings(lastComparison, false);
      return;
    }

    var card = selectEl.closest('.product-card');
    if (!card) return;
    var id = parseInt(card.dataset.id, 10);
    var item = stateRef.products.find(function(p) { return p.id === id; });
    if (!item) return;

    var newUnit = selectEl.value;
    var prevUnit = item.unit || 'kg';
    var prevType = getUnitCategory(prevUnit);
    var newType = getUnitCategory(newUnit);

    item.unit = newUnit;
    triggerHaptic(10);
    populateQtyPresets(card.querySelector('.qty-presets'), newUnit);

    var syncedOthers = false;
    if (newType !== prevType) {
      stateRef.products.forEach(function(other) {
        if (other.id === id) return;
        if (getUnitCategory(other.unit || 'kg') !== newType) {
          other.unit = newUnit;
          syncedOthers = true;
          var otherCard = container ? container.querySelector('.product-card[data-id="' + String(other.id) + '"]') : null;
          if (otherCard) {
            var otherDd = otherCard.querySelector('.unit-dropdown');
            if (otherDd) syncUnitDropdownUI(otherDd, newUnit);
            populateQtyPresets(otherCard.querySelector('.qty-presets'), newUnit);
          }
        }
      });

      targetUnitKey = newUnit;
      var targetUnitEl = document.getElementById('priceTargetUnit');
      if (targetUnitEl) {
        syncUnitDropdownUI(targetUnitEl.closest('.unit-dropdown'), newUnit);
      }

      if (newType === 'count') {
        stateRef.priceDisplayScale = 'base';
      }

      if (syncedOthers) {
        var unitLabel = getUnitLabel(newUnit);
        if (newType === 'weight') {
          showToast('Единицы списка обновлены: вес (' + unitLabel + ')');
        } else if (newType === 'volume') {
          showToast('Единицы списка обновлены: объём (' + unitLabel + ')');
        } else {
          showToast('Единицы списка обновлены: штуки (шт)');
        }
      }
    }

    syncActiveList();
    notifyChange();
    UiPrice.recalculate();
  }

  function handleKeydown(e) {
    var trigger = e.target.closest('.unit-trigger');
    if (trigger) {
      var dropdown = trigger.closest('.unit-dropdown');
      var listbox = dropdown ? dropdown.querySelector('.unit-listbox') : null;
      var isOpen = listbox && !listbox.hidden && !listbox.classList.contains('is-hidden');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openUnitDropdown(dropdown, true);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (isOpen) {
          closeAllUnitDropdowns(null);
        } else {
          openUnitDropdown(dropdown, true);
        }
      }
      return;
    }

    var listboxEl = e.target.closest('.unit-listbox');
    if (listboxEl) {
      var options = Array.prototype.slice.call(listboxEl.querySelectorAll('.unit-option'));
      if (!options.length) return;
      var idx = options.indexOf(document.activeElement);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        options[idx < options.length - 1 ? idx + 1 : 0].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        options[idx > 0 ? idx - 1 : options.length - 1].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        options[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        options[options.length - 1].focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        var focusedOpt = document.activeElement && document.activeElement.classList.contains('unit-option')
          ? document.activeElement
          : options[0];
        if (focusedOpt) {
          e.preventDefault();
          triggerHaptic(10);
          selectUnitFromOption(focusedOpt);
        }
      }
    }
  }

  function handleChange(e) {
    var target = e.target;

    if (target.id === 'priceTargetUnit') {
      syncUnitDropdownUI(target.closest('.unit-dropdown'), target.value);
      applyUnitSelectChange(target);
      return;
    }

    var card = target.closest('.product-card');
    if (!card) return;
    var id = parseInt(card.dataset.id, 10);
    var item = stateRef.products.find(function(p) { return p.id === id; });
    if (!item) return;

    if (target.classList.contains('select-unit')) {
      syncUnitDropdownUI(target.closest('.unit-dropdown'), target.value);
      applyUnitSelectChange(target);
      return;
    } else if (target.classList.contains('select-promo')) {
      item.promoType = target.value;
      triggerHaptic(10);
      togglePromoInput(card, item.promoType);
    }

    syncActiveList();
    notifyChange();
    UiPrice.recalculate();
  }

  function handleFocusOut() {
    if (!sortByBest) return;
    setTimeout(function() {
      var list = document.getElementById('productsListContainer');
      if (list && !list.contains(document.activeElement)) {
        applyCardSort(lastComparison);
      }
    }, 0);
  }

  function handleClick(e) {
    var target = e.target;

    // Unit dropdown trigger & option
    var unitTrigger = target.closest('.unit-trigger');
    if (unitTrigger) {
      var dd = unitTrigger.closest('.unit-dropdown');
      var lb = dd ? dd.querySelector('.unit-listbox') : null;
      var isOpen = lb && !lb.hidden && !lb.classList.contains('is-hidden');
      triggerHaptic(10);
      if (isOpen) {
        closeAllUnitDropdowns(null);
      } else {
        openUnitDropdown(dd, true);
      }
      return;
    }

    var unitOption = target.closest('.unit-option');
    if (unitOption) {
      triggerHaptic(10);
      selectUnitFromOption(unitOption);
      return;
    }

    // Switch active list
    var listBtn = target.closest('.price-list-btn');
    if (listBtn) {
      var targetListId = listBtn.dataset.listId;
      if (targetListId && targetListId !== stateRef.activeListId) {
        switchActiveList(targetListId);
      }
      return;
    }

    // Remove non-last list
    var listDelBtn = target.closest('.price-list-del');
    if (listDelBtn) {
      var delListId = listDelBtn.dataset.listId;
      if (delListId) {
        removeList(delListId);
      }
      return;
    }

    // Add new list
    if (target.closest('#priceListAddBtn')) {
      addNewList();
      return;
    }

    // Qty quick preset inside card
    var presetBtn = target.closest('.qty-preset-btn');
    if (presetBtn) {
      var presetCard = presetBtn.closest('.product-card');
      if (!presetCard) return;
      var presetId = parseInt(presetCard.dataset.id, 10);
      var presetItem = stateRef.products.find(function(p) { return p.id === presetId; });
      if (!presetItem) return;
      var val = presetBtn.dataset.qtyPreset || '';
      presetItem.qty = val;
      var qtyInput = presetCard.querySelector('.input-qty');
      if (qtyInput) qtyInput.value = val;
      triggerHaptic(10);
      syncActiveList();
      notifyChange();
      UiPrice.recalculate();
      return;
    }

    // Delete product
    var delBtn = target.closest('.delete-card-btn');
    if (delBtn) {
      var card = delBtn.closest('.product-card');
      if (card && stateRef.products.length > 2) {
        var id = parseInt(card.dataset.id, 10);
        delete openPackIds[String(id)];
        delete openPromoIds[String(id)];
        stateRef.products = stateRef.products.filter(function(p) { return p.id !== id; });
        triggerHaptic([15, 30, 15]);
        syncActiveList();
        notifyChange();
        UiPrice.render();
      }
      return;
    }

    // Toggle multipack panel
    var packToggle = target.closest('.toggle-pack');
    if (packToggle) {
      var card2 = packToggle.closest('.product-card');
      var packPanel = card2.querySelector('.multipack-panel');
      if (packPanel) {
        var isOpen = packPanel.classList.toggle('open');
        openPackIds[String(card2.dataset.id)] = isOpen;
        packToggle.classList.toggle('active', isOpen);
        packToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        triggerHaptic(10);
      }
      return;
    }

    // Toggle promo panel
    var promoToggle = target.closest('.toggle-promo');
    if (promoToggle) {
      var card3 = promoToggle.closest('.product-card');
      var promoPanel = card3.querySelector('.promo-panel');
      if (promoPanel) {
        var isOpen2 = promoPanel.classList.toggle('open');
        openPromoIds[String(card3.dataset.id)] = isOpen2;
        promoToggle.classList.toggle('active', isOpen2);
        promoToggle.setAttribute('aria-expanded', isOpen2 ? 'true' : 'false');
        triggerHaptic(10);
      }
      return;
    }
  }

  function switchActiveList(listId) {
    syncActiveList();
    var targetList = stateRef.priceLists.find(function(l) { return l.id === listId; });
    if (!targetList) return;
    stateRef.activeListId = targetList.id;
    stateRef.products = targetList.products;
    stateRef.priceTargetQty = targetList.targetQty || '';
    triggerHaptic(10);
    notifyChange();
    UiPrice.render();
  }

  function addNewList() {
    ensurePriceState();
    if (stateRef.priceLists.length >= MAX_LISTS) return;
    syncActiveList();

    var usedNums = {};
    stateRef.priceLists.forEach(function(l) {
      var m = /^Список (\d+)$/.exec(l.name);
      if (m) usedNums[m[1]] = true;
    });
    var nextNum = 1;
    while (usedNums[String(nextNum)]) nextNum++;

    var baseTs = Date.now();
    var newId = 'list-' + baseTs;
    var suffix = 1;
    while (stateRef.priceLists.some(function(l) { return l.id === newId; })) {
      newId = 'list-' + baseTs + '-' + suffix;
      suffix += 1;
    }
    var defaultUnit = stateRef.products.length > 0 ? stateRef.products[0].unit : 'kg';
    var newList = {
      id: newId,
      name: 'Список ' + nextNum,
      targetQty: '',
      products: createDefaultProducts(defaultUnit)
    };
    stateRef.priceLists.push(newList);
    stateRef.activeListId = newId;
    stateRef.products = newList.products;
    stateRef.priceTargetQty = '';
    triggerHaptic(15);
    notifyChange();
    UiPrice.render();
  }

  function removeList(listId) {
    ensurePriceState();
    if (stateRef.priceLists.length <= 1) return;
    stateRef.priceLists = stateRef.priceLists.filter(function(l) { return l.id !== listId; });
    if (stateRef.activeListId === listId) {
      var nextList = stateRef.priceLists[0];
      stateRef.activeListId = nextList.id;
      stateRef.products = nextList.products;
      stateRef.priceTargetQty = nextList.targetQty || '';
    }
    triggerHaptic([15, 30, 15]);
    notifyChange();
    UiPrice.render();
  }

  function togglePromoInput(card, promoType) {
    var promoValInput = card.querySelector('.input-promo-val');
    var promoValLabel = card.querySelector('.label-promo-val');
    if (!promoValInput || !promoValLabel) return;

    if (promoType === 'percent') {
      promoValLabel.textContent = 'Размер скидки (%)';
      promoValInput.classList.remove('is-hidden');
    } else if (promoType === 'card') {
      promoValLabel.textContent = 'Цена по карте (₽)';
      promoValInput.classList.remove('is-hidden');
    } else {
      promoValInput.classList.add('is-hidden');
      promoValLabel.textContent = '';
    }
  }

  function populateQtyPresets(stripEl, unitKey) {
    if (!stripEl) return;
    stripEl.textContent = '';
    var list = QTY_PRESETS_BY_UNIT[unitKey] || QTY_PRESETS_BY_UNIT['unit'];
    list.forEach(function(rawVal) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qty-preset-btn';
      btn.dataset.qtyPreset = rawVal;
      btn.textContent = rawVal.replace('.', ',');
      stripEl.appendChild(btn);
    });
  }

  function notifyChange() {
    if (typeof onStateChange === 'function') {
      onStateChange(stateRef);
    }
  }

  UiPrice.addProduct = function() {
    if (stateRef.products.length >= 30) return;
    var defaultUnit = stateRef.products.length > 0 ? stateRef.products[0].unit : 'kg';
    var newId = stateRef.products.reduce(function(max, p) {
      return Math.max(max, p.id || 0);
    }, Date.now()) + 1;
    var newProd = {
      id: newId,
      name: '',
      price: '',
      qty: '',
      unit: defaultUnit,
      packCount: 1,
      promoType: 'none',
      promoVal: ''
    };
    stateRef.products.push(newProd);
    triggerHaptic(20);
    syncActiveList();
    notifyChange();
    UiPrice.render();
  };

  UiPrice.clearAll = function() {
    triggerHaptic([20, 50, 20]);
    var defaultUnit = stateRef.products.length > 0 ? stateRef.products[0].unit : 'kg';
    stateRef.priceTargetQty = '';
    openPackIds = {};
    openPromoIds = {};
    stateRef.products = createDefaultProducts(defaultUnit);
    syncActiveList();
    notifyChange();
    UiPrice.render();
  };

  UiPrice.render = function() {
    if (!container) return;
    ensurePriceState();
    container.textContent = '';

    // Verdict Banner
    var verdictBanner = document.createElement('div');
    verdictBanner.className = 'verdict-banner';
    verdictBanner.id = 'priceVerdictBanner';
    verdictBanner.setAttribute('role', 'status');
    verdictBanner.setAttribute('aria-live', 'polite');
    var verdictTitle = document.createElement('div');
    verdictTitle.className = 'verdict-title';
    verdictBanner.appendChild(verdictTitle);
    var verdictDesc = document.createElement('div');
    verdictDesc.className = 'verdict-desc';
    verdictBanner.appendChild(verdictDesc);
    container.appendChild(verdictBanner);

    // Multi-list Bar (#priceListsBar, up to 5 slots)
    var listsBar = document.createElement('div');
    listsBar.id = 'priceListsBar';
    listsBar.className = 'price-lists-bar';
    listsBar.setAttribute('role', 'group');
    listsBar.setAttribute('aria-label', 'Списки сравнения цен');

    stateRef.priceLists.forEach(function(listItem) {
      var isActive = listItem.id === stateRef.activeListId;
      var chip = document.createElement('div');
      chip.className = 'price-list-chip' + (isActive ? ' active' : '');

      var tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = 'price-list-btn';
      tabBtn.dataset.listId = listItem.id;
      tabBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      tabBtn.textContent = listItem.name;
      chip.appendChild(tabBtn);

      if (stateRef.priceLists.length > 1) {
        var remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'price-list-del';
        remBtn.dataset.listId = listItem.id;
        remBtn.setAttribute('aria-label', 'Удалить ' + listItem.name);
        remBtn.textContent = '×';
        chip.appendChild(remBtn);
      }

      listsBar.appendChild(chip);
    });

    if (stateRef.priceLists.length < MAX_LISTS) {
      var addListBtn = document.createElement('button');
      addListBtn.type = 'button';
      addListBtn.id = 'priceListAddBtn';
      addListBtn.className = 'price-list-add';
      addListBtn.setAttribute('aria-label', 'Добавить новый список');
      addListBtn.textContent = '+';
      listsBar.appendChild(addListBtn);
    }

    container.appendChild(listsBar);

    // Top Action Toolbar: Sort + Scale + Share + Share Link
    var toolbar = document.createElement('div');
    toolbar.className = 'price-toolbar';

    var sortBtn = document.createElement('button');
    sortBtn.type = 'button';
    sortBtn.id = 'priceSortBtn';
    sortBtn.className = 'price-tool-btn' + (sortByBest ? ' active' : '');
    sortBtn.setAttribute('aria-pressed', sortByBest ? 'true' : 'false');
    setBtnContent(sortBtn, 'sort', sortByBest ? 'Выгоднее сверху' : 'По порядку', '', 13);
    sortBtn.addEventListener('click', function() {
      sortByBest = !sortByBest;
      sortBtn.classList.toggle('active', sortByBest);
      sortBtn.setAttribute('aria-pressed', sortByBest ? 'true' : 'false');
      setBtnContent(sortBtn, 'sort', sortByBest ? 'Выгоднее сверху' : 'По порядку', '', 13);
      triggerHaptic(10);
      applyCardSort(lastComparison);
    });
    toolbar.appendChild(sortBtn);

    var scaleBtn = document.createElement('button');
    scaleBtn.type = 'button';
    scaleBtn.id = 'priceScaleBtn';
    scaleBtn.className = 'price-tool-btn' + (stateRef.priceDisplayScale === 'per100' ? ' active' : '');
    scaleBtn.setAttribute('aria-pressed', stateRef.priceDisplayScale === 'per100' ? 'true' : 'false');
    setBtnContent(scaleBtn, 'scale', 'За 1 кг', '', 13);
    scaleBtn.addEventListener('click', function() {
      stateRef.priceDisplayScale = stateRef.priceDisplayScale === 'per100' ? 'base' : 'per100';
      triggerHaptic(10);
      notifyChange();
      UiPrice.recalculate();
    });
    toolbar.appendChild(scaleBtn);

    var shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.id = 'priceShareBtn';
    shareBtn.className = 'price-tool-btn price-tool-icon-btn';
    shareBtn.setAttribute('aria-label', 'Поделиться сравнением цен');
    shareBtn.title = 'Поделиться сравнением цен';
    setBtnContent(shareBtn, 'share', 'Поделиться', 'price-tool-label', 14);
    shareBtn.addEventListener('click', shareComparison);
    toolbar.appendChild(shareBtn);

    var shareLinkBtn = document.createElement('button');
    shareLinkBtn.type = 'button';
    shareLinkBtn.id = 'priceShareLinkBtn';
    shareLinkBtn.className = 'price-tool-btn price-tool-icon-btn';
    shareLinkBtn.setAttribute('aria-label', 'Скопировать ссылку на сравнение');
    shareLinkBtn.title = 'Скопировать ссылку на сравнение';
    setBtnContent(shareLinkBtn, 'link', 'Ссылка', 'price-tool-label', 14);
    shareLinkBtn.addEventListener('click', shareComparisonLink);
    toolbar.appendChild(shareLinkBtn);

    container.appendChild(toolbar);

    // Products List
    var list = document.createElement('div');
    list.className = 'products-list';
    list.id = 'productsListContainer';

    stateRef.products.forEach(function(p, idx) {
      var card = createProductCard(p, idx, stateRef.products.length);
      list.appendChild(card);
    });

    container.appendChild(list);

    // Target Volume Savings Card
    var targetBox = document.createElement('div');
    targetBox.className = 'bento-card price-target-card';
    targetBox.id = 'priceTargetCard';

    var targetRow = document.createElement('div');
    targetRow.className = 'price-target-row';

    var targetLabel = document.createElement('label');
    targetLabel.className = 'price-target-label';
    targetLabel.htmlFor = 'priceTargetQty';
    targetLabel.textContent = 'Сколько купить:';
    targetRow.appendChild(targetLabel);

    var targetControls = document.createElement('div');
    targetControls.className = 'price-target-controls';

    var targetInput = document.createElement('input');
    targetInput.type = 'text';
    targetInput.inputMode = 'decimal';
    targetInput.id = 'priceTargetQty';
    targetInput.className = 'app-input price-target-input';
    targetInput.maxLength = 20;
    targetInput.value = stateRef.priceTargetQty || '';
    targetInput.placeholder = 'Напр. 2';
    targetInput.setAttribute('aria-label', 'Целевой объём или количество');
    targetControls.appendChild(targetInput);

    var targetUnitDropdown = createUnitDropdown({
      listboxId: 'unit-listbox-target',
      selectId: 'priceTargetUnit',
      selectClassName: 'app-select price-target-unit',
      ariaLabel: 'Единица целевого объёма',
      initialUnit: targetUnitKey || 'kg'
    });
    targetControls.appendChild(targetUnitDropdown);

    targetRow.appendChild(targetControls);
    targetBox.appendChild(targetRow);

    var targetSavings = document.createElement('div');
    targetSavings.id = 'priceTargetSavings';
    targetSavings.className = 'price-target-savings is-hidden';
    targetSavings.setAttribute('role', 'status');
    targetSavings.setAttribute('aria-live', 'polite');
    targetBox.appendChild(targetSavings);

    container.appendChild(targetBox);

    // Buttons
    var actionsRow = document.createElement('div');
    actionsRow.className = 'action-btn-row';

    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn-secondary';
    addBtn.textContent = '+ Добавить товар';
    addBtn.addEventListener('click', UiPrice.addProduct);
    actionsRow.appendChild(addBtn);

    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn-clear';
    clearBtn.textContent = 'Очистить список';
    clearBtn.addEventListener('click', UiPrice.clearAll);
    actionsRow.appendChild(clearBtn);

    container.appendChild(actionsRow);

    UiPrice.recalculate();
  };

  function createProductCard(p, idx, totalCount) {
    var card = document.createElement('div');
    card.className = 'bento-card product-card';
    card.dataset.id = String(p.id);

    // Card Top: Name, Result & Delete
    var topRow = document.createElement('div');
    topRow.className = 'card-top';

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'item-name-input input-name';
    nameInput.maxLength = 60;
    nameInput.value = p.name || '';
    nameInput.placeholder = 'Товар ' + (idx + 1);
    nameInput.setAttribute('aria-label', 'Название товара ' + (idx + 1));
    topRow.appendChild(nameInput);

    // Card Result Row (inline in card-top)
    var resRow = document.createElement('div');
    resRow.className = 'card-result-row';

    var priceDisplay = document.createElement('div');
    priceDisplay.className = 'price-main-display';

    var priceNum = document.createElement('span');
    priceNum.className = 'price-num';
    priceNum.textContent = '—';
    priceDisplay.appendChild(priceNum);

    var unitTag = document.createElement('span');
    unitTag.className = 'price-unit-tag';
    unitTag.textContent = '';
    priceDisplay.appendChild(unitTag);

    resRow.appendChild(priceDisplay);

    var badgeContainer = document.createElement('div');
    badgeContainer.className = 'badge-container';
    resRow.appendChild(badgeContainer);

    topRow.appendChild(resRow);

    if (totalCount > 2) {
      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'delete-card-btn';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', 'Удалить товар ' + (idx + 1));
      topRow.appendChild(delBtn);
    }
    card.appendChild(topRow);

    // Main Input Grid: Price & Quantity with Unit Select
    var grid = document.createElement('div');
    grid.className = 'input-grid';

    var priceId = 'price-' + p.id;
    var qtyId = 'qty-' + p.id;
    var packId = 'pack-' + p.id;
    var promoId = 'promo-' + p.id;

    var cellPrice = document.createElement('div');
    cellPrice.className = 'input-cell';
    var labelPrice = document.createElement('label');
    labelPrice.htmlFor = priceId;
    labelPrice.textContent = 'ЦЕНА';
    cellPrice.appendChild(labelPrice);

    var priceWrapper = document.createElement('div');
    priceWrapper.className = 'input-with-addon has-addon';
    var inputPrice = document.createElement('input');
    inputPrice.id = priceId;
    inputPrice.type = 'text';
    inputPrice.inputMode = 'decimal';
    inputPrice.className = 'app-input input-price';
    inputPrice.maxLength = 20;
    inputPrice.value = p.price || '';
    inputPrice.placeholder = '0';
    priceWrapper.appendChild(inputPrice);

    var addonPrice = document.createElement('span');
    addonPrice.className = 'input-addon';
    addonPrice.textContent = '₽';
    priceWrapper.appendChild(addonPrice);
    cellPrice.appendChild(priceWrapper);
    grid.appendChild(cellPrice);

    // Quantity & Unit
    var cellQty = document.createElement('div');
    cellQty.className = 'input-cell';
    var labelQty = document.createElement('label');
    labelQty.htmlFor = qtyId;
    labelQty.textContent = 'ОБЪЁМ / ВЕС / КОЛ-ВО';
    cellQty.appendChild(labelQty);

    var qtyWrapper = document.createElement('div');
    qtyWrapper.className = 'qty-wrapper';

    var inputQty = document.createElement('input');
    inputQty.id = qtyId;
    inputQty.type = 'text';
    inputQty.inputMode = 'decimal';
    inputQty.className = 'app-input input-qty';
    inputQty.maxLength = 20;
    inputQty.value = p.qty || '';
    inputQty.placeholder = '0';
    qtyWrapper.appendChild(inputQty);

    var initialUnit = p.unit === 'pack' ? 'unit' : (p.unit || 'kg');
    var unitDropdown = createUnitDropdown({
      listboxId: 'unit-listbox-' + p.id,
      selectId: '',
      selectClassName: 'app-select select-unit',
      ariaLabel: 'Единица измерения',
      initialUnit: initialUnit
    });
    qtyWrapper.appendChild(unitDropdown);
    cellQty.appendChild(qtyWrapper);
    grid.appendChild(cellQty);

    card.appendChild(grid);

    // Quick Qty Presets Strip
    var qtyPresets = document.createElement('div');
    qtyPresets.className = 'qty-presets';
    qtyPresets.setAttribute('aria-label', 'Быстрый выбор количества');
    populateQtyPresets(qtyPresets, p.unit);
    card.appendChild(qtyPresets);

    // Option Pills (Multipack, Promo with Vector SVG Icons)
    var optionsStrip = document.createElement('div');
    optionsStrip.className = 'options-strip';

    var packPanelId = 'pack-panel-' + p.id;
    var promoPanelId = 'promo-panel-' + p.id;
    var idKey = String(p.id);
    var isPackOpen = p.packCount > 1 || !!openPackIds[idKey];
    var isPromoOpen = p.promoType !== 'none' || !!openPromoIds[idKey];

    var btnPack = document.createElement('button');
    btnPack.type = 'button';
    btnPack.className = 'pill-toggle toggle-pack' + (isPackOpen ? ' active' : '');
    btnPack.setAttribute('aria-expanded', isPackOpen ? 'true' : 'false');
    btnPack.setAttribute('aria-controls', packPanelId);
    btnPack.appendChild(createSvgIcon([
      { tag: 'path', attrs: { d: 'm7.5 4.27 9 5.15' } },
      { tag: 'path', attrs: { d: 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z' } },
      { tag: 'path', attrs: { d: 'm3.3 7 8.7 5 8.7-5' } },
      { tag: 'path', attrs: { d: 'M12 22V12' } }
    ]));
    var packPillLabel = document.createElement('span');
    packPillLabel.className = 'pack-pill-label';
    packPillLabel.textContent = 'Упаковка (' + (p.packCount || 1) + ' шт)';
    btnPack.appendChild(packPillLabel);
    optionsStrip.appendChild(btnPack);

    var btnPromo = document.createElement('button');
    btnPromo.type = 'button';
    btnPromo.className = 'pill-toggle toggle-promo' + (isPromoOpen ? ' active' : '');
    btnPromo.setAttribute('aria-expanded', isPromoOpen ? 'true' : 'false');
    btnPromo.setAttribute('aria-controls', promoPanelId);
    btnPromo.appendChild(createSvgIcon([
      { tag: 'path', attrs: { d: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z' } },
      { tag: 'circle', attrs: { cx: '7', cy: '7', r: '1.5' } }
    ]));
    var promoPillLabel = document.createElement('span');
    promoPillLabel.textContent = 'Скидка/акция';
    btnPromo.appendChild(promoPillLabel);
    optionsStrip.appendChild(btnPromo);

    card.appendChild(optionsStrip);

    // Multipack Sub-panel
    var packPanel = document.createElement('div');
    packPanel.id = packPanelId;
    packPanel.className = 'sub-panel multipack-panel' + (isPackOpen ? ' open' : '');
    var packLabel = document.createElement('label');
    packLabel.htmlFor = packId;
    packLabel.textContent = 'Количество упаковок / штук в наборе:';
    packPanel.appendChild(packLabel);

    var packInput = document.createElement('input');
    packInput.id = packId;
    packInput.type = 'number';
    packInput.min = '1';
    packInput.max = '100';
    packInput.className = 'app-input input-pack-count';
    packInput.value = p.packCount || 1;
    packPanel.appendChild(packInput);
    card.appendChild(packPanel);

    // Promo Sub-panel
    var promoPanel = document.createElement('div');
    promoPanel.id = promoPanelId;
    promoPanel.className = 'sub-panel promo-panel' + (isPromoOpen ? ' open' : '');

    var promoSelect = document.createElement('select');
    promoSelect.className = 'app-select select-promo';
    promoSelect.setAttribute('aria-label', 'Тип скидки или акции');
    PROMO_OPTIONS.forEach(function(opt) {
      var optEl = document.createElement('option');
      optEl.value = opt.key;
      optEl.textContent = opt.label;
      if (opt.key === p.promoType) optEl.selected = true;
      promoSelect.appendChild(optEl);
    });
    promoPanel.appendChild(promoSelect);

    var promoValLabel = document.createElement('label');
    promoValLabel.className = 'label-promo-val';
    promoValLabel.htmlFor = promoId;
    promoValLabel.textContent = '';
    promoPanel.appendChild(promoValLabel);

    var promoValInput = document.createElement('input');
    promoValInput.id = promoId;
    promoValInput.type = 'text';
    promoValInput.inputMode = 'decimal';
    promoValInput.className = 'app-input input-promo-val';
    promoValInput.maxLength = 20;
    promoValInput.value = p.promoVal || '';
    promoValInput.placeholder = '0';
    promoPanel.appendChild(promoValInput);

    var promoWarn = document.createElement('div');
    promoWarn.className = 'promo-warning-hint is-hidden';
    promoWarn.setAttribute('role', 'status');
    promoPanel.appendChild(promoWarn);

    card.appendChild(promoPanel);
    togglePromoInput(card, p.promoType);

    return card;
  }

  function parseNumericOrExpr(val) {
    if (!window.CalcCore) return NaN;
    var n = window.CalcCore.parseNum(val);
    if (!isNaN(n)) return n;
    if (typeof window.CalcCore.evalSimpleExpr === 'function') {
      return window.CalcCore.evalSimpleExpr(val);
    }
    return NaN;
  }

  function updatePromoWarning(card, prod) {
    var warnEl = card.querySelector('.promo-warning-hint');
    if (!warnEl || !window.CalcCore) return;

    var msg = '';
    if (prod.promoType === 'percent' && prod.promoVal !== '') {
      var disc = parseNumericOrExpr(prod.promoVal);
      if (!isNaN(disc) && disc > 100) {
        msg = 'Скидка больше 100% — цена приравнена к 0 ₽';
      } else if (!isNaN(disc) && disc < 0) {
        msg = 'Отрицательная скидка не применяется';
      }
    } else if (prod.promoType === 'card' && prod.promoVal !== '') {
      var cardP = parseNumericOrExpr(prod.promoVal);
      var baseP = prod.price !== '' ? parseNumericOrExpr(prod.price) : NaN;
      if (!isNaN(cardP) && cardP <= 0) {
        msg = 'Цена по карте должна быть больше 0 ₽';
      } else if (!isNaN(baseP) && !isNaN(cardP) && baseP > 0 && cardP > baseP) {
        msg = 'Цена по карте выше обычной цены товара';
      }
    }

    if (msg) {
      warnEl.textContent = msg;
      warnEl.classList.remove('is-hidden');
    } else {
      warnEl.textContent = '';
      warnEl.classList.add('is-hidden');
    }
  }

  function applyCardSort(comparison) {
    var list = document.getElementById('productsListContainer');
    if (!list) return;

    var cardsById = {};
    list.querySelectorAll('.product-card').forEach(function(el) {
      cardsById[el.dataset.id] = el;
    });

    var ordered = stateRef.products.map(function(p, idx) {
      var itemRes = comparison && comparison.items ? comparison.items[idx] : null;
      return {
        id: String(p.id),
        origIdx: idx,
        valid: !!(itemRes && itemRes.valid),
        unitPrice: (itemRes && itemRes.valid) ? itemRes.unitPrice : Infinity
      };
    });

    if (sortByBest) {
      ordered.sort(function(a, b) {
        if (a.valid && !b.valid) return -1;
        if (!a.valid && b.valid) return 1;
        if (a.valid && b.valid && a.unitPrice !== b.unitPrice) {
          return a.unitPrice - b.unitPrice;
        }
        return a.origIdx - b.origIdx;
      });
    }

    ordered.forEach(function(entry) {
      var card = cardsById[entry.id];
      if (card) list.appendChild(card);
    });
  }

  function updateScaleButton(comparison) {
    var scaleBtn = document.getElementById('priceScaleBtn');
    if (!scaleBtn || !window.CalcCore) return;

    var unitType = '';
    if (comparison && !comparison.hasIncompatibleUnits && comparison.items) {
      for (var i = 0; i < comparison.items.length; i++) {
        if (comparison.items[i] && comparison.items[i].valid) {
          unitType = comparison.items[i].unitType;
          break;
        }
      }
    }
    if (!unitType && (!comparison || !comparison.hasIncompatibleUnits) && stateRef.products.length > 0) {
      var firstMeta = window.CalcCore.UNITS[stateRef.products[0].unit];
      if (firstMeta) unitType = firstMeta.type;
    }

    if (unitType !== 'weight' && unitType !== 'volume') {
      scaleBtn.classList.add('is-hidden');
      scaleBtn.hidden = true;
      return;
    }

    scaleBtn.hidden = false;
    scaleBtn.classList.remove('is-hidden');
    var isPer100 = stateRef.priceDisplayScale === 'per100';
    scaleBtn.classList.toggle('active', isPer100);
    scaleBtn.setAttribute('aria-pressed', isPer100 ? 'true' : 'false');
    if (unitType === 'weight') {
      setBtnContent(scaleBtn, 'scale', isPer100 ? 'За 100 г' : 'За 1 кг', '', 13);
    } else {
      setBtnContent(scaleBtn, 'scale', isPer100 ? 'За 100 мл' : 'За 1 л', '', 13);
    }
  }

  function getScaledDisplay(unitPrice, unitType, defaultDisplayUnit) {
    var isPer100 = stateRef.priceDisplayScale === 'per100' && (unitType === 'weight' || unitType === 'volume');
    if (!isPer100) {
      return { price: unitPrice, unit: defaultDisplayUnit, factor: 1 };
    }
    return {
      price: unitPrice / 10,
      unit: unitType === 'weight' ? '₽/100 г' : '₽/100 мл',
      factor: 0.1
    };
  }

  function updateTargetSavings(comparison, alignTargetUnit) {
    var outEl = document.getElementById('priceTargetSavings');
    var unitSelect = document.getElementById('priceTargetUnit');
    if (!outEl || !window.CalcCore) return;

    if (alignTargetUnit && unitSelect && comparison && !comparison.hasIncompatibleUnits && comparison.bestDealIdxs && comparison.bestDealIdxs.length > 0) {
      var bestItem = comparison.items[comparison.bestDealIdxs[0]];
      if (bestItem && bestItem.valid) {
        var curMeta = window.CalcCore.UNITS[targetUnitKey];
        if (!curMeta || curMeta.type !== bestItem.unitType) {
          targetUnitKey = bestItem.baseUnit;
        }
        if (unitSelect.value !== targetUnitKey) {
          unitSelect.value = targetUnitKey;
        }
        syncUnitDropdownUI(unitSelect.closest('.unit-dropdown'), targetUnitKey);
      }
    }

    var qtyStr = stateRef.priceTargetQty || '';
    if (!qtyStr.trim()) {
      outEl.textContent = '';
      outEl.classList.add('is-hidden');
      return;
    }

    var res = window.CalcCore.calcTargetSavings(comparison, qtyStr, targetUnitKey || (unitSelect ? unitSelect.value : ''));
    outEl.classList.remove('is-hidden');

    if (!res.valid) {
      outEl.textContent = res.reason;
      outEl.classList.add('warning');
      return;
    }

    outEl.classList.remove('warning');
    var qtyText = window.CalcCore.formatNum(res.targetQty, 3);
    var totalText = window.CalcCore.formatNum(res.bestTotal, 2);
    var savingText = window.CalcCore.formatNum(res.savingTotal, 2);
    var cleanTitle = res.bestTitle.replace(/^«|»$/g, '');

    if (res.isTie || res.savingTotal === 0) {
      outEl.textContent = qtyText + ' ' + res.unitLabel + ': стоимость ' + totalText + ' ₽ (цены равны)';
    } else if (comparison && comparison.validCount > 2 && res.savingVsSecond > 0 && res.savingVsSecond !== res.savingTotal) {
      var savingSecondText = window.CalcCore.formatNum(res.savingVsSecond, 2);
      outEl.textContent = qtyText + ' ' + res.unitLabel + ' («' + cleanTitle + '»): ' + totalText + ' ₽ · экономия до ' + savingText + ' ₽ (от ' + savingSecondText + ' ₽ против 2-го места)';
    } else {
      outEl.textContent = qtyText + ' ' + res.unitLabel + ' («' + cleanTitle + '»): ' + totalText + ' ₽ · экономия ' + savingText + ' ₽';
    }
  }

  function shareComparison() {
    if (!window.CalcCore) return;
    triggerHaptic(15);

    var comparison = lastComparison || window.CalcCore.compareProducts(stateRef.products);
    var lines = ['Сравнение цен в Calc+:'];
    var validLines = 0;

    stateRef.products.forEach(function(prod, idx) {
      var res = comparison.items[idx];
      if (!res || !res.valid) return;
      validLines++;
      var name = prod.name ? prod.name : ('Товар ' + (idx + 1));
      var mark = res.isBest && comparison.validCount > 1 ? ' ✓' : '';
      var scaled = getScaledDisplay(res.unitPrice, res.unitType, res.displayUnit);
      lines.push('• ' + name + ': ' + window.CalcCore.formatNum(scaled.price, 2) + ' ' + scaled.unit + mark);
    });

    if (!validLines) {
      showToast('Заполните хотя бы один товар, чтобы поделиться');
      return;
    }

    var banner = document.getElementById('priceVerdictBanner');
    var bannerTitle = banner ? banner.querySelector('.verdict-title') : null;
    if (banner && banner.classList.contains('visible') && bannerTitle && bannerTitle.textContent) {
      lines.push(bannerTitle.textContent);
    }

    shareOrCopy('Calc+ — Сравнение цен', lines.join('\n'), 'Сравнение скопировано для отправки');
  }

  function shareComparisonLink() {
    triggerHaptic(15);
    if (!root.AppUtils || typeof root.AppUtils.encodeSharePayload !== 'function') {
      showToast('Функция ссылки недоступна');
      return;
    }

    var activeList = stateRef.priceLists.find(function(l) { return l.id === stateRef.activeListId; });
    var compactItems = stateRef.products.map(function(p) {
      var item = {
        n: p.name || '',
        p: p.price || '',
        q: p.qty || '',
        u: p.unit || 'kg'
      };
      if (p.packCount && p.packCount > 1) item.k = p.packCount;
      if (p.promoType && p.promoType !== 'none') item.t = p.promoType;
      if (p.promoVal) item.v = p.promoVal;
      return item;
    });

    var payload = {
      v: 1,
      name: activeList ? activeList.name : 'Список 1',
      targetQty: stateRef.priceTargetQty || '',
      items: compactItems
    };

    var encoded = root.AppUtils.encodeSharePayload(payload);
    if (!encoded) {
      showToast('Список слишком велик для ссылки (лимит 1500 символов)');
      return;
    }

    var baseUrl;
    if (window.location && window.location.origin && window.location.origin !== 'null') {
      baseUrl = window.location.origin + window.location.pathname;
    } else {
      baseUrl = String(window.location ? window.location.href : '').split('#')[0];
    }

    var shareUrl = baseUrl + '#price?d=' + encoded;
    shareOrCopy('Calc+ — Ссылка на сравнение', shareUrl, 'Ссылка на сравнение скопирована');
  }

  UiPrice.recalculate = function() {
    if (!container || !window.CalcCore) return;

    var comparison = window.CalcCore.compareProducts(stateRef.products);
    lastComparison = comparison;
    var banner = document.getElementById('priceVerdictBanner');

    updateScaleButton(comparison);

    var cardById = {};
    container.querySelectorAll('.product-card').forEach(function(el) {
      cardById[el.dataset.id] = el;
    });

    comparison.items.forEach(function(itemRes, idx) {
      var prod = stateRef.products[idx];
      var card = cardById[String(prod.id)];
      if (!card) return;

      updatePromoWarning(card, prod);

      var priceNum = card.querySelector('.price-num');
      var unitTag = card.querySelector('.price-unit-tag');
      var badgeBox = card.querySelector('.badge-container');

      card.classList.remove('best-deal');
      badgeBox.textContent = '';

      if (itemRes.valid) {
        var scaled = getScaledDisplay(itemRes.unitPrice, itemRes.unitType, itemRes.displayUnit);
        priceNum.textContent = window.CalcCore.formatNum(scaled.price, 2);
        unitTag.textContent = scaled.unit;

        if (itemRes.isBest && comparison.validCount > 1) {
          card.classList.add('best-deal');
          var bestBadge = document.createElement('span');
          bestBadge.className = 'badge-best';
          if (root.AppUtils && typeof root.AppUtils.createIcon === 'function') {
            bestBadge.appendChild(root.AppUtils.createIcon('check', 12));
          }
          var bestTxt = document.createElement('span');
          bestTxt.textContent = 'Выгодно';
          bestBadge.appendChild(bestTxt);
          badgeBox.appendChild(bestBadge);
        } else if (!itemRes.isBest && !comparison.hasIncompatibleUnits) {
          if (itemRes.diffPercent !== null && itemRes.diffPercent > 0) {
            var worseBadge = document.createElement('div');
            worseBadge.className = 'badge-worse';
            worseBadge.textContent = '+' + window.CalcCore.formatNum(itemRes.diffPercent, 1) + '%';
            badgeBox.appendChild(worseBadge);
          }

          if (itemRes.savingPerBase > 0) {
            var savingVal = scaled.factor < 1
              ? window.CalcCore.roundHalfUp((itemRes.unitPrice - comparison.minUnitPrice) * scaled.factor, 2)
              : itemRes.savingPerBase;
            var savingHint = document.createElement('div');
            savingHint.className = 'savings-hint';
            savingHint.textContent = 'дороже на ' + window.CalcCore.formatNum(savingVal, 2) + ' ₽';
            badgeBox.appendChild(savingHint);
          }
        }
      } else {
        priceNum.textContent = '—';
        unitTag.textContent = '';
      }
    });

    // Update summary verdict banner
    if (banner) {
      var titleEl = banner.querySelector('.verdict-title');
      var descEl = banner.querySelector('.verdict-desc');

      if (comparison.hasIncompatibleUnits) {
        banner.className = 'verdict-banner visible warning';
        setVerdictTitle(titleEl, 'alert', 'Несовместимые единицы измерения');
        descEl.textContent = 'Некоторые товары указаны в весе (кг/г), а другие — в объёме (л/мл) или штуках. Приведите единицы к одной категории для точного расчёта.';
      } else if (comparison.validCount > 1) {
        banner.className = 'verdict-banner visible';
        if (comparison.isExactTie) {
          var firstTieRes = comparison.items[comparison.bestDealIdxs[0]];
          var tieScaled = firstTieRes
            ? getScaledDisplay(comparison.minUnitPrice, firstTieRes.unitType, firstTieRes.displayUnit)
            : { price: comparison.minUnitPrice, unit: '₽' };
          setVerdictTitle(titleEl, 'equal', 'Одинаково выгодно!');
          descEl.textContent = 'Все заполненные товары имеют одинаковую удельную стоимость (' + window.CalcCore.formatNum(tieScaled.price, 2) + ' ' + tieScaled.unit + '). Выбирайте по вкусу!';
        } else if (comparison.bestDealIdxs.length > 1) {
          var tiedNames = comparison.bestDealIdxs.map(function(i) {
            var p = stateRef.products[i];
            return p.name ? '«' + p.name + '»' : 'Товар ' + (i + 1);
          }).join(', ');
          var firstBestRes = comparison.items[comparison.bestDealIdxs[0]];
          var bestTieScaled = getScaledDisplay(firstBestRes.unitPrice, firstBestRes.unitType, firstBestRes.displayUnit);
          setVerdictTitle(titleEl, 'trophy', 'Одинаково выгодны: ' + tiedNames);
          descEl.textContent = 'Минимальная цена: ' + window.CalcCore.formatNum(bestTieScaled.price, 2) + ' ' + bestTieScaled.unit + '. Выбирайте любой из них!';
        } else if (comparison.bestDealIdxs.length > 0) {
          var bestIdx = comparison.bestDealIdxs[0];
          var bestProd = stateRef.products[bestIdx];
          var bestTitle = bestProd.name ? '«' + bestProd.name + '»' : 'Товар ' + (bestIdx + 1);
          setVerdictTitle(titleEl, 'trophy', bestTitle + ' — самый выгодный выбор');

          var bestRes = comparison.items[bestIdx];
          var bestScaled = getScaledDisplay(bestRes.unitPrice, bestRes.unitType, bestRes.displayUnit);
          descEl.textContent = 'Цена: ' + window.CalcCore.formatNum(bestScaled.price, 2) + ' ' + bestScaled.unit + '. Позволяет существенно сэкономить при регулярных покупках.';
        }
      } else {
        banner.className = 'verdict-banner';
      }
    }

    updateTargetSavings(comparison, true);

    if (sortByBest) {
      var listEl = document.getElementById('productsListContainer');
      if (listEl && !listEl.contains(document.activeElement)) {
        applyCardSort(comparison);
      }
    }
  };

  root.UiPrice = UiPrice;

})(typeof window !== 'undefined' ? window : this);
