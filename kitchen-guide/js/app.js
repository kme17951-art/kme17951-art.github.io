/* ==========================================================================
   🍳 요리 계량·소비기한 1초 검색기 — 동작 (번제로 / 번거로움 ZERO)
   · 3탭: 계량 변환기 / 소비기한·보관법 / 응급복구·꿀팁
   · 상단 통합 실시간 검색창: 단어만 치면 1초 정답 + 팁
   · 100% 브라우저 로컬 처리 (서버 전송 없음)
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- lookup maps ---------- */
  var ingById = {};
  KG_INGREDIENTS.forEach(function (x) { ingById[x.id] = x; });
  var unitById = {};
  KG_UNITS.forEach(function (x) { unitById[x.id] = x; });
  var storageById = {};
  KG_STORAGE.forEach(function (x) { storageById[x.id] = x; });
  var rescueById = {};
  KG_RESCUE.forEach(function (x) { rescueById[x.id] = x; });
  var storageCatById = {};
  KG_STORAGE_CATS.forEach(function (x) { storageCatById[x.id] = x; });
  var rescueCatById = {};
  KG_RESCUE_CATS.forEach(function (x) { rescueCatById[x.id] = x; });

  var TABS = { convert: '🥄 계량 변환기', storage: '🧊 소비기한·보관법', rescue: '🆘 응급복구·꿀팁' };

  /* ---------- state ---------- */
  var state = {
    tab: 'convert',
    ing: 'flour',
    amount: 1,
    unit: 'papercup',
    query: '',
    storageCat: 'all',
    rescueCat: 'all'
  };

  /* ---------- text helpers ---------- */
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\s\u00a0·.,!?~'"()\[\]{}:;\/\\\-_+]+/g, '');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtNum(n) {
    if (!isFinite(n)) return '-';
    if (n >= 100) return String(Math.round(n));
    var r = Math.round(n * 10) / 10;
    return r % 1 === 0 ? String(r) : r.toFixed(1);
  }
  function fmtQty(n) {
    if (!isFinite(n)) return '-';
    if (n >= 100) return String(Math.round(n));
    var r = Math.round(n * 100) / 100;
    if (Math.abs(r - Math.round(r)) < 0.01) return String(Math.round(r));
    return String(r);
  }

  /* ---------- stop words for search tokens ---------- */
  var STOP = {
    '소비기한': 1, '유통기한': 1, '소비': 1, '기한': 1, '유통': 1, '보관법': 1, '보관': 1, '기간': 1,
    '며칠': 1, '얼마나': 1, '얼마': 1, '언제까지': 1, '어떻게': 1, '방법': 1, '되나요': 1, '인가요': 1,
    '은': 1, '는': 1, '이': 1, '가': 1, '을': 1, '를': 1, '요': 1, '때': 1, '꿀팁': 1, '팁': 1,
    '알려줘': 1, '뭐야': 1, '무엇입니까': 1, '에서': 1, '으로': 1, '로': 1, '와': 1, '과': 1, '도': 1, '의': 1,
    '몇': 1, '몇ml': 1, '몇g': 1, '그램': 1, '밀리리터': 1, '컵': 1, '술': 1, '스푼': 1,
    'g': 1, 'ml': 1, 'cc': 1
  };
  function tokenize(q) {
    var parts = String(q || '').toLowerCase().split(/\s+/);
    var out = [];
    parts.forEach(function (p) {
      var n = norm(p);
      if (!n) return;
      if (STOP[n]) return;
      // "1종이컵", "2큰술" 처럼 숫자+단위가 붙은 토큰에서 숫자만 떼어냄
      var stripped = n.replace(/^\d+(?:\.\d+)?/, '');
      if (!stripped) return;
      if (STOP[stripped]) return;
      if (out.indexOf(stripped) === -1) out.push(stripped);
    });
    return out;
  }

  /* ======================================================================
     계량 변환기
     ====================================================================== */
  function computeConv(ing, unit, amt) {
    var a = Number(amt);
    if (!isFinite(a) || a < 0) a = 0;
    var ml, g;
    if (unit.ml == null) { g = a; ml = g / ing.density; }
    else { ml = a * unit.ml; g = ml * ing.density; }
    return { ing: ing, unit: unit, amt: a, ml: ml, g: g };
  }

  function convLine(c) {
    var ing = c.ing, unit = c.unit, amt = c.amt;
    if (unit.ml == null) {
      return ing.short + ' ' + fmtQty(amt) + 'g = 약 ' + fmtQty(c.ml / 180) + '종이컵(' + fmtNum(c.ml) + 'mL)입니다.';
    }
    if (unit.id === 'ml') {
      return ing.short + ' ' + fmtQty(amt) + 'mL = 약 ' + fmtNum(c.g) + 'g입니다.';
    }
    return ing.short + ' ' + fmtQty(amt) + unit.name + ' = 약 ' + fmtNum(c.g) + 'g (' + fmtNum(c.ml) + 'mL)입니다.';
  }

  function renderConverter() {
    var ing = ingById[state.ing] || KG_INGREDIENTS[0];
    var unit = unitById[state.unit] || KG_UNITS[0];
    var rawAmount = state.amount;
    var invalidAmount = rawAmount === null || rawAmount === undefined || rawAmount === '' ||
      !isFinite(Number(rawAmount)) || Number(rawAmount) < 0;
    var amt = invalidAmount ? 0 : Number(rawAmount);

    // ingredient select + hint
    var sel = $('#ing-select');
    if (sel && sel.value !== ing.id) sel.value = ing.id;
    var hint = $('#ing-hint');
    if (hint) {
      hint.innerHTML = '<b>' + ing.emoji + ' ' + esc(ing.name) + '</b> · 1mL = ' + ing.density +
        'g · 종이컵 1컵 ≈ <b>' + fmtNum(180 * ing.density) + 'g</b><br><span>' + esc(ing.tip) + '</span>';
    }
    // amount
    var inp = $('#amt-input');
    if (inp && document.activeElement !== inp) inp.value = invalidAmount ? '' : String(amt);
    // unit buttons
    $$('.unit-btn').forEach(function (b) {
      var on = b.getAttribute('data-unit') === unit.id;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    // 분량이 비었거나 음수면 이전 결과를 지우고 안내 문구만 보여 준다
    if (invalidAmount) {
      var emptyLine = $('#conv-line');
      if (emptyLine) emptyLine.textContent = '분량을 0 이상의 숫자로 입력하면 변환 결과가 여기에 바로 나옵니다.';
      var emptySub = $('#conv-sub');
      if (emptySub) emptySub.textContent = '';
      var emptyGrid = $('#conv-grid');
      if (emptyGrid) emptyGrid.innerHTML = '';
      return;
    }

    var c = computeConv(ing, unit, amt);

    var line = $('#conv-line');
    if (line) line.textContent = convLine(c);
    var sub = $('#conv-sub');
    if (sub) {
      sub.textContent = fmtNum(c.ml) + 'mL · 밥숟가락 ' + fmtQty(c.ml / 15) + '개 · 티스푼 ' + fmtQty(c.ml / 5) + '개 · 종이컵 ' + fmtQty(c.ml / 180) + '컵';
    }

    var grid = $('#conv-grid');
    if (grid) {
      var tiles = [
        { k: '종이컵', n: '180mL', v: fmtQty(c.ml / 180), u: '컵' },
        { k: '계량컵', n: '200mL', v: fmtQty(c.ml / 200), u: '컵' },
        { k: '밥숟가락', n: '1큰술 = 15mL', v: fmtQty(c.ml / 15), u: '개' },
        { k: '티스푼', n: '1작은술 = 5mL', v: fmtQty(c.ml / 5), u: '개' },
        { k: 'mL', n: '부피', v: fmtQty(c.ml), u: 'mL' },
        { k: 'g', n: '무게', v: fmtNum(c.g), u: 'g' }
      ];
      grid.innerHTML = tiles.map(function (t) {
        return '<div class="tile"><span class="t-k">' + t.k + '</span><span class="t-v">' + t.v + '<small>' + t.u + '</small></span><span class="t-n">' + t.n + '</span></div>';
      }).join('');
    }
  }

  function renderRefTable() {
    var body = $('#ref-table-body');
    if (!body) return;
    body.innerHTML = KG_INGREDIENTS.map(function (ing) {
      return '<tr data-ing="' + ing.id + '">' +
        '<th scope="row">' + ing.emoji + ' ' + esc(ing.short) + '</th>' +
        '<td>' + fmtNum(180 * ing.density) + 'g</td>' +
        '<td>' + fmtNum(15 * ing.density) + 'g</td>' +
        '<td>' + fmtNum(5 * ing.density) + 'g</td>' +
        '<td>' + fmtNum(200 * ing.density) + 'g</td>' +
        '</tr>';
    }).join('');
    body.addEventListener('click', function (e) {
      var tr = e.target.closest ? e.target.closest('tr[data-ing]') : null;
      if (!tr) return;
      state.ing = tr.getAttribute('data-ing');
      renderConverter();
      var res = $('#conv-result');
      if (res) res.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function renderIngSelect() {
    var sel = $('#ing-select');
    if (!sel) return;
    sel.innerHTML = KG_INGREDIENTS.map(function (ing) {
      return '<option value="' + ing.id + '">' + ing.emoji + ' ' + esc(ing.name) + '</option>';
    }).join('');
    sel.value = state.ing;
  }

  /* ======================================================================
     소비기한·보관법 카드
     ====================================================================== */
  function storageCard(item) {
    var cat = storageCatById[item.cat];
    var w = item.warn ? '<p class="swarn">⚠️ ' + esc(item.warn) + '</p>' : '';
    return '<article class="scard" data-id="' + item.id + '" data-cat="' + item.cat + '">' +
      '<div class="scard-head"><span class="semoji" aria-hidden="true">' + item.emoji + '</span>' +
      '<div class="scard-ttl"><h3>' + esc(item.name) + '</h3>' +
      '<span class="sbadge">' + cat.emoji + ' ' + cat.name + '</span></div></div>' +
      '<dl class="stimes">' +
      '<div class="stime t-fridge' + (item.fridge === '—' ? ' is-none' : '') + '"><dt>🧊 냉장</dt><dd>' + esc(item.fridge) + '</dd></div>' +
      '<div class="stime t-freezer' + (item.freezer === '—' ? ' is-none' : '') + '"><dt>❄️ 냉동</dt><dd>' + esc(item.freezer) + '</dd></div>' +
      '<div class="stime t-room' + (item.room === '—' ? ' is-none' : '') + '"><dt>🌡️ 실온</dt><dd>' + esc(item.room) + '</dd></div>' +
      '</dl>' +
      '<p class="slabel"><b>소비기한 표시</b> ' + esc(item.label) + ' <span class="sbasis">· ' + esc(item.basis) + '</span></p>' +
      '<p class="stip"><b class="tipb">팁</b> ' + esc(item.tip) + '</p>' + w +
      '</article>';
  }

  function renderStorageCats() {
    var box = $('#storage-cats');
    if (!box) return;
    box.innerHTML = KG_STORAGE_CATS.map(function (c) {
      var on = c.id === state.storageCat;
      return '<button type="button" class="chip" role="button" data-cat="' + c.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        c.emoji + ' ' + c.name + '</button>';
    }).join('');
  }

  function storageHasAll(item, toks) {
    if (!toks.length) return true;
    var hay = norm(item.name + ' ' + (item.aliases || []).join(' ') + ' ' + item.answer + ' ' + item.tip);
    return toks.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function renderStorage() {
    var grid = $('#storage-grid');
    if (!grid) return;
    var toks = tokenize(state.query);
    var html = [], shown = 0;
    KG_STORAGE.forEach(function (item) {
      if (state.storageCat !== 'all' && item.cat !== state.storageCat) return;
      if (toks.length && !storageHasAll(item, toks)) return;
      html.push(storageCard(item));
      shown++;
    });
    grid.innerHTML = html.join('');
    var count = $('#storage-count');
    if (count) count.textContent = shown + '종';
    var empty = $('#storage-empty');
    if (empty) {
      empty.hidden = shown > 0;
      if (shown === 0) {
        var msg = '<p><b>이 탭에는 맞는 식품이 없습니다.</b></p>';
        if (state.query.trim()) msg += '<p class="empty-q">‘' + esc(state.query.trim()) + '’ 검색 결과가 없습니다. 검색어를 지우거나 다른 탭의 1초 정답을 확인해 보시기 바랍니다.</p>';
        msg += '<div class="empty-btns"><button type="button" class="mini-btn" data-clear-q="1">검색어 지우기</button>' +
          (state.query.trim() ? '<button type="button" class="mini-btn mini-go" data-goto-answer="1">1초 정답 보기 ↑</button>' : '') + '</div>';
        empty.innerHTML = msg;
      }
    }
  }

  /* ======================================================================
     응급복구·꿀팁 카드
     ====================================================================== */
  function rescueCard(item) {
    var cat = rescueCatById[item.cat];
    return '<article class="rcard" data-id="' + item.id + '" data-cat="' + item.cat + '">' +
      '<div class="rcard-head"><span class="remoji" aria-hidden="true">' + item.emoji + '</span>' +
      '<h3>' + esc(item.title) + '</h3><span class="rtag">' + cat.emoji + ' ' + cat.name + '</span></div>' +
      '<p class="rline"><b>1초 정답</b> ' + esc(item.line) + '</p>' +
      '<ol class="rsteps">' + item.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="rtip"><b class="tipb tipb-soft">팁</b> ' + esc(item.tip) + '</p>' +
      '</article>';
  }

  function renderRescueCats() {
    var box = $('#rescue-cats');
    if (!box) return;
    box.innerHTML = KG_RESCUE_CATS.map(function (c) {
      var on = c.id === state.rescueCat;
      return '<button type="button" class="chip" role="button" data-cat="' + c.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        c.emoji + ' ' + c.name + '</button>';
    }).join('');
  }

  function rescueHasAll(item, toks) {
    if (!toks.length) return true;
    var hay = norm(item.title + ' ' + (item.keys || []).join(' ') + ' ' + item.line + ' ' + item.tip);
    return toks.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function renderRescue() {
    var grid = $('#rescue-grid');
    if (!grid) return;
    var toks = tokenize(state.query);
    var html = [], shown = 0;
    KG_RESCUE.forEach(function (item) {
      if (state.rescueCat !== 'all' && item.cat !== state.rescueCat) return;
      if (toks.length && !rescueHasAll(item, toks)) return;
      html.push(rescueCard(item));
      shown++;
    });
    grid.innerHTML = html.join('');
    var count = $('#rescue-count');
    if (count) count.textContent = shown + '가지';
    var empty = $('#rescue-empty');
    if (empty) {
      empty.hidden = shown > 0;
      if (shown === 0) {
        var msg = '<p><b>이 탭에는 맞는 꿀팁이 없습니다.</b></p>';
        if (state.query.trim()) msg += '<p class="empty-q">‘' + esc(state.query.trim()) + '’ 검색 결과가 없습니다. 검색어를 지우거나 다른 탭의 1초 정답을 확인해 보시기 바랍니다.</p>';
        msg += '<div class="empty-btns"><button type="button" class="mini-btn" data-clear-q="1">검색어 지우기</button>' +
          (state.query.trim() ? '<button type="button" class="mini-btn mini-go" data-goto-answer="1">1초 정답 보기 ↑</button>' : '') + '</div>';
        empty.innerHTML = msg;
      }
    }
  }

  /* ======================================================================
     검색 점수
     ====================================================================== */
  function scoreStorage(item, toks, qn) {
    var nameN = norm(item.name);
    var score = 0, matched = 0;
    if (qn.length >= 2) {
      if (nameN.indexOf(qn) !== -1 || qn.indexOf(nameN) !== -1) score += 45;
      else if (item.aliases.some(function (a) { var an = norm(a); return an.length >= 2 && (qn.indexOf(an) !== -1 || an.indexOf(qn) !== -1); })) score += 30;
    }
    toks.forEach(function (t) {
      var s = 0;
      if (nameN === t) s = 40;
      else if (nameN.indexOf(t) !== -1) s = 28;
      else if (nameN.length >= 2 && t.indexOf(nameN) !== -1) s = 24;
      else if (item.aliases.some(function (a) { return norm(a) === t; })) s = 30;
      else if (item.aliases.some(function (a) { var an = norm(a); return an.indexOf(t) !== -1 || (an.length >= 2 && t.indexOf(an) !== -1); })) s = 20;
      else if (norm(item.tip + item.answer + item.name).indexOf(t) !== -1) s = 6;
      if (s > 0) { matched++; score += s; }
    });
    if (!toks.length) return score;
    if (matched === 0) return 0;
    if (matched < toks.length) score = score * 0.55;
    return score;
  }

  function scoreRescue(item, toks, qn) {
    var titleN = norm(item.title);
    var score = 0, matched = 0;
    if (qn.length >= 2 && (titleN.indexOf(qn) !== -1 || qn.indexOf(titleN) !== -1)) score += 45;
    toks.forEach(function (t) {
      var s = 0;
      if (titleN === t) s = 40;
      else if (titleN.indexOf(t) !== -1) s = 28;
      else if (titleN.length >= 2 && t.indexOf(titleN) !== -1) s = 24;
      else if ((item.keys || []).some(function (k) { var kn = norm(k); return kn === t || kn.indexOf(t) !== -1 || (kn.length >= 2 && t.indexOf(kn) !== -1); })) s = 18;
      else if (norm(item.line).indexOf(t) !== -1) s = 8;
      else if (norm(item.tip).indexOf(t) !== -1) s = 4;
      if (s > 0) { matched++; score += s; }
    });
    if (!toks.length) return score;
    if (matched === 0) return 0;
    if (matched < toks.length) score = score * 0.55;
    return score;
  }

  /* ---------- 계량 의사 감지 ---------- */
  function detectUnit(qn) {
    if (/계량컵|계량스푼/.test(qn)) return 'cup';
    if (/종이컵/.test(qn)) return 'papercup';
    if (/티스푼|작은술|차스푼|찻숟가락|tsp/.test(qn)) return 'tsp';
    if (/밥숟가락|숟가락|큰술|스푼|tbsp/.test(qn)) return 'spoon';
    if (/밀리리터|ml|cc/.test(qn)) return 'ml';
    if (/그램|g($|[^a-z])|(\d)g/.test(qn)) return 'g';
    if (/컵/.test(qn)) return 'papercup';
    return null;
  }
  function detectIngredient(qn) {
    var best = null, bestLen = 0;
    KG_INGREDIENTS.forEach(function (ing) {
      var cands = [ing.short].concat(ing.keys || []);
      cands.forEach(function (k) {
        var kn = norm(k);
        if (kn.length < 1) return;
        if (qn.indexOf(kn) !== -1 && kn.length > bestLen) { best = ing; bestLen = kn.length; }
      });
    });
    return best;
  }
  function detectAmount(qn) {
    var frac = qn.match(/(\d+)\/(\d+)/);
    if (frac && parseFloat(frac[2]) > 0) {
      var v = parseFloat(frac[1]) / parseFloat(frac[2]);
      if (v > 0 && v <= 100) return v;
    }
    var m = qn.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      var n = parseFloat(m[1]);
      if (isFinite(n) && n > 0 && n <= 1000) return n;
    }
    if (/반\s*[컵술스]|절반/.test(qn)) return 0.5;
    return null;
  }

  function conversionCandidate(qn) {
    var unitId = detectUnit(qn);
    var ing = detectIngredient(qn);
    var convWord = /계량|단위|환산|변환|무게|부피|비중|몇g|몇ml|그램|밀리리터/.test(qn);
    if (!unitId && !convWord) {
      // 단위 없이 재료 이름만: 두 글자 이상 이름 또는 정확히 그 이름("쌀", "물")만 허용
      if (!ing) return null;
      if (norm(ing.short).length < 2 && qn !== norm(ing.short)) return null;
    }
    if (!unitId && !ing && convWord) {
      // "계량" 같은 일반 단어
      return { score: 40, ing: null, unit: null, amt: null, general: true };
    }
    if (!unitId && !ing) return null;
    var amt = detectAmount(qn);
    var hasUnit = !!unitId;
    if (amt == null) amt = 1;
    return {
      score: hasUnit ? (ing ? 60 : 52) : 50,
      ing: ing,
      unit: unitId,
      amt: amt,
      hasUnit: hasUnit,
      general: false
    };
  }

  function buildConversionAnswer(cand) {
    var ing = cand.ing;
    var unitId = cand.unit;
    var amt = cand.amt || 1;

    if (!ing) {
      var u = unitById[unitId || 'papercup'];
      var line, tip, title;
      if (!cand.unit) {
        title = '🥄 요리 계량 단위 기준';
        line = '종이컵 1컵 = 180mL, 계량컵 1컵 = 200mL, 밥숟가락 1큰술 = 15mL, 티스푼 1작은술 = 5mL입니다.';
        tip = '같은 1컵이라도 물 180g, 밀가루 약 101g, 쌀 약 150g으로 재료마다 무게가 다릅니다.';
        unitId = 'papercup';
      } else if (unitId === 'papercup') {
        title = '🥄 종이컵 1컵은 몇 mL?';
        line = '종이컵 1컵 = 180mL입니다. 같은 1컵도 물 180g, 밀가루 약 101g, 쌀 약 150g으로 재료마다 다릅니다.';
        tip = '계량컵은 200mL, 밥숟가락 1큰술은 15mL, 티스푼 1작은술은 5mL입니다.';
      } else if (unitId === 'cup') {
        title = '🥄 계량컵 1컵은 몇 mL?';
        line = '계량컵 1컵 = 200mL입니다. 종이컵(180mL)보다 20mL 큽니다.';
        tip = '밥숟가락으로는 약 13.3큰술, 티스푼으로는 40작은술입니다.';
      } else if (unitId === 'spoon') {
        title = '🥄 밥숟가락 1큰술은 몇 mL?';
        line = '밥숟가락 1큰술 = 15mL입니다. 티스푼 1작은술(5mL)의 3배입니다.';
        tip = '같은 1큰술도 물 15g, 밀가루 약 8g, 꿀 약 21g처럼 재료마다 무게가 다릅니다.';
      } else if (unitId === 'tsp') {
        title = '🥄 티스푼 1작은술은 몇 mL?';
        line = '티스푼 1작은술 = 5mL입니다. 밥숟가락 1/3큰술입니다.';
        tip = '소금·후추·베이킹파우더처럼 적게 넣는 양념에 씁니다.';
      } else if (unitId === 'ml') {
        title = '🥄 mL·cc 부피 기준';
        line = '1mL = 1cc입니다. 물 1mL = 1g이지만 밀가루는 약 0.56g, 식용유는 약 0.92g입니다.';
        tip = 'g으로 바꿀 때는 재료의 비중을 곱합니다. g = mL × 비중.';
      } else {
        title = '⚖️ g(그램) 무게 기준';
        line = '1g은 무게 단위입니다. 물 1g = 1mL, 밀가루 1g ≈ 1.8mL(약 1/3티스푼)입니다.';
        tip = '정확한 베이킹은 저울이 최고! 저울이 없으면 종이컵·밥숟가락 환산을 참고하시기 바랍니다.';
      }
      return {
        type: 'convert',
        badge: '🥄 요리 계량',
        title: title,
        line: line,
        tip: tip,
        tab: 'convert',
        sync: { ing: state.ing, unit: unitId, amount: amt },
        relatedRef: true
      };
    }

    var unit = unitById[unitId || 'papercup'];
    var c = computeConv(ing, unit, amt);
    var line2 = convLine(c);
    var tip2 = ing.tip;
    if (!cand.unit) tip2 = '종이컵 기준입니다. 계량컵(200mL)으로 바꾸려면 위 변환기에서 단위를 눌러 보시기 바랍니다. ' + ing.tip;
    return {
      type: 'convert',
      badge: '🥄 요리 계량',
      title: ing.emoji + ' ' + ing.name + ' · ' + fmtQty(amt) + unit.name,
      line: line2,
      tip: tip2,
      tab: 'convert',
      sync: { ing: ing.id, unit: unit.id, amount: amt },
      relatedRef: false
    };
  }

  /* ======================================================================
     통합 검색 → 1초 정답
     ====================================================================== */
  function updateSearch(rawQuery) {
    var q = rawQuery == null ? '' : String(rawQuery);
    state.query = q;
    var input = $('#q');
    if (input && input.value !== q) input.value = q;
    var clearBtn = $('#q-clear');
    if (clearBtn) clearBtn.hidden = !q.trim();

    var qn = norm(q);
    var toks = tokenize(q);
    var answerBox = $('#answer');
    var body = $('#answer-body');

    if (!qn || !toks.length && !/소비기한|유통기한|보관/.test(qn) && !detectUnit(qn) && !/계량|단위|환산|변환/.test(qn)) {
      // 실질 검색어가 없으면 정답 숨김
      if (answerBox) answerBox.hidden = true;
      if (body) body.innerHTML = '';
      renderStorage();
      renderRescue();
      return;
    }

    // 1) 후보 점수
    var candidates = [];
    KG_STORAGE.forEach(function (item) {
      var s = scoreStorage(item, toks, qn);
      if (s > 0) candidates.push({ type: 'storage', score: s, item: item });
    });
    KG_RESCUE.forEach(function (item) {
      var s = scoreRescue(item, toks, qn);
      if (s > 0) candidates.push({ type: 'rescue', score: s, item: item });
    });
    var conv = conversionCandidate(qn);
    if (conv) candidates.push({ type: 'convert', score: conv.score, cand: conv });

    // 2) 일반 안내(소비기한·유통기한 개념)
    var generic = null;
    if (/소비기한|유통기한|보관/.test(qn) && !candidates.length) {
      generic = {
        type: 'guide',
        badge: '📅 소비기한 제도',
        title: '소비기한과 유통기한, 뭐가 달랍니까?',
        line: '유통기한은 판매할 수 있는 기한, 소비기한은 표시된 보관법을 지켰을 때 안전하게 먹을 수 있는 기한입니다. 2023년 1월 1일부터 소비기한 표시제가 시행됐습니다.',
        tip: '포장에 적힌 소비기한·보관법이 항상 우선! 냉장 우유류는 2031년까지 유통기한 표시입니다.',
        tab: 'storage'
      };
    } else if (generic == null && /계량|단위|환산|변환/.test(qn) && !candidates.length) {
      generic = buildConversionAnswer({ ing: null, unit: null, amt: 1, general: true });
    }

    candidates.sort(function (a, b) { return b.score - a.score; });

    var main = null;
    if (candidates.length) {
      var top = candidates[0];
      if (top.type === 'storage') {
        var it = top.item;
        main = {
          type: 'storage',
          badge: '🧊 소비기한·보관',
          title: it.emoji + ' ' + it.name,
          line: it.answer,
          tip: it.tip,
          tab: 'storage',
          id: it.id
        };
      } else if (top.type === 'rescue') {
        var ri = top.item;
        main = {
          type: 'rescue',
          badge: '🆘 주방 응급복구',
          title: ri.emoji + ' ' + ri.title,
          line: ri.line,
          tip: ri.tip,
          tab: 'rescue',
          id: ri.id
        };
      } else {
        main = buildConversionAnswer(top.cand);
      }
      // related: 나머지 후보 중 다른 항목 3개까지
      var related = [];
      candidates.slice(1).forEach(function (c) {
        if (related.length >= 3) return;
        if (c.type === 'storage') {
          related.push({ tab: 'storage', id: c.item.id, badge: '🧊', title: c.item.emoji + ' ' + c.item.name, sub: c.item.fridge + ' 냉장' });
        } else if (c.type === 'rescue') {
          related.push({ tab: 'rescue', id: c.item.id, badge: '🆘', title: c.item.emoji + ' ' + c.item.title, sub: c.item.line.slice(0, 34) + '…' });
        } else if (c.type === 'convert' && c.cand.ing) {
          related.push({ tab: 'convert', id: '', badge: '🥄', title: c.cand.ing.emoji + ' ' + c.cand.ing.short + ' 계량', sub: '1종이컵 ≈ ' + fmtNum(180 * c.cand.ing.density) + 'g' });
        }
      });
    } else if (generic) {
      main = generic;
    }

    // 3) 계량 결과면 변환기 입력도 같이 맞춰 둠
    if (main && main.type === 'convert' && main.sync) {
      state.ing = main.sync.ing || state.ing;
      state.unit = main.sync.unit || state.unit;
      state.amount = main.sync.amount || 1;
      renderConverter();
    }

    // 4) 정답 렌더
    if (!main) {
      if (answerBox) answerBox.hidden = false;
      if (body) {
        body.innerHTML =
          '<div class="ans-top"><span class="ans-badge">🤔 검색 결과 없음</span><span class="ans-kicker">1초 정답</span></div>' +
          '<p class="ans-line">‘' + esc(q.trim()) + '’에 딱 맞는 답을 못 찾았습니다. <b>종이컵</b>, <b>달걀</b>, <b>찌개</b>처럼 짧게 검색해 보시기 바랍니다.</p>' +
          '<div class="ans-sugs"><span>이렇게 검색해 보시기 바랍니다</span>' +
          '<button type="button" class="mini-btn" data-suggest="종이컵 몇 mL">종이컵 몇 mL</button>' +
          '<button type="button" class="mini-btn" data-suggest="달걀 소비기한">달걀 소비기한</button>' +
          '<button type="button" class="mini-btn" data-suggest="찌개 짤 때">찌개 짤 때</button>' +
          '</div>';
      }
    } else {
      if (answerBox) answerBox.hidden = false;
      var relHtml = '';
      if (main.related_ref && typeof KG_INGREDIENTS !== 'undefined') {
        // 단위 일반 답변일 때: 종이컵·밥숟가락 기준 예시
        relHtml = '';
      }
      if (related && related.length) {
        relHtml = '<div class="ans-related"><span class="ar-k">함께 보기</span>' +
          related.map(function (r) {
            return '<button type="button" class="rel-btn" data-rel-tab="' + r.tab + '" data-rel-id="' + (r.id || '') + '">' +
              '<b>' + r.badge + ' ' + esc(r.title) + '</b><small>' + esc(r.sub) + '</small></button>';
          }).join('') + '</div>';
      }
      var goLabel = main.tab === 'convert' ? '🥄 계량 변환기에서 직접 바꿔 보기' :
        (main.tab === 'storage' ? '🧊 소비기한·보관법 탭에서 보기' : '🆘 응급복구 탭에서 보기');
      if (body) {
        body.innerHTML =
          '<div class="ans-top"><span class="ans-badge">' + main.badge + '</span><span class="ans-kicker">1초 정답</span></div>' +
          '<h2 class="ans-title">' + esc(main.title) + '</h2>' +
          '<p class="ans-line">' + esc(main.line) + '</p>' +
          '<p class="ans-tip"><b>팁</b> ' + esc(main.tip) + '</p>' +
          relHtml +
          '<button type="button" class="ans-go" data-go-tab="' + main.tab + '" data-go-id="' + (main.id || '') + '">' + goLabel + ' →</button>';
      }
    }

    // 5) 탭 목록 필터
    renderStorage();
    renderRescue();
  }

  /* ======================================================================
     탭 전환
     ====================================================================== */
  function setTab(tab, opts) {
    if (!TABS[tab]) tab = 'convert';
    state.tab = tab;
    $$('.tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    ['convert', 'storage', 'rescue'].forEach(function (t) {
      var p = $('#panel-' + t);
      if (p) p.hidden = t !== tab;
    });
    if (opts && opts.scroll) {
      var tabsEl = $('#tabs');
      if (tabsEl) tabsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function flashCard(tab, id) {
    if (!id) return;
    var card = $('#panel-' + tab + ' [data-id="' + id + '"]');
    if (!card) return;
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(function () { card.classList.remove('flash'); }, 1800);
  }

  /* ======================================================================
     이벤트 연결
     ====================================================================== */
  function bind() {
    // chips
    var chipsBox = $('#quick-chips');
    if (chipsBox) {
      chipsBox.innerHTML = KG_CHIPS.map(function (c) {
        return '<button type="button" class="chip qchip" data-q="' + esc(c.q) + '" data-tab="' + c.tab + '">🔎 ' + esc(c.label) + '</button>';
      }).join('');
      chipsBox.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.qchip') : null;
        if (!b) return;
        state.storageCat = 'all';
        state.rescueCat = 'all';
        renderStorageCats();
        renderRescueCats();
        setTab(b.getAttribute('data-tab'), { scroll: true });
        updateSearch(b.getAttribute('data-q'));
      });
    }

    // search input
    var input = $('#q');
    if (input) {
      input.addEventListener('input', function () { updateSearch(input.value); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          input.value = '';
          updateSearch('');
        }
      });
    }
    var clearBtn = $('#q-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        var q = $('#q');
        if (q) { q.value = ''; q.focus(); }
        updateSearch('');
      });
    }

    // tabs
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
      b.addEventListener('keydown', function (e) {
        var order = ['convert', 'storage', 'rescue'];
        var i = order.indexOf(state.tab);
        if (e.key === 'ArrowRight') { e.preventDefault(); var n = order[(i + 1) % order.length]; setTab(n); $('.tab[data-tab="' + n + '"]').focus(); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); var p = order[(i + order.length - 1) % order.length]; setTab(p); $('.tab[data-tab="' + p + '"]').focus(); }
      });
    });

    // answer box (delegated)
    var answerBox = $('#answer');
    if (answerBox) {
      answerBox.addEventListener('click', function (e) {
        var t = e.target;
        var rel = t.closest ? t.closest('.rel-btn') : null;
        if (rel) {
          var tab = rel.getAttribute('data-rel-tab');
          var id = rel.getAttribute('data-rel-id');
          state.storageCat = 'all'; state.rescueCat = 'all';
          renderStorageCats(); renderRescueCats();
          if (tab === 'convert') {
            setTab('convert', { scroll: true });
            var res = $('#conv-result');
            if (res) res.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            setTab(tab, { scroll: true });
            window.setTimeout(function () { flashCard(tab, id); }, 320);
          }
          return;
        }
        var go = t.closest ? t.closest('.ans-go') : null;
        if (go) {
          var gtab = go.getAttribute('data-go-tab');
          var gid = go.getAttribute('data-go-id');
          state.storageCat = 'all'; state.rescueCat = 'all';
          renderStorageCats(); renderRescueCats();
          setTab(gtab, { scroll: true });
          if (gtab === 'convert') {
            var cr = $('#conv-result');
            if (cr) cr.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            window.setTimeout(function () { flashCard(gtab, gid); }, 320);
          }
          return;
        }
        var sug = t.closest ? t.closest('[data-suggest]') : null;
        if (sug) updateSearch(sug.getAttribute('data-suggest'));
      });
    }

    // converter controls
    var sel = $('#ing-select');
    if (sel) sel.addEventListener('change', function () { state.ing = sel.value; renderConverter(); });

    var amt = $('#amt-input');
    if (amt) {
      amt.addEventListener('input', function () {
        var raw = String(amt.value).trim();
        var v = parseFloat(raw.replace(',', '.'));
        if (raw === '' || !isFinite(v) || v < 0) {
          state.amount = null;
        } else {
          state.amount = v;
        }
        renderConverter();
      });
      amt.addEventListener('blur', function () {
        var raw = String(amt.value).trim();
        var v = parseFloat(raw.replace(',', '.'));
        if (raw === '' || !isFinite(v) || v < 0) {
          state.amount = null;
        } else {
          state.amount = v;
          amt.value = String(v);
        }
        renderConverter();
      });
    }
    var minus = $('#amt-minus');
    if (minus) minus.addEventListener('click', function () {
      state.amount = Math.max(0, Math.round((Number(state.amount) - (state.amount > 1 ? 1 : 0.5)) * 100) / 100);
      renderConverter();
    });
    var plus = $('#amt-plus');
    if (plus) plus.addEventListener('click', function () {
      state.amount = Math.round((Number(state.amount) + (state.amount >= 1 ? 1 : 0.5)) * 100) / 100;
      renderConverter();
    });

    $$('.unit-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.unit = b.getAttribute('data-unit');
        renderConverter();
      });
    });
    // 빠른 수량 칩
    $$('.amt-quick-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.amount = parseFloat(b.getAttribute('data-amt'));
        renderConverter();
      });
    });

    // category chips (delegated)
    var sc = $('#storage-cats');
    if (sc) sc.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-cat]') : null;
      if (!b) return;
      state.storageCat = b.getAttribute('data-cat');
      renderStorageCats();
      renderStorage();
    });
    var rc = $('#rescue-cats');
    if (rc) rc.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-cat]') : null;
      if (!b) return;
      state.rescueCat = b.getAttribute('data-cat');
      renderRescueCats();
      renderRescue();
    });

    // empty-state buttons (delegated on panels)
    ['#storage-empty', '#rescue-empty'].forEach(function (sel2) {
      var box = $(sel2);
      if (!box) return;
      box.addEventListener('click', function (e) {
        var t = e.target;
        if (t.closest && t.closest('[data-clear-q]')) {
          var q = $('#q');
          if (q) { q.value = ''; }
          var cat = sel2 === '#storage-empty' ? 'storageCat' : 'rescueCat';
          state[cat] = 'all';
          if (sel2 === '#storage-empty') renderStorageCats(); else renderRescueCats();
          updateSearch('');
          return;
        }
        if (t.closest && t.closest('[data-goto-answer]')) {
          var ab = $('#answer');
          if (ab) ab.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });
  }

  /* ---------- init ---------- */
  function init() {
    renderIngSelect();
    renderRefTable();
    renderStorageCats();
    renderRescueCats();
    bind();
    renderConverter();
    renderStorage();
    renderRescue();
    setTab('convert');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
