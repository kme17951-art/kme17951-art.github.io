/* ==========================================================================
   📱 매장 와이파이·링크 QR코드 3초 생성기 — 앱 로직
   100% 브라우저 로컬: QR 인코딩(qr-engine.js) · Canvas PNG · SVG · 인쇄 카드
   ========================================================================== */
(function () {
  'use strict';

  var QRE = window.QREngine;
  if (!QRE) return;

  function $(id) { return document.getElementById(id); }

  var MODE_DEFAULTS = {
    wifi: { caption: '와이파이 자동 연결 (카메라로 스캔하시기 바랍니다)', title: '우리 매장 와이파이', label: '매장 와이파이', empty: '와이파이 이름(SSID)을 입력하면<br>QR이 3초 만에 만들어집니다' },
    link: { caption: '카메라로 스캔하면 바로 열립니다', title: 'QR 스캔하고 바로 열기', label: '웹사이트 링크', empty: '주소를 입력하면 바로<br>QR이 만들어집니다' },
    text: { caption: '카메라로 스캔하시기 바랍니다', title: 'QR 스캔하시기 바랍니다', label: '스캔 안내', empty: '내용을 입력하면 바로<br>QR이 만들어집니다' }
  };

  var COLOR_PRESETS = ['#17150f', '#1e3a8a', '#14532d', '#5c3417', '#7f1d1d', '#4c1d95'];
  var BADGES = ['none', 'wifi', 'link', 'phone', 'star', 'heart'];

  // Feather 아이콘(MIT) 24x24 경로 — QR 가운데 배지용
  var ICONS = {
    wifi: ['M5 12.55a11 11 0 0 1 14.08 0', 'M1.42 9a16 16 0 0 1 21.16 0', 'M8.53 16.11a6 6 0 0 1 6.95 0', 'M12 20h.01'],
    link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
    phone: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'],
    star: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
    heart: ['M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z']
  };
  var ICON_OBJS = {};
  Object.keys(ICONS).forEach(function (k) {
    ICON_OBJS[k] = ICONS[k].map(function (d) { return new Path2D(d); });
  });

  var state = {
    mode: 'wifi',
    color: '#17150f',
    badge: 'none',
    size: 1024,
    caption: MODE_DEFAULTS.wifi.caption,
    captionDirty: false,
    cardKind: 'a4',
    cardTitle: MODE_DEFAULTS.wifi.title,
    titleDirty: false,
    textTel: false
  };
  var current = { ok: false };

  /* ---------------- 유틸 ---------------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function safeColor(c) { return /^#[0-9a-fA-F]{6}$/.test(String(c)) ? String(c) : '#17150f'; }
  function escapeWifi(s) { return String(s).replace(/([\\;,":])/g, '\\$1'); }
  function byteLen(s) {
    try { return new TextEncoder().encode(s).length; } catch (e) { return s.length; }
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  /* ---------------- 입력값 → QR에 담을 값 ---------------- */
  function buildContent() {
    if (state.mode === 'wifi') {
      var ssidEl = $('wifi-ssid'), passEl = $('wifi-pass'), secEl = $('wifi-sec'), hidEl = $('wifi-hidden');
      var ssid = ssidEl.value.trim();
      var pass = passEl.value;
      var sec = secEl.value;
      var hidden = hidEl.checked;
      var warn = '';
      if (!ssid) return { ok: false, empty: true, msg: MODE_DEFAULTS.wifi.empty, warn: '' };
      if (sec !== 'nopass' && !pass) {
        return { ok: false, error: true, msg: '비밀번호를 입력하거나<br>암호화 방식을 "개방(비밀번호 없음)"으로 바꿔 주시기 바랍니다', warn: '' };
      }
      var payload = 'WIFI:T:' + sec + ';S:' + escapeWifi(ssid) + ';';
      if (sec !== 'nopass') payload += 'P:' + escapeWifi(pass) + ';';
      if (hidden) payload += 'H:true;';
      payload += ';';
      if (sec === 'WPA' && (pass.length < 8 || pass.length > 63)) warn = 'WPA/WPA2 비밀번호는 보통 8~63자입니다. 공유기 설정에서 한 번 확인하시기 바랍니다.';
      if (byteLen(ssid) > 32) warn = '와이파이 이름(SSID)은 보통 32바이트 이하입니다. 공유기 설정을 확인하시기 바랍니다.';
      return { ok: true, payload: payload, warn: warn, ssid: ssid, sec: sec };
    }
    if (state.mode === 'link') {
      var raw = $('link-url').value.trim();
      if (!raw) return { ok: false, empty: true, msg: MODE_DEFAULTS.link.empty, warn: '' };
      var url;
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
        url = raw;
      } else if (/^[^\s]+\.[^\s]+$/.test(raw)) {
        url = 'https://' + raw;
      } else {
        return { ok: false, error: true, msg: '주소를 "instagram.com/아이디" 또는<br>"https://..." 형식으로 입력하시기 바랍니다', warn: '' };
      }
      var lwarn = '';
      if (/^http:\/\//i.test(url)) lwarn = 'http:// 주소입니다. 가능하면 https:// 보안 주소를 쓰는 게 좋습니다.';
      return { ok: true, payload: url, warn: lwarn, url: url };
    }
    // text
    var text = $('text-value').value.trim();
    if (!text) return { ok: false, empty: true, msg: MODE_DEFAULTS.text.empty, warn: '' };
    if (state.textTel) {
      var digits = text.replace(/[^\d+]/g, '');
      if (digits.replace(/\D/g, '').length < 7) {
        return { ok: false, error: true, msg: '전화번호를 확인하시기 바랍니다.<br>숫자 7자리 이상(예: 010-1234-5678)을 입력하시기 바랍니다', warn: '' };
      }
      return { ok: true, payload: 'tel:' + digits, warn: '', tel: digits };
    }
    return { ok: true, payload: text, warn: '' };
  }

  function computeQR() {
    var c = buildContent();
    if (!c.ok) return { ok: false, content: c, error: !!c.error, errorMsg: c.msg };
    var ecc = state.badge !== 'none' ? 'H' : 'Q';
    var caption = state.caption.trim();
    try {
      var m = QRE.encode(c.payload, ecc);
      return { ok: true, content: c, matrix: m, ecc: ecc, caption: caption };
    } catch (e) {
      if (e && e.code === 'TOO_LONG') {
        return { ok: false, content: c, error: true, errorMsg: '내용이 너무 길어 QR로 만들 수 없습니다.<br>최대 ' + e.maxBytes + '바이트까지 가능합니다. 문구를 줄여 주시기 바랍니다.' };
      }
      return { ok: false, content: c, error: true, errorMsg: 'QR을 만드는 중 문제가 생겼습니다. 새로고침 후 다시 시도하시기 바랍니다.' };
    }
  }

  /* ---------------- 레이아웃 / 그리기 공통 ---------------- */
  function exportLayout(W, qrSize, hasCaption) {
    var margin = Math.round(W * 0.07);
    var captionH = hasCaption ? Math.round(W * 0.15) : 0;
    var avail = W - margin * 2 - captionH;
    var totalMod = qrSize + 8; // 조용한 여백 4모듈씩 포함
    var mod = Math.floor(avail / totalMod);
    if (mod < 1) mod = 1;
    var qrTotal = mod * totalMod;
    var left = Math.round((W - qrTotal) / 2);
    var top = Math.round(margin + (avail - qrTotal) / 2);
    return {
      W: W, margin: margin, captionH: captionH, mod: mod, qrTotal: qrTotal,
      left: left, top: top,
      core: { x: left + mod * 4, y: top + mod * 4, size: mod * qrSize },
      hasCaption: hasCaption
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function badgeMetrics(core, kind) {
    var bSize = Math.round(core.size * 0.24);
    var cx = core.x + core.size / 2, cy = core.y + core.size / 2;
    return { cx: cx, cy: cy, bSize: bSize, r: bSize * 0.2, sw: Math.max(2, bSize * 0.05), iconScale: (bSize * 0.30) / 12 };
  }

  function drawBadgeCanvas(ctx, core, kind, fg) {
    if (!kind || kind === 'none') return;
    var b = badgeMetrics(core, kind);
    roundRectPath(ctx, b.cx - b.bSize / 2, b.cy - b.bSize / 2, b.bSize, b.bSize, b.r);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = b.sw; ctx.strokeStyle = fg; ctx.stroke();
    var paths = ICON_OBJS[kind];
    if (!paths) return;
    ctx.save();
    ctx.translate(b.cx, b.cy);
    ctx.scale(b.iconScale, b.iconScale);
    ctx.translate(-12, -12);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < paths.length; i++) ctx.stroke(paths[i]);
    ctx.restore();
  }

  function drawExportCanvas(ctx, W, layout, matrix, fg, badge, caption) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, W);
    // QR 모듈 (가로로 이어진 칸은 한 번에)
    ctx.fillStyle = fg;
    var left = layout.left, top = layout.top, mod = layout.mod;
    for (var y = 0; y < matrix.size; y++) {
      var x = 0;
      while (x < matrix.size) {
        if (matrix.get(x, y)) {
          var x0 = x;
          while (x < matrix.size && matrix.get(x, y)) x++;
          ctx.fillRect(left + (x0 + 4) * mod, top + (y + 4) * mod, (x - x0) * mod, mod);
        } else x++;
      }
    }
    drawBadgeCanvas(ctx, layout.core, badge, fg);
    if (caption && layout.hasCaption) {
      var maxW = W - layout.margin * 2;
      var fs = Math.round(layout.captionH * 0.48);
      var family = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans CJK KR", sans-serif';
      ctx.font = '800 ' + fs + 'px ' + family;
      while (fs > 10 && ctx.measureText(caption).width > maxW) {
        fs -= 1;
        ctx.font = '800 ' + fs + 'px ' + family;
      }
      ctx.fillStyle = '#17150f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, W / 2, W - layout.margin - layout.captionH / 2 + 1);
    }
  }

  /* ---------------- SVG 내보내기 ---------------- */
  function qrPathD(matrix, left, top, mod) {
    var d = [];
    for (var y = 0; y < matrix.size; y++) {
      var x = 0;
      while (x < matrix.size) {
        if (matrix.get(x, y)) {
          var x0 = x;
          while (x < matrix.size && matrix.get(x, y)) x++;
          var w = (x - x0) * mod;
          d.push('M' + (left + x0 * mod).toFixed(2) + ' ' + (top + y * mod).toFixed(2) + 'h' + w.toFixed(2) + 'v' + mod.toFixed(2) + 'h' + (-w).toFixed(2) + 'z');
        } else x++;
      }
    }
    return d.join('');
  }

  function badgeSVG(core, kind, fg) {
    if (!kind || kind === 'none') return '';
    var b = badgeMetrics(core, kind);
    var paths = ICONS[kind] || [];
    var ps = paths.map(function (d) { return '<path d="' + d + '"/>'; }).join('');
    return '<rect x="' + (b.cx - b.bSize / 2).toFixed(2) + '" y="' + (b.cy - b.bSize / 2).toFixed(2) + '" width="' + b.bSize.toFixed(2) + '" height="' + b.bSize.toFixed(2) + '" rx="' + b.r.toFixed(2) + '" fill="#ffffff" stroke="' + fg + '" stroke-width="' + b.sw.toFixed(2) + '"/>' +
      '<g transform="translate(' + b.cx.toFixed(2) + ' ' + b.cy.toFixed(2) + ') scale(' + b.iconScale.toFixed(4) + ') translate(-12 -12)" fill="none" stroke="' + fg + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + ps + '</g>';
  }

  var FONT_FAMILY = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";

  function buildExportSVG(res, W) {
    var m = res.matrix;
    var fg = safeColor(state.color);
    var layout = exportLayout(W, m.size, !!res.caption);
    var parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + W + '" viewBox="0 0 ' + W + ' ' + W + '" role="img" aria-label="QR 코드">');
    parts.push('<rect width="100%" height="100%" fill="#ffffff"/>');
    parts.push('<path fill="' + fg + '" d="' + qrPathD(m, layout.core.x, layout.core.y, layout.mod) + '"/>');
    parts.push(badgeSVG(layout.core, state.badge, fg));
    if (res.caption) {
      var maxW = W - layout.margin * 2;
      var fs = Math.round(layout.captionH * 0.48);
      var mc = measureCtx || (measureCtx = document.createElement('canvas').getContext('2d'));
      mc.font = '800 ' + fs + 'px ' + FONT_FAMILY;
      while (fs > 10 && mc.measureText(res.caption).width > maxW) {
        fs -= 1; mc.font = '800 ' + fs + 'px ' + FONT_FAMILY;
      }
      var ty = W - layout.margin - layout.captionH / 2;
      parts.push('<text x="' + (W / 2).toFixed(2) + '" y="' + (ty + fs * 0.36).toFixed(2) + '" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-weight="800" font-size="' + fs + '" fill="#17150f">' + esc(res.caption) + '</text>');
    }
    parts.push('</svg>');
    return parts.join('');
  }

  var measureCtx = null;
  function measureText(text, weight, size, family) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = weight + ' ' + size + 'px ' + (family || FONT_FAMILY);
    return measureCtx.measureText(text).width;
  }
  function fitFontSize(text, weight, startSize, maxWidth) {
    var s = startSize;
    while (s > 8 && measureText(text, weight, s) > maxWidth) s -= 1;
    return s;
  }

  /* ---------------- 매장 부착용 인쇄 카드 SVG ---------------- */
  function cardSpec(kind) {
    if (kind === 'mini') {
      return { w: 300, h: 420, pad: 20, pillY: 30, pillH: 26, pillFont: 13, titleY: 86, titleFont: 24, qrTop: 102, qrBox: 208, ssidFont: 13, capFont: 16, footFont: 10, accentInset: 16, accentH: 6 };
    }
    return { w: 420, h: 594, pad: 30, pillY: 40, pillH: 34, pillFont: 17.5, titleY: 120, titleFont: 36, qrTop: 148, qrBox: 286, ssidFont: 18, capFont: 24, footFont: 12.5, accentInset: 24, accentH: 8 };
  }

  function buildCardSVG(res, kind) {
    var K = cardSpec(kind);
    var m = res.matrix;
    var fg = safeColor(state.color);
    var w = K.w, h = K.h;
    var title = (state.cardTitle || '').trim() || MODE_DEFAULTS[state.mode].title;
    var label = MODE_DEFAULTS[state.mode].label;
    var p = [];
    p.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="매장 안내 카드">');
    p.push('<rect width="' + w + '" height="' + h + '" fill="#ffffff"/>');
    p.push('<rect x="' + K.accentInset + '" y="' + K.accentInset + '" width="' + (w - K.accentInset * 2) + '" height="' + K.accentH + '" rx="' + (K.accentH / 2) + '" fill="#0369a1"/>');
    // 모드 배지(알약)
    var pillW = measureText(label, '800', K.pillFont) + (kind === 'mini' ? 30 : 42);
    var pillX = (w - pillW) / 2, pillY = K.pillY;
    p.push('<rect x="' + pillX.toFixed(2) + '" y="' + pillY + '" width="' + pillW.toFixed(2) + '" height="' + K.pillH + '" rx="' + (K.pillH / 2) + '" fill="#e0f2fe" stroke="#bae6fd" stroke-width="1.5"/>');
    p.push('<text x="' + (w / 2).toFixed(2) + '" y="' + (pillY + K.pillH * 0.68).toFixed(2) + '" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-weight="800" font-size="' + K.pillFont + '" fill="#0c4a6e">' + esc(label) + '</text>');
    // 제목
    var ts = fitFontSize(title, '800', K.titleFont, w - K.pad * 2);
    p.push('<text x="' + (w / 2).toFixed(2) + '" y="' + K.titleY + '" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-weight="800" font-size="' + ts + '" fill="#17150f">' + esc(title) + '</text>');
    // QR (조용한 여백 4모듈 포함)
    var box = K.qrBox;
    var totalMod = m.size + 8;
    var mod = box / totalMod;
    var qx = (w - box) / 2, qy = K.qrTop;
    var core = { x: qx + mod * 4, y: qy + mod * 4, size: mod * m.size };
    p.push('<path fill="' + fg + '" d="' + qrPathD(m, core.x, core.y, mod) + '"/>');
    p.push(badgeSVG(core, state.badge, fg));
    // 아래쪽: SSID 칩 → 안내 문구
    var cur = qy + box;
    if (state.mode === 'wifi' && res.content && res.content.ssid) {
      var ssidText = '네트워크 이름 : ' + res.content.ssid;
      var ss = fitFontSize(ssidText, '700', K.ssidFont, w - K.pad * 2 - 24);
      var chipW = Math.min(w - K.pad * 2, measureText(ssidText, '700', ss) + 26);
      var chipH = K.ssidFont + 15;
      cur += kind === 'mini' ? 12 : 20;
      p.push('<rect x="' + ((w - chipW) / 2).toFixed(2) + '" y="' + cur.toFixed(2) + '" width="' + chipW.toFixed(2) + '" height="' + chipH + '" rx="' + (chipH / 2) + '" fill="#f1f5f9" stroke="#e2e8f0" stroke-width="1"/>');
      p.push('<text x="' + (w / 2).toFixed(2) + '" y="' + (cur + chipH * 0.68).toFixed(2) + '" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-weight="700" font-size="' + ss + '" fill="#334155">' + esc(ssidText) + '</text>');
      cur += chipH;
    }
    if (res.caption) {
      var cs = fitFontSize(res.caption, '800', K.capFont, w - K.pad * 2);
      var capY = cur + (kind === 'mini' ? 28 : 42);
      p.push('<text x="' + (w / 2).toFixed(2) + '" y="' + capY.toFixed(2) + '" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-weight="800" font-size="' + cs + '" fill="#17150f">' + esc(res.caption) + '</text>');
    }
    // 꼬리말
    p.push('<text x="' + (w / 2).toFixed(2) + '" y="' + (h - (kind === 'mini' ? 16 : 24)) + '" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-weight="600" font-size="' + K.footFont + '" fill="#7c7466">번제로 무료 QR · 만료·스캔 제한·워터마크 없음</text>');
    p.push('</svg>');
    return p.join('');
  }

  /* ---------------- 화면 반영 ---------------- */
  function setHint(el, text, type) {
    if (!el) return;
    el.innerHTML = text || '';
    el.className = 'hint' + (type ? ' ' + type : '');
    el.hidden = !text;
  }

  function updateHints(content) {
    if (state.mode === 'wifi') {
      var h = $('wifi-hint');
      if (content && content.warn) setHint(h, content.warn, 'warn');
      else if (content && !content.ok && !content.empty && content.error) setHint(h, content.msg.replace(/<br>/g, ' '), 'danger');
      else {
        var sec = $('wifi-sec').value;
        if (sec === 'nopass') setHint(h, '비밀번호 없는 개방형 와이파이로 만듭니다. (WIFI:T:nopass)', '');
        else setHint(h, '표준 Wi-Fi QR 형식(WIFI:T:' + sec + ';S:…;P:…;;)으로 만듭니다. 손님은 카메라로 스캔하면 바로 연결됩니다.', '');
      }
    } else if (state.mode === 'link') {
      var hl = $('link-hint');
      if (content && content.warn) setHint(hl, content.warn, 'warn');
      else if (content && !content.ok && !content.empty && content.error) setHint(hl, '주소 형식: https://... 또는 instagram.com/아이디', 'danger');
      else setHint(hl, 'http:// 없이 적어도 https://를 자동으로 붙입니다. 인스타·유튜브·네이버 스마트스토어·메뉴판·카카오톡 채널 모두 OK.', '');
    } else {
      var ht = $('text-hint');
      if (state.textTel) setHint(ht, '입력한 번호를 tel: 링크로 바꿉니다. (예: 010-1234-5678 → tel:01012345678)', '');
      else setHint(ht, '와이파이 안내, 주차 안내, 계좌번호, 짧은 문구 등 무엇이든 QR로 만들 수 있습니다.', '');
    }
  }

  function showEmpty(isError, html, small) {
    var box = $('preview-empty');
    box.hidden = false;
    box.className = 'preview-empty' + (isError ? ' is-error' : '');
    box.innerHTML = '<span class="pe-ico" aria-hidden="true">' + (isError ? '⚠️' : '📱') + '</span><span>' + html + '</span><small>' + (small || '입력값은 서버로 전송되지 않고 이 브라우저에서만 처리됩니다.') + '</small>';
  }

  function updatePrintArea(res) {
    var pv = $('print-preview'), sheet = $('print-sheet');
    var btn = $('print-btn');
    if (!res.ok) {
      pv.innerHTML = '<p class="print-empty">QR을 만들면 매장 부착용<br>A4·미니 안내 카드가 여기에 나타납니다.</p>';
      sheet.innerHTML = '';
      btn.disabled = true;
      return;
    }
    var svg = buildCardSVG(res, state.cardKind);
    pv.innerHTML = '<div class="pv-card" data-kind="' + state.cardKind + '">' + svg + '</div>';
    sheet.innerHTML = svg;
    sheet.setAttribute('data-kind', state.cardKind);
    btn.disabled = false;
    var ps = $('page-style');
    if (ps) ps.textContent = state.cardKind === 'mini'
      ? '@page{size:100mm 140mm;margin:0}'
      : '@page{size:210mm 297mm;margin:0}';
  }

  function renderAll() {
    var res = computeQR();
    current = res;
    var content = res.content;
    updateHints(content);

    var canvas = $('qr-canvas');
    var meta = $('qr-meta');
    var payloadEl = $('qr-payload');
    var btnPng = $('btn-png'), btnSvg = $('btn-svg');

    if (!res.ok) {
      canvas.hidden = true;
      if (res.error) showEmpty(true, res.errorMsg || 'QR을 만들 수 없습니다');
      else showEmpty(false, (content && content.msg) || '내용을 입력하면 QR이 만들어집니다');
      meta.textContent = '아직 QR이 없습니다';
      payloadEl.textContent = '—';
      btnPng.disabled = true; btnSvg.disabled = true;
      updatePrintArea(res);
      return;
    }

    canvas.hidden = false;
    $('preview-empty').hidden = true;
    var W = 720;
    canvas.width = W; canvas.height = W;
    var layout = exportLayout(W, res.matrix.size, !!res.caption);
    drawExportCanvas(canvas.getContext('2d'), W, layout, res.matrix, safeColor(state.color), state.badge, res.caption);

    meta.innerHTML = '버전 <b>' + res.matrix.version + '</b> · <b>' + res.matrix.size + '×' + res.matrix.size + '</b> 모듈 · 오류 복원 <b>' + res.ecc + '</b> · 저장 크기 <b>' + state.size + 'px</b> · 서버 전송 <b>0</b>';
    payloadEl.textContent = res.content.payload;
    btnPng.disabled = false; btnSvg.disabled = false;
    btnPng.textContent = '⬇️ 고화질 PNG 저장 (' + state.size + 'px)';
    updatePrintArea(res);
  }

  var rafPending = false;
  function scheduleRender() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () { rafPending = false; renderAll(); });
  }

  /* ---------------- 내보내기 ---------------- */
  function exportPNG() {
    if (!current.ok) return;
    var W = state.size;
    var c = document.createElement('canvas');
    c.width = W; c.height = W;
    var ctx = c.getContext('2d');
    var layout = exportLayout(W, current.matrix.size, !!current.caption);
    drawExportCanvas(ctx, W, layout, current.matrix, safeColor(state.color), state.badge, current.caption);
    var filename = 'bunzero-qr-' + state.mode + '-' + W + '.png';
    if (c.toBlob) {
      c.toBlob(function (blob) {
        if (!blob) { toast('PNG 저장에 실패했습니다. 다시 시도하시기 바랍니다.'); return; }
        downloadBlob(blob, filename);
        toast('고화질 PNG(' + W + 'px)를 저장했습니다 · 여백 포함');
      }, 'image/png');
    } else {
      var a = document.createElement('a');
      a.href = c.toDataURL('image/png'); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      toast('고화질 PNG(' + W + 'px)를 저장했습니다');
    }
  }

  function exportSVG() {
    if (!current.ok) return;
    var svg = buildExportSVG(current, state.size);
    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, 'bunzero-qr-' + state.mode + '.svg');
    toast('벡터 SVG를 저장했습니다 · 인쇄해도 깨지지 않습니다');
  }

  /* ---------------- 모드 전환 ---------------- */
  function setMode(mode) {
    if (!MODE_DEFAULTS[mode]) return;
    state.mode = mode;
    var tabs = document.querySelectorAll('.mode-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-mode') === mode;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].setAttribute('tabindex', on ? '0' : '-1');
      tabs[i].classList.toggle('is-on', on);
    }
    ['wifi', 'link', 'text'].forEach(function (m) {
      var p = $('panel-' + m);
      if (p) p.hidden = m !== mode;
    });
    if (!state.captionDirty) {
      state.caption = MODE_DEFAULTS[mode].caption;
      $('caption').value = state.caption;
    }
    if (!state.titleDirty) {
      state.cardTitle = MODE_DEFAULTS[mode].title;
      $('card-title').value = state.cardTitle;
    }
    scheduleRender();
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function init() {
    // 모드 탭
    var tabs = document.querySelectorAll('.mode-tab');
    for (var i = 0; i < tabs.length; i++) {
      (function (tab, idx) {
        tab.addEventListener('click', function () { setMode(tab.getAttribute('data-mode')); });
        tab.addEventListener('keydown', function (e) {
          var next = -1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
          if (next < 0) return;
          e.preventDefault();
          tabs[next].focus();
          setMode(tabs[next].getAttribute('data-mode'));
        });
      })(tabs[i], i);
    }

    // 와이파이
    ['wifi-ssid', 'wifi-pass'].forEach(function (id) {
      $(id).addEventListener('input', scheduleRender);
    });
    $('wifi-sec').addEventListener('change', function () {
      var nopass = $('wifi-sec').value === 'nopass';
      $('wifi-pass-field').hidden = nopass;
      scheduleRender();
    });
    $('wifi-hidden').addEventListener('change', scheduleRender);
    $('wifi-pass-toggle').addEventListener('click', function () {
      var inp = $('wifi-pass');
      var showing = inp.type === 'text';
      inp.type = showing ? 'password' : 'text';
      this.textContent = showing ? '보기' : '숨기기';
      this.setAttribute('aria-label', showing ? '비밀번호 보기' : '비밀번호 숨기기');
    });

    // 링크
    $('link-url').addEventListener('input', scheduleRender);
    var chips = document.querySelectorAll('.chip[data-url]');
    for (var c = 0; c < chips.length; c++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          var url = chip.getAttribute('data-url');
          var inp = $('link-url');
          inp.value = url;
          inp.focus();
          // 마지막 경로(아이디 부분)를 선택해 바로 덮어쓸 수 있게
          var slash = url.lastIndexOf('/');
          if (slash >= 0 && slash < url.length - 1) {
            try { inp.setSelectionRange(slash + 1, url.length); } catch (e) {}
          }
          scheduleRender();
        });
      })(chips[c]);
    }

    // 자유 텍스트·전화
    $('text-value').addEventListener('input', scheduleRender);
    $('text-tel').addEventListener('change', function () {
      state.textTel = this.checked;
      scheduleRender();
    });

    // 색상
    var sws = document.querySelectorAll('.swatch[data-color]');
    for (var s = 0; s < sws.length; s++) {
      (function (sw) {
        sw.addEventListener('click', function () {
          state.color = sw.getAttribute('data-color');
          for (var k = 0; k < sws.length; k++) sws[k].setAttribute('aria-pressed', sws[k] === sw ? 'true' : 'false');
          $('qr-color-custom').value = state.color;
          scheduleRender();
        });
      })(sws[s]);
    }
    $('qr-color-custom').addEventListener('input', function () {
      state.color = this.value;
      for (var k = 0; k < sws.length; k++) sws[k].setAttribute('aria-pressed', sws[k].getAttribute('data-color').toLowerCase() === state.color.toLowerCase() ? 'true' : 'false');
      scheduleRender();
    });

    // 가운데 아이콘 배지
    var bbs = document.querySelectorAll('.seg-btn[data-badge]');
    for (var b = 0; b < bbs.length; b++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          state.badge = btn.getAttribute('data-badge');
          for (var k = 0; k < bbs.length; k++) bbs[k].setAttribute('aria-pressed', bbs[k] === btn ? 'true' : 'false');
          scheduleRender();
        });
      })(bbs[b]);
    }

    // 안내 문구
    $('caption').addEventListener('input', function () {
      state.caption = this.value;
      state.captionDirty = this.value.trim() !== MODE_DEFAULTS[state.mode].caption;
      scheduleRender();
    });
    $('caption-reset').addEventListener('click', function () {
      state.caption = MODE_DEFAULTS[state.mode].caption;
      state.captionDirty = false;
      $('caption').value = state.caption;
      scheduleRender();
    });

    // 크기
    var szs = document.querySelectorAll('.seg-btn[data-size]');
    for (var z = 0; z < szs.length; z++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          state.size = parseInt(btn.getAttribute('data-size'), 10);
          for (var k = 0; k < szs.length; k++) szs[k].setAttribute('aria-pressed', szs[k] === btn ? 'true' : 'false');
          scheduleRender();
          toast('저장 크기: ' + state.size + 'px');
        });
      })(szs[z]);
    }

    // 카드 종류·제목
    var cks = document.querySelectorAll('.seg-btn[data-card]');
    for (var kk = 0; kk < cks.length; kk++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          state.cardKind = btn.getAttribute('data-card');
          for (var k = 0; k < cks.length; k++) cks[k].setAttribute('aria-pressed', cks[k] === btn ? 'true' : 'false');
          scheduleRender();
        });
      })(cks[kk]);
    }
    $('card-title').addEventListener('input', function () {
      state.cardTitle = this.value;
      state.titleDirty = this.value.trim() !== MODE_DEFAULTS[state.mode].title;
      scheduleRender();
    });

    // 저장·인쇄
    $('btn-png').addEventListener('click', exportPNG);
    $('btn-svg').addEventListener('click', exportSVG);
    $('print-btn').addEventListener('click', function () {
      if (!current.ok) { toast('먼저 QR을 만들어 주시기 바랍니다'); return; }
      window.print();
    });

    // 초기 상태
    $('caption').value = state.caption;
    $('card-title').value = state.cardTitle;
    $('qr-color-custom').value = state.color;
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
