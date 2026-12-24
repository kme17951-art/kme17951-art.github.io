/* ==========================================================================
   📸 증명사진·여권사진 규격 맞춤 — 번제로 (번거로움 ZERO)
   100% 브라우저(HTML5 Canvas) 로컬 처리 · 서버 전송 없음
   ========================================================================== */
(function () {
  'use strict';

  var DPI = 300;
  var FONT = '"Pretendard", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

  var PRESETS = {
    '3x4': { label: '반명함·이력서', mmW: 30, mmH: 40, w: 354, h: 472, file: '증명사진_3x4cm',
      guide: { crown: 0.085, headLo: 0.625, headHi: 0.72, eye: 0.43, shoulder: 0.88, headLabel: '2.5~2.9cm' } },
    'passport': { label: '여권·민원·운전면허', mmW: 35, mmH: 45, w: 413, h: 531, file: '여권사진_3.5x4.5cm',
      guide: { crown: 0.08, headLo: 0.71, headHi: 0.80, eye: 0.44, shoulder: 0.88, headLabel: '3.2~3.6cm' } },
    'usvisa': { label: '미국 비자', mmW: 50, mmH: 50, w: 591, h: 591, file: '증명사진_5x5cm',
      guide: { crown: 0.085, headLo: 0.50, headHi: 0.70, eye: 0.42, shoulder: 0.90, headLabel: '2.5~3.5cm' } }
  };
  var GUIDE_CUSTOM = { crown: 0.08, headLo: 0.60, headHi: 0.78, eye: 0.42, shoulder: 0.88, headLabel: '정수리~턱' };

  var PAPERS = {
    '4x6': { w: 1200, h: 1800, label: '4×6인치 (10×15cm)', page: '101.6mm 152.4mm', cssW: '101.6mm', cssH: '152.4mm' },
    'a4': { w: 2480, h: 3508, label: 'A4 (210×297mm)', page: 'A4 portrait', cssW: '210mm', cssH: '297mm' }
  };

  var BG_COLORS = { none: null, white: '#ffffff', gray: '#f1f2f4', blue: '#dbeafe' };

  function $(id) { return document.getElementById(id); }

  var state = {
    src: null,
    srcName: '',
    srcW: 0, srcH: 0,
    hasAlpha: false,
    preset: 'passport',
    custom: { unit: 'mm', w: 3.5, h: 4.5, pxW: 413, pxH: 531 },
    outW: 413, outH: 531, mmW: 35, mmH: 45,
    view: { zoom: 1, ox: 0, oy: 0, rot: 0, flip: false },
    adjust: { bright: 0, contrast: 0 },
    bg: 'none',
    guides: true,
    targetKB: 0,
    sheet: { paper: '4x6', margin: 5, gap: 3, cut: true },
    result: null,
    dirty: true,
    sheetCanvas: null
  };

  var FILTER_OK = (function () {
    try {
      var c = document.createElement('canvas').getContext('2d');
      c.filter = 'brightness(110%)';
      return c.filter === 'brightness(110%)';
    } catch (e) { return false; }
  })();

  /* ------------------------------------------------------------------ */
  /* 공통 유틸                                                           */
  /* ------------------------------------------------------------------ */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtKB(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + 'MB';
    return (bytes / 1024).toFixed(1) + 'KB';
  }

  function fmtNum(v) {
    var n = Math.round(v * 100) / 100;
    return String(n);
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }

  function canvasToBlob(c, type, q) {
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) {
        if (b) resolve(b); else reject(new Error('blob'));
      }, type, q);
    });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* 규격 계산                                                           */
  /* ------------------------------------------------------------------ */
  function mmToPx(mm) { return Math.round(mm * DPI / 25.4); }

  function applyPresetDims() {
    if (state.preset === 'custom') {
      var c = state.custom;
      state.outW = c.pxW; state.outH = c.pxH;
      state.mmW = Math.round(c.pxW / DPI * 25.4 * 10) / 10;
      state.mmH = Math.round(c.pxH / DPI * 25.4 * 10) / 10;
    } else {
      var p = PRESETS[state.preset];
      state.outW = p.w; state.outH = p.h;
      state.mmW = p.mmW; state.mmH = p.mmH;
    }
  }

  function updateCustomFromInputs() {
    var c = state.custom;
    var wEl = $('cw-input'), hEl = $('ch-input');
    var wv = parseFloat(wEl.value), hv = parseFloat(hEl.value);
    if (!isFinite(wv) || wv <= 0) wv = c.w;
    if (!isFinite(hv) || hv <= 0) hv = c.h;
    if (c.unit === 'mm') {
      wv = Math.min(200, Math.max(0.5, wv));
      hv = Math.min(200, Math.max(0.5, hv));
      c.w = wv; c.h = hv;
      c.pxW = Math.min(2000, Math.max(50, mmToPx(wv)));
      c.pxH = Math.min(2000, Math.max(50, mmToPx(hv)));
      $('cw-hint').textContent = 'mm (300dpi 기준 ' + c.pxW + 'px)';
      $('ch-hint').textContent = 'mm (300dpi 기준 ' + c.pxH + 'px)';
    } else {
      wv = Math.min(2000, Math.max(50, Math.round(wv)));
      hv = Math.min(2000, Math.max(50, Math.round(hv)));
      c.pxW = wv; c.pxH = hv;
      c.w = Math.round(wv / DPI * 25.4 * 10) / 10;
      c.h = Math.round(hv / DPI * 25.4 * 10) / 10;
      $('cw-hint').textContent = 'px (300dpi 기준 ' + c.w + 'mm)';
      $('ch-hint').textContent = 'px (300dpi 기준 ' + c.h + 'mm)';
    }
    c.pxW = c.unit === 'mm' ? Math.min(2000, Math.max(50, mmToPx(c.w))) : Math.min(2000, Math.max(50, Math.round(c.pxW)));
    c.pxH = c.unit === 'mm' ? Math.min(2000, Math.max(50, mmToPx(c.h))) : Math.min(2000, Math.max(50, Math.round(c.pxH)));
    $('custom-summary').textContent = fmtNum(c.w) + '×' + fmtNum(c.h) + 'cm → ' + c.pxW + '×' + c.pxH + 'px';
    applyPresetDims();
    syncSizeUi();
    onConfigChange();
  }

  function syncSizeUi() {
    var label = state.preset === 'custom' ? '직접 입력' : PRESETS[state.preset].label;
    $('size-summary').textContent = label + ' · ' + fmtNum(state.mmW) + '×' + fmtNum(state.mmH) + 'cm → ' + state.outW + '×' + state.outH + 'px (300dpi)';
    var badge = $('stage-dim');
    if (badge) badge.textContent = state.outW + '×' + state.outH + 'px';
  }

  function getGuideSpec() {
    if (state.preset === 'custom') return GUIDE_CUSTOM;
    return PRESETS[state.preset].guide;
  }

  /* ------------------------------------------------------------------ */
  /* 예시 인물 일러스트 (Canvas ─ 가상 인물)                             */
  /* ------------------------------------------------------------------ */
  function buildSample() {
    var W = 1100, H = 1200;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    var cx = 550;

    // 배경 (밝은 스튜디오 회백색)
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fcfdfe'); g.addColorStop(1, '#e9eef3');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var rg = x.createRadialGradient(cx, 480, 120, cx, 600, 860);
    rg.addColorStop(0, 'rgba(255,255,255,.75)'); rg.addColorStop(1, 'rgba(206,218,230,.30)');
    x.fillStyle = rg; x.fillRect(0, 0, W, H);

    // 정장 어깨
    x.fillStyle = '#2f3b4a';
    x.beginPath();
    x.moveTo(70, H); x.bezierCurveTo(100, 1030, 300, 1052, 440, 1066);
    x.lineTo(660, 1066); x.bezierCurveTo(800, 1052, 1000, 1030, 1030, H);
    x.closePath(); x.fill();
    // 와이셔츠 V
    x.fillStyle = '#ffffff';
    x.beginPath(); x.moveTo(440, 1064); x.lineTo(cx, H); x.lineTo(660, 1064); x.closePath(); x.fill();
    // 칼라
    x.fillStyle = '#ffffff'; x.strokeStyle = '#d5dce4'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(440, 1064); x.lineTo(508, 1128); x.lineTo(cx, 1094); x.lineTo(592, 1128); x.lineTo(660, 1064); x.closePath(); x.fill(); x.stroke();

    // 목
    x.fillStyle = '#edc29c';
    x.beginPath(); x.moveTo(478, 870); x.quadraticCurveTo(482, 992, 446, 1068);
    x.lineTo(654, 1068); x.quadraticCurveTo(618, 992, 622, 870); x.closePath(); x.fill();
    x.fillStyle = 'rgba(188,138,98,.32)';
    x.beginPath(); x.ellipse(cx, 916, 70, 28, 0, 0, Math.PI * 2); x.fill();

    // 귀
    x.fillStyle = '#f1c9a5';
    x.beginPath(); x.ellipse(286, 600, 30, 66, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(814, 600, 30, 66, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(168,118,82,.45)'; x.lineWidth = 4;
    x.beginPath(); x.ellipse(288, 604, 15, 40, 0, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.ellipse(812, 604, 15, 40, 0, 0, Math.PI * 2); x.stroke();

    // 얼굴
    x.fillStyle = '#f5d1b1';
    x.beginPath(); x.ellipse(cx, 592, 254, 374, 0, 0, Math.PI * 2); x.fill();

    // 머리카락 (정수리·옆)
    x.fillStyle = '#2b2622';
    x.beginPath();
    x.moveTo(292, 560);
    x.bezierCurveTo(268, 330, 372, 112, cx, 112);
    x.bezierCurveTo(728, 112, 832, 330, 808, 560);
    x.bezierCurveTo(786, 448, 742, 356, 664, 320);
    x.bezierCurveTo(620, 300, 584, 290, cx, 290);
    x.bezierCurveTo(516, 290, 480, 300, 436, 320);
    x.bezierCurveTo(358, 356, 314, 448, 292, 560);
    x.closePath(); x.fill();
    // 옆머리 (구렛나루)
    x.beginPath(); x.moveTo(292, 540); x.bezierCurveTo(282, 590, 292, 640, 312, 678); x.bezierCurveTo(332, 636, 336, 590, 332, 540); x.fill();
    x.beginPath(); x.moveTo(808, 540); x.bezierCurveTo(818, 590, 808, 640, 788, 678); x.bezierCurveTo(768, 636, 764, 590, 768, 540); x.fill();

    // 눈썹
    x.strokeStyle = '#3a322b'; x.lineWidth = 17; x.lineCap = 'round';
    x.beginPath(); x.moveTo(376, 470); x.quadraticCurveTo(436, 442, 504, 462); x.stroke();
    x.beginPath(); x.moveTo(724, 470); x.quadraticCurveTo(664, 442, 596, 462); x.stroke();

    // 눈
    function eye(ex) {
      x.fillStyle = '#ffffff';
      x.beginPath(); x.ellipse(ex, 534, 64, 31, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#43342a';
      x.beginPath(); x.arc(ex, 534, 23, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#12100e';
      x.beginPath(); x.arc(ex, 534, 11, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffffff';
      x.beginPath(); x.arc(ex - 8, 527, 6, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#2b2622'; x.lineWidth = 8;
      x.beginPath(); x.ellipse(ex, 534, 64, 31, 0, Math.PI, Math.PI * 2); x.stroke();
    }
    eye(440); eye(660);

    // 코
    x.strokeStyle = 'rgba(168,118,82,.55)'; x.lineWidth = 6;
    x.beginPath(); x.moveTo(cx, 566); x.quadraticCurveTo(cx + 14, 640, cx + 22, 676);
    x.quadraticCurveTo(cx, 698, cx - 22, 676); x.stroke();

    // 입
    x.strokeStyle = '#b26a5c'; x.lineWidth = 10;
    x.beginPath(); x.moveTo(488, 756); x.quadraticCurveTo(cx, 776, 612, 756); x.stroke();
    x.strokeStyle = 'rgba(210,140,125,.5)'; x.lineWidth = 7;
    x.beginPath(); x.moveTo(506, 774); x.quadraticCurveTo(cx, 790, 594, 774); x.stroke();

    // 볼터치
    x.fillStyle = 'rgba(235,150,130,.15)';
    x.beginPath(); x.ellipse(390, 650, 52, 30, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(710, 650, 52, 30, 0, 0, Math.PI * 2); x.fill();

    return c;
  }

  /* ------------------------------------------------------------------ */
  /* 사진 합성                                                           */
  /* ------------------------------------------------------------------ */
  function buildFilter() {
    var b = state.adjust.bright, c = state.adjust.contrast;
    if (!b && !c) return '';
    return 'brightness(' + (100 + b) + '%) contrast(' + (100 + c) + '%)';
  }

  function drawPhoto(canvas, W, H, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    var bg = BG_COLORS[state.bg];
    if (opts.forceWhiteBg && !bg) bg = '#ffffff';
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
    if (!state.src) return;

    var sw = state.src.width, sh = state.src.height;
    var rot = state.view.rot;
    var rw = (rot % 180 !== 0) ? sh : sw;
    var rh = (rot % 180 !== 0) ? sw : sh;
    var s = Math.max(W / rw, H / rh) * state.view.zoom;

    ctx.save();
    ctx.translate(W / 2 + state.view.ox * W, H / 2 + state.view.oy * H);
    ctx.scale(state.view.flip ? -1 : 1, 1);
    ctx.rotate(rot * Math.PI / 180);
    var filt = buildFilter();
    if (filt && FILTER_OK) ctx.filter = filt;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(state.src, -sw * s / 2, -sh * s / 2, sw * s, sh * s);
    ctx.restore();

    if (filt && !FILTER_OK) applyPixelAdjust(canvas);
  }

  function applyPixelAdjust(canvas) {
    try {
      var ctx = canvas.getContext('2d');
      var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var d = img.data;
      var b = 1 + state.adjust.bright / 100;
      var c = 1 + state.adjust.contrast / 100;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        for (var k = 0; k < 3; k++) {
          var v = d[i + k] / 255;
          v = ((v - 0.5) * c + 0.5) * b;
          d[i + k] = v < 0 ? 0 : (v > 1 ? 255 : Math.round(v * 255));
        }
      }
      ctx.putImageData(img, 0, 0);
    } catch (e) { /* 무시 */ }
  }

  function applyViewReset() {
    state.view.zoom = 1; state.view.ox = 0; state.view.oy = 0; state.view.rot = 0; state.view.flip = false;
  }

  /* ------------------------------------------------------------------ */
  /* 가이드선                                                            */
  /* ------------------------------------------------------------------ */
  function pill(ctx, text, x, y, align, W) {
    var fs = Math.max(10, Math.round(W * 0.029));
    ctx.font = '700 ' + fs + 'px ' + FONT;
    var tw = ctx.measureText(text).width;
    var pw = tw + fs * 0.9, ph = fs * 1.65;
    var bx = x;
    if (align === 'center') bx = x - pw / 2;
    else if (align === 'right') bx = x - pw;
    bx = Math.max(2, Math.min(W - pw - 2, bx));
    var by = Math.max(2, Math.min(ctx.canvas.height - ph - 2, y - ph / 2));
    ctx.fillStyle = 'rgba(23,21,15,.82)';
    roundRect(ctx, bx, by, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = '#fdfbf4';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, bx + fs * 0.45, by + ph / 2 + 1);
  }

  function drawGuides(W, H) {
    var gc = $('guide-canvas');
    gc.width = W; gc.height = H;
    var ctx = gc.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    if (!state.guides || !state.src) return;

    var g = getGuideSpec();
    var lw = Math.max(1.2, W / 280);
    var crownY = g.crown * H;
    var chinLoY = (g.crown + g.headLo) * H;
    var chinHiY = (g.crown + g.headHi) * H;
    var eyeY = g.eye * H;
    var shY = g.shoulder * H;

    // 권장 턱 구간 밴드
    ctx.fillStyle = 'rgba(16,185,129,.15)';
    ctx.fillRect(0, chinLoY, W, chinHiY - chinLoY);

    // 얼굴 중앙 세로선
    ctx.save();
    ctx.setLineDash([lw * 4, lw * 4]);
    ctx.strokeStyle = 'rgba(15,118,110,.55)';
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    // 어깨 폭 가이드 (얼굴 양옆 25%/75%)
    ctx.setLineDash([lw * 3, lw * 5]);
    ctx.strokeStyle = 'rgba(60,55,45,.38)';
    ctx.beginPath(); ctx.moveTo(W * 0.22, eyeY); ctx.lineTo(W * 0.22, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W * 0.78, eyeY); ctx.lineTo(W * 0.78, H); ctx.stroke();
    ctx.restore();

    // 정수리선
    ctx.strokeStyle = 'rgba(15,118,110,.95)'; ctx.lineWidth = lw;
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(0, crownY); ctx.lineTo(W, crownY); ctx.stroke();
    pill(ctx, '정수리', 8, crownY - lw * 2, 'left', W);

    // 눈높이선
    ctx.save();
    ctx.setLineDash([lw * 6, lw * 4]);
    ctx.strokeStyle = 'rgba(180,83,9,.92)'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(0, eyeY); ctx.lineTo(W, eyeY); ctx.stroke();
    ctx.restore();
    pill(ctx, '눈높이', W - 8, eyeY - lw * 2, 'right', W);

    // 턱 권장 구간 선
    ctx.save();
    ctx.setLineDash([lw * 5, lw * 4]);
    ctx.strokeStyle = 'rgba(5,150,105,.95)'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(0, chinLoY); ctx.lineTo(W, chinLoY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, chinHiY); ctx.lineTo(W, chinHiY); ctx.stroke();
    ctx.restore();
    pill(ctx, '턱 ' + g.headLabel, 8, (chinLoY + chinHiY) / 2, 'left', W);

    // 어깨선
    ctx.save();
    ctx.setLineDash([lw * 2, lw * 3]);
    ctx.strokeStyle = 'rgba(60,55,45,.65)'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(0, shY); ctx.lineTo(W, shY); ctx.stroke();
    ctx.restore();
    pill(ctx, '어깨선', W - 8, shY, 'right', W);
  }

  /* ------------------------------------------------------------------ */
  /* 미리보기 렌더                                                       */
  /* ------------------------------------------------------------------ */
  var PREVIEW_MAX = 520;

  function renderPreview() {
    if (!state.src) return;
    var k = Math.min(1, PREVIEW_MAX / Math.max(state.outW, state.outH));
    var pvW = Math.max(40, Math.round(state.outW * k));
    var pvH = Math.max(40, Math.round(state.outH * k));
    var pv = $('preview-canvas');
    pv.width = pvW; pv.height = pvH;
    drawPhoto(pv, pvW, pvH, { forceWhiteBg: false });
    drawGuides(pvW, pvH);
  }

  /* ------------------------------------------------------------------ */
  /* 사진 불러오기                                                       */
  /* ------------------------------------------------------------------ */
  function decodeImage(file) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      function fallback() {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); if (!settled) { settled = true; resolve(img); } };
        img.onerror = function () { URL.revokeObjectURL(url); if (!settled) { settled = true; reject(new Error('decode')); } };
        img.src = url;
      }
      if (typeof createImageBitmap === 'function') {
        try {
          createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
            if (!settled) { settled = true; resolve(bmp); }
          }, function () { fallback(); });
        } catch (e) { fallback(); }
      } else fallback();
    });
  }

  function canvasFromSource(src, w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    return c;
  }

  function detectAlpha(canvas) {
    try {
      var tw = Math.min(canvas.width, 180);
      var th = Math.max(1, Math.round(canvas.height * tw / canvas.width));
      var t = document.createElement('canvas'); t.width = tw; t.height = th;
      var tctx = t.getContext('2d');
      tctx.drawImage(canvas, 0, 0, tw, th);
      var d = tctx.getImageData(0, 0, tw, th).data;
      for (var i = 3; i < d.length; i += 4) { if (d[i] < 250) return true; }
      return false;
    } catch (e) { return false; }
  }

  function loadImageFile(file) {
    if (!file) return;
    var nm = (file.name || '').toLowerCase();
    if (/\.(heic|heif)$/.test(nm) || /image\/(heic|heif)/.test(file.type || '')) {
      toast('HEIC/HEIF 사진은 브라우저에서 열리지 않을 수 있습니다. 사진 앱에서 JPG로 변환한 뒤 올리시기 바랍니다.');
    }
    decodeImage(file).then(function (src) {
      var sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
      if (!sw || !sh) throw new Error('empty');
      var MAX = 1800;
      var k = Math.min(1, MAX / Math.max(sw, sh));
      var w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
      var cv = canvasFromSource(src, w, h);
      if (src.close) { try { src.close(); } catch (e) {} }
      state.src = cv;
      state.srcW = sw; state.srcH = sh;
      state.srcName = file.name || '내 사진';
      state.hasAlpha = detectAlpha(cv);
      applyViewReset();
      state.adjust.bright = 0; state.adjust.contrast = 0;
      state.bg = 'none';
      syncControls();
      onPhotoReady('원본 ' + sw + '×' + sh + ' · ' + fmtKB(file.size || 0) + (state.hasAlpha ? ' · 투명 PNG' : ''));
      toast('사진을 불러왔습니다. 브라우저 안에서만 처리됩니다.');
    }).catch(function () {
      toast('사진을 열지 못했습니다. JPG·PNG·WebP 파일인지 확인하시고, HEIC라면 JPG로 변환한 뒤 올리시기 바랍니다.');
    });
  }

  function loadSample() {
    state.src = buildSample();
    state.srcW = 1100; state.srcH = 1200;
    state.srcName = '예시 인물 사진 (가상 일러스트)';
    state.hasAlpha = false;
    applyViewReset();
    state.adjust.bright = 0; state.adjust.contrast = 0;
    state.bg = 'none';
    syncControls();
    onPhotoReady('원본 1100×1200 · 예시 일러스트 · 서버 전송 없음');
    toast('예시 인물 사진을 불러왔습니다. 실제 사진으로 바꾸려면 [사진 바꾸기]를 누르시기 바랍니다.');
  }

  function onPhotoReady(metaText) {
    $('upload-card').hidden = true;
    $('editor-card').hidden = false;
    $('save-card').hidden = false;
    $('sheet-card').hidden = false;
    $('file-name').textContent = state.srcName;
    $('file-meta').textContent = metaText;
    var hint = $('stage-hint');
    if (hint) hint.classList.remove('gone');
    onConfigChange(true);
  }

  function syncControls() {
    $('zoom-input').value = Math.round(state.view.zoom * 100);
    $('zoom-out').textContent = Math.round(state.view.zoom * 100) + '%';
    $('bright-input').value = state.adjust.bright;
    $('bright-out').textContent = (state.adjust.bright > 0 ? '+' : '') + state.adjust.bright;
    $('contrast-input').value = state.adjust.contrast;
    $('contrast-out').textContent = (state.adjust.contrast > 0 ? '+' : '') + state.adjust.contrast;
    $('flip-btn').setAttribute('aria-pressed', state.view.flip ? 'true' : 'false');
    $('guide-btn').setAttribute('aria-pressed', state.guides ? 'true' : 'false');
    var bgs = document.querySelectorAll('.bg-swatch');
    for (var i = 0; i < bgs.length; i++) bgs[i].setAttribute('aria-pressed', bgs[i].getAttribute('data-bg') === state.bg ? 'true' : 'false');
  }

  /* ------------------------------------------------------------------ */
  /* 변경 시 렌더·측정 스케줄                                            */
  /* ------------------------------------------------------------------ */
  var measureTimer = null, sheetTimer = null;
  var measureSeq = 0;
  var measurePromise = null;

  function onConfigChange(immediate) {
    applyPresetDims();
    syncSizeUi();
    state.dirty = true;
    if (state.src) {
      renderPreview();
      scheduleMeasure(immediate ? 0 : 180);
      scheduleSheet(immediate ? 0 : 180);
    }
  }

  function scheduleMeasure(delay) {
    if (measureTimer) clearTimeout(measureTimer);
    measureTimer = setTimeout(function () { measureOutput(); }, delay == null ? 180 : delay);
  }

  function scheduleSheet(delay) {
    if (sheetTimer) clearTimeout(sheetTimer);
    sheetTimer = setTimeout(function () { renderSheet(); }, delay == null ? 160 : delay);
  }

  /* ------------------------------------------------------------------ */
  /* 목표 용량 자동 맞춤 (이진 탐색)                                     */
  /* ------------------------------------------------------------------ */
  function composeExport(forceWhite) {
    var c = document.createElement('canvas');
    c.width = state.outW; c.height = state.outH;
    drawPhoto(c, state.outW, state.outH, { forceWhiteBg: !!forceWhite });
    return c;
  }

  function findQuality(canvas, limitBytes, hiQ) {
    var lo = 0.05, hi = hiQ;
    return canvasToBlob(canvas, 'image/jpeg', lo).then(function (b0) {
      if (b0.size > limitBytes) return null;
      return canvasToBlob(canvas, 'image/jpeg', hi).then(function (b1) {
        if (b1.size <= limitBytes) return { blob: b1, q: hi };
        var best = { blob: b0, q: lo };
        var steps = 9;
        function step(i) {
          if (i >= steps || hi - lo < 0.006) return Promise.resolve(best);
          var mid = (lo + hi) / 2;
          return canvasToBlob(canvas, 'image/jpeg', mid).then(function (bm) {
            if (bm.size <= limitBytes) { best = { blob: bm, q: mid }; lo = mid; }
            else hi = mid;
            return step(i + 1);
          });
        }
        return step(0);
      });
    });
  }

  function encodeWithinLimit(canvas, limitBytes) {
    if (!limitBytes) {
      return canvasToBlob(canvas, 'image/jpeg', 0.92).then(function (b) {
        return { blob: b, q: 0.92, canvas: canvas, scaled: false };
      });
    }
    return findQuality(canvas, limitBytes, 0.95).then(function (found) {
      if (found) return { blob: found.blob, q: found.q, canvas: canvas, scaled: false };
      // 품질 최저로도 초과 ─ 해상도를 단계적으로 줄임
      var cur = canvas;
      var attempts = 0;
      function shrink() {
        return canvasToBlob(cur, 'image/jpeg', 0.05).then(function (b) {
          if (b.size <= limitBytes || attempts >= 5) {
            return findQuality(cur, limitBytes, 0.92).then(function (f) {
              if (f) return { blob: f.blob, q: f.q, canvas: cur, scaled: true };
              return { blob: b, q: 0.05, canvas: cur, scaled: true };
            });
          }
          attempts++;
          var scale = Math.max(0.35, Math.min(0.92, Math.sqrt(limitBytes / b.size) * 0.95));
          var nw = Math.max(60, Math.round(cur.width * scale));
          var nh = Math.max(60, Math.round(cur.height * scale));
          var nc = document.createElement('canvas'); nc.width = nw; nc.height = nh;
          var nx = nc.getContext('2d');
          nx.imageSmoothingEnabled = true; nx.imageSmoothingQuality = 'high';
          nx.drawImage(cur, 0, 0, nw, nh);
          cur = nc;
          return shrink();
        });
      }
      return shrink();
    });
  }

  function measureOutput() {
    if (!state.src) return Promise.resolve(null);
    var seq = ++measureSeq;
    var snapW = state.outW, snapH = state.outH;
    var limitKB = state.targetKB;
    var canvas = composeExport(true);
    measurePromise = encodeWithinLimit(canvas, limitKB ? limitKB * 1024 : 0).then(function (res) {
      if (seq !== measureSeq) return state.result;
      res.limitKB = limitKB;
      res.outW = snapW; res.outH = snapH;
      state.result = res;
      state.dirty = false;
      renderStat(res);
      return res;
    }).catch(function () {
      $('out-kb').textContent = '계산 실패';
      return null;
    });
    return measurePromise;
  }

  function renderStat(res) {
    var W = res.canvas.width, H = res.canvas.height;
    $('out-px').textContent = W + '×' + H + 'px' + (res.scaled ? ' (축소)' : '');
    $('out-kb').textContent = fmtKB(res.blob.size);
    $('out-quality').textContent = 'JPG 품질 ' + Math.round(res.q * 100) + '%';
    var badge = $('out-badge');
    var note = $('out-note');
    if (!res.limitKB) {
      badge.className = 'stat-badge ok';
      badge.textContent = '제한 없음 · 고화질';
      note.textContent = '목표 용량을 고르면 JPG 품질을 이진 탐색으로 조절해 제한 이하에서 가장 높은 품질을 찾습니다.';
    } else {
      var bytesLimit = res.limitKB * 1024;
      if (res.blob.size <= bytesLimit) {
        badge.className = 'stat-badge ok';
        badge.textContent = '목표 ' + res.limitKB + 'KB 이하 충족';
        note.textContent = res.scaled
          ? '목표 용량에 맞추기 위해 해상도를 ' + W + '×' + H + 'px로 줄여 품질 ' + Math.round(res.q * 100) + '%로 저장합니다. 제출처의 픽셀 규격도 함께 확인하시기 바랍니다.'
          : '이진 탐색으로 품질을 조절해 ' + res.limitKB + 'KB 이하에서 가장 높은 품질(' + Math.round(res.q * 100) + '%)을 찾았습니다.';
      } else {
        badge.className = 'stat-badge warn';
        badge.textContent = '용량 초과 · 직접 입력으로 규격을 낮춰 보시기 바랍니다';
        note.textContent = '현재 규격에서는 ' + res.limitKB + 'KB 이하로 줄이지 못했습니다. 규격을 직접 입력으로 바꿔 가로·세로 픽셀을 줄이시기 바랍니다.';
      }
    }
  }

  function ensureResult() {
    if (state.result && !state.dirty) return Promise.resolve(state.result);
    return measureOutput().then(function (res) {
      return res || state.result;
    });
  }

  /* ------------------------------------------------------------------ */
  /* 저장                                                               */
  /* ------------------------------------------------------------------ */
  function fileBaseName() {
    var base = state.preset === 'custom'
      ? '증명사진_' + fmtNum(state.mmW) + 'x' + fmtNum(state.mmH) + 'cm'
      : PRESETS[state.preset].file;
    return base + '_' + todayStr();
  }

  function saveJpg() {
    var btn = $('dl-jpg');
    btn.disabled = true;
    var prev = btn.textContent;
    btn.textContent = '용량 맞추는 중…';
    ensureResult().then(function (res) {
      btn.disabled = false; btn.textContent = prev;
      if (!res) { toast('저장할 사진을 준비하지 못했습니다. 다시 시도하시기 바랍니다.'); return; }
      var name = fileBaseName() + (res.scaled ? '_' + res.canvas.width + 'x' + res.canvas.height : '') + '.jpg';
      downloadBlob(res.blob, name);
      toast('JPG 저장 완료 · ' + fmtKB(res.blob.size) + ' · ' + res.canvas.width + '×' + res.canvas.height + 'px');
    }).catch(function () {
      btn.disabled = false; btn.textContent = prev;
      toast('JPG 저장 중 문제가 생겼습니다. 다시 시도하시기 바랍니다.');
    });
  }

  function savePng() {
    if (!state.src) return;
    var c = composeExport(false);
    canvasToBlob(c, 'image/png').then(function (b) {
      downloadBlob(b, fileBaseName() + '_' + c.width + 'x' + c.height + '.png');
      toast('PNG 저장 완료 · ' + fmtKB(b.size) + ' (무손실)');
    }).catch(function () {
      toast('PNG 저장 중 문제가 생겼습니다. 다시 시도하시기 바랍니다.');
    });
  }

  /* ------------------------------------------------------------------ */
  /* 인화용 배치 시트                                                    */
  /* ------------------------------------------------------------------ */
  function fitGrid(W, H, pw, ph, margin, gap) {
    var availW = Math.max(1, W - 2 * margin);
    var availH = Math.max(1, H - 2 * margin);
    var cols = Math.max(1, Math.floor((availW + gap) / (pw + gap)));
    var rows = Math.max(1, Math.floor((availH + gap) / (ph + gap)));
    return { cols: cols, rows: rows, n: cols * rows, w: pw, h: ph };
  }

  function renderSheet() {
    if (!state.src) return;
    var paper = PAPERS[state.sheet.paper];
    var W = paper.w, H = paper.h;
    var pw = state.outW, ph = state.outH;
    var margin = Math.round(state.sheet.margin * DPI / 25.4);
    var gap = Math.round(state.sheet.gap * DPI / 25.4);

    var upright = fitGrid(W, H, pw, ph, margin, gap);
    var turned = fitGrid(W, H, ph, pw, margin, gap);
    turned.rot = true;
    var L = turned.n > upright.n ? turned : upright;
    if (L.n === 1 && (pw > W - 2 * margin || ph > H - 2 * margin)) {
      // 종이보다 큰 규격 ─ 여백을 0으로 두고 1장 배치
      margin = 0;
    }

    var sc = $('sheet-canvas');
    sc.width = W; sc.height = H;
    var ctx = sc.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);

    var photo = composeExport(false);

    var gridW = L.cols * L.w + (L.cols - 1) * gap;
    var gridH = L.rows * L.h + (L.rows - 1) * gap;
    var sx = Math.round((W - gridW) / 2);
    var sy = Math.round((H - gridH) / 2);

    for (var r = 0; r < L.rows; r++) {
      for (var c = 0; c < L.cols; c++) {
        var dx = sx + c * (L.w + gap);
        var dy = sy + r * (L.h + gap);
        if (L.rot) {
          ctx.save();
          ctx.translate(dx + L.w, dy);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(photo, 0, 0, pw, ph);
          ctx.restore();
        } else {
          ctx.drawImage(photo, dx, dy, L.w, L.h);
        }
      }
    }

    if (state.sheet.cut) {
      var k = W / 1200;
      ctx.save();
      ctx.strokeStyle = 'rgba(110,116,122,.78)';
      ctx.lineWidth = Math.max(1, 1.6 * k);
      ctx.setLineDash([10 * k, 7 * k]);
      for (var rr = 0; rr < L.rows; rr++) {
        for (var cc = 0; cc < L.cols; cc++) {
          var x0 = sx + cc * (L.w + gap), y0 = sy + rr * (L.h + gap);
          ctx.strokeRect(x0 + 0.5, y0 + 0.5, L.w - 1, L.h - 1);
        }
      }
      // 칸 사이 구분선 (간격이 있을 때)
      if (gap >= 2) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(150,156,162,.45)';
        ctx.lineWidth = Math.max(1, 1.2 * k);
        for (var vc = 0; vc < L.cols - 1; vc++) {
          var vx = sx + (vc + 1) * L.w + vc * gap + gap / 2;
          ctx.beginPath(); ctx.moveTo(vx, sy); ctx.lineTo(vx, sy + gridH); ctx.stroke();
        }
        for (var hr = 0; hr < L.rows - 1; hr++) {
          var hy = sy + (hr + 1) * L.h + hr * gap + gap / 2;
          ctx.beginPath(); ctx.moveTo(sx, hy); ctx.lineTo(sx + gridW, hy); ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (margin >= 25) {
      var fs = Math.round(17 * Math.max(1, W / 1200));
      ctx.fillStyle = 'rgba(124,116,102,.85)';
      ctx.font = '600 ' + fs + 'px ' + FONT;
      ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
      ctx.fillText('번제로 · ' + fmtNum(state.mmW) + '×' + fmtNum(state.mmH) + 'cm · 100% 실제 크기 인쇄용', 16, H - 10);
    }

    state.sheetCanvas = sc;
    $('sheet-info').innerHTML = paper.label + ' · <b>총 ' + L.n + '장</b> (' + L.cols + '열 × ' + L.rows + '행' +
      (L.rot && L.n >= upright.n ? ' · 자동 회전 배치' : '') + ') · ' + pw + '×' + ph + 'px';
  }

  function saveSheetPng() {
    renderSheet();
    var sc = state.sheetCanvas;
    if (!sc) return;
    canvasToBlob(sc, 'image/png').then(function (b) {
      downloadBlob(b, '증명사진_인화시트_' + state.sheet.paper + '_' + todayStr() + '.png');
      toast('인화 시트 PNG 저장 완료 · ' + fmtKB(b.size) + ' · ' + sc.width + '×' + sc.height + 'px');
    }).catch(function () {
      toast('인화 시트 저장 중 문제가 생겼습니다. 다시 시도하시기 바랍니다.');
    });
  }

  var printTimer = null;
  function printSheet() {
    renderSheet();
    var sc = state.sheetCanvas;
    if (!sc) return;
    var paper = PAPERS[state.sheet.paper];
    var area = $('print-area');
    area.style.setProperty('--print-w', paper.cssW);
    area.style.setProperty('--print-h', paper.cssH);
    var ps = $('print-page-style');
    if (!ps) { ps = document.createElement('style'); ps.id = 'print-page-style'; document.head.appendChild(ps); }
    ps.textContent = '@media print{ @page{ size: ' + paper.page + '; margin:0 } }';

    var img = $('print-img');
    var fired = false;
    function go() {
      if (fired) return;
      fired = true;
      setTimeout(function () { window.print(); }, 120);
    }
    img.onload = go;
    img.onerror = function () { toast('인쇄 이미지를 준비하지 못했습니다. 다시 시도하시기 바랍니다.'); };
    img.src = sc.toDataURL('image/png');
    if (printTimer) clearTimeout(printTimer);
    printTimer = setTimeout(function () { if (!fired && img.complete && img.naturalWidth > 0) go(); }, 700);
  }

  /* ------------------------------------------------------------------ */
  /* 포인터 드래그·휠 확대                                               */
  /* ------------------------------------------------------------------ */
  var drag = null;

  function hideHint() {
    var h = $('stage-hint');
    if (h) h.classList.add('gone');
  }

  function clampOffset(v) { return Math.max(-1.4, Math.min(1.4, v)); }

  function bindStage() {
    var pv = $('preview-canvas');
    pv.addEventListener('pointerdown', function (e) {
      if (!state.src) return;
      e.preventDefault();
      try { pv.setPointerCapture(e.pointerId); } catch (err) {}
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      pv.classList.add('is-dragging');
      hideHint();
    });
    pv.addEventListener('pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var rect = pv.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      state.view.ox = clampOffset(state.view.ox + (e.clientX - drag.x) / rect.width);
      state.view.oy = clampOffset(state.view.oy + (e.clientY - drag.y) / rect.height);
      drag.x = e.clientX; drag.y = e.clientY;
      onConfigChange(false);
    });
    function endDrag(e) {
      if (!drag || (e && drag.id !== e.pointerId)) return;
      drag = null;
      pv.classList.remove('is-dragging');
    }
    pv.addEventListener('pointerup', endDrag);
    pv.addEventListener('pointercancel', endDrag);
    pv.addEventListener('lostpointercapture', endDrag);

    pv.addEventListener('wheel', function (e) {
      if (!state.src) return;
      e.preventDefault();
      var z = state.view.zoom + (e.deltaY < 0 ? 0.04 : -0.04);
      state.view.zoom = Math.max(0.6, Math.min(3, Math.round(z * 100) / 100));
      $('zoom-input').value = Math.round(state.view.zoom * 100);
      $('zoom-out').textContent = Math.round(state.view.zoom * 100) + '%';
      hideHint();
      onConfigChange(false);
    }, { passive: false });
  }

  /* ------------------------------------------------------------------ */
  /* 이벤트 연결                                                         */
  /* ------------------------------------------------------------------ */
  function setPressed(selector, attr, value) {
    var els = document.querySelectorAll(selector);
    for (var i = 0; i < els.length; i++) {
      els[i].setAttribute('aria-pressed', els[i].getAttribute(attr) === value ? 'true' : 'false');
    }
  }

  function bindEvents() {
    // 규격 프리셋
    var presetBtns = document.querySelectorAll('[data-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener('click', function () {
        state.preset = this.getAttribute('data-preset');
        setPressed('[data-preset]', 'data-preset', state.preset);
        $('custom-dims').hidden = state.preset !== 'custom';
        if (state.preset === 'custom') {
          var c = state.custom;
          $('cw-input').value = c.unit === 'mm' ? c.w : c.pxW;
          $('ch-input').value = c.unit === 'mm' ? c.h : c.pxH;
        }
        applyPresetDims();
        syncSizeUi();
        onConfigChange(false);
        if (state.src) renderPreview();
      });
    }

    // 직접 입력 단위·값
    var unitBtns = document.querySelectorAll('[data-unit]');
    for (var u = 0; u < unitBtns.length; u++) {
      unitBtns[u].addEventListener('click', function () {
        var unit = this.getAttribute('data-unit');
        if (state.custom.unit === unit) return;
        state.custom.unit = unit;
        setPressed('[data-unit]', 'data-unit', unit);
        var c = state.custom;
        $('cw-input').value = unit === 'mm' ? c.w : c.pxW;
        $('ch-input').value = unit === 'mm' ? c.h : c.pxH;
        $('cw-input').step = unit === 'mm' ? '0.1' : '1';
        $('ch-input').step = unit === 'mm' ? '0.1' : '1';
        updateCustomFromInputs();
      });
    }
    $('cw-input').addEventListener('input', function () { if (state.preset === 'custom') updateCustomFromInputs(); });
    $('ch-input').addEventListener('input', function () { if (state.preset === 'custom') updateCustomFromInputs(); });

    // 사진 선택
    var input = $('file-input');
    $('pick-btn').addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#sample-btn')) return;
      input.click();
    });
    $('pick-btn').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    $('pick-btn').addEventListener('dragover', function (e) { e.preventDefault(); e.stopPropagation(); this.classList.add('is-drag'); });
    $('pick-btn').addEventListener('dragleave', function () { this.classList.remove('is-drag'); });
    $('pick-btn').addEventListener('drop', function (e) {
      e.preventDefault(); e.stopPropagation();
      this.classList.remove('is-drag');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadImageFile(e.dataTransfer.files[0]);
    });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadImageFile(e.dataTransfer.files[0]);
    });
    input.addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) { loadImageFile(e.target.files[0]); e.target.value = ''; }
    });
    document.addEventListener('paste', function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var k = 0; k < items.length; k++) {
        if (items[k].type && items[k].type.indexOf('image/') === 0) {
          var f = items[k].getAsFile();
          if (f) { e.preventDefault(); loadImageFile(f); break; }
        }
      }
    });
    $('sample-btn').addEventListener('click', function (e) { e.stopPropagation(); loadSample(); });
    $('change-btn').addEventListener('click', function () { input.click(); });

    // 편집
    $('zoom-input').addEventListener('input', function () {
      state.view.zoom = Math.max(0.6, Math.min(3, parseInt(this.value, 10) / 100 || 1));
      $('zoom-out').textContent = Math.round(state.view.zoom * 100) + '%';
      hideHint();
      onConfigChange(false);
    });
    $('bright-input').addEventListener('input', function () {
      state.adjust.bright = parseInt(this.value, 10) || 0;
      $('bright-out').textContent = (state.adjust.bright > 0 ? '+' : '') + state.adjust.bright;
      onConfigChange(false);
    });
    $('contrast-input').addEventListener('input', function () {
      state.adjust.contrast = parseInt(this.value, 10) || 0;
      $('contrast-out').textContent = (state.adjust.contrast > 0 ? '+' : '') + state.adjust.contrast;
      onConfigChange(false);
    });
    $('rotate-btn').addEventListener('click', function () {
      state.view.rot = (state.view.rot + 90) % 360;
      hideHint();
      onConfigChange(false);
    });
    $('flip-btn').addEventListener('click', function () {
      state.view.flip = !state.view.flip;
      this.setAttribute('aria-pressed', state.view.flip ? 'true' : 'false');
      hideHint();
      onConfigChange(false);
    });
    $('guide-btn').addEventListener('click', function () {
      state.guides = !state.guides;
      this.setAttribute('aria-pressed', state.guides ? 'true' : 'false');
      renderPreview();
    });
    $('center-btn').addEventListener('click', function () {
      state.view.ox = 0; state.view.oy = 0;
      onConfigChange(false);
      toast('사진을 가운데로 정렬했습니다.');
    });
    $('reset-btn').addEventListener('click', function () {
      applyViewReset();
      state.adjust.bright = 0; state.adjust.contrast = 0;
      state.bg = 'none';
      syncControls();
      onConfigChange(false);
      toast('편집 상태를 처음으로 되돌렸습니다. (규격은 유지)');
    });
    $('to-save-btn').addEventListener('click', function () {
      $('save-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // 배경
    var bgBtns = document.querySelectorAll('[data-bg]');
    for (var b = 0; b < bgBtns.length; b++) {
      bgBtns[b].addEventListener('click', function () {
        state.bg = this.getAttribute('data-bg');
        setPressed('[data-bg]', 'data-bg', state.bg);
        onConfigChange(false);
      });
    }

    // 목표 용량
    var kbBtns = document.querySelectorAll('[data-kb]');
    for (var k = 0; k < kbBtns.length; k++) {
      kbBtns[k].addEventListener('click', function () {
        state.targetKB = parseInt(this.getAttribute('data-kb'), 10) || 0;
        setPressed('[data-kb]', 'data-kb', String(state.targetKB));
        state.dirty = true;
        scheduleMeasure(0);
      });
    }

    // 저장 버튼
    $('dl-jpg').addEventListener('click', saveJpg);
    $('dl-png').addEventListener('click', savePng);
    $('dl-sheet').addEventListener('click', saveSheetPng);
    $('print-sheet').addEventListener('click', printSheet);

    // 인화 시트 옵션
    var paperBtns = document.querySelectorAll('[data-paper]');
    for (var p = 0; p < paperBtns.length; p++) {
      paperBtns[p].addEventListener('click', function () {
        state.sheet.paper = this.getAttribute('data-paper');
        setPressed('[data-paper]', 'data-paper', state.sheet.paper);
        scheduleSheet(0);
      });
    }
    $('margin-input').addEventListener('input', function () {
      state.sheet.margin = parseInt(this.value, 10) || 0;
      $('margin-out').textContent = state.sheet.margin + 'mm';
      scheduleSheet(60);
    });
    $('gap-input').addEventListener('input', function () {
      state.sheet.gap = parseInt(this.value, 10) || 0;
      $('gap-out').textContent = state.sheet.gap + 'mm';
      scheduleSheet(60);
    });
    $('cut-toggle').addEventListener('change', function () {
      state.sheet.cut = !!this.checked;
      scheduleSheet(0);
    });

    bindStage();
  }

  /* ------------------------------------------------------------------ */
  /* 초기화                                                             */
  /* ------------------------------------------------------------------ */
  function init() {
    applyPresetDims();
    syncSizeUi();
    bindEvents();
    syncControls();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
