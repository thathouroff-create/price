/**
 * Shared Browser Utilities for Calc+ v2.6.0
 * Haptics, toast notifications, clipboard/Web Share helpers, and URL-safe Base64 payload codec.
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

  root.AppUtils = {
    triggerHaptic: triggerHaptic,
    showToast: showToast,
    copyText: copyText,
    shareOrCopy: shareOrCopy,
    encodeSharePayload: encodeSharePayload,
    decodeSharePayload: decodeSharePayload
  };

})(typeof window !== 'undefined' ? window : this);
