/**
 * Shared Browser Utilities for Calc+ v2.7.0
 * Haptics, toast notifications, clipboard/Web Share helpers, SVG icon factory, and URL-safe Base64 codec.
 */
(function(root) {
  'use strict';

  var localToastTimer = null;
  var MAX_SHARE_PAYLOAD_LEN = 1500;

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

  function showToast(msg, durationMs) {
    if (root.App && typeof root.App.showToast === 'function') {
      root.App.showToast(msg, durationMs);
      return;
    }
    if (typeof document === 'undefined') return;
    var toast = document.getElementById('globalToast');
    if (!toast) return;
    var toastText = toast.querySelector('.toast-text');
    var actionEl = toast.querySelector('.toast-action-btn');
    if (toastText) toastText.textContent = String(msg || '');
    if (actionEl) actionEl.classList.add('is-hidden');
    toast.classList.add('show');
    clearTimeout(localToastTimer);
    localToastTimer = setTimeout(function() {
      toast.classList.remove('show');
    }, typeof durationMs === 'number' ? durationMs : 2500);
  }

  function fallbackCopy(text, toastMsg) {
    if (typeof document === 'undefined' || !document.body) return;
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'sr-copy-buffer';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      if (toastMsg) showToast(toastMsg);
    } catch (e) {}
    document.body.removeChild(ta);
  }

  function copyText(text, toastMsg) {
    var str = String(text === undefined || text === null ? '' : text);
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(function() {
        if (toastMsg) showToast(toastMsg);
      }).catch(function() {
        fallbackCopy(str, toastMsg);
      });
    } else {
      fallbackCopy(str, toastMsg);
    }
  }

  function shareOrCopy(title, text, fallbackToastMsg) {
    var shareTitle = String(title || 'Calc+');
    var shareText = String(text || '');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({
        title: shareTitle,
        text: shareText
      }).catch(function(err) {
        if (err && err.name === 'AbortError') return;
        copyText(shareText, fallbackToastMsg);
      });
    } else {
      copyText(shareText, fallbackToastMsg);
    }
  }

  function encodeSharePayload(obj) {
    try {
      if (!obj || typeof obj !== 'object') return '';
      var json = JSON.stringify(obj);
      if (!json) return '';

      var binary = '';
      if (typeof TextEncoder !== 'undefined') {
        var bytes = new TextEncoder().encode(json);
        for (var i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
      } else {
        binary = unescape(encodeURIComponent(json));
      }

      var b64 = btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');

      if (!b64 || b64.length > MAX_SHARE_PAYLOAD_LEN) {
        return '';
      }
      return b64;
    } catch (e) {
      return '';
    }
  }

  function decodeSharePayload(str) {
    try {
      if (typeof str !== 'string' || !str || str.length > MAX_SHARE_PAYLOAD_LEN) {
        return null;
      }
      if (!/^[A-Za-z0-9\-_]+$/.test(str)) {
        return null;
      }
      var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
      var padLen = (4 - (b64.length % 4)) % 4;
      for (var p = 0; p < padLen; p++) {
        b64 += '=';
      }

      var binary = atob(b64);
      var json;
      if (typeof TextDecoder !== 'undefined') {
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } else {
        json = decodeURIComponent(escape(binary));
      }

      try {
        var parsed = JSON.parse(json);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (parseErr) {
        return null;
      }
    } catch (e) {
      return null;
    }
  }

  var ICON_DEFS = {
    moon: [
      { tag: 'path', attrs: { d: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z' } }
    ],
    sun: [
      { tag: 'circle', attrs: { cx: '12', cy: '12', r: '4' } },
      { tag: 'path', attrs: { d: 'M12 2v2' } },
      { tag: 'path', attrs: { d: 'M12 20v2' } },
      { tag: 'path', attrs: { d: 'm4.93 4.93 1.41 1.41' } },
      { tag: 'path', attrs: { d: 'm17.66 17.66 1.41 1.41' } },
      { tag: 'path', attrs: { d: 'M2 12h2' } },
      { tag: 'path', attrs: { d: 'M20 12h2' } },
      { tag: 'path', attrs: { d: 'm6.34 17.66-1.41 1.41' } },
      { tag: 'path', attrs: { d: 'm19.07 4.93-1.41 1.41' } }
    ],
    sparkles: [
      { tag: 'path', attrs: { d: 'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z' } },
      { tag: 'path', attrs: { d: 'M5 3v4' } },
      { tag: 'path', attrs: { d: 'M3 5h4' } }
    ],
    contrast: [
      { tag: 'circle', attrs: { cx: '12', cy: '12', r: '9' } },
      { tag: 'path', attrs: { d: 'M12 3v18' } },
      { tag: 'path', attrs: { d: 'M12 8l4-4' } },
      { tag: 'path', attrs: { d: 'M12 13l6-6' } },
      { tag: 'path', attrs: { d: 'M12 18l5-5' } }
    ],
    sort: [
      { tag: 'path', attrs: { d: 'm21 16-4 4-4-4' } },
      { tag: 'path', attrs: { d: 'M17 20V4' } },
      { tag: 'path', attrs: { d: 'm3 8 4-4 4 4' } },
      { tag: 'path', attrs: { d: 'M7 4v16' } }
    ],
    scale: [
      { tag: 'path', attrs: { d: 'm16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z' } },
      { tag: 'path', attrs: { d: 'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z' } },
      { tag: 'path', attrs: { d: 'M7 21h10' } },
      { tag: 'path', attrs: { d: 'M12 3v18' } },
      { tag: 'path', attrs: { d: 'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2' } }
    ],
    share: [
      { tag: 'path', attrs: { d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8' } },
      { tag: 'polyline', attrs: { points: '16 6 12 2 8 6' } },
      { tag: 'line', attrs: { x1: '12', y1: '2', x2: '12', y2: '15' } }
    ],
    link: [
      { tag: 'path', attrs: { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' } },
      { tag: 'path', attrs: { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' } }
    ],
    copy: [
      { tag: 'rect', attrs: { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' } },
      { tag: 'path', attrs: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' } }
    ],
    chain: [
      { tag: 'polyline', attrs: { points: '15 10 20 15 15 20' } },
      { tag: 'path', attrs: { d: 'M4 4v7a4 4 0 0 0 4 4h12' } }
    ],
    swap: [
      { tag: 'path', attrs: { d: 'm16 3 4 4-4 4' } },
      { tag: 'path', attrs: { d: 'M20 7H4' } },
      { tag: 'path', attrs: { d: 'm8 21-4-4 4-4' } },
      { tag: 'path', attrs: { d: 'M4 17h16' } }
    ],
    trophy: [
      { tag: 'path', attrs: { d: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6' } },
      { tag: 'path', attrs: { d: 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18' } },
      { tag: 'path', attrs: { d: 'M4 22h16' } },
      { tag: 'path', attrs: { d: 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22' } },
      { tag: 'path', attrs: { d: 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22' } },
      { tag: 'path', attrs: { d: 'M18 2H6v7a6 6 0 0 0 12 0V2Z' } }
    ],
    equal: [
      { tag: 'circle', attrs: { cx: '12', cy: '12', r: '9' } },
      { tag: 'line', attrs: { x1: '8', y1: '10', x2: '16', y2: '10' } },
      { tag: 'line', attrs: { x1: '8', y1: '14', x2: '16', y2: '14' } }
    ],
    handshake: [
      { tag: 'circle', attrs: { cx: '12', cy: '12', r: '9' } },
      { tag: 'line', attrs: { x1: '8', y1: '10', x2: '16', y2: '10' } },
      { tag: 'line', attrs: { x1: '8', y1: '14', x2: '16', y2: '14' } }
    ],
    alert: [
      { tag: 'path', attrs: { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' } },
      { tag: 'line', attrs: { x1: '12', y1: '9', x2: '12', y2: '13' } },
      { tag: 'line', attrs: { x1: '12', y1: '17', x2: '12.01', y2: '17' } }
    ],
    check: [
      { tag: 'polyline', attrs: { points: '20 6 9 17 4 12' } }
    ],
    close: [
      { tag: 'line', attrs: { x1: '18', y1: '6', x2: '6', y2: '18' } },
      { tag: 'line', attrs: { x1: '6', y1: '6', x2: '18', y2: '18' } }
    ]
  };

  function createIcon(name, size, className) {
    var ns = 'http://www.w3.org/2000/svg';
    var px = String(typeof size === 'number' && isFinite(size) && size > 0 ? size : 14);
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'ui-svg' + (className ? ' ' + className : ''));
    svg.setAttribute('width', px);
    svg.setAttribute('height', px);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    var shapes = Object.prototype.hasOwnProperty.call(ICON_DEFS, name) ? ICON_DEFS[name] : null;
    if (shapes) {
      shapes.forEach(function(def) {
        var el = document.createElementNS(ns, def.tag);
        Object.keys(def.attrs).forEach(function(attr) {
          el.setAttribute(attr, def.attrs[attr]);
        });
        svg.appendChild(el);
      });
    }
    return svg;
  }

  root.AppUtils = {
    triggerHaptic: triggerHaptic,
    showToast: showToast,
    copyText: copyText,
    shareOrCopy: shareOrCopy,
    encodeSharePayload: encodeSharePayload,
    decodeSharePayload: decodeSharePayload,
    createIcon: createIcon
  };

})(typeof window !== 'undefined' ? window : this);
