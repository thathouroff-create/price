(function() {
  'use strict';

  var THEME_COLORS = {
    dark: '#0a0e17',
    light: '#f8fafc',
    indigo: '#0b0f19'
  };

  var savedTheme = '';
  var fontScale = 'md';
  try {
    var raw = localStorage.getItem('price.v2.state');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if (parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'indigo' || parsed.theme === 'auto') {
          savedTheme = parsed.theme;
        }
        if (parsed.fontScale === 'sm' || parsed.fontScale === 'md' || parsed.fontScale === 'lg') {
          fontScale = parsed.fontScale;
        }
      }
    }
  } catch (e) {}

  var resolvedTheme = savedTheme;
  if (!resolvedTheme || resolvedTheme === 'auto') {
    var prefersDark = true;
    try {
      if (window.matchMedia) {
        prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
    } catch (e2) {}
    resolvedTheme = prefersDark ? 'dark' : 'light';
  }

  document.documentElement.setAttribute('data-theme', resolvedTheme);
  document.documentElement.setAttribute('data-font-scale', fontScale);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta && THEME_COLORS[resolvedTheme]) {
    meta.setAttribute('content', THEME_COLORS[resolvedTheme]);
  }
})();
