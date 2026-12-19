/* ==========================================================================
   투명 배경 싸인·도장 PNG 만들기 — 번제로 (번거로움 ZERO)
   · ✍️ 손글씨 싸인: 속도에 따라 굵기가 변하는 부드러운 펜, 지우개·되돌리기,
     여백 자동 트림(Auto-crop), 투명 배경 PNG · 흰 배경 PNG 저장
   · 🔴 텍스트 도장(막도장·직인): 이름·상호 → 원형·타원·사각, 명조·고딕·붓글씨,
     가로 한 줄·세로줄(전통)·원형 링 자동 배치, 인주 색·농도·질감
   · 모든 처리는 브라우저 안(Canvas)에서만 이루어지며 입력값을 서버로 보내지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateTag() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  var toastEl = $('#toast');
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2400);
  }

  function setPressed(root, attr, value) {
    if (!root) return;
    $$('[' + attr + ']', root).forEach(function (b) {
      if (b.tagName === 'INPUT') return;
      b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(value)));
    });
  }

  function downloadCanvas(canvas, filename) {
    function fire(url, revoke) {
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* noop */ } }, 6000);
    }
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (!blob) { fire(canvas.toDataURL('image/png'), false); return; }
        fire(URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      fire(canvas.toDataURL('image/png'), false);
    }
  }

  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '').slice(0, 14) || '도장';
  }

  function bindBgToggle(toggleSel, wrapSel) {
    var root = $(toggleSel), wrap = $(wrapSel);
    if (!root || !wrap) return;
    root.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-bg]') : null;
      if (!b) return;
      var bg = b.getAttribute('data-bg');
      setPressed(root, 'data-bg', bg);
      wrap.classList.toggle('bg-checker', bg === 'checker');
      wrap.classList.toggle('bg-paper', bg === 'paper');
    });
  }

  /* ======================================================================
     탭 전환 (✍️ 손글씨 싸인 / 🔴 텍스트 도장)
     ====================================================================== */
  var tabs = $$('.mode-tab');
  var panels = { sig: $('#panel-sig'), stamp: $('#panel-stamp') };
  function selectTab(key) {
    if (!panels[key]) key = 'sig';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === key;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = (k !== key); });
    if (toastEl) toastEl.classList.remove('is-show');
    try {
      if (window.history && history.replaceState) {
        history.replaceState(null, '', location.pathname + location.search + (key === 'stamp' ? '#stamp' : '#sig'));
      }
    } catch (e) { /* 해시를 못 바꿔도 탭은 그대로 동작 */ }
    if (key === 'stamp') { loadStampFonts().then(renderStamp); }
    if (key === 'sig') { updateSigUI(); }
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(t.getAttribute('data-tab')); });
    t.addEventListener('keydown', function (e) {
      var next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next < 0) return;
      e.preventDefault();
      tabs[next].focus();
      selectTab(tabs[next].getAttribute('data-tab'));
    });
  });

  /* ======================================================================
     1. ✍️ 손글씨 싸인 그리기
     ====================================================================== */
  var SIG_W = 1000, SIG_H = 520;
  var sigCanvas = $('#sig-canvas');
  var sigCtx = sigCanvas ? sigCanvas.getContext('2d') : null;
  var sigHint = $('#sig-hint');
  var sigSaveT = $('#sig-save-transparent');
  var sigSaveW = $('#sig-save-white');
  var sigMeta = $('#sig-meta');
  var sigUndoBtn = $('#sig-undo');
  var sigRedoBtn = $('#sig-redo');
  var sigEraserBtn = $('#sig-eraser');

  var sig = {
    strokes: [],
    redo: [],
    cur: null,
    color: '#111827',
    size: 6,
    eraser: false,
    crop: true,
    drawing: false,
    pointerId: null
  };

  function smoothWidths(pts) {
    if (!pts || pts.length < 3) return;
    var ws = pts.map(function (p) { return p.w; });
    for (var i = 1; i < pts.length - 1; i++) {
      pts[i].w = (ws[i - 1] + ws[i] * 2 + ws[i + 1]) / 4;
    }
  }

  /* 한 획을 부드러운 2차 곡선과 굵기 변화로 그린다 */
  function renderStroke(ctx, s) {
    var pts = s.pts;
    if (!pts || !pts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = s.type === 'erase' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = s.color || '#111827';
    ctx.fillStyle = s.color || '#111827';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var n = pts.length;
    if (n === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, Math.max(0.7, s.size * pts[0].w / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    for (var i = 0; i < n - 1; i++) {
      var p0 = pts[i], p1 = pts[i + 1];
      var fx, fy, tx, ty;
      if (i === 0) { fx = p0.x; fy = p0.y; }
      else { fx = (pts[i - 1].x + p0.x) / 2; fy = (pts[i - 1].y + p0.y) / 2; }
      if (i === n - 2) { tx = p1.x; ty = p1.y; }
      else { tx = (p0.x + p1.x) / 2; ty = (p0.y + p1.y) / 2; }
      ctx.lineWidth = Math.max(0.8, s.size * (p0.w + p1.w) / 2);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(p0.x, p0.y, tx, ty);
      ctx.stroke();
    }
    /* 굵기가 바뀌는 지점을 둥글게 이어 준다 */
    for (var j = 0; j < n; j++) {
      var p = pts[j];
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, s.size * p.w / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function redrawSig() {
    if (!sigCtx) return;
    sigCtx.clearRect(0, 0, SIG_W, SIG_H);
    for (var i = 0; i < sig.strokes.length; i++) renderStroke(sigCtx, sig.strokes[i]);
    if (sig.cur) renderStroke(sigCtx, sig.cur);
    updateSigUI();
  }

  function updateSigUI() {
    var has = sig.strokes.length > 0;
    if (sigHint) sigHint.classList.toggle('is-hidden', has);
    if (sigSaveT) sigSaveT.disabled = !has;
    if (sigSaveW) sigSaveW.disabled = !has;
    if (sigUndoBtn) sigUndoBtn.disabled = !has;
    if (sigRedoBtn) sigRedoBtn.disabled = !sig.redo.length;
    if (sigMeta) {
      sigMeta.textContent = has
        ? ('획 ' + sig.strokes.length + '개 · 여백 자동 트림 ' + (sig.crop ? '켜짐(저장할 때 빈 공간을 잘라냄)' : '꺼짐(전체 크기로 저장)'))
        : '서명을 그리면 저장 버튼이 켜집니다. 저장 크기는 최대 2000×1040px(2배 해상도)입니다.';
    }
  }

  function sigPoint(e) {
    var r = sigCanvas.getBoundingClientRect();
    var x = (e.clientX - r.left) * SIG_W / (r.width || 1);
    var y = (e.clientY - r.top) * SIG_H / (r.height || 1);
    return { x: clamp(x, 0, SIG_W), y: clamp(y, 0, SIG_H), t: e.timeStamp };
  }

  /* 빠르면 가늘게, 천천히 누르면 굵게 — 펜(스타일러스)은 필압도 반영 */
  function widthFor(p, prev, e) {
    if (e && e.pointerType === 'pen' && typeof e.pressure === 'number' && e.pressure > 0) {
      return clamp(0.35 + e.pressure * 1.15, 0.35, 1.25);
    }
    if (!prev) return 0.74;
    var dx = p.x - prev.x, dy = p.y - prev.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var dt = Math.max(4, p.t - prev.t);
    var v = d / dt;
    return clamp(1.2 - v * 0.42, 0.42, 1.2);
  }

  function sigDown(e) {
    if (!sigCtx) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { sigCanvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    sig.drawing = true;
    sig.pointerId = e.pointerId;
    var p = sigPoint(e);
    sig.cur = {
      type: sig.eraser ? 'erase' : 'pen',
      color: sig.color,
      size: sig.eraser ? Math.max(18, sig.size * 2.4) : sig.size,
      pts: [{ x: p.x, y: p.y, t: p.t, w: sig.eraser ? 1 : widthFor(p, null, e) }]
    };
    sig.redo = [];
    renderStroke(sigCtx, sig.cur);
    updateSigUI();
  }

  function sigMove(e) {
    if (!sig.drawing || !sig.cur) return;
    if (sig.pointerId !== null && e.pointerId !== sig.pointerId) return;
    e.preventDefault();
    var evs = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : null;
    if (!evs || !evs.length) evs = [e];
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      var p = sigPoint(ev);
      var prev = sig.cur.pts[sig.cur.pts.length - 1];
      if (prev) {
        var dx = p.x - prev.x, dy = p.y - prev.y;
        if (Math.sqrt(dx * dx + dy * dy) < 0.7) continue;
      }
      sig.cur.pts.push({ x: p.x, y: p.y, t: p.t, w: sig.eraser ? 1 : widthFor(p, prev, ev) });
    }
    renderStroke(sigCtx, sig.cur);
  }

  function sigEnd(e) {
    if (!sig.drawing) return;
    sig.drawing = false;
    sig.pointerId = null;
    if (!sig.cur) return;
    var pts = sig.cur.pts;
    if (sig.cur.type === 'pen') {
      smoothWidths(pts);
      if (pts.length > 1) {
        pts[0].w *= 0.86;
        pts[pts.length - 1].w *= 0.58;
      }
    }
    sig.strokes.push(sig.cur);
    sig.cur = null;
    redrawSig();
  }

  if (sigCanvas) {
    sigCanvas.addEventListener('pointerdown', sigDown);
    sigCanvas.addEventListener('pointermove', sigMove);
    sigCanvas.addEventListener('pointerup', sigEnd);
    sigCanvas.addEventListener('pointercancel', sigEnd);
    sigCanvas.addEventListener('lostpointercapture', function () { if (sig.drawing) sigEnd(); });
    sigCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* 펜 색상 */
  var sigColors = $('#sig-colors');
  if (sigColors) {
    sigColors.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.swatch[data-color]') : null;
      if (!b) return;
      sig.color = b.getAttribute('data-color');
      setPressed(sigColors, 'data-color', sig.color);
      if (sig.eraser) {
        sig.eraser = false;
        if (sigEraserBtn) sigEraserBtn.setAttribute('aria-pressed', 'false');
      }
    });
  }

  /* 굵기 */
  var sigWidth = $('#sig-width'), sigWidthOut = $('#sig-width-out');
  if (sigWidth) {
    sigWidth.addEventListener('input', function () {
      sig.size = clamp(Number(sigWidth.value) || 6, 2, 14);
      if (sigWidthOut) sigWidthOut.textContent = String(sig.size);
    });
  }

  if (sigEraserBtn) {
    sigEraserBtn.addEventListener('click', function () {
      sig.eraser = !sig.eraser;
      sigEraserBtn.setAttribute('aria-pressed', String(sig.eraser));
      showToast(sig.eraser ? '지우개 켜짐 — 지우고 싶은 부분을 문지르시기 바랍니다' : '펜으로 돌아왔습니다');
    });
  }
  if (sigUndoBtn) {
    sigUndoBtn.addEventListener('click', function () {
      if (!sig.strokes.length) return;
      sig.redo.push(sig.strokes.pop());
      redrawSig();
    });
  }
  if (sigRedoBtn) {
    sigRedoBtn.addEventListener('click', function () {
      if (!sig.redo.length) return;
      sig.strokes.push(sig.redo.pop());
      redrawSig();
    });
  }
  var sigClearBtn = $('#sig-clear');
  if (sigClearBtn) {
    sigClearBtn.addEventListener('click', function () {
      if (!sig.strokes.length) { showToast('지울 서명이 없습니다'); return; }
      sig.redo = sig.strokes.slice().reverse();
      sig.strokes = [];
      redrawSig();
      showToast('서명을 모두 지웠습니다 — 필요하면 ‘다시 실행’을 누르시기 바랍니다');
    });
  }
  var sigCrop = $('#sig-crop');
  if (sigCrop) {
    sigCrop.addEventListener('change', function () {
      sig.crop = !!sigCrop.checked;
      updateSigUI();
    });
  }
  bindBgToggle('#sig-bg-toggle', '#sig-wrap');

  /* 투명 여백 찾기 (2배 해상도 캔버스 기준) */
  function alphaBBox(canvas, pad) {
    var w = canvas.width, h = canvas.height;
    var box = { x: 0, y: 0, w: w, h: h };
    var ctx = canvas.getContext('2d');
    var data;
    try { data = ctx.getImageData(0, 0, w, h).data; } catch (e) { return box; }
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y += 2) {
      var row = y * w * 4;
      for (var x = 0; x < w; x += 2) {
        if (data[row + x * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return box;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    var bw = Math.min(w, Math.max(160, maxX - minX + 1));
    var bh = Math.min(h, Math.max(100, maxY - minY + 1));
    var bx = Math.min(minX, w - bw), by = Math.min(minY, h - bh);
    return { x: Math.max(0, bx), y: Math.max(0, by), w: bw, h: bh };
  }

  function buildSigCanvas(opts) {
    var scale = 2;
    var src = document.createElement('canvas');
    src.width = SIG_W * scale; src.height = SIG_H * scale;
    var c = src.getContext('2d');
    c.scale(scale, scale);
    for (var i = 0; i < sig.strokes.length; i++) renderStroke(c, sig.strokes[i]);
    var box = { x: 0, y: 0, w: src.width, h: src.height };
    if (opts.crop) box = alphaBBox(src, 28);
    var out = document.createElement('canvas');
    out.width = box.w; out.height = box.h;
    var o = out.getContext('2d');
    if (opts.white) { o.fillStyle = '#ffffff'; o.fillRect(0, 0, out.width, out.height); }
    o.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, out.width, out.height);
    return out;
  }

  function saveSig(kind) {
    if (!sig.strokes.length) { showToast('먼저 서명을 그려 주시기 바랍니다'); return; }
    var white = kind === 'white';
    var c = buildSigCanvas({ crop: sig.crop, white: white });
    var fname = '싸인_' + (white ? '흰배경' : '투명') + '_' + dateTag() + '.png';
    downloadCanvas(c, fname);
    showToast((white ? '흰 배경' : '투명 배경') + ' 싸인 PNG 저장 완료 · ' + c.width + '×' + c.height + 'px');
    if (sigMeta) sigMeta.textContent = '마지막 저장: ' + fname + ' · ' + c.width + '×' + c.height + 'px';
    if (typeof window.gcEvent === 'function') {
      window.gcEvent('sign_saved_' + (white ? 'white' : 'transparent'), '싸인 PNG 저장 ' + c.width + 'x' + c.height);
    }
  }
  if (sigSaveT) sigSaveT.addEventListener('click', function () { saveSig('transparent'); });
  if (sigSaveW) sigSaveW.addEventListener('click', function () { saveSig('white'); });

  /* ======================================================================
     2. 🔴 텍스트 도장(막도장·직인) 만들기
     ====================================================================== */
  var FONTS = {
    myeongjo: { family: '"SM Myeongjo", "SM Hanja", "Noto Serif KR", "Nanum Myeongjo", "Batang", "AppleMyungjo", serif', weight: 700, label: '명조' },
    gothic: { family: '"SM Gothic", "SM Hanja", "Noto Sans KR", "Malgun Gothic", sans-serif', weight: 800, label: '고딕' },
    brush: { family: '"SM Brush", "SM Hanja", "SM Myeongjo", serif', weight: 400, label: '붓·한자' }
  };
  var SHAPE_LABEL = { circle: '원형', ellipse: '타원', square: '사각' };
  var LAYOUT_LABEL = { h: '가로 한 줄', v: '세로줄', ring: '원형 링' };

  var st = {
    text: '홍길동',
    shape: 'circle',
    font: 'myeongjo',
    layout: 'auto',
    color: '#c8102e',
    opacity: 0.88,
    texture: true
  };

  var stampCanvas = $('#stamp-canvas');
  var stampInput = $('#stamp-text');
  var stampHint = $('#stamp-hint');
  var stampSaveT = $('#stamp-save-transparent');
  var stampSaveW = $('#stamp-save-white');
  var stampMeta = $('#stamp-meta');
  var stampCount = $('#stamp-count');
  var stampCustom = $('#stamp-color-custom');
  var stampColors = $('#stamp-colors');
  var stampOpacity = $('#stamp-opacity');
  var stampOpacityOut = $('#stamp-opacity-out');
  var stampTexture = $('#stamp-texture');
  var stampShapeRoot = $('#stamp-shape');
  var stampFontRoot = $('#stamp-font');
  var stampLayoutRoot = $('#stamp-layout');

  function stampDims() { return st.shape === 'ellipse' ? [720, 480] : [600, 600]; }
  function fontStr(px) {
    var f = FONTS[st.font] || FONTS.myeongjo;
    return f.weight + ' ' + px + 'px ' + f.family;
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function resolveLayout(text, shape, layout) {
    var clean = text.replace(/\s+/g, '');
    if (!clean) return 'h';
    if (layout === 'ring') {
      if (shape === 'square') return 'h';
      if (clean.length < 2) return 'h';
      return 'ring';
    }
    if (layout === 'h' || layout === 'v') return layout;
    if (clean.length <= 4) return 'h';
    if (shape === 'square') return 'v';
    if (/\s/.test(text.trim())) return 'v';
    return 'ring';
  }

  function splitColumns(text) {
    var t = text.replace(/\s+/g, ' ').trim();
    var parts = t.split(' ').filter(Boolean);
    if (parts.length > 1 && parts.length <= 4) return parts;
    var chars = t.replace(/\s+/g, '').split('');
    var n = chars.length;
    if (n <= 4) return [chars.join('')];
    var c = n <= 8 ? 2 : (n <= 12 ? 3 : 4);
    var per = Math.ceil(n / c);
    var cols = [];
    for (var i = 0; i < c; i++) {
      var chunk = chars.slice(i * per, (i + 1) * per).join('');
      if (chunk) cols.push(chunk);
    }
    return cols.length ? cols : [t];
  }

  function drawHorizontalText(ctx, cx, cy, boxW, boxH, text) {
    var maxW = boxW, maxH = boxH * 0.72;
    var probe = 100;
    ctx.font = fontStr(probe);
    var w100 = ctx.measureText(text).width || 1;
    var size = Math.min(maxH, maxW * probe / w100, 300);
    ctx.font = fontStr(size);
    var wNow = ctx.measureText(text).width || 1;
    if (wNow > maxW) { size = size * maxW / wNow; ctx.font = fontStr(size); }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + size * 0.02);
    return size;
  }

  function drawVerticalText(ctx, cx, cy, boxW, boxH, text) {
    var cols = splitColumns(text);
    var C = cols.length;
    var maxRows = 1;
    for (var i = 0; i < C; i++) maxRows = Math.max(maxRows, cols[i].length);
    var colGap = boxW / C;
    var size = Math.min(colGap * 0.94, (boxH / maxRows) * 0.96, 190);
    var lineH = Math.min(boxH / maxRows, size * 1.02);
    ctx.font = fontStr(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < C; k++) {
      /* 오른쪽부터 읽는 전통 직인 배치: 첫 단어가 오른쪽 열 */
      var x = cx + ((C - 1) / 2 - k) * colGap;
      var chars = cols[k].split('');
      var n = chars.length;
      var y0 = cy - (n * lineH) / 2 + lineH / 2;
      for (var j = 0; j < n; j++) {
        ctx.fillText(chars[j], x, y0 + j * lineH + size * 0.02);
      }
    }
    return size;
  }

  function drawRingText(ctx, cx, cy, W, H, text) {
    var isCircle = st.shape === 'circle';
    var R = Math.min(W, H) * 0.455;
    var rtX = isCircle ? R * 0.665 : W * 0.46 * 0.70;
    var rtY = isCircle ? R * 0.665 : H * 0.44 * 0.62;
    var chars = text.replace(/\s+/g, '').split('');
    var centerChar = '인';
    if (chars.length > 2 && chars[chars.length - 1] === '인') {
      chars = chars.slice(0, -1);
    }
    var n = Math.max(chars.length, 1);
    var maxSpan = 300 * Math.PI / 180;
    var step = Math.min(30 * Math.PI / 180, maxSpan / n);
    var span = step * n;
    var start = -Math.PI / 2 - span / 2 + step / 2;
    var arcLen = Math.min(rtX, rtY) * step;
    var size = Math.min(arcLen * 0.92, R * 0.34, 120);
    ctx.font = fontStr(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < n; i++) {
      var a = start + i * step;
      var x = cx + Math.cos(a) * rtX;
      var y = cy + Math.sin(a) * rtY;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
    }
    var centerSize = Math.min(R * 0.30, 110);
    ctx.font = fontStr(centerSize);
    ctx.fillText(centerChar, cx, cy + centerSize * 0.03);
    return size;
  }

  function drawStamp(ctx, W, H, o) {
    var cx = W / 2, cy = H / 2;
    var boxW, boxH, outerW, innerW;
    ctx.save();
    ctx.globalAlpha = o.opacity;
    ctx.strokeStyle = o.color;
    ctx.fillStyle = o.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (o.shape === 'circle') {
      var R = Math.min(W, H) * 0.455;
      outerW = R * 0.085; innerW = R * 0.022;
      ctx.lineWidth = outerW;
      ctx.beginPath(); ctx.arc(cx, cy, R - outerW / 2, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = innerW;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.855, 0, Math.PI * 2); ctx.stroke();
      boxW = R * 2 * 0.66; boxH = R * 2 * 0.66;
    } else if (o.shape === 'ellipse') {
      var rx = W * 0.46, ry = H * 0.44;
      outerW = rx * 0.062; innerW = rx * 0.017;
      ctx.lineWidth = outerW;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx - outerW / 2, ry - outerW / 2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = innerW;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.86, ry * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
      boxW = rx * 2 * 0.74; boxH = ry * 2 * 0.56;
    } else {
      var pad = W * 0.055;
      var sw = W - pad * 2, sh = H - pad * 2;
      var rad = W * 0.055;
      outerW = W * 0.05; innerW = W * 0.014;
      ctx.lineWidth = outerW;
      roundRect(ctx, pad + outerW / 2, pad + outerW / 2, sw - outerW, sh - outerW, rad); ctx.stroke();
      var ip = W * 0.115;
      ctx.lineWidth = innerW;
      roundRect(ctx, ip, ip, W - ip * 2, H - ip * 2, rad * 0.6); ctx.stroke();
      boxW = W * 0.66; boxH = H * 0.66;
    }

    var text = (o.text || '').trim();
    if (!text) { ctx.restore(); return; }
    var layout = resolveLayout(text, o.shape, o.layout);
    if (layout === 'ring' && o.shape !== 'square') drawRingText(ctx, cx, cy, W, H, text);
    else if (layout === 'v') drawVerticalText(ctx, cx, cy, boxW, boxH, text);
    else drawHorizontalText(ctx, cx, cy, boxW, boxH, text);
    ctx.restore();
  }

  /* 인주 질감 — 같은 글자·모양이면 항상 같은 무늬가 나오도록 시드 고정 */
  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function applyTexture(ctx, width, height, seedKey) {
    var rand = makeRng(hashSeed(seedKey));
    var count = Math.max(300, Math.round(width * height / 700));
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (var i = 0; i < count; i++) {
      var x = rand() * width, y = rand() * height;
      var r = 0.7 + rand() * 2.2;
      ctx.globalAlpha = 0.14 + rand() * 0.42;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function renderStampCanvas(canvas, white) {
    var d = stampDims();
    var scale = 2;
    if (canvas.width !== d[0] * scale || canvas.height !== d[1] * scale) {
      canvas.width = d[0] * scale;
      canvas.height = d[1] * scale;
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (white) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.save();
    ctx.scale(scale, scale);
    var text = st.text.trim();
    drawStamp(ctx, d[0], d[1], {
      color: st.color, opacity: st.opacity, shape: st.shape,
      text: text, layout: st.layout
    });
    ctx.restore();
    var layout = resolveLayout(text, st.shape, st.layout);
    if (st.texture && text) {
      applyTexture(ctx, canvas.width, canvas.height, text + '|' + st.shape + '|' + st.font + '|' + layout);
    }
    return { layout: layout, w: canvas.width, h: canvas.height };
  }

  function updateStampMeta(layout) {
    if (!stampMeta) return;
    var dims = st.shape === 'ellipse' ? '1440×960px' : '1200×1200px';
    stampMeta.textContent = SHAPE_LABEL[st.shape] + ' 직인 · ' + FONTS[st.font].label + ' · ' + LAYOUT_LABEL[layout] + ' · ' + dims;
  }

  function renderStamp() {
    if (!stampCanvas) return;
    var text = st.text.trim();
    var info = renderStampCanvas(stampCanvas, false);
    if (stampHint) stampHint.classList.toggle('is-hidden', !!text);
    if (stampSaveT) stampSaveT.disabled = !text;
    if (stampSaveW) stampSaveW.disabled = !text;
    updateStampMeta(info.layout);
    if (stampLayoutRoot) {
      var ringBtn = $('[data-layout="ring"]', stampLayoutRoot);
      if (ringBtn) {
        if (st.shape === 'square') ringBtn.setAttribute('disabled', '');
        else ringBtn.removeAttribute('disabled');
      }
    }
  }

  function loadStampFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var t = (st.text || '홍길동') + ' 인 印';
    var reqs = [];
    try {
      reqs.push(document.fonts.load('700 100px "SM Myeongjo"', t));
      reqs.push(document.fonts.load('800 100px "SM Gothic"', t));
      reqs.push(document.fonts.load('400 100px "SM Brush"', t));
      reqs.push(document.fonts.load('400 100px "SM Hanja"', t));
    } catch (e) { return Promise.resolve(); }
    return Promise.all(reqs).catch(function () { /* 글꼴을 못 불러도 기본 글꼴로 그립니다 */ });
  }

  function syncStampControls() {
    if (stampInput) stampInput.value = st.text;
    if (stampCount) stampCount.textContent = st.text.length + '/20';
    if (stampShapeRoot) setPressed(stampShapeRoot, 'data-shape', st.shape);
    if (stampFontRoot) setPressed(stampFontRoot, 'data-font', st.font);
    if (stampLayoutRoot) setPressed(stampLayoutRoot, 'data-layout', st.layout);
    if (stampOpacityOut) stampOpacityOut.textContent = Math.round(st.opacity * 100) + '%';
    if (stampOpacity) stampOpacity.value = String(Math.round(st.opacity * 100));
    if (stampTexture) stampTexture.checked = !!st.texture;
  }

  function setStampText(v) {
    st.text = String(v || '').slice(0, 20);
    if (stampInput && stampInput.value !== st.text) stampInput.value = st.text;
    if (stampCount) stampCount.textContent = st.text.length + '/20';
    renderStamp();
  }

  if (stampInput) {
    stampInput.addEventListener('input', function () { setStampText(stampInput.value); });
  }
  $$('.quick-chips .chip').forEach(function (c) {
    c.addEventListener('click', function () { setStampText(c.getAttribute('data-text') || ''); });
  });

  if (stampShapeRoot) {
    stampShapeRoot.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-shape]') : null;
      if (!b) return;
      st.shape = b.getAttribute('data-shape');
      if (st.shape === 'square' && st.layout === 'ring') {
        st.layout = 'auto';
        showToast('사각 도장은 세로줄·가로 배치를 씁니다');
      }
      setPressed(stampShapeRoot, 'data-shape', st.shape);
      if (stampLayoutRoot) setPressed(stampLayoutRoot, 'data-layout', st.layout);
      renderStamp();
    });
  }
  if (stampFontRoot) {
    stampFontRoot.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-font]') : null;
      if (!b) return;
      st.font = b.getAttribute('data-font');
      setPressed(stampFontRoot, 'data-font', st.font);
      loadStampFonts().then(renderStamp);
    });
  }
  if (stampLayoutRoot) {
    stampLayoutRoot.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-layout]') : null;
      if (!b || b.hasAttribute('disabled')) return;
      st.layout = b.getAttribute('data-layout');
      setPressed(stampLayoutRoot, 'data-layout', st.layout);
      renderStamp();
    });
  }
  if (stampColors) {
    stampColors.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.swatch[data-color]') : null;
      if (!b) return;
      st.color = b.getAttribute('data-color');
      setPressed(stampColors, 'data-color', st.color);
      if (stampCustom && /^#[0-9a-fA-F]{6}$/.test(st.color)) stampCustom.value = st.color;
      renderStamp();
    });
  }
  if (stampCustom) {
    stampCustom.addEventListener('input', function () {
      st.color = stampCustom.value;
      if (stampColors) {
        $$('.swatch[data-color]', stampColors).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
      }
      renderStamp();
    });
  }
  if (stampOpacity) {
    stampOpacity.addEventListener('input', function () {
      var v = clamp(Number(stampOpacity.value) || 88, 55, 100);
      st.opacity = v / 100;
      if (stampOpacityOut) stampOpacityOut.textContent = v + '%';
      renderStamp();
    });
  }
  if (stampTexture) {
    stampTexture.addEventListener('change', function () {
      st.texture = !!stampTexture.checked;
      renderStamp();
    });
  }
  bindBgToggle('#stamp-bg-toggle', '#stamp-wrap');

  function saveStamp(kind) {
    var text = st.text.trim();
    if (!text) { showToast('먼저 도장에 새길 이름을 입력하시기 바랍니다'); return; }
    var white = kind === 'white';
    var c = document.createElement('canvas');
    var info = renderStampCanvas(c, white);
    var fname = '도장_' + safeName(text) + '_' + (white ? '흰배경' : '투명') + '.png';
    downloadCanvas(c, fname);
    showToast((white ? '흰 배경' : '투명 배경') + ' 도장 PNG 저장 완료 · ' + info.w + '×' + info.h + 'px');
    if (stampMeta) {
      var dims = info.w + '×' + info.h + 'px';
      stampMeta.textContent = '마지막 저장: ' + fname + ' · ' + dims;
    }
    if (typeof window.gcEvent === 'function') {
      window.gcEvent('stamp_saved_' + (white ? 'white' : 'transparent'), '도장 PNG 저장 ' + info.w + 'x' + info.h);
    }
  }
  if (stampSaveT) stampSaveT.addEventListener('click', function () { saveStamp('transparent'); });
  if (stampSaveW) stampSaveW.addEventListener('click', function () { saveStamp('white'); });

  /* ======================================================================
     초기화
     ====================================================================== */
  if (sigWidthOut && sigWidth) sigWidthOut.textContent = String(sig.size);
  redrawSig();
  syncStampControls();
  renderStamp();
  loadStampFonts().then(renderStamp);
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
    document.fonts.ready.then(renderStamp).catch(function () {});
  }
  if (location.hash === '#stamp') selectTab('stamp');
})();
