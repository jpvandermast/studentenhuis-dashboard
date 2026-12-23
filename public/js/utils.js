(function (global) {
  'use strict';

  var SD = global.SD || {};

  var DUTCH_MONTHS = [
    'januari', 'februari', 'maart', 'april', 'mei', 'juni',
    'juli', 'augustus', 'september', 'oktober', 'november', 'december'
  ];

  var DUTCH_WEEKDAYS = [
    'zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'
  ];

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function formatEuro(centen) {
    var val = typeof centen === 'number' && !isNaN(centen) ? Math.round(centen) : 0;
    var sign = val < 0 ? '-' : '';
    var abs = Math.abs(val);
    var euros = Math.floor(abs / 100);
    var cents = abs % 100;
    return sign + '\u20AC ' + euros + ',' + pad2(cents);
  }

  function parseEuroToCenten(input) {
    if (typeof input === 'number') {
      return Math.round(input * 100);
    }
    var cleaned = String(input || '')
      .replace(/\u20AC/g, '')
      .replace(/\s+/g, '')
      .replace(',', '.');
    var num = parseFloat(cleaned);
    if (isNaN(num) || num < 0) {
      return null;
    }
    return Math.round(num * 100);
  }

  function formatCentenInput(centen) {
    var abs = Math.abs(Math.round(centen || 0));
    return Math.floor(abs / 100) + ',' + pad2(abs % 100);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ES2018-compatibele UUIDv4 (werkt ook op oudere Safari / Android WebView zonder crypto.randomUUID)
  function generateUuid() {
    var bytes = new Uint8Array(16);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < 16; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = [];
    for (var j = 0; j < 16; j++) {
      hex.push((bytes[j] < 16 ? '0' : '') + bytes[j].toString(16));
    }
    return (
      hex.slice(0, 4).join('') + '-' +
      hex.slice(4, 6).join('') + '-' +
      hex.slice(6, 8).join('') + '-' +
      hex.slice(8, 10).join('') + '-' +
      hex.slice(10, 16).join('')
    );
  }

  function formatCountdown(seconds) {
    var s = Math.max(0, Math.floor(seconds || 0));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return mins + ':' + pad2(secs);
  }

  function formatDutchDateTime(isoString) {
    if (!isoString) return '';
    try {
      var d = new Date(isoString);
      return new Intl.DateTimeFormat('nl-NL', {
        timeZone: SD.CONFIG.TIMEZONE,
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }).format(d);
    } catch (e) {
      return String(isoString);
    }
  }

  function getAmsterdamParts(dateObj) {
    var d = dateObj || new Date();
    try {
      var fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: SD.CONFIG.TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      var parts = fmt.formatToParts(d);
      var map = {};
      for (var i = 0; i < parts.length; i++) {
        map[parts[i].type] = parts[i].value;
      }
      var weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var year = parseInt(map.year, 10);
      var month = parseInt(map.month, 10);
      var day = parseInt(map.day, 10);
      var hour = map.hour === '24' ? '00' : map.hour;
      return {
        year: year,
        month: month,
        day: day,
        weekdayIndex: weekdayMap[map.weekday] !== undefined ? weekdayMap[map.weekday] : d.getDay(),
        weekdayName: DUTCH_WEEKDAYS[weekdayMap[map.weekday] !== undefined ? weekdayMap[map.weekday] : d.getDay()],
        monthName: DUTCH_MONTHS[month - 1] || '',
        monthKey: year + '-' + pad2(month),
        hour: hour,
        minute: map.minute,
        second: map.second
      };
    } catch (e) {
      var y = d.getFullYear();
      var m = d.getMonth() + 1;
      return {
        year: y,
        month: m,
        day: d.getDate(),
        weekdayIndex: d.getDay(),
        weekdayName: DUTCH_WEEKDAYS[d.getDay()],
        monthName: DUTCH_MONTHS[m - 1] || '',
        monthKey: y + '-' + pad2(m),
        hour: pad2(d.getHours()),
        minute: pad2(d.getMinutes()),
        second: pad2(d.getSeconds())
      };
    }
  }

  function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function hexToRgba(hex, alpha) {
    var clean = String(hex || '#F97316').replace('#', '');
    if (clean.length !== 6) return 'rgba(249, 115, 22, ' + alpha + ')';
    var r = parseInt(clean.substring(0, 2), 16);
    var g = parseInt(clean.substring(2, 4), 16);
    var b = parseInt(clean.substring(4, 6), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return 'rgba(249, 115, 22, ' + alpha + ')';
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function showToast(message, type) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'info');
    el.textContent = message;
    container.appendChild(el);
    requestAnimationFrame(function () {
      el.classList.add('toast-visible');
    });
    setTimeout(function () {
      el.classList.remove('toast-visible');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, 3400);
  }

  // Ieders eigen deel van het bier op huisactiviteiten, zoals in de maandmails.
  function activiteitenDeelCenten(regel) {
    return ((regel && regel.activiteiten_detail) || []).reduce(function (s, a) { return s + (a.mijn_centen || 0); }, 0);
  }

  function isNetworkError(err) {
    if (!navigator.onLine) return true;
    if (!err) return false;
    var msg = String(err.message || err).toLowerCase();
    return (
      msg.indexOf('failed to fetch') !== -1 ||
      msg.indexOf('networkerror') !== -1 ||
      msg.indexOf('network request failed') !== -1 ||
      msg.indexOf('load failed') !== -1 ||
      msg.indexOf('timeout') !== -1 ||
      msg.indexOf('aborted') !== -1
    );
  }

  // Vervangt oude paarse/indigo databasekleuren visueel zonder de gedeelde DB aan te passen
  function safeTileColor(hex) {
    var upper = String(hex || '#D96B27').toUpperCase();
    if (upper === '#A855F7' || upper === '#9333EA' || upper === '#8B5CF6') {
      return '#C98A3A';
    }
    if (upper === '#6366F1' || upper === '#4F46E5' || upper === '#7C3AED') {
      return '#3F83A8';
    }
    if (upper === '#F97316') {
      return '#D96B27';
    }
    return hex || '#D96B27';
  }

  var ICONS = {
    beer: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M5 10v9a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-9"/><path d="M5 10a3 3 0 0 1 2.2-2.9A3.5 3.5 0 0 1 11 4a3.5 3.5 0 0 1 3.4 2.6A2.8 2.8 0 0 1 17 10Z"/><line x1="9" y1="14" x2="9" y2="17"/><line x1="13" y1="14" x2="13" y2="17"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    swap: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    bell: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    chevronLeft: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
    chevronRight: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>'
  };

  SD.utils = {
    DUTCH_MONTHS: DUTCH_MONTHS,
    pad2: pad2,
    formatEuro: formatEuro,
    parseEuroToCenten: parseEuroToCenten,
    formatCentenInput: formatCentenInput,
    escapeHtml: escapeHtml,
    generateUuid: generateUuid,
    formatCountdown: formatCountdown,
    formatDutchDateTime: formatDutchDateTime,
    getAmsterdamParts: getAmsterdamParts,
    capitalize: capitalize,
    hexToRgba: hexToRgba,
    safeTileColor: safeTileColor,
    ICONS: ICONS,
    showToast: showToast,
    activiteitenDeelCenten: activiteitenDeelCenten,
    isNetworkError: isNetworkError
  };

  global.SD = SD;
})(window);
