/* ==========================================================================
   🧳 번제로 — 맞춤 여행지 추천 · 준비물·기내반입 체크 (app.js)
   100% 브라우저 로컬. 입력·체크 상태는 localStorage에만 저장합니다.
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.TRAVEL_DATA;
  if (!DATA) return;

  var STORAGE_KEY = 'bunzero-travel-pick-v1';
  var SCHEDULES = [
    { id: 'day', label: '당일치기', sub: '하루로 충분' },
    { id: '1n', label: '1박2일', sub: '주말·짧은 휴가' },
    { id: '2n', label: '2박3일', sub: '가장 흔한 여행' },
    { id: '4p', label: '4일 이상', sub: '여유·장거리' }
  ];
  var COMPANIONS = [
    { id: 'solo', label: '혼자', sub: '나만의 여행' },
    { id: 'couple', label: '커플·친구', sub: '2인 이상' },
    { id: 'parents', label: '부모님 효도', sub: '편안함 우선' },
    { id: 'family', label: '아이 동반 가족', sub: '안전·편의' }
  ];
  var VIBES = [
    { id: 'sea', label: '바다·휴양', sub: '해변·물놀이' },
    { id: 'food', label: '맛집·먹방', sub: '먹거리 중심' },
    { id: 'city', label: '도시·야경·쇼핑', sub: '번화가·야경' },
    { id: 'nature', label: '자연·힐링', sub: '산·숲·힐링' },
    { id: 'value', label: '가성비', sub: '가볍게 지갑 열기' }
  ];
  var REGIONS = [
    { id: 'all', label: '전체', sub: '국내 + 해외' },
    { id: 'domestic', label: '국내', sub: '18곳' },
    { id: 'overseas', label: '해외', sub: '14곳' }
  ];

  var DEFAULTS = {
    tab: 'pick',
    region: 'all',
    schedule: '1n',
    companion: 'couple',
    vibe: 'food',
    expanded: false,
    checkRegion: 'domestic',
    checks: { domestic: {}, overseas: {} }
  };

  function loadState() {
    var s = JSON.parse(JSON.stringify(DEFAULTS));
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return s;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return s;
      if (saved.tab === 'pick' || saved.tab === 'pack') s.tab = saved.tab;
      if (saved.region === 'all' || saved.region === 'domestic' || saved.region === 'overseas') s.region = saved.region;
      if (SCHEDULES.some(function (x) { return x.id === saved.schedule; })) s.schedule = saved.schedule;
      if (COMPANIONS.some(function (x) { return x.id === saved.companion; })) s.companion = saved.companion;
      if (VIBES.some(function (x) { return x.id === saved.vibe; })) s.vibe = saved.vibe;
      if (saved.checkRegion === 'domestic' || saved.checkRegion === 'overseas') s.checkRegion = saved.checkRegion;
      s.expanded = !!saved.expanded;
      if (saved.checks && typeof saved.checks === 'object') {
        ['domestic', 'overseas'].forEach(function (rg) {
          if (saved.checks[rg] && typeof saved.checks[rg] === 'object') {
            Object.keys(saved.checks[rg]).forEach(function (k) {
              if (saved.checks[rg][k]) s.checks[rg][k] = true;
            });
          }
        });
      }
    } catch (e) { /* 저장소를 쓸 수 없으면 기본값으로 동작 */ }
    return s;
  }

  var state = loadState();

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  /* ------------------------------ 탭 전환 ------------------------------ */
  function setTab(tab) {
    state.tab = tab;
    saveState();
    $all('.tabs .tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    $all('.panel').forEach(function (p) {
      if (p.id === 'panel-' + tab) p.removeAttribute('hidden');
      else p.setAttribute('hidden', '');
    });
  }

  /* ------------------------------ 탭 1: 추천 ------------------------------ */
  function labelOf(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].label;
    return id;
  }

  function scoreDest(d) {
    var s = (d.s[state.schedule] || 0) * 3 + (d.c[state.companion] || 0) * 3 + (d.v[state.vibe] || 0) * 4;
    return { raw: s, pct: Math.round(s / 50 * 100) };
  }

  function rankedDestinations() {
    var list = DATA.destinations.filter(function (d) {
      return state.region === 'all' || d.region === state.region;
    }).map(function (d, i) {
      var sc = scoreDest(d);
      return { d: d, raw: sc.raw, pct: sc.pct, idx: i };
    });
    list.sort(function (a, b) {
      if (b.raw !== a.raw) return b.raw - a.raw;
      if (b.d.pop !== a.d.pop) return b.d.pop - a.d.pop;
      return a.idx - b.idx;
    });
    return list;
  }

  function metaRow(icon, label, value, cls) {
    return '<div class="' + (cls || '') + '"><span>' + icon + ' ' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }

  function destCard(item, rank) {
    var d = item.d;
    var isTop = rank === 1;
    var matchCls = item.pct >= 80 ? '' : (item.pct >= 60 ? ' mid' : ' low');
    var courses = d.course.map(function (c) {
      return '<li><b>' + esc(c.t) + '</b><span>' + esc(c.d) + '</span></li>';
    }).join('');
    var flagTag = d.region === 'domestic'
      ? '<span class="region-badge dom">국내</span>'
      : '<span class="region-badge ovs">해외</span>';
    var entry = d.entry ? '<p class="entry-box"><b>🛂 입국·전자허가</b> · ' + esc(d.entry) + '</p>' : '';
    return '' +
      '<article class="dcard' + (isTop ? ' top1' : '') + '">' +
        '<div class="dcard-head">' +
          '<span class="rank" aria-label="' + rank + '위">' + rank + '</span>' +
          '<div class="dcard-title">' +
            '<h3><span class="flag" aria-hidden="true">' + d.flag + '</span>' + esc(d.name) + ' ' + flagTag + '</h3>' +
            '<p class="dcard-area">' + esc(d.area) + ' · 궁합 ' + item.pct + '%</p>' +
          '</div>' +
          '<span class="match' + matchCls + '" aria-label="조건 궁합 ' + item.pct + '%"><b>' + item.pct + '</b><span>% 궁합</span></span>' +
        '</div>' +
        '<p class="dcard-one">' + esc(d.one) + '</p>' +
        '<div class="meta-grid">' +
          metaRow('💰', '예상 경비 (1인)', d.cost.total, 'cost') +
          metaRow('🗓️', '베스트 시즌', d.best) +
          metaRow('🚆', '교통 (대략)', d.cost.transport) +
          metaRow('🛏️', '숙소 (대략)', d.cost.stay) +
        '</div>' +
        '<div class="course-box">' +
          '<h4>📍 추천 핵심 코스 3곳</h4>' +
          '<ol>' + courses + '</ol>' +
        '</div>' +
        '<p class="tip-box"><b>⚠️ 주의 팁</b>' + esc(d.tip) + '</p>' +
        entry +
      '</article>';
  }

  function renderPick() {
    var ranked = rankedDestinations();
    var limit = state.expanded ? 10 : 5;
    var shown = ranked.slice(0, limit);

    // 조건 버튼 상태
    $all('.seg-btn[data-group]').forEach(function (b) {
      var g = b.getAttribute('data-group');
      var v = b.getAttribute('data-value');
      b.setAttribute('aria-pressed', state[g] === v ? 'true' : 'false');
    });

    var condText = (state.region === 'all' ? '전체(국내+해외)' : state.region === 'domestic' ? '국내' : '해외') +
      ' · ' + labelOf(SCHEDULES, state.schedule) + ' · ' + labelOf(COMPANIONS, state.companion) + ' · ' + labelOf(VIBES, state.vibe);
    var condEl = $('#pick-cond');
    if (condEl) condEl.innerHTML = '<b>' + esc(condText) + '</b> 조건으로 ' + ranked.length + '곳 중 TOP ' + shown.length + '곳을 골랐습니다.';

    // 조건 안내 (해외 당일치기 등)
    var hintEl = $('#pick-hint');
    if (hintEl) {
      var msg = '';
      if (state.region === 'overseas' && state.schedule === 'day') {
        msg = '🌍 해외 당일치기는 사실상 어렵습니다. 최소 1박2일을 권장합니다 — 아래는 1박 일정에 가장 가까운 참고 순위입니다.';
      } else if (ranked.length && ranked[0].pct < 42) {
        msg = '🤔 선택한 조건과 꼭 맞는 곳이 적습니다. 조건을 하나만 바꿔 보면 더 잘 맞는 여행지가 나옵니다 — 아래는 참고 순위입니다.';
      }
      if (msg) { hintEl.textContent = msg; hintEl.removeAttribute('hidden'); }
      else hintEl.setAttribute('hidden', '');
    }

    var listEl = $('#pick-list');
    if (listEl) {
      listEl.innerHTML = shown.map(function (item, i) { return destCard(item, i + 1); }).join('');
    }

    var moreBtn = $('#pick-more');
    if (moreBtn) {
      if (state.expanded) {
        moreBtn.textContent = '접기 ▲';
        moreBtn.removeAttribute('hidden');
      } else if (ranked.length > 5) {
        moreBtn.textContent = '다음 ' + Math.min(5, ranked.length - 5) + '곳 더 보기 ▼';
        moreBtn.removeAttribute('hidden');
      } else {
        moreBtn.setAttribute('hidden', '');
      }
    }
  }

  /* ------------------------------ 탭 2: 준비물 체크리스트 ------------------------------ */
  function checklistGroups(region) {
    var common = DATA.checklist.common || [];
    var extra = DATA.checklist[region] || [];
    return common.concat(extra);
  }

  function checklistProgress(region) {
    var total = 0, done = 0;
    checklistGroups(region).forEach(function (g) {
      g.items.forEach(function (it) {
        total++;
        if (state.checks[region][it.id]) done++;
      });
    });
    return { total: total, done: done };
  }

  function renderChecklist() {
    var region = state.checkRegion;
    $all('.ck-region-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-ckregion') === region ? 'true' : 'false');
    });

    var saved = state.checks[region] || {};
    var html = checklistGroups(region).map(function (g) {
      var items = g.items.map(function (it) {
        var checked = saved[it.id] ? ' checked' : '';
        var hint = it.hint ? '<small>' + esc(it.hint) + '</small>' : '';
        var must = it.must ? '<span class="must">필수</span>' : '';
        return '<li><label class="citem">' +
          '<input type="checkbox" data-cid="' + esc(it.id) + '"' + checked + '>' +
          '<span class="ctext">' + esc(it.t) + hint + '</span>' + must +
          '</label></li>';
      }).join('');
      return '<div class="check-group" data-group="' + esc(g.group) + '">' +
        '<div class="cg-head"><h3>' + esc(g.group) + '</h3><span class="cg-count">0/0</span></div>' +
        '<ul class="check-list">' + items + '</ul></div>';
    }).join('');
    var listEl = $('#ck-list');
    if (listEl) listEl.innerHTML = html;
    updateChecklistProgress();
  }

  function updateChecklistProgress() {
    var region = state.checkRegion;
    $all('#ck-list .check-group').forEach(function (groupEl) {
      var inputs = $all('input[type="checkbox"]', groupEl);
      var done = inputs.filter(function (i) { return i.checked; }).length;
      var badge = $('.cg-count', groupEl);
      if (badge) {
        badge.textContent = done + '/' + inputs.length;
        badge.classList.toggle('all', inputs.length > 0 && done === inputs.length);
      }
    });
    var p = checklistProgress(region);
    var pct = p.total ? Math.round(p.done / p.total * 100) : 0;
    var bar = $('#ck-bar');
    if (bar) bar.style.width = pct + '%';
    var txt = $('#ck-progress-text');
    if (txt) txt.textContent = p.done + ' / ' + p.total + ' (' + pct + '%)';
    var aria = $('#ck-progress');
    if (aria) aria.setAttribute('aria-valuenow', String(pct));
    var note = $('#ck-progress-note');
    if (note) {
      note.textContent = p.done === 0
        ? '체크한 내용은 이 브라우저에 자동 저장됩니다. 필수 배지 항목부터 챙겨 보시기 바랍니다.'
        : (p.done === p.total ? '🎉 준비물을 모두 챙겼습니다! 즐거운 여행 되시기 바랍니다.' : '체크한 내용은 이 브라우저에 자동 저장됩니다 · ' + (p.total - p.done) + '개 남았습니다');
    }
  }

  function setCheck(region, id, on) {
    if (on) state.checks[region][id] = true;
    else delete state.checks[region][id];
    saveState();
    updateChecklistProgress();
  }

  /* ------------------------------ 탭 2: 기내 반입 1초 검색 ------------------------------ */
  var VERDICT_ICON = { cabin: '🛫 기내', check: '🧳 위탁' };
  var POPULAR = ['보조배터리', '전자담배', '면도기', '고데기', '김치', '고추장', '화장품', '삼각대', '라이터', '우산', '칫솔', '치약'];

  function norm(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[·,\-_/()]/g, '');
  }

  function cabinHaystack(it) {
    return norm([it.name, it.aliases, it.cat, it.detail, it.tip].join(' '));
  }

  function searchCabin(query) {
    var q = norm(query);
    if (!q) return [];
    var tokens = q.split(/\s+/).filter(Boolean);
    var scored = [];
    DATA.cabin.forEach(function (it, i) {
      var hay = cabinHaystack(it);
      var nameNorm = norm(it.name);
      var aliasNorm = norm(it.aliases);
      if (!tokens.every(function (t) { return hay.indexOf(t) !== -1; })) return;
      var rank = 3;
      if (nameNorm.indexOf(q) !== -1 || q.indexOf(nameNorm) !== -1) rank = 0;
      else if (aliasNorm.indexOf(q) !== -1) rank = 1;
      else if (nameNorm.indexOf(tokens[0]) !== -1) rank = 2;
      scored.push({ it: it, rank: rank, idx: i });
    });
    scored.sort(function (a, b) { return a.rank - b.rank || a.idx - b.idx; });
    return scored.map(function (x) { return x.it; });
  }

  var whCalcHtml = '' +
    '<div class="wh-calc" id="wh-calc">' +
      '<div class="fb-title" style="margin-top:0">🔋 내 보조배터리 용량(Wh) 1초 확인 <span>(mAh × 전압 ÷ 1000)</span></div>' +
      '<div class="wh-grid">' +
        '<div class="wh-field"><label for="wh-mah">배터리 용량 (mAh)</label><input id="wh-mah" type="text" inputmode="numeric" value="20000" autocomplete="off" aria-label="보조배터리 용량 mAh"></div>' +
        '<div class="wh-field volts"><label for="wh-volt">전압 (V)</label><select id="wh-volt" aria-label="전압 선택"><option value="3.7" selected>3.7V (일반)</option><option value="3.85">3.85V (고전압)</option><option value="3.8">3.8V</option><option value="3.6">3.6V</option></select></div>' +
        '<div class="wh-field"><label for="wh-wh">제품에 적힌 Wh</label><input id="wh-wh" type="text" inputmode="decimal" placeholder="예: 74" autocomplete="off" aria-label="제품 표기 Wh"></div>' +
      '</div>' +
      '<div class="wh-out" id="wh-out" aria-live="polite"><div class="wh-num"><b id="wh-num">74.0</b><span id="wh-unit">Wh</span></div><p class="wh-verdict" id="wh-verdict">✅ 100Wh 이하 — 승인 없이 기내 휴대 가능 (1인 2개까지 · 위탁 불가)</p></div>' +
      '<p class="field-note">※ 제품에 적힌 <b>Wh 표기가 우선</b>입니다. 100Wh≈27,000mAh, 160Wh≈43,000mAh (국토교통부 안내).</p>' +
    '</div>';

  function verdictBadge(kind, status, text) {
    var ico = status === 'ok' ? '✅' : (status === 'cond' ? '⚠️' : '❌');
    return '<span class="verdict ' + status + '">' + VERDICT_ICON[kind] + ' · ' + ico + ' ' + esc(text) + '</span>';
  }

  function cabinCard(it) {
    var wh = it.cta === 'wh' ? whCalcHtml : '';
    return '' +
      '<article class="cabin-card">' +
        '<div class="cabin-head"><h3>' + esc(it.name) + '</h3><span class="cabin-cat">' + esc(it.cat) + '</span></div>' +
        '<div class="verdict-row">' +
          verdictBadge('cabin', it.cabin, it.cabinText) +
          verdictBadge('check', it.check, it.checkText) +
        '</div>' +
        '<p class="cabin-detail">' + esc(it.detail) + '</p>' +
        (it.tip ? '<p class="cabin-tip">💡 ' + esc(it.tip) + '</p>' : '') +
        wh +
      '</article>';
  }

  function renderCabin() {
    var input = $('#cabin-q');
    var q = input ? input.value.trim() : '';
    var resultsEl = $('#cabin-results');
    var emptyEl = $('#cabin-empty');
    var idleEl = $('#cabin-idle');
    if (!resultsEl) return;

    $all('.cabin-chip').forEach(function (c) {
      c.setAttribute('aria-pressed', norm(c.textContent) === norm(q) && q !== '' ? 'true' : 'false');
    });

    if (!q) {
      resultsEl.innerHTML = '';
      resultsEl.setAttribute('hidden', '');
      if (emptyEl) emptyEl.setAttribute('hidden', '');
      if (idleEl) idleEl.removeAttribute('hidden');
      return;
    }
    if (idleEl) idleEl.setAttribute('hidden', '');

    var found = searchCabin(q).slice(0, 8);
    if (!found.length) {
      resultsEl.innerHTML = '';
      resultsEl.setAttribute('hidden', '');
      if (emptyEl) {
        emptyEl.innerHTML = '🔍 <b>“' + esc(q) + '”</b> 검색 결과가 없습니다.<br>다른 이름으로 검색하거나 아래 <b>전체 품목</b>에서 찾아보시기 바랍니다.<br><span style="color:var(--muted)">예: 보조배터리, 전자담배, 면도기, 고데기, 김치, 고추장, 화장품, 삼각대</span>';
        emptyEl.removeAttribute('hidden');
      }
      return;
    }
    if (emptyEl) emptyEl.setAttribute('hidden', '');
    resultsEl.innerHTML = found.map(cabinCard).join('');
    resultsEl.removeAttribute('hidden');
    var wh = $('#wh-calc');
    if (wh) {
      var mah = $('#wh-mah'), volt = $('#wh-volt'), whInput = $('#wh-wh');
      if (mah) mah.addEventListener('input', computeWh);
      if (volt) volt.addEventListener('change', computeWh);
      if (whInput) whInput.addEventListener('input', computeWh);
      computeWh();
    }
  }

  function computeWh() {
    var mahEl = $('#wh-mah'), voltEl = $('#wh-volt'), whEl = $('#wh-wh');
    var out = $('#wh-out'), num = $('#wh-num'), unit = $('#wh-unit'), verdict = $('#wh-verdict');
    if (!out || !num || !verdict) return;
    var mah = mahEl ? parseFloat(String(mahEl.value).replace(/[^0-9.]/g, '')) : NaN;
    var volt = voltEl ? parseFloat(voltEl.value) : 3.7;
    var direct = whEl ? parseFloat(String(whEl.value).replace(/[^0-9.]/g, '')) : NaN;
    var wh;
    if (!isNaN(direct) && direct > 0) wh = direct;
    else if (!isNaN(mah) && mah > 0 && !isNaN(volt) && volt > 0) wh = mah * volt / 1000;
    else wh = NaN;

    out.classList.remove('ok', 'warn', 'bad');
    if (isNaN(wh)) {
      num.textContent = '—';
      if (unit) unit.textContent = 'Wh';
      verdict.textContent = 'mAh(또는 제품 표기 Wh)를 입력하면 1초 만에 판정해 드립니다.';
      return;
    }
    num.textContent = wh.toFixed(1);
    if (unit) unit.textContent = 'Wh';
    if (wh <= 100) {
      out.classList.add('ok');
      verdict.textContent = '✅ 100Wh 이하 — 승인 없이 기내 휴대 가능 (1인 2개까지 · 위탁 불가 · 기내 사용·충전 금지)';
    } else if (wh <= 160) {
      out.classList.add('warn');
      verdict.textContent = '⚠️ 100Wh 초과 ~ 160Wh 이하 — 항공사 승인 필요 (체크인 카운터에서 승인·스티커) · 1인 2개';
    } else {
      out.classList.add('bad');
      verdict.textContent = '❌ 160Wh 초과 — 기내 반입 불가 (위탁도 불가)';
    }
  }

  function renderAllItems() {
    var wrap = $('#all-items-list');
    if (!wrap) return;
    var countEl = $('#all-items-count');
    if (countEl) countEl.textContent = String(DATA.cabin.length);
    wrap.innerHTML = DATA.cabin.map(function (it) {
      return '<button type="button" class="all-chip" data-q="' + esc(it.name) + '">' + esc(it.name) + '</button>';
    }).join('');
  }

  /* ------------------------------ 이벤트 연결 ------------------------------ */
  function bind() {
    // 탭
    $all('.tabs .tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var tabs = $all('.tabs .tab');
        var i = tabs.indexOf(b);
        var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        setTab(next.getAttribute('data-tab'));
        next.focus();
      });
    });

    // 조건 버튼
    $all('.seg-btn[data-group]').forEach(function (b) {
      b.addEventListener('click', function () {
        var g = b.getAttribute('data-group');
        var v = b.getAttribute('data-value');
        if (state[g] === v) return;
        state[g] = v;
        if (g === 'region') state.expanded = false;
        saveState();
        renderPick();
      });
    });

    var moreBtn = $('#pick-more');
    if (moreBtn) moreBtn.addEventListener('click', function () {
      state.expanded = !state.expanded;
      saveState();
      renderPick();
    });
    var resetBtn = $('#pick-reset');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      state.region = DEFAULTS.region; state.schedule = DEFAULTS.schedule;
      state.companion = DEFAULTS.companion; state.vibe = DEFAULTS.vibe;
      state.expanded = false;
      saveState();
      renderPick();
      toast('조건을 처음 상태로 되돌렸습니다');
    });

    // 준비물 지역 토글
    $all('.ck-region-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.checkRegion = b.getAttribute('data-ckregion');
        saveState();
        renderChecklist();
      });
    });
    var ckList = $('#ck-list');
    if (ckList) ckList.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.type !== 'checkbox' || !t.getAttribute('data-cid')) return;
      setCheck(state.checkRegion, t.getAttribute('data-cid'), t.checked);
    });
    var ckReset = $('#ck-reset');
    if (ckReset) ckReset.addEventListener('click', function () {
      state.checks[state.checkRegion] = {};
      saveState();
      renderChecklist();
      toast((state.checkRegion === 'domestic' ? '국내' : '해외') + ' 체크리스트를 모두 해제했습니다');
    });

    // 기내 검색
    var q = $('#cabin-q');
    if (q) q.addEventListener('input', renderCabin);
    var clearBtn = $('#cabin-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      if (q) { q.value = ''; q.focus(); }
      renderCabin();
    });
    $all('.cabin-chip').forEach(function (c) {
      c.addEventListener('click', function () {
        if (!q) return;
        q.value = c.getAttribute('data-q') || c.textContent.trim();
        renderCabin();
        q.focus();
      });
    });
    var allList = $('#all-items-list');
    if (allList) allList.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.all-chip') : null;
      if (!b) return;
      if (q) { q.value = b.getAttribute('data-q'); renderCabin(); }
      var details = b.closest('details');
      if (details) details.open = false;
      var res = $('#cabin-results');
      if (res && res.scrollIntoView) res.scrollIntoView({ block: 'nearest' });
    });
  }

  /* ------------------------------ 시작 ------------------------------ */
  function init() {
    bind();
    renderPick();
    renderChecklist();
    renderAllItems();
    renderCabin();
    setTab(state.tab === 'pack' ? 'pack' : 'pick');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
