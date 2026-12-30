/**
 * Pure Mathematical & Business Logic Engine for Price & Percent Calculator
 * Zero DOM, Zero Storage dependencies. Fully testable in any environment.
 */
(function(root) {
  'use strict';

  var CalcCore = {};
  var numberFormatCache = new Map();

  function getNumberFormatter(decimals) {
    if (numberFormatCache.has(decimals)) {
      return numberFormatCache.get(decimals);
    }
    var formatter = new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    });
    numberFormatCache.set(decimals, formatter);
    return formatter;
  }

  function countFracDigits(val) {
    if (!isFinite(val)) return 0;
    var s = String(val);
    var dotIdx = s.indexOf('.');
    var expIdx = s.search(/[eE]/);
    if (expIdx !== -1) {
      var exp = parseInt(s.slice(expIdx + 1), 10);
      var frac = dotIdx !== -1 ? expIdx - dotIdx - 1 : 0;
      return Math.max(0, Math.min(20, frac - exp));
    }
    return dotIdx !== -1 ? Math.min(20, s.length - dotIdx - 1) : 0;
  }

  function fmtOperand(val, decimals) {
    var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
    var targetDecimals = Math.max(d, Math.min(10, countFracDigits(val)));
    return CalcCore.formatNum(val, targetDecimals);
  }

  /**
   * Safely parses user string input into a valid float.
   * Handles commas, spaces, NBSP, normalizes -0 to +0, and rejects invalid formats.
   */
  CalcCore.parseNum = function(val) {
    if (val === null || val === undefined) return NaN;
    if (typeof val === 'number') {
      if (!isFinite(val)) return NaN;
      return Object.is(val, -0) || val === 0 ? 0 : val;
    }
    var s = String(val).trim().replace(/\u00A0/g, '').replace(/\s+/g, '').replace(',', '.');
    if (!s || !/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) return NaN;
    var n = parseFloat(s);
    if (!isFinite(n)) return NaN;
    return Object.is(n, -0) || n === 0 ? 0 : n;
  };

  /**
   * Accurate half-up rounding (half away from zero) using shortest decimal
   * representation to avoid IEEE-754 shift artifacts (e.g. 1.005 -> 1.01,
   * 35.855 -> 35.86, 0.1+0.2 at d=16 -> 0.3, -0 -> 0).
   */
  CalcCore.roundHalfUp = function(val, decimals) {
    var d = typeof decimals === 'number' && isFinite(decimals)
      ? Math.max(0, Math.min(20, Math.trunc(decimals)))
      : 2;
    if (!isFinite(val)) return NaN;
    if (val === 0) return 0;
    var sign = val < 0 ? -1 : 1;
    var absVal = Math.abs(val);
    if (absVal >= 9007199254740992) return val;

    var expParts = absVal.toExponential().split('e');
    var mantissa = expParts[0].replace('.', '');
    var exp = parseInt(expParts[1], 10);
    var sigDigits = exp + d + 1;

    if (sigDigits < 0) return 0;
    if (sigDigits === 0) {
      var lead = parseInt(mantissa[0], 10);
      if (lead < 5) return 0;
      var roundUp = Number('1e' + (-d));
      return sign * roundUp;
    }
    if (sigDigits >= mantissa.length) {
      return val === 0 ? 0 : val;
    }

    var digits = mantissa.slice(0, sigDigits).split('');
    var nextDigit = parseInt(mantissa[sigDigits], 10);
    if (nextDigit >= 5) {
      var carry = 1;
      for (var i = digits.length - 1; i >= 0 && carry; i--) {
        var sum = parseInt(digits[i], 10) + carry;
        if (sum >= 10) {
          digits[i] = '0';
          carry = 1;
        } else {
          digits[i] = String(sum);
          carry = 0;
        }
      }
      if (carry) {
        digits.unshift('1');
        exp += 1;
      }
    }

    var roundedStr = digits[0] + (digits.length > 1 ? '.' + digits.slice(1).join('') : '') + 'e' + exp;
    var result = Number(roundedStr);
    if (!isFinite(result) || result === 0) return 0;
    var out = sign * result;
    return out === 0 ? 0 : out;
  };

  /**
   * Formats a number with Russian locale rules (comma separator, non-breaking space grouping).
   * Caches Intl.NumberFormat instances per decimal precision.
   */
  CalcCore.formatNum = function(val, decimals) {
    if (!isFinite(val)) return '—';
    var d = typeof decimals === 'number' && isFinite(decimals)
      ? Math.max(0, Math.min(20, Math.trunc(decimals)))
      : 2;
    var rounded = CalcCore.roundHalfUp(val, d);
    if (Object.is(rounded, -0)) rounded = 0;
    return getNumberFormatter(d).format(rounded);
  };

  /**
   * Unit definition table & normalization factors
   */
  CalcCore.UNITS = {
    'g':    { type: 'weight', base: 'kg', mult: 0.001, label: 'г',  baseLabel: 'кг', display: '₽/кг' },
    'kg':   { type: 'weight', base: 'kg', mult: 1.0,   label: 'кг', baseLabel: 'кг', display: '₽/кг' },
    'ml':   { type: 'volume', base: 'l',  mult: 0.001, label: 'мл', baseLabel: 'л',  display: '₽/л' },
    'l':    { type: 'volume', base: 'l',  mult: 1.0,   label: 'л',  baseLabel: 'л',  display: '₽/л' },
    'unit': { type: 'count',  base: 'unit', mult: 1.0, label: 'шт', baseLabel: 'шт', display: '₽/шт' },
    'pack': { type: 'count',  base: 'unit', mult: 1.0, label: 'уп', baseLabel: 'шт', display: '₽/шт' }
  };

  var UNIT_LABEL_ALIASES = {
    'г': 'g',
    'кг': 'kg',
    'мл': 'ml',
    'л': 'l',
    'шт': 'unit',
    'уп': 'pack'
  };

  function resolveUnitKey(unitKey) {
    if (!unitKey) return '';
    var key = String(unitKey).trim();
    if (Object.prototype.hasOwnProperty.call(CalcCore.UNITS, key)) return key;
    if (Object.prototype.hasOwnProperty.call(UNIT_LABEL_ALIASES, key)) return UNIT_LABEL_ALIASES[key];
    return '';
  }

  /**
   * Computes effective price after applying any discounts or promo campaigns.
   */
  CalcCore.calcEffectivePrice = function(price, promoType, promoVal) {
    var p = CalcCore.parseNum(price);
    if (isNaN(p) || p <= 0) return 0;
    if (!promoType || promoType === 'none') return p;

    if (promoType === 'percent') {
      var disc = CalcCore.parseNum(promoVal);
      if (isNaN(disc) || disc <= 0) return p;
      if (disc >= 100) return 0;
      return p * (1 - disc / 100);
    }
    if (promoType === 'card') {
      var cardPrice = CalcCore.parseNum(promoVal);
      if (isNaN(cardPrice) || cardPrice <= 0) return p;
      return cardPrice;
    }
    if (promoType === 'two_for_one') {
      return p * 0.5;
    }
    if (promoType === 'three_for_two') {
      return p * (2.0 / 3.0);
    }
    return p;
  };

  /**
   * Computes unit price for a single item normalized to standard base unit (kg, l, or unit).
   */
  CalcCore.calcItemUnitPrice = function(item) {
    var rawPrice = CalcCore.parseNum(item.price);
    var rawQty = CalcCore.parseNum(item.qty);
    var packCount = CalcCore.parseNum(item.packCount) || 1;
    if (packCount <= 0) packCount = 1;

    if (isNaN(rawPrice) || isNaN(rawQty) || rawPrice <= 0 || rawQty <= 0) {
      return { valid: false, unitPrice: 0, baseUnit: '', display: '—' };
    }

    var unitKey = item.unit || 'unit';
    var unitMeta = Object.prototype.hasOwnProperty.call(CalcCore.UNITS, unitKey)
      ? CalcCore.UNITS[unitKey]
      : CalcCore.UNITS['unit'];
    var effectivePrice = CalcCore.calcEffectivePrice(rawPrice, item.promoType, item.promoVal);
    var totalBaseQty = (rawQty * packCount) * unitMeta.mult;

    if (!isFinite(effectivePrice) || !isFinite(totalBaseQty) || totalBaseQty <= 0) {
      return { valid: false, unitPrice: 0, baseUnit: unitMeta.base, display: '—' };
    }

    var unitPrice = effectivePrice / totalBaseQty;
    if (!isFinite(unitPrice)) {
      return { valid: false, unitPrice: 0, baseUnit: unitMeta.base, display: '—' };
    }
    return {
      valid: true,
      name: typeof item.name === 'string' ? item.name : '',
      unitPrice: unitPrice,
      effectivePrice: effectivePrice,
      totalBaseQty: totalBaseQty,
      unitType: unitMeta.type,
      baseUnit: unitMeta.base,
      displayUnit: unitMeta.display,
      label: unitMeta.label
    };
  };

  /**
   * Compares an array of products, validating unit types and calculating relative difference.
   */
  CalcCore.compareProducts = function(items) {
    if (!items || !items.length) {
      return { items: [], hasIncompatibleUnits: false, bestDealIdxs: [] };
    }

    var calculated = items.map(function(item) {
      return CalcCore.calcItemUnitPrice(item);
    });

    var validItems = [];
    calculated.forEach(function(c, idx) {
      if (c.valid) validItems.push({ idx: idx, res: c });
    });

    if (!validItems.length) {
      return { items: calculated, hasIncompatibleUnits: false, bestDealIdxs: [] };
    }

    var firstType = validItems[0].res.unitType;
    var hasIncompatible = validItems.some(function(v) {
      return v.res.unitType !== firstType;
    });

    if (hasIncompatible) {
      return {
        items: calculated,
        hasIncompatibleUnits: true,
        incompatibleMsg: 'Внимание: сравниваются разные величины (вес, объём или штуки)!',
        bestDealIdxs: []
      };
    }

    var minPrice = Infinity;
    validItems.forEach(function(v) {
      if (v.res.unitPrice < minPrice) {
        minPrice = v.res.unitPrice;
      }
    });

    var bestDealIdxs = [];
    var tolerance = 1e-9;
    validItems.forEach(function(v) {
      if (Math.abs(v.res.unitPrice - minPrice) <= (minPrice * tolerance)) {
        bestDealIdxs.push(v.idx);
      }
    });

    calculated.forEach(function(c, idx) {
      if (!c.valid || minPrice === Infinity) return;
      if (bestDealIdxs.indexOf(idx) !== -1) {
        c.isBest = true;
        c.diffPercent = 0;
      } else {
        c.isBest = false;
        c.diffPercent = minPrice > 0
          ? CalcCore.roundHalfUp(((c.unitPrice - minPrice) / minPrice) * 100, 1)
          : null;
        c.savingPerBase = CalcCore.roundHalfUp(c.unitPrice - minPrice, 2);
      }
    });

    var isExactTie = bestDealIdxs.length > 1 && bestDealIdxs.length === validItems.length;

    return {
      items: calculated,
      hasIncompatibleUnits: false,
      bestDealIdxs: bestDealIdxs,
      isExactTie: isExactTie,
      minUnitPrice: minPrice,
      validCount: validItems.length
    };
  };

  /**
   * Computes purchase cost & savings for a target volume/quantity across compared products.
   */
  CalcCore.calcTargetSavings = function(comparison, targetQtyStr, unitKey) {
    if (!comparison || comparison.hasIncompatibleUnits || !comparison.validCount || comparison.validCount < 2 || !comparison.bestDealIdxs || !comparison.bestDealIdxs.length) {
      return { valid: false, reason: 'Нужно минимум 2 совместимых товара для расчёта экономии' };
    }

    var targetQty = CalcCore.parseNum(targetQtyStr);
    if (isNaN(targetQty) || targetQty <= 0) {
      return { valid: false, reason: 'Укажите положительный целевой объём' };
    }

    var bestIdx = comparison.bestDealIdxs[0];
    var bestItem = comparison.items[bestIdx];
    if (!bestItem || !bestItem.valid) {
      return { valid: false, reason: 'Не удалось определить лучший товар' };
    }

    var resolvedKey = resolveUnitKey(unitKey || bestItem.baseUnit);
    if (!resolvedKey) {
      return { valid: false, reason: 'Неизвестная единица измерения' };
    }
    var unitMeta = CalcCore.UNITS[resolvedKey];
    if (unitMeta.type !== bestItem.unitType) {
      return { valid: false, reason: 'Единица целевого объёма несовместима с товарами' };
    }

    var targetBaseQty = targetQty * unitMeta.mult;
    var bestUnitPrice = bestItem.unitPrice;
    var maxUnitPrice = bestUnitPrice;
    var secondUnitPrice = Infinity;

    comparison.items.forEach(function(item, idx) {
      if (!item || !item.valid) return;
      if (item.unitPrice > maxUnitPrice) {
        maxUnitPrice = item.unitPrice;
      }
      if (comparison.bestDealIdxs.indexOf(idx) === -1 && item.unitPrice < secondUnitPrice) {
        secondUnitPrice = item.unitPrice;
      }
    });

    if (!isFinite(secondUnitPrice)) {
      secondUnitPrice = bestUnitPrice;
    }

    var bestTotalRaw = bestUnitPrice * targetBaseQty;
    var savingMaxRaw = Math.max(0, (maxUnitPrice - bestUnitPrice) * targetBaseQty);
    var savingSecondRaw = Math.max(0, (secondUnitPrice - bestUnitPrice) * targetBaseQty);

    if (!isFinite(bestTotalRaw) || !isFinite(savingMaxRaw) || !isFinite(savingSecondRaw)) {
      return { valid: false, reason: 'Результат превышает допустимый предел' };
    }

    var bestTitle = (bestItem.name && bestItem.name.trim()) ? bestItem.name.trim() : ('Товар ' + (bestIdx + 1));

    return {
      valid: true,
      targetQty: targetQty,
      unitKey: resolvedKey,
      unitLabel: unitMeta.label,
      bestTitle: bestTitle,
      bestTotal: CalcCore.roundHalfUp(bestTotalRaw, 2),
      savingTotal: CalcCore.roundHalfUp(savingMaxRaw, 2),
      savingVsSecond: CalcCore.roundHalfUp(savingSecondRaw, 2),
      isTie: !!comparison.isExactTie
    };
  };

  /**
   * Percent Operations (12 Operations with Step-by-Step Explanations)
   */
  CalcCore.PERCENT_OPERATIONS = {
    '1': {
      title: 'Найти % от числа',
      label1: 'Процент',
      addon1: '%',
      placeholder1: '0',
      label2: 'Число',
      addon2: '',
      placeholder2: '0',
      p1: 'Процент (%)',
      p2: 'Число',
      sep: '% от',
      end: '',
      calc: function(v1, v2, decimals) {
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var r = (v1 / 100) * v2;
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        return {
          res: r,
          display: formatted,
          formula: '(' + f1 + ' / 100) × ' + f2 + ' = ' + formatted,
          step: 'Делим процент ' + f1 + ' на 100 и умножаем на число ' + f2
        };
      }
    },
    '2': {
      title: 'Сколько % число от числа',
      label1: 'Число 1',
      addon1: '',
      placeholder1: '0',
      label2: 'Число 2 (база)',
      addon2: '',
      placeholder2: '0',
      p1: 'Число 1',
      p2: 'Число 2',
      sep: 'от',
      end: '',
      calc: function(v1, v2, decimals) {
        if (v2 === 0) return { error: 'Деление на ноль невозможно (второе число = 0)' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var r = (v1 / v2) * 100;
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        return {
          res: r,
          display: formatted + '%',
          formula: '(' + f1 + ' / ' + f2 + ') × 100% = ' + formatted + '%',
          step: 'Делим ' + f1 + ' на ' + f2 + ' и переводим в проценты'
        };
      }
    },
    '3': {
      title: 'Прибавить % к числу',
      label1: 'Число',
      addon1: '',
      placeholder1: '0',
      label2: '+ Процент',
      addon2: '%',
      placeholder2: '0',
      p1: 'Число',
      p2: 'Процент (%)',
      sep: '+',
      end: '%',
      calc: function(v1, v2, decimals) {
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var delta = (v1 * v2) / 100;
        var r = v1 + delta;
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        return {
          res: r,
          display: formatted,
          formula: f1 + ' + (' + f1 + ' × ' + f2 + '%) = ' + formatted,
          step: 'Прибавка составляет ' + CalcCore.formatNum(delta, d) + ' (итого ' + formatted + ')'
        };
      }
    },
    '4': {
      title: 'Вычесть % из числа',
      label1: 'Число',
      addon1: '',
      placeholder1: '0',
      label2: '− Процент',
      addon2: '%',
      placeholder2: '0',
      p1: 'Число',
      p2: 'Процент (%)',
      sep: '−',
      end: '%',
      calc: function(v1, v2, decimals) {
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var delta = (v1 * v2) / 100;
        var r = v1 - delta;
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        return {
          res: r,
          display: formatted,
          formula: f1 + ' − (' + f1 + ' × ' + f2 + '%) = ' + formatted,
          step: 'Скидка составляет ' + CalcCore.formatNum(delta, d) + ' (остаётся ' + formatted + ')'
        };
      }
    },
    '5': {
      title: 'На сколько % больше',
      label1: 'Число 1',
      addon1: '',
      placeholder1: '0',
      label2: 'Число 2 (база)',
      addon2: '',
      placeholder2: '0',
      p1: 'Число 1',
      p2: 'Число 2',
      sep: 'больше чем',
      end: '',
      calc: function(v1, v2, decimals) {
        if (v2 === 0) return { error: 'Деление на ноль невозможно (второе число = 0)' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var denom = Math.abs(v2);
        var r = ((v1 - v2) / denom) * 100;
        var formatted = CalcCore.formatNum(r, d);
        var prefix = r > 0 ? '+' : '';
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        var denomLabel = v2 < 0 ? '|' + f2 + '|' : f2;
        return {
          res: r,
          display: prefix + formatted + '%',
          formula: '((' + f1 + ' − ' + f2 + ') / ' + denomLabel + ') × 100% = ' + prefix + formatted + '%',
          step: 'Разница (' + CalcCore.formatNum(v1 - v2, d) + ') делится на базу ' + denomLabel
        };
      }
    },
    '6': {
      title: 'На сколько % меньше',
      label1: 'Число 1',
      addon1: '',
      placeholder1: '0',
      label2: 'Число 2 (база)',
      addon2: '',
      placeholder2: '0',
      p1: 'Число 1',
      p2: 'Число 2',
      sep: 'меньше чем',
      end: '',
      calc: function(v1, v2, decimals) {
        if (v2 === 0) return { error: 'Деление на ноль невозможно (второе число = 0)' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var denom = Math.abs(v2);
        var r = ((v2 - v1) / denom) * 100;
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        var denomLabel = v2 < 0 ? '|' + f2 + '|' : f2;
        return {
          res: r,
          display: formatted + '%',
          formula: '((' + f2 + ' − ' + f1 + ') / ' + denomLabel + ') × 100% = ' + formatted + '%',
          step: r >= 0
            ? 'Уменьшение от ' + f2 + ' до ' + f1
            : 'Увеличение от ' + f2 + ' до ' + f1 + ' (на ' + CalcCore.formatNum(Math.abs(r), d) + '%)'
        };
      }
    },
    '7': {
      title: 'Найти 100% (по доле)',
      label1: 'Часть',
      addon1: '',
      placeholder1: '0',
      label2: 'Доля (%)',
      addon2: '%',
      placeholder2: '0',
      p1: 'Число',
      p2: 'Процент (%)',
      sep: 'это',
      end: '%',
      calc: function(v1, v2, decimals) {
        if (v2 === 0) return { error: 'Процент не может быть равен 0' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var r = (v1 / v2) * 100;
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        return {
          res: r,
          display: formatted,
          formula: '(' + f1 + ' / ' + f2 + ') × 100 = ' + formatted,
          step: 'Если ' + f1 + ' составляет ' + f2 + '%, то 100% равно ' + formatted
        };
      }
    },
    '8': {
      title: 'Изменение % (было → стало)',
      label1: 'Было',
      addon1: '',
      placeholder1: '0',
      label2: 'Стало',
      addon2: '',
      placeholder2: '0',
      p1: 'Было',
      p2: 'Стало',
      sep: '→',
      end: '',
      calc: function(v1, v2, decimals) {
        if (v1 === 0) return { error: 'Начальное значение не может быть равно 0' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var r = ((v2 - v1) / Math.abs(v1)) * 100;
        var prefix = r > 0 ? '+' : '';
        var formatted = CalcCore.formatNum(r, d);
        var f1 = fmtOperand(v1, d);
        var f2 = fmtOperand(v2, d);
        return {
          res: r,
          display: prefix + formatted + '%',
          formula: '((' + f2 + ' − ' + f1 + ') / |' + f1 + '|) × 100% = ' + prefix + formatted + '%',
          step: r >= 0 ? 'Рост на ' + formatted + '%' : 'Падение на ' + CalcCore.formatNum(Math.abs(r), d) + '%'
        };
      }
    },
    '9': {
      title: 'НДС (выделить / начислить)',
      label1: 'Сумма',
      addon1: '₽',
      placeholder1: '0',
      label2: 'Режим расчёта',
      addon2: '',
      placeholder2: '',
      p1: 'Сумма (₽)',
      p2: 'Режим',
      sep: 'расчёт',
      end: '',
      isCustomMode: true,
      calc: function(sum, mode, decimals, vatRateOpt) {
        if (sum < 0) return { error: 'Сумма не может быть отрицательной' };
        if (mode !== 1 && mode !== 2) return { error: 'Некорректный режим расчёта НДС' };

        var rate = 20;
        if (vatRateOpt !== undefined && vatRateOpt !== null && vatRateOpt !== '') {
          rate = typeof vatRateOpt === 'number' ? vatRateOpt : CalcCore.parseNum(vatRateOpt);
          if (!isFinite(rate) || rate <= 0 || rate > 100) {
            return { error: 'Ставка НДС должна быть больше 0 и не превышать 100%' };
          }
        }

        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var rateLabel = CalcCore.formatNum(rate, 2);

        if (mode === 2) {
          var ndsAdd = sum * (rate / 100);
          var totalAdd = sum + ndsAdd;
          return {
            res: totalAdd,
            vatRate: rate,
            display: CalcCore.formatNum(totalAdd, d) + ' ₽',
            formula: 'НДС ' + rateLabel + '%: ' + CalcCore.formatNum(ndsAdd, d) + ' ₽ | Итого с НДС: ' + CalcCore.formatNum(totalAdd, d) + ' ₽',
            step: 'Начислено ' + rateLabel + '% НДС (' + CalcCore.formatNum(ndsAdd, d) + ' ₽) к базе ' + CalcCore.formatNum(sum, d) + ' ₽'
          };
        } else {
          var base = sum / (1 + rate / 100);
          var ndsExt = sum - base;
          return {
            res: ndsExt,
            vatRate: rate,
            display: CalcCore.formatNum(ndsExt, d) + ' ₽',
            formula: 'НДС ' + rateLabel + '%: ' + CalcCore.formatNum(ndsExt, d) + ' ₽ | Без НДС: ' + CalcCore.formatNum(base, d) + ' ₽',
            step: 'В сумме ' + CalcCore.formatNum(sum, d) + ' ₽ заложено ' + CalcCore.formatNum(ndsExt, d) + ' ₽ НДС (' + rateLabel + '%)'
          };
        }
      }
    },
    '10': {
      title: 'Наценка и маржа',
      label1: 'Себестоимость',
      addon1: '₽',
      placeholder1: '0',
      label2: 'Наценка',
      addon2: '%',
      placeholder2: '0',
      p1: 'Себестоимость (₽)',
      p2: 'Наценка (%)',
      sep: 'с наценкой',
      end: '%',
      calc: function(cost, markup, decimals) {
        if (cost < 0) return { error: 'Себестоимость не может быть отрицательной' };
        if (markup <= -100) return { error: 'Наценка должна быть больше −100%' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var price = cost * (1 + markup / 100);
        var profit = price - cost;
        var margin = price > 0 ? (profit / price) * 100 : 0;
        return {
          res: price,
          display: CalcCore.formatNum(price, d) + ' ₽',
          formula: 'Цена продажи: ' + CalcCore.formatNum(price, d) + ' ₽ | Маржа: ' + CalcCore.formatNum(margin, d) + '%',
          step: 'Прибыль с единицы: ' + CalcCore.formatNum(profit, d) + ' ₽ (маржинальность ' + CalcCore.formatNum(margin, d) + '%)'
        };
      }
    },
    '11': {
      title: 'Сложный процент (вклад)',
      label1: 'Вклад',
      addon1: '₽',
      placeholder1: '0',
      label2: 'Ставка / год',
      addon2: '%',
      placeholder2: '0',
      p1: 'Сумма (₽)',
      p2: 'Ставка (% год)',
      sep: 'под',
      end: '%',
      calc: function(principal, rate, opt3, decimals) {
        if (principal < 0) return { error: 'Сумма вклада не может быть отрицательной' };

        var m = 12;
        var compMode = 'monthly';
        var rawMonths = undefined;

        if (opt3 !== null && typeof opt3 === 'object' && !Array.isArray(opt3)) {
          if ('compMode' in opt3 && opt3.compMode !== undefined && opt3.compMode !== null && opt3.compMode !== '') {
            if (['monthly', 'yearly', 'simple'].indexOf(opt3.compMode) === -1) {
              return { error: 'Некорректный режим капитализации' };
            }
            compMode = opt3.compMode;
          }
          if ('months' in opt3 && opt3.months !== undefined && opt3.months !== null && opt3.months !== '') {
            rawMonths = opt3.months;
          }
        } else if (opt3 !== undefined && opt3 !== null && opt3 !== '') {
          rawMonths = opt3;
        }

        if (rawMonths !== undefined) {
          if (typeof rawMonths !== 'number' || !isFinite(rawMonths) || rawMonths <= 0) {
            return { error: 'Срок вклада должен быть целым числом больше 0 месяцев' };
          }
          if (!Number.isInteger(rawMonths)) {
            return { error: 'Срок вклада должен быть целым числом месяцев' };
          }
          m = rawMonths;
        }
        if (m > 600) return { error: 'Срок не может превышать 600 месяцев' };

        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var total;
        var effRate;
        var modeLabel;

        if (compMode === 'yearly') {
          if (rate <= -100) return { error: 'Ставка не может быть ≤ −100%' };
          total = principal * Math.pow(1 + rate / 100, m / 12);
          effRate = rate;
          modeLabel = 'Капитализация ежегодно';
        } else if (compMode === 'simple') {
          if (rate <= -1200) return { error: 'Ставка не может быть ≤ −1200%' };
          var factor = 1 + (rate / 100) * (m / 12);
          if (factor < 0) return { error: 'Итоговая доходность не может быть ниже −100%' };
          total = principal * factor;
          effRate = factor > 0 ? (Math.pow(factor, 12 / m) - 1) * 100 : -100;
          modeLabel = 'Простые проценты';
        } else {
          if (rate <= -1200) return { error: 'Ставка не может быть ≤ −1200%' };
          var monthlyRate = (rate / 100) / 12;
          total = principal * Math.pow(1 + monthlyRate, m);
          effRate = (Math.pow(1 + monthlyRate, 12) - 1) * 100;
          modeLabel = 'Капитализация ежемесячно';
        }

        if (!isFinite(total) || !isFinite(effRate)) {
          return { error: 'Результат слишком велик (переполнение)' };
        }
        if (Object.is(effRate, -0) || effRate === 0) effRate = 0;

        var interest = total - principal;
        var interestPrefix = interest >= 0 ? '+' : '';
        var rateStr = fmtOperand(rate, d);
        var effStr = CalcCore.formatNum(effRate, d);

        return {
          res: total,
          effectiveRate: effRate,
          compMode: compMode,
          display: CalcCore.formatNum(total, d) + ' ₽',
          formula: 'Доход: ' + interestPrefix + CalcCore.formatNum(interest, d) + ' ₽ | Итог через ' + m + ' мес: ' + CalcCore.formatNum(total, d) + ' ₽ | Эфф. ставка: ' + effStr + '%',
          step: modeLabel + ' под ' + rateStr + '% годовых за ' + m + ' мес. (эфф. ставка ' + effStr + '% год.)'
        };
      }
    },
    '12': {
      title: 'Скидка (старая → новая)',
      label1: 'Старая цена',
      addon1: '₽',
      placeholder1: '0',
      label2: 'Новая цена',
      addon2: '₽',
      placeholder2: '0',
      p1: 'Старая цена',
      p2: 'Новая цена',
      sep: '→',
      end: '',
      calc: function(oldPrice, newPrice, decimals) {
        if (oldPrice <= 0) return { error: 'Старая цена должна быть больше нуля' };
        if (newPrice < 0) return { error: 'Новая цена не может быть отрицательной' };
        var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
        var diff = oldPrice - newPrice;
        var pct = (diff / oldPrice) * 100;
        if (diff < 0) {
          var overpay = Math.abs(diff);
          var overPct = Math.abs(pct);
          return {
            res: diff,
            display: 'Наценка ' + CalcCore.formatNum(overPct, d) + '%',
            formula: 'Переплата: ' + CalcCore.formatNum(overpay, d) + ' ₽ (+' + CalcCore.formatNum(overPct, d) + '%)',
            step: 'Цена выросла на ' + CalcCore.formatNum(overpay, d) + ' ₽ относительно исходной'
          };
        }
        return {
          res: diff,
          display: 'Скидка ' + CalcCore.formatNum(pct, d) + '%',
          formula: 'Экономия: ' + CalcCore.formatNum(diff, d) + ' ₽ (скидка ' + CalcCore.formatNum(pct, d) + '%)',
          step: 'Вы экономите ' + CalcCore.formatNum(diff, d) + ' ₽ относительно исходной цены'
        };
      }
    }
  };

  /**
   * Helper to execute a percent operation by ID with arguments.
   * For op '9', opt3 can be a VAT rate number or { vatRate } (defaults to 20 when omitted).
   * For op '11', opt3 can be months number or { months, compMode }.
   */
  CalcCore.calcPercent = function(opId, v1Str, v2Str, roundDecimals, opt3) {
    var opKey = String(opId);
    if (!Object.prototype.hasOwnProperty.call(CalcCore.PERCENT_OPERATIONS, opKey)) {
      return { error: 'Неизвестная операция' };
    }
    var op = CalcCore.PERCENT_OPERATIONS[opKey];
    if (!op || typeof op.calc !== 'function') return { error: 'Неизвестная операция' };

    var v1 = CalcCore.parseNum(v1Str);
    var v2 = CalcCore.parseNum(v2Str);
    if (isNaN(v1) || isNaN(v2)) {
      return { error: 'Пожалуйста, введите корректные числовые значения' };
    }

    var decimals = (typeof roundDecimals === 'number' && isFinite(roundDecimals)) ? roundDecimals : 2;
    var result;
    if (opKey === '11') {
      result = op.calc(v1, v2, opt3, decimals);
    } else if (opKey === '9') {
      var vatRate = 20;
      if (opt3 !== undefined && opt3 !== null && opt3 !== '') {
        if (typeof opt3 === 'object' && !Array.isArray(opt3)) {
          vatRate = (opt3.vatRate !== undefined && opt3.vatRate !== null && opt3.vatRate !== '') ? opt3.vatRate : 20;
        } else {
          vatRate = opt3;
        }
      }
      result = op.calc(v1, v2, decimals, vatRate);
    } else {
      result = op.calc(v1, v2, decimals);
    }

    if (result.error) return result;
    if (typeof result.res === 'number' && !isFinite(result.res)) {
      return { error: 'Результат превышает допустимый предел вычислений' };
    }

    if (typeof result.res === 'number') {
      result.rounded = CalcCore.roundHalfUp(result.res, decimals);
    }
    return result;
  };

  root.CalcCore = CalcCore;

})(typeof window !== 'undefined' ? window : this);
