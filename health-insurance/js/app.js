/* ==========================================================================
   건보료 피부양자 탈락 체크 · 지역가입자 계산기 — 번제로 (번거로움 ZERO)
   2026~2027년 기준 · 모든 계산은 브라우저 안에서만
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 기준값 (2026-12-18 확인) ---------- */
  var RATE = 0.0719;          // 건강보험료율 2026·2027년 동결
  var POINT = 211.5;          // 재산보험료부과점수당 금액 2026·2027년 동결
  var BASE_DEDUCT = 100000000; // 재산 기본공제 1억 원 (세대당)
  var LTC = { 2026: 0.1314, 2027: 0.1390 }; // 장기요양 ÷ 건강보험료
  var LTC_PCT = { 2026: '13.14%', 2027: '13.9%' };
  var INCOME_MONTHLY_FLOOR = 280000; // 소득월액 28만 원 이하 → 최저보험료
  var MIN_PREM = 20160;        // 2026년 고시 하한
  var MAX_PREM = 4591740;      // 2026년 고시 상한 (지역가입자 월별)
  var DEBT_CAP = 50000000;     // 주택금융부채 공제 상한 5,000만 원

  /* 피부양자 기준 */
  var DEP_INCOME_LIMIT = 20000000; // 연간 합산 소득 2,000만 원
  var DEP_ASSET_LIMIT = 540000000; // 재산세 과세표준 5.4억 원
  var DEP_ASSET_HARD = 900000000;  // 9억 원 초과 → 무조건 탈락
  var DEP_ASSET_MID_INCOME = 10000000; // 5.4억 초과~9억 구간 소득 1,000만 원
  var DEP_SIBLING_ASSET = 180000000; // 형제·자매 재산 1.8억 원
  var DEP_BIZ_LIMIT = 5000000; // 미등록·장애인 등 사업소득 500만 원
  var FIN_EXCLUDE = 10000000;  // 지역보험료: 이자·배당 1,000만 원 이하 제외

  /* 국민건강보험법 시행령 별표 4 — 재산등급별 점수 (공제 후 재산, 만원)
     1등급 450 이하 22점 … 60등급 778,124 초과 2,341점 */
  var GRADES = [
    [450, 22], [900, 44], [1350, 66], [1800, 97], [2250, 122],
    [2700, 146], [3150, 171], [3600, 195], [4050, 219], [4500, 244],
    [5020, 268], [5590, 294], [6220, 320], [6930, 344], [7710, 365],
    [8590, 386], [9570, 412], [10700, 439], [11900, 465], [13300, 490],
    [14800, 516], [16400, 535], [18300, 559], [20400, 586], [22700, 611],
    [25300, 637], [28100, 659], [31300, 681], [34900, 706], [38800, 731],
    [43200, 757], [48100, 785], [53600, 812], [59700, 841], [66500, 881],
    [74000, 921], [82400, 961], [91800, 1001], [103000, 1041], [114000, 1091],
    [127000, 1141], [142000, 1191], [158000, 1241], [176000, 1291], [196000, 1341],
    [218000, 1391], [242000, 1451], [270000, 1511], [300000, 1571], [330000, 1641],
    [363000, 1711], [399300, 1781], [439230, 1851], [483153, 1921], [531468, 1991],
    [584615, 2061], [643077, 2131], [707385, 2201], [778124, 2271]
  ];
  var GRADE_TOP = 2341; // 60등급

  /* ---------- 상태 ---------- */
  var S = {
    check: {
      rel: 'family', married: false, spouse: 0, disabled: false, siblingOk: true,
      reg: 'no', biz: 0, rental: false, work: 0, pen: 12000000, fin: 0, other: 0,
      pmode: 'price', oneHouse: true, house: 600000000, otherBase: 0
    },
    calc: {
      year: 2027, income: 24000000, itype: 'work',
      pmode: 'price', oneHouse: true, house: 300000000,
      deposit: 0, rent: 0, otherBase: 0, debt: 0, retirePay: 3000000
    }
  };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }
  function parseNum(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
  function floor10(n) { return Math.floor((Number(n) || 0) / 10 + 1e-7) * 10; }
  function pct(r) {
    var v = Math.round(r * 1000) / 10;
    return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + '%';
  }

  /* 숫자 → 한글 금액 (예: 12000000 → '천이백만 원') */
  function koAmount(value) {
    var n = Math.floor(Math.abs(Number(value) || 0));
    if (n === 0) return '영 원';
    var digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    var small = ['', '십', '백', '천'];
    var big = ['', '만', '억', '조'];
    var out = '';
    var gi = 0;
    while (n > 0 && gi < 4) {
      var group = n % 10000;
      if (group > 0) {
        var s = '';
        for (var i = 3; i >= 0; i--) {
          var div = Math.pow(10, i);
          var d = Math.floor(group / div) % 10;
          if (d === 0) continue;
          if (d === 1 && i > 0) s += small[i];
          else s += digits[d] + small[i];
        }
        out = s + big[gi] + (out ? ' ' + out : '');
      }
      n = Math.floor(n / 10000);
      gi++;
    }
    return out.trim() + ' 원';
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2600);
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? (okMsg || '복사했습니다!') : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다!'); }, fallback);
    } else fallback();
  }

  /* ---------- 재산세 과세표준 환산 ---------- */
  /* 2026년 재산세 기준(지방세법 시행령 제109조): 1세대 1주택 43/44/45%, 그 밖의 주택 60% */
  function fmvRate(price, oneHouse) {
    if (!oneHouse) return 0.60;
    if (price <= 300000000) return 0.43;
    if (price <= 600000000) return 0.44;
    return 0.45;
  }
  function gradeOf(afterWon) {
    if (afterWon <= 0) return { grade: 0, score: 0 };
    var m = afterWon / 10000;
    for (var i = 0; i < GRADES.length; i++) {
      if (m <= GRADES[i][0] + 1e-9) return { grade: i + 1, score: GRADES[i][1] };
    }
    return { grade: 60, score: GRADE_TOP };
  }

  /* ---------- 탭 ---------- */
  var tabs = $$('.mode-tab');
  var panels = { check: $('panel-check'), calc: $('panel-calc'), guide: $('panel-guide') };

  function showTab(key, sync) {
    if (!panels[key]) key = 'check';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === key;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    Object.keys(panels).forEach(function (k) {
      if (!panels[k]) return;
      if (k === key) panels[k].removeAttribute('hidden');
      else panels[k].setAttribute('hidden', '');
    });
    if (sync && window.history && history.replaceState) {
      try {
        history.replaceState(null, '', location.pathname + location.search + (key === 'check' ? '' : '#' + key));
      } catch (e) { /* 주소를 못 바꿔도 탭은 그대로 */ }
    }
  }
  function tabFromUrl() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if (panels[h]) return h;
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    if (m && panels[m[1]]) return m[1];
    return 'check';
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { showTab(t.getAttribute('data-tab'), true); });
    t.addEventListener('keydown', function (e) {
      var next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next < 0) return;
      e.preventDefault();
      tabs[next].focus();
      showTab(tabs[next].getAttribute('data-tab'), true);
    });
  });

  /* ---------- 입력 연결 도우미 ---------- */
  function bindAmt(id, setter) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var n = Math.min(parseNum(el.value), 9999999999999);
      setter(n);
      el.value = n ? fmt(n) : '';
      renderAll();
    });
    el.addEventListener('blur', function () {
      el.value = fmt(parseNum(el.value));
    });
  }

  function bindSeg(attr, onPick) {
    var btns = $$('.seg-btn[' + attr + ']');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        onPick(b.getAttribute(attr), b);
        renderAll();
      });
    });
  }

  /* ---------- 칩(빠른 선택) ---------- */
  $$('.chip[data-set]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var el = $(chip.getAttribute('data-set'));
      if (!el) return;
      var v = Number(chip.getAttribute('data-val')) || 0;
      el.value = v ? fmt(v) : '0';
      try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* 구형 브라우저 */ }
    });
  });

  /* ======================================================================
     탭 1 — 피부양자 탈락 자가진단
     ====================================================================== */
  function checkBase() {
    var c = S.check;
    var rate = fmvRate(c.house, c.oneHouse);
    var houseBase = c.pmode === 'price' ? Math.floor(c.house * rate) : c.house;
    return { rate: rate, houseBase: houseBase, total: houseBase + c.otherBase };
  }

  function renderCheck() {
    var c = S.check;
    var b = checkBase();
    var totalBase = b.total;
    var incomeSum = c.biz + c.work + c.pen + c.fin + c.other;
    var incomeNoFin = incomeSum - c.fin;
    var finLow = c.fin > 0 && c.fin <= FIN_EXCLUDE;

    /* 표시 전환 */
    var siblingBlock = $('sibling-block');
    if (siblingBlock) siblingBlock.hidden = c.rel !== 'sibling';
    var spouseBlock = $('spouse-block');
    if (spouseBlock) spouseBlock.hidden = !c.married;
    var ohBlock = $('chk-oh-block');
    if (ohBlock) ohBlock.hidden = c.pmode === 'base';

    var houseLabel = $('chk-house-label');
    if (houseLabel) {
      houseLabel.innerHTML = c.pmode === 'price'
        ? '보유 주택 공시가격 <span>여러 채면 합산 · 2026년 6월 1일 기준</span>'
        : '재산세 과세표준 합계 <span>주택의 재산세 과세표준 (재산세 고지서·위택스 확인)</span>';
    }
    var hint = $('chk-base-hint');
    if (hint) {
      if (c.pmode === 'price') {
        hint.innerHTML = c.house > 0
          ? '재산세 과세표준 <b>' + won(b.houseBase) + '</b> (공시가격 × ' + pct(b.rate) + ')'
          : '';
      } else {
        hint.innerHTML = c.house > 0 ? '입력한 과세표준 <b>' + won(c.house) + '</b> 그대로 사용' : '';
      }
    }

    /* 한글 금액 */
    var korMap = { 'chk-spouse': c.spouse, 'chk-biz': c.biz, 'chk-work': c.work, 'chk-pen': c.pen, 'chk-fin': c.fin, 'chk-other': c.other, 'chk-house': c.house };
    Object.keys(korMap).forEach(function (id) {
      var el = $(id + '-kr');
      if (el) el.textContent = koAmount(korMap[id]);
    });

    var sumEl = $('chk-sum');
    if (sumEl) {
      sumEl.innerHTML = '연간 소득 합계 <b>' + won(incomeSum) + '</b> (' + koAmount(incomeSum) + ')'
        + ' · 기준 2,000만 원 ' + (incomeSum <= DEP_INCOME_LIMIT ? '이하 ✓' : '초과 ✗')
        + (finLow ? ' · 금융소득 ' + won(c.fin) + ' 포함' : '');
    }

    /* ---- 항목별 판정 ---- */
    var items = [];
    var fails = [];
    var cautions = [];

    /* 1) 소득 합계 */
    if (incomeSum <= DEP_INCOME_LIMIT) {
      items.push({
        level: 'ok', title: '소득 합계 · 통과',
        text: '<strong>' + won(incomeSum) + '</strong> (' + koAmount(incomeSum) + ') — 기준 2,000만 원 이하'
      });
    } else if (finLow && incomeNoFin <= DEP_INCOME_LIMIT) {
      var msgFin = '연간 소득 합계 <strong>' + won(incomeSum) + '</strong> (' + koAmount(incomeSum) + ') — 기준 2,000만 원 초과. 다만 금융소득 ' + won(c.fin) + '이 1,000만 원 이하라 소득에서 빼는 해석을 따르면 <strong>' + won(incomeNoFin) + '</strong>(' + koAmount(incomeNoFin) + ')으로 기준 이하입니다 — 공단 확인 필요';
      items.push({ level: 'caution', title: '소득 합계 · 확인 필요', text: msgFin });
      cautions.push(msgFin);
    } else {
      var msgInc = '연간 소득 합계 <strong>' + won(incomeSum) + '</strong> (' + koAmount(incomeSum) + ') — 기준 2,000만 원 초과';
      items.push({ level: 'fail', title: '소득 합계 · 초과', text: msgInc });
      fails.push(msgInc);
    }

    /* 2) 사업소득 */
    if (c.rental) {
      var msgRent = '주택임대소득 있음 — 사업자등록 여부와 관계없이 소득이 있으면 탈락';
      items.push({ level: 'fail', title: '사업소득 · 탈락', text: msgRent });
      fails.push(msgRent);
    } else if (c.disabled) {
      if (c.biz > DEP_BIZ_LIMIT) {
        var msgDis = '장애인·국가유공자 등도 사업소득 <strong>' + won(c.biz) + '</strong> (' + koAmount(c.biz) + ') — 500만 원 초과';
        items.push({ level: 'fail', title: '사업소득 · 초과', text: msgDis });
        fails.push(msgDis);
      } else {
        items.push({
          level: 'ok', title: '사업소득 · 통과',
          text: '장애인·국가유공자 등 — 사업자등록이 있어도 사업소득 <strong>' + won(c.biz) + '</strong> (' + koAmount(c.biz) + ')까지 500만 원 이하 인정'
        });
      }
    } else if (c.reg === 'yes') {
      if (c.biz > 0) {
        var msgBiz = '사업자등록 있음 + 사업소득 <strong>' + won(c.biz) + '</strong> (' + koAmount(c.biz) + ') — 사업자등록자는 사업소득이 0원이어야 합니다';
        items.push({ level: 'fail', title: '사업소득 · 탈락', text: msgBiz });
        fails.push(msgBiz);
      } else {
        items.push({ level: 'ok', title: '사업소득 · 통과', text: '사업자등록 있음 · 사업소득 0원 — 사업소득 요건 통과' });
      }
    } else {
      if (c.biz > DEP_BIZ_LIMIT) {
        var msgFree = '사업자등록 없는 사업소득 <strong>' + won(c.biz) + '</strong> (' + koAmount(c.biz) + ') — 미등록 프리랜서는 연 500만 원까지만 인정';
        items.push({ level: 'fail', title: '사업소득 · 초과', text: msgFree });
        fails.push(msgFree);
      } else {
        items.push({
          level: 'ok', title: '사업소득 · 통과',
          text: '사업자등록 없음 · 사업소득 <strong>' + won(c.biz) + '</strong> (' + koAmount(c.biz) + ') — 500만 원 이하'
        });
      }
    }

    /* 3) 재산 */
    if (c.rel === 'sibling') {
      if (totalBase > DEP_SIBLING_ASSET) {
        var msgSib = '형제·자매 재산 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ') — 기준 1억 8,000만 원 초과';
        items.push({ level: 'fail', title: '재산 · 초과 (형제·자매)', text: msgSib });
        fails.push(msgSib);
      } else {
        items.push({
          level: 'ok', title: '재산 · 통과 (형제·자매)',
          text: '재산세 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ') — 기준 1억 8,000만 원 이하'
        });
      }
      if (!c.siblingOk) {
        var msgSibOk = '형제·자매 부양요건(미혼, 만 30세 미만·65세 이상·장애인 등) 해당 여부를 확인하시기 바랍니다';
        items.push({ level: 'caution', title: '부양요건 · 확인 필요', text: msgSibOk });
        cautions.push(msgSibOk);
      }
    } else if (totalBase > DEP_ASSET_HARD) {
      var msgHard = '재산세 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ') — 9억 원 초과는 소득과 관계없이 탈락';
      items.push({ level: 'fail', title: '재산 · 탈락', text: msgHard });
      fails.push(msgHard);
    } else if (totalBase > DEP_ASSET_LIMIT) {
      if (incomeSum <= DEP_ASSET_MID_INCOME) {
        items.push({
          level: 'ok', title: '재산 · 통과',
          text: '재산세 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ') — 5.4억 초과~9억 원 구간이지만 연 소득 1,000만 원 이하라 유지 가능'
        });
      } else if (finLow && incomeNoFin <= DEP_ASSET_MID_INCOME) {
        var msgMidC = '재산세 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ')은 5.4억 초과~9억 원 구간 — 연 소득 1,000만 원 이하일 때만 유지. 금융소득 ' + won(c.fin) + '을 빼면 소득이 1,000만 원 이하입니다 — 공단 확인 필요';
        items.push({ level: 'caution', title: '재산 · 확인 필요', text: msgMidC });
        cautions.push(msgMidC);
      } else {
        var msgMid = '재산세 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ')은 5.4억 초과~9억 원 구간 — 연 소득 1,000만 원 이하일 때만 유지 (현재 소득 합계 ' + won(incomeSum) + ')';
        items.push({ level: 'fail', title: '재산 · 초과', text: msgMid });
        fails.push(msgMid);
      }
    } else {
      items.push({
        level: 'ok', title: '재산 · 통과',
        text: '재산세 과세표준 <strong>' + won(totalBase) + '</strong> (' + koAmount(totalBase) + ') — 기준 5억 4,000만 원 이하'
      });
    }

    /* 4) 배우자 소득 (기혼) */
    if (c.married) {
      if (c.spouse > DEP_INCOME_LIMIT) {
        var msgSp = '배우자 소득 <strong>' + won(c.spouse) + '</strong> (' + koAmount(c.spouse) + ') — 기혼은 부부 모두 소득 2,000만 원 이하여야 합니다';
        items.push({ level: 'fail', title: '배우자 소득 · 초과', text: msgSp });
        fails.push(msgSp);
      } else {
        items.push({
          level: 'ok', title: '배우자 소득 · 통과',
          text: '배우자 소득 <strong>' + won(c.spouse) + '</strong> (' + koAmount(c.spouse) + ') — 기준 2,000만 원 이하'
        });
      }
    }

    /* ---- 결과 표시 ---- */
    var hero = $('chk-hero');
    var main = $('chk-main');
    var reasonEl = $('chk-reason');
    var oneline = $('chk-oneline');
    var listEl = $('chk-list');

    listEl.innerHTML = items.map(function (it) {
      var ico = it.level === 'ok' ? '✓' : (it.level === 'fail' ? '✕' : '!');
      return '<div class="chk-item is-' + it.level + '">'
        + '<span class="chk-ico" aria-hidden="true">' + ico + '</span>'
        + '<div class="chk-body"><b>' + it.title + '</b><span>' + it.text + '</span></div></div>';
    }).join('');

    hero.classList.remove('is-ok', 'is-fail', 'is-caution');
    if (fails.length) {
      hero.classList.add('is-fail');
      main.textContent = '탈락 위험 ⚠️';
      reasonEl.innerHTML = fails.map(function (f) { return '<li>' + f + '</li>'; }).join('');
      oneline.innerHTML = '지역가입자로 전환되면 <b>월 건보료가 새로 생깁니다</b>. 아래 버튼으로 예상 금액을 계산해 보시기 바랍니다.';
    } else if (cautions.length) {
      hero.classList.add('is-caution');
      main.textContent = '확인 필요 ⚠️';
      reasonEl.innerHTML = cautions.map(function (f) { return '<li>' + f + '</li>'; }).join('');
      oneline.innerHTML = '대부분 기준을 충족하지만 <b>공단 확인이 필요한 항목</b>이 있습니다. 최종 판정은 국민건강보험공단(1577-1000)에 확인하시기 바랍니다.';
    } else {
      hero.classList.add('is-ok');
      main.textContent = '유지 가능 ✅';
      reasonEl.innerHTML = '';
      oneline.innerHTML = '소득·재산 요건을 모두 충족합니다. <b>부양요건</b>(관계·동거·미혼 등)은 공단이 별표 1 기준으로 따로 확인합니다.';
    }
  }

  /* ======================================================================
     탭 2 — 지역가입자 월 건보료 모의 계산
     ====================================================================== */
  function calcAll() {
    var c = S.calc;
    var ltcRate = LTC[c.year];

    /* 소득분 */
    var reflected = c.itype === 'work' ? Math.floor(c.income * 0.5) : c.income;
    if (c.itype === 'work' && c.income > 0) reflected = Math.floor(c.income / 2);
    var monthly = Math.floor(reflected / 12);
    var floorApplied = monthly <= INCOME_MONTHLY_FLOOR;
    var incomePrem = floorApplied ? MIN_PREM : floor10(monthly * RATE);

    /* 재산분 */
    var rate = c.pmode === 'price' ? fmvRate(c.house, c.oneHouse) : (c.oneHouse ? 0.45 : 0.60);
    var houseBase = c.pmode === 'price' ? Math.floor(c.house * fmvRate(c.house, c.oneHouse)) : c.house;
    var rentEval = houseBase > 0 ? 0 : Math.floor((c.deposit + c.rent * 40) * 0.30);
    var totalBase = houseBase + c.otherBase + rentEval;

    var debtDeduct = 0;
    if (c.oneHouse && houseBase > 0 && c.debt > 0) {
      debtDeduct = Math.min(Math.floor(c.debt * rate), houseBase, DEBT_CAP);
    }
    var after = Math.max(0, totalBase - BASE_DEDUCT - debtDeduct);
    var g = gradeOf(after);
    var assetPrem = floor10(g.score * POINT);

    var healthRaw = incomePrem + assetPrem;
    var capped = healthRaw > MAX_PREM;
    var health = capped ? MAX_PREM : Math.max(healthRaw, MIN_PREM);
    /* 상한 적용 시 표시용 소득분·재산분을 조정해 '소득분 + 재산분 = 건강보험료'가 맞도록 한다 */
    var rawIncomePrem = incomePrem;
    var rawAssetPrem = assetPrem;
    var displayIncomePrem = incomePrem;
    var displayAssetPrem = assetPrem;
    if (capped) {
      var excess = healthRaw - MAX_PREM;
      var cutIncome = Math.min(displayIncomePrem, excess);
      displayIncomePrem -= cutIncome;
      displayAssetPrem = Math.max(0, displayAssetPrem - (excess - cutIncome));
    }
    var ltcPrem = floor10(health * ltcRate);
    var total = health + ltcPrem;

    return {
      year: c.year, ltcRate: ltcRate, reflected: reflected, monthly: monthly,
      floorApplied: floorApplied, incomePrem: displayIncomePrem, assetPrem: displayAssetPrem,
      rawIncomePrem: rawIncomePrem, rawAssetPrem: rawAssetPrem,
      rate: rate, houseBase: houseBase, rentEval: rentEval, totalBase: totalBase,
      debtDeduct: debtDeduct, after: after, grade: g.grade, score: g.score,
      capped: capped, health: health, ltcPrem: ltcPrem, total: total
    };
  }

  function renderCalc() {
    var c = S.calc;
    var R = calcAll();

    /* 한글 금액 */
    var kor = { 'calc-income': c.income, 'calc-house': c.house };
    Object.keys(kor).forEach(function (id) {
      var el = $(id + '-kr');
      if (el) el.textContent = koAmount(kor[id]);
    });

    /* 라벨 */
    var houseLabel = $('calc-house-label');
    if (houseLabel) {
      houseLabel.innerHTML = c.pmode === 'price'
        ? '보유 주택 공시가격 <span>여러 채면 합산 · 2026년 6월 1일 기준</span>'
        : '주택 재산세 과세표준 <span>재산세 고지서·위택스에 적힌 과세표준</span>';
    }

    /* 소득 힌트 */
    var incHint = $('calc-inc-hint');
    if (incHint) {
      if (c.itype === 'work') {
        incHint.innerHTML = c.income > 0
          ? '근로·연금소득은 50%만 반영: 연 ' + won(c.income) + ' → 반영 소득 <b>' + won(R.reflected) + '</b> (소득월액 ' + won(R.monthly) + ')'
          : '소득을 입력하면 반영 소득과 소득월액이 여기에 나옵니다';
      } else {
        incHint.innerHTML = c.income > 0
          ? '사업·기타소득은 100% 반영: 반영 소득 <b>' + won(R.reflected) + '</b> (소득월액 ' + won(R.monthly) + ')'
          : '소득을 입력하면 반영 소득과 소득월액이 여기에 나옵니다';
      }
    }

    /* 재산 환산 힌트 */
    var baseHint = $('calc-base-hint');
    if (baseHint) {
      if (c.pmode === 'price') {
        baseHint.innerHTML = c.house > 0
          ? '재산세 과세표준 <b>' + won(R.houseBase) + '</b> (공시가격 × ' + pct(fmvRate(c.house, c.oneHouse)) + ')'
          : '';
      } else {
        baseHint.innerHTML = c.house > 0 ? '입력한 과세표준 <b>' + won(c.house) + '</b> 그대로 사용' : '';
      }
    }

    var propHint = $('calc-prop-hint');
    if (propHint) {
      propHint.innerHTML = '재산세 과세표준 합계 <b>' + won(R.totalBase) + '</b>'
        + (R.rentEval > 0 ? ' (전월세 평가 ' + won(R.rentEval) + ' 포함)' : '')
        + ' → 기본공제 1억 원' + (R.debtDeduct > 0 ? ' · 주택금융부채 공제 ' + won(R.debtDeduct) : '')
        + ' 후 <b>' + won(R.after) + '</b>'
        + (R.grade ? ' (재산 ' + R.grade + '등급 · ' + R.score + '점)' : ' (재산보험료 0원)');
    }

    /* 주택금융부채 공제 힌트 */
    var debtHint = $('calc-debt-hint');
    if (debtHint) {
      if (!c.oneHouse) {
        debtHint.innerHTML = '주택금융부채 공제는 <b>실거주 1세대 1주택</b>만 대상입니다 — 지금은 공제 0원으로 계산됩니다';
      } else if (c.debt <= 0) {
        debtHint.innerHTML = '대출이 없으면 공제 0원입니다';
      } else if (R.houseBase <= 0) {
        debtHint.innerHTML = '주택이 있어야 주택금융부채 공제를 받을 수 있습니다 (공제 0원)';
      } else {
        debtHint.innerHTML = '공제액 <b>' + won(R.debtDeduct) + '</b> = 대출잔액 × ' + pct(c.pmode === 'price' ? R.rate : (c.oneHouse ? 0.45 : 0.60))
          + ' (과세표준 한도 · 최대 5,000만 원)'
          + (R.debtDeduct >= DEBT_CAP ? ' — 5,000만 원 한도 적용' : '')
          + (c.pmode === 'base' ? ' · 과세표준 모드에선 1주택 비율 45%로 어림' : '');
      }
    }

    /* 결과 */
    var hero = $('calc-hero');
    $('calc-total').textContent = fmt(R.total);
    $('calc-total-kr').textContent = koAmount(R.total);
    $('calc-year-badge').textContent = c.year + '년 기준' + (c.year === 2027 ? ' · 요율 확정' : '');
    $('calc-oneline').innerHTML = '소득분 <b>' + won(R.incomePrem) + '</b> + 재산분 <b>' + won(R.assetPrem)
      + '</b> = 건강보험료 <b>' + won(R.health) + '</b>, 장기요양보험료 <b>' + won(R.ltcPrem)
      + '</b> (' + c.year + '년 ' + LTC_PCT[c.year] + ')';

    hero.classList.remove('is-ok', 'is-fail', 'is-caution');

    /* 내역 */
    $('r-income-note').textContent = c.itype === 'work'
      ? '연 ' + won(c.income) + '의 50% = ' + won(R.reflected) + ' ÷ 12'
      : '반영 소득 ' + won(R.reflected) + ' ÷ 12';
    $('r-income-monthly').textContent = won(R.monthly);
    $('r-income-prem-note').textContent = R.capped
      ? (R.rawIncomePrem > R.incomePrem
          ? '건강보험료 상한 4,591,740원 적용 — 초과분 ' + won(R.rawIncomePrem - R.incomePrem) + ' 차감 (원래 ' + won(R.rawIncomePrem) + ')'
          : '건강보험료 상한 4,591,740원 적용')
      : (R.floorApplied
          ? '소득월액 28만 원 이하 → 최저보험료 20,160원 적용'
          : '소득월액 × 7.19%');
    $('r-income-prem').textContent = won(R.incomePrem);

    $('r-asset-note').textContent = '과세표준 ' + won(R.totalBase) + ' − 기본공제 1억 원'
      + (R.debtDeduct > 0 ? ' − 부채공제 ' + won(R.debtDeduct) : '');
    $('r-asset-after').textContent = won(R.after);
    $('r-asset-grade').textContent = R.grade ? (R.grade + '등급 · ' + R.score + '점') : '0점 (공제 후 재산 없음)';
    $('r-asset-prem-note').textContent = (R.capped && R.rawAssetPrem > R.assetPrem)
      ? '건강보험료 상한 4,591,740원 적용 — 초과분 ' + won(R.rawAssetPrem - R.assetPrem) + ' 차감'
      : '점수 × 211.5원 (10원 미만 절사)';
    $('r-asset-prem').textContent = won(R.assetPrem);
    $('r-health').textContent = won(R.health) + (R.capped ? ' (상한 적용)' : '');
    $('r-ltc-note').textContent = '건강보험료 × ' + LTC_PCT[c.year] + ' (' + c.year + '년)';
    $('r-ltc').textContent = won(R.ltcPrem);
    $('r-year-note').textContent = '연 환산 ' + won(R.total * 12) + ' · ' + c.year + '년 기준';
    $('r-total').textContent = won(R.total);

    renderOpt(R);
  }

  function renderOpt(R) {
    var c = S.calc;
    var pay = c.retirePay;
    var ltcRate = LTC[c.year];
    var gross = floor10(pay * RATE);
    var health = floor10(gross * 0.5);
    var discount = gross - health;
    var ltcPrem = floor10(health * ltcRate);
    var total = health + ltcPrem;

    var kor = $('opt-pay-kr');
    if (kor) kor.textContent = koAmount(pay);

    $('opt-gross').textContent = pay > 0 ? won(gross) : '—';
    $('opt-discount').textContent = pay > 0 ? '−' + won(discount) : '—';
    $('opt-health').textContent = pay > 0 ? won(health) : '—';
    $('opt-ltc').textContent = pay > 0 ? won(ltcPrem) : '—';
    $('opt-ltc-note').textContent = '건강보험료 × ' + LTC_PCT[c.year] + ' (' + c.year + '년)';
    $('opt-total').textContent = pay > 0 ? won(total) : '—';
    $('opt-year-note').textContent = c.year + '년 기준 · 36개월 합계 ' + (pay > 0 ? won(total * 36) : '—');

    $('opt-region-pay').textContent = won(R.total);
    $('opt-cont-pay').textContent = pay > 0 ? won(total) : '—';
    $('opt-cont-em').textContent = pay > 0 ? '매월 · 36개월 ' + won(total * 36) : '매월';

    var cardRegion = $('opt-card-region');
    var cardCont = $('opt-card-cont');
    cardRegion.classList.remove('is-win');
    cardCont.classList.remove('is-win');
    var summary = $('opt-summary');
    summary.classList.add('insight');

    if (pay <= 0) {
      summary.innerHTML = '퇴직 전 12개월 평균 보수월액을 입력하면 <b>임의계속가입 보험료</b>와 지금 지역보험료를 비교해 드립니다.';
      return;
    }
    if (total < R.total) {
      cardCont.classList.add('is-win');
      summary.innerHTML = '임의계속가입이 <b>월 ' + won(R.total - total) + ' 저렴합니다</b>. 36개월이면 <b>' + won((R.total - total) * 36) + '</b> 차이입니다. 재산·다른 소득이 클수록 차이가 벌어집니다.';
    } else if (total > R.total) {
      cardRegion.classList.add('is-win');
      summary.innerHTML = '지역가입자가 <b>월 ' + won(total - R.total) + ' 저렴합니다</b>. 다만 재취업·소득 변동이 생기면 임의계속가입이 유리해질 수 있고, 임의계속가입은 <b>부양자 등재</b>도 유지됩니다.';
    } else {
      summary.innerHTML = '두 보험료가 <b>같습니다</b>. 임의계속가입은 재산이 많거나 소득 변동이 있을 때 안정적입니다.';
    }
  }

  /* ---------- 탭 1 → 탭 2 값 넘기기 ---------- */
  function syncCalcInputs() {
    var c = S.calc;
    var map = {
      'calc-income': c.income, 'calc-house': c.house, 'calc-deposit': c.deposit,
      'calc-rent': c.rent, 'calc-otherbase': c.otherBase, 'calc-debt': c.debt, 'opt-pay': c.retirePay
    };
    Object.keys(map).forEach(function (id) {
      var el = $(id);
      if (el) el.value = map[id] ? fmt(map[id]) : '0';
    });
    $$('.seg-btn[data-itype]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-itype') === c.itype ? 'true' : 'false');
    });
    $$('.seg-btn[data-cmode]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-cmode') === c.pmode ? 'true' : 'false');
    });
    $$('.seg-btn[data-coh]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-coh') === (c.oneHouse ? '1' : '0') ? 'true' : 'false');
    });
    $$('.seg-year button[data-year]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-year')) === c.year ? 'true' : 'false');
    });
  }

  $('chk-to-calc').addEventListener('click', function () {
    var c = S.check;
    var b = checkBase();
    var evalIncome = c.biz + c.other + (c.fin > FIN_EXCLUDE ? c.fin : 0) + Math.floor((c.work + c.pen) * 0.5);
    S.calc.income = evalIncome;
    S.calc.itype = 'biz';
    S.calc.pmode = 'base';
    S.calc.house = b.total;
    S.calc.oneHouse = c.oneHouse;
    S.calc.otherBase = 0;
    syncCalcInputs();
    renderAll();
    showTab('calc', true);
    var target = $('calc-result');
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('탭 1의 소득(반영 비율 적용)과 재산 과세표준을 옮겼습니다');
  });

  /* ---------- 결과 복사 · 입력 비우기 ---------- */
  $('calc-copy').addEventListener('click', function () {
    var c = S.calc;
    var R = calcAll();
    var pay = c.retirePay;
    var ltcRate = LTC[c.year];
    var gross = floor10(pay * RATE);
    var optHealth = floor10(gross * 0.5);
    var optLtc = floor10(optHealth * ltcRate);
    var optTotal = optHealth + optLtc;

    var lines = [];
    lines.push('[번제로] 지역가입자 건보료 모의 계산 (' + c.year + '년 기준)');
    lines.push('· 연간 소득: ' + won(c.income) + (c.itype === 'work' ? ' (근로·연금 50% 반영 → ' + won(R.reflected) + ')' : ' (사업·기타 100% 반영)'));
    lines.push('· 재산세 과세표준 합계: ' + won(R.totalBase)
      + (c.pmode === 'price' && c.house > 0 ? ' (공시가격 ' + won(c.house) + ' × ' + pct(fmvRate(c.house, c.oneHouse)) + ')' : '')
      + (R.rentEval > 0 ? ' (전월세 평가 ' + won(R.rentEval) + ' 포함)' : ''));
    lines.push('· 재산 공제: 기본공제 1억 원' + (R.debtDeduct > 0 ? ' + 주택금융부채 ' + won(R.debtDeduct) : '') + ' → ' + won(R.after)
      + (R.grade ? ' (' + R.grade + '등급 ' + R.score + '점)' : ' (0점)'));
    lines.push('· 소득보험료 ' + won(R.incomePrem) + (R.capped ? ' (상한 적용' + (R.rawIncomePrem > R.incomePrem ? ' — 초과분 차감' : '') + ')' : (R.floorApplied ? ' (최저보험료 적용)' : '')) + ' + 재산보험료 ' + won(R.assetPrem) + ' = 건강보험료 ' + won(R.health));
    lines.push('· 장기요양보험료 ' + won(R.ltcPrem) + ' (' + LTC_PCT[c.year] + ')');
    lines.push('· 월 합계: ' + won(R.total) + ' (연 ' + won(R.total * 12) + ')');
    if (pay > 0) {
      lines.push('· 임의계속가입(평균 보수월액 ' + won(pay) + '): 월 ' + won(optTotal) + ' (건강 ' + won(optHealth) + ' + 장기요양 ' + won(optLtc) + ')');
    }
    lines.push('※ 참고용 모의 계산 · 실제 금액은 국민건강보험공단 고지서 기준');
    copyText(lines.join('\n'), '계산 결과를 복사했습니다');
  });

  $('calc-reset').addEventListener('click', function () {
    S.calc = {
      year: 2027, income: 0, itype: 'work',
      pmode: 'price', oneHouse: true, house: 0,
      deposit: 0, rent: 0, otherBase: 0, debt: 0, retirePay: 0
    };
    syncCalcInputs();
    renderAll();
    toast('입력을 비웠습니다');
  });

  /* ---------- 이벤트 연결 ---------- */
  bindSeg('data-rel', function (v) { S.check.rel = v; });
  bindSeg('data-reg', function (v) { S.check.reg = v; });
  bindSeg('data-pmode', function (v) { S.check.pmode = v; });
  bindSeg('data-oh', function (v) { S.check.oneHouse = v === '1'; });
  bindSeg('data-itype', function (v) { S.calc.itype = v; });
  bindSeg('data-cmode', function (v) { S.calc.pmode = v; });
  bindSeg('data-coh', function (v) { S.calc.oneHouse = v === '1'; });

  $$('.seg-year button[data-year]').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('.seg-year button[data-year]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      S.calc.year = Number(b.getAttribute('data-year'));
      renderAll();
    });
  });

  $('chk-married').addEventListener('change', function () { S.check.married = this.checked; renderAll(); });
  $('chk-disabled').addEventListener('change', function () { S.check.disabled = this.checked; renderAll(); });
  $('chk-rental').addEventListener('change', function () { S.check.rental = this.checked; renderAll(); });
  $('chk-sibling-ok').addEventListener('change', function () { S.check.siblingOk = this.checked; renderAll(); });

  bindAmt('chk-spouse', function (n) { S.check.spouse = n; });
  bindAmt('chk-biz', function (n) { S.check.biz = n; });
  bindAmt('chk-work', function (n) { S.check.work = n; });
  bindAmt('chk-pen', function (n) { S.check.pen = n; });
  bindAmt('chk-fin', function (n) { S.check.fin = n; });
  bindAmt('chk-other', function (n) { S.check.other = n; });
  bindAmt('chk-house', function (n) { S.check.house = n; });
  bindAmt('chk-otherbase', function (n) { S.check.otherBase = n; });

  bindAmt('calc-income', function (n) { S.calc.income = n; });
  bindAmt('calc-house', function (n) { S.calc.house = n; });
  bindAmt('calc-deposit', function (n) { S.calc.deposit = n; });
  bindAmt('calc-rent', function (n) { S.calc.rent = n; });
  bindAmt('calc-otherbase', function (n) { S.calc.otherBase = n; });
  bindAmt('calc-debt', function (n) { S.calc.debt = n; });
  bindAmt('opt-pay', function (n) { S.calc.retirePay = n; });

  /* ---------- 렌더 ---------- */
  function renderAll() {
    try { renderCheck(); } catch (e) { if (window.console) console.error(e); }
    try { renderCalc(); } catch (e) { if (window.console) console.error(e); }
  }

  window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });

  /* 시작 — 입력칸에 들어 있는 기본값을 상태와 맞춘다 */
  (function initFromInputs() {
    var ids = {
      'chk-spouse': ['check', 'spouse'], 'chk-biz': ['check', 'biz'], 'chk-work': ['check', 'work'],
      'chk-pen': ['check', 'pen'], 'chk-fin': ['check', 'fin'], 'chk-other': ['check', 'other'],
      'chk-house': ['check', 'house'], 'chk-otherbase': ['check', 'otherBase'],
      'calc-income': ['calc', 'income'], 'calc-house': ['calc', 'house'], 'calc-deposit': ['calc', 'deposit'],
      'calc-rent': ['calc', 'rent'], 'calc-otherbase': ['calc', 'otherBase'], 'calc-debt': ['calc', 'debt'],
      'opt-pay': ['calc', 'retirePay']
    };
    Object.keys(ids).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      S[ids[id][0]][ids[id][1]] = parseNum(el.value);
      el.value = fmt(parseNum(el.value));
    });
  })();

  renderAll();
  showTab(tabFromUrl(), false);
})();
