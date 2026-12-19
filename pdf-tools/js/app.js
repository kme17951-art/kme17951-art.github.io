/* ==========================================================================
   📄 PDF 합치기·나누기·페이지 추출 — 번제로 (번거로움 ZERO)
   100% 브라우저 로컬 처리 (파일 서버 전송 0)
   pdf-lib (PDF 조작) · PDF.js (미리보기·이미지 변환) · fflate (ZIP)
   ========================================================================== */
(function () {
  'use strict';

  var PDFLib = window.PDFLib;
  var fflate = window.fflate;
  var pdfjsLib = window.pdfjsLib;
  if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js';
  }

  /* ------------------------------------------------------------------ *
   * 공용 도우미
   * ------------------------------------------------------------------ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2400);
  }

  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0).replace(/\.0$/, '') + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  function padNum(n, width) {
    var s = String(n);
    while (s.length < width) s = '0' + s;
    return s;
  }

  function sanitizeName(s, fallback) {
    var t = String(s == null ? '' : s)
      .replace(/\.(pdf|zip|jpe?g|png)$/i, '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) t = fallback || '결과';
    return t.slice(0, 60);
  }

  function baseName(name) {
    var t = String(name || '').replace(/\.[^.]+$/, '').replace(/\s+/g, ' ').trim();
    return t || '문서';
  }

  function todayStr() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* 종이 크기 라벨 (pt → mm, 1pt = 25.4/72mm) */
  function paperInfo(w, h) {
    var mmW = Math.round(w * 25.4 / 72), mmH = Math.round(h * 25.4 / 72);
    var a = Math.min(w, h), b = Math.max(w, h);
    function near(x, y) { return Math.abs(x - y) <= 4; }
    var name = '';
    if (near(a, 595) && near(b, 842)) name = 'A4';
    else if (near(a, 842) && near(b, 1191)) name = 'A3';
    else if (near(a, 420) && near(b, 595)) name = 'A5';
    else if (near(a, 499) && near(b, 709)) name = 'B5';
    else if (near(a, 516) && near(b, 729)) name = 'B5(JIS)';
    else if (near(a, 612) && near(b, 792)) name = 'Letter';
    else if (near(a, 612) && near(b, 1008)) name = 'Legal';
    var orient = (w > h + 1) ? '가로' : ((h > w + 1) ? '세로' : '정사각');
    var short = name ? (name + ' ' + orient) : (mmW + '×' + mmH + 'mm');
    var full = (name ? name + ' ' + orient + ' · ' : '') + mmW + '×' + mmH + 'mm';
    return { short: short, full: full, key: name + '|' + orient + '|' + mmW + 'x' + mmH };
  }

  function paperSummary(sizes) {
    if (!sizes || !sizes.length) return { short: '—', full: '—' };
    var seen = {}, list = [];
    for (var i = 0; i < sizes.length; i++) {
      var p = paperInfo(sizes[i].w, sizes[i].h);
      if (!seen[p.key]) { seen[p.key] = true; list.push(p); }
    }
    if (list.length === 1) return { short: list[0].short, full: list[0].full };
    return { short: list[0].short + ' 외 ' + (list.length - 1) + '가지', full: list.map(function (x) { return x.full; }).join(' / ') };
  }

  /* 페이지 번호 문자열 파서: "1-3, 5, 8-10" → {ok, pages:[1,2,3,5,8,9,10]} (입력 순서 유지·중복 제거) */
  function parsePageRange(text, total) {
    var s = String(text == null ? '' : text);
    s = s.replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); })
      .replace(/[~～〜–—−]/g, '-')
      .replace(/[、，;；|]/g, ',');
    s = s.trim();
    if (!s) return { ok: false, error: '페이지 번호를 입력하시기 바랍니다. 예: 1-3, 5, 8-10' };
    var parts = s.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 0; });
    if (!parts.length) return { ok: false, error: '페이지 번호를 입력하시기 바랍니다. 예: 1-3, 5, 8-10' };
    var out = [], seen = {};
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var m = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(part);
      if (!m) return { ok: false, error: '“' + part + '” 형식이 올바르지 않습니다. 예: 1-3, 5, 8-10' };
      var a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
      if (a > b) return { ok: false, error: '“' + part + '”는 시작 번호가 끝 번호보다 큽니다. 예: 3-1 대신 1-3' };
      if (a < 1 || b > total) return { ok: false, error: '페이지 번호는 1~' + total + ' 사이여야 합니다. (“' + part + '”)' };
      for (var k = a; k <= b; k++) { if (!seen[k]) { seen[k] = true; out.push(k); } }
    }
    return { ok: true, pages: out };
  }

  /* [1,2,3,5,8,9,10] → "1-3, 5, 8-10" */
  function compactRange(nums) {
    if (!nums || !nums.length) return '';
    var a = nums.slice().sort(function (x, y) { return x - y; });
    var out = [], start = a[0], prev = a[0];
    for (var i = 1; i <= a.length; i++) {
      var cur = a[i];
      if (i < a.length && cur === prev + 1) { prev = cur; continue; }
      if (i < a.length && cur === prev) continue;
      out.push(start === prev ? String(start) : (start + '-' + prev));
      start = prev = cur;
    }
    return out.join(', ');
  }

  function allPagesArr(n) { var a = []; for (var i = 1; i <= n; i++) a.push(i); return a; }

  async function readFileBytes(file) {
    var buf = await file.arrayBuffer();
    return new Uint8Array(buf);
  }

  /* pdf-lib으로 페이지 수·크기 확인. 암호화 PDF 구분 */
  async function inspectPdf(bytes) {
    try {
      var doc = await PDFLib.PDFDocument.load(bytes.slice(), { updateMetadata: false });
      var pages = doc.getPages();
      if (!pages.length) return { ok: false, error: '페이지가 없는 빈 PDF입니다.' };
      var sizes = pages.map(function (p) { var s = p.getSize(); return { w: s.width, h: s.height }; });
      return { ok: true, pageCount: pages.length, sizes: sizes };
    } catch (err) {
      var name = err && err.name ? String(err.name) : '';
      var msg = err && err.message ? String(err.message) : '';
      if (/encrypt/i.test(name) || /encrypt|password/i.test(msg)) {
        return { ok: false, error: '비밀번호(암호화)가 걸린 PDF는 열 수 없습니다. 비밀번호를 푼 뒤 다시 올려 주시기 바랍니다.' };
      }
      return { ok: false, error: 'PDF를 읽지 못했습니다. 파일이 손상되었거나 PDF가 아닐 수 있습니다.' };
    }
  }

  function makePdfjsDoc(bytes) {
    return pdfjsLib.getDocument({ data: bytes.slice(), useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;
  }

  /* PDF 페이지를 canvas로 렌더링 (rotation: 페이지에 추가로 더할 각도) */
  async function renderPageCanvas(pdfjsDoc, pageNum, opts) {
    opts = opts || {};
    var page = await pdfjsDoc.getPage(pageNum);
    var baseRot = ((page.rotate || 0) % 360 + 360) % 360;
    var extra = ((opts.rotation || 0) % 360 + 360) % 360;
    var totalRot = (baseRot + extra) % 360;
    var vp1 = page.getViewport({ scale: 1, rotation: totalRot });
    var scale = opts.scale;
    if (!scale) {
      var dpr = opts.dpr || 1;
      if (opts.maxWidth) scale = (opts.maxWidth * dpr) / vp1.width;
      else scale = 1;
      if (opts.maxHeight) scale = Math.min(scale, (opts.maxHeight * dpr) / vp1.height);
    }
    var viewport = page.getViewport({ scale: scale, rotation: totalRot });
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    return canvas;
  }

  function showError(el, msg) {
    if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }

  function resetResult(container) {
    if (!container) return;
    if (container._blobUrl) {
      try { URL.revokeObjectURL(container._blobUrl); } catch (e) {}
      container._blobUrl = null;
    }
    container.hidden = true;
    container.innerHTML = '';
  }

  /* 결과 카드 표시 (다운로드 링크 포함) */
  function showResult(container, o) {
    if (!container) return;
    if (container._blobUrl) { try { URL.revokeObjectURL(container._blobUrl); } catch (e) {} }
    var blob = new Blob([o.bytes], { type: o.mime });
    var url = URL.createObjectURL(blob);
    container._blobUrl = url;
    var html = '';
    html += '<div class="result-top">';
    html += '<span class="res-badge' + (o.zip ? ' is-zip' : '') + '">' + (o.zip ? '🗜️ ZIP 완성' : '✅ 완성') + '</span>';
    html += '<span class="res-badge">' + esc(o.badge || 'PDF') + '</span>';
    html += '</div>';
    html += '<span class="res-name">' + esc(o.filename) + '</span>';
    html += '<span class="res-meta">' + esc(o.meta || '') + '</span>';
    if (o.list && o.list.length) {
      html += '<ul class="res-list">';
      for (var i = 0; i < o.list.length; i++) html += '<li>' + esc(o.list[i]) + '</li>';
      html += '</ul>';
    }
    html += '<div class="result-actions">';
    html += '<a class="btn primary" id="' + esc(o.dlId) + '" href="' + url + '" download="' + esc(o.filename) + '" data-gc="' + esc(o.gc || 'pdf_download') + '" data-gc-title="' + esc('PDF 결과 다운로드 → ' + (o.badge || 'PDF')) + '">⬇️ 다운로드</a>';
    html += '</div>';
    html += '<p class="res-note">' + esc(o.note || '') + '</p>';
    container.className = 'result is-ok' + (o.zip ? ' is-zip' : '');
    container.innerHTML = html;
    container.hidden = false;
    try { container.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  /* 드롭존 연결 */
  function wireDropzone(zone, input, onFiles) {
    if (!zone || !input) return;
    zone.addEventListener('click', function () { input.click(); });
    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) {
        e.preventDefault(); e.stopPropagation();
        zone.classList.add('is-drag');
      });
    });
    zone.addEventListener('dragleave', function () { zone.classList.remove('is-drag'); });
    zone.addEventListener('drop', function (e) {
      e.preventDefault(); e.stopPropagation();
      zone.classList.remove('is-drag');
      var files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) onFiles(files);
    });
    input.addEventListener('change', function () {
      var files = input.files;
      if (files && files.length) onFiles(files);
      input.value = '';
    });
  }

  /* 페이지 밖으로 파일을 떨어뜨렸을 때 브라우저가 파일을 여는 것 방지 */
  ['dragover', 'drop'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (e.target && e.target.closest && e.target.closest('.dropzone')) return;
      e.preventDefault();
    });
  });

  /* ------------------------------------------------------------------ *
   * 탭 전환
   * ------------------------------------------------------------------ */
  var TABS = ['merge', 'split', 'img'];
  function activateTab(name) {
    if (TABS.indexOf(name) < 0) name = 'merge';
    $$('.mode-tab').forEach(function (tab) {
      var on = tab.getAttribute('data-tab') === name;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    TABS.forEach(function (t) {
      var p = $('#panel-' + t);
      if (p) p.hidden = (t !== name);
    });
    try { history.replaceState(null, '', '#' + name); } catch (e) {}
  }
  $$('.mode-tab').forEach(function (tab) {
    tab.addEventListener('click', function () { activateTab(tab.getAttribute('data-tab')); });
    tab.addEventListener('keydown', function (e) {
      var keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
      if (keys.indexOf(e.key) < 0) return;
      e.preventDefault();
      var tabs = $$('.mode-tab');
      var idx = tabs.indexOf(tab);
      var ni = idx;
      if (e.key === 'ArrowRight') ni = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') ni = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') ni = 0;
      else if (e.key === 'End') ni = tabs.length - 1;
      tabs[ni].focus();
      activateTab(tabs[ni].getAttribute('data-tab'));
    });
  });

  /* ================================================================== *
   * 1) 🔗 PDF 합치기
   * ================================================================== */
  var merge = { items: [], nextId: 1, loading: 0, dragId: null, busy: false, nameTouched: false };

  function mergeShowError(msg) { showError($('#m-error'), msg); }

  function mergeUpdate() {
    var n = merge.items.length;
    var totalPages = 0, totalBytes = 0;
    merge.items.forEach(function (it) { totalPages += it.pageCount; totalBytes += it.size; });
    var empty = $('#m-empty');
    if (empty) empty.hidden = n > 0 || merge.loading > 0;
    var step2 = $('#m-step2');
    if (step2) step2.hidden = n === 0;
    var sum = $('#m-summary');
    if (sum) {
      if (!n) sum.textContent = '—';
      else sum.textContent = n + '개 파일 · 총 ' + totalPages + '페이지 · ' + fmtBytes(totalBytes);
    }
    var hint = $('#m-hint');
    if (hint) {
      if (!n) hint.textContent = '';
      else hint.textContent = '총 ' + totalPages + '페이지를 1개 PDF로 묶습니다. 결과 파일 이름을 확인한 뒤 [하나로 합치기]를 누르시기 바랍니다.';
    }
    var go = $('#m-go');
    if (go) go.disabled = n === 0 || merge.busy;
    var nameInput = $('#m-name');
    if (nameInput && !merge.nameTouched && n > 0) {
      nameInput.value = '합친PDF_' + todayStr();
    }
  }

  function mergeRenderList() {
    var list = $('#m-list');
    if (!list) return;
    var html = '';
    merge.items.forEach(function (it, i) {
      var pl = paperSummary(it.sizes);
      var meta = it.pageCount + '페이지 · ' + fmtBytes(it.size) + ' · ' + pl.short;
      html += '<div class="file-row" data-id="' + it.id + '" draggable="true">';
      html += '<span class="fr-handle" aria-hidden="true" title="끌어서 순서 바꾸기">⋮⋮</span>';
      html += '<span class="fr-num" aria-hidden="true">' + (i + 1) + '</span>';
      html += '<span class="fr-thumb" aria-hidden="true"><span class="fr-noimg">📄</span></span>';
      html += '<span class="fr-body"><b class="fr-name" title="' + esc(it.name) + '">' + esc(it.name) + '</b><span class="fr-meta" title="' + esc(meta) + '">' + esc(meta) + '</span></span>';
      html += '<span class="fr-ctrl">';
      html += '<button type="button" class="icon-btn" data-act="up" data-id="' + it.id + '" aria-label="' + (i + 1) + '번 파일 위로 이동" title="위로"' + (i === 0 ? ' disabled' : '') + '>↑</button>';
      html += '<button type="button" class="icon-btn" data-act="down" data-id="' + it.id + '" aria-label="' + (i + 1) + '번 파일 아래로 이동" title="아래로"' + (i === merge.items.length - 1 ? ' disabled' : '') + '>↓</button>';
      html += '<button type="button" class="icon-btn is-del" data-act="del" data-id="' + it.id + '" aria-label="' + (i + 1) + '번 파일 빼기" title="빼기">✕</button>';
      html += '</span></div>';
    });
    list.innerHTML = html;
    mergeUpdate();
  }

  async function mergePaintThumb(it) {
    if (it.thumbDone) return;
    it.thumbDone = true;
    var wrap = $('#m-list .file-row[data-id="' + it.id + '"] .fr-thumb');
    if (!wrap) return;
    try {
      if (!it.pdfjs) it.pdfjs = await makePdfjsDoc(it.bytes);
      var c = await renderPageCanvas(it.pdfjs, 1, { maxWidth: 72, dpr: 2 });
      wrap.innerHTML = '';
      c.style.width = '100%';
      c.style.height = '100%';
      c.style.objectFit = 'contain';
      wrap.appendChild(c);
    } catch (e) { /* 썸네일 실패해도 목록은 그대로 */ }
  }

  function mergePaintThumbs() {
    merge.items.forEach(function (it) { mergePaintThumb(it); });
  }

  function mergeMoveBy(id, dir) {
    var idx = merge.items.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    var to = idx + dir;
    if (to < 0 || to >= merge.items.length) return;
    var tmp = merge.items[idx];
    merge.items[idx] = merge.items[to];
    merge.items[to] = tmp;
    mergeRenderList();
    mergePaintThumbs();
  }

  function mergeMoveTo(dragId, targetId, after) {
    var from = merge.items.findIndex(function (x) { return x.id === dragId; });
    if (from < 0) return;
    var item = merge.items.splice(from, 1)[0];
    var to = merge.items.findIndex(function (x) { return x.id === targetId; });
    if (to < 0) { merge.items.splice(from, 0, item); return; }
    if (after) to += 1;
    merge.items.splice(to, 0, item);
    mergeRenderList();
    mergePaintThumbs();
  }

  function mergeRemove(id) {
    var idx = merge.items.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    var it = merge.items[idx];
    if (it.pdfjs) { try { it.pdfjs.destroy(); } catch (e) {} }
    merge.items.splice(idx, 1);
    mergeRenderList();
    mergePaintThumbs();
  }

  async function mergeAddFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var errs = [];
    merge.loading++;
    mergeShowError('');
    mergeUpdate();
    var empty = $('#m-empty');
    if (empty) { empty.hidden = false; empty.textContent = 'PDF를 확인하는 중…'; }

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (file.size === 0) { errs.push(file.name + ' — 빈 파일입니다.'); continue; }
      var isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
      if (!isPdf) { errs.push(file.name + ' — PDF 파일만 올릴 수 있습니다. (이미지 → PDF는 🖼️ 이미지 탭)'); continue; }
      var bytes;
      try { bytes = await readFileBytes(file); } catch (e) { errs.push(file.name + ' — 파일을 읽지 못했습니다.'); continue; }
      var info = await inspectPdf(bytes);
      if (!info.ok) { errs.push(file.name + ' — ' + info.error); continue; }
      merge.items.push({
        id: merge.nextId++, name: file.name, size: file.size, bytes: bytes,
        pageCount: info.pageCount, sizes: info.sizes, pdfjs: null, thumbDone: false
      });
    }
    merge.loading--;
    if (empty) empty.textContent = '아직 올린 PDF가 없습니다. 파일을 올리면 페이지 수·용량·종이 크기가 여기에 표시됩니다.';
    if (errs.length) mergeShowError(errs.join('\n'));
    mergeRenderList();
    mergePaintThumbs();
    if (files.length && merge.items.length && !errs.length) toast('📄 PDF ' + merge.items.length + '개를 읽었습니다');
  }

  async function mergeRun() {
    if (merge.busy) return;
    if (!merge.items.length) { mergeShowError('합칠 PDF를 먼저 올려 주시기 바랍니다.'); return; }
    var btn = $('#m-go');
    var orig = btn.textContent;
    merge.busy = true;
    btn.classList.add('is-busy');
    btn.textContent = '⏳ 합치는 중…';
    mergeShowError('');
    try {
      var out = await PDFLib.PDFDocument.create();
      var total = 0;
      for (var i = 0; i < merge.items.length; i++) {
        var it = merge.items[i];
        var src = await PDFLib.PDFDocument.load(it.bytes.slice(), { updateMetadata: false });
        var copied = await out.copyPages(src, src.getPageIndices());
        for (var j = 0; j < copied.length; j++) out.addPage(copied[j]);
        total += copied.length;
      }
      var fname = sanitizeName($('#m-name').value, '합친PDF') + '.pdf';
      out.setTitle(fname.replace(/\.pdf$/i, ''));
      out.setProducer('번제로 PDF 도구 (브라우저 로컬)');
      out.setCreator('번제로 — 번거로움 ZERO');
      out.setCreationDate(new Date());
      out.setModificationDate(new Date());
      var bytes = await out.save();
      showResult($('#m-result'), {
        dlId: 'm-dl', gc: 'pdf_merge_download', filename: fname, mime: 'application/pdf',
        bytes: bytes, badge: 'PDF',
        meta: total + '페이지 · ' + fmtBytes(bytes.length) + ' · 파일 ' + merge.items.length + '개 합침',
        list: merge.items.map(function (x, k) { return (k + 1) + '. ' + x.name + ' (' + x.pageCount + '페이지)'; }),
        note: '다운로드 버튼을 누르면 브라우저 다운로드 폴더에 저장됩니다. 원본 PDF는 그대로 남아 있습니다.'
      });
      toast('✅ ' + fname + ' 완성!');
    } catch (err) {
      mergeShowError('합치지 못했습니다: ' + (err && err.message ? err.message : '알 수 없는 오류'));
    } finally {
      merge.busy = false;
      btn.classList.remove('is-busy');
      btn.textContent = orig;
      mergeUpdate();
    }
  }

  wireDropzone($('#mz'), $('#m-file'), mergeAddFiles);
  (function wireMergeList() {
    var list = $('#m-list');
    if (!list) return;
    list.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!b) return;
      var id = parseInt(b.getAttribute('data-id'), 10);
      var act = b.getAttribute('data-act');
      if (act === 'up') mergeMoveBy(id, -1);
      else if (act === 'down') mergeMoveBy(id, 1);
      else if (act === 'del') mergeRemove(id);
    });
    list.addEventListener('dragstart', function (e) {
      var row = e.target.closest ? e.target.closest('.file-row') : null;
      if (!row) return;
      merge.dragId = parseInt(row.getAttribute('data-id'), 10);
      row.classList.add('is-drag-src');
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(merge.dragId)); } catch (x) {}
    });
    list.addEventListener('dragend', function () {
      merge.dragId = null;
      $$('.file-row', list).forEach(function (r) { r.classList.remove('is-drag-src', 'is-drag-over'); });
    });
    list.addEventListener('dragover', function (e) {
      if (merge.dragId == null) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (x) {}
      var row = e.target.closest ? e.target.closest('.file-row') : null;
      $$('.file-row', list).forEach(function (r) { if (r !== row) r.classList.remove('is-drag-over'); });
      if (row) row.classList.add('is-drag-over');
    });
    list.addEventListener('drop', function (e) {
      if (merge.dragId == null) return;
      e.preventDefault();
      var row = e.target.closest ? e.target.closest('.file-row') : null;
      $$('.file-row', list).forEach(function (r) { r.classList.remove('is-drag-src', 'is-drag-over'); });
      var dragId = merge.dragId;
      merge.dragId = null;
      if (!row) return;
      var targetId = parseInt(row.getAttribute('data-id'), 10);
      if (targetId === dragId) return;
      var rect = row.getBoundingClientRect();
      mergeMoveTo(dragId, targetId, e.clientY > rect.top + rect.height / 2);
    });
  })();
  (function wireMergeName() {
    var nameInput = $('#m-name');
    if (nameInput) nameInput.addEventListener('input', function () { merge.nameTouched = true; });
    var go = $('#m-go');
    if (go) go.addEventListener('click', mergeRun);
  })();

  /* ================================================================== *
   * 2) ✂️ PDF 나누기·페이지 추출
   * ================================================================== */
  var SPLIT_CHUNK = 24;
  var split = {
    name: '', size: 0, bytes: null, pageCount: 0, sizes: [], pdfjs: null,
    sel: [], selSet: {}, rot: {}, mode: 'extract',
    rendered: 0, renderToken: 0, nameTouched: false, busy: false
  };

  function splitShowError(msg) { showError($('#s-error'), msg); }

  function splitSetDefaultName() {
    if (split.nameTouched) return;
    var el = $('#s-name');
    if (!el || !split.name) return;
    var base = baseName(split.name);
    var suffix = { extract: '_추출', delete: '_삭제본', single: '_낱장', rotate: '_회전본' }[split.mode] || '_추출';
    el.value = base + suffix;
  }

  function splitSelApply(sel, rewriteRange) {
    split.sel = sel.slice();
    split.selSet = {};
    for (var i = 0; i < sel.length; i++) split.selSet[sel[i]] = true;
    if (rewriteRange) {
      var r = $('#s-range');
      if (r) r.value = compactRange(split.sel);
    }
    splitSyncCards();
    splitValidate();
  }

  function splitSyncCards() {
    $$('#s-grid .pg-card').forEach(function (card) {
      var pg = parseInt(card.getAttribute('data-pg'), 10);
      var on = !!split.selSet[pg];
      card.classList.toggle('is-sel', on);
      var cb = card.querySelector('input[type="checkbox"]');
      if (cb) cb.checked = on;
    });
  }

  /* range 입력값 파싱 → 선택 상태 반영. ok 여부 반환 */
  function splitApplyRangeFromInput() {
    var input = $('#s-range');
    var parsed = parsePageRange(input ? input.value : '', split.pageCount);
    var info = $('#s-range-info');
    if (!parsed.ok) {
      if (info) { info.className = 'hint-line is-bad'; info.textContent = '❌ ' + parsed.error; }
      splitValidate(parsed);
      return parsed;
    }
    split.sel = parsed.pages.slice();
    split.selSet = {};
    for (var i = 0; i < parsed.pages.length; i++) split.selSet[parsed.pages[i]] = true;
    splitSyncCards();
    if (info) {
      info.className = 'hint-line is-ok';
      info.textContent = '✔ ' + parsed.pages.length + '페이지 선택됨 — ' + compactRange(parsed.pages);
    }
    splitValidate(parsed);
    return parsed;
  }

  function splitValidate(parsedMaybe) {
    var info = $('#s-range-info');
    var parsed = parsedMaybe || parsePageRange($('#s-range') ? $('#s-range').value : '', split.pageCount);
    if (!parsed.ok && info) {
      info.className = 'hint-line is-bad';
      info.textContent = '❌ ' + parsed.error;
    } else if (parsed.ok && info) {
      info.className = 'hint-line is-ok';
      info.textContent = '✔ ' + parsed.pages.length + '페이지 선택됨 — ' + compactRange(parsed.pages);
    }
    var selCount = split.sel.length;
    var countEl = $('#s-sel-count');
    if (countEl) countEl.textContent = '선택 ' + selCount + ' / 전체 ' + split.pageCount + '페이지';

    var mode = split.mode;
    var rotCount = 0;
    Object.keys(split.rot).forEach(function (k) { if (split.rot[k]) rotCount++; });
    var hint = $('#s-hint');
    var note = $('#s-mode-note');
    var go = $('#s-go');
    var extHint = $('#s-ext-hint');
    var ok = true, hintText = '', hintCls = 'hint-line', btnLabel = '✂️ 만들기', modeNote = '';

    if (mode === 'extract') {
      modeNote = '선택한 페이지 ' + selCount + '장을 입력한 순서대로 하나의 PDF로 만듭니다.';
      if (!parsed.ok) { ok = false; hintText = parsed.error; hintCls = 'hint-line is-bad'; }
      else if (selCount === 0) { ok = false; hintText = '뽑을 페이지를 하나 이상 선택하시기 바랍니다.'; hintCls = 'hint-line is-bad'; }
      else hintText = selCount + '페이지를 하나의 PDF로 뽑습니다: ' + compactRange(split.sel);
      btnLabel = '✂️ 선택 페이지 추출하기';
    } else if (mode === 'delete') {
      var remain = split.pageCount - selCount;
      modeNote = '선택한 페이지 ' + selCount + '장을 빼고 나머지 ' + Math.max(0, remain) + '장만 하나의 PDF로 만듭니다.';
      if (!parsed.ok) { ok = false; hintText = parsed.error; hintCls = 'hint-line is-bad'; }
      else if (remain <= 0) { ok = false; hintText = '모든 페이지가 선택되어 삭제하면 남는 페이지가 없습니다. 선택을 줄여 주시기 바랍니다.'; hintCls = 'hint-line is-bad'; }
      else hintText = '선택한 ' + selCount + '페이지를 빼고 ' + remain + '페이지를 저장합니다.';
      btnLabel = '🗑️ 선택 페이지 삭제한 PDF 만들기';
    } else if (mode === 'single') {
      modeNote = '전체 ' + split.pageCount + '페이지를 1페이지짜리 PDF ' + split.pageCount + '개로 나눠 ZIP 하나로 묶습니다. 선택은 쓰지 않습니다.';
      hintText = '모든 페이지를 낱장 PDF로 분리해 ZIP으로 만듭니다. (페이지 회전도 반영)';
      btnLabel = '📄 낱장 PDF ZIP으로 만들기';
      ok = split.pageCount > 0;
    } else if (mode === 'rotate') {
      modeNote = '페이지 회전(' + rotCount + '페이지 변경됨)만 반영해 전체 ' + split.pageCount + '페이지를 하나의 PDF로 저장합니다.';
      if (!rotCount) { ok = false; hintText = '회전을 바꾼 페이지가 없습니다. 페이지 카드의 ↺ ↻ 버튼으로 회전하시기 바랍니다.'; hintCls = 'hint-line is-warn'; }
      else hintText = rotCount + '페이지의 회전을 반영해 저장합니다.';
      btnLabel = '🔄 회전 적용해 저장하기';
    }

    if (note) note.textContent = modeNote;
    if (hint) { hint.className = hintCls; hint.textContent = hintText; }
    if (extHint) extHint.textContent = (mode === 'single') ? '.zip 으로 저장됩니다' : '.pdf 는 자동으로 붙습니다';
    if (go) { go.disabled = !ok || split.busy; if (!split.busy) go.textContent = btnLabel; }
    return { ok: ok, parsed: parsed, parsedOk: parsed.ok };
  }

  function splitCardHTML(p) {
    var deg = split.rot[p] || 0;
    var on = !!split.selSet[p];
    var html = '';
    html += '<div class="pg-card' + (on ? ' is-sel' : '') + '" data-pg="' + p + '">';
    html += '<div class="pg-top">';
    html += '<label class="pg-check"><input type="checkbox" data-pg="' + p + '"' + (on ? ' checked' : '') + ' aria-label="' + p + '페이지 선택"><span class="pg-num">' + p + '</span></label>';
    html += '<span class="pg-deg" data-deg="' + p + '">' + (deg ? deg + '°' : '') + '</span>';
    html += '</div>';
    html += '<button type="button" class="pg-thumb" data-zoom="' + p + '" aria-label="' + p + '페이지 크게 보기"><span class="pg-loading">불러오는 중…</span></button>';
    html += '<div class="pg-ctrl">';
    html += '<button type="button" class="pg-rot" data-rot="-1" data-pg="' + p + '" aria-label="' + p + '페이지 왼쪽으로 90도 회전" title="왼쪽 90°">↺</button>';
    html += '<button type="button" class="pg-rot" data-rot="1" data-pg="' + p + '" aria-label="' + p + '페이지 오른쪽으로 90도 회전" title="오른쪽 90°">↻</button>';
    html += '</div></div>';
    return html;
  }

  function splitEnsureCards(upto) {
    var grid = $('#s-grid');
    if (!grid) return;
    var have = $$('.pg-card', grid).length;
    if (upto <= have) return;
    var html = '';
    for (var p = have + 1; p <= upto; p++) html += splitCardHTML(p);
    grid.insertAdjacentHTML('beforeend', html);
  }

  async function splitPaintThumb(pageNum, token) {
    var card = $('#s-grid .pg-card[data-pg="' + pageNum + '"]');
    if (!card) return;
    var wrap = card.querySelector('.pg-thumb');
    if (!wrap) return;
    try {
      var c = await renderPageCanvas(split.pdfjs, pageNum, { maxWidth: 150, dpr: 1.6, rotation: split.rot[pageNum] || 0 });
      if (token !== split.renderToken) return;
      wrap.innerHTML = '';
      wrap.appendChild(c);
    } catch (e) {
      if (token !== split.renderToken) return;
      wrap.innerHTML = '<span class="pg-loading">미리보기 없음</span>';
    }
  }

  async function splitRenderNext() {
    if (!split.pdfjs) return;
    var token = split.renderToken;
    var target = Math.min(split.pageCount, split.rendered + SPLIT_CHUNK);
    splitEnsureCards(target);
    var from = split.rendered + 1;
    split.rendered = target;
    var moreRow = $('#s-more-row');
    var moreBtn = $('#s-more');
    if (moreRow) moreRow.hidden = target >= split.pageCount;
    if (moreBtn) moreBtn.textContent = '더 보기 (' + (target + 1) + '~' + Math.min(split.pageCount, target + SPLIT_CHUNK) + '페이지)';
    for (var p = from; p <= target; p++) {
      if (token !== split.renderToken) return;
      await splitPaintThumb(p, token);
    }
  }

  async function splitRotate(pageNum, delta) {
    var cur = split.rot[pageNum] || 0;
    var next = ((cur + delta * 90) % 360 + 360) % 360;
    if (next) split.rot[pageNum] = next; else delete split.rot[pageNum];
    var degEl = $('#s-grid .pg-deg[data-deg="' + pageNum + '"]');
    if (degEl) degEl.textContent = next ? next + '°' : '';
    var token = split.renderToken;
    await splitPaintThumb(pageNum, token);
    splitValidate();
  }

  function splitResetRotations() {
    split.rot = {};
    $$('#s-grid .pg-deg').forEach(function (el) { el.textContent = ''; });
    var token = split.renderToken;
    var upto = split.rendered;
    (async function () {
      for (var p = 1; p <= upto; p++) {
        if (token !== split.renderToken) return;
        await splitPaintThumb(p, token);
      }
    })();
    splitValidate();
    toast('↺ 페이지 회전을 모두 되돌렸습니다');
  }

  async function splitLoadFile(file) {
    splitShowError('');
    if (!file) return;
    if (file.size === 0) { splitShowError(file.name + ' — 빈 파일입니다.'); return; }
    var isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    if (!isPdf) { splitShowError(file.name + ' — PDF 파일만 올릴 수 있습니다.'); return; }
    var bytes;
    try { bytes = await readFileBytes(file); } catch (e) { splitShowError('파일을 읽지 못했습니다.'); return; }
    var info = await inspectPdf(bytes);
    if (!info.ok) { splitShowError(file.name + ' — ' + info.error); return; }

    if (split.pdfjs) { try { split.pdfjs.destroy(); } catch (e) {} split.pdfjs = null; }
    split.renderToken++;
    split.name = file.name; split.size = file.size; split.bytes = bytes;
    split.pageCount = info.pageCount; split.sizes = info.sizes;
    split.rot = {}; split.rendered = 0; split.nameTouched = false;

    try { split.pdfjs = await makePdfjsDoc(bytes); }
    catch (e) {
      splitShowError(file.name + ' — PDF 미리보기를 열지 못했습니다. ' + (e && e.message ? e.message : ''));
      return;
    }

    $('#si-name').textContent = file.name;
    $('#si-name').title = file.name;
    $('#si-size').textContent = fmtBytes(file.size);
    $('#si-pages').textContent = info.pageCount + '페이지';
    var pl = paperSummary(info.sizes);
    $('#si-paper').textContent = pl.short;
    $('#si-paper').title = pl.full;
    $('#s-info').hidden = false;
    $('#s-step2').hidden = false;
    $('#s-step3').hidden = false;
    $('#s-grid').innerHTML = '';
    resetResult($('#s-result'));
    $('#s-range').value = compactRange(allPagesArr(info.pageCount));
    split.sel = allPagesArr(info.pageCount);
    split.selSet = {};
    split.sel.forEach(function (p) { split.selSet[p] = true; });
    splitSetDefaultName();
    splitApplyRangeFromInput();
    splitRenderNext();
    toast('📄 ' + file.name + ' · ' + info.pageCount + '페이지를 읽었습니다');
  }

  async function splitRun() {
    if (split.busy || !split.bytes) return;
    var v = splitValidate();
    if (!v.ok) return;
    var parsed = v.parsed;
    var mode = split.mode;
    var btn = $('#s-go');
    var orig = btn.textContent;
    split.busy = true;
    btn.classList.add('is-busy');
    btn.textContent = '⏳ 만드는 중…';
    splitShowError('');
    try {
      var base = sanitizeName($('#s-name').value, baseName(split.name));
      var src = await PDFLib.PDFDocument.load(split.bytes.slice(), { updateMetadata: false });
      var degrees = PDFLib.degrees;

      if (mode === 'single') {
        var pad = Math.max(2, String(split.pageCount).length);
        var entries = {};
        var names = [];
        for (var p = 1; p <= split.pageCount; p++) {
          var one = await PDFLib.PDFDocument.create();
          var cp = await one.copyPages(src, [p - 1]);
          var pg = cp[0];
          var extra = split.rot[p] || 0;
          if (extra) {
            var cur = (pg.getRotation() && pg.getRotation().angle) || 0;
            pg.setRotation(degrees(((cur + extra) % 360 + 360) % 360));
          }
          one.addPage(pg);
          one.setTitle(base + '_' + p + '페이지');
          one.setProducer('번제로 PDF 도구 (브라우저 로컬)');
          one.setCreator('번제로 — 번거로움 ZERO');
          var oneBytes = await one.save();
          var nm = base + '_' + padNum(p, pad) + '페이지.pdf';
          entries[nm] = oneBytes;
          names.push(nm);
        }
        var zipBytes = fflate.zipSync(entries, { level: 0 });
        var zipName = base + '.zip';
        showResult($('#s-result'), {
          dlId: 's-dl', gc: 'pdf_split_download', filename: zipName, mime: 'application/zip',
          bytes: zipBytes, badge: 'ZIP · 낱장 PDF ' + split.pageCount + '개', zip: true,
          meta: split.pageCount + '개 낱장 PDF · ' + fmtBytes(zipBytes.length),
          list: names.slice(0, 3).concat(names.length > 3 ? ['… 외 ' + (names.length - 3) + '개 파일'] : []),
          note: 'ZIP을 풀면 페이지마다 1장짜리 PDF가 나옵니다. 페이지 회전도 반영됐습니다.'
        });
        toast('✅ 낱장 PDF ' + split.pageCount + '개를 ZIP으로 만들었습니다');
      } else {
        var pages;
        var desc = '';
        if (mode === 'extract') {
          pages = parsed.pages.slice();
          desc = '담은 페이지: ' + compactRange(pages);
        } else if (mode === 'delete') {
          pages = allPagesArr(split.pageCount).filter(function (x) { return !split.selSet[x]; });
          desc = '남긴 페이지: ' + compactRange(pages);
        } else {
          pages = allPagesArr(split.pageCount);
          desc = '전체 ' + pages.length + '페이지 · 회전한 페이지: ' + (Object.keys(split.rot).filter(function (k) { return split.rot[k]; }).join(', ') || '없음');
        }
        if (!pages.length) throw new Error('결과로 만들 페이지가 없습니다.');
        var out = await PDFLib.PDFDocument.create();
        var copied = await out.copyPages(src, pages.map(function (x) { return x - 1; }));
        for (var k = 0; k < copied.length; k++) {
          var page = copied[k];
          var rotExtra = split.rot[pages[k]] || 0;
          if (rotExtra) {
            var curRot = (page.getRotation() && page.getRotation().angle) || 0;
            page.setRotation(degrees(((curRot + rotExtra) % 360 + 360) % 360));
          }
          out.addPage(page);
        }
        var fname = base + '.pdf';
        out.setTitle(base);
        out.setProducer('번제로 PDF 도구 (브라우저 로컬)');
        out.setCreator('번제로 — 번거로움 ZERO');
        out.setCreationDate(new Date());
        out.setModificationDate(new Date());
        var bytes = await out.save();
        showResult($('#s-result'), {
          dlId: 's-dl', gc: 'pdf_split_download', filename: fname, mime: 'application/pdf',
          bytes: bytes, badge: 'PDF',
          meta: pages.length + '페이지 · ' + fmtBytes(bytes.length),
          list: [desc],
          note: '다운로드 버튼을 누르면 브라우저 다운로드 폴더에 저장됩니다. 원본 PDF는 그대로 남아 있습니다.'
        });
        toast('✅ ' + fname + ' 완성!');
      }
    } catch (err) {
      splitShowError('만들지 못했습니다: ' + (err && err.message ? err.message : '알 수 없는 오류'));
    } finally {
      split.busy = false;
      btn.classList.remove('is-busy');
      btn.textContent = orig;
      splitValidate();
    }
  }

  wireDropzone($('#sz'), $('#s-file'), function (files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    if (list.length > 1) toast('PDF는 한 개씩 처리합니다 — 첫 번째 파일만 열었습니다');
    splitLoadFile(list[0]);
  });

  (function wireSplitControls() {
    var range = $('#s-range');
    if (range) range.addEventListener('input', function () { splitApplyRangeFromInput(); });
    var info = $('#s-range-info');
    if (range && info) {
      // 안내 문구가 남지 않도록 초기 상태 정리
    }
    var grid = $('#s-grid');
    if (grid) {
      grid.addEventListener('change', function (e) {
        var cb = e.target;
        if (!cb || cb.type !== 'checkbox') return;
        var p = parseInt(cb.getAttribute('data-pg'), 10);
        var next = split.sel.filter(function (x) { return x !== p; });
        if (cb.checked) next.push(p);
        next.sort(function (a, b) { return a - b; });
        splitSelApply(next, true);
      });
      grid.addEventListener('click', function (e) {
        var rot = e.target.closest ? e.target.closest('button[data-rot]') : null;
        if (rot) {
          e.preventDefault();
          var p = parseInt(rot.getAttribute('data-pg'), 10);
          splitRotate(p, parseInt(rot.getAttribute('data-rot'), 10));
          return;
        }
        var zoom = e.target.closest ? e.target.closest('button[data-zoom]') : null;
        if (zoom) {
          openLightbox(parseInt(zoom.getAttribute('data-zoom'), 10));
        }
      });
    }
    $$('[data-sq]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var q = chip.getAttribute('data-sq');
        var n = split.pageCount;
        if (!n) return;
        var list;
        if (q === 'all') list = allPagesArr(n);
        else if (q === 'odd') list = allPagesArr(n).filter(function (x) { return x % 2 === 1; });
        else if (q === 'even') list = allPagesArr(n).filter(function (x) { return x % 2 === 0; });
        else list = [];
        split.sel = list;
        split.selSet = {};
        list.forEach(function (x) { split.selSet[x] = true; });
        $('#s-range').value = compactRange(list);
        splitSyncCards();
        splitValidate();
      });
    });
    var rotReset = $('#s-rot-reset');
    if (rotReset) rotReset.addEventListener('click', splitResetRotations);
    var more = $('#s-more');
    if (more) more.addEventListener('click', function () { splitRenderNext(); });
    $$('[data-sm]').forEach(function (b) {
      b.addEventListener('click', function () {
        split.mode = b.getAttribute('data-sm');
        $$('[data-sm]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        splitSetDefaultName();
        resetResult($('#s-result'));
        splitValidate();
      });
    });
    var sName = $('#s-name');
    if (sName) sName.addEventListener('input', function () { split.nameTouched = true; });
    var go = $('#s-go');
    if (go) go.addEventListener('click', splitRun);
  })();

  /* 페이지 크게 보기 (라이트박스) */
  var lightbox = { page: 1, token: 0 };
  async function openLightbox(page) {
    if (!split.pdfjs) return;
    lightbox.page = page;
    var lb = $('#lightbox');
    if (!lb) return;
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
    try { $('#lb-close').focus(); } catch (e) {}
    await paintLightbox();
  }
  async function paintLightbox() {
    var lb = $('#lightbox');
    if (!lb || lb.hidden) return;
    var token = ++lightbox.token;
    var p = lightbox.page;
    $('#lb-title').textContent = p + ' / ' + split.pageCount + '페이지' + (split.rot[p] ? ' · ' + split.rot[p] + '° 회전' : '');
    $('#lb-prev').disabled = p <= 1;
    $('#lb-next').disabled = p >= split.pageCount;
    var wrap = $('#lb-canvas-wrap');
    try {
      var c = await renderPageCanvas(split.pdfjs, p, { maxWidth: 600, dpr: 1.5, rotation: split.rot[p] || 0 });
      if (token !== lightbox.token) return;
      wrap.innerHTML = '';
      wrap.appendChild(c);
    } catch (e) {
      wrap.innerHTML = '<span class="pg-loading">미리보기를 그리지 못했습니다.</span>';
    }
  }
  function closeLightbox() {
    var lb = $('#lightbox');
    if (!lb) return;
    lb.hidden = true;
    document.body.style.overflow = '';
    var card = $('#s-grid .pg-thumb[data-zoom="' + lightbox.page + '"]');
    if (card && card.focus) { try { card.focus(); } catch (e) {} }
  }
  (function wireLightbox() {
    var lb = $('#lightbox');
    if (!lb) return;
    $('#lb-close').addEventListener('click', closeLightbox);
    lb.addEventListener('click', function (e) { if (e.target === lb) closeLightbox(); });
    $('#lb-prev').addEventListener('click', function () {
      if (lightbox.page > 1) { lightbox.page--; paintLightbox(); }
    });
    $('#lb-next').addEventListener('click', function () {
      if (lightbox.page < split.pageCount) { lightbox.page++; paintLightbox(); }
    });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft' && lightbox.page > 1) { lightbox.page--; paintLightbox(); }
      else if (e.key === 'ArrowRight' && lightbox.page < split.pageCount) { lightbox.page++; paintLightbox(); }
    });
  })();

  /* ================================================================== *
   * 3-1) 🖼️ PDF → JPG·PNG
   * ================================================================== */
  var PREVIEW_MAX = 12;
  var p2i = {
    name: '', size: 0, bytes: null, pageCount: 0, sizes: [], pdfjs: null,
    sel: [], fmt: 'jpeg', quality: 0.90, scale: 2,
    nameTouched: false, busy: false, previewToken: 0
  };

  function p2iShowError(msg) { showError($('#i-error'), msg); }

  function p2iSetDefaultName() {
    if (p2i.nameTouched) return;
    var el = $('#i-name');
    if (!el || !p2i.name) return;
    el.value = baseName(p2i.name);
  }

  function p2iParsed() {
    var input = $('#i-range');
    return parsePageRange(input ? input.value : '', p2i.pageCount);
  }

  function p2iUpdateScaleUI() {
    $$('[data-scale]').forEach(function (c) {
      c.setAttribute('aria-pressed', parseInt(c.getAttribute('data-scale'), 10) === p2i.scale ? 'true' : 'false');
    });
  }

  function p2iValidate() {
    var parsed = p2iParsed();
    var info = $('#i-range-info');
    var hint = $('#i-hint');
    var go = $('#i-go');
    var ok = parsed.ok;
    if (info) {
      if (parsed.ok) {
        info.className = 'hint-line is-ok';
        info.textContent = '✔ ' + parsed.pages.length + '페이지를 ' + p2i.scale + 'x(' + (p2i.scale * 72) + 'dpi) ' + (p2i.fmt === 'jpeg' ? 'JPG' : 'PNG') + '로 변환합니다 — ' + compactRange(parsed.pages);
      } else {
        info.className = 'hint-line is-bad';
        info.textContent = '❌ ' + parsed.error;
      }
    }
    if (hint) {
      hint.className = 'hint-line';
      if (parsed.ok) {
        hint.textContent = parsed.pages.length === 1
          ? '1페이지를 이미지 파일 하나로 받습니다.'
          : parsed.pages.length + '페이지를 ZIP 파일 하나로 받습니다.';
      } else hint.textContent = '';
    }
    if (go) go.disabled = !ok || p2i.busy;
    return parsed;
  }

  async function p2iRenderPreview() {
    var parsed = p2iParsed();
    var grid = $('#i-preview');
    var note = $('#i-preview-note');
    if (!grid || !note) return;
    var token = ++p2i.previewToken;
    grid.innerHTML = '';
    if (!parsed.ok || !p2i.pdfjs) { note.textContent = ''; return; }
    var pages = parsed.pages.slice(0, PREVIEW_MAX);
    note.textContent = parsed.pages.length > PREVIEW_MAX
      ? '미리보기는 앞 ' + PREVIEW_MAX + '페이지까지 보입니다 (선택 ' + parsed.pages.length + '페이지).'
      : '';
    for (var i = 0; i < pages.length; i++) {
      var p = pages[i];
      var card = document.createElement('div');
      card.className = 'prev-card';
      var span = document.createElement('span');
      span.textContent = p + '페이지';
      card.appendChild(span);
      grid.appendChild(card);
      try {
        var c = await renderPageCanvas(p2i.pdfjs, p, { maxWidth: 96, dpr: 1.5 });
        if (token !== p2i.previewToken) return;
        card.insertBefore(c, span);
      } catch (e) { /* 미리보기 실패는 무시 */ }
    }
  }

  async function p2iLoadFile(file) {
    p2iShowError('');
    if (!file) return;
    if (file.size === 0) { p2iShowError(file.name + ' — 빈 파일입니다.'); return; }
    var isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    if (!isPdf) { p2iShowError(file.name + ' — PDF 파일만 올릴 수 있습니다.'); return; }
    var bytes;
    try { bytes = await readFileBytes(file); } catch (e) { p2iShowError('파일을 읽지 못했습니다.'); return; }
    var info = await inspectPdf(bytes);
    if (!info.ok) { p2iShowError(file.name + ' — ' + info.error); return; }

    if (p2i.pdfjs) { try { p2i.pdfjs.destroy(); } catch (e) {} p2i.pdfjs = null; }
    p2i.previewToken++;
    p2i.name = file.name; p2i.size = file.size; p2i.bytes = bytes;
    p2i.pageCount = info.pageCount; p2i.sizes = info.sizes;
    p2i.nameTouched = false;

    try { p2i.pdfjs = await makePdfjsDoc(bytes); }
    catch (e) {
      p2iShowError(file.name + ' — PDF 미리보기를 열지 못했습니다. ' + (e && e.message ? e.message : ''));
      return;
    }

    $('#ii-name').textContent = file.name; $('#ii-name').title = file.name;
    $('#ii-size').textContent = fmtBytes(file.size);
    $('#ii-pages').textContent = info.pageCount + '페이지';
    var pl = paperSummary(info.sizes);
    $('#ii-paper').textContent = pl.short; $('#ii-paper').title = pl.full;
    $('#i-info').hidden = false;
    $('#i-step2').hidden = false;
    resetResult($('#i-result'));
    $('#i-range').value = compactRange(allPagesArr(info.pageCount));
    p2iSetDefaultName();
    p2iValidate();
    p2iRenderPreview();
    toast('🖼️ ' + file.name + ' · ' + info.pageCount + '페이지를 읽었습니다');
  }

  async function p2iRun() {
    if (p2i.busy || !p2i.pdfjs) return;
    var parsed = p2iValidate();
    if (!parsed.ok) return;
    var pages = parsed.pages.slice();
    var fmt = p2i.fmt;
    var ext = fmt === 'jpeg' ? 'jpg' : 'png';
    var mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
    var base = sanitizeName($('#i-name').value, baseName(p2i.name));
    var btn = $('#i-go');
    var orig = btn.textContent;
    p2i.busy = true;
    btn.classList.add('is-busy');
    p2iShowError('');
    try {
      var results = [];
      for (var i = 0; i < pages.length; i++) {
        btn.textContent = '⏳ 변환 중… (' + (i + 1) + '/' + pages.length + '페이지)';
        var p = pages[i];
        var page = await p2i.pdfjs.getPage(p);
        var baseRot = ((page.rotate || 0) % 360 + 360) % 360;
        var vp1 = page.getViewport({ scale: 1, rotation: baseRot });
        var sc = p2i.scale;
        var maxDim = Math.max(vp1.width, vp1.height) * sc;
        var capped = false;
        if (maxDim > 10000) { sc *= 10000 / maxDim; capped = true; }
        var viewport = page.getViewport({ scale: sc, rotation: baseRot });
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
        var blob = await new Promise(function (res) {
          canvas.toBlob(function (b) { res(b); }, mime, fmt === 'jpeg' ? p2i.quality : undefined);
        });
        if (!blob) throw new Error(p + '페이지를 이미지로 바꾸지 못했습니다.');
        var u8 = new Uint8Array(await blob.arrayBuffer());
        results.push({ page: p, bytes: u8, w: canvas.width, h: canvas.height, capped: capped });
        canvas.width = 0; canvas.height = 0; // 메모리 해제
      }
      var dims = results[0].w + '×' + results[0].h + 'px';
      if (results.length === 1) {
        var oneFname = base + '_' + results[0].page + '페이지.' + ext;
        showResult($('#i-result'), {
          dlId: 'i-dl', gc: 'pdf_p2i_download', filename: oneFname, mime: mime,
          bytes: results[0].bytes, badge: ext.toUpperCase() + ' 이미지',
          meta: dims + ' · ' + fmtBytes(results[0].bytes.length) + ' · ' + results[0].page + '페이지',
          list: [],
          note: '다운로드 버튼을 누르면 브라우저 다운로드 폴더에 저장됩니다.'
        });
        toast('✅ ' + oneFname + ' 완성!');
      } else {
        var pad = Math.max(2, String(p2i.pageCount).length);
        var entries = {}, names = [];
        results.forEach(function (r) {
          var nm = base + '_' + padNum(r.page, pad) + '페이지.' + ext;
          entries[nm] = r.bytes;
          names.push(nm);
        });
        var zipBytes = fflate.zipSync(entries, { level: 0 });
        var zipName = base + '_이미지.zip';
        var totalBytes = results.reduce(function (s, r) { return s + r.bytes.length; }, 0);
        showResult($('#i-result'), {
          dlId: 'i-dl', gc: 'pdf_p2i_download', filename: zipName, mime: 'application/zip',
          bytes: zipBytes, badge: 'ZIP · ' + ext.toUpperCase() + ' ' + results.length + '장', zip: true,
          meta: results.length + '장 이미지 · ' + dims + ' · ' + fmtBytes(totalBytes) + ' (ZIP ' + fmtBytes(zipBytes.length) + ')',
          list: names.slice(0, 3).concat(names.length > 3 ? ['… 외 ' + (names.length - 3) + '개 이미지'] : []),
          note: 'ZIP을 풀면 페이지마다 이미지 파일이 나옵니다.'
        });
        toast('✅ ' + ext.toUpperCase() + ' ' + results.length + '장을 ZIP으로 만들었습니다');
      }
    } catch (err) {
      p2iShowError('변환하지 못했습니다: ' + (err && err.message ? err.message : '알 수 없는 오류'));
    } finally {
      p2i.busy = false;
      btn.classList.remove('is-busy');
      btn.textContent = orig;
      p2iValidate();
    }
  }

  wireDropzone($('#iz'), $('#i-file'), function (files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    if (list.length > 1) toast('PDF는 한 개씩 처리합니다 — 첫 번째 파일만 열었습니다');
    p2iLoadFile(list[0]);
  });

  (function wireP2i() {
    var range = $('#i-range');
    if (range) range.addEventListener('input', function () {
      p2iValidate();
      p2iRenderPreview();
    });
    $$('[data-iq]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var q = chip.getAttribute('data-iq');
        if (!p2i.pageCount) return;
        var v = '';
        if (q === 'all') v = compactRange(allPagesArr(p2i.pageCount));
        else if (q === 'first') v = '1';
        else if (q === 'odd') v = compactRange(allPagesArr(p2i.pageCount).filter(function (x) { return x % 2 === 1; }));
        else if (q === 'even') v = compactRange(allPagesArr(p2i.pageCount).filter(function (x) { return x % 2 === 0; }));
        else if (q === 'last') v = String(p2i.pageCount);
        $('#i-range').value = v;
        p2iValidate();
        p2iRenderPreview();
      });
    });
    $$('[data-fmt]').forEach(function (b) {
      b.addEventListener('click', function () {
        p2i.fmt = b.getAttribute('data-fmt');
        $$('[data-fmt]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var qbox = $('#i-quality-box');
        if (qbox) qbox.hidden = (p2i.fmt !== 'jpeg');
        p2iValidate();
      });
    });
    var q = $('#i-quality');
    if (q) q.addEventListener('input', function () {
      p2i.quality = (parseInt(q.value, 10) || 90) / 100;
      var out = $('#i-quality-out');
      if (out) out.innerHTML = esc(q.value) + '<small>%</small>';
      p2iValidate();
    });
    $$('[data-scale]').forEach(function (c) {
      c.addEventListener('click', function () {
        p2i.scale = parseInt(c.getAttribute('data-scale'), 10) || 2;
        p2iUpdateScaleUI();
        p2iValidate();
      });
    });
    var nameInput = $('#i-name');
    if (nameInput) nameInput.addEventListener('input', function () { p2i.nameTouched = true; });
    var go = $('#i-go');
    if (go) go.addEventListener('click', p2iRun);
  })();

  /* ================================================================== *
   * 3-2) 📄 이미지 → PDF
   * ================================================================== */
  var i2p = { items: [], nextId: 1, sizeMode: 'auto', busy: false, dragId: null, nameTouched: false };

  function i2pShowError(msg) { showError($('#iw-error'), msg); }

  function sniffImage(bytes) {
    if (bytes.length > 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'jpg';
    if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'png';
    return 'other';
  }

  /* JPEG EXIF 방향(orientation) 읽기 — 1이 아니면 canvas로 정규화 */
  function jpegOrientation(bytes) {
    try {
      if (!(bytes[0] === 0xFF && bytes[1] === 0xD8)) return 1;
      var i = 2;
      while (i + 3 < bytes.length) {
        if (bytes[i] !== 0xFF) { i++; continue; }
        var marker = bytes[i + 1];
        i += 2;
        if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) continue;
        if (marker === 0xDA || marker === 0xD9) break;
        if (i + 1 >= bytes.length) break;
        var len = (bytes[i] << 8) | bytes[i + 1];
        if (len < 2) break;
        if (marker === 0xE1 && len >= 8 &&
            bytes[i + 2] === 0x45 && bytes[i + 3] === 0x78 && bytes[i + 4] === 0x69 &&
            bytes[i + 5] === 0x66 && bytes[i + 6] === 0x00 && bytes[i + 7] === 0x00) {
          var t = i + 8;
          var little = bytes[t] === 0x49 && bytes[t + 1] === 0x49;
          function r16(o) { return little ? (bytes[o] | (bytes[o + 1] << 8)) : ((bytes[o] << 8) | bytes[o + 1]); }
          function r32(o) {
            return little
              ? ((bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0)
              : (((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0);
          }
          var ifd = t + r32(t + 4);
          var count = r16(ifd);
          for (var k = 0; k < count; k++) {
            var e = ifd + 2 + k * 12;
            if (e + 10 >= bytes.length) break;
            if (r16(e) === 0x0112) {
              var v = r16(e + 8);
              return (v >= 1 && v <= 8) ? v : 1;
            }
          }
          return 1;
        }
        i += len;
      }
    } catch (e) {}
    return 1;
  }

  function loadImageDims(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height }); };
      img.onerror = function () { reject(new Error('이미지를 열지 못했습니다.')); };
      img.src = url;
    });
  }

  function i2pUpdate() {
    var n = i2p.items.length;
    var totalBytes = 0;
    i2p.items.forEach(function (it) { totalBytes += it.size; });
    var empty = $('#iw-empty');
    if (empty) empty.hidden = n > 0;
    var step2 = $('#iw-step2');
    if (step2) step2.hidden = n === 0;
    var sum = $('#iw-summary');
    if (sum) sum.textContent = n ? (n + '장 · ' + fmtBytes(totalBytes)) : '—';
    var hint = $('#iw-hint');
    if (hint) hint.textContent = n ? ('이미지 ' + n + '장을 순서대로 한 개의 PDF로 묶습니다.') : '';
    var go = $('#iw-go');
    if (go) go.disabled = n === 0 || i2p.busy;
    var nameInput = $('#iw-name');
    if (nameInput && !i2p.nameTouched && n > 0) nameInput.value = baseName(i2p.items[0].name) + '_사진PDF';
  }

  function i2pRenderList() {
    var list = $('#iw-list');
    if (!list) return;
    var html = '';
    i2p.items.forEach(function (it, i) {
      var meta = it.w + '×' + it.h + 'px · ' + fmtBytes(it.size) + (it.kind === 'other' ? ' · 변환' : '');
      html += '<div class="file-row" data-id="' + it.id + '" draggable="true">';
      html += '<span class="fr-handle" aria-hidden="true" title="끌어서 순서 바꾸기">⋮⋮</span>';
      html += '<span class="fr-num" aria-hidden="true">' + (i + 1) + '</span>';
      html += '<span class="fr-thumb"><img src="' + esc(it.url) + '" alt=""></span>';
      html += '<span class="fr-body"><b class="fr-name" title="' + esc(it.name) + '">' + esc(it.name) + '</b><span class="fr-meta">' + esc(meta) + '</span></span>';
      html += '<span class="fr-ctrl">';
      html += '<button type="button" class="icon-btn" data-act="up" data-id="' + it.id + '" aria-label="' + (i + 1) + '번 이미지 위로 이동" title="위로"' + (i === 0 ? ' disabled' : '') + '>↑</button>';
      html += '<button type="button" class="icon-btn" data-act="down" data-id="' + it.id + '" aria-label="' + (i + 1) + '번 이미지 아래로 이동" title="아래로"' + (i === i2p.items.length - 1 ? ' disabled' : '') + '>↓</button>';
      html += '<button type="button" class="icon-btn is-del" data-act="del" data-id="' + it.id + '" aria-label="' + (i + 1) + '번 이미지 빼기" title="빼기">✕</button>';
      html += '</span></div>';
    });
    list.innerHTML = html;
    i2pUpdate();
  }

  function i2pRemove(id) {
    var idx = i2p.items.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    var it = i2p.items[idx];
    try { URL.revokeObjectURL(it.url); } catch (e) {}
    i2p.items.splice(idx, 1);
    i2pRenderList();
  }
  function i2pMoveBy(id, dir) {
    var idx = i2p.items.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    var to = idx + dir;
    if (to < 0 || to >= i2p.items.length) return;
    var tmp = i2p.items[idx]; i2p.items[idx] = i2p.items[to]; i2p.items[to] = tmp;
    i2pRenderList();
  }
  function i2pMoveTo(dragId, targetId, after) {
    var from = i2p.items.findIndex(function (x) { return x.id === dragId; });
    if (from < 0) return;
    var item = i2p.items.splice(from, 1)[0];
    var to = i2p.items.findIndex(function (x) { return x.id === targetId; });
    if (to < 0) { i2p.items.splice(from, 0, item); return; }
    if (after) to += 1;
    i2p.items.splice(to, 0, item);
    i2pRenderList();
  }

  async function i2pAddFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var errs = [];
    i2pShowError('');
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (file.size === 0) { errs.push(file.name + ' — 빈 파일입니다.'); continue; }
      var isImg = /^image\//.test(file.type || '') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name);
      if (!isImg) { errs.push(file.name + ' — 이미지 파일만 올릴 수 있습니다.'); continue; }
      try {
        var bytes = await readFileBytes(file);
        var kind = sniffImage(bytes);
        var orient = kind === 'jpg' ? jpegOrientation(bytes) : 1;
        var url = URL.createObjectURL(file);
        var dims;
        try { dims = await loadImageDims(url); }
        catch (e) { URL.revokeObjectURL(url); errs.push(file.name + ' — 이미지를 열지 못했습니다.'); continue; }
        i2p.items.push({
          id: i2p.nextId++, name: file.name, size: file.size, bytes: bytes, url: url,
          w: dims.w, h: dims.h, kind: kind, orient: orient
        });
      } catch (e) { errs.push(file.name + ' — 파일을 읽지 못했습니다.'); }
    }
    if (errs.length) i2pShowError(errs.join('\n'));
    i2pRenderList();
    if (i2p.items.length) toast('📷 이미지 ' + i2p.items.length + '장을 읽었습니다');
  }

  function loadImageEl(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('이미지를 열지 못했습니다.')); };
      img.src = url;
    });
  }

  async function i2pToJpegBytes(it) {
    var img = await loadImageEl(it.url);
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    var blob = await new Promise(function (res) { c.toBlob(function (b) { res(b); }, 'image/jpeg', 0.92); });
    if (!blob) throw new Error('이미지를 변환하지 못했습니다.');
    var out = new Uint8Array(await blob.arrayBuffer());
    c.width = 0; c.height = 0;
    return { bytes: out, w: w, h: h };
  }

  async function i2pRun() {
    if (i2p.busy) return;
    if (!i2p.items.length) { i2pShowError('PDF로 묶을 이미지를 먼저 올려 주시기 바랍니다.'); return; }
    var btn = $('#iw-go');
    var orig = btn.textContent;
    i2p.busy = true;
    btn.classList.add('is-busy');
    i2pShowError('');
    try {
      var out = await PDFLib.PDFDocument.create();
      var A4W = 595.28, A4H = 841.89, MARGIN = 24;
      for (var i = 0; i < i2p.items.length; i++) {
        btn.textContent = '⏳ PDF 만드는 중… (' + (i + 1) + '/' + i2p.items.length + ')';
        var it = i2p.items[i];
        var img, iw, ih;
        if (it.kind === 'jpg' && it.orient === 1) {
          img = await out.embedJpg(it.bytes.slice());
          iw = img.width; ih = img.height;
        } else if (it.kind === 'png') {
          img = await out.embedPng(it.bytes.slice());
          iw = img.width; ih = img.height;
        } else {
          var conv = await i2pToJpegBytes(it);
          img = await out.embedJpg(conv.bytes);
          iw = conv.w; ih = conv.h;
        }
        var pw, ph;
        if (i2p.sizeMode === 'fit') {
          pw = Math.max(1, iw * 0.75);
          ph = Math.max(1, ih * 0.75);
          var pageFit = out.addPage([pw, ph]);
          pageFit.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
        } else {
          var landscape = iw > ih;
          pw = landscape ? A4H : A4W;
          ph = landscape ? A4W : A4H;
          var pageA4 = out.addPage([pw, ph]);
          var innerW = pw - MARGIN * 2, innerH = ph - MARGIN * 2;
          var s = Math.min(innerW / iw, innerH / ih);
          var dw = iw * s, dh = ih * s;
          pageA4.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
        }
      }
      var fname = sanitizeName($('#iw-name').value, '사진PDF') + '.pdf';
      out.setTitle(fname.replace(/\.pdf$/i, ''));
      out.setProducer('번제로 PDF 도구 (브라우저 로컬)');
      out.setCreator('번제로 — 번거로움 ZERO');
      out.setCreationDate(new Date());
      out.setModificationDate(new Date());
      var bytes = await out.save();
      showResult($('#iw-result'), {
        dlId: 'iw-dl', gc: 'pdf_i2p_download', filename: fname, mime: 'application/pdf',
        bytes: bytes, badge: 'PDF · 사진 ' + i2p.items.length + '장',
        meta: i2p.items.length + '페이지 · ' + fmtBytes(bytes.length) + ' · ' + (i2p.sizeMode === 'fit' ? '이미지 크기 그대로' : 'A4 자동 방향'),
        list: i2p.items.slice(0, 3).map(function (x, k) { return (k + 1) + '. ' + x.name + ' (' + x.w + '×' + x.h + ')'; }).concat(i2p.items.length > 3 ? ['… 외 ' + (i2p.items.length - 3) + '장'] : []),
        note: '다운로드 버튼을 누르면 브라우저 다운로드 폴더에 저장됩니다.'
      });
      toast('✅ ' + fname + ' 완성!');
    } catch (err) {
      i2pShowError('PDF로 만들지 못했습니다: ' + (err && err.message ? err.message : '알 수 없는 오류'));
    } finally {
      i2p.busy = false;
      btn.classList.remove('is-busy');
      btn.textContent = orig;
      i2pUpdate();
    }
  }

  wireDropzone($('#iwz'), $('#iw-file'), i2pAddFiles);
  (function wireI2p() {
    var list = $('#iw-list');
    if (list) {
      list.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('button[data-act]') : null;
        if (!b) return;
        var id = parseInt(b.getAttribute('data-id'), 10);
        var act = b.getAttribute('data-act');
        if (act === 'up') i2pMoveBy(id, -1);
        else if (act === 'down') i2pMoveBy(id, 1);
        else if (act === 'del') i2pRemove(id);
      });
      list.addEventListener('dragstart', function (e) {
        var row = e.target.closest ? e.target.closest('.file-row') : null;
        if (!row) return;
        i2p.dragId = parseInt(row.getAttribute('data-id'), 10);
        row.classList.add('is-drag-src');
        try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i2p.dragId)); } catch (x) {}
      });
      list.addEventListener('dragend', function () {
        i2p.dragId = null;
        $$('.file-row', list).forEach(function (r) { r.classList.remove('is-drag-src', 'is-drag-over'); });
      });
      list.addEventListener('dragover', function (e) {
        if (i2p.dragId == null) return;
        e.preventDefault();
        try { e.dataTransfer.dropEffect = 'move'; } catch (x) {}
        var row = e.target.closest ? e.target.closest('.file-row') : null;
        $$('.file-row', list).forEach(function (r) { if (r !== row) r.classList.remove('is-drag-over'); });
        if (row) row.classList.add('is-drag-over');
      });
      list.addEventListener('drop', function (e) {
        if (i2p.dragId == null) return;
        e.preventDefault();
        var row = e.target.closest ? e.target.closest('.file-row') : null;
        $$('.file-row', list).forEach(function (r) { r.classList.remove('is-drag-src', 'is-drag-over'); });
        var dragId = i2p.dragId;
        i2p.dragId = null;
        if (!row) return;
        var targetId = parseInt(row.getAttribute('data-id'), 10);
        if (targetId === dragId) return;
        var rect = row.getBoundingClientRect();
        i2pMoveTo(dragId, targetId, e.clientY > rect.top + rect.height / 2);
      });
    }
    $$('[data-im]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-im');
        $$('[data-im]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var p2iWrap = $('#im-p2i'), i2pWrap = $('#im-i2p');
        if (p2iWrap) p2iWrap.hidden = (v !== 'p2i');
        if (i2pWrap) i2pWrap.hidden = (v !== 'i2p');
      });
    });
    $$('[data-iwsize]').forEach(function (b) {
      b.addEventListener('click', function () {
        i2p.sizeMode = b.getAttribute('data-iwsize');
        $$('[data-iwsize]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      });
    });
    var nameInput = $('#iw-name');
    if (nameInput) nameInput.addEventListener('input', function () { i2p.nameTouched = true; });
    var go = $('#iw-go');
    if (go) go.addEventListener('click', i2pRun);
  })();

  /* ------------------------------------------------------------------ *
   * 초기화
   * ------------------------------------------------------------------ */
  (function init() {
    var h = (location.hash || '').replace('#', '');
    activateTab(TABS.indexOf(h) >= 0 ? h : 'merge');
    p2iUpdateScaleUI();
    mergeUpdate();
    i2pUpdate();
    var qout = $('#i-quality-out');
    if (qout) qout.innerHTML = '90<small>%</small>';
  })();

})();
