/* ==========================================================================
   번제로 — 🔒 사진 개인정보 3초 모자이크 (photo-blur)
   100% 브라우저(HTML5 Canvas) 로컬 처리 — 사진은 서버로 전송되지 않습니다.
   - 모자이크(픽셀) · 부드러운 블러 · 검은 가림막
   - 문지르기(브러시) / 사각형 드래그
   - 되돌리기 · 전체 초기화 · 원본 비교
   - EXIF 회전 자동 보정 · 저장 시 EXIF(촬영 위치·기기 정보) 자동 제거
   ========================================================================== */
(function () {
  'use strict';

  var MAX_SIDE = 4096;      // 저장 이미지 최대 변 길이 (모바일 캔버스 한도 보호)
  var PREVIEW_SIDE = 1600;  // 화면 미리보기용 축소본 최대 변
  var MAX_BYTES = 60 * 1024 * 1024;

  var MOSAIC_FRAC = [0.012, 0.020, 0.030, 0.045, 0.065, 0.090]; // 이미지 너비 대비 픽셀 한 칸
  var BLUR_FRAC = [0.006, 0.010, 0.016, 0.024, 0.034, 0.046];  // 이미지 너비 대비 블러 반경
  var STRENGTH_WORD = ['약하게', '살짝', '보통', '강하게', '더 강하게', '최대'];

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // ---------------------------------------------------------------- state
  var state = {
    sourceCanvas: null,   // 원본 해상도(최대 4096) — 저장용
    previewSource: null,  // 화면 표시용 축소본
    origW: 0, origH: 0,   // EXIF 보정 후 원본 방향 크기
    isCapped: false,
    annotations: [],      // {type:'brush'|'rect', mode, r, sf, points | x0,y0,x1,y1}
    mode: 'mosaic',
    drawType: 'free',
    brushSize: 44,        // CSS px 기준 지름
    strength: 3,          // 1..6
    showOriginal: false,
    draft: null,
    hover: null,
    cssW: 350,
    fileName: ''
  };

  // ---------------------------------------------------------------- dom
  var canvas = $('#canvas');
  var ctx = canvas.getContext('2d');
  var baseCanvas = document.createElement('canvas');
  var baseCtx = baseCanvas.getContext('2d');
  var scratch = document.createElement('canvas');
  var low = document.createElement('canvas');
  var dropzone = $('#dropzone');
  var fileInput = $('#file-input');
  var uploadCard = $('#upload-card');
  var editorCard = $('#editor-card');
  var toastEl = $('#toast');
  var maskCount = $('#mask-count');
  var exifStrip = $('#exif-strip');
  var viewBadge = $('#view-badge');
  var undoBtn = $('#undo-btn');
  var resetBtn = $('#reset-btn');
  var compareBtn = $('#compare-btn');
  var dlPng = $('#dl-png');
  var dlJpg = $('#dl-jpg');
  var sizeRange = $('#size-range');
  var strengthRange = $('#strength-range');
  var sizeOut = $('#size-out');
  var strengthOut = $('#strength-out');
  var strengthHint = $('#strength-hint');
  var canvasTip = $('#canvas-tip');

  var supportsFilter = (function () {
    try { var c = document.createElement('canvas').getContext('2d'); return typeof c.filter === 'string'; }
    catch (e) { return false; }
  })();

  function tc(name, title) {
    try { if (window.gcEvent) window.gcEvent(name, title); } catch (e) {}
  }

  // ---------------------------------------------------------------- toast
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2800);
  }

  // ================================================================ EXIF 파서
  // JPEG의 APP1(Exif)에서 회전(Orientation), GPS 유무, 기기 정보, 원본 크기를 읽습니다.
  function parseExif(buf) {
    var info = { hasExif: false, orientation: 1, hasGps: false, make: '', model: '', dateTime: '', rawW: 0, rawH: 0 };
    try {
      var dv = new DataView(buf);
      if (buf.byteLength < 4 || dv.getUint16(0) !== 0xFFD8) return info;
      var off = 2;
      var gps = false, make = '', model = '';
      while (off + 4 <= buf.byteLength) {
        if (dv.getUint8(off) !== 0xFF) { off++; continue; }
        var marker = dv.getUint8(off + 1);
        if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { off += 2; continue; }
        if (marker === 0xDA) break;
        var len = dv.getUint16(off + 2);
        if (len < 2) break;
        var seg = off + 4, end = off + 2 + len;
        if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC && seg + 5 <= buf.byteLength) {
          info.rawH = dv.getUint16(seg + 1); info.rawW = dv.getUint16(seg + 3);
        }
        if (marker === 0xE1 && len >= 8 && seg + 6 <= buf.byteLength && dv.getUint32(seg) === 0x45786966) {
          info.hasExif = true;
          readTiff(dv, seg + 6, info);
        }
        off = end;
      }
    } catch (e) { /* 깨진 EXIF는 무시 */ }
    return info;

    function readTiff(view, tiff, out) {
      if (tiff + 8 > view.byteLength) return;
      var little = view.getUint8(tiff) === 0x49 && view.getUint8(tiff + 1) === 0x49;
      var be = !little;
      if (view.getUint16(tiff + 2, little) !== 42) return;
      var ifd0 = tiff + view.getUint32(tiff + 4, little);
      readIfd(ifd0, 0);

      function readIfd(off, depth) {
        if (depth > 2 || off + 2 > view.byteLength) return;
        var n = view.getUint16(off, little);
        if (n > 500) return;
        for (var i = 0; i < n; i++) {
          var e = off + 2 + i * 12;
          if (e + 12 > view.byteLength) break;
          var tag = view.getUint16(e, little), count = view.getUint32(e + 4, little);
          if (tag === 0x0112) out.orientation = view.getUint16(e + 8, little) || 1;
          else if (tag === 0x010F) out.make = readStr(e, count);
          else if (tag === 0x0110) out.model = readStr(e, count);
          else if (tag === 0x0132) out.dateTime = readStr(e, count);
          else if (tag === 0x8825) out.hasGps = true;
          else if (tag === 0x8769) readIfd(tiff + view.getUint32(e + 8, little), depth + 1);
        }
      }
      function readStr(entry, count) {
        if (!count) return '';
        var start = count <= 4 ? entry + 8 : tiff + view.getUint32(entry + 8, little);
        if (start < 0 || start + Math.min(count, 64) > view.byteLength) return '';
        var s = '';
        for (var i = 0; i < Math.min(count, 64); i++) {
          var ch = view.getUint8(start + i);
          if (ch === 0) break;
          s += String.fromCharCode(ch);
        }
        return s.trim();
      }
    }
  }

  // ================================================================ 이미지 불러오기
  function decodeBlob(blob) {
    if (window.createImageBitmap) {
      return createImageBitmap(blob).catch(function () { return imgFromBlob(blob); });
    }
    return imgFromBlob(blob);
  }
  function imgFromBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function scaleToMax(src, maxSide) {
    var w = src.width, h = src.height, m = Math.max(w, h);
    if (m <= maxSide) return src;
    var k = maxSide / m;
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  function buildUpright(bmp, info) {
    var sw = bmp.width || bmp.naturalWidth;
    var sh = bmp.height || bmp.naturalHeight;
    var o = info.orientation || 1;
    // 브라우저가 EXIF 회전을 이미 적용했는지 판단: 회전이 필요한데 크기가 그대로면 직접 돌립니다.
    var swappedNeeded = o >= 5 && o <= 8;
    var browserApplied = !swappedNeeded || !(info.rawW === sw && info.rawH === sh);
    if (browserApplied || o === 1) {
      var c0 = document.createElement('canvas');
      c0.width = sw; c0.height = sh;
      c0.getContext('2d').drawImage(bmp, 0, 0, sw, sh);
      return c0;
    }
    var cw = sh, ch = sw;
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var x = c.getContext('2d');
    switch (o) {
      case 2: x.transform(-1, 0, 0, 1, cw, 0); break;
      case 3: x.transform(-1, 0, 0, -1, cw, ch); break;
      case 4: x.transform(1, 0, 0, -1, 0, ch); break;
      case 5: x.transform(0, 1, 1, 0, 0, 0); break;
      case 6: x.transform(0, 1, -1, 0, cw, 0); break;
      case 7: x.transform(0, -1, -1, 0, cw, ch); break;
      case 8: x.transform(0, -1, 1, 0, 0, ch); break;
    }
    x.drawImage(bmp, 0, 0, sw, sh);
    return c;
  }

  function loadImageFile(file) {
    if (!file) return;
    var isImage = (file.type && file.type.indexOf('image/') === 0) ||
      /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '');
    if (!isImage) { toast('사진 파일만 올릴 수 있습니다 (JPG · PNG · WEBP)'); return; }
    if (file.size > MAX_BYTES) { toast('사진이 너무 큽니다 (60MB 이하 사진을 올려 주시기 바랍니다)'); return; }

    if (uploadCard) uploadCard.classList.add('is-busy');
    file.arrayBuffer().then(function (buf) {
      var info = parseExif(buf);
      var blob = new Blob([buf], { type: file.type || 'image/jpeg' });
      return decodeBlob(blob).then(function (bmp) { return { bmp: bmp, info: info }; });
    }).then(function (r) {
      var upright = buildUpright(r.bmp, r.info);
      if (r.bmp && typeof r.bmp.close === 'function') { try { r.bmp.close(); } catch (e) {} }
      state.origW = upright.width; state.origH = upright.height;
      state.sourceCanvas = scaleToMax(upright, MAX_SIDE);
      state.isCapped = state.sourceCanvas.width !== upright.width;
      state.previewSource = scaleToMax(state.sourceCanvas, PREVIEW_SIDE);
      state.annotations = [];
      state.draft = null;
      state.showOriginal = false;
      state.hover = null;
      state.fileName = file.name || '사진';

      // UI: 파일 정보
      $('#file-name').textContent = state.fileName;
      var sizeText = file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(file.size / 1024)) + 'KB';
      var meta = '원본 ' + state.origW + '×' + state.origH + ' · ' + sizeText;
      if (state.isCapped) meta += ' · 저장 ' + state.sourceCanvas.width + '×' + state.sourceCanvas.height;
      $('#file-meta').textContent = meta;

      // EXIF 안내
      var info = r.info;
      if (info.hasExif) {
        var bits = [];
        if (info.hasGps) bits.push('촬영 위치(GPS)');
        if (info.make || info.model) bits.push('기기 정보' + (info.model ? ' (' + String(info.model).slice(0, 28) + ')' : ''));
        if (info.dateTime) bits.push('촬영 시각');
        exifStrip.hidden = false;
        exifStrip.className = 'exif-strip has-data';
        exifStrip.innerHTML = '📍 이 사진에는 <b>EXIF ' + (bits.length ? bits.join(' · ') : '촬영 정보') + '</b>가 들어 있습니다 → <b>저장하면 자동으로 모두 지워집니다</b>';
      } else {
        exifStrip.hidden = false;
        exifStrip.className = 'exif-strip clean';
        exifStrip.innerHTML = '✅ 이 사진에는 EXIF 촬영 정보가 없습니다 — 저장해도 깨끗합니다';
      }

      uploadCard.hidden = true;
      editorCard.hidden = false;
      window.requestAnimationFrame(function () {
        fitCanvas();
        renderBase();
        updateUI();
        try { editorCard.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
      });
      tc('photoblur_loaded', '사진 불러오기');
    }).catch(function (err) {
      console.warn('[photo-blur] load failed', err);
      toast('이 사진은 열 수 없습니다. JPG · PNG · WEBP로 다시 시도하시기 바랍니다. (아이폰 HEIC는 사진 앱에서 JPG로 변환하거나 Safari에서 열어 주시기 바랍니다)');
    }).then(function () {
      if (uploadCard) uploadCard.classList.remove('is-busy');
    });
  }

  // ================================================================ 캔버스 크기 / 렌더
  function fitCanvas() {
    if (!state.sourceCanvas) return;
    var wrap = $('#canvas-wrap');
    var cssW = Math.min(wrap.clientWidth || 350, 900);
    if (cssW < 40) cssW = 350;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = Math.max(2, Math.round(cssW * dpr));
    var H = Math.max(2, Math.round(cssW * dpr * state.sourceCanvas.height / state.sourceCanvas.width));
    state.cssW = cssW;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W; canvas.height = H;
      baseCanvas.width = W; baseCanvas.height = H;
      scratch.width = W; scratch.height = H;
      low.width = 1; low.height = 1;
    }
    canvas.style.aspectRatio = state.sourceCanvas.width + ' / ' + state.sourceCanvas.height;
  }

  function traceShape(c, ann, W, H) {
    if (ann.type === 'rect') {
      var x = ann.x0 * W, y = ann.y0 * H, w = (ann.x1 - ann.x0) * W, h = (ann.y1 - ann.y0) * H;
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      c.fillRect(x, y, w, h);
      return;
    }
    var r = Math.max(1, ann.r * W);
    c.lineWidth = r * 2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    var p = ann.points;
    c.beginPath();
    if (p.length === 1) { c.arc(p[0].x * W, p[0].y * H, r, 0, Math.PI * 2); c.fill(); return; }
    c.moveTo(p[0].x * W, p[0].y * H);
    for (var i = 1; i < p.length - 1; i++) {
      var mx = (p[i].x + p[i + 1].x) / 2 * W, my = (p[i].y + p[i + 1].y) / 2 * H;
      c.quadraticCurveTo(p[i].x * W, p[i].y * H, mx, my);
    }
    var L = p[p.length - 1];
    c.lineTo(L.x * W, L.y * H);
    c.stroke();
  }

  function drawAnnTo(dest, W, H, src, ann, scratchC, lowC) {
    if (!ann) return;
    if (ann.mode === 'black') {
      dest.save();
      dest.fillStyle = '#000';
      dest.strokeStyle = '#000';
      traceShape(dest, ann, W, H);
      dest.restore();
      return;
    }
    if (scratchC.width !== W || scratchC.height !== H) { scratchC.width = W; scratchC.height = H; }
    var sc = scratchC.getContext('2d');
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = 'source-over';
    sc.filter = 'none';
    sc.imageSmoothingEnabled = true;
    sc.clearRect(0, 0, W, H);

    if (ann.mode === 'blur') {
      var r = Math.max(0.5, ann.sf * W);
      if (supportsFilter) {
        sc.filter = 'blur(' + r.toFixed(2) + 'px)';
        sc.drawImage(src, 0, 0, W, H);
        sc.filter = 'none';
      } else {
        var k = Math.max(2, r * 2);
        var lw = Math.max(1, Math.round(W / k)), lh = Math.max(1, Math.round(H / k));
        if (lowC.width !== lw || lowC.height !== lh) { lowC.width = lw; lowC.height = lh; }
        var lc = lowC.getContext('2d');
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.imageSmoothingEnabled = true;
        lc.clearRect(0, 0, lw, lh);
        lc.drawImage(src, 0, 0, lw, lh);
        sc.imageSmoothingEnabled = true;
        sc.drawImage(lowC, 0, 0, W, H);
      }
    } else {
      var B = Math.max(2, Math.round(ann.sf * W));
      var lw2 = Math.max(1, Math.ceil(W / B)), lh2 = Math.max(1, Math.ceil(H / B));
      if (lowC.width !== lw2 || lowC.height !== lh2) { lowC.width = lw2; lowC.height = lh2; }
      var lc2 = lowC.getContext('2d');
      lc2.setTransform(1, 0, 0, 1, 0, 0);
      lc2.imageSmoothingEnabled = true;
      lc2.imageSmoothingQuality = 'high';
      lc2.clearRect(0, 0, lw2, lh2);
      lc2.drawImage(src, 0, 0, lw2, lh2);
      sc.imageSmoothingEnabled = false;
      sc.drawImage(lowC, 0, 0, lw2 * B, lh2 * B);
      sc.imageSmoothingEnabled = true;
    }

    // 가림 영역 모양으로 잘라내기(destination-in)
    sc.globalCompositeOperation = 'destination-in';
    sc.fillStyle = '#fff';
    sc.strokeStyle = '#fff';
    traceShape(sc, ann, W, H);
    sc.globalCompositeOperation = 'source-over';
    dest.drawImage(scratchC, 0, 0);
  }

  function renderBase() {
    if (!state.previewSource || !canvas.width) return;
    var W = canvas.width, H = canvas.height;
    baseCtx.setTransform(1, 0, 0, 1, 0, 0);
    baseCtx.clearRect(0, 0, W, H);
    baseCtx.drawImage(state.previewSource, 0, 0, W, H);
    for (var i = 0; i < state.annotations.length; i++) {
      drawAnnTo(baseCtx, W, H, state.previewSource, state.annotations[i], scratch, low);
    }
    paintDisplay();
  }

  function paintDisplay() {
    var W = canvas.width, H = canvas.height;
    if (!W || !H) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!state.previewSource) return;
    if (state.showOriginal) {
      ctx.drawImage(state.previewSource, 0, 0, W, H);
      return;
    }
    ctx.drawImage(baseCanvas, 0, 0);
    if (state.draft) drawAnnTo(ctx, W, H, state.previewSource, state.draft, scratch, low);
    if (state.hover && state.drawType === 'free') {
      var scale = W / Math.max(1, state.cssW);
      var rpx = Math.max(1.5, (state.brushSize / 2) * scale);
      ctx.beginPath();
      ctx.arc(state.hover.x * W, state.hover.y * H, rpx, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.2, 1.6 * scale);
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.stroke();
      ctx.lineWidth = Math.max(0.8, 0.9 * scale);
      ctx.strokeStyle = 'rgba(15,15,15,.6)';
      ctx.stroke();
    }
  }

  var rafPending = false;
  function requestRender() {
    if (rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(function () { rafPending = false; paintDisplay(); });
  }

  // ================================================================ 그리기 입력
  function ptFromEvent(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((e.clientY - rect.top) / Math.max(1, rect.height))
    };
  }

  function strengthFrac(mode) {
    var idx = Math.min(5, Math.max(0, state.strength - 1));
    return (mode === 'blur' ? BLUR_FRAC : MOSAIC_FRAC)[idx];
  }

  function brushRadiusFrac() {
    var cssW = canvas.getBoundingClientRect().width || 350;
    return (state.brushSize / 2) / Math.max(1, cssW);
  }

  var activePointer = null;

  canvas.addEventListener('pointerdown', function (e) {
    if (!state.sourceCanvas || state.showOriginal) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    activePointer = e.pointerId;
    var p = ptFromEvent(e);
    if (state.drawType === 'rect') {
      state.draft = { type: 'rect', mode: state.mode, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    } else {
      state.draft = { type: 'brush', mode: state.mode, r: brushRadiusFrac(), sf: strengthFrac(state.mode), points: [p] };
    }
    state.hover = null;
    if (canvasTip) canvasTip.classList.add('gone');
    requestRender();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!state.sourceCanvas) return;
    var p = ptFromEvent(e);
    if (activePointer === e.pointerId && state.draft) {
      e.preventDefault();
      if (state.draft.type === 'rect') {
        state.draft.x1 = p.x; state.draft.y1 = p.y;
      } else {
        var pts = state.draft.points, last = pts[pts.length - 1];
        var dx = p.x - last.x, dy = p.y - last.y;
        if (dx * dx + dy * dy > 0.000006) pts.push(p);
        var prev = pts[pts.length - 2];
        if (prev) { state.draft.r = Math.max(state.draft.r, (state.brushSize / 2) / Math.max(1, canvas.getBoundingClientRect().width || 350)); }
      }
      requestRender();
    } else if (e.pointerType === 'mouse' && !state.showOriginal) {
      state.hover = p;
      if (state.drawType === 'free') requestRender();
    }
  });

  function finishStroke(e) {
    if (activePointer !== e.pointerId) return;
    activePointer = null;
    var d = state.draft;
    state.draft = null;
    if (!d) return;
    if (d.type === 'rect') {
      var x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
      if (x1 - x0 < 0.012 && y1 - y0 < 0.012) { renderBase(); return; } // 탭 실수 무시
      state.annotations.push({
        type: 'rect', mode: d.mode,
        x0: clamp01(x0), y0: clamp01(y0), x1: clamp01(x1), y1: clamp01(y1),
        sf: strengthFrac(d.mode)
      });
    } else {
      state.annotations.push(d);
    }
    renderBase();
    updateUI();
    tc('photoblur_mask_add', '가리기 ' + d.mode);
  }

  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);
  canvas.addEventListener('pointerleave', function () { state.hover = null; requestRender(); });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ================================================================ 도구 선택 / 슬라이더
  function setMode(mode) {
    state.mode = mode;
    $$('.mask-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false'); });
    updateUI();
  }
  function setDrawType(t) {
    state.drawType = t;
    $$('.draw-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-draw') === t ? 'true' : 'false'); });
    updateUI();
  }

  $$('.mask-btn').forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
  });
  $$('.draw-btn').forEach(function (b) {
    b.addEventListener('click', function () { setDrawType(b.getAttribute('data-draw')); });
  });

  sizeRange.addEventListener('input', function () {
    state.brushSize = parseInt(sizeRange.value, 10) || 44;
    sizeOut.textContent = state.brushSize + 'px';
    if (state.hover) requestRender();
  });
  strengthRange.addEventListener('input', function () {
    state.strength = parseInt(strengthRange.value, 10) || 3;
    updateUI();
    if (state.annotations.length || state.draft) renderBase();
  });

  function updateUI() {
    var n = state.annotations.length;
    undoBtn.disabled = n === 0;
    resetBtn.disabled = n === 0;
    maskCount.textContent = '가린 곳 ' + n + '군데';
    if (canvasTip) canvasTip.classList.toggle('gone', n > 0 || !!state.draft);

    compareBtn.setAttribute('aria-pressed', state.showOriginal ? 'true' : 'false');
    compareBtn.textContent = state.showOriginal ? '👁 가린 화면 보기' : '👁 원본 비교';
    viewBadge.hidden = !state.showOriginal;
    $('#canvas-wrap').classList.toggle('is-original', state.showOriginal);

    // 강도 슬라이더
    var strengthOn = state.mode !== 'black';
    strengthRange.disabled = !strengthOn;
    if (strengthOn) {
      strengthOut.textContent = state.strength + ' · ' + STRENGTH_WORD[Math.min(5, state.strength - 1)];
      strengthHint.textContent = state.mode === 'blur'
        ? '블러: 흐림 정도입니다. 얼굴·글씨가 안 보이게 할수록 강하게.'
        : '모자이크: 픽셀 한 칸의 크기입니다. 글씨가 안 읽히게 "보통" 이상을 권합니다.';
    } else {
      strengthOut.textContent = '—';
      strengthHint.textContent = '⬛ 검은 가림막은 강도 설정 없이 완전히 가립니다.';
    }

    // 굵기 슬라이더
    var sizeOn = state.drawType === 'free';
    sizeRange.disabled = !sizeOn;
    sizeRange.closest('.slider-box').classList.toggle('is-off', !sizeOn);
    sizeOut.textContent = state.brushSize + 'px';
  }

  // ================================================================ 되돌리기 / 초기화 / 비교
  undoBtn.addEventListener('click', function () {
    if (!state.annotations.length) return;
    state.annotations.pop();
    renderBase();
    updateUI();
  });
  resetBtn.addEventListener('click', function () {
    if (!state.annotations.length) return;
    state.annotations = [];
    state.draft = null;
    renderBase();
    updateUI();
    toast('가린 곳을 모두 되돌렸습니다. 사진은 그대로 있습니다.');
  });
  compareBtn.addEventListener('click', function () {
    if (!state.sourceCanvas) return;
    state.showOriginal = !state.showOriginal;
    state.draft = null;
    state.hover = null;
    paintDisplay();
    updateUI();
  });

  // ================================================================ 저장 (EXIF 자동 제거)
  function stamp() {
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }

  function download(type) {
    if (!state.sourceCanvas) return;
    if (state.draft) { state.draft = null; }
    if (state.showOriginal) { state.showOriginal = false; compareBtn.setAttribute('aria-pressed', 'false'); updateUI(); }
    var btns = [dlPng, dlJpg];
    btns.forEach(function (b) { b.disabled = true; });
    var label0 = dlPng.textContent, label1 = dlJpg.textContent;
    (type === 'png' ? dlPng : dlJpg).textContent = '저장 중…';

    window.setTimeout(function () {
      try {
        var c = document.createElement('canvas');
        c.width = state.sourceCanvas.width;
        c.height = state.sourceCanvas.height;
        var x = c.getContext('2d');
        if (type === 'jpg') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(state.sourceCanvas, 0, 0);
        var sc = document.createElement('canvas');
        sc.width = c.width; sc.height = c.height;
        var lw = document.createElement('canvas');
        for (var i = 0; i < state.annotations.length; i++) {
          drawAnnTo(x, c.width, c.height, state.sourceCanvas, state.annotations[i], sc, lw);
        }
        var mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
        c.toBlob(function (blob) {
          dlPng.disabled = false; dlJpg.disabled = false;
          dlPng.textContent = label0; dlJpg.textContent = label1;
          if (!blob) { toast('저장에 실패했습니다. 다시 시도하시기 바랍니다.'); return; }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'bunzero-photo-blur-' + stamp() + '.' + type;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          var kb = blob.size >= 1048576 ? (blob.size / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(blob.size / 1024)) + 'KB';
          toast((type === 'png' ? 'PNG' : 'JPG') + '로 저장했습니다 (' + c.width + '×' + c.height + ' · ' + kb + ') — EXIF 정보도 지워졌습니다');
          tc('photoblur_saved_' + type, '저장 ' + type.toUpperCase());
        }, mime, 0.95);
      } catch (err) {
        console.warn('[photo-blur] export failed', err);
        dlPng.disabled = false; dlJpg.disabled = false;
        dlPng.textContent = label0; dlJpg.textContent = label1;
        toast('저장에 실패했습니다. 다시 시도하시기 바랍니다.');
      }
    }, 30);
  }
  dlPng.addEventListener('click', function () { download('png'); });
  dlJpg.addEventListener('click', function () { download('jpg'); });

  // ================================================================ 파일 선택 / 드래그 / 붙여넣기
  function pick() { fileInput.click(); }
  $('#pick-btn').addEventListener('click', function (e) { e.stopPropagation(); pick(); });
  if (dropzone) {
    dropzone.addEventListener('click', function () { pick(); });
    dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
    });
  }
  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (f) loadImageFile(f);
    fileInput.value = '';
  });
  $('#change-photo').addEventListener('click', function () { pick(); });

  // 드래그 & 드롭 (화면 어디에 놓아도 됨)
  function hasFiles(e) {
    var dt = e.dataTransfer;
    if (!dt) return false;
    if (dt.types) { for (var i = 0; i < dt.types.length; i++) if (dt.types[i] === 'Files') return true; }
    return false;
  }
  ['dragenter', 'dragover'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (dropzone && !uploadCard.hidden) dropzone.classList.add('is-drag');
    });
  });
  ['dragleave', 'dragend'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!hasFiles(e)) return;
      if (dropzone) dropzone.classList.remove('is-drag');
    });
  });
  document.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (dropzone) dropzone.classList.remove('is-drag');
    var f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) loadImageFile(f);
  });

  // 붙여넣기(Ctrl+V)
  document.addEventListener('paste', function (e) {
    var cd = e.clipboardData;
    if (!cd) return;
    var files = cd.files;
    if (files && files.length) {
      for (var i = 0; i < files.length; i++) {
        if (files[i].type && files[i].type.indexOf('image/') === 0) { e.preventDefault(); loadImageFile(files[i]); return; }
      }
    }
    var items = cd.items;
    if (items) {
      for (var j = 0; j < items.length; j++) {
        if (items[j].type && items[j].type.indexOf('image/') === 0) {
          var f = items[j].getAsFile();
          if (f) { e.preventDefault(); loadImageFile(f); return; }
        }
      }
    }
  });

  // ================================================================ 샘플 사진（사진 없이 3초 체험）
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function makeSample() {
    var W = 1000, H = 640;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.fillStyle = '#dfe6f1'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#c8d3e4'; for (var i = 0; i < 14; i++) { x.fillRect(0, 40 + i * 46, W, 1); }
    // 신분증 카드
    x.save();
    x.shadowColor = 'rgba(20,24,40,.28)'; x.shadowBlur = 34; x.shadowOffsetY = 14;
    x.fillStyle = '#fbfcfe'; roundRect(x, 90, 70, 820, 500, 30); x.fill();
    x.restore();
    x.strokeStyle = '#b9c5d8'; x.lineWidth = 3; roundRect(x, 90, 70, 820, 500, 30); x.stroke();
    x.fillStyle = '#1c3f7c'; x.font = '800 30px "Noto Sans KR","Malgun Gothic",sans-serif';
    x.fillText('샘플 신분증 · SAMPLE', 130, 128);
    x.fillStyle = '#64748b'; x.font = '600 20px "Noto Sans KR","Malgun Gothic",sans-serif';
    x.fillText('연습용 가짜 정보입니다 — 실제 개인정보가 아닙니다', 130, 160);
    // 사진 자리
    x.fillStyle = '#e2e8f0'; roundRect(x, 130, 190, 200, 260, 16); x.fill();
    x.fillStyle = '#94a3b8'; x.beginPath(); x.arc(230, 290, 46, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(230, 420, 86, Math.PI, 0); x.fill();
    // 글자
    x.fillStyle = '#0f172a'; x.font = '800 44px "Noto Sans KR","Malgun Gothic",sans-serif';
    x.fillText('홍길동', 380, 250);
    x.font = '600 26px "Noto Sans KR","Malgun Gothic",sans-serif'; x.fillStyle = '#334155';
    x.fillText('주민등록번호  900101-1234567', 380, 305);
    x.fillText('주소  서울특별시 번제로구 모자이크 123', 380, 355);
    x.fillText('면허번호  11-22-334455-66', 380, 405);
    x.fillText('발급일  2026.12.18', 380, 455);
    x.fillStyle = '#1c3f7c'; x.font = '700 22px "Noto Sans KR","Malgun Gothic",sans-serif';
    x.fillText('이 사진을 문질러 개인정보를 가려 보시기 바랍니다!', 130, 525);
    return new Promise(function (resolve) {
      c.toBlob(function (blob) {
        var f = new File([blob], '샘플_신분증.jpg', { type: 'image/jpeg' });
        resolve(f);
      }, 'image/jpeg', 0.92);
    });
  }
  var sampleBtn = $('#sample-btn');
  if (sampleBtn) sampleBtn.addEventListener('click', function () {
    makeSample().then(function (f) { loadImageFile(f); });
  });

  // ================================================================ 크기 변경 대응
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (!state.sourceCanvas) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      fitCanvas();
      renderBase();
    }, 140);
  });
  window.addEventListener('orientationchange', function () {
    if (!state.sourceCanvas) return;
    setTimeout(function () { fitCanvas(); renderBase(); }, 250);
  });

  // 초기 상태
  updateUI();
})();
