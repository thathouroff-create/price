/**
 * Percent Calculator UI Controller (Calc+ v2.6.0)
 * Custom accessible ARIA combobox (#pctOpDropdown) synced with hidden #pctOpSelect,
 * VAT rate presets (22/20/10/7/5%), deposit compounding modes + monthly replenishment + schedule,
 * result-to-input1 chaining (#pctUseResultBtn), percent presets, sign toggle (±),
 * Web Share API, targeted DOM updates, and calculation history.
 */
(function(root) {
  'use strict';

  var UiPercent = {};

  var container = null;
  var stateRef = null;
  var onStateChange = null;
  var debounceTimer = null;
  var historyTimer = null;
  var localToastTimer = null;
  var lastResult = null;
  var rawMonthsInput = null;
  var lastFocusedInputId = 'pctInput1';
  var isDropdownOpen = false;
  var globalListenersBound = false;

  var OP_GROUPS = [
    {
      id: 'basic',
      label: 'Базовые операции',
      ops: ['1', '2', '3', '4', '7']
    },
    {
      id: 'compare',
      label: 'Изменения и сравнение',
      ops: ['5', '6', '8', '12']
    },
    {
      id: 'finance',
      label: 'НДС, наценка и вклады',
      ops: ['9', '10', '11']
    }
  ];

  var OP_FORMULAS = {
    '1': 'X% от Y',
    '2': 'X / Y × 100%',
    '3': 'X + Y%',
    '4': 'X − Y%',
    '5': '(X − Y) / Y',
    '6': '(Y − X) / Y',
    '7': 'X это Y%',
    '8': 'X → Y %',
    '9': 'НДС + / −',
    '10': 'Цена и маржа',
    '11': 'Вклад + капит.',
    '12': 'Старая → новая'
  };

  var NDS_RATES = [22, 20, 10, 7, 5];
  var COMP_MODES = [
    { key: 'monthly', label: 'Ежемес.' },
    { key: 'yearly', label: 'Ежегод.' },
    { key: 'simple', label: 'Простые' }
  ];
  var PCT_PRESETS = ['5', '10', '15', '20', '25', '50'];
  var PRESET_OPS = ['1', '3', '4', '7', '10', '11'];

  function ensurePercentDefaults() {
    if (!stateRef) return;
    if (!stateRef.percent || typeof stateRef.percent !== 'object') {
      stateRef.percent = {};
    }
    var p = stateRef.percent;
    if (!p.op) p.op = '1';
    if (typeof p.v1 !== 'string') p.v1 = '';
    if (typeof p.v2 !== 'string') p.v2 = '';
    if (typeof p.round !== 'number' || !isFinite(p.round)) p.round = 2;
    if (p.ndsMode !== 1 && p.ndsMode !== 2) p.ndsMode = 1;
    if (NDS_RATES.indexOf(p.ndsRate) === -1) p.ndsRate = 22;
    if (typeof p.months !== 'number' || !isFinite(p.months) || p.months < 1) p.months = 12;
    if (['monthly', 'yearly', 'simple'].indexOf(p.compMode) === -1) p.compMode = 'monthly';
    if (typeof p.monthlyAdd !== 'string') p.monthlyAdd = '';
    if (!Array.isArray(p.recentOps)) p.recentOps = [];
  }

  UiPercent.init = function(mountEl, state, onChangeCallback) {
    container = mountEl;
    stateRef = state;
    onStateChange = onChangeCallback;
    ensurePercentDefaults();

    if (!globalListenersBound) {
      globalListenersBound = true;
      document.addEventListener('click', handleDocumentClick);
      document.addEventListener('keydown', handleDocumentKeydown);
    }

    UiPercent.render();
  };

  UiPercent.updateState = function(newState) {
    clearTimeout(debounceTimer);
    clearTimeout(historyTimer);
    stateRef = newState;
    ensurePercentDefaults();
    syncAllFromState();
  };

  UiPercent.refreshHistory = function() {
    renderHistory();
  };

  function setPctBtnContent(btn, iconName, labelText, iconSize) {
    if (!btn) return;
    btn.textContent = '';
    if (root.AppUtils && typeof root.AppUtils.createIcon === 'function') {
      btn.appendChild(root.AppUtils.createIcon(iconName, iconSize || 14));
    }
    if (labelText) {
      var span = document.createElement('span');
      span.textContent = labelText;
      btn.appendChild(span);
    }
  }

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

  function copyTextWithFeedback(text, toastMsg) {
    if (root.AppUtils && typeof root.AppUtils.copyText === 'function') {
      root.AppUtils.copyText(text, toastMsg);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        showToast(toastMsg);
      }).catch(function() {
        fallbackCopy(text, toastMsg);
      });
    } else {
      fallbackCopy(text, toastMsg);
    }
  }

  function shareOrCopy(title, text, toastMsg) {
    if (root.AppUtils && typeof root.AppUtils.shareOrCopy === 'function') {
      root.AppUtils.shareOrCopy(title, text, toastMsg);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: title, text: text }).catch(function(err) {
        if (err && err.name === 'AbortError') return;
        copyTextWithFeedback(text, toastMsg);
      });
    } else {
      copyTextWithFeedback(text, toastMsg);
    }
  }

  function fallbackCopy(text, toastMsg) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'sr-copy-buffer';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(toastMsg);
    } catch (e) {}
    document.body.removeChild(ta);
  }

  function notifyChange() {
    if (typeof onStateChange === 'function') {
      onStateChange(stateRef);
    }
  }

  function handleDocumentClick(e) {
    if (!isDropdownOpen || !container) return;
    var dropdown = document.getElementById('pctOpDropdown');
    if (dropdown && !dropdown.contains(e.target)) {
      closeDropdown(false);
    }
  }

  function handleDocumentKeydown(e) {
    if (!isDropdownOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDropdown(true);
    } else if (e.key === 'Tab') {
      closeDropdown(false);
    }
  }

  function pushRecentOp(opId) {
    ensurePercentDefaults();
    var recents = stateRef.percent.recentOps.filter(function(id) { return id !== opId; });
    recents.unshift(opId);
    stateRef.percent.recentOps = recents.slice(0, 3);
  }

  function getOpFormulaHint(opId) {
    if (opId === '9') {
      var rate = stateRef && stateRef.percent ? stateRef.percent.ndsRate : 22;
      return 'НДС ' + rate + '%';
    }
    return OP_FORMULAS[opId] || '';
  }

  function buildListboxContents() {
    var listbox = document.getElementById('pctOpListbox');
    if (!listbox || !window.CalcCore) return;
    listbox.textContent = '';

    var ops = window.CalcCore.PERCENT_OPERATIONS;
    var currentOp = stateRef.percent.op;
    var recents = stateRef.percent.recentOps || [];

    if (recents.length > 0) {
      var recentGroup = document.createElement('div');
      recentGroup.className = 'pct-op-group';
      recentGroup.setAttribute('role', 'group');
      recentGroup.setAttribute('aria-labelledby', 'pct-grp-recent');

      var recentHeading = document.createElement('div');
      recentHeading.className = 'pct-op-group-label';
      recentHeading.id = 'pct-grp-recent';
      recentHeading.textContent = 'Недавние';
      recentGroup.appendChild(recentHeading);

      recents.forEach(function(opId) {
        if (!Object.prototype.hasOwnProperty.call(ops, opId)) return;
        recentGroup.appendChild(createOptionBtn(opId, ops[opId], currentOp === opId, true));
      });
      listbox.appendChild(recentGroup);
    }

    OP_GROUPS.forEach(function(grp) {
      var groupEl = document.createElement('div');
      groupEl.className = 'pct-op-group';
      groupEl.setAttribute('role', 'group');
      groupEl.setAttribute('aria-labelledby', 'pct-grp-' + grp.id);

      var heading = document.createElement('div');
      heading.className = 'pct-op-group-label';
      heading.id = 'pct-grp-' + grp.id;
      heading.textContent = grp.label;
      groupEl.appendChild(heading);

      grp.ops.forEach(function(opId) {
        if (!Object.prototype.hasOwnProperty.call(ops, opId)) return;
        groupEl.appendChild(createOptionBtn(opId, ops[opId], currentOp === opId, false));
      });
      listbox.appendChild(groupEl);
    });
  }

  function createOptionBtn(opId, opMeta, isSelected, isRecent) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pct-op-option' + (isSelected ? ' selected' : '');
    btn.id = (isRecent ? 'pct-opt-recent-' : 'pct-opt-') + opId;
    btn.setAttribute('role', 'option');
    btn.dataset.op = opId;
    btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');

    var titleSpan = document.createElement('span');
    titleSpan.className = 'pct-op-option-title';
    titleSpan.textContent = opMeta.title;
    btn.appendChild(titleSpan);

    var formulaSpan = document.createElement('span');
    formulaSpan.className = 'pct-op-option-formula';
    formulaSpan.textContent = getOpFormulaHint(opId);
    btn.appendChild(formulaSpan);

    return btn;
  }

  function openDropdown(focusSelected) {
    var trigger = document.getElementById('pctOpTrigger');
    var listbox = document.getElementById('pctOpListbox');
    if (!trigger || !listbox) return;

    buildListboxContents();
    isDropdownOpen = true;
    listbox.hidden = false;
    listbox.classList.remove('is-hidden');
    trigger.setAttribute('aria-expanded', 'true');

    if (focusSelected) {
      var selectedEl = listbox.querySelector('.pct-op-option[aria-selected="true"]:not([id^="pct-opt-recent-"])') ||
        listbox.querySelector('.pct-op-option');
      if (selectedEl) {
        selectedEl.focus();
      }
    }
  }

  function closeDropdown(restoreFocus) {
    var trigger = document.getElementById('pctOpTrigger');
    var listbox = document.getElementById('pctOpListbox');
    isDropdownOpen = false;
    if (listbox) {
      listbox.hidden = true;
      listbox.classList.add('is-hidden');
    }
    if (trigger) {
      trigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus) {
        trigger.focus();
      }
    }
  }

  function selectOperation(opId, recordRecent, focusTrigger) {
    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};
    if (!Object.prototype.hasOwnProperty.call(ops, opId)) return;

    clearTimeout(debounceTimer);
    clearTimeout(historyTimer);
    lastResult = null;
    stateRef.percent.op = opId;
    if (recordRecent) {
      pushRecentOp(opId);
    }

    var opSelect = document.getElementById('pctOpSelect');
    if (opSelect && opSelect.value !== opId) {
      opSelect.value = opId;
    }

    syncDropdownTrigger();
    if (isDropdownOpen) {
      closeDropdown(focusTrigger);
    }
    updateFormLayout();
    notifyChange();
    UiPercent.calculate(true);
  }

  function syncDropdownTrigger() {
    var trigger = document.getElementById('pctOpTrigger');
    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};
    var opId = stateRef.percent.op;
    var opMeta = Object.prototype.hasOwnProperty.call(ops, opId) ? ops[opId] : null;
    if (!trigger || !opMeta) return;

    var titleEl = trigger.querySelector('.pct-op-trigger-title');
    var formulaEl = trigger.querySelector('.pct-op-trigger-formula');
    if (titleEl) titleEl.textContent = opMeta.title;
    if (formulaEl) formulaEl.textContent = getOpFormulaHint(opId);
  }

  UiPercent.render = function() {
    if (!container) return;
    container.textContent = '';
    ensurePercentDefaults();
    isDropdownOpen = false;

    var pctState = stateRef.percent;
    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};

    // 1. Operation Selector Card with Custom ARIA Combobox + Synced sr-only <select>
    var opCard = document.createElement('div');
    opCard.className = 'bento-card pct-op-card';

    var opLabel = document.createElement('label');
    opLabel.className = 'pct-card-heading';
    opLabel.id = 'pctOpLabel';
    opLabel.htmlFor = 'pctOpTrigger';
    opLabel.textContent = 'ЧТО ВЫЧИСЛИТЬ';
    opCard.appendChild(opLabel);

    var dropdown = document.createElement('div');
    dropdown.className = 'pct-op-dropdown';
    dropdown.id = 'pctOpDropdown';

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = 'pctOpTrigger';
    trigger.className = 'pct-op-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'pctOpListbox');
    trigger.setAttribute('aria-labelledby', 'pctOpLabel pctOpTriggerTitle');

    var triggerMain = document.createElement('span');
    triggerMain.className = 'pct-op-trigger-main';

    var triggerTitle = document.createElement('span');
    triggerTitle.className = 'pct-op-trigger-title';
    triggerTitle.id = 'pctOpTriggerTitle';
    triggerMain.appendChild(triggerTitle);

    var triggerFormula = document.createElement('span');
    triggerFormula.className = 'pct-op-trigger-formula';
    triggerMain.appendChild(triggerFormula);

    trigger.appendChild(triggerMain);

    var triggerChevron = document.createElement('span');
    triggerChevron.className = 'pct-op-trigger-chevron';
    triggerChevron.setAttribute('aria-hidden', 'true');
    triggerChevron.textContent = '▾';
    trigger.appendChild(triggerChevron);

    trigger.addEventListener('click', function() {
      triggerHaptic(10);
      if (isDropdownOpen) {
        closeDropdown(false);
      } else {
        openDropdown(true);
      }
    });

    trigger.addEventListener('keydown', function(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openDropdown(true);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (isDropdownOpen) {
          closeDropdown(false);
        } else {
          openDropdown(true);
        }
      }
    });

    dropdown.appendChild(trigger);

    var listbox = document.createElement('div');
    listbox.id = 'pctOpListbox';
    listbox.className = 'pct-op-listbox is-hidden';
    listbox.setAttribute('role', 'listbox');
    listbox.tabIndex = -1;
    listbox.hidden = true;
    listbox.setAttribute('aria-label', 'Список операций с процентами');
    listbox.setAttribute('data-no-swipe', 'true');

    listbox.addEventListener('click', function(e) {
      var optBtn = e.target.closest('.pct-op-option');
      if (!optBtn) return;
      triggerHaptic(10);
      selectOperation(optBtn.dataset.op, true, true);
    });

    listbox.addEventListener('keydown', function(e) {
      var options = Array.prototype.slice.call(listbox.querySelectorAll('.pct-op-option'));
      if (!options.length) return;
      var idx = options.indexOf(document.activeElement);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        var nextIdx = idx < options.length - 1 ? idx + 1 : 0;
        options[nextIdx].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        var prevIdx = idx > 0 ? idx - 1 : options.length - 1;
        options[prevIdx].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        options[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        options[options.length - 1].focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        var focusedOpt = document.activeElement && document.activeElement.classList.contains('pct-op-option')
          ? document.activeElement
          : options[0];
        if (focusedOpt) {
          e.preventDefault();
          triggerHaptic(10);
          selectOperation(focusedOpt.dataset.op, true, true);
        }
      }
    });

    dropdown.appendChild(listbox);

    // Synced sr-only native select for compatibility and automation
    var opSelect = document.createElement('select');
    opSelect.className = 'app-select sr-only';
    opSelect.id = 'pctOpSelect';
    opSelect.tabIndex = -1;
    opSelect.hidden = true;
    opSelect.setAttribute('aria-hidden', 'true');

    Object.keys(ops).forEach(function(key) {
      var opt = document.createElement('option');
      opt.value = key;
      opt.textContent = ops[key].title;
      if (key === pctState.op) opt.selected = true;
      opSelect.appendChild(opt);
    });

    opSelect.addEventListener('change', function() {
      triggerHaptic(10);
      selectOperation(opSelect.value, true, false);
    });

    dropdown.appendChild(opSelect);
    opCard.appendChild(dropdown);
    container.appendChild(opCard);

    // 2. Values Input Card
    var valCard = document.createElement('div');
    valCard.className = 'bento-card';
    valCard.id = 'pctValCard';

    var valTop = document.createElement('div');
    valTop.className = 'card-top pct-card-top';

    var valTitle = document.createElement('span');
    valTitle.className = 'pct-card-heading';
    valTitle.textContent = 'ЗНАЧЕНИЯ ДЛЯ РАСЧЁТА';
    valTop.appendChild(valTitle);

    var btnGroup = document.createElement('div');
    btnGroup.className = 'pct-header-actions';

    var signBtn = document.createElement('button');
    signBtn.type = 'button';
    signBtn.id = 'pctSignToggleBtn';
    signBtn.className = 'pct-tool-btn';
    signBtn.title = 'Сменить знак (±)';
    signBtn.setAttribute('aria-label', 'Сменить знак активного поля');
    signBtn.textContent = '±';
    signBtn.addEventListener('click', toggleActiveSign);
    btnGroup.appendChild(signBtn);

    var swapBtn = document.createElement('button');
    swapBtn.type = 'button';
    swapBtn.id = 'pctSwapBtn';
    swapBtn.className = 'swap-btn';
    swapBtn.title = 'Поменять местами';
    swapBtn.setAttribute('aria-label', 'Поменять местами значения');
    setPctBtnContent(swapBtn, 'swap', '', 15);
    swapBtn.addEventListener('click', function() {
      if (stateRef.percent.op === '9') return;
      clearTimeout(debounceTimer);
      clearTimeout(historyTimer);
      var tmp = stateRef.percent.v1;
      stateRef.percent.v1 = stateRef.percent.v2;
      stateRef.percent.v2 = tmp;
      triggerHaptic(15);
      var input1 = document.getElementById('pctInput1');
      var input2 = document.getElementById('pctInput2');
      if (input1) input1.value = stateRef.percent.v1;
      if (input2) input2.value = stateRef.percent.v2;
      notifyChange();
      UiPercent.calculate(false);
    });
    btnGroup.appendChild(swapBtn);

    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'clear-pct-btn';
    clearBtn.title = 'Очистить значения';
    clearBtn.setAttribute('aria-label', 'Очистить значения');
    clearBtn.textContent = 'Очистить';
    clearBtn.addEventListener('click', function() {
      clearTimeout(debounceTimer);
      clearTimeout(historyTimer);
      lastResult = null;
      stateRef.percent.v1 = '';
      stateRef.percent.v2 = '';
      stateRef.percent.monthlyAdd = '';
      var input1 = document.getElementById('pctInput1');
      var input2 = document.getElementById('pctInput2');
      var addInput = document.getElementById('pctMonthlyAddInput');
      if (input1) {
        input1.value = '';
        input1.focus();
      }
      if (input2) input2.value = '';
      if (addInput) addInput.value = '';
      hideResultCard();
      triggerHaptic(10);
      notifyChange();
      UiPercent.calculate(true);
    });
    btnGroup.appendChild(clearBtn);

    valTop.appendChild(btnGroup);
    valCard.appendChild(valTop);

    // Percent Quick Presets Strip
    var presetsStrip = document.createElement('div');
    presetsStrip.className = 'pct-chips-strip pct-presets-strip';
    presetsStrip.id = 'pctPresetsStrip';
    presetsStrip.setAttribute('role', 'group');
    presetsStrip.setAttribute('aria-label', 'Быстрые проценты');
    PCT_PRESETS.forEach(function(val) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'pct-chip-btn';
      chip.dataset.preset = val;
      chip.textContent = val + '%';
      presetsStrip.appendChild(chip);
    });
    presetsStrip.addEventListener('click', function(e) {
      var chip = e.target.closest('[data-preset]');
      if (!chip) return;
      var presetVal = chip.dataset.preset;
      var opId = stateRef.percent.op;
      var targetId = opId === '1' ? 'pctInput1' : 'pctInput2';
      var targetEl = document.getElementById(targetId);
      if (opId === '1') {
        stateRef.percent.v1 = presetVal;
      } else {
        stateRef.percent.v2 = presetVal;
      }
      if (targetEl) {
        targetEl.value = presetVal;
      }
      lastFocusedInputId = targetId;
      triggerHaptic(10);
      notifyChange();
      UiPercent.calculate(false);
    });
    valCard.appendChild(presetsStrip);

    // Inputs Grid
    var inputsGrid = document.createElement('div');
    inputsGrid.className = 'pct-inputs-grid';
    inputsGrid.id = 'pctInputsGrid';

    // Cell 1
    var cell1 = document.createElement('div');
    cell1.className = 'input-cell';
    cell1.id = 'pctCell1';

    var label1 = document.createElement('label');
    label1.className = 'pct-field-label';
    label1.id = 'pctLabel1';
    label1.htmlFor = 'pctInput1';
    label1.textContent = 'ЧИСЛО 1';
    cell1.appendChild(label1);

    var wrap1 = document.createElement('div');
    wrap1.className = 'input-with-addon';
    wrap1.id = 'pctIn1Wrapper';

    var in1 = document.createElement('input');
    in1.type = 'text';
    in1.inputMode = 'decimal';
    in1.className = 'app-input';
    in1.id = 'pctInput1';
    in1.maxLength = 20;
    in1.value = pctState.v1 || '';
    in1.placeholder = '0';
    in1.addEventListener('focus', function() { lastFocusedInputId = 'pctInput1'; });
    in1.addEventListener('input', function() {
      stateRef.percent.v1 = in1.value.slice(0, 20);
      notifyChange();
      scheduleRecalc();
    });
    in1.addEventListener('blur', commitPendingHistory);
    wrap1.appendChild(in1);

    var addon1 = document.createElement('span');
    addon1.className = 'input-addon';
    addon1.id = 'pctAddon1';
    wrap1.appendChild(addon1);
    cell1.appendChild(wrap1);
    inputsGrid.appendChild(cell1);

    // Operator Chip
    var sepChip = document.createElement('div');
    sepChip.className = 'pct-operator-chip';
    sepChip.id = 'pctSepChip';
    sepChip.textContent = 'от';
    inputsGrid.appendChild(sepChip);

    // Cell 2
    var cell2 = document.createElement('div');
    cell2.className = 'input-cell';
    cell2.id = 'pctCell2';

    var label2 = document.createElement('label');
    label2.className = 'pct-field-label';
    label2.id = 'pctLabel2';
    label2.htmlFor = 'pctInput2';
    label2.textContent = 'ЧИСЛО 2';
    cell2.appendChild(label2);

    var wrap2 = document.createElement('div');
    wrap2.className = 'input-with-addon';
    wrap2.id = 'pctIn2Wrapper';

    var in2 = document.createElement('input');
    in2.type = 'text';
    in2.inputMode = 'decimal';
    in2.className = 'app-input';
    in2.id = 'pctInput2';
    in2.maxLength = 20;
    in2.value = pctState.v2 || '';
    in2.placeholder = '0';
    in2.addEventListener('focus', function() { lastFocusedInputId = 'pctInput2'; });
    in2.addEventListener('input', function() {
      stateRef.percent.v2 = in2.value.slice(0, 20);
      notifyChange();
      scheduleRecalc();
    });
    in2.addEventListener('blur', commitPendingHistory);
    wrap2.appendChild(in2);

    var addon2 = document.createElement('span');
    addon2.className = 'input-addon';
    addon2.id = 'pctAddon2';
    wrap2.appendChild(addon2);

    // NDS mode dropdown (operation 9)
    var ndsSelect = document.createElement('select');
    ndsSelect.className = 'app-select is-hidden';
    ndsSelect.id = 'pctNdsSelect';
    ndsSelect.hidden = true;
    ndsSelect.setAttribute('aria-label', 'Режим расчёта НДС');

    var ndsOpt1 = document.createElement('option');
    ndsOpt1.value = '1';
    ndsSelect.appendChild(ndsOpt1);

    var ndsOpt2 = document.createElement('option');
    ndsOpt2.value = '2';
    ndsSelect.appendChild(ndsOpt2);

    ndsSelect.value = String(pctState.ndsMode || 1);
    ndsSelect.addEventListener('change', function() {
      stateRef.percent.ndsMode = parseInt(ndsSelect.value, 10) === 2 ? 2 : 1;
      notifyChange();
      UiPercent.calculate(false);
    });
    wrap2.appendChild(ndsSelect);

    cell2.appendChild(wrap2);
    inputsGrid.appendChild(cell2);
    valCard.appendChild(inputsGrid);

    // NDS Rate Strip (Operation 9: 22/20/10/7/5%)
    var ndsRateStrip = document.createElement('div');
    ndsRateStrip.className = 'pct-chips-strip pct-nds-rate-strip is-hidden';
    ndsRateStrip.id = 'pctNdsRateStrip';
    ndsRateStrip.hidden = true;
    ndsRateStrip.setAttribute('role', 'group');
    ndsRateStrip.setAttribute('aria-label', 'Ставка НДС');

    NDS_RATES.forEach(function(rate) {
      var rateBtn = document.createElement('button');
      rateBtn.type = 'button';
      rateBtn.className = 'pct-chip-btn';
      rateBtn.dataset.ndsRate = String(rate);
      rateBtn.textContent = rate + '%';
      ndsRateStrip.appendChild(rateBtn);
    });

    ndsRateStrip.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-nds-rate]');
      if (!btn) return;
      var newRate = parseInt(btn.dataset.ndsRate, 10);
      if (NDS_RATES.indexOf(newRate) === -1) return;
      stateRef.percent.ndsRate = newRate;
      triggerHaptic(10);
      syncNdsControls();
      syncDropdownTrigger();
      notifyChange();
      UiPercent.calculate(false);
    });
    valCard.appendChild(ndsRateStrip);

    // Deposit Term Row (Operation 11)
    var monthsRow = document.createElement('div');
    monthsRow.className = 'pct-months-row is-hidden';
    monthsRow.id = 'pctMonthsRow';
    monthsRow.hidden = true;

    var monthsLabel = document.createElement('label');
    monthsLabel.className = 'pct-round-label';
    monthsLabel.htmlFor = 'pctMonthsInput';
    monthsLabel.textContent = 'Срок вклада (мес.):';
    monthsRow.appendChild(monthsLabel);

    var monthsInput = document.createElement('input');
    monthsInput.type = 'number';
    monthsInput.min = '1';
    monthsInput.max = '600';
    monthsInput.step = '1';
    monthsInput.inputMode = 'numeric';
    monthsInput.className = 'app-input pct-months-input';
    monthsInput.id = 'pctMonthsInput';
    monthsInput.value = String(pctState.months || 12);
    rawMonthsInput = monthsInput.value;
    monthsInput.addEventListener('input', function() {
      rawMonthsInput = monthsInput.value;
      var parsed = window.CalcCore ? window.CalcCore.parseNum(monthsInput.value) : parseInt(monthsInput.value, 10);
      if (typeof parsed === 'number' && isFinite(parsed) && Number.isInteger(parsed) && parsed >= 1 && parsed <= 600) {
        stateRef.percent.months = parsed;
        notifyChange();
      }
      scheduleRecalc();
    });
    monthsInput.addEventListener('blur', commitPendingHistory);
    monthsRow.appendChild(monthsInput);
    valCard.appendChild(monthsRow);

    // Deposit Monthly Replenishment Row (Operation 11)
    var monthlyAddRow = document.createElement('div');
    monthlyAddRow.className = 'pct-months-row is-hidden';
    monthlyAddRow.id = 'pctMonthlyAddRow';
    monthlyAddRow.hidden = true;

    var monthlyAddLabel = document.createElement('label');
    monthlyAddLabel.className = 'pct-round-label';
    monthlyAddLabel.htmlFor = 'pctMonthlyAddInput';
    monthlyAddLabel.textContent = 'Пополнение (₽/мес.):';
    monthlyAddRow.appendChild(monthlyAddLabel);

    var monthlyAddInput = document.createElement('input');
    monthlyAddInput.type = 'text';
    monthlyAddInput.inputMode = 'decimal';
    monthlyAddInput.className = 'app-input pct-months-input';
    monthlyAddInput.id = 'pctMonthlyAddInput';
    monthlyAddInput.maxLength = 20;
    monthlyAddInput.value = pctState.monthlyAdd || '';
    monthlyAddInput.placeholder = '0';
    monthlyAddInput.addEventListener('input', function() {
      stateRef.percent.monthlyAdd = monthlyAddInput.value.slice(0, 20);
      notifyChange();
      scheduleRecalc();
    });
    monthlyAddInput.addEventListener('blur', commitPendingHistory);
    monthlyAddRow.appendChild(monthlyAddInput);
    valCard.appendChild(monthlyAddRow);

    // Deposit Compounding Mode Strip (Operation 11)
    var compModeStrip = document.createElement('div');
    compModeStrip.className = 'pct-chips-strip pct-comp-mode-strip is-hidden';
    compModeStrip.id = 'pctCompModeStrip';
    compModeStrip.hidden = true;
    compModeStrip.setAttribute('role', 'group');
    compModeStrip.setAttribute('aria-label', 'Капитализация вклада');

    COMP_MODES.forEach(function(mode) {
      var modeBtn = document.createElement('button');
      modeBtn.type = 'button';
      modeBtn.className = 'pct-chip-btn';
      modeBtn.dataset.compMode = mode.key;
      modeBtn.textContent = mode.label;
      compModeStrip.appendChild(modeBtn);
    });

    compModeStrip.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-comp-mode]');
      if (!btn) return;
      stateRef.percent.compMode = btn.dataset.compMode;
      triggerHaptic(10);
      syncCompModeControls();
      notifyChange();
      UiPercent.calculate(false);
    });
    valCard.appendChild(compModeStrip);

    // Rounding & Decimals Controls
    var roundRow = document.createElement('div');
    roundRow.className = 'pct-round-row';

    var roundLabel = document.createElement('label');
    roundLabel.className = 'pct-round-label';
    roundLabel.htmlFor = 'pctRoundSelect';
    roundLabel.textContent = 'Округлять до:';
    roundRow.appendChild(roundLabel);

    var roundSelect = document.createElement('select');
    roundSelect.id = 'pctRoundSelect';
    roundSelect.className = 'app-select pct-round-select';
    [0, 1, 2, 3, 4].forEach(function(d) {
      var rOpt = document.createElement('option');
      rOpt.value = String(d);
      rOpt.textContent = String(d);
      if (d === pctState.round) rOpt.selected = true;
      roundSelect.appendChild(rOpt);
    });

    roundSelect.addEventListener('change', function() {
      clearTimeout(debounceTimer);
      clearTimeout(historyTimer);
      stateRef.percent.round = parseInt(roundSelect.value, 10);
      notifyChange();
      UiPercent.calculate(true);
    });
    roundRow.appendChild(roundSelect);

    var signsLabel = document.createElement('span');
    signsLabel.className = 'pct-signs-label';
    signsLabel.textContent = 'знаков после запятой';
    roundRow.appendChild(signsLabel);

    valCard.appendChild(roundRow);
    container.appendChild(valCard);

    // 3. Result Card
    var resCard = document.createElement('div');
    resCard.className = 'percent-result-card';
    resCard.id = 'pctResultCard';
    resCard.hidden = true;

    var resVal = document.createElement('div');
    resVal.className = 'percent-result-val';
    resVal.id = 'pctResultVal';
    resVal.setAttribute('aria-live', 'polite');
    resVal.textContent = '0';
    resCard.appendChild(resVal);

    var formulaBox = document.createElement('div');
    formulaBox.className = 'formula-display';
    formulaBox.id = 'pctFormulaBox';
    resCard.appendChild(formulaBox);

    var stepBox = document.createElement('div');
    stepBox.className = 'step-explanation';
    stepBox.id = 'pctStepBox';
    resCard.appendChild(stepBox);

    // Deposit Schedule Accordion (Op 11)
    var scheduleDetails = document.createElement('details');
    scheduleDetails.id = 'pctDepositSchedule';
    scheduleDetails.className = 'deposit-schedule is-hidden';
    scheduleDetails.hidden = true;
    var scheduleSummary = document.createElement('summary');
    scheduleSummary.className = 'deposit-schedule-summary';
    scheduleSummary.textContent = 'График по месяцам';
    scheduleDetails.appendChild(scheduleSummary);
    var scheduleWrap = document.createElement('div');
    scheduleWrap.className = 'deposit-schedule-wrap';
    scheduleDetails.appendChild(scheduleWrap);
    resCard.appendChild(scheduleDetails);

    var resActions = document.createElement('div');
    resActions.className = 'pct-result-actions';

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'pctCopyBtn';
    copyBtn.className = 'copy-result-btn';
    setPctBtnContent(copyBtn, 'copy', 'Скопировать', 14);
    copyBtn.addEventListener('click', copyResult);
    resActions.appendChild(copyBtn);

    var useResultBtn = document.createElement('button');
    useResultBtn.type = 'button';
    useResultBtn.id = 'pctUseResultBtn';
    useResultBtn.className = 'copy-result-btn';
    useResultBtn.setAttribute('aria-label', 'Подставить результат в первое поле');
    setPctBtnContent(useResultBtn, 'chain', 'В поле 1', 14);
    useResultBtn.addEventListener('click', useResultInInput1);
    resActions.appendChild(useResultBtn);

    var shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.id = 'pctShareBtn';
    shareBtn.className = 'copy-result-btn';
    shareBtn.setAttribute('aria-label', 'Поделиться расчётом');
    setPctBtnContent(shareBtn, 'share', 'Поделиться', 14);
    shareBtn.addEventListener('click', shareResult);
    resActions.appendChild(shareBtn);

    resCard.appendChild(resActions);
    container.appendChild(resCard);

    // 4. History Section
    var histSection = document.createElement('div');
    histSection.className = 'history-section';
    histSection.id = 'pctHistorySection';
    container.appendChild(histSection);

    syncDropdownTrigger();
    syncNdsControls();
    syncCompModeControls();
    updateFormLayout();
    renderHistory();
    UiPercent.calculate(true);
  };

  function hideResultCard() {
    var resCard = document.getElementById('pctResultCard');
    if (resCard) {
      resCard.classList.remove('visible');
      resCard.hidden = true;
    }
    hideDepositSchedule();
  }

  function showResultCard() {
    var resCard = document.getElementById('pctResultCard');
    if (resCard) {
      resCard.hidden = false;
      resCard.classList.add('visible');
    }
  }

  function hideDepositSchedule() {
    var details = document.getElementById('pctDepositSchedule');
    if (!details) return;
    details.hidden = true;
    details.classList.add('is-hidden');
    details.open = false;
    var wrap = details.querySelector('.deposit-schedule-wrap');
    if (wrap) wrap.textContent = '';
  }

  function renderDepositSchedule(schedule, decimals) {
    var details = document.getElementById('pctDepositSchedule');
    if (!details || !window.CalcCore) return;
    if (!Array.isArray(schedule) || !schedule.length) {
      hideDepositSchedule();
      return;
    }

    var summary = details.querySelector('.deposit-schedule-summary');
    if (summary) {
      summary.textContent = 'График по месяцам (' + schedule.length + ' мес.)';
    }

    var wrap = details.querySelector('.deposit-schedule-wrap');
    if (!wrap) return;
    wrap.textContent = '';

    var table = document.createElement('table');
    table.className = 'deposit-schedule-table';

    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');
    ['Мес.', 'Внесено', 'Проценты', 'Итого'].forEach(function(colTitle) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.textContent = colTitle;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var d = typeof decimals === 'number' && isFinite(decimals) ? decimals : 2;
    schedule.forEach(function(row) {
      var tr = document.createElement('tr');
      var cells = [
        String(row.month),
        window.CalcCore.formatNum(row.invested, d),
        window.CalcCore.formatNum(row.interest, d),
        window.CalcCore.formatNum(row.balance, d)
      ];
      cells.forEach(function(valText) {
        var td = document.createElement('td');
        td.textContent = valText;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);

    details.hidden = false;
    details.classList.remove('is-hidden');
  }

  function useResultInInput1() {
    if (!lastResult || typeof lastResult.rounded !== 'number' || !isFinite(lastResult.rounded) || !window.CalcCore) {
      return;
    }
    clearTimeout(debounceTimer);
    clearTimeout(historyTimer);

    var formatted = window.CalcCore.formatNum(lastResult.rounded, stateRef.percent.round)
      .replace(/[\s\u00A0\u202F]/g, '');

    stateRef.percent.v1 = formatted;
    stateRef.percent.v2 = '';
    lastResult = null;

    var in1 = document.getElementById('pctInput1');
    var in2 = document.getElementById('pctInput2');
    if (in1) in1.value = formatted;
    if (in2) in2.value = '';

    triggerHaptic(10);
    notifyChange();
    UiPercent.calculate(true);

    if (stateRef.percent.op === '9') {
      if (in1) in1.focus();
    } else if (in2) {
      in2.focus();
    }
  }

  function toggleActiveSign() {
    var opId = stateRef.percent.op;
    var targetId = (opId === '9' || lastFocusedInputId !== 'pctInput2') ? 'pctInput1' : 'pctInput2';
    var inputEl = document.getElementById(targetId);
    if (!inputEl) return;

    var cur = String(inputEl.value || '');
    var next;
    if (!cur) {
      next = '-';
    } else if (cur.charAt(0) === '-') {
      next = cur.slice(1);
    } else {
      next = ('-' + cur).slice(0, 20);
    }
    inputEl.value = next;
    if (targetId === 'pctInput1') {
      stateRef.percent.v1 = next;
    } else {
      stateRef.percent.v2 = next;
    }
    triggerHaptic(10);
    notifyChange();
    UiPercent.calculate(true);
    inputEl.focus();
  }

  function syncNdsControls() {
    var rate = stateRef.percent.ndsRate || 22;
    var ndsSelect = document.getElementById('pctNdsSelect');
    if (ndsSelect && ndsSelect.options.length >= 2) {
      ndsSelect.options[0].textContent = 'Выделить НДС ' + rate + '%';
      ndsSelect.options[1].textContent = 'Начислить НДС ' + rate + '%';
      ndsSelect.value = String(stateRef.percent.ndsMode || 1);
    }

    var strip = document.getElementById('pctNdsRateStrip');
    if (strip) {
      strip.querySelectorAll('[data-nds-rate]').forEach(function(btn) {
        var active = parseInt(btn.dataset.ndsRate, 10) === rate;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function syncCompModeControls() {
    var mode = stateRef.percent.compMode || 'monthly';
    var strip = document.getElementById('pctCompModeStrip');
    if (strip) {
      strip.querySelectorAll('[data-comp-mode]').forEach(function(btn) {
        var active = btn.dataset.compMode === mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function syncAllFromState() {
    ensurePercentDefaults();
    var pctState = stateRef.percent;

    var opSelect = document.getElementById('pctOpSelect');
    if (opSelect) opSelect.value = pctState.op;

    var in1 = document.getElementById('pctInput1');
    var in2 = document.getElementById('pctInput2');
    var roundSelect = document.getElementById('pctRoundSelect');

    if (in1) in1.value = pctState.v1 || '';
    if (in2) in2.value = pctState.v2 || '';
    if (roundSelect) roundSelect.value = String(pctState.round);

    syncDropdownTrigger();
    syncNdsControls();
    syncCompModeControls();
    updateFormLayout();
    renderHistory();
    UiPercent.calculate(true);
  }

  function updateFormLayout() {
    var opId = stateRef.percent.op;
    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};
    var opMeta = Object.prototype.hasOwnProperty.call(ops, opId) ? ops[opId] : null;
    if (!opMeta) return;

    var lbl1 = document.getElementById('pctLabel1');
    var wrap1 = document.getElementById('pctIn1Wrapper');
    var in1 = document.getElementById('pctInput1');
    var addon1 = document.getElementById('pctAddon1');
    var sep = document.getElementById('pctSepChip');
    var lbl2 = document.getElementById('pctLabel2');
    var wrap2 = document.getElementById('pctIn2Wrapper');
    var in2 = document.getElementById('pctInput2');
    var addon2 = document.getElementById('pctAddon2');
    var ndsSelect = document.getElementById('pctNdsSelect');
    var ndsRateStrip = document.getElementById('pctNdsRateStrip');
    var monthsRow = document.getElementById('pctMonthsRow');
    var monthsInput = document.getElementById('pctMonthsInput');
    var monthlyAddRow = document.getElementById('pctMonthlyAddRow');
    var monthlyAddInput = document.getElementById('pctMonthlyAddInput');
    var compModeStrip = document.getElementById('pctCompModeStrip');
    var presetsStrip = document.getElementById('pctPresetsStrip');
    var swapBtn = document.getElementById('pctSwapBtn');

    if (lbl1) lbl1.textContent = opMeta.label1 || 'ЧИСЛО 1';
    if (in1) in1.placeholder = opMeta.placeholder1 || '0';
    if (addon1) {
      addon1.textContent = opMeta.addon1 || '';
      addon1.classList.toggle('is-hidden', !opMeta.addon1);
    }
    if (wrap1) {
      wrap1.classList.toggle('has-addon', !!opMeta.addon1);
    }

    if (sep) {
      sep.textContent = opMeta.sep || '';
    }

    var isNds = opId === '9';
    var isDeposit = opId === '11';
    var showPresets = PRESET_OPS.indexOf(opId) !== -1;

    if (presetsStrip) {
      presetsStrip.hidden = !showPresets;
      presetsStrip.classList.toggle('is-hidden', !showPresets);
    }

    if (ndsRateStrip) {
      ndsRateStrip.hidden = !isNds;
      ndsRateStrip.classList.toggle('is-hidden', !isNds);
    }

    if (monthsRow) {
      monthsRow.hidden = !isDeposit;
      monthsRow.classList.toggle('is-hidden', !isDeposit);
    }

    if (monthlyAddRow) {
      monthlyAddRow.hidden = !isDeposit;
      monthlyAddRow.classList.toggle('is-hidden', !isDeposit);
    }

    if (monthsInput) {
      monthsInput.value = String(stateRef.percent.months || 12);
      rawMonthsInput = monthsInput.value;
    }

    if (monthlyAddInput) {
      monthlyAddInput.value = stateRef.percent.monthlyAdd || '';
    }

    if (compModeStrip) {
      compModeStrip.hidden = !isDeposit;
      compModeStrip.classList.toggle('is-hidden', !isDeposit);
    }

    if (!isDeposit) {
      hideDepositSchedule();
    }

    if (swapBtn) {
      swapBtn.disabled = isNds;
      swapBtn.hidden = isNds;
      swapBtn.classList.toggle('is-hidden', isNds);
    }

    if (isNds) {
      if (lbl2) {
        lbl2.textContent = 'РЕЖИМ РАСЧЁТА';
        lbl2.htmlFor = 'pctNdsSelect';
      }
      if (in2) {
        in2.hidden = true;
        in2.classList.add('is-hidden');
      }
      if (addon2) addon2.classList.add('is-hidden');
      if (wrap2) wrap2.classList.remove('has-addon');
      if (ndsSelect) {
        ndsSelect.hidden = false;
        ndsSelect.classList.remove('is-hidden');
      }
      syncNdsControls();
    } else {
      if (lbl2) {
        lbl2.textContent = opMeta.label2 || 'ЧИСЛО 2';
        lbl2.htmlFor = 'pctInput2';
      }
      if (in2) {
        in2.hidden = false;
        in2.classList.remove('is-hidden');
        in2.placeholder = opMeta.placeholder2 || '0';
      }
      if (addon2) {
        addon2.textContent = opMeta.addon2 || '';
        addon2.classList.toggle('is-hidden', !opMeta.addon2);
      }
      if (wrap2) {
        wrap2.classList.toggle('has-addon', !!opMeta.addon2);
      }
      if (ndsSelect) {
        ndsSelect.hidden = true;
        ndsSelect.classList.add('is-hidden');
      }
    }
  }

  function recordHistoryEntry(entry) {
    if (!window.StorageManager || !entry) return;
    window.StorageManager.addHistory(entry);
    renderHistory();
  }

  function commitPendingHistory() {
    clearTimeout(historyTimer);
    if (lastResult) {
      recordHistoryEntry(lastResult);
    }
  }

  function scheduleRecalc() {
    clearTimeout(debounceTimer);
    clearTimeout(historyTimer);
    debounceTimer = setTimeout(function() {
      UiPercent.calculate(true);
    }, 120);
    historyTimer = setTimeout(function() {
      if (lastResult) {
        recordHistoryEntry(lastResult);
      }
    }, 1000);
  }

  UiPercent.calculate = function(skipHistory) {
    if (!container || !window.CalcCore) return;

    var pctState = stateRef.percent;
    var opId = pctState.op;

    var resVal = document.getElementById('pctResultVal');
    var formulaBox = document.getElementById('pctFormulaBox');
    var stepBox = document.getElementById('pctStepBox');
    var copyBtn = document.getElementById('pctCopyBtn');
    var useResultBtn = document.getElementById('pctUseResultBtn');
    var shareBtn = document.getElementById('pctShareBtn');

    var v1 = pctState.v1;
    var v2 = opId === '9' ? String(pctState.ndsMode || 1) : pctState.v2;

    if (!v1 || (opId !== '9' && !v2)) {
      lastResult = null;
      hideResultCard();
      return;
    }

    var opt3;
    if (opId === '9') {
      opt3 = { vatRate: pctState.ndsRate || 22 };
    } else if (opId === '11') {
      var monthsEl = document.getElementById('pctMonthsInput');
      var mStr = monthsEl ? monthsEl.value : rawMonthsInput;
      var parsedMonths = (mStr !== null && mStr !== undefined && String(mStr).trim() !== '')
        ? window.CalcCore.parseNum(mStr)
        : NaN;
      opt3 = {
        months: parsedMonths,
        compMode: pctState.compMode || 'monthly',
        monthlyAdd: pctState.monthlyAdd || ''
      };
    }

    var result = window.CalcCore.calcPercent(
      opId,
      v1,
      v2,
      pctState.round,
      opt3
    );

    if (result.error) {
      lastResult = null;
      hideDepositSchedule();
      if (resVal) {
        resVal.textContent = result.error;
        resVal.classList.add('error');
        if (formulaBox) formulaBox.textContent = '';
        if (stepBox) stepBox.textContent = '';
        if (copyBtn) copyBtn.classList.add('is-hidden');
        if (useResultBtn) useResultBtn.classList.add('is-hidden');
        if (shareBtn) shareBtn.classList.add('is-hidden');
        showResultCard();
      }
      return;
    }

    if (resVal && formulaBox && stepBox) {
      resVal.classList.remove('error');
      resVal.textContent = result.display;
      formulaBox.textContent = result.formula;
      stepBox.textContent = result.step;
      if (copyBtn) copyBtn.classList.remove('is-hidden');
      if (useResultBtn) useResultBtn.classList.remove('is-hidden');
      if (shareBtn) shareBtn.classList.remove('is-hidden');

      if (opId === '11' && result.schedule) {
        renderDepositSchedule(result.schedule, pctState.round);
      } else {
        hideDepositSchedule();
      }

      showResultCard();

      lastResult = {
        op: opId,
        display: result.display,
        formula: result.formula,
        rounded: result.rounded,
        v1: v1,
        v2: v2,
        ndsMode: opId === '9' ? (pctState.ndsMode || 1) : undefined,
        ndsRate: opId === '9' ? (pctState.ndsRate || 22) : undefined,
        months: opId === '11' ? (pctState.months || 12) : undefined,
        compMode: opId === '11' ? (pctState.compMode || 'monthly') : undefined,
        monthlyAdd: opId === '11' ? (pctState.monthlyAdd || '') : undefined
      };

      if (!skipHistory) {
        recordHistoryEntry(lastResult);
      }
    }
  };

  function copyResult() {
    var resVal = document.getElementById('pctResultVal');
    if (!resVal) return;
    var text = resVal.textContent;
    commitPendingHistory();
    triggerHaptic(20);
    copyTextWithFeedback(text, 'Результат скопирован: ' + text);
  }

  function shareResult() {
    if (!lastResult) return;
    commitPendingHistory();
    triggerHaptic(15);

    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};
    var opMeta = Object.prototype.hasOwnProperty.call(ops, lastResult.op) ? ops[lastResult.op] : null;
    var title = opMeta ? opMeta.title : 'Calc+ — Проценты';
    var shareText = title + '\n' + (lastResult.formula || lastResult.display);

    shareOrCopy('Calc+ — ' + title, shareText, 'Расчёт скопирован для отправки');
  }

  function renderHistory() {
    var histSection = document.getElementById('pctHistorySection');
    if (!histSection || !window.StorageManager) return;
    histSection.textContent = '';

    var history = window.StorageManager.getHistory();
    if (!history.length) return;

    var details = document.createElement('details');
    details.className = 'history-accordion';

    var summary = document.createElement('summary');
    summary.className = 'history-summary';
    summary.textContent = 'История вычислений (' + history.length + ')';
    details.appendChild(summary);

    var content = document.createElement('div');
    content.className = 'history-content';

    var header = document.createElement('div');
    header.className = 'history-header';

    var title = document.createElement('span');
    title.className = 'history-title';
    title.textContent = 'НЕДАВНИЕ ВЫЧИСЛЕНИЯ';
    header.appendChild(title);

    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'clear-history-btn';
    clearBtn.textContent = 'Очистить историю';
    clearBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      window.StorageManager.clearHistory();
      renderHistory();
    });
    header.appendChild(clearBtn);
    content.appendChild(header);

    history.forEach(function(item) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'history-item';

      var fBox = document.createElement('span');
      fBox.className = 'history-formula';
      fBox.textContent = item.formula || item.display;
      row.appendChild(fBox);

      var rBox = document.createElement('span');
      rBox.className = 'history-result';
      rBox.textContent = item.display;
      row.appendChild(rBox);

      row.addEventListener('click', function() {
        clearTimeout(debounceTimer);
        clearTimeout(historyTimer);
        stateRef.percent.op = item.op;
        stateRef.percent.v1 = item.v1;
        stateRef.percent.v2 = item.op === '9' ? '' : item.v2;
        if (item.op === '9') {
          stateRef.percent.ndsMode = item.ndsMode === 2 ? 2 : 1;
          if (NDS_RATES.indexOf(item.ndsRate) !== -1) {
            stateRef.percent.ndsRate = item.ndsRate;
          }
        }
        if (item.op === '11') {
          if (item.months) stateRef.percent.months = item.months;
          if (item.compMode && ['monthly', 'yearly', 'simple'].indexOf(item.compMode) !== -1) {
            stateRef.percent.compMode = item.compMode;
          }
          stateRef.percent.monthlyAdd = typeof item.monthlyAdd === 'string' ? item.monthlyAdd : '';
        }
        pushRecentOp(item.op);
        triggerHaptic(15);
        notifyChange();
        syncAllFromState();
      });

      content.appendChild(row);
    });

    details.appendChild(content);
    histSection.appendChild(details);
  }

  root.UiPercent = UiPercent;

})(typeof window !== 'undefined' ? window : this);
