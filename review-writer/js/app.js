/* ✍️ 배달·영수증·쇼핑 리뷰 3초 대신 써주기 — 동작
 * - 모든 선택·입력은 브라우저 안에서만 문장을 만드는 데 쓰입니다. (서버 전송 없음)
 * - 최근 선택은 이 기기의 localStorage에만 저장합니다.
 */
(function () {
  'use strict';

  var DATA = window.RW_DATA;
  if (!DATA) return;

  var STORE_KEY = 'rw_state_v1';
  var MAX_CHIPS = 5;

  var state = {
    catId: DATA.categories[0].id,
    rating: 5,
    toneId: DATA.tones[0].id,
    chips: [],
    item: '',
    reroll: 0
  };
  var fills = [null, null, null];   // 카드별 "문장 보태기" 횟수
  var current = [];                 // 현재 화면에 그려진 후기 3개 {text}

  /* ---------------------------------------------------------------
   * DOM
   * ------------------------------------------------------------- */
  var elCatGrid = document.getElementById('cat-grid');
  var elItemLabel = document.getElementById('item-label');
  var elItemInput = document.getElementById('item-input');
  var elItemClear = document.getElementById('item-clear');
  var elRatingGrid = document.getElementById('rating-grid');
  var elChipGrid = document.getElementById('chip-grid');
  var elChipCount = document.getElementById('chip-count');
  var elToneGrid = document.getElementById('tone-grid');
  var elOutList = document.getElementById('out-list');
  var elOutSummary = document.getElementById('out-summary');
  var elReroll = document.getElementById('reroll-btn');
  var elToast = document.getElementById('toast');
  var toastTimer = null;

  /* ---------------------------------------------------------------
   * 유틸
   * ------------------------------------------------------------- */
  function getCat(id) {
    for (var i = 0; i < DATA.categories.length; i++) {
      if (DATA.categories[i].id === id) return DATA.categories[i];
    }
    return DATA.categories[0];
  }
  function getTone(id) {
    for (var i = 0; i < DATA.tones.length; i++) {
      if (DATA.tones[i].id === id) return DATA.tones[i];
    }
    return DATA.tones[0];
  }
  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 1900);
  }
  function charCount(s) {
    return Array.from(String(s).trim()).length;
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(arr, rng) {
    if (!arr || !arr.length) return '';
    return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
  }

  /* 한국어 조사 처리: {item:을/를} → 받침 있으면 앞, 없으면 뒤 */
  function lastChar(s) {
    var t = String(s || '').replace(/[\s)\]}」』"'”’.,!?~…]+$/g, '');
    return t ? t.charAt(t.length - 1) : '';
  }
  function batchim(ch) {
    if (!ch) return -1; // 없음
    var code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28;
    if (ch >= '0' && ch <= '9') return '013678'.indexOf(ch) >= 0 ? 1 : 0;
    if (/[a-zA-Z]/.test(ch)) return 'lmnr'.indexOf(ch.toLowerCase()) >= 0 ? 1 : 0;
    return 0;
  }
  function josa(word, withB, withoutB) {
    var c = batchim(lastChar(word));
    if (withB === '으로' && c === 8) return withoutB; // ㄹ 받침은 '로'
    return c > 0 ? withB : withoutB;
  }
  function applyTpl(tpl, item) {
    return tpl.replace(/\{item:([^\/}]+)\/([^}]+)\}/g, function (_, withB, withoutB) {
      return item + josa(item, withB, withoutB);
    }).replace(/\{item\}/g, item);
  }

  /* ---------------------------------------------------------------
   * 상태 저장 (localStorage)
   * ------------------------------------------------------------- */
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        catId: state.catId, rating: state.rating, toneId: state.toneId,
        chips: state.chips, item: state.item
      }));
    } catch (e) { /* 저장이 안 돼도 동작은 그대로 */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return;
      var cat = getCat(s.catId);
      state.catId = cat.id;
      if (s.rating === 5 || s.rating === 4 || s.rating === 3) state.rating = s.rating;
      state.toneId = getTone(s.toneId).id;
      state.item = typeof s.item === 'string' ? s.item.slice(0, 40) : '';
      var valid = cat.chips.map(function (c) { return c.id; });
      state.chips = Array.isArray(s.chips) ? s.chips.filter(function (id, i, a) {
        return valid.indexOf(id) >= 0 && a.indexOf(id) === i;
      }).slice(0, MAX_CHIPS) : [];
    } catch (e) { /* 무시하고 기본값 */ }
  }

  /* ---------------------------------------------------------------
   * 문장 만들기
   * ------------------------------------------------------------- */
  /* 짧고 굵게 2줄 — 첫 줄에 이미 쓴 소재(포장·배달 등)를 두 번째 줄에서 또 쓰지 않게 고른다 */
  function pickShortDetail(cat, chainText, rng) {
    var list = cat.shortDetails.slice();
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    for (var k = 0; k < list.length; k++) {
      var key = list[k].replace(/\s+/g, '').slice(0, 2);
      if (chainText.indexOf(key) < 0) return list[k];
    }
    return list[0];
  }

  function chainOf(normals, T, rng, fallbackPool) {
    if (!normals.length) return pick(fallbackPool[T], rng);
    var out = [];
    for (var i = 0; i < normals.length; i++) {
      var ph = normals[i].ph[T];
      if (i < normals.length - 1) out.push(pick(ph.link.length ? ph.link : ph.solo, rng));
      else out.push(pick(ph.solo, rng));
    }
    return out.join(' ');
  }

  function closingOf(cat, T, closingChips, rng, rating) {
    if (closingChips.length) return pick(closingChips[0].ph[T].solo, rng);
    if (rating === 3) return pick(DATA.neutralClosers[T], rng);
    return pick(cat.closers[T], rng);
  }

  function variantA(cat, T, normals, closing, item, rng, rating) {
    var ch = chainOf(normals, T, rng, cat.fallback);
    var tail = pick(DATA.tails[rating][T], rng);
    if (T === 'short') {
      var l1 = item ? applyTpl(pick(cat.shortItemTpl, rng), item) : pick(cat.shortOpeners, rng);
      var l2 = ch + '. ' + closing;
      return l1 + '\n' + l2;
    }
    var lead = item ? applyTpl(pick(cat.itemTpl, rng), item) : pick(cat.openers[T], rng);
    return [lead, ch, tail, closing].join(' ');
  }

  function variantB(cat, T, normals, closing, item, rng, rating) {
    var tail = pick(DATA.tails[rating][T], rng);
    if (T === 'short') {
      var l1 = chainOf(normals, T, rng, cat.fallback);
      var l2 = pickShortDetail(cat, l1, rng) + '. ' + closing;
      return l1 + '\n' + l2;
    }
    var lead = item ? applyTpl(pick(cat.itemTplB, rng), item) : pick(cat.openers[T], rng);

    var firstSolo, rest = '';
    if (!normals.length) {
      firstSolo = pick(cat.fallback[T], rng);
    } else {
      firstSolo = pick(normals[0].ph[T].solo, rng);
      if (normals.length > 1) rest = chainOf(normals.slice(1), T, rng, cat.fallback);
    }
    var detail = pick(cat.details[T], rng);
    return [lead, firstSolo, detail, rest, tail, closing].filter(Boolean).join(' ');
  }

  function variantC(cat, T, normals, closing, item, rng, rating) {
    var tail = pick(DATA.tails[rating][T], rng);
    if (T === 'short') {
      var l1 = chainOf(normals, T, rng, cat.fallback);
      if (tail && tail !== closing) l1 += ' ' + tail;
      return l1 + '\n' + closing;
    }
    var ch = chainOf(normals, T, rng, cat.fallback);
    if (rating < 5 || T === 'warm') return ch + ' ' + tail + ' ' + closing;
    return ch + ' ' + closing;
  }

  function generate() {
    var cat = getCat(state.catId);
    var tone = getTone(state.toneId);
    var T = tone.id;
    var item = state.item.replace(/\s+/g, ' ').trim().slice(0, 40);

    var selected = [];
    for (var i = 0; i < state.chips.length; i++) {
      for (var j = 0; j < cat.chips.length; j++) {
        if (cat.chips[j].id === state.chips[i]) { selected.push(cat.chips[j]); break; }
      }
    }
    var normals = selected.filter(function (c) { return c.kind !== 'closing'; });
    var closings = selected.filter(function (c) { return c.kind === 'closing'; });

    var seed = hashStr([state.catId, state.rating, state.toneId, state.chips.join(','), item, state.reroll].join('|'));
    var rng = mulberry32(seed);

    var closing = closingOf(cat, T, closings, rng, state.rating);
    var texts = [
      variantA(cat, T, normals, closing, item, rng, state.rating),
      variantB(cat, T, normals, closing, item, rng, state.rating),
      variantC(cat, T, normals, closing, item, rng, state.rating)
    ];
    return texts;
  }

  /* ---------------------------------------------------------------
   * 렌더 — 1단계 카테고리
   * ------------------------------------------------------------- */
  function renderCats() {
    elCatGrid.innerHTML = '';
    DATA.categories.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat';
      b.setAttribute('aria-pressed', c.id === state.catId ? 'true' : 'false');
      b.setAttribute('data-cat', c.id);
      b.setAttribute('data-gc', 'review_cat');
      b.setAttribute('data-gc-title', '리뷰 종류: ' + c.short);

      var em = document.createElement('span');
      em.className = 'em';
      em.setAttribute('aria-hidden', 'true');
      em.textContent = c.emoji;

      var tx = document.createElement('span');
      tx.className = 'cat-tx';
      var nm = document.createElement('b');
      nm.textContent = c.name;
      var sb = document.createElement('span');
      sb.className = 'd';
      sb.textContent = c.sub;
      tx.appendChild(nm);
      tx.appendChild(sb);

      b.appendChild(em);
      b.appendChild(tx);
      b.addEventListener('click', function () {
        if (state.catId === c.id) return;
        state.catId = c.id;
        state.chips = [];
        state.reroll = 0;
        fills = [null, null, null];
        save();
        renderCats();
        renderItemField();
        renderChips();
        renderOutput();
      });
      elCatGrid.appendChild(b);
    });
  }

  function renderItemField() {
    var cat = getCat(state.catId);
    elItemLabel.textContent = cat.itemLabel;
    elItemInput.placeholder = cat.itemPlaceholder;
    if (elItemInput.value !== state.item) elItemInput.value = state.item;
    elItemClear.hidden = !state.item;
  }

  /* ---------------------------------------------------------------
   * 렌더 — 별점
   * ------------------------------------------------------------- */
  function renderRatings() {
    elRatingGrid.innerHTML = '';
    DATA.ratings.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rate';
      b.setAttribute('aria-pressed', r.v === state.rating ? 'true' : 'false');
      b.setAttribute('data-rating', String(r.v));
      b.setAttribute('data-gc', 'review_rating');
      b.setAttribute('data-gc-title', '별점: ' + r.label);
      var st = document.createElement('span');
      st.className = 'stars';
      st.setAttribute('aria-hidden', 'true');
      st.textContent = r.stars;
      var lb = document.createElement('b');
      lb.textContent = r.label;
      b.appendChild(st);
      b.appendChild(lb);
      b.addEventListener('click', function () {
        if (state.rating === r.v) return;
        state.rating = r.v;
        fills = [null, null, null];
        save();
        renderRatings();
        renderOutput();
      });
      elRatingGrid.appendChild(b);
    });
  }

  /* ---------------------------------------------------------------
   * 렌더 — 장점 칩
   * ------------------------------------------------------------- */
  function renderChips() {
    var cat = getCat(state.catId);
    elChipGrid.innerHTML = '';
    cat.chips.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      var on = state.chips.indexOf(c.id) >= 0;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('data-chip', c.id);
      b.setAttribute('data-gc', 'review_chip');
      b.setAttribute('data-gc-title', '장점 칩: ' + c.label);
      b.textContent = c.label;
      b.addEventListener('click', function () {
        var idx = state.chips.indexOf(c.id);
        if (idx >= 0) {
          state.chips.splice(idx, 1);
        } else {
          if (state.chips.length >= MAX_CHIPS) {
            toast('장점은 최대 ' + MAX_CHIPS + '개까지 고를 수 있습니다');
            return;
          }
          state.chips.push(c.id);
        }
        fills = [null, null, null];
        save();
        renderChips();
        renderOutput();
      });
      elChipGrid.appendChild(b);
    });
    elChipCount.textContent = state.chips.length + ' / ' + MAX_CHIPS + ' 선택';
  }

  /* ---------------------------------------------------------------
   * 렌더 — 말투
   * ------------------------------------------------------------- */
  function renderTones() {
    elToneGrid.innerHTML = '';
    DATA.tones.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tone';
      b.setAttribute('aria-pressed', t.id === state.toneId ? 'true' : 'false');
      b.setAttribute('data-tone', t.id);
      b.setAttribute('data-gc', 'review_tone');
      b.setAttribute('data-gc-title', '말투: ' + t.name);

      var em = document.createElement('span');
      em.className = 't-em';
      em.setAttribute('aria-hidden', 'true');
      em.textContent = t.emoji;
      var tx = document.createElement('span');
      var bd = document.createElement('b');
      bd.textContent = t.name;
      var d = document.createElement('span');
      d.className = 'd';
      d.textContent = t.desc;
      tx.appendChild(bd);
      tx.appendChild(d);

      b.appendChild(em);
      b.appendChild(tx);
      b.addEventListener('click', function () {
        if (state.toneId === t.id) return;
        state.toneId = t.id;
        fills = [null, null, null];
        save();
        renderTones();
        renderOutput();
      });
      elToneGrid.appendChild(b);
    });
  }

  /* ---------------------------------------------------------------
   * 렌더 — 결과 3종
   * ------------------------------------------------------------- */
  function liveTextOf(i) {
    var c = current[i];
    if (!c) return '';
    return c.base + (c.fills.length ? ' ' + c.fills.join(' ') : '');
  }

  function badgeHtml(c) {
    var out = [];
    var naver = DATA.thresholds.naver.min, shop = DATA.thresholds.shop.min;
    out.push(c >= naver
      ? '<span class="pill ok">네이버 영수증 ' + naver + '자 ✓</span>'
      : '<span class="pill short">네이버 영수증 ' + naver + '자 · ' + (naver - c) + '자 부족</span>');
    out.push(c >= shop
      ? '<span class="pill ok">쇼핑몰 포토리뷰 ' + shop + '자 ✓</span>'
      : '<span class="pill short">쇼핑몰 포토리뷰 ' + shop + '자 · ' + (shop - c) + '자 부족</span>');
    return out.join('');
  }

  function renderOutput() {
    var cat = getCat(state.catId);
    var tone = getTone(state.toneId);
    var texts = generate();
    current = texts.map(function (t) { return { base: t, fills: [] }; });
    var subs = DATA.variantMeta[tone.id] || DATA.variantMeta.plain;

    elOutSummary.textContent = cat.emoji + ' ' + cat.name + ' · ' + state.rating + '점 · ' + tone.name +
      (state.chips.length ? ' · 장점 ' + state.chips.length + '개' : '');

    elOutList.innerHTML = '';
    texts.forEach(function (text, i) {
      var liveText = liveTextOf(i);
      var cnt = charCount(liveText);

      var card = document.createElement('article');
      card.className = 'rev-card';
      card.setAttribute('data-i', String(i));

      var head = document.createElement('div');
      head.className = 'rev-head';
      var badge = document.createElement('span');
      badge.className = 'rev-badge';
      badge.textContent = '후기 ' + (i + 1);
      var sub = document.createElement('span');
      sub.className = 'rev-sub';
      sub.textContent = subs[i] || '';
      var cntEl = document.createElement('span');
      cntEl.className = 'rev-count';
      cntEl.textContent = cnt + '자';
      head.appendChild(badge);
      head.appendChild(sub);
      head.appendChild(cntEl);

      var p = document.createElement('p');
      p.className = 'rev-text';
      p.id = 'rev-text-' + i;
      p.textContent = liveText;

      var meta = document.createElement('div');
      meta.className = 'rev-meta';
      meta.innerHTML = badgeHtml(cnt);

      var actions = document.createElement('div');
      actions.className = 'rev-actions';

      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'copy-btn';
      copy.setAttribute('data-copy', String(i));
      copy.setAttribute('data-gc', 'review_copy');
      copy.setAttribute('data-gc-title', '후기 복사: ' + (i + 1) + '번');
      copy.textContent = '📋 복사하기';
      copy.addEventListener('click', function () {
        copyText(liveTextOf(i), function () {
          copy.classList.add('done');
          copy.textContent = '✓ 복사됨';
          toast('복사했습니다! 리뷰창에 붙여넣기(Ctrl+V) 하시기 바랍니다.');
          setTimeout(function () {
            copy.classList.remove('done');
            copy.textContent = '📋 복사하기';
          }, 1600);
        });
      });

      var fill = document.createElement('button');
      fill.type = 'button';
      fill.className = 'fill-btn';
      fill.setAttribute('data-fill', String(i));
      fill.setAttribute('data-gc', 'review_fill');
      fill.setAttribute('data-gc-title', '후기 문장 보태기: ' + (i + 1) + '번');
      var needMore = cnt < cat.threshold;
      fill.hidden = !needMore;
      fill.textContent = '+' + cat.threshold + '자까지 문장 보태기';
      fill.addEventListener('click', function () {
        var c = current[i];
        if (c.fills.length >= cat.fillers.length) { toast('더 보탤 문장이 없습니다'); return; }
        // 아직 안 쓴 다음 문장을 하나 보탠다
        c.fills.push(cat.fillers[c.fills.length]);
        var nt = liveTextOf(i);
        var nc = charCount(nt);
        p.textContent = nt;
        cntEl.textContent = nc + '자';
        meta.innerHTML = badgeHtml(nc);
        fill.hidden = nc >= cat.threshold;
      });

      actions.appendChild(copy);
      actions.appendChild(fill);

      card.appendChild(head);
      card.appendChild(p);
      card.appendChild(meta);
      card.appendChild(actions);
      elOutList.appendChild(card);
    });
  }

  /* ---------------------------------------------------------------
   * 복사
   * ------------------------------------------------------------- */
  function copyText(text, onDone) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) onDone();
        else toast('복사가 안 됐습니다. 문장을 길게 눌러 복사하시기 바랍니다.');
      } catch (e) {
        toast('복사가 안 됐습니다. 문장을 길게 눌러 복사하시기 바랍니다.');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onDone, fallback);
    } else {
      fallback();
    }
  }

  /* ---------------------------------------------------------------
   * 이벤트 연결 + 시작
   * ------------------------------------------------------------- */
  elItemInput.addEventListener('input', function () {
    state.item = elItemInput.value.slice(0, 40);
    fills = [null, null, null];
    elItemClear.hidden = !state.item;
    save();
    renderOutput();
  });
  elItemInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); elItemInput.blur(); }
  });
  elItemClear.addEventListener('click', function () {
    state.item = '';
    elItemInput.value = '';
    elItemClear.hidden = true;
    fills = [null, null, null];
    save();
    renderOutput();
    elItemInput.focus();
  });
  if (elReroll) {
    elReroll.addEventListener('click', function () {
      state.reroll = (state.reroll + 1) % 997;
      fills = [null, null, null];
      renderOutput();
      toast('문장 구조를 바꿔 3개를 다시 만들었습니다');
    });
  }

  load();
  renderCats();
  renderItemField();
  renderRatings();
  renderChips();
  renderTones();
  renderOutput();
})();
