// © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell.
// Custom line icons that replace stock emoji. Canvas text (fillText / measureText) and page text are both handled.
(function () {
  'use strict';
  var A = '#feca57';
  // Each icon: list of items on a 24x24 grid. "d" = stroke in the text colour, "a|d" = accent stroke,
  // "f#hex|d" = fill, "s#hex|d" = stroke in a colour.
  var I = {
    '✊': ['M5.500 11V9.500a1.700 1.700 0 0 1 3.400 0v-1a1.700 1.700 0 0 1 3.400 0v-.5a1.700 1.700 0 0 1 3.400 0v1a1.700 1.700 0 0 1 3.400 0v5.500a6 6 0 0 1-6 6h-1.600a6 6 0 0 1-6-6z', 'M8.900 9.500v2.500M12.300 8.500v3.500M15.700 9v3'],
    '✋': ['M8 12.500V5.500a1.400 1.400 0 0 1 2.800 0V11M10.800 11V4a1.400 1.400 0 0 1 2.800 0v7M13.600 11V5a1.400 1.400 0 0 1 2.800 0v8', 'M16.400 9.500a1.400 1.400 0 0 1 2.800 0V14a7 7 0 0 1-7 7h-.7a6 6 0 0 1-4.600-2.200L4.500 14.800a1.400 1.400 0 0 1 2-1.900L8 14.500'],
    '✌': ['M9 13L6.500 4.500a1.400 1.400 0 0 1 2.700-.8L11.500 11', 'M12 11l3.500-7a1.400 1.400 0 0 1 2.600 1L15 12', 'M15 12c2 .2 3.500 1.800 3.500 4a5.500 5.500 0 0 1-5.500 5.500h-1A5 5 0 0 1 7 16.500V13'],
    '🤏': ['M5 18c1-6 4-9 9-9', 'M10 21.500c5 0 8-3 8-9', 'a|M14.500 9.500a2 2 0 1 0 .1 0'],
    '☝': ['M10 12V4.500a1.500 1.500 0 0 1 3 0V12', 'M13 11.500l2.500-.5a1.500 1.500 0 0 1 1.700 1.800L17 14.500a7 7 0 0 1-6 6.500h-.5a6 6 0 0 1-5-2.700L4 14.500a1.500 1.500 0 0 1 2.300-1.800L8 14.500V12'],
    '🏆': ['M8 4h8v5a4 4 0 0 1-8 0z', 'M8 6H5v1.500A3 3 0 0 0 8 10.500M16 6h3v1.500a3 3 0 0 1-3 3', 'M12 13v4M8.500 20h7M10 17h4'],
    '⚙': ['M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12', 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4', 'M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2 2M16.700 16.700l2 2M5.300 18.700l2-2M16.700 7.300l2-2'],
    '📷': ['M4 8h3l1.500-2h7L17 8h3v11H4z', 'M12 11a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7'],
    '✅': ['s#1dd1a1|M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 's#1dd1a1|M8 12.500l3 3 5-6'],
    '❌': ['s#ff6b6b|M5.500 5.500l13 13M18.500 5.500l-13 13'],
    '✓': ['M5 12.500l4.500 4.500L19 7'], '✔': ['M5 12.500l4.500 4.500L19 7'],
    '❤': ['f#ff4d6d|M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.500 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z'],
    '🖤': ['f#3b3f55|M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.500 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z'],
    '⚔': ['M5 19L18 6M14.500 5H19v4.500', 'M19 19L6 6M9.500 5H5v4.500'],
    '🙌': ['M6 13V6a1.500 1.500 0 0 1 3 0v6M9 11V4.500a1.500 1.500 0 0 1 3 0V11M15 13V6a1.500 1.500 0 0 1 3 0v7M12 11V5.500', 'M5 13c0 5 3 8 7 8s7-3 7-8'],
    '👥': ['M9 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', 'M2.500 20c0-4 2.500-6 6.500-6s6.500 2 6.500 6', 'M16 4.500a3 3 0 0 1 0 6M18 14.500c2.200.8 3.500 2.600 3.500 5.500'],
    '🤖': ['M5 8h14v11H5z', 'M12 4v4', 'a|M9 12.500v1M15 12.500v1', 'M9 16.500h6'],
    '🌐': ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M3 12h18M12 3c3.500 3.500 3.500 14.500 0 18M12 3c-3.500 3.500-3.500 14.500 0 18'],
    '🐱': ['M5 10V4l4 3h6l4-3v6c0 6-3 9-7 9s-7-3-7-9z', 'a|M9.500 12v1M14.500 12v1', 'M11 15.500h2'],
    '😊': ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M9 10v.5M15 10v.5', 'M8.500 14.500a4 4 0 0 0 7 0'],
    '🙂': ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M9 10v.5M15 10v.5', 'M9 15a4 3 0 0 0 6 0'],
    '😤': ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M7.500 8l3 1.500M16.500 8l-3 1.500', 'M9 12v.5M15 12v.5', 'M9 16.500h6'],
    '🙈': ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M6.500 10.500h4.500v3.500H6.500zM13 10.500h4.500v3.500H13z', 'M9 17.500h6'],
    '✏': ['M4 20l1-4L16 5l3 3L8 19z', 'M14 7l3 3'],
    '👀': ['M2.500 12c2-4 6.500-4 8.500 0-2 4-6.500 4-8.500 0', 'M13 12c2-4 6.500-4 8.500 0-2 4-6.500 4-8.500 0', 'a|M7 12v.1M17 12v.1'],
    '💣': ['f#5b6382|M10 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12', 's#feca57|M14 8l3-3M17 5l2.500.5', 's#ff9f43|M19 2.500v3M21.500 4h-3'],
    '❄': ['s#9be7ff|M12 3v18M4.500 7.500l15 9M19.500 7.500l-15 9', 's#9be7ff|M10 4.500l2 2 2-2M10 19.500l2-2 2 2'],
    '⭐': ['f#ffe066|M12 3l2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z'],
    '💥': ['f#ff9f43|M12 2l2 6 6-2-3 5.500 5 3.500-6 .5.500 6.500L12 17l-4.500 5 .5-6.500-6-.5 5-3.500L4 6l6 2z'],
    '🤝': ['M3 12l4-4 4 2 3-1 4 3h3', 'M7 8L3 12l3 3M21 12l-4 4-4-1', 'M9 14l2 2M12 17l2 2'],
    '⬆': ['M12 20V5M6 11l6-6 6 6'], '⬇': ['M12 4v15M6 13l6 6 6-6'],
    '⏱': ['M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14', 'M12 11v4M10 3h4M12 3v4'],
    '✨': ['f#ffe066|M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z', 'f#ffe066|M19 16l.8 2.200L22 19l-2.200.8L19 22l-.8-2.200L16 19l2.200-.8z'],
    '🎉': ['M4 20l5-12 7 7z', 's#feca57|M13 4v2M19 8h2M17 11l2 1M16 3.500l1 1.500', 's#ff6b9d|M3.500 11l1 1M7 4l1 1'],
    '🔥': ['f#ff8a2a|M12 3c1 4 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 2 2 0-3-1-5 1-8z'],
    '🧠': ['M9 5a3 3 0 0 0-3 3 3 3 0 0 0-1 5 3 3 0 0 0 2 4 3 3 0 0 0 5 1V5.500A2.500 2.500 0 0 0 9 5z', 'M15 5a3 3 0 0 1 3 3 3 3 0 0 1 1 5 3 3 0 0 1-2 4 3 3 0 0 1-5 1'],
    '🎲': ['M5 5h14v14H5z', 'a|M9 9v.1M15 9v.1M12 12v.1M9 15v.1M15 15v.1'],
    '👤': ['M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'M5 20c0-4 3-6 7-6s7 2 7 6'],
    '⚠': ['M12 4L2.500 20h19z', 'M12 10v4.500M12 17.500v.1'],
    '⚡': ['f#feca57|M13 2L5 13.500h6L10 22l9-12h-6z'],
    '🍉': ['f#ff4d6d|M3 12a9 9 0 0 0 18 0z', 's#2bd47d|M3 12a9 9 0 0 0 18 0', 'f#2d3142|M9 15.500v.1M12 17v.1M15 15.500v.1'],
    '🍎': ['f#ff3b3b|M12 7c-3-2-7 0-7 5s3 9 7 9 7-4 7-9-4-7-7-5z', 'f#4cd964|M12 7c0-2.500 1-3.500 3.500-3.500C15.500 6 14.500 7 12 7z'],
    '🍊': ['f#ffa62b|M12 4a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17', 'f#4cd964|M12 4c0-1.500 1-2.500 3-2.500 0 1.800-1 2.500-3 2.500z'],
    '🍋': ['f#ffe066|M3 12c0-4 4-7 9-7s9 3 9 7-4 7-9 7-9-3-9-7z', 's#ffe066|M3 12l-1.500-1M21 12l1.500 1'],
    '🍍': ['f#ffd23f|M12 9c-4 0-6 3-6 7s2 6 6 6 6-2 6-6-2-7-6-7z', 'f#2bd47d|M12 9L9 3l3 2 3-2z', 's#c98a00|M8.500 14l7 7M15.500 14l-7 7'],
    '🍓': ['f#ff2e63|M12 21c-5-3-7-7-6-10 1-2 4-2 6-1 2-1 5-1 6 1 1 3-1 7-6 10z', 'f#4cd964|M8 9.500l4-3.500 4 3.500z', 's#ffe066|M10 13v.1M14 13v.1M12 16v.1'],
    '🍑': ['f#ffab76|M12 6c-4-1-8 2-7 7s5 8 7 8 6-3 7-8-3-8-7-7z', 'f#4cd964|M12 6c0-2 1.500-3 3.500-3 0 2-1.500 3-3.500 3z'],
    '🥝': ['f#9be564|M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16', 'f#d4f5a0|M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 's#2d3142|M12 10v.1M10 12v.1M14 12v.1M12 14v.1'],
    '🎾': ['f#d6f23c|M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 's#ffffff|M5.500 5.500c4 3.500 4 9.500 0 13M18.500 5.500c-4 3.500-4 9.500 0 13'],
    '🧩': ['M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z'],
    '👍': ['M7 11v9H4v-9z', 'M7 11l4-7c1.500 0 2.500 1 2.500 2.500V9h5a2 2 0 0 1 2 2.300l-1 6a2 2 0 0 1-2 1.700H7'],
    '🔍': ['M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13', 'M15.500 15.500L21 21'],
    '💡': ['M9 18h6M10 21h4', 'M12 3a6 6 0 0 0-3.500 11c.7.7 1 1.500 1 2.500h5c0-1 .3-1.800 1-2.500A6 6 0 0 0 12 3z'],
    '📋': ['M8 4h8v3H8z', 'M6 5.500H5v15h14v-15h-1', 'M9 12h6M9 16h6'],
    '🔄': ['M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5', 'M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5'],
    '🗑': ['M4 7h16M9 7V4h6v3', 'M6 7l1 13h10l1-13M10 11v5M14 11v5'],
    '🔒': ['M6 11h12v10H6z', 'M8.500 11V8a3.500 3.500 0 0 1 7 0v3'],
    '🎙': ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3', 'M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6'],
    '💾': ['M5 4h12l3 3v13H5z', 'M8 4v5h7V4M8 20v-6h8v6'],
    '🍽': ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6', 'M3 5v6M21 5v14'],
    '☎': ['M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z'],
    '➡': ['M4 12h15M13 6l6 6-6 6'],
    '🔊': ['M4 9v6h4l5 4V5L8 9z', 'M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12'],
    '📻': ['M4 9h16v11H4z', 'M4 9l12-5', 'M8 14a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M15 14h3M15 17h3'],
    '💳': ['M3 6h18v12H3z', 'M3 10h18M6 15h4'],
    '🖼': ['M4 5h16v14H4z', 'M4 16l5-5 4 4 3-3 4 4', 'a|M15 9v.1'],
    '🎯': ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10', 'a|M12 12v.1'],
    '🖱': ['M12 3a5 5 0 0 0-5 5v8a5 5 0 0 0 10 0V8a5 5 0 0 0-5-5', 'M12 3v6'],
    '❔': ['M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400', 'M12 17.500v.1'],
    '📥': ['M4 14v6h16v-6', 'M12 4v10M8 10l4 4 4-4'],
    '🗄': ['M5 3h14v18H5z', 'M5 12h14M11 7.500h2M11 16.500h2'],
    '🖥': ['M3 4h18v12H3z', 'M9 20h6M12 16v4'],
    '🎒': ['M8 8a4 4 0 0 1 8 0', 'M6 8h12v13H6z', 'M9 14h6v4H9z'],
    '🔑': ['M8 9a4.500 4.500 0 1 0 .1 0', 'M11.500 12.500L21 22M17 18l2.500-2.500M14.500 15.500L17 13'],
    '🧽': ['M4 9h16v8H4z', 'M8 9V6M12 9V6M16 9V6'],
    '🚶': ['M12 4a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3', 'M12 8l-1 5 3 3v5M11 13l-3 2M12 9l3 3M11 13l-3 8'],
    '🧹': ['M17 3l-7 9', 'M7 12h7l3 9H4z', 'M8 16v4M12 16v4']
  };
  I['🖐'] = I['✋']; I['👆'] = I['☝']; I['👋'] = I['✋']; I['📸'] = I['📷']; I['✍'] = I['✏']; I['🔁'] = I['🔄']; I['♻'] = I['🔄']; I['📞'] = I['☎']; I['🎤'] = I['🎙'];
  var RE = /([\u{1F300}-\u{1FAFF}☀-➿⭐⬆⬇⏱✅❌❤][️︎]?)/u;
  var KEY = function (s) { return s.replace(/[️︎]/g, ''); };
  var has = function (s) { return !!I[KEY(s)]; };
  var cache = {};
  function items(k) {
    k = KEY(k);
    return cache[k] || (cache[k] = (I[k] || []).map(function (it) {
      var m = /^([afs])(#[0-9a-f]{3,6})?\|/.exec(it), t = m ? m[1] : 'd', c = m && m[2] ? m[2] : t === 'a' ? A : null, d = m ? it.slice(m[0].length) : it;
      return { t: t, c: c, p: new Path2D(d), d: d };
    }));
  }
  function drawIcon(c, k, cx, cy, sz, color) {
    c.save(); c.translate(cx - sz / 2, cy - sz / 2); c.scale(sz / 24, sz / 24);
    c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
    items(k).forEach(function (it) {
      if (it.t === 'f') { c.fillStyle = it.c; c.fill(it.p); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.2; c.stroke(it.p); c.lineWidth = 2.2; }
      else { c.strokeStyle = it.c || color; c.stroke(it.p); }
    });
    c.restore();
  }
  var P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (P) {
    var oF = P.fillText, oM = P.measureText;
    var px = function (c) { var m = /(\d+(?:\.\d+)?)px/.exec(c.font); return m ? +m[1] : 16; };
    var split = function (s) { return String(s).split(RE).filter(function (x) { return x !== ''; }); };
    var width = function (c, s) { var sz = px(c), w = 0; split(s).forEach(function (p) { w += has(p) ? sz * 1.08 : oM.call(c, p).width; }); return w; };
    P.measureText = function (s) { s = String(s); if (!RE.test(s)) return oM.call(this, s); return { width: width(this, s) }; };
    P.fillText = function (s, x, y, mw) {
      s = String(s);
      if (!RE.test(s) || !split(s).some(has)) return oF.call(this, s, x, y, mw);
      var sz = px(this), w = width(this, s), al = this.textAlign, bl = this.textBaseline, col = this.fillStyle;
      var x0 = al === 'center' ? x - w / 2 : (al === 'right' || al === 'end') ? x - w : x;
      var yc = bl === 'middle' ? y : bl === 'top' || bl === 'hanging' ? y + sz * 0.5 : bl === 'bottom' || bl === 'ideographic' ? y - sz * 0.5 : y - sz * 0.35;
      this.textAlign = 'left';
      var self = this, cx = x0;
      split(s).forEach(function (p) {
        if (has(p)) { drawIcon(self, p, cx + sz * 0.54, yc, sz * 1.02, col); cx += sz * 1.08; }
        else { oF.call(self, p, cx, y); cx += oM.call(self, p).width; }
      });
      this.textAlign = al;
    };
  }
  // Page text: swap emoji for small inline icons
  function svgFor(k) {
    var out = '';
    items(k).forEach(function (it) {
      if (it.t === 'f') out += '<path d="' + it.d + '" fill="' + it.c + '" stroke="rgba(0,0,0,.25)" stroke-width="1.2"/>';
      else out += '<path d="' + it.d + '" fill="none" stroke="' + (it.c || 'currentColor') + '"/>';
    });
    return '<svg class="eic" viewBox="0 0 24 24" width="1.1em" height="1.1em" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-.2em;display:inline-block">' + out + '</svg>';
  }
  function walk(n) {
    if (n.nodeType === 3) {
      if (!RE.test(n.nodeValue) || !split(n.nodeValue).some(has)) return;
      var p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|TITLE)$/.test(p.nodeName)) return;
      var span = document.createElement('span');
      span.innerHTML = split(n.nodeValue).map(function (x) { return has(x) ? svgFor(x) : x.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }).join('');
      p.replaceChild(span, n);
    } else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|CANVAS|TEXTAREA|SVG)$/i.test(n.nodeName)) {
      Array.prototype.slice.call(n.childNodes).forEach(walk);
    }
  }
  function startDom() {
    walk(document.body);
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(walk); if (m.type === 'characterData') walk(m.target); }); })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  window.EIC = { icons: I, draw: drawIcon, dom: startDom };
  if (!window.EIC_NO_DOM) { if (document.body) startDom(); else document.addEventListener('DOMContentLoaded', startDom); }
})();
