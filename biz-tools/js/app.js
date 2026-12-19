/* 1분 사무실 — 화면 동작 (탭 · 입력 · 미리보기 · 저장 · 복사 · 인쇄)
 * 저장은 브라우저 localStorage 에만 합니다. 서버로 보내는 값은 없습니다.
 */
(function () {
  'use strict';

  var D = window.BIZ_DATA;
  var Q = window.BIZ_QUOTE;
  var R = window.BIZ_REVIEW;

  var QKEY = 'biztools.quote.v3';
  var RKEY = 'biztools.review.v3';

  var state = {
    quote: null,
    review: {
      rating: 5,
      industry: 'cafe',
      keywords: ['taste', 'kind'],
      tone: 'polite',
      shop: '',
      seed: 0
    }
  };

  /* ───────────── 유틸 ───────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  function addDays(iso, days) {
    var p = iso.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    d.setDate(d.getDate() + days);
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  function emptyQuote() {
    var t = todayISO();
    return {
      docType: 'quote',
      number: 'Q-' + t.replace(/-/g, '').slice(2) + '-01',
      date: t,
      validUntil: addDays(t, 14),
      supplier: { name: '', ceo: '', bizNo: '', phone: '', email: '', address: '', bank: '' },
      client: { name: '', contact: '', phone: '', address: '' },
      items: [{ name: '', detail: '', qty: 1, unit: 0 }],
      vatMode: 'exclude',
      notes: ''
    };
  }

  function sampleQuote(templateId) {
    var tpl = D.templates.filter(function (t) { return t.id === templateId; })[0] || D.templates[0];
    var data = JSON.parse(JSON.stringify(tpl.data));
    var t = todayISO();
    data.number = (data.docType === 'invoice' ? 'S-' : 'Q-') + t.replace(/-/g, '').slice(2) + '-01';
    data.date = t;
    data.validUntil = addDays(t, 14);
    data.items = data.items.map(function (it) { return { name: it.name, detail: it.detail, qty: it.qty, unit: it.unit }; });
    return data;
  }

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장 공간이 없어도 동작에는 지장 없음 */ }
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2400);
  }

  /* ───────────── 탭 ───────────── */
  function setTab(name) {
    $$('.tab-btn').forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    $$('.panel').forEach(function (p) {
      var on = p.id === 'panel-' + name;
      p.classList.toggle('is-active', on);
      if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
    });
    if (name === 'quote') requestAnimationFrame(fitPreview);
    var bar = $('.mobile-actions');
    if (bar) bar.hidden = name !== 'quote';
  }

  /* ───────────── 견적서: 입력 그리기 ───────────── */
  function setVal(id, v) {
    var el = document.getElementById(id);
    if (el) el.value = v == null ? '' : v;
  }

  function fillQuoteForm(data) {
    $$('input[name="doc-type"]').forEach(function (r) { r.checked = r.value === data.docType; });
    setVal('number', data.number);
    setVal('date', data.date);
    setVal('valid-until', data.validUntil);
    setVal('s-name', data.supplier.name);
    setVal('s-ceo', data.supplier.ceo);
    setVal('s-bizno', data.supplier.bizNo);
    setVal('s-phone', data.supplier.phone);
    setVal('s-email', data.supplier.email);
    setVal('s-address', data.supplier.address);
    setVal('s-bank', data.supplier.bank);
    setVal('c-name', data.client.name);
    setVal('c-contact', data.client.contact);
    setVal('c-phone', data.client.phone);
    setVal('c-address', data.client.address);
    setVal('notes', data.notes);
    $$('input[name="vat-mode"]').forEach(function (r) { r.checked = r.value === data.vatMode; });
    renderItems();
    updateValidityRow();
    syncDocLabels();
  }

  function renderItems() {
    var list = $('#item-list');
    list.innerHTML = state.quote.items.map(function (it, idx) {
      return '<div class="item-row" data-idx="' + idx + '">' +
        '<div class="item-top">' +
          '<input class="it-name" data-f="name" value="' + escAttr(it.name) + '" placeholder="품명 (예: 입주청소)" aria-label="' + (idx + 1) + '번 품명">' +
          '<button type="button" class="it-del" data-act="del" title="이 품목 삭제" aria-label="' + (idx + 1) + '번 품목 삭제">✕</button>' +
        '</div>' +
        '<input class="it-detail" data-f="detail" value="' + escAttr(it.detail) + '" placeholder="상세 (선택) 예: 전용 24평 · 욕실 2개" aria-label="' + (idx + 1) + '번 상세">' +
        '<div class="item-nums">' +
          '<label class="mini">수량<input class="it-qty" data-f="qty" type="number" min="0" step="0.5" value="' + escAttr(it.qty) + '" aria-label="' + (idx + 1) + '번 수량"></label>' +
          '<label class="mini">단가<input class="it-unit" data-f="unit" type="number" min="0" step="1000" value="' + escAttr(it.unit) + '" aria-label="' + (idx + 1) + '번 단가"></label>' +
          '<div class="it-amt"><span>금액</span><strong data-amt="' + idx + '">' + Q.fmt((Number(it.qty) || 0) * (Number(it.unit) || 0)) + '</strong></div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function escAttr(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function updateValidityRow() {
    var row = $('#validity-row');
    if (!row) return;
    var isQuote = state.quote.docType !== 'invoice';
    row.hidden = !isQuote;
  }

  function syncDocLabels() {
    var isInv = state.quote.docType === 'invoice';
    var n = $('#number-label');
    if (n) n.textContent = isInv ? '문서번호' : '견적번호';
    var nh = $('#number-hint');
    if (nh) nh.textContent = isInv ? '문서를 구분하는 번호 (예: S-261218-01)' : '문서를 구분하는 번호 (예: Q-261218-01)';
    var hint = $('#vat-hint');
    if (hint) hint.textContent = state.quote.vatMode === 'include'
      ? '포함 = 적은 금액 안에 10%가 이미 들어 있다고 보고 거꾸로 나눕니다. 합계 220,000 → 공급가액 200,000 · 부가세 20,000.'
      : '별도 = 적은 금액에 10%를 더해 총액을 냅니다. 공급가액 200,000 → 부가세 20,000 → 합계 220,000.';
  }

  /* ───────────── 견적서: 화면 갱신 ───────────── */
  var renderTimer = null;
  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderQuote, 60);
  }

  function renderQuote() {
    var data = state.quote;
    var res = Q.renderPreview($('#sheet-preview'), data);
    var comp = res.comp;
    if ($('#tot-supply')) $('#tot-supply').textContent = Q.fmt(comp.supply) + '원';
    if ($('#tot-vat')) $('#tot-vat').textContent = Q.fmt(comp.vat) + '원';
    if ($('#tot-total')) $('#tot-total').textContent = Q.fmt(comp.total) + '원';
    if ($('#page-count')) $('#page-count').textContent = res.pages + '장';
    $$('.it-amt strong').forEach(function (el) {
      var idx = Number(el.getAttribute('data-amt'));
      var it = data.items[idx];
      if (it) el.textContent = Q.fmt((Number(it.qty) || 0) * (Number(it.unit) || 0));
    });
    fitPreview();
    save(QKEY, data);
    syncDocLabels();
  }

  var zoomed = false;
  function fitPreview() {
    var wrap = $('#sheet-preview');
    var stack = $('.sheet-stack', wrap);
    if (!stack) return;
    var box = $('#preview-scroll');
    var sheetPx = 210 * 96 / 25.4;
    if (zoomed) {
      stack.style.transform = 'none';
      wrap.style.height = 'auto';
      wrap.style.setProperty('--preview-scale', 1);
      return;
    }
    var avail = (box ? box.clientWidth : 0) - 32;
    var scale = Math.min(1, avail / sheetPx);
    if (!(scale > 0.1)) scale = 1;
    stack.style.transform = 'scale(' + scale + ')';
    wrap.style.height = Math.round(stack.offsetHeight * scale) + 'px';
    wrap.style.setProperty('--preview-scale', scale);
  }

  function setZoom(on) {
    zoomed = !!on;
    var box = $('#preview-scroll');
    var btn = $('#zoom-btn');
    if (box) box.classList.toggle('is-zoom', zoomed);
    if (btn) {
      btn.classList.toggle('is-on', zoomed);
      btn.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
      btn.textContent = zoomed ? '원래 크기로' : '확대 보기';
    }
    fitPreview();
    if (zoomed && box) box.scrollLeft = 0;
  }

  /* 견적서 입력 이벤트 */
  function bindQuote() {
    var form = $('#quote-form');

    form.addEventListener('input', function (e) {
      var t = e.target;
      var row = t.closest ? t.closest('.item-row') : null;
      if (row) {
        var idx = Number(row.getAttribute('data-idx'));
        var field = t.getAttribute('data-f');
        var it = state.quote.items[idx];
        if (!it || !field) return;
        it[field] = field === 'qty' || field === 'unit' ? (t.value === '' ? 0 : Number(t.value)) : t.value;
        scheduleRender();
        return;
      }
      if (t.name === 'doc-type') {
        state.quote.docType = t.value;
        if (t.value === 'invoice' && state.quote.number.indexOf('Q-') === 0) {
          state.quote.number = 'S-' + state.quote.number.slice(2);
          setVal('number', state.quote.number);
        }
        updateValidityRow();
        scheduleRender();
        return;
      }
      if (t.name === 'vat-mode') {
        state.quote.vatMode = t.value;
        scheduleRender();
        return;
      }
      var map = {
        number: ['number'], date: ['date'], 'valid-until': ['validUntil'],
        's-name': ['supplier', 'name'], 's-ceo': ['supplier', 'ceo'], 's-bizno': ['supplier', 'bizNo'],
        's-phone': ['supplier', 'phone'], 's-email': ['supplier', 'email'],
        's-address': ['supplier', 'address'], 's-bank': ['supplier', 'bank'],
        'c-name': ['client', 'name'], 'c-contact': ['client', 'contact'],
        'c-phone': ['client', 'phone'], 'c-address': ['client', 'address'],
        notes: ['notes']
      };
      var path = map[t.id];
      if (!path) return;
      if (path.length === 1) state.quote[path[0]] = t.value;
      else state.quote[path[0]][path[1]] = t.value;
      scheduleRender();
    });

    form.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (btn && btn.getAttribute('data-act') === 'del') {
        var row = btn.closest('.item-row');
        var idx = Number(row.getAttribute('data-idx'));
        if (state.quote.items.length <= 1) {
          state.quote.items = [{ name: '', detail: '', qty: 1, unit: 0 }];
        } else {
          state.quote.items.splice(idx, 1);
        }
        renderItems();
        renderQuote();
        return;
      }
      if (btn && btn.getAttribute('data-act') === 'add') {
        state.quote.items.push({ name: '', detail: '', qty: 1, unit: 0 });
        renderItems();
        renderQuote();
        var rows = $$('.item-row', $('#item-list'));
        var last = rows[rows.length - 1];
        if (last) $('.it-name', last).focus();
        return;
      }
      var tpl = e.target.closest ? e.target.closest('[data-template]') : null;
      if (tpl) {
        state.quote = sampleQuote(tpl.getAttribute('data-template'));
        fillQuoteForm(state.quote);
        renderQuote();
        toast('샘플을 불러왔습니다. 실제 정보로 바꿔 쓰시기 바랍니다.');
        return;
      }
      if (e.target.closest && e.target.closest('#reset-btn')) {
        state.quote = emptyQuote();
        fillQuoteForm(state.quote);
        renderQuote();
        toast('입력값을 비웠습니다.');
      }
    });

    $$('.js-print').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTab('quote');
        window.print();
      });
    });

    var zoomBtn = $('#zoom-btn');
    if (zoomBtn) zoomBtn.addEventListener('click', function () { setZoom(!zoomed); });

    $$('.js-png').forEach(function (btn) {
      btn.addEventListener('click', function () {
        try {
          var res = Q.downloadAllPages(state.quote);
          toast(res.pages > 1 ? res.pages + '장 PNG로 저장했습니다.' : 'PNG로 저장했습니다.');
        } catch (err) {
          toast('이미지 저장에 실패했습니다. 인쇄 → PDF 저장을 이용하시기 바랍니다.');
        }
      });
    });

    window.addEventListener('resize', fitPreview);
  }

  /* ───────────── 리뷰 답글 ───────────── */
  function fillReviewForm() {
    var s = state.review;
    $$('#stars .star').forEach(function (b) {
      var on = Number(b.getAttribute('data-rating')) <= s.rating;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-rating')) === s.rating ? 'true' : 'false');
    });
    var label = $('#rating-label');
    if (label) {
      var map = { 5: '5점 · 아주 만족', 4: '4점 · 만족', 3: '3점 · 보통', 2: '2점 · 불만족', 1: '1점 · 매우 불만족' };
      label.textContent = map[s.rating];
    }
    $$('.ind-pill').forEach(function (b) {
      var on = b.getAttribute('data-industry') === s.industry;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var ind = D.industries[s.industry];
    $('#kw-list').innerHTML = ind.keywords.map(function (k) {
      var on = s.keywords.indexOf(k.id) >= 0;
      return '<button type="button" class="chip chip-' + k.kind + (on ? ' is-on' : '') + '" data-kw="' + k.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + k.label + '</button>';
    }).join('');
    $$('.tone-pill').forEach(function (b) {
      var on = b.getAttribute('data-tone') === s.tone;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    setVal('shop-name', s.shop);
  }

  function renderReplies() {
    var out = R.generate(state.review);
    $('#reply-list').innerHTML = out.map(function (r, i) {
      return '<article class="reply-card" data-i="' + i + '">' +
        '<header class="reply-head"><span class="reply-tag">추천 ' + (i + 1) + '</span>' +
        '<span class="reply-count">' + r.length + '자</span>' +
        '<button type="button" class="btn-copy" data-copy="' + i + '">복사</button></header>' +
        '<p class="reply-text" id="reply-' + i + '">' + escapeHtml(r.text) + '</p>' +
      '</article>';
    }).join('');
    save(RKEY, state.review);
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (e) {
        reject(e);
      } finally {
        ta.remove();
      }
    });
  }

  function bindReview() {
    var panel = $('#panel-review');

    panel.addEventListener('click', function (e) {
      var t = e.target;
      var star = t.closest('[data-rating]');
      if (star) {
        state.review.rating = Number(star.getAttribute('data-rating'));
        state.review.seed = 0;
        fillReviewForm();
        renderReplies();
        return;
      }
      var ind = t.closest('[data-industry]');
      if (ind) {
        state.review.industry = ind.getAttribute('data-industry');
        state.review.keywords = state.review.keywords.filter(function (id) {
          return D.industries[state.review.industry].keywords.some(function (k) { return k.id === id; });
        });
        if (!state.review.keywords.length) state.review.keywords = [D.industries[state.review.industry].keywords[0].id];
        fillReviewForm();
        renderReplies();
        return;
      }
      var kw = t.closest('[data-kw]');
      if (kw) {
        var id = kw.getAttribute('data-kw');
        var pos = state.review.keywords.indexOf(id);
        if (pos >= 0) state.review.keywords.splice(pos, 1);
        else {
          if (state.review.keywords.length >= 4) { toast('키워드는 4개까지 고를 수 있습니다.'); return; }
          state.review.keywords.push(id);
        }
        fillReviewForm();
        renderReplies();
        return;
      }
      var tone = t.closest('[data-tone]');
      if (tone) {
        state.review.tone = tone.getAttribute('data-tone');
        fillReviewForm();
        renderReplies();
        return;
      }
      var copyBtn = t.closest('[data-copy]');
      if (copyBtn) {
        var i = Number(copyBtn.getAttribute('data-copy'));
        var el = document.getElementById('reply-' + i);
        if (!el) return;
        copyText(el.textContent).then(function () {
          copyBtn.textContent = '복사됨 ✓';
          copyBtn.classList.add('is-done');
          setTimeout(function () { copyBtn.textContent = '복사'; copyBtn.classList.remove('is-done'); }, 2200);
          toast('답글을 복사했습니다. 리뷰 답글창에 붙여넣으시기 바랍니다.');
        }).catch(function () {
          toast('복사 권한이 막혀 있습니다. 글자를 길게 눌러 복사하시기 바랍니다.');
        });
        return;
      }
      if (t.closest('#regen-btn') || t.closest('#regen-btn-top')) {
        state.review.seed = (state.review.seed || 0) + 1;
        renderReplies();
        toast('다른 표현으로 다시 만들었습니다.');
      }
    });

    $('#shop-name').addEventListener('input', function (e) {
      state.review.shop = e.target.value;
      clearTimeout(bindReview.t);
      bindReview.t = setTimeout(renderReplies, 180);
    });
  }

  /* ───────────── 모달 · 공통 ───────────── */
  function bindModals() {
    $$('[data-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-modal');
        var m = document.getElementById(id);
        if (!m) return;
        m.hidden = false;
        document.body.classList.add('modal-open');
        var close = $('.modal-close', m);
        if (close) close.focus();
      });
    });
    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (e.target === m || (e.target.closest && e.target.closest('.modal-close'))) {
          m.hidden = true;
          document.body.classList.remove('modal-open');
        }
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        $$('.modal').forEach(function (m) { m.hidden = true; });
        document.body.classList.remove('modal-open');
      }
    });
  }

  function init() {
    state.quote = load(QKEY, null) || sampleQuote('cleaning');
    if (!state.quote.items || !state.quote.items.length) state.quote.items = [{ name: '', detail: '', qty: 1, unit: 0 }];
    var savedReview = load(RKEY, null);
    if (savedReview) {
      state.review = Object.assign(state.review, savedReview);
      state.review.seed = 0;
    }

    $$('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          var tabs = $$('.tab-btn');
          var i = tabs.indexOf(b);
          var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          next.focus();
          setTab(next.getAttribute('data-tab'));
        }
      });
    });

    fillQuoteForm(state.quote);
    bindQuote();
    renderQuote();

    fillReviewForm();
    bindReview();
    renderReplies();

    bindModals();
    setTab('quote');

    /* 폰트 로딩 후 미리보기 크기·글자 폭 재계산 */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { fitPreview(); });
    }
    window.__BIZ_READY = true;
  }

  window.BIZ_APP = {
    state: state,
    setTab: setTab,
    setZoom: setZoom,
    renderQuote: renderQuote,
    renderReplies: renderReplies,
    fitPreview: fitPreview,
    toast: toast
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
