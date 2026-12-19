/* ==========================================================================
   🧾 모임 더치페이·회비 1초 정산기 — 번제로
   1) 탭 1 ⚡ 빠른 1/N 더치페이: 총액·인원·술/추가 항목 분리·단위 정리 → 카톡 문구
   2) 탭 2 🍻 차수별·참석자별 정산: 참석자·항목·결제자·참석 여부 → 상계·최소 이체
   모든 계산·저장은 브라우저 안에서만 처리합니다. (서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var LS_KEY = 'bunzero.dutchPay.v1';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var fmt = function (n) { return Math.round(n).toLocaleString('ko-KR'); };
  var fmtExact = function (n) {
    var r = Math.round(n * 100) / 100;
    if (Math.abs(r - Math.round(r)) < 1e-9) return fmt(r);
    return r.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  };
  var num = function (v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v == null ? '' : v).replace(/,/g, '').trim();
    if (!s) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  var PEOPLE_EMOJI = ['🙂', '😎', '🐱', '🐶', '🦊', '🐻', '🐰', '🐼', '🐯', '🐨', '🐵', '🦁', '🐸', '🐷', '🐔', '🦄', '🐧', '🐙', '🦉', '🐢'];

  // ─────────── 기본값(예시) ───────────
  function defaults() {
    return {
      tab: 'quick',
      total: '315000', count: '4',
      extraOn: true, extraName: '술값', extraAmount: '120000', extraCount: '2',
      roundUnit: 100, roundMode: 'ceil',
      participants: ['철수', '영희', '민수', '지수'],
      items: [
        { id: 'it1', name: '1차 고깃집', amount: '120000', payer: '철수', members: ['철수', '영희', '민수', '지수'] },
        { id: 'it2', name: '2차 호프', amount: '48000', payer: '영희', members: ['철수', '영희', '민수'] }
      ],
      acct: { bank: '', number: '', holder: '' }
    };
  }

  // ─────────── 상태 불러오기 ───────────
  var state = defaults();
  var seq = 2;

  (function loadState() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || typeof saved !== 'object') return;

    if (saved.tab === 'split' || saved.tab === 'quick') state.tab = saved.tab;
    ['total', 'count', 'extraName', 'extraAmount', 'extraCount'].forEach(function (k) {
      if (typeof saved[k] === 'string' || typeof saved[k] === 'number') state[k] = String(saved[k]);
    });
    if (typeof saved.extraOn === 'boolean') state.extraOn = saved.extraOn;
    if ([1, 10, 100, 1000].indexOf(saved.roundUnit) >= 0) state.roundUnit = saved.roundUnit;
    if (['ceil', 'floor', 'round'].indexOf(saved.roundMode) >= 0) state.roundMode = saved.roundMode;

    if (Array.isArray(saved.participants)) {
      var ps = [];
      saved.participants.forEach(function (x) {
        if (typeof x !== 'string') return;
        var nm = x.trim().slice(0, 15);
        if (nm && ps.indexOf(nm) < 0 && ps.length < 20) ps.push(nm);
      });
      if (ps.length) state.participants = ps;
    }

    if (Array.isArray(saved.items)) {
      var its = [];
      var usedIds = {};
      saved.items.slice(0, 30).forEach(function (it, i) {
        if (!it || typeof it !== 'object') return;
        var members = Array.isArray(it.members)
          ? state.participants.filter(function (p) { return it.members.indexOf(p) >= 0; })
          : state.participants.slice();
        var payer = (typeof it.payer === 'string' && state.participants.indexOf(it.payer) >= 0) ? it.payer : (state.participants[0] || '');
        var id = (typeof it.id === 'string' && /^it\d+$/.test(it.id) && !usedIds[it.id]) ? it.id : 'it' + (i + 1);
        while (usedIds[id]) { id = 'it' + (parseInt(id.replace('it', ''), 10) + 1); }
        usedIds[id] = true;
        its.push({
          id: id,
          name: typeof it.name === 'string' ? it.name.slice(0, 24) : '',
          amount: (typeof it.amount === 'string' || typeof it.amount === 'number') ? String(it.amount) : '',
          payer: payer,
          members: members
        });
      });
      state.items = its;
    }

    if (saved.acct && typeof saved.acct === 'object') {
      state.acct = {
        bank: typeof saved.acct.bank === 'string' ? saved.acct.bank.slice(0, 20) : '',
        number: typeof saved.acct.number === 'string' ? saved.acct.number.slice(0, 34) : '',
        holder: typeof saved.acct.holder === 'string' ? saved.acct.holder.slice(0, 20) : ''
      };
    }

    state.items.forEach(function (it) {
      var m = /^it(\d+)$/.exec(it.id);
      if (m) seq = Math.max(seq, parseInt(m[1], 10));
    });
  })();

  function persist() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* 저장 실패해도 화면은 그대로 */ }
  }

  function nextItemId() {
    seq += 1;
    return 'it' + seq;
  }

  // ─────────── 공통 UI ───────────
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2000);
  }

  function copyText(txt, okMsg) {
    var done = function () { toast(okMsg || '복사했습니다 📋'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else fallbackCopy(txt, done);
  }
  function fallbackCopy(txt, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) done(); else toast('복사가 안 되면 미리보기 문구를 직접 복사하시기 바랍니다');
    } catch (e) { toast('복사가 안 되면 미리보기 문구를 직접 복사하시기 바랍니다'); }
  }

  // ─────────── 탭 ───────────
  var tabBtns = Array.prototype.slice.call(document.querySelectorAll('.tabs .tab-btn'));
  function showTab(key, doPersist) {
    if (key !== 'split') key = 'quick';
    state.tab = key;
    tabBtns.forEach(function (b) {
      var on = b.getAttribute('data-tab') === key;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    var pq = $('panel-quick'), ps = $('panel-split');
    if (pq) pq.hidden = key !== 'quick';
    if (ps) ps.hidden = key !== 'split';
    if (doPersist !== false) persist();
    if (key === 'quick') renderQuick(); else renderSplitResult();
  }
  tabBtns.forEach(function (b, i) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    b.addEventListener('keydown', function (e) {
      var next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabBtns.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabBtns.length - 1;
      if (next < 0) return;
      e.preventDefault();
      tabBtns[next].focus();
      showTab(tabBtns[next].getAttribute('data-tab'));
    });
  });

  // ==========================================================================
  //  탭 1 — ⚡ 빠른 1/N 더치페이
  // ==========================================================================
  function unitLabel(u) { return u === 1 ? '1원 그대로' : (u === 10 ? '10원' : u === 100 ? '100원' : '1,000원') + ' 단위'; }
  function modeLabel(m) { return m === 'ceil' ? '올림' : m === 'floor' ? '내림' : '반올림'; }
  function extraEmoji(name) { return /술|맥주|소주|호프|와인|하이볼|칵테일|주류/.test(String(name || '')) ? '🍺' : '➕'; }

  function roundWon(x, unit, mode) {
    if (unit <= 1) return Math.round(x);
    var r = Math.round(x * 100) / 100; // 부동소수점 오차 제거
    if (mode === 'ceil') return Math.ceil(r / unit) * unit;
    if (mode === 'floor') return Math.floor(r / unit) * unit;
    return Math.round(r / unit) * unit;
  }

  // '1원 그대로' 모드: 나누어떨어지지 않는 나머지 1원을 앞사람부터 1원씩 배분해 합계가 딱 맞도록
  function splitExact(amount, count) {
    var low = Math.floor(amount / count);
    var rem = amount - low * count;
    var arr = [];
    for (var i = 0; i < count; i++) arr.push(low + (i < rem ? 1 : 0));
    return arr;
  }
  function tiersOf(arr) {
    var map = {}, keys = [];
    arr.forEach(function (v) {
      if (!Object.prototype.hasOwnProperty.call(map, v)) { map[v] = 0; keys.push(v); }
      map[v] += 1;
    });
    keys.sort(function (a, b) { return b - a; });
    return keys.map(function (v) { return { amt: v, count: map[v] }; });
  }
  function tierLine(tiers) {
    return tiers.map(function (t) { return fmt(t.amt) + '원 ' + t.count + '명'; }).join(' · ');
  }
  function perPersonText(tiers) {
    if (!tiers.length) return '0원';
    if (tiers.length === 1) return '1인당 ' + fmt(tiers[0].amt) + '원';
    return tierLine(tiers);
  }
  function shareText(arr) {
    if (!arr.length) return '0원';
    var t = tiersOf(arr);
    if (t.length === 1) return fmt(t[0].amt) + '원';
    return fmt(t[t.length - 1].amt) + '~' + fmt(t[0].amt) + '원';
  }
  function bigValHtml(tiers) {
    if (!tiers.length) return '<div class="v">0<small>원</small></div>';
    if (tiers.length === 1) return '<div class="v">' + fmt(tiers[0].amt) + '<small>원</small></div>';
    return '<div class="v">' + fmt(tiers[tiers.length - 1].amt) + '~' + fmt(tiers[0].amt) + '<small>원</small></div>';
  }

  function computeQuick() {
    var total = Math.max(0, Math.round(num(state.total) || 0));
    var n = clamp(Math.round(num(state.count) || 1), 1, 99);
    var extraOn = !!state.extraOn;
    var exName = String(state.extraName || '').trim().slice(0, 14) || '추가 항목';
    var rawExtraAmt = extraOn ? Math.max(0, Math.round(num(state.extraAmount) || 0)) : 0;
    var clamped = rawExtraAmt > total;
    var extraAmt = Math.min(rawExtraAmt, total);
    var m = clamp(Math.round(num(state.extraCount) || 1), 1, n);
    var baseTotal = total - extraAmt;
    var rawBase = baseTotal / n;
    var rawExtra = extraOn ? extraAmt / m : 0;
    var unit = state.roundUnit, mode = state.roundMode;
    var exact = unit <= 1;
    var aCount = extraOn ? n - m : n;
    var bCount = extraOn ? m : 0;

    var baseShares = exact ? splitExact(baseTotal, n) : null;
    var extraShares = exact && extraOn ? splitExact(extraAmt, m) : null;
    var baseRounded = exact ? Math.floor(rawBase) : roundWon(rawBase, unit, mode);
    var extraRounded = exact ? Math.floor(rawExtra) : (extraOn ? roundWon(rawExtra, unit, mode) : 0);
    var baseRem = exact ? (baseTotal - baseRounded * n) : 0;
    var extraRem = exact && extraOn ? (extraAmt - extraRounded * m) : 0;

    // 1번부터 m번까지가 추가 항목을 나눠 내는 사람
    var amounts = [];
    for (var i = 0; i < n; i++) {
      var amt = exact ? baseShares[i] : baseRounded;
      if (extraOn && i < m) amt += exact ? extraShares[i] : extraRounded;
      amounts.push(amt);
    }
    var bArr = extraOn ? amounts.slice(0, m) : [];
    var aArr = extraOn ? amounts.slice(m) : amounts.slice();
    var aTiers = tiersOf(aArr);
    var bTiers = tiersOf(bArr);
    var collected = amounts.reduce(function (s, x) { return s + x; }, 0);
    var diff = collected - total;
    return {
      total: total, n: n, extraOn: extraOn, exName: exName, extraAmt: extraAmt, clamped: clamped,
      m: m, baseTotal: baseTotal, rawBase: rawBase, rawExtra: rawExtra,
      exact: exact, baseRounded: baseRounded, extraRounded: extraRounded, baseRem: baseRem, extraRem: extraRem,
      baseShares: baseShares, extraShares: extraShares, amounts: amounts,
      aTiers: aTiers, bTiers: bTiers, aCount: aCount, bCount: bCount,
      collected: collected, diff: diff, unit: unit, mode: mode
    };
  }

  function accountLine() {
    var a = state.acct || {};
    var bank = String(a.bank || '').trim();
    var no = String(a.number || '').trim();
    var holder = String(a.holder || '').trim();
    if (!bank && !no && !holder) return '';
    var s = [bank, no].filter(Boolean).join(' ');
    if (holder) s += (s ? ' ' : '') + '(' + holder + ')';
    return s;
  }

  function buildQuickText(q) {
    if (q.total <= 0) return '총 결제 금액을 입력하면 여기에 카톡에 붙여넣을 정산 문구가 만들어집니다.';
    var L = [];
    L.push('🧾 더치페이 정산 · 총 ' + fmt(q.total) + '원 / ' + q.n + '명');
    L.push('');
    var em = extraEmoji(q.exName);
    if (!q.extraOn) {
      L.push('💰 ' + perPersonText(q.aTiers));
    } else if (q.aCount === 0) {
      L.push(em + ' ' + q.exName + ' 포함 · ' + q.n + '명 전원 · ' + perPersonText(q.bTiers));
    } else {
      L.push(em + ' ' + q.exName + ' 내는 분 ' + q.bCount + '명 → ' + perPersonText(q.bTiers));
      L.push('🙂 기본만 내는 분 ' + q.aCount + '명 → ' + perPersonText(q.aTiers));
    }
    L.push('');
    L.push('[계산]');
    var l1 = '· 기본 ' + fmt(q.baseTotal) + '원 ÷ ' + q.n + '명 = ' + fmtExact(q.rawBase) + '원';
    if (q.exact) {
      if (q.baseRem > 0) l1 += ' → ' + fmt(q.baseRounded + 1) + '원 ' + q.baseRem + '명 · ' + fmt(q.baseRounded) + '원 ' + (q.n - q.baseRem) + '명 (나머지 ' + fmt(q.baseRem) + '원 배분)';
    } else if (q.baseRounded !== q.rawBase) {
      l1 += ' → ' + fmt(q.baseRounded) + '원 (' + unitLabel(q.unit) + ' ' + modeLabel(q.mode) + ')';
    }
    L.push(l1);
    if (q.extraOn) {
      var l2 = '· ' + q.exName + ' ' + fmt(q.extraAmt) + '원 ÷ ' + q.m + '명 = ' + fmtExact(q.rawExtra) + '원';
      if (q.exact) {
        if (q.extraRem > 0) l2 += ' → ' + fmt(q.extraRounded + 1) + '원 ' + q.extraRem + '명 · ' + fmt(q.extraRounded) + '원 ' + (q.m - q.extraRem) + '명 (나머지 ' + fmt(q.extraRem) + '원 배분)';
      } else if (q.extraRounded !== q.rawExtra) {
        l2 += ' → ' + fmt(q.extraRounded) + '원 (' + unitLabel(q.unit) + ' ' + modeLabel(q.mode) + ')';
      }
      L.push(l2);
    }
    var l3 = '· 걷는 총액 ' + fmt(q.collected) + '원';
    if (q.diff > 0) l3 += ' (실제 결제보다 +' + fmt(q.diff) + '원)';
    else if (q.diff < 0) l3 += ' (실제 결제보다 −' + fmt(-q.diff) + '원)';
    else l3 += ' (딱 맞습니다)';
    L.push(l3);
    var acc = accountLine();
    if (acc) { L.push(''); L.push('💳 입금 계좌: ' + acc); }
    L.push('');
    L.push('각자 금액 확인 후 보내 주시기 바랍니다 🙏');
    return L.join('\n');
  }

  function renderQuick() {
    var q = computeQuick();

    // 칩 상태
    Array.prototype.forEach.call(document.querySelectorAll('#q-unit-chips .chip'), function (c) {
      c.setAttribute('aria-pressed', parseInt(c.getAttribute('data-unit'), 10) === q.unit ? 'true' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#q-mode-chips .chip'), function (c) {
      c.setAttribute('aria-pressed', c.getAttribute('data-mode') === q.mode ? 'true' : 'false');
    });
    if ($('q-mode-box')) $('q-mode-box').hidden = q.unit === 1;
    if ($('q-round-chip')) $('q-round-chip').textContent = q.exact ? '1원 단위 그대로' : unitLabel(q.unit) + ' ' + modeLabel(q.mode);

    // 큰 결과 카드
    var groups = '';
    if (q.total <= 0) {
      groups = '<div class="big-item b-main"><span class="k">1인당 내야 할 금액</span><div class="v">0<small>원</small></div><p>총 결제 금액을 입력하면 1인당 금액이 바로 나옵니다.</p></div>';
    } else if (!q.extraOn) {
      var aSubNoEx;
      if (q.exact) {
        aSubNoEx = q.aTiers.length > 1
          ? '정리 전 ' + fmtExact(q.rawBase) + '원 → <b>' + tierLine(q.aTiers) + '</b> (나머지 ' + fmt(q.baseRem) + '원 배분)'
          : '정리 전 ' + fmtExact(q.rawBase) + '원 · 딱 맞습니다';
      } else {
        aSubNoEx = '정리 전 ' + fmtExact(q.rawBase) + '원' + (q.baseRounded !== q.rawBase ? ' → <b>' + unitLabel(q.unit) + ' ' + modeLabel(q.mode) + '</b>' : ' · 딱 맞습니다');
      }
      groups = '<div class="big-item b-main"><span class="k">💰 1인당 (총 ' + fmt(q.total) + '원 ÷ ' + q.n + '명)</span>' +
        bigValHtml(q.aTiers) + '<p>' + aSubNoEx + '</p></div>';
    } else if (q.aCount === 0) {
      var allSub;
      if (q.exact) {
        allSub = '기본 <b>' + shareText(q.baseShares) + '</b> + ' + esc(q.exName) + ' <b>' + shareText(q.extraShares) + '</b>' +
          (q.bTiers.length > 1 ? ' · ' + tierLine(q.bTiers) : ' · 모두 같은 금액입니다');
      } else {
        allSub = '기본 <b>' + fmt(q.baseRounded) + '원</b> + ' + esc(q.exName) + ' <b>' + fmt(q.extraRounded) + '원</b> · 모두 같은 금액입니다';
      }
      groups = '<div class="big-item b-gold"><span class="k">' + extraEmoji(q.exName) + ' ' + q.n + '명 전원 · ' + esc(q.exName) + ' 포함</span>' +
        bigValHtml(q.bTiers) + '<p>' + allSub + '</p></div>';
    } else {
      var bSub, aSub;
      if (q.exact) {
        bSub = '기본 <b>' + shareText(q.baseShares.slice(0, q.m)) + '</b> + ' + esc(q.exName) + ' <b>' + shareText(q.extraShares) + '</b>' +
          (q.bTiers.length > 1 ? ' · ' + tierLine(q.bTiers) : '');
        aSub = '총액에서 ' + esc(q.exName) + ' 빼고 ' + q.n + '명이 나눕니다' + (q.aTiers.length > 1 ? ' · ' + tierLine(q.aTiers) : '');
      } else {
        bSub = '기본 <b>' + fmt(q.baseRounded) + '원</b> + ' + esc(q.exName) + ' <b>' + fmt(q.extraRounded) + '원</b>';
        aSub = '총액에서 ' + esc(q.exName) + ' 빼고 ' + q.n + '명이 나눕니다';
      }
      groups =
        '<div class="big-item b-gold"><span class="k">' + extraEmoji(q.exName) + ' ' + esc(q.exName) + ' 내는 분 · ' + q.bCount + '명</span>' +
        bigValHtml(q.bTiers) + '<p>' + bSub + '</p></div>' +
        '<div class="big-item b-main"><span class="k">🙂 기본만 내는 분 · ' + q.aCount + '명</span>' +
        bigValHtml(q.aTiers) + '<p>' + aSub + '</p></div>';
    }
    $('q-groups').innerHTML = groups;

    // 계산 과정
    var bd = '';
    if (q.total > 0) {
      bd += '<span class="bd-title">계산 과정</span>';
      var l1 = '기본 <b>' + fmt(q.baseTotal) + '원</b> ÷ ' + q.n + '명 = <b>' + fmtExact(q.rawBase) + '원</b>';
      if (q.exact) {
        if (q.baseRem > 0) l1 += ' → <span class="bd-em">' + fmt(q.baseRounded + 1) + '원 ' + q.baseRem + '명 · ' + fmt(q.baseRounded) + '원 ' + (q.n - q.baseRem) + '명</span> (나머지 ' + fmt(q.baseRem) + '원 배분)';
      } else if (q.baseRounded !== q.rawBase) {
        l1 += ' → <span class="bd-em">' + fmt(q.baseRounded) + '원</span> (' + unitLabel(q.unit) + ' ' + modeLabel(q.mode) + ')';
      }
      bd += '<div class="bd-line"><span>' + l1 + '</span></div>';
      if (q.extraOn) {
        var l2 = esc(q.exName) + ' <b>' + fmt(q.extraAmt) + '원</b> ÷ ' + q.m + '명 = <b>' + fmtExact(q.rawExtra) + '원</b>';
        if (q.exact) {
          if (q.extraRem > 0) l2 += ' → <span class="bd-em">' + fmt(q.extraRounded + 1) + '원 ' + q.extraRem + '명 · ' + fmt(q.extraRounded) + '원 ' + (q.m - q.extraRem) + '명</span> (나머지 ' + fmt(q.extraRem) + '원 배분)';
        } else if (q.extraRounded !== q.rawExtra) {
          l2 += ' → <span class="bd-em">' + fmt(q.extraRounded) + '원</span> (' + unitLabel(q.unit) + ' ' + modeLabel(q.mode) + ')';
        }
        bd += '<div class="bd-line"><span>' + l2 + '</span></div>';
      }
      if (q.extraOn && q.aCount > 0) {
        var bdOne;
        if (q.exact) {
          bdOne = extraEmoji(q.exName) + ' ' + esc(q.exName) + ' 내는 분 1인 = 기본 ' + shareText(q.baseShares.slice(0, q.m)) + ' + ' + esc(q.exName) + ' ' + shareText(q.extraShares) +
            ' = <b>' + (q.bTiers.length === 1 ? fmt(q.bTiers[0].amt) + '원' : tierLine(q.bTiers)) + '</b>';
        } else {
          bdOne = extraEmoji(q.exName) + ' ' + esc(q.exName) + ' 내는 분 1인 = 기본 ' + fmt(q.baseRounded) + '원 + ' + esc(q.exName) + ' ' + fmt(q.extraRounded) + '원 = <b>' + fmt(q.baseRounded + q.extraRounded) + '원</b>';
        }
        bd += '<div class="bd-line"><span>' + bdOne + '</span></div>';
      }
    }
    $('q-breakdown').innerHTML = bd;

    // 걷는 총액 · 차액
    var diffHtml;
    if (q.diff > 0) diffHtml = '<span class="diff-plus">차액 +' + fmt(q.diff) + '원 (실제 결제보다 조금 더 걷힙니다)</span>';
    else if (q.diff < 0) diffHtml = '<span class="diff-minus">차액 −' + fmt(-q.diff) + '원 (실제 결제보다 조금 덜 걷힙니다)</span>';
    else diffHtml = '<span class="diff-zero">차액 0원 · 딱 맞습니다</span>';
    $('q-collect').innerHTML = '실제 결제 <b>' + fmt(q.total) + '원</b> · 걷는 총액 <b>' + fmt(q.collected) + '원</b> — ' + diffHtml;

    // 경고
    var warns = [];
    if (q.clamped) warns.push('추가 항목 금액이 총 금액보다 커서 <b>총 금액(' + fmt(q.total) + '원)까지만</b> 계산했습니다.');
    var warnEl = $('q-warn');
    if (warns.length) { warnEl.hidden = false; warnEl.innerHTML = warns.join('<br>'); }
    else { warnEl.hidden = true; warnEl.innerHTML = ''; }

    // 카톡 미리보기
    $('q-text').textContent = buildQuickText(q);
  }

  function syncQuickInputs() {
    $('q-total').value = state.total;
    $('q-count').value = state.count;
    $('q-extra-on').checked = !!state.extraOn;
    $('q-extra-name').value = state.extraName;
    $('q-extra-amount').value = state.extraAmount;
    $('q-extra-count').value = state.extraCount;
    $('q-extra-fields').hidden = !state.extraOn;
  }

  // 인원 입력값을 1~99, 추가 항목 인원을 1~전체 인원으로 정리
  function normalizeQuickCounts() {
    var n = clamp(Math.round(num($('q-count').value) || 1), 1, 99);
    var m = clamp(Math.round(num($('q-extra-count').value) || 1), 1, n);
    $('q-count').value = String(n);
    $('q-extra-count').value = String(m);
    state.count = String(n);
    state.extraCount = String(m);
  }

  function bumpValue(inputId, delta, min, max) {
    var el = $(inputId);
    var v = clamp(Math.round(num(el.value) || min) + delta, min, max);
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function bindQuick() {
    $('q-total').addEventListener('input', function () { state.total = this.value; persist(); renderQuick(); });
    $('q-count').addEventListener('input', function () {
      state.count = this.value;
      var n = clamp(Math.round(num(this.value) || 1), 1, 99);
      var exEl = $('q-extra-count');
      if (num(exEl.value) > n && exEl.value !== '') { exEl.value = String(n); state.extraCount = String(n); }
      persist(); renderQuick();
    });
    $('q-count').addEventListener('change', function () { normalizeQuickCounts(); persist(); renderQuick(); });
    $('q-count-minus').addEventListener('click', function () { bumpValue('q-count', -1, 1, 99); });
    $('q-count-plus').addEventListener('click', function () { bumpValue('q-count', 1, 1, 99); });

    $('q-extra-on').addEventListener('change', function () {
      state.extraOn = this.checked;
      $('q-extra-fields').hidden = !this.checked;
      persist(); renderQuick();
    });
    $('q-extra-name').addEventListener('input', function () { state.extraName = this.value; persist(); renderQuick(); });
    $('q-extra-amount').addEventListener('input', function () { state.extraAmount = this.value; persist(); renderQuick(); });
    $('q-extra-count').addEventListener('input', function () {
      state.extraCount = this.value;
      var n = clamp(Math.round(num($('q-count').value) || 1), 1, 99);
      if (num(this.value) > n && this.value !== '') { this.value = String(n); state.extraCount = String(n); }
      persist(); renderQuick();
    });
    $('q-extra-count').addEventListener('change', function () { normalizeQuickCounts(); persist(); renderQuick(); });
    $('q-extra-minus').addEventListener('click', function () {
      var n = clamp(Math.round(num($('q-count').value) || 1), 1, 99);
      bumpValue('q-extra-count', -1, 1, n);
    });
    $('q-extra-plus').addEventListener('click', function () {
      var n = clamp(Math.round(num($('q-count').value) || 1), 1, 99);
      bumpValue('q-extra-count', 1, 1, n);
    });

    $('q-unit-chips').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-unit]') : null;
      if (!b) return;
      state.roundUnit = parseInt(b.getAttribute('data-unit'), 10);
      persist(); renderQuick();
    });
    $('q-mode-chips').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-mode]') : null;
      if (!b) return;
      state.roundMode = b.getAttribute('data-mode');
      persist(); renderQuick();
    });

    $('q-reset').addEventListener('click', function () {
      var d = defaults();
      state.total = d.total; state.count = d.count;
      state.extraOn = d.extraOn; state.extraName = d.extraName; state.extraAmount = d.extraAmount; state.extraCount = d.extraCount;
      state.roundUnit = d.roundUnit; state.roundMode = d.roundMode;
      syncQuickInputs();
      persist(); renderQuick();
      toast('빠른 1/N 예시 값으로 되돌렸습니다');
    });

    $('q-copy').addEventListener('click', function () {
      copyText(buildQuickText(computeQuick()), '카톡 문구를 복사했습니다 📋 단톡방에 붙여넣기!');
    });
  }

  // ==========================================================================
  //  탭 2 — 🍻 차수별·참석자별 정확 정산
  // ==========================================================================
  function findItem(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }

  function parseNames(str) {
    var parts = String(str || '').split(/[,，\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length === 1 && /\s/.test(parts[0])) parts = parts[0].split(/\s+/).filter(Boolean);
    return parts;
  }

  function renderPeople() {
    var list = $('p-list');
    list.innerHTML = state.participants.map(function (p, i) {
      return '<span class="person-chip"><span class="p-emoji" aria-hidden="true">' + PEOPLE_EMOJI[i % PEOPLE_EMOJI.length] + '</span>' + esc(p) +
        '<button type="button" data-name="' + esc(p) + '" aria-label="' + esc(p) + ' 참석자 삭제">✕</button></span>';
    }).join('');
  }

  function renderItems() {
    var box = $('item-list');
    box.innerHTML = state.items.map(function (it, i) {
      var opts;
      if (state.participants.length) {
        opts = state.participants.map(function (p) {
          return '<option value="' + esc(p) + '"' + (p === it.payer ? ' selected' : '') + '>' + esc(p) + '</option>';
        }).join('');
      } else {
        opts = '<option value="">참석자 없음</option>';
      }
      var chips = state.participants.map(function (p) {
        var on = it.members.indexOf(p) >= 0;
        return '<button type="button" class="chip m-chip" data-name="' + esc(p) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(p) + '</button>';
      }).join('');
      var safeId = esc(it.id);
      return '<div class="item-card" data-id="' + safeId + '">' +
        '<div class="item-head"><span class="item-badge">🗂️ 항목 ' + (i + 1) + '</span>' +
        '<button type="button" class="del-btn" data-act="del" aria-label="항목 ' + (i + 1) + ' 삭제">🗑 삭제</button></div>' +
        '<div class="item-grid">' +
          '<div class="field-box field-name field-full"><label for="' + safeId + '-name">항목 이름</label>' +
            '<div class="inp-wrap"><input type="text" id="' + safeId + '-name" data-field="name" maxlength="24" placeholder="예: 1차 고깃집" value="' + esc(it.name) + '" autocomplete="off"></div></div>' +
          '<div class="field-box"><label for="' + safeId + '-amount">금액<span>원</span></label>' +
            '<div class="inp-wrap"><input type="number" id="' + safeId + '-amount" data-field="amount" inputmode="numeric" min="0" step="100" placeholder="0" value="' + esc(it.amount) + '" autocomplete="off"><span class="unit">원</span></div></div>' +
          '<div class="field-box"><label for="' + safeId + '-payer">결제자<span>먼저 낸 사람</span></label>' +
            '<select class="sel" id="' + safeId + '-payer" data-field="payer">' + opts + '</select></div>' +
          '<div class="field-box field-members field-full">' +
            '<div class="members-head"><span>나눠 낼 사람</span><span class="mc" data-mc></span>' +
              '<button type="button" class="mini-btn" data-act="all">전원 선택</button></div>' +
            '<div class="chip-row member-chips">' + chips + '</div>' +
            '<p class="item-warn" hidden></p>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function computeSettlement() {
    var ps = state.participants;
    var paid = {}, owed = {};
    ps.forEach(function (p) { paid[p] = 0; owed[p] = 0; });

    var rows = [];
    var total = 0;
    var warnings = [];

    state.items.forEach(function (it) {
      var amt = Math.max(0, Math.round(num(it.amount) || 0));
      var members = ps.filter(function (p) { return it.members.indexOf(p) >= 0; });
      var payer = (it.payer && paid.hasOwnProperty(it.payer)) ? it.payer : (ps[0] || '');
      var row = { id: it.id, name: String(it.name || '').trim(), amt: amt, members: members, payer: payer, shares: {}, rem: 0, valid: false, k: members.length };

      if (amt <= 0) { rows.push(row); return; }
      if (members.length === 0) {
        warnings.push("‘" + (row.name || '이름 없는 항목') + "’ 항목에 나눠 낼 참석자가 없어 계산에서 빠졌습니다.");
        rows.push(row); return;
      }

      var base = Math.floor(amt / members.length);
      var rem = amt - base * members.length;
      members.forEach(function (p, i) {
        row.shares[p] = base + (i < rem ? 1 : 0);
        owed[p] += row.shares[p];
      });
      if (payer) paid[payer] += amt;
      row.valid = true;
      row.rem = rem;
      total += amt;
      rows.push(row);
    });

    var nets = ps.map(function (p) {
      return { name: p, paid: paid[p], owed: owed[p], net: paid[p] - owed[p] };
    });

    // 최소 이체 정리(상계): 받을 사람·보낼 사람을 큰 금액부터 짝짓기
    var creds = nets.filter(function (x) { return x.net > 0; })
      .map(function (x) { return { name: x.name, amt: x.net }; })
      .sort(function (a, b) { return b.amt - a.amt; });
    var debts = nets.filter(function (x) { return x.net < 0; })
      .map(function (x) { return { name: x.name, amt: -x.net }; })
      .sort(function (a, b) { return b.amt - a.amt; });

    var transfers = [];
    var ci = 0, di = 0;
    while (ci < creds.length && di < debts.length) {
      var t = Math.min(creds[ci].amt, debts[di].amt);
      if (t > 0) transfers.push({ from: debts[di].name, to: creds[ci].name, amount: t });
      creds[ci].amt -= t; debts[di].amt -= t;
      if (creds[ci].amt === 0) ci++;
      if (debts[di].amt === 0) di++;
    }

    return { ps: ps, total: total, rows: rows, nets: nets, transfers: transfers, warnings: warnings };
  }

  function buildSplitText(res) {
    if (!res.ps.length) return '참석자를 추가하면 여기에 카톡에 붙여넣을 정산표가 만들어집니다.';
    if (res.total <= 0) return '항목 금액을 입력하면 여기에 카톡에 붙여넣을 정산표가 만들어집니다.';

    var L = [];
    L.push('🍻 모임 회비 정산 (' + res.ps.length + '명 · 총 ' + fmt(res.total) + '원)');
    L.push('');

    if (res.transfers.length) {
      L.push('💸 보낼 사람 → 받을 사람');
      res.transfers.forEach(function (t) {
        L.push('· ' + t.from + ' → ' + t.to + ' ' + fmt(t.amount) + '원');
      });
    } else {
      L.push('💰 정산할 돈이 없습니다 (각자 딱 맞게 냈습니다)');
    }

    L.push('');
    L.push('📋 항목별');
    res.rows.forEach(function (r) {
      if (!r.valid) return;
      var excl = res.ps.filter(function (p) { return r.members.indexOf(p) < 0; });
      var line = '· ' + (r.name || '이름 없는 항목') + ' ' + fmt(r.amt) + '원 · ' + r.payer + ' 결제 · ' + r.k + '명';
      if (excl.length) line += ' (' + excl.join('·') + ' 제외)';
      line += ' · 1인 ' + fmt(Math.floor(r.amt / r.k)) + '원' + (r.rem ? ' (앞 ' + r.rem + '명 +1원)' : '');
      L.push(line);
    });

    L.push('');
    L.push('👤 참석자별 정산');
    res.nets.forEach(function (m) {
      var s;
      if (m.net > 0) s = '+' + fmt(m.net) + '원 받기';
      else if (m.net < 0) s = fmt(-m.net) + '원 보내기';
      else s = '완납';
      L.push('· ' + m.name + ': ' + s + ' (결제 ' + fmt(m.paid) + '원 · 부담 ' + fmt(m.owed) + '원)');
    });

    var acc = accountLine();
    if (acc) { L.push(''); L.push('💳 입금 계좌: ' + acc); }

    return L.join('\n');
  }

  function renderSplitResult() {
    var res = computeSettlement();

    // 요약
    var sumTxt = '총 ' + fmt(res.total) + '원 · ' + res.ps.length + '명';
    if (res.total > 0 && res.ps.length > 0) sumTxt += ' · 1인 평균 ' + fmt(res.total / res.ps.length) + '원';
    $('s-summary-label').textContent = sumTxt;
    $('s-transfer-chip').textContent = res.total > 0 ? ('이체 ' + res.transfers.length + '건') : '금액 입력 전';

    // 이체 목록
    var tbox = $('s-transfers');
    if (!res.transfers.length) {
      tbox.innerHTML = res.total > 0
        ? '<p class="no-transfer">🎉 정산할 돈이 없습니다 — 낸 돈과 부담할 금액이 딱 맞습니다!</p>'
        : '<p class="no-transfer">항목 금액을 입력하면 누가 누구에게 얼마 보낼지 여기에 정리됩니다.</p>';
    } else {
      tbox.innerHTML = res.transfers.map(function (t) {
        return '<div class="transfer-row"><span class="tr-from">' + esc(t.from) + '</span>' +
          '<span class="tr-arrow" aria-hidden="true">→</span>' +
          '<span class="tr-to">' + esc(t.to) + '</span>' +
          '<span class="tr-amt">' + fmt(t.amount) + '원</span></div>';
      }).join('');
    }

    // 경고
    var warnHtml = res.warnings.map(function (w) { return '<div class="warn-box"><b>확인!</b> ' + esc(w) + '</div>'; }).join('');
    $('s-warn-slot').innerHTML = warnHtml;

    // 참석자별 정산
    $('s-nets').innerHTML = res.nets.map(function (m) {
      var badge, cls;
      if (m.net > 0) { badge = '+' + fmt(m.net) + '원 받기'; cls = 'nb-recv'; }
      else if (m.net < 0) { badge = fmt(-m.net) + '원 보내기'; cls = 'nb-send'; }
      else { badge = '완납'; cls = 'nb-zero'; }
      return '<div class="net-row"><span class="net-who">' +
        '<span class="net-name">' + esc(m.name) + '</span>' +
        '<span class="net-sub">결제 ' + fmt(m.paid) + '원 · 부담 ' + fmt(m.owed) + '원</span></span>' +
        '<span class="net-badge ' + cls + '">' + badge + '</span></div>';
    }).join('');

    // 항목별
    var bd = '<span class="bd-title">항목별 (누가 얼마씩)</span>';
    var validRows = res.rows.filter(function (r) { return r.valid; });
    if (validRows.length) {
      validRows.forEach(function (r) {
        var excl = res.ps.filter(function (p) { return r.members.indexOf(p) < 0; });
        var exclTxt = excl.length ? ' · ' + esc(excl.join('·')) + ' 제외' : '';
        var base = Math.floor(r.amt / r.k);
        var shareTxt = '1인 ' + fmt(base) + '원' + (r.rem ? ' <span style="color:var(--muted);font-weight:700">(나머지 ' + r.rem + '원은 앞 순서 +1원)</span>' : '');
        bd += '<div class="bd-line"><span><b>' + esc(r.name || '이름 없는 항목') + '</b> · ' + fmt(r.amt) + '원 · ' + esc(r.payer) + ' 결제 · ' + r.k + '명' + exclTxt + ' → ' + shareTxt + '</span></div>';
      });
    } else {
      bd += '<div class="bd-line"><span>금액이 입력된 항목이 아직 없습니다.</span></div>';
    }
    $('s-breakdown').innerHTML = bd;

    // 항목 카드 안의 인원 수·경고 갱신
    var rowById = {};
    res.rows.forEach(function (r) { rowById[r.id] = r; });
    Array.prototype.forEach.call(document.querySelectorAll('#item-list .item-card'), function (card) {
      var r = rowById[card.getAttribute('data-id')];
      if (!r) return;
      var mc = card.querySelector('[data-mc]');
      if (mc) mc.textContent = r.k + '명';
      var w = card.querySelector('.item-warn');
      if (w) {
        if (r.amt > 0 && r.k === 0) {
          w.hidden = false;
          w.textContent = '⚠ 나눠 낼 사람을 1명 이상 선택하시기 바랍니다. 이 항목은 계산에서 빠져 있습니다.';
        } else {
          w.hidden = true; w.textContent = '';
        }
      }
    });

    // 카톡 미리보기
    $('s-text').textContent = buildSplitText(res);
  }

  function addParticipants() {
    var input = $('p-input');
    var names = parseNames(input.value);
    if (!names.length) { toast('참석자 이름을 입력하시기 바랍니다'); return; }

    var added = [], dup = [], over = [];
    names.forEach(function (raw) {
      var nm = raw.replace(/\s+/g, ' ').trim().slice(0, 15);
      if (!nm) return;
      if (state.participants.indexOf(nm) >= 0) { dup.push(nm); return; }
      if (state.participants.length >= 20) { over.push(nm); return; }
      state.participants.push(nm);
      state.items.forEach(function (it) {
        if (it.members.indexOf(nm) < 0) it.members.push(nm);
      });
      added.push(nm);
    });

    if (added.length) {
      input.value = '';
      persist();
      renderPeople(); renderItems(); renderSplitResult();
      if (dup.length) toast("'" + added.join(', ') + "' 추가 · 중복 " + dup.length + '명은 건너뜀');
      else toast("'" + added.join(', ') + "' 참석자를 추가했습니다");
    } else if (dup.length) {
      toast("이미 있는 이름입니다 — 같은 이름은 구분(예: " + dup[0] + "2)을 붙여 주시기 바랍니다");
    } else if (over.length) {
      toast('참석자는 최대 20명까지 추가할 수 있습니다');
    } else {
      toast('참석자 이름을 입력하시기 바랍니다');
    }
  }

  function removeParticipant(name) {
    if (state.participants.length <= 1) { toast('참석자는 최소 1명 남아 있어야 합니다'); return; }
    state.participants = state.participants.filter(function (p) { return p !== name; });
    state.items.forEach(function (it) {
      it.members = it.members.filter(function (m) { return m !== name; });
      if (it.payer === name) it.payer = state.participants[0] || '';
    });
    persist();
    renderPeople(); renderItems(); renderSplitResult();
    toast("'" + name + "' 참석자를 지웠습니다");
  }

  function addItem() {
    if (!state.participants.length) { toast('먼저 참석자를 추가하시기 바랍니다'); return; }
    if (state.items.length >= 30) { toast('항목은 최대 30개까지 추가할 수 있습니다'); return; }
    var it = {
      id: nextItemId(), name: '', amount: '',
      payer: state.participants[0],
      members: state.participants.slice()
    };
    state.items.push(it);
    persist();
    renderItems(); renderSplitResult();
    var inp = document.getElementById(it.id + '-name');
    if (inp) inp.focus();
    toast('항목을 추가했습니다 — 이름과 금액을 적어 주시기 바랍니다');
  }

  function bindSplit() {
    $('p-add').addEventListener('click', addParticipants);
    $('p-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addParticipants(); }
    });
    $('p-list').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-name]') : null;
      if (b) removeParticipant(b.getAttribute('data-name'));
    });

    $('item-add').addEventListener('click', addItem);

    $('item-list').addEventListener('input', function (e) {
      var el = e.target.closest ? e.target.closest('[data-field]') : null;
      if (!el) return;
      var card = el.closest('.item-card');
      var it = card ? findItem(card.getAttribute('data-id')) : null;
      if (!it) return;
      var f = el.getAttribute('data-field');
      if (f === 'name') it.name = el.value.slice(0, 24);
      else if (f === 'amount') it.amount = el.value;
      persist();
      renderSplitResult();
    });

    $('item-list').addEventListener('change', function (e) {
      var el = e.target;
      if (el && el.getAttribute && el.getAttribute('data-field') === 'payer') {
        var card = el.closest('.item-card');
        var it = card ? findItem(card.getAttribute('data-id')) : null;
        if (it) { it.payer = el.value; persist(); renderSplitResult(); }
      }
    });

    $('item-list').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var card = btn.closest('.item-card');
      var it = card ? findItem(card.getAttribute('data-id')) : null;
      if (!it) return;

      if (btn.getAttribute('data-act') === 'del') {
        state.items = state.items.filter(function (x) { return x.id !== it.id; });
        persist();
        renderItems(); renderSplitResult();
        toast('항목을 지웠습니다');
        return;
      }
      if (btn.getAttribute('data-act') === 'all') {
        it.members = state.participants.slice();
        persist();
        renderItems(); renderSplitResult();
        return;
      }
      if (btn.classList.contains('m-chip')) {
        var nm = btn.getAttribute('data-name');
        var idx = it.members.indexOf(nm);
        if (idx >= 0) it.members.splice(idx, 1);
        else it.members.push(nm);
        // 참석자 순서로 정렬 유지 (1원 배분 순서 일관성)
        it.members = state.participants.filter(function (p) { return it.members.indexOf(p) >= 0; });
        btn.setAttribute('aria-pressed', it.members.indexOf(nm) >= 0 ? 'true' : 'false');
        persist();
        renderSplitResult();
      }
    });

    $('s-reset').addEventListener('click', function () {
      var d = defaults();
      state.participants = d.participants.slice();
      state.items = d.items.map(function (x) { return { id: x.id, name: x.name, amount: x.amount, payer: x.payer, members: x.members.slice() }; });
      seq = 2;
      persist();
      renderPeople(); renderItems(); renderSplitResult();
      toast('참석자·항목을 예시 값으로 되돌렸습니다');
    });

    $('s-copy').addEventListener('click', function () {
      copyText(buildSplitText(computeSettlement()), '정산표를 복사했습니다 📋 단톡방에 붙여넣기!');
    });
  }

  // ─────────── 계좌 입력(양쪽 탭 동기화 · 로컬 전용) ───────────
  function syncAccountInputs() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-acct]'), function (el) {
      var k = el.getAttribute('data-acct');
      el.value = state.acct[k] || '';
    });
  }
  function bindAcct() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-acct]'), function (el) {
      el.addEventListener('input', function () {
        var k = el.getAttribute('data-acct');
        var max = k === 'number' ? 34 : 20;
        state.acct[k] = el.value.slice(0, max);
        Array.prototype.forEach.call(document.querySelectorAll('[data-acct="' + k + '"]'), function (o) {
          if (o !== el && o.value !== el.value) o.value = el.value;
        });
        persist();
        renderQuick(); renderSplitResult();
      });
    });
  }

  // ─────────── 시작 ───────────
  function init() {
    syncQuickInputs();
    syncAccountInputs();
    bindQuick();
    bindSplit();
    bindAcct();
    renderPeople();
    renderItems();
    showTab(state.tab, false);
    renderQuick();
    renderSplitResult();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
