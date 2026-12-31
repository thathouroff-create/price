/**
 * Storage & State Manager for Price & Percent Calculator (Calc+ v2.6.0)
 * Enforces namespacing, schema validation, multi-list support, legacy v1 migration, and quota protection.
 */
(function(root) {
  'use strict';

  var STORAGE_KEY = 'price.v2.state';
  var HISTORY_KEY = 'price.v2.history';
  var MAX_ITEMS = 30;
  var MAX_LISTS = 5;
  var MAX_LIST_NAME_LEN = 30;
  var MAX_NAME_LEN = 60;
  var MAX_HISTORY = 10;
  var MAX_RECENT_OPS = 3;
  var VALID_OPS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  var VALID_NDS_RATES = [22, 20, 10, 7, 5];
  var VALID_COMP_MODES = ['monthly', 'yearly', 'simple'];
  var VALID_FONT_SCALES = ['sm', 'md', 'lg'];
  var VALID_DISPLAY_SCALES = ['base', 'per100'];

  function createDefaultProducts(unit) {
    var u = unit || 'kg';
    return [
      { id: 1, name: '', price: '', qty: '', unit: u, packCount: 1, promoType: 'none', promoVal: '' },
      { id: 2, name: '', price: '', qty: '', unit: u, packCount: 1, promoType: 'none', promoVal: '' }
    ];
  }

  function cloneDefaultState() {
    var defaultProducts = createDefaultProducts('kg');
    return {
      version: 2,
      tab: 'price',
      theme: 'dark',
      fontScale: 'md',
      priceDisplayScale: 'base',
      activeListId: 'list-1',
      priceTargetQty: '',
      products: defaultProducts.map(function(p) {
        return {
          id: p.id,
          name: p.name,
          price: p.price,
          qty: p.qty,
          unit: p.unit,
          packCount: p.packCount,
          promoType: p.promoType,
          promoVal: p.promoVal
        };
      }),
      priceLists: [
        {
          id: 'list-1',
          name: 'Список 1',
          targetQty: '',
          products: defaultProducts.map(function(p) {
            return {
              id: p.id,
              name: p.name,
              price: p.price,
              qty: p.qty,
              unit: p.unit,
              packCount: p.packCount,
              promoType: p.promoType,
              promoVal: p.promoVal
            };
          })
        }
      ],
      percent: {
        op: '1',
        v1: '',
        v2: '',
        round: 2,
        ndsMode: 1,
        ndsRate: 22,
        months: 12,
        compMode: 'monthly',
        monthlyAdd: '',
        recentOps: []
      }
    };
  }

  function sanitizeNdsRate(val, fallback) {
    var num = typeof val === 'number' ? val : parseInt(val, 10);
    if (VALID_NDS_RATES.indexOf(num) !== -1) return num;
    return typeof fallback === 'number' ? fallback : 22;
  }

  function sanitizeCompMode(val) {
    return VALID_COMP_MODES.indexOf(val) !== -1 ? val : 'monthly';
  }

  function sanitizeFontScale(val) {
    return VALID_FONT_SCALES.indexOf(val) !== -1 ? val : 'md';
  }

  function sanitizeDisplayScale(val) {
    return VALID_DISPLAY_SCALES.indexOf(val) !== -1 ? val : 'base';
  }

  function sanitizeRecentOps(list) {
    if (!Array.isArray(list)) return [];
    var result = [];
    for (var i = 0; i < list.length && result.length < MAX_RECENT_OPS; i++) {
      var opStr = String(list[i] || '');
      if (VALID_OPS.indexOf(opStr) !== -1 && result.indexOf(opStr) === -1) {
        result.push(opStr);
      }
    }
    return result;
  }

  function sanitizeProducts(rawList) {
    if (!Array.isArray(rawList)) return createDefaultProducts('kg');

    var usedIds = new Set();
    var fallbackSeq = 1;
    var validProds = rawList
      .filter(function(p) { return p && typeof p === 'object' && !Array.isArray(p); })
      .slice(0, MAX_ITEMS)
      .map(function(p, i) {
        var pack = parseInt(p.packCount, 10);
        var candidateId = Number.isSafeInteger(p.id) && p.id > 0 ? p.id : (Date.now() + i);
        while (usedIds.has(candidateId)) {
          candidateId = Date.now() + i + fallbackSeq;
          fallbackSeq += 1;
        }
        usedIds.add(candidateId);

        var rawUnit = ['g', 'kg', 'ml', 'l', 'unit', 'pack'].indexOf(p.unit) !== -1 ? p.unit : 'kg';
        if (rawUnit === 'pack') rawUnit = 'unit';

        return {
          id: candidateId,
          name: typeof p.name === 'string' ? p.name.trim().slice(0, MAX_NAME_LEN) : '',
          price: typeof p.price === 'string' || typeof p.price === 'number' ? String(p.price).slice(0, 20) : '',
          qty: typeof p.qty === 'string' || typeof p.qty === 'number' ? String(p.qty).slice(0, 20) : '',
          unit: rawUnit,
          packCount: isNaN(pack) ? 1 : Math.max(1, Math.min(100, pack)),
          promoType: ['none', 'percent', 'card', 'two_for_one', 'three_for_two'].indexOf(p.promoType) !== -1 ? p.promoType : 'none',
          promoVal: typeof p.promoVal === 'string' || typeof p.promoVal === 'number' ? String(p.promoVal).slice(0, 20) : ''
        };
      });

    if (validProds.length < 2) {
      return createDefaultProducts('kg');
    }
    return validProds;
  }

  function sanitizeHistoryEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    var opStr = String(entry.op || '');
    if (VALID_OPS.indexOf(opStr) === -1) return null;
    var display = typeof entry.display === 'string' ? entry.display.slice(0, 60) : '';
    var formula = typeof entry.formula === 'string' ? entry.formula.slice(0, 180) : '';
    if (!display && !formula) return null;
    var clean = {
      op: opStr,
      display: display,
      formula: formula,
      v1: typeof entry.v1 === 'string' || typeof entry.v1 === 'number' ? String(entry.v1).slice(0, 20) : '',
      v2: typeof entry.v2 === 'string' || typeof entry.v2 === 'number' ? String(entry.v2).slice(0, 20) : '',
      timestamp: typeof entry.timestamp === 'number' && isFinite(entry.timestamp) ? entry.timestamp : 0
    };
    if (opStr === '9') {
      clean.ndsMode = entry.ndsMode === 2 ? 2 : 1;
      clean.ndsRate = sanitizeNdsRate(entry.ndsRate, 22);
    }
    if (opStr === '11') {
      var parsedM = parseInt(entry.months, 10);
      clean.months = isNaN(parsedM) ? 12 : Math.max(1, Math.min(600, parsedM));
      clean.compMode = sanitizeCompMode(entry.compMode);
      clean.monthlyAdd = (typeof entry.monthlyAdd === 'string' || typeof entry.monthlyAdd === 'number')
        ? String(entry.monthlyAdd).slice(0, 20)
        : '';
    }
    return clean;
  }

  var StorageManager = {};

  /**
   * Safe JSON parse with fallback
   */
  function safeJsonParse(str, fallback) {
    if (!str) return fallback;
    try {
      var parsed = JSON.parse(str);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (e) {
      console.warn('[Storage] JSON parse error, using fallback', e);
      return fallback;
    }
  }

  /**
   * Migrates legacy v1 localStorage keys if present.
   * Only removes legacy v1 keys if saveState succeeds.
   */
  function migrateFromV1() {
    try {
      var legacyTab = localStorage.getItem('activeTab');
      var legacyMode = localStorage.getItem('priceMode') || 'unit';
      var legacyProductsStr = localStorage.getItem('priceProducts');

      var legacyUnitMap = {
        'kg': 'kg',
        'liter': 'l',
        'unit': 'unit'
      };
      var targetUnit = legacyUnitMap[legacyMode] || 'unit';

      var products = [];
      if (legacyProductsStr) {
        var rawList = safeJsonParse(legacyProductsStr, []);
        if (Array.isArray(rawList)) {
          products = rawList
            .filter(function(item) { return item && typeof item === 'object' && !Array.isArray(item); })
            .map(function(item, idx) {
              return {
                id: Number.isSafeInteger(item.id) ? item.id : Date.now() + idx,
                name: typeof item.name === 'string' ? item.name.slice(0, MAX_NAME_LEN) : '',
                price: item.p !== undefined ? String(item.p).slice(0, 20) : '',
                qty: item.q !== undefined ? String(item.q).slice(0, 20) : '',
                unit: targetUnit,
                packCount: 1,
                promoType: 'none',
                promoVal: ''
              };
            });
        }
      }

      if (products.length < 2) {
        products = createDefaultProducts(targetUnit);
      }

      var sanitizedProds = sanitizeProducts(products);
      var defaults = cloneDefaultState();
      var migrated = {
        version: 2,
        tab: legacyTab === 'percent' ? 'percent' : 'price',
        theme: 'dark',
        fontScale: 'md',
        priceDisplayScale: 'base',
        activeListId: 'list-1',
        priceTargetQty: '',
        products: sanitizedProds,
        priceLists: [
          {
            id: 'list-1',
            name: 'Список 1',
            targetQty: '',
            products: sanitizedProds.map(function(p) {
              return {
                id: p.id,
                name: p.name,
                price: p.price,
                qty: p.qty,
                unit: p.unit,
                packCount: p.packCount,
                promoType: p.promoType,
                promoVal: p.promoVal
              };
            })
          }
        ],
        percent: defaults.percent
      };

      if (StorageManager.saveState(migrated)) {
        try {
          localStorage.removeItem('activeTab');
          localStorage.removeItem('priceMode');
          localStorage.removeItem('priceProducts');
        } catch (cleanupErr) {}
      }
      return migrated;
    } catch (e) {
      console.warn('[Storage] Migration failed', e);
      return cloneDefaultState();
    }
  }

  /**
   * Validates & sanitizes incoming state object
   */
  function validateState(state) {
    if (!state || typeof state !== 'object') return cloneDefaultState();

    var validTab = state.tab === 'percent' ? 'percent' : 'price';
    var validTheme = ['dark', 'light', 'indigo', 'auto'].indexOf(state.theme) !== -1 ? state.theme : 'dark';
    var validFontScale = sanitizeFontScale(state.fontScale);
    var validDisplayScale = sanitizeDisplayScale(state.priceDisplayScale);
    var validTargetQty = (typeof state.priceTargetQty === 'string' || typeof state.priceTargetQty === 'number')
      ? String(state.priceTargetQty).slice(0, 20)
      : '';

    var priceLists = [];
    var activeListId = 'list-1';

    if (Array.isArray(state.priceLists) && state.priceLists.length > 0) {
      var usedListIds = new Set();
      var seq = 1;
      for (var i = 0; i < state.priceLists.length && priceLists.length < MAX_LISTS; i++) {
        var rawList = state.priceLists[i];
        if (!rawList || typeof rawList !== 'object' || Array.isArray(rawList)) continue;
        var listId = (typeof rawList.id === 'string' && rawList.id.trim())
          ? rawList.id.trim().slice(0, 24)
          : ('list-' + (priceLists.length + 1));
        while (usedListIds.has(listId)) {
          listId = 'list-' + (priceLists.length + 1 + seq);
          seq += 1;
        }
        usedListIds.add(listId);

        var listName = (typeof rawList.name === 'string' && rawList.name.trim())
          ? rawList.name.trim().slice(0, MAX_LIST_NAME_LEN)
          : ('Список ' + (priceLists.length + 1));
        var listTargetQty = (typeof rawList.targetQty === 'string' || typeof rawList.targetQty === 'number')
          ? String(rawList.targetQty).slice(0, 20)
          : '';
        var listProds = sanitizeProducts(rawList.products);

        priceLists.push({
          id: listId,
          name: listName,
          targetQty: listTargetQty,
          products: listProds
        });
      }
    }

    if (priceLists.length === 0) {
      var legacyProds = sanitizeProducts(state.products);
      priceLists = [
        {
          id: 'list-1',
          name: 'Список 1',
          targetQty: validTargetQty,
          products: legacyProds
        }
      ];
      activeListId = 'list-1';
    } else {
      var requestedActive = typeof state.activeListId === 'string' ? state.activeListId.trim() : '';
      var matched = priceLists.find(function(l) { return l.id === requestedActive; });
      activeListId = matched ? matched.id : priceLists[0].id;
    }

    var activeList = priceLists.find(function(l) { return l.id === activeListId; }) || priceLists[0];
    var syncedProds = activeList.products.map(function(p) {
      return {
        id: p.id,
        name: p.name,
        price: p.price,
        qty: p.qty,
        unit: p.unit,
        packCount: p.packCount,
        promoType: p.promoType,
        promoVal: p.promoVal
      };
    });

    var rawPct = (state.percent && typeof state.percent === 'object') ? state.percent : {};
    var rawOp = String(rawPct.op || '1');
    var parsedRound = parseInt(rawPct.round, 10);
    var parsedMonths = parseInt(rawPct.months, 10);
    var validPct = {
      op: VALID_OPS.indexOf(rawOp) !== -1 ? rawOp : '1',
      v1: typeof rawPct.v1 === 'string' ? rawPct.v1.slice(0, 20) : '',
      v2: typeof rawPct.v2 === 'string' ? rawPct.v2.slice(0, 20) : '',
      round: isNaN(parsedRound) ? 2 : Math.max(0, Math.min(4, parsedRound)),
      ndsMode: rawPct.ndsMode === 2 ? 2 : 1,
      ndsRate: sanitizeNdsRate(rawPct.ndsRate, 22),
      months: isNaN(parsedMonths) ? 12 : Math.max(1, Math.min(600, parsedMonths)),
      compMode: sanitizeCompMode(rawPct.compMode),
      monthlyAdd: (typeof rawPct.monthlyAdd === 'string' || typeof rawPct.monthlyAdd === 'number')
        ? String(rawPct.monthlyAdd).slice(0, 20)
        : '',
      recentOps: sanitizeRecentOps(rawPct.recentOps)
    };

    return {
      version: 2,
      tab: validTab,
      theme: validTheme,
      fontScale: validFontScale,
      priceDisplayScale: validDisplayScale,
      activeListId: activeListId,
      priceTargetQty: activeList.targetQty,
      products: syncedProds,
      priceLists: priceLists,
      percent: validPct
    };
  }

  /**
   * Loads state from storage
   */
  StorageManager.loadState = function() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        var hasV1 = localStorage.getItem('activeTab') !== null ||
          localStorage.getItem('priceMode') !== null ||
          localStorage.getItem('priceProducts') !== null;
        return hasV1 ? migrateFromV1() : cloneDefaultState();
      }
      var parsed = safeJsonParse(raw, null);
      if (!parsed) return cloneDefaultState();
      return validateState(parsed);
    } catch (e) {
      console.error('[Storage] Error loading state', e);
      return cloneDefaultState();
    }
  };

  /**
   * Saves state to storage with quota error protection
   */
  StorageManager.saveState = function(state) {
    var validated = validateState(state);
    var serialized = JSON.stringify(validated);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
      return true;
    } catch (e) {
      if (e && e.name === 'QuotaExceededError') {
        console.warn('[Storage] Quota exceeded, clearing history');
        try {
          localStorage.removeItem(HISTORY_KEY);
          localStorage.setItem(STORAGE_KEY, serialized);
          return true;
        } catch (e2) {
          console.error('[Storage] Failed to save even after clearing history', e2);
        }
      }
      return false;
    }
  };

  /**
   * Adds an item to calculation history
   */
  StorageManager.addHistory = function(entry) {
    try {
      var cleanEntry = sanitizeHistoryEntry(entry);
      if (!cleanEntry) return;

      var history = StorageManager.getHistory();

      if (history.length > 0) {
        var top = history[0];
        if (
          top &&
          top.op === cleanEntry.op &&
          top.v1 === cleanEntry.v1 &&
          top.v2 === cleanEntry.v2 &&
          top.display === cleanEntry.display &&
          top.ndsMode === cleanEntry.ndsMode &&
          top.ndsRate === cleanEntry.ndsRate &&
          top.months === cleanEntry.months &&
          top.compMode === cleanEntry.compMode &&
          top.monthlyAdd === cleanEntry.monthlyAdd
        ) {
          return;
        }
      }

      cleanEntry.timestamp = Date.now();
      history.unshift(cleanEntry);
      if (history.length > MAX_HISTORY) {
        history = history.slice(0, MAX_HISTORY);
      }
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (e) {
      console.warn('[Storage] Could not add history', e);
    }
  };

  /**
   * Retrieves sanitized calculation history
   */
  StorageManager.getHistory = function() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var history = safeJsonParse(raw, []);
      if (!Array.isArray(history)) return [];
      var cleaned = [];
      for (var i = 0; i < history.length && cleaned.length < MAX_HISTORY; i++) {
        var item = sanitizeHistoryEntry(history[i]);
        if (item) cleaned.push(item);
      }
      return cleaned;
    } catch (e) {
      return [];
    }
  };

  /**
   * Clears calculation history
   */
  StorageManager.clearHistory = function() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {}
  };

  root.StorageManager = StorageManager;

})(typeof window !== 'undefined' ? window : this);
