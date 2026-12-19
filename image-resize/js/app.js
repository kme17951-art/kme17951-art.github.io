/* ==========================================================================
   번제로 — 🖼️ 이미지 용량 줄이기 · JPG/PNG/WebP 변환 (image-resize)
   100% 브라우저(HTML5 Canvas) 로컬 처리 — 사진은 서버로 전송되지 않습니다.
   - 여러 장 드래그&드롭 · 파일 선택 · Ctrl+V 붙여넣기
   - 목표 용량 프리셋: 1MB / 500KB / 200KB 이하 자동 맞춤, 직접 조절(화질 10~100% · 최대 가로폭 px)
   - 형식 변환: JPG(흰 배경) · PNG(투명 유지) · WebP(투명 유지)
   - 실시간 전/후 비교: 원본 4.2MB → 변환 480KB (88% 절감) · 개별/전체 저장
   - EXIF 회전 자동 보정 · 저장 시 EXIF(촬영 위치·기기 정보) 자동 제거
   ========================================================================== */
(function () {
  'use strict';

  var MAX_FILES = 30;
  var MAX_BYTES = 60 * 1024 * 1024;   // 사진 1장 최대 60MB
  var MAX_SIDE = 4096;                 // 캔버스 처리 최대 변 길이 (모바일 캔버스 한도 보호)
  var THUMB_SIDE = 160;

  var PRESETS = {
    mb1: { bytes: 1000000, label: '1MB' },
    kb500: { bytes: 500000, label: '500KB' },
    kb200: { bytes: 200000, label: '200KB' }
  };
  var FORMATS = {
    jpeg: { mime: 'image/jpeg', ext: 'jpg', name: 'JPG' },
    png: { mime: 'image/png', ext: 'png', name: 'PNG' },
    webp: { mime: 'image/webp', ext: 'webp', name: 'WebP' }
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var state = {
    preset: 'mb1',
    format: 'jpeg',
    quality: 80,
    maxWidth: 0,
    items: [],
    runId: 0,
    seq: 0
  };

  // ---------------------------------------------------------------- dom
  var dropzone = $('#dropzone');
  var fileInput = $('#file-input');
  var uploadCard = $('#upload-card');
  var resultSection = $('#result-section');
  var listEl = $('#list');
  var sumCount = $('#sum-count');
  var sumOrig = $('#sum-orig');
  var sumOut = $('#sum-out');
  var sumCut = $('#sum-cut');
  var sumStatus = $('#sum-status');
  var dlAllBtn = $('#dl-all');
  var clearAllBtn = $('#clear-all');
  var customBox = $('#custom-box');
  var qualityRange = $('#quality-range');
  var qualityOut = $('#quality-out');
  var widthInput = $('#width-input');
  var widthChips = $('#width-chips');
  var fmtNote = $('#fmt-note');
  var settingSummary = $('#setting-summary');
  var toastEl = $('#toast');

  // WebP 저장 지원 여부
  var canWebp = (function () {
    try {
      var c = document.createElement('canvas'); c.width = 1; c.height = 1;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  })();

  // ---------------------------------------------------------------- toast
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 3000);
  }

  function tc(name, title) {
    try { if (window.gcEvent) window.gcEvent(name, title); } catch (e) {}
  }

  // ---------------------------------------------------------------- format helpers
  function fmtBytes(n) {
    if (!n && n !== 0) return '-';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + 'MB';
    if (n >= 1024) return Math.max(1, Math.round(n / 1024)) + 'KB';
    return n + 'B';
  }
  function fmtMime(mime) {
    if (mime === 'image/jpeg') return 'JPG';
    if (mime === 'image/png') return 'PNG';
    if (mime === 'image/webp') return 'WebP';
    return '이미지';
  }
  function stripExt(name) {
    return String(name || '').replace(/\.[a-z0-9]+$/i, '') || 'image';
  }
  function downloadName(it) {
    var f = FORMATS[state.format] || { ext: 'jpg' };
    var ext = it.result && it.result.type === 'image/png' ? 'png' : (it.result && it.result.type === 'image/webp' ? 'webp' : (it.result && it.result.type === 'image/jpeg' ? 'jpg' : f.ext));
    var kb = Math.max(1, Math.round(((it.result && it.result.size) || 0) / 1024));
    return stripExt(it.name) + '_' + kb + 'KB.' + ext;
  }

  // ================================================================ EXIF 파서
  // JPEG의 APP1(Exif)에서 회전(Orientation), GPS 유무, 기기 정보, 원본 크기를 읽습니다.
  function parseExif(buf) {
    var info = { hasExif: false, orientation: 1, hasGps: false, make: '', model: '', dateTime: '', rawW: 0, rawH: 0 };
    try {
      var dv = new DataView(buf);
      if (buf.byteLength < 4 || dv.getUint16(0) !== 0xFFD8) return info;
      var off = 2;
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
      if (view.getUint16(tiff + 2, little) !== 42) return;
      var ifd0 = tiff + view.getUint32(tiff + 4, little);
      readIfd(ifd0, 0);

      function readIfd(o, depth) {
        if (depth > 2 || o + 2 > view.byteLength) return;
        var n = view.getUint16(o, little);
        if (n > 500) return;
        for (var i = 0; i < n; i++) {
          var e = o + 2 + i * 12;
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
  function exifBits(info) {
    var bits = [];
    if (info.hasGps) bits.push('촬영 위치(GPS)');
    if (info.make || info.model) bits.push('기기 정보');
    if (info.dateTime) bits.push('촬영 시각');
    return bits;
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

  function hasAlphaPixels(canvas) {
    try {
      var d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    } catch (e) { /* noop */ }
    return false;
  }

  function makeThumb(src) {
    var w = src.width, h = src.height;
    var k = Math.min(1, THUMB_SIDE / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    try {
      if (hasAlphaPixels(c)) return c.toDataURL('image/png');
      return c.toDataURL('image/jpeg', 0.82);
    } catch (e) {
      return c.toDataURL('image/jpeg', 0.82);
    }
  }

  function isImageFile(file) {
    var t = (file.type || '').toLowerCase();
    if (t.indexOf('image/') === 0) return true;
    return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '');
  }

  // ================================================================ 항목(사진) 1장
  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var imgs = files.filter(isImageFile);
    if (!imgs.length) { toast('사진 파일만 올릴 수 있습니다 (JPG · PNG · WebP)'); return; }
    var room = MAX_FILES - state.items.length;
    if (room <= 0) { toast('한 번에 최대 ' + MAX_FILES + '장까지 올릴 수 있습니다'); return; }
    if (imgs.length > room) {
      toast('한 번에 최대 ' + MAX_FILES + '장까지라 ' + room + '장만 올렸습니다');
      imgs = imgs.slice(0, room);
    }
    imgs.forEach(function (f) { loadFile(f); });
  }

  function loadFile(file) {
    if (file.size > MAX_BYTES) {
      toast('"' + String(file.name || '사진').slice(0, 20) + '"은(는) 60MB를 넘습니다 — 60MB 이하 사진을 올려 주시기 바랍니다');
      return;
    }
    var it = {
      id: 'it' + (++state.seq),
      file: file,
      name: file.name || '사진',
      origSize: file.size,
      origW: 0, origH: 0,
      exif: null,
      srcCanvas: null,
      origThumb: '',
      capped: false,
      status: 'loading',
      error: '',
      result: null,
      el: null
    };
    state.items.push(it);
    buildItemEl(it);
    resultSection.hidden = false;
    updateItemEl(it);
    updateSummary();

    file.arrayBuffer().then(function (buf) {
      var info = parseExif(buf);
      var blob = new Blob([buf], { type: file.type || 'image/jpeg' });
      return decodeBlob(blob).then(function (bmp) { return { bmp: bmp, info: info }; });
    }).then(function (r) {
      var upright = buildUpright(r.bmp, r.info);
      if (r.bmp && typeof r.bmp.close === 'function') { try { r.bmp.close(); } catch (e) {} }
      it.origW = upright.width; it.origH = upright.height;
      it.exif = r.info;
      it.srcCanvas = scaleToMax(upright, MAX_SIDE);
      it.capped = it.srcCanvas.width !== upright.width || it.srcCanvas.height !== upright.height;
      it.origThumb = makeThumb(it.srcCanvas);
      it.status = 'working';
      updateItemEl(it);
      scheduleProcess();
    }).catch(function (err) {
      console.warn('[image-resize] load failed', err);
      it.status = 'error';
      it.error = '이 사진은 열 수 없습니다. JPG · PNG · WebP로 다시 시도하시기 바랍니다. (아이폰 HEIC는 사진 앱에서 JPG로 변환하거나 Safari에서 열어 주시기 바랍니다)';
      updateItemEl(it);
      updateSummary();
    });
  }

  function buildItemEl(it) {
    var li = document.createElement('li');
    li.className = 'item';
    li.setAttribute('data-id', it.id);
    li.innerHTML =
      '<div class="item-top">' +
        '<div class="compare" aria-hidden="true">' +
          '<div class="cmp-thumb before bg-checker"><img class="t-orig" alt=""><span class="cap">원본</span></div>' +
          '<span class="cmp-arrow">→</span>' +
          '<div class="cmp-thumb after bg-checker is-working"><img class="t-out" alt=""><span class="cap t-out-cap">변환</span></div>' +
        '</div>' +
        '<div class="item-info">' +
          '<div class="name-row"><strong class="fname"></strong>' +
            '<button type="button" class="rm-btn" aria-label="이 사진 빼기" title="이 사진 빼기" data-gc="imgres_remove_item">✕</button></div>' +
          '<div class="size-line"><span class="s-orig"></span><span class="s-arrow">→</span>' +
            '<span class="s-out">불러오는 중…</span><span class="cut-badge is-working">대기</span></div>' +
          '<div class="item-meta"></div>' +
          '<div class="item-exif"></div>' +
          '<div class="item-warn"></div>' +
        '</div>' +
      '</div>' +
      '<div class="item-foot">' +
        '<span class="save-note"></span>' +
        '<button type="button" class="btn-dl" disabled data-gc="imgres_download_item">⬇ 저장</button>' +
      '</div>';
    it.el = li;
    var rm = li.querySelector('.rm-btn');
    rm.addEventListener('click', function () { removeItem(it); });
    var dl = li.querySelector('.btn-dl');
    dl.addEventListener('click', function () { downloadItem(it); });
    listEl.appendChild(li);
  }

  function updateItemEl(it) {
    var li = it.el;
    if (!li) return;
    var q = function (s) { return li.querySelector(s); };
    var origImg = q('.t-orig'), outImg = q('.t-out'), after = q('.cmp-thumb.after'), outCap = q('.t-out-cap');
    var sOrig = q('.s-orig'), sOut = q('.s-out'), cut = q('.cut-badge'), meta = q('.item-meta');
    var exifEl = q('.item-exif'), warnEl = q('.item-warn'), dl = q('.btn-dl'), note = q('.save-note');

    q('.fname').textContent = it.name;
    q('.fname').title = it.name;
    sOrig.textContent = fmtBytes(it.origSize);
    if (it.origThumb) origImg.src = it.origThumb;

    li.classList.toggle('is-error', it.status === 'error');

    if (it.status === 'loading') {
      after.classList.add('is-working');
      outImg.style.visibility = 'hidden';
      sOut.textContent = '불러오는 중…';
      cut.className = 'cut-badge is-working'; cut.textContent = '대기';
      meta.textContent = '';
      exifEl.textContent = '';
      warnEl.textContent = '';
      dl.disabled = true;
      note.textContent = '';
      return;
    }
    if (it.status === 'working') {
      after.classList.add('is-working');
      if (it.result && it.result.url) { outImg.src = it.result.url; outImg.style.visibility = 'visible'; }
      else { outImg.style.visibility = 'hidden'; outCap.textContent = '변환'; }
      sOut.textContent = '압축 중…';
      cut.className = 'cut-badge is-working'; cut.textContent = '처리 중';
      meta.textContent = '원본 ' + it.origW + '×' + it.origH + (it.capped ? ' (처리 최대 ' + MAX_SIDE + 'px)' : '');
      if (it.exif && it.exif.hasExif) {
        var b0 = exifBits(it.exif);
        exifEl.textContent = '📍 EXIF ' + (b0.length ? b0.join(' · ') : '촬영 정보') + ' 포함 → 저장 시 자동 제거';
      } else { exifEl.textContent = ''; }
      warnEl.textContent = '';
      dl.disabled = true;
      note.textContent = '';
      return;
    }
    if (it.status === 'error') {
      after.classList.remove('is-working');
      outImg.style.visibility = 'hidden';
      sOut.textContent = '변환 실패';
      cut.className = 'cut-badge is-up'; cut.textContent = '오류';
      meta.textContent = '';
      exifEl.textContent = '';
      warnEl.textContent = it.error || '변환하지 못했습니다';
      dl.disabled = true;
      note.textContent = '';
      return;
    }

    // done
    var r = it.result;
    after.classList.remove('is-working');
    outImg.src = r.url;
    outImg.style.visibility = 'visible';
    outCap.textContent = fmtMime(r.type);
    sOut.textContent = fmtBytes(r.size);

    var pct = it.origSize > 0 ? Math.round((1 - r.size / it.origSize) * 100) : 0;
    if (pct >= 0) {
      cut.className = 'cut-badge';
      cut.textContent = pct + '% 절감';
    } else {
      cut.className = 'cut-badge is-up';
      cut.textContent = '+' + (-pct) + '% 커짐';
    }

    var parts = [];
    if (r.w === it.origW && r.h === it.origH) {
      parts.push('해상도 ' + it.origW + '×' + it.origH + ' 그대로');
    } else {
      parts.push('해상도 ' + it.origW + '×' + it.origH + ' → ' + r.w + '×' + r.h);
    }
    parts.push(fmtMime(r.type));
    if (r.type === 'image/png') {
      if (r.scale && r.scale < 0.995) parts.push('해상도 ' + Math.round(r.scale * 100) + '%로 축소');
      else parts.push('원본 해상도 유지');
    } else {
      parts.push((state.preset === 'custom' ? '화질 ' : '자동 화질 ') + r.q + '%');
    }
    if (it.capped) parts.push('처리 최대 ' + MAX_SIDE + 'px');
    meta.textContent = parts.join(' · ');

    if (it.exif && it.exif.hasExif) {
      var b1 = exifBits(it.exif);
      exifEl.textContent = '🧹 EXIF(' + (b1.length ? b1.join(' · ') : '촬영 정보') + ') 자동 제거됨';
    } else {
      exifEl.textContent = '';
    }

    var warn = '';
    if (state.preset !== 'custom') {
      var p = PRESETS[state.preset];
      if (r.size > p.bytes) {
        warn = '⚠️ 목표 ' + p.label + '를 넘었습니다 — ' + (r.type === 'image/png'
          ? 'PNG는 압축률이 낮습니다. JPG나 WebP를 고르면 훨씬 작아집니다.'
          : '화질을 더 낮춰 보시기 바랍니다.');
      }
    }
    warnEl.textContent = warn;

    dl.disabled = false;
    var noteTxt = '저장 이름: ' + downloadName(it);
    if (state.preset !== 'custom' && it.origSize <= PRESETS[state.preset].bytes) {
      noteTxt = '이미 ' + PRESETS[state.preset].label + ' 이하 ✓ (EXIF 제거용으로 다시 저장) · ' + noteTxt;
    }
    note.textContent = noteTxt;
  }

  function removeItem(it) {
    var idx = state.items.indexOf(it);
    if (idx === -1) return;
    state.items.splice(idx, 1);
    if (it.result && it.result.url) { try { URL.revokeObjectURL(it.result.url); } catch (e) {} }
    if (it.el && it.el.parentNode) it.el.parentNode.removeChild(it.el);
    state.runId++;                 // 진행 중이던 작업 취소
    if (!state.items.length) {
      resultSection.hidden = true;
      listEl.innerHTML = '';
    }
    scheduleProcess();
    updateSummary();
  }

  function clearAll() {
    state.runId++;
    clearTimeout(procTimer);
    state.items.forEach(function (it) {
      if (it.result && it.result.url) { try { URL.revokeObjectURL(it.result.url); } catch (e) {} }
    });
    state.items = [];
    listEl.innerHTML = '';
    resultSection.hidden = true;
    updateSummary();
    toast('사진을 모두 지웠습니다');
  }

  // ================================================================ 변환
  var procTimer = null;
  function scheduleProcess() {
    clearTimeout(procTimer);
    procTimer = setTimeout(runProcess, 160);
  }

  function runProcess() {
    var run = ++state.runId;
    var targets = state.items.filter(function (it) { return it.srcCanvas && it.status !== 'loading'; });
    targets.forEach(function (it) {
      if (it.status === 'error' && !it.srcCanvas) return;
      it.status = 'working';
      updateItemEl(it);
    });
    updateSummary();

    var chain = Promise.resolve();
    targets.forEach(function (it) {
      chain = chain.then(function () {
        if (run !== state.runId) return null;
        if (state.items.indexOf(it) === -1 || !it.srcCanvas) return null;
        return convertItem(it).then(function (res) {
          if (run !== state.runId) return;
          if (it.result && it.result.url) { try { URL.revokeObjectURL(it.result.url); } catch (e) {} }
          res.url = URL.createObjectURL(res.blob);
          it.result = res;
          it.status = 'done';
          it.error = '';
        }).catch(function (err) {
          if (run !== state.runId) return;
          console.warn('[image-resize] convert failed', err);
          it.status = 'error';
          it.error = err && err.message === 'webp-unsupported'
            ? '이 브라우저는 WebP 저장을 지원하지 않습니다 — JPG를 골라 주시기 바랍니다.'
            : '변환하지 못했습니다. 다른 사진이나 형식으로 시도하시기 바랍니다.';
        }).then(function () {
          if (run !== state.runId) return;
          updateItemEl(it);
          updateSummary();
        });
      });
    });
    chain.then(function () {
      if (run !== state.runId) return;
      targets.forEach(function (it) { updateItemEl(it); });
      updateSummary();
      tc('imgres_done', '이미지 변환 완료');
    });
  }

  function convertItem(it) {
    var src = it.srcCanvas;
    var fmt = FORMATS[state.format];
    var type = fmt.mime;

    if (state.preset === 'custom') {
      var q = clamp(parseInt(state.quality, 10) || 80, 10, 100) / 100;
      var maxW = state.maxWidth > 0 ? state.maxWidth : src.width;
      var w = Math.min(src.width, maxW);
      var c = drawResized(src, w, type === 'image/jpeg');
      return toBlobAsync(c, type, q).then(function (blob) {
        if (!blob) throw new Error('encode');
        if (type === 'image/webp' && blob.type !== 'image/webp') throw new Error('webp-unsupported');
        return { blob: blob, size: blob.size, w: c.width, h: c.height, type: blob.type || type, q: Math.round(q * 100), scale: c.width / src.width };
      });
    }

    var p = PRESETS[state.preset] || PRESETS.mb1;
    // 자동 맞춤: 목표 용량을 넘지 않으면서 원본보다 커지지도 않게
    var target = Math.min(p.bytes, it.origSize) || p.bytes;

    if (type === 'image/png') {
      return fitPng(src, target).then(function (r) {
        return { blob: r.blob, size: r.blob.size, w: r.canvas.width, h: r.canvas.height, type: 'image/png', q: null, scale: r.scale };
      });
    }
    return fitLossy(src, type, target).then(function (r) {
      if (type === 'image/webp' && r.blob && r.blob.type !== 'image/webp') throw new Error('webp-unsupported');
      return { blob: r.blob, size: r.blob.size, w: r.canvas.width, h: r.canvas.height, type: r.blob.type || type, q: r.q, scale: r.scale };
    });
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function drawResized(src, targetW, whiteBg) {
    var k = Math.min(1, targetW / src.width);
    var w = Math.max(1, Math.round(src.width * k));
    var h = Math.max(1, Math.round(src.height * k));
    var c = makeCanvas(w, h);
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (whiteBg) { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); }
    x.drawImage(src, 0, 0, w, h);
    return c;
  }

  function toBlobAsync(canvas, type, q) {
    return new Promise(function (resolve) {
      try {
        if (canvas.toBlob) {
          if (q != null && (type === 'image/jpeg' || type === 'image/webp')) {
            canvas.toBlob(function (b) { resolve(b); }, type, q);
          } else {
            canvas.toBlob(function (b) { resolve(b); }, type);
          }
        } else {
          var url = canvas.toDataURL(type, q == null ? undefined : q);
          resolve(dataURLToBlob(url));
        }
      } catch (e) { resolve(null); }
    });
  }
  function dataURLToBlob(url) {
    try {
      var parts = url.split(',');
      var mime = (parts[0].match(/:(.*?);/) || [null, 'application/octet-stream'])[1];
      var bin = atob(parts[1]);
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: mime });
    } catch (e) { return null; }
  }

  // 손실 압축(JPG·WebP) 자동 맞춤: 해상도를 유지한 채 화질을 이진 탐색 →
  // 최저 화질로도 넘으면 가로폭을 줄여가며 다시 맞춤.
  function fitLossy(src, type, target) {
    var white = type === 'image/jpeg';
    var startW = src.width;

    function tryScale(scale, round) {
      var w = Math.max(64, Math.round(startW * scale));
      var c = drawResized(src, w, white);
      return toBlobAsync(c, type, 0.2).then(function (loBlob) {
        if (!loBlob) throw new Error('encode');
        var last = { canvas: c, blob: loBlob, q: 20, scale: w / startW };
        if (loBlob.size > target) {
          if (round >= 6 || w <= 64) return last;
          var k = Math.sqrt(target / loBlob.size);
          var next = Math.max(0.02, Math.min(scale * 0.85, scale * k * 0.96));
          return tryScale(next, round + 1);
        }
        var lo = 0.2, hi = 0.95;
        var bestBlob = loBlob, bestQ = 0.2;
        var p = Promise.resolve();
        for (var i = 0; i < 7; i++) {
          p = p.then(function () {
            var mid = (lo + hi) / 2;
            return toBlobAsync(c, type, mid).then(function (b) {
              if (b && b.size <= target) { bestBlob = b; bestQ = mid; lo = mid; }
              else { hi = mid; }
            });
          });
        }
        return p.then(function () {
          return { canvas: c, blob: bestBlob, q: Math.round(bestQ * 100), scale: w / startW };
        });
      });
    }
    return tryScale(1, 0);
  }

  // PNG 자동 맞춤: PNG는 화질 조절이 없으므로 해상도를 이진 탐색으로 줄여 목표 용량에 맞춤.
  function fitPng(src, target) {
    var full = drawResized(src, src.width, false);
    return toBlobAsync(full, 'image/png', null).then(function (fb) {
      if (!fb) throw new Error('encode');
      if (fb.size <= target) return { canvas: full, blob: fb, scale: 1 };
      var est = Math.sqrt(target / fb.size) * 0.97;
      var lo = Math.max(0.02, est * 0.55);
      var hi = Math.min(1, est * 1.08);

      function search(l, h, best, depth) {
        if (depth >= 6) return Promise.resolve(best);
        var mid = (l + h) / 2;
        var w = Math.max(16, Math.round(src.width * mid));
        var c = drawResized(src, w, false);
        return toBlobAsync(c, 'image/png', null).then(function (b) {
          if (b && b.size <= target) return search(mid, h, { canvas: c, blob: b, scale: mid }, depth + 1);
          return search(l, mid, best, depth + 1);
        });
      }
      return search(lo, hi, null, 0).then(function (best) {
        if (best) return best;
        var c0 = drawResized(src, 16, false);
        return toBlobAsync(c0, 'image/png', null).then(function (b0) {
          return { canvas: c0, blob: b0, scale: 16 / src.width };
        });
      });
    });
  }

  // ================================================================ 요약 · 저장
  function updateSummary() {
    var items = state.items;
    var done = items.filter(function (it) { return it.status === 'done' && it.result; });
    var working = items.some(function (it) { return it.status === 'working' || it.status === 'loading'; });
    var errored = items.some(function (it) { return it.status === 'error'; });

    sumCount.textContent = items.length + '장';
    var o = 0, out = 0;
    done.forEach(function (it) { o += it.origSize; out += it.result.size; });
    sumOrig.textContent = fmtBytes(o);
    sumOut.textContent = fmtBytes(out);
    var pct = o > 0 ? Math.round((1 - out / o) * 100) : 0;
    if (pct >= 0) {
      sumCut.className = 'sum-cut';
      sumCut.textContent = pct + '% 절감';
    } else {
      sumCut.className = 'sum-cut is-up';
      sumCut.textContent = '+' + (-pct) + '% 커짐';
    }

    if (!items.length) {
      sumStatus.textContent = '';
    } else if (working) {
      sumStatus.textContent = '압축 중… (' + done.length + '/' + items.length + '장 완료)';
    } else if (errored) {
      sumStatus.textContent = '일부 사진을 변환하지 못했습니다 — 목록의 안내를 확인하시기 바랍니다.';
    } else {
      sumStatus.textContent = '✅ ' + done.length + '장 모두 준비됐습니다 — 개별 저장하거나 전체 저장을 누르시기 바랍니다.';
    }

    dlAllBtn.disabled = done.length === 0;
    dlAllBtn.textContent = '⬇ 전체 저장' + (done.length > 1 ? ' (' + done.length + '장)' : '');
  }

  function triggerDownload(url, filename) {
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 400);
  }

  function downloadItem(it) {
    if (!it || it.status !== 'done' || !it.result || !it.result.url) return;
    triggerDownload(it.result.url, downloadName(it));
    tc('imgres_save', '이미지 저장');
    toast(fmtBytes(it.result.size) + ' · ' + fmtMime(it.result.type) + ' 저장을 시작했습니다');
  }

  function downloadAll() {
    var done = state.items.filter(function (it) { return it.status === 'done' && it.result && it.result.url; });
    if (!done.length) return;
    done.forEach(function (it, i) {
      setTimeout(function () { triggerDownload(it.result.url, downloadName(it)); }, i * 220);
    });
    tc('imgres_save_all', '이미지 전체 저장');
    toast(done.length + '장 저장을 시작했습니다' + (done.length > 1 ? ' — 브라우저가 여러 파일 다운로드를 물으면 ‘허용’을 눌러 주시기 바랍니다' : ''));
  }

  // ================================================================ 설정 UI
  function updateSettingSummary() {
    var presetTxt;
    if (state.preset === 'custom') {
      presetTxt = '직접 조절 · 화질 ' + state.quality + '%' + (state.maxWidth > 0 ? ' · 가로 ' + state.maxWidth + 'px' : ' · 가로 원본');
    } else {
      presetTxt = PRESETS[state.preset].label + ' 이하 자동 맞춤';
    }
    var fmt = FORMATS[state.format];
    settingSummary.innerHTML = '현재 설정: <b>' + presetTxt + '</b> · <b>' + fmt.name + '</b>';
  }

  function updateFmtNote() {
    if (state.format === 'png') {
      fmtNote.innerHTML = '💡 PNG는 <b>투명 배경을 그대로 유지</b>합니다. 사진은 PNG가 JPG보다 3~10배 커서, 목표 용량을 맞추려면 해상도가 많이 줄 수 있습니다 — 같은 용량이면 JPG·WebP가 훨씬 화질이 좋습니다.';
    } else if (state.format === 'webp') {
      fmtNote.innerHTML = '💡 WebP는 <b>투명 배경을 유지</b>하면서 JPG보다 20~30% 더 작습니다. 요즘 브라우저는 모두 열지만, 아주 오래된 문서 프로그램(한글 2010 등)은 못 열 수 있습니다.';
    } else {
      fmtNote.innerHTML = '💡 JPG는 사진에 가장 작고 어디서나 열립니다. 투명 배경(로고·도장)은 PNG나 WebP를 고르시기 바랍니다 — JPG는 투명한 부분이 흰색으로 채워집니다.';
    }
  }

  function setPreset(preset) {
    state.preset = preset;
    $$('#preset-group .preset-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-preset') === preset));
    });
    customBox.hidden = preset !== 'custom';
    updateSettingSummary();
    scheduleProcess();
  }
  function setFormat(fmtKey) {
    if (fmtKey === 'webp' && !canWebp) { toast('이 브라우저는 WebP 저장을 지원하지 않습니다 — JPG를 골라 주시기 바랍니다'); return; }
    state.format = fmtKey;
    $$('#format-group .fmt-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-format') === fmtKey));
    });
    updateFmtNote();
    updateSettingSummary();
    scheduleProcess();
  }
  function setWidth(v) {
    v = parseInt(v, 10);
    if (!v || v < 0) v = 0;
    if (v > MAX_SIDE) v = MAX_SIDE;
    if (v > 0 && v < 100) v = 100;
    state.maxWidth = v;
    if (v > 0) widthInput.value = String(v); else widthInput.value = '';
    $$('#width-chips .chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(parseInt(c.getAttribute('data-width'), 10) === v));
    });
    updateSettingSummary();
    scheduleProcess();
  }

  // ================================================================ 이벤트 연결
  dropzone.addEventListener('click', function () { fileInput.click(); });
  dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    addFiles(fileInput.files);
    fileInput.value = '';
  });

  // 페이지 어디에 놓아도 업로드 + 드롭존 강조
  function hasFiles(e) {
    var dt = e.dataTransfer;
    if (!dt) return false;
    var types = dt.types || [];
    for (var i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
    return false;
  }
  var dragDepth = 0;
  document.addEventListener('dragenter', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    dropzone.classList.add('is-over');
  });
  document.addEventListener('dragover', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
  });
  document.addEventListener('dragleave', function (e) {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropzone.classList.remove('is-over');
  });
  document.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropzone.classList.remove('is-over');
    addFiles(e.dataTransfer.files);
  });

  // Ctrl+V 붙여넣기 (스크린샷 포함)
  document.addEventListener('paste', function (e) {
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    var cd = e.clipboardData;
    if (!cd || !cd.items) return;
    var files = [];
    for (var i = 0; i < cd.items.length; i++) {
      var item = cd.items[i];
      if (item.kind === 'file') {
        var f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) {
      e.preventDefault();
      addFiles(files);
      toast('붙여넣은 이미지를 추가했습니다');
    }
  });

  $$('#preset-group .preset-btn').forEach(function (b) {
    b.addEventListener('click', function () { setPreset(b.getAttribute('data-preset')); });
  });
  $$('#format-group .fmt-btn').forEach(function (b) {
    if (b.getAttribute('data-format') === 'webp' && !canWebp) b.disabled = true;
    b.addEventListener('click', function () { setFormat(b.getAttribute('data-format')); });
  });
  qualityRange.addEventListener('input', function () {
    state.quality = clamp(parseInt(qualityRange.value, 10) || 80, 10, 100);
    qualityOut.textContent = state.quality + '%';
    updateSettingSummary();
    scheduleProcess();
  });
  widthInput.addEventListener('input', function () { setWidth(widthInput.value); });
  widthInput.addEventListener('blur', function () {
    if (widthInput.value === '' || parseInt(widthInput.value, 10) === 0) setWidth(0);
  });
  widthChips.addEventListener('click', function (e) {
    var c = e.target && e.target.closest ? e.target.closest('.chip') : null;
    if (!c) return;
    setWidth(c.getAttribute('data-width'));
  });
  dlAllBtn.addEventListener('click', downloadAll);
  clearAllBtn.addEventListener('click', clearAll);

  // 초기화
  updateFmtNote();
  updateSettingSummary();
  updateSummary();
})();
