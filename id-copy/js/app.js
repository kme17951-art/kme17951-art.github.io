/* ==========================================================================
   🪪 신분증 사본 워터마크·앞뒷면 합치기 — 번제로 (번거로움 ZERO)
   100% 브라우저(HTML5 Canvas) 로컬 처리 · 서버 전송 없음
   ========================================================================== */
(function () {
  'use strict';

  var MAX_SIDE = 1400;                 // 편집용 작업 캔버스 긴 변 기준(px)
  var OUT_W = 1011, OUT_H = 638;        // ID-1 85.6×53.98mm @ 300dpi
  var A4_W = 2480, A4_H = 3508;         // A4 @ 300dpi
  var FONT = '"Pretendard", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

  function $(id) { return document.getElementById(id); }

  var state = {
    front: null,
    back: null,
    active: 'front',
    maskMode: 'black',
    wm: { layout: 'diag', opacity: 34, angle: -26, color: '#374151' },
    out: { mode: 'a4', a4: 'vertical', fit: 'cover', limit: 0 }
  };

  var defaultSlotHTML = { front: '', back: '' };
  var drag = null;          // 드래그 중인 가리개 사각형
  var measureTimer = null;

  /* ------------------------------------------------------------------ */
  /* 공통 유틸                                                           */
  /* ------------------------------------------------------------------ */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function stamp() {
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtKB(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + 'MB';
    return Math.max(1, Math.round(bytes / 1024)) + 'KB';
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
        if (b) resolve(b); else reject(new Error('toBlob'));
      }, type, q);
    });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
  }

  function rr(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* 사진 읽기                                                           */
  /* ------------------------------------------------------------------ */
  function decodeImage(file) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      function fallback() {
        if (settled) return;
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); settled = true; resolve(img); };
        img.onerror = function () { URL.revokeObjectURL(url); settled = true; reject(new Error('decode')); };
        img.src = url;
      }
      if (window.createImageBitmap) {
        try {
          createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
            if (settled) { try { bmp.close(); } catch (e) {} return; }
            settled = true; resolve(bmp);
          }, function () { fallback(); });
        } catch (e) { fallback(); }
      } else {
        fallback();
      }
    });
  }

  function canvasFromSource(src, w, h) {
    var s = Math.min(1, MAX_SIDE / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * s));
    var ch = Math.max(1, Math.round(h * s));
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, cw, ch);
    return c;
  }

  function setSide(key, canvas, name, origW, origH, sizeKB) {
    var prev = state[key];
    state[key] = {
      canvas: canvas, w: canvas.width, h: canvas.height,
      origW: origW, origH: origH, name: name, sizeKB: sizeKB || 0,
      gray: false, masks: [], history: []
    };
    if (key === 'front' && !prev) state.active = 'front';
    else if (!state[state.active]) state.active = key;
    refreshAll();
  }

  function loadFile(key, file) {
    if (!file) return;
    var isImgType = file.type && file.type.indexOf('image/') === 0;
    var isImgName = /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name || '');
    if (!isImgType && !isImgName) {
      toast('이미지 파일(JPG·PNG·WEBP·HEIC)만 열 수 있습니다.');
      return;
    }
    decodeImage(file).then(function (src) {
      var w = src.width || src.naturalWidth;
      var h = src.height || src.naturalHeight;
      if (!w || !h) throw new Error('empty');
      var cv = canvasFromSource(src, w, h);
      if (src.close) { try { src.close(); } catch (e) {} }
      var kb = Math.max(1, Math.round((file.size || 0) / 1024));
      setSide(key, cv, file.name || (key === 'front' ? '앞면 사진' : '뒷면 사진'), w, h, kb);
      toast((key === 'front' ? '앞면' : '뒷면') + ' 사진을 열었습니다. 사진은 서버로 전송되지 않았습니다.');
    }).catch(function () {
      toast('사진을 열 수 없습니다. JPG·PNG로 변환한 뒤 다시 시도하시기 바랍니다.');
    });
  }

  /* ------------------------------------------------------------------ */
  /* 예시 카드(가상 샘플)                                                 */
  /* ------------------------------------------------------------------ */
  function sampleFront() {
    var c = document.createElement('canvas'); c.width = OUT_W; c.height = OUT_H;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, OUT_W, OUT_H);
    g.addColorStop(0, '#eef2e9'); g.addColorStop(1, '#f8f4e8');
    x.fillStyle = g; x.fillRect(0, 0, OUT_W, OUT_H);

    // 은은한 무늬
    x.save();
    x.globalAlpha = 0.18; x.strokeStyle = '#9db3a2'; x.lineWidth = 2;
    for (var i = -OUT_H; i < OUT_W; i += 26) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + OUT_H, OUT_H); x.stroke();
    }
    x.restore();

    x.fillStyle = '#1f3a5f'; x.fillRect(0, 0, OUT_W, 14);

    x.fillStyle = '#1b1b18'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = '800 46px ' + FONT; x.fillText('주민등록증', 48, 92);
    x.font = '600 22px ' + FONT; x.fillStyle = '#6b6455'; x.fillText('대한민국', 286, 88);

    rr(x, 764, 46, 200, 46, 23); x.fillStyle = '#fde8e8'; x.fill(); x.strokeStyle = '#f2b8b8'; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = '#b91c1c'; x.font = '800 22px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('샘플 · 가상 인물', 864, 70);

    // 사진 자리
    rr(x, 48, 122, 268, 344, 14); x.fillStyle = '#d9dee4'; x.fill();
    x.save();
    rr(x, 48, 122, 268, 344, 14); x.clip();
    x.fillStyle = '#93a2b2';
    x.beginPath(); x.arc(182, 246, 60, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(182, 478, 112, 108, 0, 0, Math.PI * 2); x.fill();
    x.restore();
    rr(x, 48, 122, 268, 344, 14); x.strokeStyle = '#b9c0c8'; x.lineWidth = 2; x.stroke();

    function label(t, lx, ly) {
      x.fillStyle = '#7c7466'; x.font = '700 21px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.fillText(t, lx, ly);
    }
    function value(t, vx, vy, fs) {
      x.fillStyle = '#1b1b18'; x.font = '800 ' + fs + 'px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.fillText(t, vx, vy);
    }

    label('성명', 348, 154); value('홍길동', 348, 208, 48);
    label('주민등록번호', 348, 262); value('800101-0000000', 348, 316, 40);
    label('주소', 348, 368); value('서울특별시 번제로구 편리동 123-45', 348, 406, 26);
    label('발급일', 348, 458); value('2024. 03. 01.  번제로구청장', 348, 498, 25);

    x.fillStyle = '#8a8271'; x.font = '600 22px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillText('이 카드는 도구 체험용 가상 샘플이며 실제 신분증이 아닙니다.', OUT_W / 2, 606);
    return c;
  }

  function sampleBack() {
    var c = document.createElement('canvas'); c.width = OUT_W; c.height = OUT_H;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, OUT_W, OUT_H);
    g.addColorStop(0, '#eef2e9'); g.addColorStop(1, '#f8f4e8');
    x.fillStyle = g; x.fillRect(0, 0, OUT_W, OUT_H);

    x.save();
    x.globalAlpha = 0.18; x.strokeStyle = '#9db3a2'; x.lineWidth = 2;
    for (var i = -OUT_H; i < OUT_W; i += 26) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + OUT_H, OUT_H); x.stroke();
    }
    x.restore();

    x.fillStyle = '#1f3a5f'; x.fillRect(0, 0, OUT_W, 14);

    x.fillStyle = '#1b1b18'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = '800 32px ' + FONT; x.fillText('주민등록증 뒷면', 48, 84);
    x.fillStyle = '#6b6455'; x.font = '700 22px ' + FONT; x.textAlign = 'right'; x.fillText('샘플 · 가상 인물', OUT_W - 48, 82);

    // 바코드 모양
    var pattern = [3,1,2,1,4,1,1,2,3,1,2,2,1,3,1,1,4,2,1,1,3,1,2,1,3,1,1,4,1,2,1,2,3,1,1,2,4,1,2,1,1,3,1,2,2,1,3,1,1,2,3,1,1,4,1,2,1,1,2,3,1,1,2,1,4,1,1,2,1,3,1,1,2,3,1,1,2,1,3,1,1,2,2,1,3,1,1,2,1];
    var bx = 48;
    x.fillStyle = '#17150f';
    for (var j = 0; j < pattern.length; j++) {
      var bw = pattern[j] * 3;
      if (j % 2 === 0) x.fillRect(bx, 112, bw, 88);
      bx += bw;
      if (bx > 440) break;
    }
    x.fillStyle = '#6b6455'; x.font = '700 22px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.fillText('800101-0000000', 48, 238);

    function label(t, lx, ly) {
      x.fillStyle = '#7c7466'; x.font = '700 21px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.fillText(t, lx, ly);
    }
    function value(t, vx, vy, fs) {
      x.fillStyle = '#1b1b18'; x.font = '800 ' + fs + 'px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.fillText(t, vx, vy);
    }

    label('주민등록번호 뒷자리', 486, 140); value('0000000', 486, 184, 34);
    label('주소', 486, 228); value('서울특별시 번제로구 편리동 123-45', 486, 268, 26);
    label('발급일', 486, 314); value('2024. 03. 01.', 486, 354, 28);
    label('발급기관', 486, 400); value('번제로구청장', 486, 440, 28);

    // 변동사항 기록란
    x.save();
    x.setLineDash([10, 8]); x.strokeStyle = '#a9b2a4'; x.lineWidth = 2;
    rr(x, 48, 480, 915, 88, 12); x.stroke();
    x.setLineDash([]);
    x.fillStyle = '#7c7466'; x.font = '700 22px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('전입신고 · 변동사항 기록란', 70, 524);
    x.restore();

    x.fillStyle = '#8a8271'; x.font = '600 22px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillText('이 카드는 도구 체험용 가상 샘플이며 실제 신분증이 아닙니다.', OUT_W / 2, 612);
    return c;
  }

  function loadSample() {
    setSide('front', sampleFront(), '예시 카드 · 앞면(가상)', OUT_W, OUT_H, 0);
    setSide('back', sampleBack(), '예시 카드 · 뒷면(가상)', OUT_W, OUT_H, 0);
    state.active = 'front';
    refreshAll();
    toast('가상의 예시 카드를 불러왔습니다. 실제 신분증이 아닙니다.');
  }

  /* ------------------------------------------------------------------ */
  /* 가리개 · 워터마크 렌더링                                             */
  /* ------------------------------------------------------------------ */
  function drawMask(ctx, m, W, H, sourceCanvas) {
    var x = m.x * W, y = m.y * H, w = m.w * W, h = m.h * H;
    if (w < 0.5 || h < 0.5) return;
    if (m.type === 'black') {
      ctx.fillStyle = '#111111'; ctx.fillRect(x, y, w, h);
    } else if (m.type === 'white') {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
    } else {
      var block = Math.max(6, Math.round(Math.min(W, H) / 42));
      var sx = Math.max(0, Math.floor(x)), sy = Math.max(0, Math.floor(y));
      var sw = Math.min(W - sx, Math.ceil(w)), sh = Math.min(H - sy, Math.ceil(h));
      if (sw <= 0 || sh <= 0) return;
      var mw = Math.max(1, Math.ceil(sw / block)), mh = Math.max(1, Math.ceil(sh / block));
      var t = document.createElement('canvas'); t.width = mw; t.height = mh;
      var tx = t.getContext('2d');
      tx.imageSmoothingEnabled = true;
      tx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, mw, mh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(t, 0, 0, mw, mh, sx, sy, sw, sh);
      ctx.imageSmoothingEnabled = true;
    }
  }

  function renderSideToCanvas(side) {
    var c = document.createElement('canvas');
    c.width = side.w; c.height = side.h;
    var x = c.getContext('2d');
    if (side.gray) x.filter = 'grayscale(1)';
    x.drawImage(side.canvas, 0, 0);
    x.filter = 'none';
    for (var i = 0; i < side.masks.length; i++) drawMask(x, side.masks[i], side.w, side.h, c);
    return c;
  }

  function wmText() {
    var t = ($('wm-text').value || '').trim();
    if ($('wm-date').checked) t = t ? (t + ' · ' + todayStr()) : todayStr();
    return t;
  }

  function wmOpts() {
    return {
      text: wmText(),
      layout: state.wm.layout,
      opacity: state.wm.opacity / 100,
      angle: state.wm.angle,
      color: state.wm.color
    };
  }

  function fontStr(fs) { return '800 ' + fs + 'px ' + FONT; }

  function drawWatermark(ctx, w, h, o) {
    if (!o.text) return;
    ctx.save();
    ctx.globalAlpha = o.opacity;
    ctx.fillStyle = o.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var rad = o.angle * Math.PI / 180;

    if (o.layout === 'center') {
      var fs = Math.round(h * 0.12);
      ctx.font = fontStr(fs);
      var tw = ctx.measureText(o.text).width;
      var maxW = w * 0.94;
      if (tw > maxW) {
        fs = Math.max(14, Math.floor(fs * maxW / tw));
        ctx.font = fontStr(fs);
      }
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rad);
      ctx.fillText(o.text, 0, 0);
    } else {
      var fs2 = Math.max(14, Math.round(h * 0.062));
      ctx.font = fontStr(fs2);
      var tw2 = ctx.measureText(o.text).width;
      var dx = tw2 + Math.max(40, fs2 * 1.9);
      var dy = Math.max(30, fs2 * 2.6);
      var D = Math.sqrt(w * w + h * h) / 2 + dy;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rad);
      var row = 0;
      for (var y = -D; y <= D; y += dy) {
        var off = (row % 2) ? dx / 2 : 0;
        for (var x = -D - dx; x <= D + dx; x += dx) {
          ctx.fillText(o.text, x + off, y);
        }
        row++;
      }
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* 편집 화면                                                           */
  /* ------------------------------------------------------------------ */
  function renderEditor() {
    var side = state[state.active];
    if (!side) return;
    var cv = $('editor-canvas');
    if (cv.width !== side.w || cv.height !== side.h) { cv.width = side.w; cv.height = side.h; }
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    var base = renderSideToCanvas(side);
    ctx.drawImage(base, 0, 0);
    drawWatermark(ctx, cv.width, cv.height, wmOpts());
    if (drag && drag.side === state.active) {
      var rx = Math.min(drag.x0, drag.x1), ry = Math.min(drag.y0, drag.y1);
      var rw = Math.abs(drag.x1 - drag.x0), rh = Math.abs(drag.y1 - drag.y0);
      ctx.save();
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = Math.max(2, Math.round(side.w / 400));
      ctx.strokeStyle = '#5b21b6';
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }

  function canvasPoint(cv, e, side) {
    var r = cv.getBoundingClientRect();
    var sx = side.w / Math.max(1, r.width);
    var sy = side.h / Math.max(1, r.height);
    var px = Math.max(0, Math.min(side.w, (e.clientX - r.left) * sx));
    var py = Math.max(0, Math.min(side.h, (e.clientY - r.top) * sy));
    return { x: px, y: py };
  }

  function onPointerDown(e) {
    var side = state[state.active];
    if (!side) return;
    if (e.button !== undefined && e.button !== 0) return;
    var cv = $('editor-canvas');
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    var p = canvasPoint(cv, e, side);
    drag = { side: state.active, x0: p.x, y0: p.y, x1: p.x, y1: p.y, ptr: e.pointerId };
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.ptr) return;
    if (drag.side !== state.active) return;
    var side = state[state.active];
    var p = canvasPoint($('editor-canvas'), e, side);
    drag.x1 = p.x; drag.y1 = p.y;
    renderEditor();
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.ptr) return;
    var side = state[drag.side] || state[state.active];
    var x0 = Math.min(drag.x0, drag.x1), y0 = Math.min(drag.y0, drag.y1);
    var w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    var d = drag;
    drag = null;
    if (!side || w < side.w * 0.008 || h < side.h * 0.008) { renderEditor(); return; }
    side.history.push(JSON.stringify(side.masks));
    if (side.history.length > 50) side.history.shift();
    side.masks.push({ x: x0 / side.w, y: y0 / side.h, w: w / side.w, h: h / side.h, type: state.maskMode });
    syncEditorUi();
    renderEditor();
    scheduleOutput();
    if (e) e.preventDefault();
    void d;
  }

  function rotateActive() {
    var side = state[state.active];
    if (!side) return;
    var c = document.createElement('canvas');
    c.width = side.h; c.height = side.w;
    var x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.rotate(Math.PI / 2);
    x.drawImage(side.canvas, -side.w / 2, -side.h / 2);
    side.canvas = c;
    side.w = c.width; side.h = c.height;
    // 가리개 좌표도 90° 회전
    for (var i = 0; i < side.masks.length; i++) {
      var m = side.masks[i];
      side.masks[i] = { x: 1 - (m.y + m.h), y: m.x, w: m.h, h: m.w, type: m.type };
    }
    side.history = [];
    syncEditorUi();
    renderEditor();
    scheduleOutput();
    toast('90° 회전했습니다.');
  }

  function toggleGray() {
    var side = state[state.active];
    if (!side) return;
    side.gray = !side.gray;
    syncEditorUi();
    renderEditor();
    scheduleOutput();
  }

  function undoMask() {
    var side = state[state.active];
    if (!side || !side.history.length) return;
    side.masks = JSON.parse(side.history.pop());
    syncEditorUi();
    renderEditor();
    scheduleOutput();
  }

  function clearMasks() {
    var side = state[state.active];
    if (!side || !side.masks.length) return;
    side.history.push(JSON.stringify(side.masks));
    side.masks = [];
    syncEditorUi();
    renderEditor();
    scheduleOutput();
  }

  function removeSide() {
    var key = state.active;
    if (!state[key]) return;
    state[key] = null;
    state.active = state.front ? 'front' : (state.back ? 'back' : 'front');
    refreshAll();
    toast((key === 'front' ? '앞면' : '뒷면') + ' 사진을 지웠습니다.');
  }

  /* ------------------------------------------------------------------ */
  /* 출력 이미지 합성                                                     */
  /* ------------------------------------------------------------------ */
  function composeFrame(side) {
    var f = document.createElement('canvas');
    f.width = OUT_W; f.height = OUT_H;
    var c = f.getContext('2d');
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, OUT_W, OUT_H);
    var src = renderSideToCanvas(side);
    var s = state.out.fit === 'contain'
      ? Math.min(OUT_W / src.width, OUT_H / src.height)
      : Math.max(OUT_W / src.width, OUT_H / src.height);
    var dw = src.width * s, dh = src.height * s;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh);
    drawWatermark(c, OUT_W, OUT_H, wmOpts());
    return f;
  }

  function composeA4() {
    var a = state.front ? composeFrame(state.front) : null;
    var b = state.back ? composeFrame(state.back) : null;
    if (!a && !b) return null;
    var c = document.createElement('canvas');
    c.width = A4_W; c.height = A4_H;
    var x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, A4_W, A4_H);

    var gap = 130;
    var layout = state.out.a4;
    var labelFont = '700 28px ' + FONT;

    function frameAt(f, fx, fy, label) {
      x.drawImage(f, fx, fy);
      x.save();
      x.strokeStyle = '#c9c2b3'; x.lineWidth = 2;
      x.strokeRect(fx + 0.5, fy + 0.5, OUT_W - 1, OUT_H - 1);
      x.font = labelFont; x.fillStyle = '#7c7466';
      x.textAlign = 'left'; x.textBaseline = 'top';
      x.fillText(label, fx, fy + OUT_H + 12);
      x.restore();
    }

    if (layout === 'side' && a && b) {
      var totalW = OUT_W * 2 + gap;
      var sx = Math.round((A4_W - totalW) / 2);
      var sy = Math.round((A4_H - OUT_H) / 2);
      frameAt(a, sx, sy, '앞면');
      frameAt(b, sx + OUT_W + gap, sy, '뒷면');
    } else if (layout === 'fold' && a && b) {
      var foldY = Math.round(A4_H / 2);
      var cx = Math.round((A4_W - OUT_W) / 2);
      frameAt(a, cx, Math.round(foldY / 2 - OUT_H / 2), '앞면');
      frameAt(b, cx, Math.round(foldY + foldY / 2 - OUT_H / 2), '뒷면');
      x.save();
      x.setLineDash([26, 20]); x.lineWidth = 3; x.strokeStyle = '#b9b1a0';
      x.beginPath(); x.moveTo(70, foldY + 0.5); x.lineTo(A4_W - 70, foldY + 0.5); x.stroke();
      x.setLineDash([]);
      x.font = labelFont; x.fillStyle = '#8a8271';
      x.textAlign = 'right'; x.textBaseline = 'bottom';
      x.fillText('접는 선', A4_W - 70, foldY - 14);
      x.restore();
    } else {
      var list = [];
      if (a) list.push([a, '앞면']);
      if (b) list.push([b, '뒷면']);
      var totalH = list.length * OUT_H + (list.length - 1) * gap;
      var vy = Math.round((A4_H - totalH) / 2);
      var vx = Math.round((A4_W - OUT_W) / 2);
      for (var i = 0; i < list.length; i++) {
        frameAt(list[i][0], vx, vy + i * (OUT_H + gap), list[i][1]);
      }
    }

    x.save();
    x.font = '600 24px ' + FONT;
    x.fillStyle = '#9a9282';
    x.textAlign = 'left'; x.textBaseline = 'bottom';
    x.fillText('신분증 사본 · 인쇄 배율 100%(실제 크기) · 용지에 맞춤 해제 · ID-1 85.6×53.98mm', 60, A4_H - 40);
    x.textAlign = 'right';
    x.fillText('번제로', A4_W - 60, A4_H - 40);
    x.restore();
    return c;
  }

  function buildOutput() {
    if (!state.front && !state.back) return null;
    var mode = state.out.mode;
    if (mode === 'front') {
      var s = state.front || state.back;
      return composeFrame(s);
    }
    if (mode === 'merged') {
      var a = state.front ? composeFrame(state.front) : null;
      var b = state.back ? composeFrame(state.back) : null;
      var gap = 24;
      var h = (a ? OUT_H : 0) + (b ? OUT_H : 0) + (a && b ? gap : 0);
      var m = document.createElement('canvas');
      m.width = OUT_W; m.height = h;
      var mc = m.getContext('2d');
      mc.fillStyle = '#ffffff'; mc.fillRect(0, 0, OUT_W, h);
      var yy = 0;
      if (a) { mc.drawImage(a, 0, yy); yy += OUT_H; }
      if (b) { if (a) yy += gap; mc.drawImage(b, 0, yy); }
      return m;
    }
    return composeA4();
  }

  function renderOutputPreview() {
    var out = buildOutput();
    if (!out) return null;
    var cv = $('out-canvas');
    cv.width = out.width; cv.height = out.height;
    cv.getContext('2d').drawImage(out, 0, 0);
    return out;
  }

  async function encodeJpeg(canvas, limitBytes) {
    var c = canvas, scaled = false;
    if (!limitBytes) {
      var b0 = await canvasToBlob(c, 'image/jpeg', 0.92);
      return { blob: b0, w: c.width, h: c.height, scaled: false };
    }
    for (var attempt = 0; attempt < 6; attempt++) {
      var low = await canvasToBlob(c, 'image/jpeg', 0.45);
      if (low.size > limitBytes) {
        var ratio = Math.sqrt(limitBytes / low.size) * 0.95;
        var sc = Math.max(0.3, Math.min(0.95, ratio));
        var nc = document.createElement('canvas');
        nc.width = Math.max(1, Math.round(c.width * sc));
        nc.height = Math.max(1, Math.round(c.height * sc));
        var nx = nc.getContext('2d');
        nx.imageSmoothingEnabled = true; nx.imageSmoothingQuality = 'high';
        nx.drawImage(c, 0, 0, nc.width, nc.height);
        c = nc; scaled = true;
        continue;
      }
      var lo = 0.45, hi = 0.95, best = low;
      for (var i = 0; i < 7; i++) {
        var mid = (lo + hi) / 2;
        var bm = await canvasToBlob(c, 'image/jpeg', mid);
        if (bm.size <= limitBytes) { best = bm; lo = mid; } else { hi = mid; }
      }
      return { blob: best, w: c.width, h: c.height, scaled: scaled };
    }
    var bf = await canvasToBlob(c, 'image/jpeg', 0.45);
    return { blob: bf, w: c.width, h: c.height, scaled: scaled };
  }

  async function measureOutput() {
    var out = buildOutput();
    if (!out) return;
    var meta = $('out-meta');
    var limit = state.out.limit * 1024;
    try {
      if (limit) {
        var enc = await encodeJpeg(out, limit);
        meta.innerHTML = '<b>' + out.width + ' × ' + out.height + 'px</b> · JPG ' + fmtKB(enc.blob.size)
          + ' (제한 ' + state.out.limit + 'KB 이하' + (enc.scaled ? ' · 해상도 자동 조정 ' + enc.w + '×' + enc.h : '') + ')';
      } else {
        var b = await canvasToBlob(out, 'image/jpeg', 0.92);
        meta.innerHTML = '<b>' + out.width + ' × ' + out.height + 'px</b> · JPG 약 ' + fmtKB(b.size);
      }
    } catch (e) {
      meta.textContent = out.width + ' × ' + out.height + 'px';
    }
  }

  function scheduleOutput() {
    if (!state.front && !state.back) return;
    renderOutputPreview();
    $('out-meta').textContent = '결과 이미지를 만드는 중입니다…';
    if (measureTimer) clearTimeout(measureTimer);
    measureTimer = setTimeout(measureOutput, 180);
  }

  /* ------------------------------------------------------------------ */
  /* 저장 · 인쇄 · 복사                                                  */
  /* ------------------------------------------------------------------ */
  function fileBase() {
    var mode = state.out.mode === 'a4' ? 'a4' : (state.out.mode === 'merged' ? 'merged' : 'front');
    return 'bunzero-id-copy-' + stamp() + '-' + mode;
  }

  async function saveJpg() {
    var out = buildOutput();
    if (!out) return;
    var limit = state.out.limit * 1024;
    var btn = $('dl-jpg');
    btn.disabled = true;
    try {
      var enc = await encodeJpeg(out, limit || 0);
      downloadBlob(enc.blob, fileBase() + '.jpg');
      $('out-meta').innerHTML = '<b>' + out.width + ' × ' + out.height + 'px</b> · 저장 JPG ' + fmtKB(enc.blob.size)
        + (enc.scaled ? ' · 해상도 ' + enc.w + '×' + enc.h : '');
      toast('JPG를 저장했습니다 · ' + fmtKB(enc.blob.size) + ' · ' + enc.w + '×' + enc.h + 'px' + (enc.scaled ? ' (용량에 맞춰 해상도 자동 조정)' : ''));
    } catch (e) {
      toast('저장에 실패했습니다. 다시 시도하시기 바랍니다.');
    }
    btn.disabled = false;
  }

  async function savePng() {
    var out = buildOutput();
    if (!out) return;
    var btn = $('dl-png');
    btn.disabled = true;
    try {
      var blob = await canvasToBlob(out, 'image/png');
      downloadBlob(blob, fileBase() + '.png');
      var note = state.out.limit && blob.size > state.out.limit * 1024
        ? ' (PNG는 용량 제한을 자동 조절하지 않습니다 — JPG 저장을 이용하시기 바랍니다)'
        : '';
      toast('PNG를 저장했습니다 · ' + fmtKB(blob.size) + ' · ' + out.width + '×' + out.height + 'px' + note);
    } catch (e) {
      toast('저장에 실패했습니다. 다시 시도하시기 바랍니다.');
    }
    btn.disabled = false;
  }

  function printA4() {
    if (state.out.mode !== 'a4') {
      setSeg('out-mode', 'a4');
      state.out.mode = 'a4';
      $('a4-opts').hidden = false;
      syncOutUi();
      renderOutputPreview();
    }
    var out = buildOutput();
    if (!out) return;
    $('print-img').src = out.toDataURL('image/jpeg', 0.96);
    $('out-meta').innerHTML = '<b>' + out.width + ' × ' + out.height + 'px</b> · A4 인쇄용(300dpi)';
    toast('인쇄 창에서 배율 100%(실제 크기)를 고르고 용지에 맞춤을 해제하시기 바랍니다.');
    setTimeout(function () { window.print(); }, 150);
  }

  async function copyClip() {
    var out = buildOutput();
    if (!out) return;
    try {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error('no clipboard');
      var blob = await canvasToBlob(out, 'image/png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('클립보드에 복사했습니다 · ' + out.width + '×' + out.height + 'px (PNG)');
    } catch (e) {
      toast('이 브라우저에서는 클립보드 복사가 제한됩니다. JPG 저장을 이용하시기 바랍니다.');
    }
  }

  /* ------------------------------------------------------------------ */
  /* UI 상태 동기화                                                       */
  /* ------------------------------------------------------------------ */
  function renderSlot(key) {
    var el = $('slot-' + key);
    var side = state[key];
    if (!el) return;
    if (!side) {
      el.classList.remove('filled');
      el.innerHTML = defaultSlotHTML[key];
      return;
    }
    var url = side.canvas.toDataURL('image/jpeg', 0.72);
    el.classList.add('filled');
    el.innerHTML =
      '<span class="slot-badge' + (key === 'back' ? ' opt' : '') + '">' + (key === 'front' ? '앞면 · 필수' : '뒷면 · 선택') + '</span>' +
      '<img class="slot-thumb" alt="' + (key === 'front' ? '신분증 앞면' : '신분증 뒷면') + ' 미리보기" src="' + url + '">' +
      '<span class="slot-name">' + esc(side.name) + '</span>' +
      '<span class="slot-change">다른 사진으로 바꾸기</span>';
  }

  function syncEditorUi() {
    var side = state[state.active];
    $('tab-front').disabled = !state.front;
    $('tab-back').disabled = !state.back;
    $('tab-front').setAttribute('aria-selected', state.active === 'front' ? 'true' : 'false');
    $('tab-back').setAttribute('aria-selected', state.active === 'back' ? 'true' : 'false');
    $('tab-front-state').textContent = state.front ? '올림' : '비어 있음';
    $('tab-back-state').textContent = state.back ? '올림' : '비어 있음';
    if (!side) return;
    $('file-name').textContent = side.name;
    var kb = side.sizeKB ? ' · ' + side.sizeKB + 'KB' : '';
    $('file-meta').textContent = '원본 ' + side.origW + '×' + side.origH + kb + ' · 작업 ' + side.w + '×' + side.h;
    $('gray-btn').setAttribute('aria-pressed', side.gray ? 'true' : 'false');
    $('undo-mask').disabled = !side.history.length;
    $('clear-masks').disabled = !side.masks.length;
    $('mask-count').textContent = '가린 곳 ' + side.masks.length + '군데';
    $('canvas-tip').classList.toggle('gone', side.masks.length > 0);
  }

  function syncOutUi() {
    $('a4-opts').hidden = state.out.mode !== 'a4';
  }

  function setSeg(groupAttr, value) {
    var btns = document.querySelectorAll('[' + groupAttr + ']');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute(groupAttr) === value ? 'true' : 'false');
    }
  }

  function refreshAll() {
    var any = !!(state.front || state.back);
    $('editor-card').hidden = !any;
    $('wm-card').hidden = !any;
    $('out-card').hidden = !any;
    renderSlot('front');
    renderSlot('back');
    if (!any) return;
    if (!state[state.active]) state.active = state.front ? 'front' : 'back';
    syncEditorUi();
    syncOutUi();
    renderEditor();
    scheduleOutput();
  }

  /* ------------------------------------------------------------------ */
  /* 이벤트 연결                                                          */
  /* ------------------------------------------------------------------ */
  function bindEvents() {
    // 슬롯 · 파일 선택
    ['front', 'back'].forEach(function (key) {
      var slot = $('slot-' + key);
      var input = $('file-' + key);
      slot.addEventListener('click', function () { input.click(); });
      input.addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) loadFile(key, f);
        e.target.value = '';
      });
      slot.addEventListener('dragover', function (e) { e.preventDefault(); e.stopPropagation(); slot.classList.add('is-drag'); });
      slot.addEventListener('dragleave', function () { slot.classList.remove('is-drag'); });
      slot.addEventListener('drop', function (e) {
        e.preventDefault(); e.stopPropagation();
        slot.classList.remove('is-drag');
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) loadFile(key, f);
      });
    });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });

    // 붙여넣기
    document.addEventListener('paste', function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.type && it.type.indexOf('image/') === 0) {
          var f = it.getAsFile();
          if (f) {
            e.preventDefault();
            var target = !state.front ? 'front' : (!state.back ? 'back' : 'front');
            loadFile(target, f);
            return;
          }
        }
      }
    });

    $('sample-btn').addEventListener('click', loadSample);

    // 탭
    $('tab-front').addEventListener('click', function () { if (state.front) { state.active = 'front'; syncEditorUi(); renderEditor(); } });
    $('tab-back').addEventListener('click', function () { if (state.back) { state.active = 'back'; syncEditorUi(); renderEditor(); } });

    // 면 도구
    $('rotate-btn').addEventListener('click', rotateActive);
    $('gray-btn').addEventListener('click', toggleGray);
    $('undo-mask').addEventListener('click', undoMask);
    $('clear-masks').addEventListener('click', clearMasks);
    $('remove-side').addEventListener('click', removeSide);

    // 가리개 종류
    var maskBtns = document.querySelectorAll('[data-mask]');
    for (var i = 0; i < maskBtns.length; i++) {
      maskBtns[i].addEventListener('click', function (e) {
        state.maskMode = e.currentTarget.getAttribute('data-mask');
        setSeg('data-mask', state.maskMode);
      });
    }

    // 캔버스 드래그
    var cv = $('editor-canvas');
    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.ptr) { drag = null; renderEditor(); } });

    // 워터마크 문구
    var wmTextEl = $('wm-text');
    var wmTimer = null;
    wmTextEl.addEventListener('input', function () {
      var chips = document.querySelectorAll('#wm-presets .chip');
      for (var k = 0; k < chips.length; k++) chips[k].setAttribute('aria-pressed', 'false');
      if (wmTimer) clearTimeout(wmTimer);
      wmTimer = setTimeout(function () { renderEditor(); scheduleOutput(); }, 60);
    });
    var chips = document.querySelectorAll('#wm-presets .chip');
    for (var c = 0; c < chips.length; c++) {
      chips[c].addEventListener('click', function (e) {
        var btn = e.currentTarget;
        wmTextEl.value = btn.getAttribute('data-preset');
        for (var k = 0; k < chips.length; k++) chips[k].setAttribute('aria-pressed', chips[k] === btn ? 'true' : 'false');
        renderEditor(); scheduleOutput();
      });
    }
    $('wm-date').addEventListener('change', function () { renderEditor(); scheduleOutput(); });

    // 워터마크 배치
    var wmLayoutBtns = document.querySelectorAll('[data-wm-layout]');
    for (var l = 0; l < wmLayoutBtns.length; l++) {
      wmLayoutBtns[l].addEventListener('click', function (e) {
        state.wm.layout = e.currentTarget.getAttribute('data-wm-layout');
        setSeg('data-wm-layout', state.wm.layout);
        renderEditor(); scheduleOutput();
      });
    }

    // 투명도 · 기울기
    $('wm-opacity').addEventListener('input', function (e) {
      state.wm.opacity = Number(e.target.value);
      $('wm-opacity-out').textContent = state.wm.opacity + '%';
      renderEditor();
      if (measureTimer) clearTimeout(measureTimer);
      measureTimer = setTimeout(function () { scheduleOutput(); }, 80);
    });
    $('wm-angle').addEventListener('input', function (e) {
      state.wm.angle = Number(e.target.value);
      $('wm-angle-out').textContent = state.wm.angle + '°';
      renderEditor();
      if (measureTimer) clearTimeout(measureTimer);
      measureTimer = setTimeout(function () { scheduleOutput(); }, 80);
    });

    // 글자색
    var swatches = document.querySelectorAll('#wm-colors .swatch');
    for (var s = 0; s < swatches.length; s++) {
      swatches[s].addEventListener('click', function (e) {
        state.wm.color = e.currentTarget.getAttribute('data-color');
        setSeg('data-color', state.wm.color);
        renderEditor(); scheduleOutput();
      });
    }

    // 출력 모드
    var outBtns = document.querySelectorAll('[data-out-mode]');
    for (var o = 0; o < outBtns.length; o++) {
      outBtns[o].addEventListener('click', function (e) {
        state.out.mode = e.currentTarget.getAttribute('data-out-mode');
        setSeg('data-out-mode', state.out.mode);
        syncOutUi();
        scheduleOutput();
      });
    }
    var a4Btns = document.querySelectorAll('[data-a4-layout]');
    for (var a = 0; a < a4Btns.length; a++) {
      a4Btns[a].addEventListener('click', function (e) {
        state.out.a4 = e.currentTarget.getAttribute('data-a4-layout');
        setSeg('data-a4-layout', state.out.a4);
        scheduleOutput();
      });
    }
    $('out-fit').addEventListener('change', function (e) { state.out.fit = e.target.value; scheduleOutput(); });
    $('out-limit').addEventListener('change', function (e) { state.out.limit = Number(e.target.value); scheduleOutput(); });

    // 저장 버튼
    $('dl-jpg').addEventListener('click', saveJpg);
    $('dl-png').addEventListener('click', savePng);
    $('print-a4').addEventListener('click', printA4);
    $('copy-clip').addEventListener('click', copyClip);
  }

  /* ------------------------------------------------------------------ */
  function init() {
    defaultSlotHTML.front = $('slot-front').innerHTML;
    defaultSlotHTML.back = $('slot-back').innerHTML;
    $('today-label').textContent = todayStr();
    bindEvents();
    refreshAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
