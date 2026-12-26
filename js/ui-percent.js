/**
 * Percent Calculator UI Controller
 * 12 Operations, instant debounced calculation, step-by-step formula explanations,
 * swap button, copy result, and calculation history.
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

  UiPercent.init = function(mountEl, state, onChangeCallback) {
    container = mountEl;
    stateRef = state;
    onStateChange = onChangeCallback;

    UiPercent.render();
  };

  function triggerHaptic(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) {}
    }
  }

  function notifyChange() {
    if (typeof onStateChange === 'function') {
      onStateChange(stateRef);
    }
  }

  UiPercent.render = function() {
    if (!container) return;
    container.textContent = '';

    var pctState = stateRef.percent;

    // Operation Selector Card
    var opCard = document.createElement('div');
    opCard.className = 'bento-card';

    var opLabel = document.createElement('label');
    opLabel.className = 'pct-card-heading';
    opLabel.htmlFor = 'pctOpSelect';
    opLabel.textContent = 'ЧТО ВЫЧИСЛИТЬ';
    opCard.appendChild(opLabel);

    var opSelect = document.createElement('select');
    opSelect.className = 'app-select';
    opSelect.id = 'pctOpSelect';

    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};
    Object.keys(ops).forEach(function(key) {
      var opt = document.createElement('option');
      opt.value = key;
      opt.textContent = ops[key].title;
      if (key === pctState.op) opt.selected = true;
      opSelect.appendChild(opt);
    });

    opSelect.addEventListener('change', function() {
      clearTimeout(debounceTimer);
      clearTimeout(historyTimer);
      lastResult = null;
      pctState.op = opSelect.value;
      triggerHaptic(10);
      notifyChange();
      updateFormLayout();
      UiPercent.calculate(true);
    });
    opCard.appendChild(opSelect);
    container.appendChild(opCard);

    // Values Input Card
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

    var swapBtn = document.createElement('button');
    swapBtn.type = 'button';
    swapBtn.id = 'pctSwapBtn';
    swapBtn.className = 'swap-btn';
    swapBtn.title = 'Поменять местами';
    swapBtn.setAttribute('aria-label', 'Поменять местами значения');
    swapBtn.textContent = '⇄';
    swapBtn.addEventListener('click', function() {
      if (pctState.op === '9') return;
      clearTimeout(debounceTimer);
      clearTimeout(historyTimer);
      var tmp = pctState.v1;
      pctState.v1 = pctState.v2;
      pctState.v2 = tmp;
      triggerHaptic(15);
      var in1 = document.getElementById('pctInput1');
      var in2 = document.getElementById('pctInput2');
      if (in1) in1.value = pctState.v1;
      if (in2) in2.value = pctState.v2;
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
      pctState.v1 = '';
      pctState.v2 = '';
      var in1 = document.getElementById('pctInput1');
      var in2 = document.getElementById('pctInput2');
      if (in1) {
        in1.value = '';
        in1.focus();
      }
      if (in2) in2.value = '';
      var resCard = document.getElementById('pctResultCard');
      if (resCard) resCard.classList.remove('visible');
      triggerHaptic(10);
      notifyChange();
      UiPercent.calculate(true);
    });
    btnGroup.appendChild(clearBtn);

    valTop.appendChild(btnGroup);
    valCard.appendChild(valTop);

    // Inputs Grid (2 balanced columns with operator in between)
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

    var in1 = document.createElement('input');
    in1.type = 'text';
    in1.inputMode = 'decimal';
    in1.className = 'app-input';
    in1.id = 'pctInput1';
    in1.value = pctState.v1 || '';
    in1.placeholder = '0';
    in1.addEventListener('input', function() {
      pctState.v1 = in1.value;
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

    // Operator / Separator Chip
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
    in2.value = pctState.v2 || '';
    in2.placeholder = '0';
    in2.addEventListener('input', function() {
      pctState.v2 = in2.value;
      notifyChange();
      scheduleRecalc();
    });
    in2.addEventListener('blur', commitPendingHistory);
    wrap2.appendChild(in2);

    var addon2 = document.createElement('span');
    addon2.className = 'input-addon';
    addon2.id = 'pctAddon2';
    wrap2.appendChild(addon2);

    // Alternative dropdown for NDS mode (operation 9)
    var ndsSelect = document.createElement('select');
    ndsSelect.className = 'app-select is-hidden';
    ndsSelect.id = 'pctNdsSelect';
    ndsSelect.setAttribute('aria-label', 'Режим расчёта НДС');

    var ndsOpt1 = document.createElement('option');
    ndsOpt1.value = '1';
    ndsOpt1.textContent = 'Выделить НДС 20%';
    ndsSelect.appendChild(ndsOpt1);

    var ndsOpt2 = document.createElement('option');
    ndsOpt2.value = '2';
    ndsOpt2.textContent = 'Начислить НДС 20%';
    ndsSelect.appendChild(ndsOpt2);

    ndsSelect.value = String(pctState.ndsMode || 1);
    ndsSelect.addEventListener('change', function() {
      pctState.ndsMode = parseInt(ndsSelect.value, 10);
      notifyChange();
      UiPercent.calculate(false);
    });
    wrap2.appendChild(ndsSelect);

    cell2.appendChild(wrap2);
    inputsGrid.appendChild(cell2);

    valCard.appendChild(inputsGrid);

    // Deposit Term Row (Operation 11: Compound Interest)
    var monthsRow = document.createElement('div');
    monthsRow.className = 'pct-months-row is-hidden';
    monthsRow.id = 'pctMonthsRow';

    var monthsLabel = document.createElement('label');
    monthsLabel.className = 'pct-round-label';
    monthsLabel.htmlFor = 'pctMonthsInput';
    monthsLabel.textContent = 'Срок вклада (мес.):';
    monthsRow.appendChild(monthsLabel);

    var monthsInput = document.createElement('input');
    monthsInput.type = 'number';
    monthsInput.min = '1';
    monthsInput.max = '600';
    monthsInput.className = 'app-input pct-months-input';
    monthsInput.id = 'pctMonthsInput';
    monthsInput.value = String(pctState.months || 12);
    rawMonthsInput = monthsInput.value;
    monthsInput.addEventListener('input', function() {
      rawMonthsInput = monthsInput.value;
      var m = parseInt(monthsInput.value, 10);
      if (!isNaN(m) && m >= 1 && m <= 600) {
        pctState.months = m;
        notifyChange();
      }
      scheduleRecalc();
    });
    monthsInput.addEventListener('blur', commitPendingHistory);
    monthsRow.appendChild(monthsInput);

    valCard.appendChild(monthsRow);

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
      pctState.round = parseInt(roundSelect.value, 10);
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

    // Result Card
    var resCard = document.createElement('div');
    resCard.className = 'percent-result-card';
    resCard.id = 'pctResultCard';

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

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'pctCopyBtn';
    copyBtn.className = 'copy-result-btn';
    copyBtn.textContent = '📋 Скопировать результат';
    copyBtn.addEventListener('click', copyResult);
    resCard.appendChild(copyBtn);

    container.appendChild(resCard);

    // History Section
    var histSection = document.createElement('div');
    histSection.className = 'history-section';
    histSection.id = 'pctHistorySection';
    container.appendChild(histSection);

    updateFormLayout();
    renderHistory();
    UiPercent.calculate(true);
  };

  function updateFormLayout() {
    var opId = stateRef.percent.op;
    var ops = window.CalcCore ? window.CalcCore.PERCENT_OPERATIONS : {};
    var opMeta = Object.prototype.hasOwnProperty.call(ops, opId) ? ops[opId] : null;
    if (!opMeta) return;

    var lbl1 = document.getElementById('pctLabel1');
    var in1 = document.getElementById('pctInput1');
    var addon1 = document.getElementById('pctAddon1');

    var sep = document.getElementById('pctSepChip');

    var lbl2 = document.getElementById('pctLabel2');
    var in2 = document.getElementById('pctInput2');
    var addon2 = document.getElementById('pctAddon2');
    var ndsSelect = document.getElementById('pctNdsSelect');
    var monthsRow = document.getElementById('pctMonthsRow');
    var swapBtn = document.getElementById('pctSwapBtn');

    if (lbl1) lbl1.textContent = opMeta.label1 || 'ЧИСЛО 1';
    if (in1) in1.placeholder = opMeta.placeholder1 || '0';
    if (addon1) {
      addon1.textContent = opMeta.addon1 || '';
      addon1.classList.toggle('is-hidden', !opMeta.addon1);
    }

    if (sep) {
      sep.textContent = opMeta.operator || opMeta.sep || '';
    }

    if (monthsRow) {
      monthsRow.classList.toggle('is-hidden', opId !== '11');
    }

    if (swapBtn) {
      var hideSwap = opId === '9';
      swapBtn.disabled = hideSwap;
      swapBtn.classList.toggle('is-hidden', hideSwap);
    }

    if (opId === '9') {
      // NDS mode: hide input2 & addon2, show NDS select in cell2
      if (lbl2) {
        lbl2.textContent = 'РЕЖИМ РАСЧЁТА';
        lbl2.htmlFor = 'pctNdsSelect';
      }
      if (in2) in2.classList.add('is-hidden');
      if (addon2) addon2.classList.add('is-hidden');
      if (ndsSelect) ndsSelect.classList.remove('is-hidden');
    } else {
      if (lbl2) {
        lbl2.textContent = opMeta.label2 || 'ЧИСЛО 2';
        lbl2.htmlFor = 'pctInput2';
      }
      if (in2) {
        in2.classList.remove('is-hidden');
        in2.placeholder = opMeta.placeholder2 || '0';
      }
      if (addon2) {
        addon2.textContent = opMeta.addon2 || '';
        addon2.classList.toggle('is-hidden', !opMeta.addon2);
      }
      if (ndsSelect) ndsSelect.classList.add('is-hidden');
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

    var resCard = document.getElementById('pctResultCard');
    var resVal = document.getElementById('pctResultVal');
    var formulaBox = document.getElementById('pctFormulaBox');
    var stepBox = document.getElementById('pctStepBox');
    var copyBtn = document.getElementById('pctCopyBtn');

    var v1 = pctState.v1;
    var v2 = opId === '9' ? String(pctState.ndsMode || 1) : pctState.v2;

    if (!v1 || (opId !== '9' && !v2)) {
      lastResult = null;
      if (resCard) resCard.classList.remove('visible');
      return;
    }

    var monthsArg = pctState.months || 12;
    if (opId === '11') {
      var monthsEl = document.getElementById('pctMonthsInput');
      var mStr = monthsEl ? monthsEl.value : rawMonthsInput;
      if (mStr !== null && mStr !== undefined && String(mStr).trim() !== '') {
        monthsArg = window.CalcCore.parseNum(mStr);
      } else {
        monthsArg = NaN;
      }
    }

    var result = window.CalcCore.calcPercent(
      opId,
      v1,
      v2,
      pctState.round,
      monthsArg
    );

    if (result.error) {
      lastResult = null;
      if (resCard && resVal) {
        resVal.textContent = result.error;
        resVal.classList.add('error');
        if (formulaBox) formulaBox.textContent = '';
        if (stepBox) stepBox.textContent = '';
        if (copyBtn) copyBtn.classList.add('is-hidden');
        resCard.classList.add('visible');
      }
      return;
    }

    if (resCard && resVal && formulaBox && stepBox) {
      resVal.classList.remove('error');
      resVal.textContent = result.display;
      formulaBox.textContent = result.formula;
      stepBox.textContent = result.step;
      if (copyBtn) copyBtn.classList.remove('is-hidden');
      resCard.classList.add('visible');

      lastResult = {
        op: opId,
        display: result.display,
        formula: result.formula,
        v1: v1,
        v2: v2,
        ndsMode: opId === '9' ? (pctState.ndsMode || 1) : undefined,
        months: opId === '11' ? (pctState.months || 12) : undefined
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

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        showToast('Результат скопирован: ' + text);
      }).catch(function() {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'sr-copy-buffer';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Результат скопирован: ' + text);
    } catch (e) {}
    document.body.removeChild(ta);
  }

  function showToast(msg) {
    if (window.App && typeof window.App.showToast === 'function') {
      window.App.showToast(msg);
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
        if (item.op === '9' && item.ndsMode) {
          stateRef.percent.ndsMode = item.ndsMode === 2 ? 2 : 1;
        }
        if (item.op === '11' && item.months) {
          stateRef.percent.months = item.months;
        }
        triggerHaptic(15);
        notifyChange();
        UiPercent.render();
      });

      content.appendChild(row);
    });

    details.appendChild(content);
    histSection.appendChild(details);
  }

  root.UiPercent = UiPercent;

})(typeof window !== 'undefined' ? window : this);