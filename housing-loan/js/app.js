/* ==========================================================================
   🏠 청약 가점 + DSR·대출한도 계산기 — 번제로 (번거로움 ZERO)
   2026~2027년 기준 · 모든 계산은 브라우저 안에서만 (서버 전송 0)
   - 저장: localStorage 'bunzero.housingLoan.v1' (이 기기에만)
   - 근거: 주택공급에 관한 규칙 별표 1 · 제10조 · 제28조 · 제35조의3 · 제41조 · 제43조
           금융위원회 3단계 스트레스 DSR 시행방안(2025.5.20) · 은행연합회 2026년 하반기 공시
           금융위원회 2026.8.13 금융 종합대책 · 2026.12.10 가계부채 점검회의
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 기준값 (2026-12-19 확인) ---------- */
  var STORE_KEY = 'bunzero.housingLoan.v1';

  /* 2026년 적용 도시근로자 가구원수별 가구당 월평균소득 (2025년도 통계, 원/월) */
  var INCOME_BASE = { 3: 7533763, 4: 8802202, 5: 9326985, 6: 9906263, 7: 10485541, 8: 11064819 };
  var INCOME_PER_EXTRA = 579278; /* 9인 이상 1인당 추가 (100% 기준) */

  /* 스트레스 DSR (2026.7~12 공시 · 2027 상반기 지방 2단계 유지) */
  var STRESS = {
    metro: {
      base: 3.0, stage: 1.0, stageLabel: '3단계 100%', label: '수도권·규제지역',
      ratio: { var: 1.0, mix5: 0.8, mix10: 0.6, mix15: 0.4, cycle5: 0.4, cycle10: 0.3, fixed: 0 }
    },
    local: {
      base: 1.5, stage: 0.5, stageLabel: '2단계 50%', label: '지방(비수도권 비규제)',
      ratio: { var: 1.0, mix5: 0.6, mix10: 0.4, mix15: 0.2, cycle5: 0.3, cycle10: 0.2, fixed: 0 }
    }
  };
  var RATE_TYPE_NAME = {
    var: '변동형', mix5: '혼합형 5년 고정', mix10: '혼합형 10년 고정', mix15: '혼합형 15년 고정',
    cycle5: '주기형 5년 주기', cycle10: '주기형 10년 주기', fixed: '순수 고정형'
  };
  var RATE_TYPE_FIXED = { var: 0, mix5: 5, mix10: 10, mix15: 15, cycle5: 0, cycle10: 0, fixed: 99 };
  var METHOD_NAME = { equalP: '원리금균등', equalR: '원금균등', increasing: '체증식' };
  var METHOD_DESC = { equalP: '매달 같은 금액', equalR: '첫 달이 가장 큼', increasing: '매달 늘어남' };

  /* LTV · 수도권·규제지역 주택가격별 주담대 한도 */
  var LTV_REG = 0.4, LTV_NOREG = 0.7;
  var PRICE_CAP = { 15: 600000000, 25: 400000000, over: 200000000 };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseISO(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim());
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
    return d;
  }
  function addYears(d, n) {
    var y = d.getFullYear() + n;
    var r = new Date(y, d.getMonth(), d.getDate());
    if (r.getMonth() !== d.getMonth()) r = new Date(y, d.getMonth() + 1, 0);
    return r;
  }
  function addMonths(d, n) {
    var r = new Date(d.getFullYear(), d.getMonth() + n, d.getDate());
    var want = ((d.getMonth() + n) % 12 + 12) % 12;
    if (r.getMonth() !== want) r = new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
    return r;
  }
  function diffMonths(from, to) {
    if (!from || !to) return 0;
    var m = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
    if (to.getDate() < from.getDate()) m--;
    return m < 0 ? 0 : m;
  }
  function ymdText(from, to) {
    var months = diffMonths(from, to);
    var y = Math.floor(months / 12), mo = months % 12;
    var anchor = addMonths(from, months);
    var days = Math.floor((to - anchor) / 86400000);
    if (days < 0) days = 0;
    var out = '';
    if (y > 0) out += y + '년 ';
    if (mo > 0 || y > 0) out += mo + '개월 ';
    out += days + '일';
    return out.trim();
  }
  function ymdShort(from, to) {
    var months = diffMonths(from, to);
    var y = Math.floor(months / 12), mo = months % 12;
    if (y > 0) return y + '년' + (mo > 0 ? ' ' + mo + '개월' : '');
    return mo + '개월';
  }
  function dotDate(d) {
    if (!d) return '—';
    return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate();
  }
  function isoDot(s) {
    var d = parseISO(s);
    return d ? dotDate(d) : '—';
  }
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }
  function eokShort(n) {
    n = Math.round(Number(n) || 0);
    if (n === 0) return '0원';
    if (n < 0) return '-' + eokShort(-n);
    if (n >= 100000000) {
      var eok = Math.floor(n / 100000000);
      var man = Math.round((n - eok * 100000000) / 10000);
      if (man >= 10000) { eok += 1; man -= 10000; }
      if (man === 0) return fmt(eok) + '억 원';
      return fmt(eok) + '억 ' + fmt(man) + '만 원';
    }
    if (n >= 10000) {
      var man2 = Math.round(n / 10000);
      if (man2 >= 10000) return eokShort(n);
      return fmt(man2) + '만 원';
    }
    return fmt(n) + '원';
  }
  function fmtPct(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, function (m) { return m.indexOf('.') === 0 ? '' : m; });
  }
  function pct2(v) { return (Math.round(Number(v) * 100) / 100).toFixed(2); }
  function signPct(v) { return (v >= 0 ? '+' : '−') + pct2(Math.abs(v)); }
  function parseNum(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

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

  var NOW = new Date();
  var TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
  var TODAY_ISO = isoOf(TODAY);

  /* ---------- 상태 · 기본값 ---------- */
  var DEFAULTS = {
    /* 청약 가점 */
    noticeDate: TODAY_ISO,
    birth: '1990-05-23',
    married: 'yes',
    marriageDate: '2018-05-20',
    ownState: 'none',
    disposeDate: '',
    parents: 0,
    children: 1,
    acctDate: '2015-03-10',
    spouseAcctDate: '2019-06-01',
    /* DSR·대출한도 */
    dIncome: 50000000,
    dExisting: 0,
    dRate: 4.0,
    dTerm: 30,
    dMethod: 'equalP',
    dRateType: 'var',
    dRegion: 'metro',
    dLender: 'bank',
    dHousePrice: 0,
    dRegulated: false,
    /* 특별공급 자격 체크 */
    spType: 'first',
    spNoHouse: true,
    spEverOwned: false,
    spAcctOk: true,
    spTax5: true,
    spBorn2024: false,
    spProp3_3: false,
    spMarried: true,
    spMarriageDate: '2022-05-01',
    spChild: true,
    spUnder2: true,
    spSingle: false,
    spIncome: 6000000,
    spHousehold: 3,
    spDual: false,
    spHouseType: 'private'
  };

  function copyDefaults() {
    var o = {};
    Object.keys(DEFAULTS).forEach(function (k) { o[k] = DEFAULTS[k]; });
    return o;
  }
  var S = copyDefaults();

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장소 막힘 무시 */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      var d = copyDefaults();
      ['noticeDate', 'birth', 'marriageDate', 'disposeDate', 'acctDate', 'spouseAcctDate', 'spMarriageDate'].forEach(function (k) {
        if (typeof o[k] === 'string' && (o[k] === '' || parseISO(o[k]))) d[k] = o[k];
      });
      if (o.married === 'yes' || o.married === 'no') d.married = o.married;
      if (o.ownState === 'none' || o.ownState === 'disposed' || o.ownState === 'owned') d.ownState = o.ownState;
      ['parents', 'children', 'dTerm', 'spHousehold'].forEach(function (k) {
        if (typeof o[k] === 'number' && isFinite(o[k])) d[k] = Math.floor(o[k]);
      });
      if (d.parents < 0 || d.parents > 4) d.parents = DEFAULTS.parents;
      if (d.children < 0 || d.children > 6) d.children = DEFAULTS.children;
      if ([10, 15, 20, 30, 40, 50].indexOf(d.dTerm) < 0) d.dTerm = DEFAULTS.dTerm;
      if (d.spHousehold < 1 || d.spHousehold > 10) d.spHousehold = DEFAULTS.spHousehold;
      ['dIncome', 'dExisting', 'dHousePrice', 'spIncome'].forEach(function (k) {
        if (typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0) d[k] = Math.min(Math.floor(o[k]), 9999999999999);
      });
      if (typeof o.dRate === 'number' && isFinite(o.dRate)) d.dRate = clamp(Math.round(o.dRate * 100) / 100, 0, 30);
      if (o.dMethod === 'equalP' || o.dMethod === 'equalR' || o.dMethod === 'increasing') d.dMethod = o.dMethod;
      if (RATE_TYPE_NAME[o.dRateType]) d.dRateType = o.dRateType;
      if (o.dRegion === 'metro' || o.dRegion === 'local') d.dRegion = o.dRegion;
      if (o.dLender === 'bank' || o.dLender === 'nonbank') d.dLender = o.dLender;
      if (o.spType === 'first' || o.spType === 'newlywed' || o.spType === 'newborn') d.spType = o.spType;
      if (o.spHouseType === 'public' || o.spHouseType === 'private') d.spHouseType = o.spHouseType;
      ['dRegulated', 'spNoHouse', 'spEverOwned', 'spAcctOk', 'spTax5', 'spBorn2024', 'spProp3_3', 'spMarried', 'spChild', 'spUnder2', 'spSingle', 'spDual'].forEach(function (k) {
        if (typeof o[k] === 'boolean') d[k] = o[k];
      });
      S = d;
    } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  }

  /* ==========================================================================
     🏠 청약 가점 계산
     ========================================================================== */

  /* 미성년 가입기간 인정 (주택공급에 관한 규칙 제10조 제6항)
     - 2023.12.31 이전 미성년 기간: 최대 2년
     - 2024.1.1 이후 미성년 기간: 합산해 최대 5년
     - 성년(만 19세) 이후 기간: 그대로 인정 */
  function creditAcct(acctDate, birthDate, notice) {
    var out = { months: 0, raw: 0, minorRaw: 0, minorCredited: 0, adultMonths: 0, pre: 0, post: 0, capped: false };
    if (!acctDate || !notice || acctDate > notice) return out;
    out.raw = diffMonths(acctDate, notice);
    if (!birthDate) { out.months = out.raw; return out; }
    var adult = addYears(birthDate, 19);
    if (acctDate >= adult) { out.months = out.raw; out.adultMonths = out.raw; return out; }

    var minorEnd = notice < adult ? notice : adult;
    out.minorRaw = diffMonths(acctDate, minorEnd);
    var cut = new Date(2024, 0, 1);
    var preEnd = minorEnd < cut ? minorEnd : cut;
    out.pre = acctDate < preEnd ? diffMonths(acctDate, preEnd) : 0;
    var postStart = acctDate > cut ? acctDate : cut;
    out.post = postStart < minorEnd ? diffMonths(postStart, minorEnd) : 0;
    var preCap = Math.min(out.pre, 24);
    out.minorCredited = Math.min(preCap + out.post, 60);
    out.capped = out.minorCredited < out.minorRaw;
    var adultStart = acctDate > adult ? acctDate : adult;
    out.adultMonths = notice > adultStart ? diffMonths(adultStart, notice) : 0;
    out.months = out.adultMonths + out.minorCredited;
    return out;
  }

  function acctScore(months) {
    if (months <= 0) return 1;
    if (months < 6) return 1;
    if (months < 12) return 2;
    if (months < 24) return 3;
    if (months >= 180) return 17;
    return Math.min(17, 2 + Math.floor(months / 12));
  }
  function houseScore(months) {
    if (months < 12) return 2;
    if (months >= 180) return 32;
    return Math.min(32, 2 + Math.floor(months / 12) * 2);
  }
  function famScore(count) { return Math.min(35, 5 + 5 * count); }
  function spouseAcctScore(months) {
    var half = Math.floor(months / 2);
    if (half < 6) return 1;
    if (half < 12) return 2;
    return 3;
  }

  function calcCheongyak() {
    var notice = parseISO(S.noticeDate) || TODAY;
    var birth = parseISO(S.birth);
    var married = S.married === 'yes';
    var marriage = parseISO(S.marriageDate);
    var dispose = parseISO(S.disposeDate);
    var acct = parseISO(S.acctDate);
    var spouseAcct = parseISO(S.spouseAcctDate);

    var r = {
      notice: notice, married: married, warn: [], ownedNow: S.ownState === 'owned',
      house: { score: 0, months: 0, start: null, state: 'ok', note: '', detail: '' },
      fam: { count: 0, spouse: 0, parents: S.parents, children: S.children, score: 5, detail: '' },
      acct: { ownMonths: 0, ownScore: 0, credit: null, spouseMonths: 0, spouseScore: 0, total: 0, detail: '' }
    };

    /* ① 무주택기간 */
    var h = r.house;
    if (!birth) {
      h.state = 'caution'; h.detail = '생년월일을 입력하시기 바랍니다'; h.note = '생년월일을 입력하면 만 30세가 되는 날을 자동으로 계산합니다.';
    } else {
      var b30 = addYears(birth, 30);
      var b18 = addYears(birth, 18);
      var marriageBad = !!(married && marriage && marriage < b18);
      var marriageOk = !!(married && marriage && !marriageBad);
      if (marriageBad) {
        r.warn.push('혼인신고일(' + dotDate(marriage) + ')이 생년월일(' + dotDate(birth) + ') 기준 만 18세가 되는 날보다 빠릅니다. 혼인신고일을 다시 확인하시기 바랍니다.');
      }
      if (S.ownState === 'owned') {
        h.state = 'fail'; h.score = 0; h.months = 0; h.start = null;
        h.detail = '현재 주택 보유 · 가점제 제외';
        h.note = '입주자모집공고일 현재 세대에 주택(분양권 포함)이 있으면 1순위 가점제 대상에서 빠지고 추첨제 대상이 됩니다.';
      } else if (notice < b30 && !marriageOk) {
        h.state = 'under30'; h.score = 0; h.months = 0; h.start = b30;
        if (marriageBad) {
          h.detail = '만 30세 미만 · 0점 (혼인신고일 확인 필요)';
          h.note = '혼인신고일이 생년월일 기준 만 18세가 되는 날보다 빠르게 입력되어 만 30세가 되는 ' + dotDate(b30) + '부터 기산했습니다. 혼인신고일을 다시 확인하시기 바랍니다.';
        } else {
          h.detail = '만 30세 미만 미혼 · 0점 (' + dotDate(b30) + '부터 기산)';
          h.note = '만 30세 미만 미혼 무주택자는 아직 무주택기간이 시작되지 않아 0점입니다. 만 30세가 되는 ' + dotDate(b30) + '부터 기간을 셉니다.';
        }
      } else {
        var base = b30;
        if (marriageOk && marriage < b30) base = marriage;
        if (S.ownState === 'disposed' && dispose && dispose > base) base = dispose;
        h.start = base;
        if (S.ownState === 'disposed' && !dispose) {
          h.state = 'caution';
          h.note = '주택 처분일을 입력하면 무주택기간이 정확해집니다. (지금은 만 30세·혼인신고일 기준으로 계산)';
        }
        var m = notice > base ? diffMonths(base, notice) : 0;
        h.months = m;
        h.score = houseScore(m);
        h.detail = (m > 0 ? ymdShort(base, notice) : '1년 미만') + ' · ' + dotDate(base) + ' 기산';
      }
    }

    /* ② 부양가족 수 */
    var f = r.fam;
    f.spouse = married ? 1 : 0;
    f.count = f.spouse + f.parents + f.children;
    f.score = famScore(f.count);
    f.detail = f.count + '명 (배우자 ' + f.spouse + ' · 직계존속 ' + f.parents + ' · 미혼 자녀 ' + f.children + ')';

    /* ③ 청약통장 가입기간 */
    var a = r.acct;
    if (acct) {
      a.credit = creditAcct(acct, birth, notice);
      a.ownMonths = a.credit.months;
      a.ownScore = acctScore(a.ownMonths);
      if (a.credit.capped && a.credit.minorRaw > a.credit.minorCredited) {
        r.warn.push('미성년 가입기간은 최대 5년(2023년 이전 최대 2년 + 2024년 이후 합산)까지만 인정돼 ' + a.credit.minorRaw + '개월 중 ' + a.credit.minorCredited + '개월을 인정했습니다.');
      }
    } else {
      a.ownScore = 0;
    }
    if (married && spouseAcct && spouseAcct <= notice) {
      a.spouseMonths = diffMonths(spouseAcct, notice);
      a.spouseScore = spouseAcctScore(a.spouseMonths);
    }
    a.total = Math.min(17, a.ownScore + a.spouseScore);
    var ownTxt = acct ? (a.ownMonths > 0 ? ymdShort(acct, addMonths(acct, a.ownMonths)) : '6개월 미만') + ' → ' + a.ownScore + '점' : '가입일 미입력';
    a.detail = '본인 ' + ownTxt + (married ? ' · 배우자 ' + (a.spouseScore ? a.spouseScore + '점' : '없음') : '');

    r.total = h.score + f.score + a.total;
    return r;
  }

  function scCard(name, pt, max, detail) {
    return '<div class="sc-card' + (pt === 0 ? ' is-zero' : '') + '">' +
      '<span class="sc-name">' + name + '</span>' +
      '<span class="sc-pt">' + pt + '<small>/ ' + max + '점</small></span>' +
      '<span class="sc-detail">' + detail + '</span></div>';
  }

  var lastCalcCopy = '';
  function renderCalc() {
    var r = calcCheongyak();
    var w1 = (r.house.score / 84 * 100).toFixed(2), w2 = (r.fam.score / 84 * 100).toFixed(2), w3 = (r.acct.total / 84 * 100).toFixed(2);
    var h = '';

    h += '<div class="result-hero' + (r.ownedNow ? ' is-caution' : '') + '">';
    h += '<div class="res-badge-row"><span class="rh-label">🏠 청약 가점 · 84점 만점</span><span class="rh-label rh-sub">기준일 ' + dotDate(r.notice) + '</span></div>';
    h += '<span class="rh-title">내 예상 청약 가점</span>';
    h += '<span class="rh-amount">' + r.total + '<small>점</small></span>';
    h += '<p class="rh-korean">84점 만점에 ' + r.total + '점 (' + Math.round(r.total / 84 * 100) + '%)</p>';
    h += '<p class="rh-oneline">무주택기간 <b>' + r.house.score + '점</b> + 부양가족 <b>' + r.fam.score + '점</b> + 청약통장 <b>' + r.acct.total + '점</b> = <b>' + r.total + '점</b>. 가점 동점이면 통장 가입기간이 긴 사람이 유리합니다.</p>';
    h += '</div>';

    h += '<div class="score-bar" aria-hidden="true"><span style="width:' + w1 + '%;background:#1d4ed8"></span><span style="width:' + w2 + '%;background:#0b7a52"></span><span style="width:' + w3 + '%;background:#b45309"></span></div>';
    h += '<p class="score-legend"><span><i style="background:#1d4ed8"></i>무주택기간 <b>' + r.house.score + '/32</b></span><span><i style="background:#0b7a52"></i>부양가족 <b>' + r.fam.score + '/35</b></span><span><i style="background:#b45309"></i>청약통장 <b>' + r.acct.total + '/17</b></span></p>';

    h += '<div class="score-grid">';
    h += scCard('① 무주택기간', r.house.score, 32, r.house.detail);
    h += scCard('② 부양가족 수', r.fam.score, 35, r.fam.detail);
    h += scCard('③ 청약통장 가입기간', r.acct.total, 17, r.acct.detail);
    h += '</div>';

    /* 안내·주의 */
    var notes = [];
    if (r.house.note) notes.push({ state: r.house.state === 'fail' || r.house.state === 'caution' ? 'caution' : 'off', text: r.house.note });
    r.warn.forEach(function (t) { notes.push({ state: 'caution', text: t }); });
    if (r.ownedNow) notes.push({ state: 'caution', text: '추첨제로는 청약할 수 있습니다. 다만 전용면적 60㎡ 이하·공시가격 1.3억 원(비수도권 8천만 원) 이하 소형·저가주택 1호는 무주택으로 인정됩니다.' });
    if (notes.length) {
      h += '<div class="chk-list">';
      notes.forEach(function (n) {
        h += '<div class="chk-item is-' + n.state + '"><span class="chk-ico" aria-hidden="true">' + (n.state === 'caution' ? '!' : 'i') + '</span><div class="chk-body"><span>' + n.text + '</span></div></div>';
      });
      h += '</div>';
    }

    /* 상세 내역 */
    h += '<div class="bd-list">';
    h += '<p class="bd-title">점수 내역</p>';
    h += '<div class="bd-row"><div class="bd-l"><b>① 무주택기간</b><em>' + (r.house.start ? dotDate(r.house.start) + ' 기산' + (r.house.months > 0 ? ' · ' + ymdShort(r.house.start, r.notice) : '') : esc(r.house.detail)) + '</em></div><b>' + r.house.score + '점 / 32</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>② 부양가족 수</b><em>' + esc(r.fam.detail) + '</em></div><b>' + r.fam.score + '점 / 35</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>③ 청약통장 · 본인</b><em>' + (r.acct.credit ? (isoDot(S.acctDate) + ' 가입 · 인정 ' + ymdShort(parseISO(S.acctDate), addMonths(parseISO(S.acctDate), r.acct.ownMonths)) + (r.acct.credit.minorRaw > 0 ? ' (미성년 ' + r.acct.credit.minorCredited + '개월 인정 / ' + r.acct.credit.minorRaw + '개월)' : '')) : '가입일을 입력하시기 바랍니다') + '</em></div><b>' + r.acct.ownScore + '점</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>③ 청약통장 · 배우자 (50%)</b><em>' + (r.acct.spouseScore ? (isoDot(S.spouseAcctDate) + ' 가입 · ' + ymdShort(parseISO(S.spouseAcctDate), r.notice) + '의 50% → 최대 3점') : (r.married ? '배우자 통장 가입일 없음 · 0점' : '미혼 · 0점')) + '</em></div><b>' + r.acct.spouseScore + '점</b></div>';
    h += '<div class="bd-row is-total"><div class="bd-l"><b>청약 가점 합계</b><em>84점 만점 · 기준일 ' + dotDate(r.notice) + '</em></div><b>' + r.total + '점</b></div>';
    h += '</div>';

    h += '<div class="result-actions">';
    h += '<button type="button" class="btn primary" id="calc-copy" data-gc="housing_calc_copy" data-gc-title="청약가점 → 결과 복사">📋 결과 복사</button>';
    h += '<button type="button" class="btn" id="calc-reset" data-gc="housing_calc_reset" data-gc-title="청약가점 → 예시 값으로 되돌리기">↺ 예시 값으로</button>';
    h += '</div>';
    h += '<p class="res-note">※ 점수는 「주택공급에 관한 규칙」 별표 1(2026.11.24 개정) 기준으로 입력값에서 단순 계산한 참고용입니다. 부양가족 인정(같이 거주·등재기간·해외체류·주택소유)과 무주택 여부는 청약홈 ‘청약자격확인’과 공고문에서 최종 확인하시기 바랍니다.</p>';

    $('calc-result').innerHTML = h;

    lastCalcCopy = [
      '[번제로 청약 가점 계산 결과]',
      '기준일(공고일): ' + isoOf(r.notice),
      '① 무주택기간 ' + r.house.score + '점/32 — ' + r.house.detail,
      '② 부양가족 ' + r.fam.score + '점/35 — ' + r.fam.detail,
      '③ 청약통장 ' + r.acct.total + '점/17 — ' + r.acct.detail,
      '합계: ' + r.total + '점 / 84점'
    ].join('\n');

    /* 상단 보조 문구 */
    var sl = $('spouse-line');
    if (sl) sl.innerHTML = r.married
      ? '배우자 있음 — 부양가족 <b>1명</b>으로 자동 포함됩니다 (주민등록이 분리돼 있어도 포함).'
      : '미혼 — 배우자는 부양가족에 포함되지 않습니다.';
  }

  /* ==========================================================================
     💳 DSR · 대출한도 계산
     ========================================================================== */

  function stressFor(region, rateType, termYears) {
    var cfg = STRESS[region] || STRESS.metro;
    var ratio = cfg.ratio[rateType];
    if (typeof ratio !== 'number') ratio = 1.0;
    var fixed = RATE_TYPE_FIXED[rateType] || 0;
    if (rateType === 'fixed' || fixed >= termYears) ratio = 0;
    return { base: cfg.base, stage: cfg.stage, ratio: ratio, addOn: cfg.base * cfg.stage * ratio, stageLabel: cfg.stageLabel, label: cfg.label };
  }

  /* --- 상환 방식별 수식 --- */
  function equalPPayment(P, annualRate, n) {
    var i = annualRate / 12;
    if (n <= 0) return 0;
    if (i <= 0) return P / n;
    var f = Math.pow(1 + i, n);
    return P * i * f / (f - 1);
  }
  function equalRFirst(P, annualRate, n) { return n > 0 ? P / n + P * (annualRate / 12) : 0; }
  function equalRLast(P, annualRate, n) { return n > 0 ? P / n + (P / n) * (annualRate / 12) : 0; }
  function equalRInterest(P, annualRate, n) { return P * (annualRate / 12) * (n + 1) / 2; }
  function incDeltaPerUnit(annualRate, n) {
    var i = annualRate / 12;
    if (n < 2) return 0;
    if (i <= 0) return 1 / (n * (n - 1) / 2);
    var pv = 0;
    for (var k = 1; k <= n; k++) pv += (k - 1) * Math.pow(1 + i, -k);
    return Math.pow(1 + i, -n) / pv;
  }
  function incTotalPerUnit(annualRate, n) {
    var i = annualRate / 12;
    var d = incDeltaPerUnit(annualRate, n);
    return n * i + d * n * (n - 1) / 2;
  }
  function incFirst(P, annualRate) { return P * (annualRate / 12); }
  function incLast(P, annualRate, n) {
    var d = incDeltaPerUnit(annualRate, n);
    return P * (annualRate / 12) + (n - 1) * d * P;
  }

  /* DSR 기준 최대 원금 (연간 원리금 여력 capacity, 심사금리 annualRate) */
  function limitFor(method, capacityAnnual, annualRate, termYears) {
    if (capacityAnnual <= 0 || termYears <= 0) return 0;
    var n = termYears * 12, i = annualRate / 12;
    if (method === 'equalP') {
      if (i <= 0) return capacityAnnual / 12 * n;
      var f = Math.pow(1 + i, n);
      return (capacityAnnual / 12) * (1 - 1 / f) / i;
    }
    if (method === 'equalR') {
      var coef = 12 / n + i * (12 - 66 / n);
      if (coef <= 0) return 0;
      return capacityAnnual / coef;
    }
    /* increasing: DSR 반영 = 대출기간 평균 연간 원리금 (총 상환액 ÷ 만기) */
    var K = incTotalPerUnit(annualRate, n);
    if (K <= 0) return 0;
    return capacityAnnual * termYears / K;
  }

  function paySummary(P, annualRate, termYears, method) {
    var n = termYears * 12;
    if (P <= 0) return { first: 0, last: 0, total: 0, interest: 0, annual: 0 };
    if (method === 'equalP') {
      var m = equalPPayment(P, annualRate, n);
      return { first: m, last: m, total: m * n, interest: m * n - P, annual: m * 12 };
    }
    if (method === 'equalR') {
      var ti = equalRInterest(P, annualRate, n);
      var i = annualRate / 12;
      return { first: equalRFirst(P, annualRate, n), last: equalRLast(P, annualRate, n), total: P + ti, interest: ti, annual: P * (12 / n) + P * i * (12 - 66 / n) };
    }
    var total = P * incTotalPerUnit(annualRate, n);
    return { first: incFirst(P, annualRate), last: incLast(P, annualRate, n), total: total, interest: total - P, annual: total / termYears };
  }

  function calcDsr() {
    var income = S.dIncome || 0;
    var existing = S.dExisting || 0;
    var rate = S.dRate || 0;
    var term = S.dTerm;
    var method = S.dMethod;
    var ratioLimit = S.dLender === 'nonbank' ? 0.5 : 0.4;
    var lenderName = S.dLender === 'nonbank' ? '비은행권' : '은행권';
    var st = stressFor(S.dRegion, S.dRateType, term);
    var auditRate = rate + st.addOn;
    var annualLimit = income * ratioLimit;
    var capacity = Math.max(0, annualLimit - existing);
    var dsrLimit = Math.floor(limitFor(method, capacity, auditRate / 100, term));
    if (!isFinite(dsrLimit) || dsrLimit < 0) dsrLimit = 0;

    var cap = { house: S.dHousePrice || 0, ltvRate: S.dRegulated ? LTV_REG : LTV_NOREG, ltvCap: null, priceCap: null, binding: 'dsr', final: dsrLimit };
    if (cap.house > 0) {
      cap.ltvCap = Math.floor(cap.house * cap.ltvRate);
      var isCapArea = (S.dRegion === 'metro') || S.dRegulated;
      if (isCapArea) {
        if (cap.house <= 1500000000) cap.priceCap = PRICE_CAP[15];
        else if (cap.house <= 2500000000) cap.priceCap = PRICE_CAP[25];
        else cap.priceCap = PRICE_CAP.over;
      }
      var minCap = Math.min(dsrLimit, cap.ltvCap, cap.priceCap == null ? Infinity : cap.priceCap);
      cap.final = minCap;
      if (cap.ltvCap === minCap && minCap < dsrLimit) cap.binding = 'ltv';
      else if (cap.priceCap != null && cap.priceCap === minCap && minCap < dsrLimit) cap.binding = 'price';
      else cap.binding = 'dsr';
    }
    var finalLimit = cap.final;
    var ps = paySummary(finalLimit, auditRate / 100, term, method);

    /* 상환방식 3종 비교 (DSR 기준) */
    var cmp = ['equalP', 'equalR', 'increasing'].map(function (m) {
      var lim = Math.floor(limitFor(m, capacity, auditRate / 100, term));
      if (!isFinite(lim) || lim < 0) lim = 0;
      var p = paySummary(lim, auditRate / 100, term, m);
      return { method: m, name: METHOD_NAME[m], desc: METHOD_DESC[m], limit: lim, pay: p };
    });

    return {
      income: income, existing: existing, rate: rate, term: term, method: method,
      ratioLimit: ratioLimit, lenderName: lenderName, st: st, auditRate: auditRate,
      annualLimit: annualLimit, capacity: capacity, dsrLimit: dsrLimit, cap: cap,
      finalLimit: finalLimit, ps: ps, cmp: cmp,
      dsrAtLimit: income > 0 ? (existing + ps.annual) / income * 100 : 0
    };
  }

  var lastDsrCopy = '';
  function renderDsr() {
    var r = calcDsr();
    var h = '';
    var noCap = r.capacity <= 0;
    var heroCls = noCap ? ' is-fail' : (r.cap.binding !== 'dsr' ? ' is-caution' : '');

    h += '<div class="result-hero' + heroCls + '">';
    h += '<div class="res-badge-row"><span class="rh-label">💳 DSR ' + Math.round(r.ratioLimit * 100) + '% · ' + r.lenderName + '</span><span class="rh-label rh-sub">' + r.st.label + ' · ' + r.st.stageLabel + '</span></div>';
    h += '<span class="rh-title">예상 최대 주택담보대출 한도</span>';
    if (r.income <= 0) {
      h += '<span class="rh-amount is-word">연소득을 입력하시기 바랍니다</span>';
      h += '<p class="rh-korean">연소득을 넣으면 DSR 기준 한도를 계산합니다</p>';
    } else if (noCap) {
      h += '<span class="rh-amount is-word">0원</span>';
      h += '<p class="rh-korean">기존 대출 상환액이 DSR 한도를 넘어 신규 대출 여력이 없습니다</p>';
    } else {
      h += '<span class="rh-amount is-word">' + eokShort(r.finalLimit) + '</span>';
      h += '<p class="rh-korean">' + fmt(r.finalLimit) + '원 (' + koAmount(r.finalLimit) + ')</p>';
    }
    h += '<p class="rh-oneline">심사금리 <b>연 ' + pct2(r.auditRate) + '%</b> (약정 ' + pct2(r.rate) + '% ' + signPct(r.st.addOn) + '%p) · ' + r.term + '년 ' + METHOD_NAME[r.method] + '<br>월 상환액 <b>' + eokShort(Math.round(r.ps.first)) + '</b>' + (r.method === 'equalP' ? '' : ' <small>(첫 달)</small>') + ' · 총이자 <b>' + eokShort(Math.round(r.ps.interest)) + '</b></p>';
    h += '</div>';

    if (r.cap.binding !== 'dsr' && r.cap.house > 0) {
      h += '<div class="reason-box is-caution"><h3>주택가격·LTV 한도가 더 작습니다</h3><ul>';
      h += '<li>DSR 기준 한도는 <b>' + eokShort(r.dsrLimit) + '</b>인데, ' + (r.cap.binding === 'ltv' ? 'LTV ' + Math.round(r.cap.ltvRate * 100) + '% 한도' : '수도권·규제지역 주택가격별 한도') + '가 <b>' + eokShort(r.finalLimit) + '</b>로 더 작아 최종 한도에 반영됐습니다.</li>';
      h += '</ul></div>';
    }

    h += '<div class="bd-list">';
    h += '<p class="bd-title">계산 내역</p>';
    h += '<div class="bd-row"><div class="bd-l"><b>연소득 (세전)</b><em>DSR 산정 소득</em></div><b>' + fmt(r.income) + '원</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>DSR 규제비율 ' + Math.round(r.ratioLimit * 100) + '% (' + r.lenderName + ')</b><em>연간 원리금 상환 한도</em></div><b>' + eokShort(r.annualLimit) + '</b></div>';
    h += '<div class="bd-row' + (r.existing > 0 ? ' is-minus' : '') + '"><div class="bd-l"><b>기존 대출 연간 원리금</b><em>신용대출·할부·기존 주담대 등</em></div><b>' + (r.existing > 0 ? '− ' : '') + eokShort(r.existing) + '</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>신규 주담대 연간 원리금 여력</b><em>연간 한도 − 기존 대출 원리금</em></div><b>' + eokShort(r.capacity) + '</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>약정금리</b><em>실제 내는 이자 — 이 금리 그대로</em></div><b>연 ' + pct2(r.rate) + '%</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>스트레스 금리 가산</b><em>' + r.st.base.toFixed(1) + '% × ' + r.st.stageLabel + ' × ' + RATE_TYPE_NAME[S.dRateType] + ' ' + Math.round(r.st.ratio * 100) + '% (한도 계산에만 적용)</em></div><b>' + signPct(r.st.addOn) + '%p</b></div>';
    h += '<div class="bd-row is-pick"><div class="bd-l"><b>DSR 심사금리</b><em>약정금리 + 스트레스 가산</em></div><b>연 ' + pct2(r.auditRate) + '%</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>DSR 기준 최대 한도</b><em>' + r.term + '년 · ' + METHOD_NAME[r.method] + ' · 연 ' + pct2(r.auditRate) + '%</em></div><b>' + eokShort(r.dsrLimit) + '</b></div>';
    if (r.cap.house > 0) {
      h += '<div class="bd-row"><div class="bd-l"><b>LTV ' + Math.round(r.cap.ltvRate * 100) + '% 한도</b><em>주택가격 ' + eokShort(r.cap.house) + ' × ' + Math.round(r.cap.ltvRate * 100) + '%' + (S.dRegulated ? ' (규제지역)' : ' (비규제지역)') + '</em></div><b>' + eokShort(r.cap.ltvCap) + '</b></div>';
      if (r.cap.priceCap != null) {
        h += '<div class="bd-row"><div class="bd-l"><b>주택가격별 한도</b><em>수도권·규제지역 · 시가 ' + (r.cap.house <= 1500000000 ? '15억 원 이하 → 6억 원' : (r.cap.house <= 2500000000 ? '15억 초과~25억 이하 → 4억 원' : '25억 초과 → 2억 원')) + '</em></div><b>' + eokShort(r.cap.priceCap) + '</b></div>';
      }
    }
    h += '<div class="bd-row is-total"><div class="bd-l"><b>최종 예상 최대 한도</b><em>DSR' + (r.cap.house > 0 ? ' · LTV · 가격별 한도' : '') + ' 중 가장 작은 금액</em></div><b>' + eokShort(r.finalLimit) + '</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>월 상환액 (첫 달)</b><em>' + METHOD_NAME[r.method] + ' · 심사금리 기준</em></div><b>' + fmt(Math.round(r.ps.first)) + '원</b></div>';
    if (r.method !== 'equalP') {
      h += '<div class="bd-row"><div class="bd-l"><b>월 상환액 (마지막 달)</b><em>' + (r.method === 'equalR' ? '매달 줄어듦' : '매달 늘어남 (첫 달은 이자만)') + '</em></div><b>' + fmt(Math.round(r.ps.last)) + '원</b></div>';
    }
    h += '<div class="bd-row"><div class="bd-l"><b>총 이자</b><em>' + r.term + '년 동안 내는 이자 합계</em></div><b>' + eokShort(Math.round(r.ps.interest)) + '</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>총 상환액 (원금 + 이자)</b><em>' + eokShort(r.finalLimit) + ' + ' + eokShort(Math.round(r.ps.interest)) + '</em></div><b>' + eokShort(Math.round(r.ps.total)) + '</b></div>';
    h += '<div class="bd-row"><div class="bd-l"><b>한도 채웠을 때 DSR</b><em>(기존 ' + eokShort(r.existing) + ' + 신규 ' + eokShort(Math.round(r.ps.annual)) + ') ÷ 연소득</em></div><b>' + pct2(r.dsrAtLimit) + '%</b></div>';
    h += '</div>';

    /* 상환방식 3종 비교 */
    h += '<p class="bd-title" style="margin:16px 0 0">상환방식 3종 비교 (같은 조건 · DSR 기준 한도)</p>';
    h += '<div class="cmp3">';
    r.cmp.forEach(function (c) {
      h += '<div class="cmp-card' + (c.method === r.method ? ' is-pick' : '') + '">';
      h += '<span class="cmp-name">' + c.name + '<small>' + c.desc + '</small></span>';
      h += '<b class="cmp-pay' + (c.limit === 0 ? ' is-zero' : '') + '">' + eokShort(c.limit) + '</b>';
      h += '<span class="cmp-sub">월 ' + eokShort(Math.round(c.pay.first)) + (c.method === 'equalP' ? '' : ' (첫 달)') + '</span>';
      h += '<em>총이자 ' + eokShort(Math.round(c.pay.interest)) + '</em>';
      h += '</div>';
    });
    h += '</div>';

    /* 인사이트 */
    h += '<div class="insight"><h3>💡 한도 더 알아보기</h3>';
    h += '<p><b>실제 내는 이자는 약정금리 연 ' + pct2(r.rate) + '% 그대로</b>입니다. 스트레스 금리는 대출 한도 계산에만 쓰입니다.</p>';
    if (r.capacity > 0 && S.dRateType !== 'mix5' && r.term > 5) {
      var stMix = stressFor(S.dRegion, 'mix5', r.term);
      var limMix = Math.floor(limitFor(r.method, r.capacity, (r.rate + stMix.addOn) / 100, r.term));
      var diff = limMix - r.dsrLimit;
      h += '<p>금리유형을 <b>혼합형 5년 고정</b>으로 바꾸면 스트레스 가산이 ' + signPct(r.st.addOn) + '%p → ' + signPct(stMix.addOn) + '%p로 줄어 DSR 한도가 약 <b>' + eokShort(limMix) + '</b>' + (diff !== 0 ? ' (' + (diff > 0 ? '+' : '−') + eokShort(Math.abs(diff)) + ')' : '') + '로 바뀝니다.</p>';
    }
    if (r.capacity > 0 && S.dRegion === 'metro') {
      var stLoc = stressFor('local', S.dRateType, r.term);
      var limLoc = Math.floor(limitFor(r.method, r.capacity, (r.rate + stLoc.addOn) / 100, r.term));
      h += '<p>담보 주택이 <b>지방(비수도권 비규제)</b>이라면 스트레스 가산이 ' + signPct(stLoc.addOn) + '%p로 낮아져 DSR 한도가 약 <b>' + eokShort(limLoc) + '</b>' + (limLoc !== r.dsrLimit ? ' (' + (limLoc > r.dsrLimit ? '+' : '−') + eokShort(Math.abs(limLoc - r.dsrLimit)) + ')' : '') + '가 됩니다.</p>';
    }
    if (r.capacity > 0 && S.dLender === 'bank') {
      var limNb = Math.floor(limitFor(r.method, Math.max(0, r.income * 0.5 - r.existing), r.auditRate / 100, r.term));
      h += '<p><b>비은행권(DSR 50%)</b> 기준으로 보면 한도가 약 <b>' + eokShort(limNb) + '</b>' + (limNb !== r.dsrLimit ? ' (' + (limNb > r.dsrLimit ? '+' : '−') + eokShort(Math.abs(limNb - r.dsrLimit)) + ')' : '') + '입니다. 다만 금리가 더 높은 경우가 많습니다.</p>';
    }
    if (r.capacity > 0) {
      h += '<p>만기를 <b>30년 → 40년</b>으로 늘리면 같은 소득으로도 DSR 한도가 커지지만, 그만큼 <b>총이자</b>가 늘어납니다. ‘DSR·대출한도’ 탭에서 만기를 바꿔 비교해 보시기 바랍니다.</p>';
    }
    h += '</div>';

    h += '<div class="result-actions">';
    h += '<button type="button" class="btn primary" id="dsr-copy" data-gc="housing_dsr_copy" data-gc-title="DSR → 결과 복사">📋 결과 복사</button>';
    h += '<button type="button" class="btn" id="dsr-reset" data-gc="housing_dsr_reset" data-gc-title="DSR → 예시 값으로 되돌리기">↺ 예시 값으로</button>';
    h += '</div>';
    h += '<p class="res-note">※ 차주단위 DSR은 총대출액 <b>1억 원 초과</b> 차주에 적용됩니다(기존 대출 잔액 포함). 실제 대출 한도·금리는 금융회사 심사(기존 대출의 표준화 환산, 은행별 내규, 우대금리, 신용도, 규제지역 지정 시점 등)에 따라 달라질 수 있습니다. 스트레스 금리·지방 적용 단계는 반기마다 바뀝니다.</p>';

    $('dsr-result').innerHTML = h;

    /* 스트레스 힌트 */
    var hint = $('dsr-stress-hint');
    if (hint) {
      hint.innerHTML = r.st.label + ': 스트레스 금리 <b>' + r.st.base.toFixed(1) + '%</b> × ' + r.st.stageLabel + ' × ' + RATE_TYPE_NAME[S.dRateType] + ' <b>' + Math.round(r.st.ratio * 100) + '%</b> = <b>' + signPct(r.st.addOn) + '%p</b> → 심사금리 <b>연 ' + pct2(r.auditRate) + '%</b>' + (r.st.ratio === 0 ? ' (만기까지 고정이라 스트레스 금리 미적용)' : '');
    }

    lastDsrCopy = [
      '[번제로 DSR·대출한도 계산 결과]',
      '연소득: ' + fmt(r.income) + '원 · 기존 대출 연간 원리금: ' + fmt(r.existing) + '원',
      'DSR 규제: ' + r.lenderName + ' ' + Math.round(r.ratioLimit * 100) + '% · 담보: ' + r.st.label,
      '약정금리 연 ' + pct2(r.rate) + '% + 스트레스 ' + signPct(r.st.addOn) + '%p = 심사금리 연 ' + pct2(r.auditRate) + '%',
      r.term + '년 ' + METHOD_NAME[r.method],
      'DSR 기준 최대 한도: ' + eokShort(r.dsrLimit),
      (r.cap.house > 0 ? 'LTV·가격별 한도 반영 후 최종 한도: ' + eokShort(r.finalLimit) : '최종 예상 한도: ' + eokShort(r.finalLimit)),
      '월 상환액(첫 달): ' + fmt(Math.round(r.ps.first)) + '원' + (r.method !== 'equalP' ? ' · 마지막 달: ' + fmt(Math.round(r.ps.last)) + '원' : ''),
      '총 이자: ' + eokShort(Math.round(r.ps.interest)) + ' · 총 상환액: ' + eokShort(Math.round(r.ps.total)),
      '한도 채웠을 때 DSR: ' + pct2(r.dsrAtLimit) + '%'
    ].join('\n');
  }

  /* ==========================================================================
     🎯 특별공급 자격 간단 체크
     ========================================================================== */

  function baseIncomeFor(hh) {
    hh = Math.max(1, Math.floor(hh || 3));
    if (hh <= 3) return INCOME_BASE[3];
    if (hh <= 8) return INCOME_BASE[hh];
    return INCOME_BASE[8] + INCOME_PER_EXTRA * (hh - 8);
  }
  function spLimitPct() {
    if (S.spType === 'newlywed') return S.spDual ? 160 : 140;
    return S.spHouseType === 'public' ? 130 : 160;
  }
  function spTypeName() {
    return S.spType === 'first' ? '생애최초' : (S.spType === 'newlywed' ? '신혼부부' : '신생아');
  }

  function calcSp() {
    var notice = parseISO(S.noticeDate) || TODAY;
    var base = baseIncomeFor(S.spHousehold);
    var pct = base > 0 ? (S.spIncome / base * 100) : 0;
    var limitPct = spLimitPct();
    var incomePass = pct <= limitPct + 1e-9;
    var propPass = !!S.spProp3_3;
    var checks = [];
    function add(state, title, desc, note) { checks.push({ state: state, title: title, desc: desc, note: note || '' }); }

    var incomeNote = '가구원 ' + S.spHousehold + '명 기준 100% ' + fmt(base) + '원 · 상한 ' + limitPct + '% = ' + fmt(Math.round(base * limitPct / 100)) + '원 · 내 소득은 100%의 ' + pct.toFixed(1) + '% 수준입니다.';

    if (S.spType === 'first') {
      add(S.spNoHouse ? 'ok' : 'fail', '무주택세대구성원',
        S.spNoHouse ? '세대원 전원이 주택을 소유하지 않았습니다.' : '세대원 중 주택을 소유한 사람이 있으면 신청할 수 없습니다.',
        '분양권 등도 주택으로 봅니다.');
      add(!S.spEverOwned ? 'ok' : 'fail', '세대원 전원 과거 주택 소유 이력 없음 (생애최초)',
        !S.spEverOwned ? '평생 한 번도 주택을 소유한 적이 없습니다.' : '세대원 중 과거 주택을 소유한 적이 있으면 생애최초 특별공급을 받을 수 없습니다.',
        '배우자가 혼인 전 주택을 소유했다가 혼인 전 처분한 이력은 배제됩니다(제55조의3).');
      add(S.spAcctOk ? 'ok' : 'fail', '청약통장 1순위',
        S.spAcctOk ? '1순위 요건을 갖췄습니다.' : '청약통장 1순위 요건(가입기간·예치금/납입)이 필요합니다.',
        '국민주택은 저축총액 600만 원 이상(월 납입 인정 25만 원)이어야 합니다.');
      if (S.spMarried || S.spChild) {
        add('ok', '혼인 중이거나 미혼 자녀 있음', '혼인 중이거나 자녀(태아·입양 포함)가 있어 일반 공급 대상입니다.', '');
      } else if (S.spSingle) {
        add('caution', '1인 가구', '1인 가구는 추첨제(물량 30%)로만 신청할 수 있고, 단독세대주는 전용 60㎡ 이하만 가능합니다.', '우선·일반공급(물량 50·20%)에는 넣을 수 없습니다.');
      } else {
        add('fail', '혼인 중이거나 미혼 자녀 있음', '혼인 중이거나 자녀(태아·입양 포함)가 없습니다. 1인 가구 조건도 체크해 보시기 바랍니다.', '1인 가구는 추첨제로만 신청할 수 있습니다.');
      }
      add(S.spTax5 ? 'ok' : 'fail', '5년 이상 소득세 납부',
        S.spTax5 ? '근로자·자영업자로서 5년 이상 소득세를 납부했습니다.' : '근로자·자영업자로서 통산 5년 이상 소득세 납부 이력이 필요합니다.',
        '소득공제·세액공제·감면으로 낼 세금이 없던 해도 포함됩니다. 입주자모집공고일 현재 근로자·자영업자이거나 과거 1년 내 소득세 납부 사실이 있어야 합니다.');
      if (incomePass) add('ok', '소득 기준 (국민 130% · 민영 160% 이하)', incomeNote, S.spHouseType === 'public' ? '국민주택 생애최초 기준 130% 이하입니다.' : '민영주택 생애최초 기준 160% 이하입니다. 50% 물량은 130% 이하 우선공급입니다.');
      else if (propPass) add('caution', '소득 기준 초과 — 자산 기준으로 추첨 가능', incomeNote, '소득이 상한을 넘었지만 부동산가액이 3억 3,100만 원 이하라면 추첨(물량 30%)으로 신청할 수 있습니다.');
      else add('fail', '소득 기준 (국민 130% · 민영 160% 이하)', incomeNote, '부동산가액 3억 3,100만 원 이하라면 추첨으로 신청할 수 있습니다.');
      if (S.spBorn2024) add('ok', '2024.6.19 이후 출생 자녀', '2024.6.19 이후 출생 자녀가 있으면 특별공급 1회를 더 신청할 수 있습니다.', '1세대 1주택 기준으로 한 차례 한정(제55조의3 ③).');
    } else if (S.spType === 'newlywed') {
      add(S.spNoHouse ? 'ok' : 'fail', '무주택세대구성원',
        S.spNoHouse ? '세대원 전원이 주택을 소유하지 않았습니다.' : '세대원 중 주택을 소유한 사람이 있으면 신청할 수 없습니다.', '분양권 등도 주택으로 봅니다.');
      if (!S.spMarried) {
        add('fail', '혼인기간 7년 이내', '신혼부부 특별공급은 혼인 중인 분만 신청할 수 있습니다.', '미혼은 생애최초·신생아 특별공급을 확인해 보시기 바랍니다.');
      } else {
        var mDate = parseISO(S.spMarriageDate);
        if (!mDate) add('caution', '혼인기간 7년 이내', '혼인신고일을 입력하면 7년 이내인지 계산합니다.', '');
        else {
          var months = diffMonths(mDate, notice);
          var ok7 = months <= 84;
          add(ok7 ? 'ok' : 'fail', '혼인기간 7년 이내',
            '혼인신고일 ' + dotDate(mDate) + ' · 공고일 기준 ' + ymdShort(mDate, notice) + (ok7 ? ' (7년 이내)' : ' (7년 초과)'),
            '혼인신고일 기준 · 재혼 포함. 공고일은 1번 탭의 공고일을 씁니다.');
        }
      }
      add(S.spAcctOk ? 'ok' : 'fail', '청약통장 가입 6개월 경과 · 자격',
        S.spAcctOk ? '가입 6개월 경과와 납입·예치금 요건을 갖췄습니다.' : '가입 6개월 경과 + 납입·예치금 요건이 필요합니다.',
        '국민주택은 6회 이상 납입, 민영주택은 예치기준금액. 민영 1순위는 가입 1년(수도권)·예치금이 기본입니다.');
      if (incomePass) add('ok', '소득 기준 ' + limitPct + '% 이하' + (S.spDual ? ' (맞벌이)' : ' (외벌이)'), incomeNote, (S.spDual ? '맞벌이 160% 이하 · 부부 중 1인 소득 140% 이하' : '외벌이 140% 이하') + ' · 우선공급 50%는 100%(맞벌이 120%) 이하입니다.');
      else if (propPass) add('caution', '소득 기준 초과 — 자산 기준으로 추첨 가능', incomeNote, '부동산가액이 3억 3,100만 원 이하라면 추첨으로 신청할 수 있습니다.');
      else add('fail', '소득 기준 ' + limitPct + '% 이하' + (S.spDual ? ' (맞벌이)' : ' (외벌이)'), incomeNote, '부동산가액 3억 3,100만 원 이하라면 추첨으로 신청할 수 있습니다.');
      if (S.spChild) add('ok', '1순위 — 혼인 중 출산 미성년 자녀 있음', '혼인기간 중 출산(임신·입양 포함)으로 미성년 자녀가 있어 1순위입니다.', '같은 순위에서 거주자 → 미성년 자녀 수 → 추첨 순.');
      else add('caution', '2순위로 신청', '혼인 중 출산 미성년 자녀가 없으면 2순위로 신청합니다.', '1순위(혼인 중 출산 자녀)가 있으면 2순위는 밀릴 수 있습니다.');
      if (S.spBorn2024) add('ok', '2024.6.19 이후 출생 자녀', '2024.6.19 이후 출생 자녀가 있으면 특별공급 1회를 더 신청할 수 있습니다.', '1세대 1주택 기준으로 한 차례 한정(제55조의3 ③).');
    } else {
      add(S.spNoHouse ? 'ok' : 'fail', '무주택세대구성원',
        S.spNoHouse ? '세대원 전원이 주택을 소유하지 않았습니다.' : '세대원 중 주택을 소유한 사람이 있으면 신청할 수 없습니다.', '분양권 등도 주택으로 봅니다.');
      add(S.spUnder2 ? 'ok' : 'fail', '2세 미만 자녀 있음 (태아·입양 포함)',
        S.spUnder2 ? '입주자모집공고일 현재 2세 미만(2세가 되는 날 포함) 자녀가 있습니다.' : '입주자모집공고일 현재 2세 미만인 자녀(태아·입양 포함)가 있어야 합니다.',
        '태아·입양으로 당첨되면 출산 자료 제출 또는 입주까지 입양 유지가 필요합니다.');
      add(S.spAcctOk ? 'ok' : 'fail', '청약통장 1순위',
        S.spAcctOk ? '1순위 요건을 갖췄습니다.' : '청약통장 1순위 요건(가입기간·예치금/납입)이 필요합니다.',
        '국민주택은 6개월 경과·6회 납입, 민영주택은 6개월 경과·예치기준금액입니다.');
      if (incomePass) add('ok', '소득 기준 (국민 130% · 민영 160% 이하)', incomeNote, S.spHouseType === 'public' ? '국민주택 신생아 130% 이하 · 50%는 100% 이하 우선공급.' : '민영주택 신생아 160% 이하(2026.6.15 신설) · 50%는 130% 이하 우선공급.');
      else if (propPass) add('caution', '소득 기준 초과 — 자산 기준으로 추첨 가능', incomeNote, '부동산가액이 3억 3,100만 원 이하라면 추첨으로 신청할 수 있습니다.');
      else add('fail', '소득 기준 (국민 130% · 민영 160% 이하)', incomeNote, '부동산가액 3억 3,100만 원 이하라면 추첨으로 신청할 수 있습니다.');
      add('ok', '1회 한정', '신생아 특별공급은 1세대 1주택 기준으로 한 차례만 신청할 수 있습니다.', '물량: 국민주택 15% · 민영주택 10% (추첨).');
      if (S.spBorn2024) add('ok', '2024.6.19 이후 출생 자녀', '2024.6.19 이후 출생 자녀가 있으면 특별공급 1회를 더 신청할 수 있습니다.', '1세대 1주택 기준으로 한 차례 한정(제55조의3 ③).');
    }

    var fails = checks.filter(function (c) { return c.state === 'fail'; }).length;
    var cautions = checks.filter(function (c) { return c.state === 'caution'; }).length;
    var status = fails > 0 ? 'fail' : (cautions > 0 ? 'caution' : 'ok');
    return { type: S.spType, typeName: spTypeName(), base: base, pct: pct, limitPct: limitPct, incomePass: incomePass, checks: checks, fails: fails, cautions: cautions, status: status };
  }

  var lastSpCopy = '';
  function renderSp() {
    var r = calcSp();
    var h = '';
    var heroCls = r.status === 'ok' ? ' is-ok' : (r.status === 'fail' ? ' is-fail' : ' is-caution');
    var label = r.status === 'ok' ? '가능성이 있습니다' : (r.status === 'fail' ? '요건이 부족합니다' : '조건을 확인하시기 바랍니다');
    var title = r.typeName + ' 특별공급 자격 체크';

    h += '<div class="result-hero' + heroCls + '">';
    h += '<div class="res-badge-row"><span class="rh-label">🎯 ' + title + '</span><span class="rh-label rh-sub">' + (S.spHouseType === 'public' ? '국민주택(공공분양)' : '민영주택') + ' · 소득 상한 ' + r.limitPct + '%</span></div>';
    h += '<span class="rh-title">내 조건으로 신청할 수 있을까?</span>';
    h += '<span class="rh-amount is-word">' + label + '</span>';
    h += '<p class="rh-korean">내 세대 월평균소득 ' + fmt(S.spIncome) + '원 = 기준 100%의 ' + r.pct.toFixed(1) + '% (상한 ' + r.limitPct + '%)</p>';
    h += '<p class="rh-oneline">통과 ' + r.checks.filter(function (c) { return c.state === 'ok'; }).length + ' · 확인 ' + r.cautions + ' · 부족 ' + r.fails + ' — 아래 항목을 하나씩 확인해 보시기 바랍니다.</p>';
    h += '</div>';

    h += '<div class="chk-list">';
    r.checks.forEach(function (c) {
      h += '<div class="chk-item is-' + c.state + '"><span class="chk-ico" aria-hidden="true">' + ({ ok: '✓', fail: '✕', caution: '!' }[c.state] || '·') + '</span><div class="chk-body"><b>' + esc(c.title) + '</b><span>' + esc(c.desc) + '</span>' + (c.note ? '<em>' + esc(c.note) + '</em>' : '') + '</div></div>';
    });
    h += '</div>';

    /* 내 가구원수 기준 소득 기준표 */
    h += '<div class="law-table-wrap">';
    h += '<table class="law-table tbl-compact"><caption class="sr-only">내 가구원수 기준 소득 기준표</caption>';
    h += '<thead><tr><th>비율</th><th>가구원 ' + S.spHousehold + '명 기준 금액(월)</th><th>내 소득 판정</th></tr></thead><tbody>';
    [100, 120, 130, 140, 160, 200].forEach(function (p) {
      var amt = Math.round(r.base * p / 100);
      var on = (p === r.limitPct);
      var verdict = S.spIncome <= amt + 1e-9 ? '이내 ✓' : '초과';
      h += '<tr' + (on ? ' class="is-on"' : '') + '><td>' + p + '%' + (on ? ' (상한)' : '') + '</td><td>' + fmt(amt) + '원</td><td>' + verdict + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="res-note">※ 2026년 적용 도시근로자 가구원수별 가구당 월평균소득(2025년도 통계) 기준 · 1·2인 가구는 분양 특공에서 3인 이하 금액을 씁니다. 6인 이상·9인 이상(8인 금액 + 1인당 579,278원) 금액과 공고문의 ‘전년도’ 표를 최종 확인하시기 바랍니다.</p>';

    h += '<div class="result-actions">';
    h += '<button type="button" class="btn primary" id="sp-copy" data-gc="housing_sp_copy" data-gc-title="특공 → 결과 복사">📋 결과 복사</button>';
    h += '<button type="button" class="btn" id="sp-reset" data-gc="housing_sp_reset" data-gc-title="특공 → 예시 값으로 되돌리기">↺ 예시 값으로</button>';
    h += '</div>';
    h += '<p class="res-note">※ <b>간단 체크</b>입니다. 최종 자격·당첨 순위는 입주자모집공고문과 청약홈 ‘청약자격확인’으로 확인하시기 바랍니다. 소득 기준은 2027년 공고부터 2026년도 통계로 바뀔 수 있습니다.</p>';

    $('sp-result').innerHTML = h;

    lastSpCopy = [
      '[번제로 특별공급 자격 간단 체크]',
      r.typeName + ' 특별공급 · ' + (S.spHouseType === 'public' ? '국민주택(공공분양)' : '민영주택'),
      '가구원 ' + S.spHousehold + '명 · 세대 월평균소득 ' + fmt(S.spIncome) + '원 (100%의 ' + r.pct.toFixed(1) + '% · 상한 ' + r.limitPct + '%)',
      '판정: ' + (r.status === 'ok' ? '가능성이 있습니다' : (r.status === 'fail' ? '요건이 부족합니다' : '조건을 확인하시기 바랍니다')) + ' (통과 ' + r.checks.filter(function (c) { return c.state === 'ok'; }).length + ' · 확인 ' + r.cautions + ' · 부족 ' + r.fails + ')'
    ].concat(r.checks.map(function (c) { return (c.state === 'ok' ? '✓ ' : c.state === 'fail' ? '✕ ' : '! ') + c.title; })).join('\n');
  }

  /* ==========================================================================
     탭 · 입력 동기화 · 이벤트
     ========================================================================== */
  var tabs = $$('.mode-tab');
  var panels = { calc: $('panel-calc'), dsr: $('panel-dsr'), special: $('panel-special'), guide: $('panel-guide') };
  function showTab(key, sync) {
    if (!panels[key]) key = 'calc';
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
        history.replaceState(null, '', location.pathname + location.search + (key === 'calc' ? '' : '#' + key));
      } catch (e) { /* 주소를 못 바꿔도 탭은 그대로 */ }
    }
  }
  function tabFromUrl() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if (panels[h]) return h;
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    if (m && panels[m[1]]) return m[1];
    return 'calc';
  }

  function setSegPressed(attr, val) {
    $$('[data-' + attr + ']').forEach(function (b) {
      var on = b.getAttribute('data-' + attr) === val;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function syncInputs() {
    if ($('in-notice')) $('in-notice').value = S.noticeDate || '';
    if ($('in-birth')) $('in-birth').value = S.birth || '';
    if ($('in-marriage')) $('in-marriage').value = S.marriageDate || '';
    if ($('in-dispose')) $('in-dispose').value = S.disposeDate || '';
    if ($('in-acct')) $('in-acct').value = S.acctDate || '';
    if ($('in-spouse-acct')) $('in-spouse-acct').value = S.spouseAcctDate || '';
    if ($('in-parents')) $('in-parents').value = S.parents;
    if ($('in-children')) $('in-children').value = S.children;
    if ($('in-d-income')) $('in-d-income').value = S.dIncome ? fmt(S.dIncome) : '0';
    if ($('in-d-income-kr')) $('in-d-income-kr').textContent = S.dIncome ? koAmount(S.dIncome) : '';
    if ($('in-d-existing')) $('in-d-existing').value = S.dExisting ? fmt(S.dExisting) : '0';
    if ($('in-d-existing-kr')) $('in-d-existing-kr').textContent = S.dExisting ? koAmount(S.dExisting) : '없음';
    if ($('in-d-rate')) $('in-d-rate').value = S.dRate;
    if ($('in-d-houseprice')) $('in-d-houseprice').value = S.dHousePrice ? fmt(S.dHousePrice) : '';
    if ($('in-d-houseprice-kr')) $('in-d-houseprice-kr').textContent = S.dHousePrice ? koAmount(S.dHousePrice) : '';
    if ($('chk-d-reg')) $('chk-d-reg').checked = !!S.dRegulated;
    if ($('in-d-ratetype')) $('in-d-ratetype').value = S.dRateType;

    if ($('in-sp-income')) $('in-sp-income').value = S.spIncome ? fmt(S.spIncome) : '0';
    if ($('in-sp-income-kr')) $('in-sp-income-kr').textContent = S.spIncome ? koAmount(S.spIncome) : '';
    if ($('in-sp-hh')) $('in-sp-hh').value = S.spHousehold;
    if ($('in-sp-marriage')) $('in-sp-marriage').value = S.spMarriageDate || '';

    setSegPressed('married', S.married);
    setSegPressed('own', S.ownState);
    setSegPressed('method', S.dMethod);
    setSegPressed('region', S.dRegion);
    setSegPressed('lender', S.dLender);
    setSegPressed('sptype', S.spType);
    setSegPressed('spmarried', S.spMarried ? 'yes' : 'no');
    setSegPressed('sphousetype', S.spHouseType);

    /* 조건부 영역 */
    if ($('blk-marriage')) $('blk-marriage').hidden = S.married !== 'yes';
    if ($('blk-dispose')) $('blk-dispose').hidden = S.ownState !== 'disposed';
    if ($('blk-sp-marriage')) $('blk-sp-marriage').hidden = S.spType !== 'newlywed' && S.spType !== 'first' ? true : false;
    if ($('blk-sp-marriage-date')) $('blk-sp-marriage-date').hidden = !S.spMarried;
    if ($('chip-tax5')) $('chip-tax5').hidden = S.spType !== 'first';
    if ($('chip-born2024')) $('chip-born2024').hidden = S.spType === 'newborn' ? false : false;

    /* 칩 aria-pressed */
    $$('[data-set]').forEach(function (b) {
      var key = b.getAttribute('data-set'), val = Number(b.getAttribute('data-val'));
      b.setAttribute('aria-pressed', S[key] === val ? 'true' : 'false');
    });
    $$('[data-rate]').forEach(function (b) {
      b.setAttribute('aria-pressed', Math.abs(S.dRate - Number(b.getAttribute('data-rate'))) < 0.001 ? 'true' : 'false');
    });
    $$('[data-term]').forEach(function (b) {
      b.setAttribute('aria-pressed', S.dTerm === Number(b.getAttribute('data-term')) ? 'true' : 'false');
    });
    $$('[data-spflag]').forEach(function (b) {
      var flag = b.getAttribute('data-spflag');
      if (b.getAttribute('data-spflag-mode') === 'single') {
        var v = b.getAttribute('data-val');
        if (v === null) v = 'true'; /* 기본값: 맞벌이 버튼은 true, 외벌이 버튼은 false */
        if (flag === 'spDual') v = b.textContent.indexOf('맞벌이') >= 0 ? 'true' : 'false';
        b.setAttribute('aria-pressed', String(!!S[flag]) === v ? 'true' : 'false');
      } else {
        b.setAttribute('aria-pressed', S[flag] ? 'true' : 'false');
      }
    });
    var tl = $('term-line');
    if (tl) tl.innerHTML = '현재 <b>' + S.dTerm + '년 (' + (S.dTerm * 12) + '개월)</b> 만기로 계산합니다.';
  }

  function bindInput(id, key, kind) {
    var el = $(id);
    if (!el) return;
    if (kind === 'date') {
      el.addEventListener('change', function () {
        S[key] = el.value || '';
        save(); renderAll();
      });
    } else if (kind === 'amount') {
      el.addEventListener('input', function () {
        var n = Math.min(parseNum(el.value), 9999999999999);
        S[key] = n;
        el.value = n ? fmt(n) : '';
        var kr = $(id + '-kr');
        if (kr) kr.textContent = n ? koAmount(n) : '';
        save(); renderAll();
      });
      el.addEventListener('blur', function () { el.value = S[key] ? fmt(S[key]) : '0'; });
    } else if (kind === 'int') {
      var lo = key === 'spHousehold' ? 1 : 0;
      var hi = key === 'parents' ? 4 : (key === 'children' ? 6 : (key === 'spHousehold' ? 10 : 20));
      el.addEventListener('input', function () {
        var n = parseNum(el.value);
        S[key] = clamp(n, lo, hi);
        save(); renderAll();
      });
      el.addEventListener('blur', function () {
        S[key] = clamp(parseNum(el.value), lo, hi);
        el.value = S[key];
        save(); syncInputs(); renderAll();
      });
    }
  }

  function bindAll() {
    /* 탭 */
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

    /* 세그 버튼 */
    $$('[data-married]').forEach(function (b) {
      b.addEventListener('click', function () { S.married = b.getAttribute('data-married'); save(); syncInputs(); renderAll(); });
    });
    $$('[data-own]').forEach(function (b) {
      b.addEventListener('click', function () { S.ownState = b.getAttribute('data-own'); save(); syncInputs(); renderAll(); });
    });
    $$('[data-method]').forEach(function (b) {
      b.addEventListener('click', function () { S.dMethod = b.getAttribute('data-method'); save(); syncInputs(); renderAll(); });
    });
    $$('[data-region]').forEach(function (b) {
      b.addEventListener('click', function () { S.dRegion = b.getAttribute('data-region'); save(); syncInputs(); renderAll(); });
    });
    $$('[data-lender]').forEach(function (b) {
      b.addEventListener('click', function () { S.dLender = b.getAttribute('data-lender'); save(); syncInputs(); renderAll(); });
    });
    $$('[data-sptype]').forEach(function (b) {
      b.addEventListener('click', function () { S.spType = b.getAttribute('data-sptype'); save(); syncInputs(); renderAll(); });
    });
    $$('[data-spmarried]').forEach(function (b) {
      b.addEventListener('click', function () { S.spMarried = b.getAttribute('data-spmarried') === 'yes'; save(); syncInputs(); renderAll(); });
    });
    $$('[data-sphousetype]').forEach(function (b) {
      b.addEventListener('click', function () { S.spHouseType = b.getAttribute('data-sphousetype'); save(); syncInputs(); renderAll(); });
    });

    /* data-set 칩 */
    $$('[data-set]').forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-set'), val = Number(b.getAttribute('data-val'));
        S[key] = val;
        save(); syncInputs(); renderAll();
      });
    });
    /* 금리 칩 */
    $$('[data-rate]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.dRate = Number(b.getAttribute('data-rate'));
        save(); syncInputs(); renderAll();
      });
    });
    /* 만기 칩 */
    $$('[data-term]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.dTerm = Number(b.getAttribute('data-term'));
        save(); syncInputs(); renderAll();
      });
    });
    /* spflag 칩 (토글 / 단일 선택) */
    $$('[data-spflag]').forEach(function (b) {
      b.addEventListener('click', function () {
        var flag = b.getAttribute('data-spflag');
        if (b.getAttribute('data-spflag-mode') === 'single') {
          S[flag] = b.textContent.indexOf('맞벌이') >= 0;
        } else {
          S[flag] = !S[flag];
        }
        save(); syncInputs(); renderAll();
      });
    });

    /* 숫자 스테퍼 */
    function step(id, key, min, max, delta) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('click', function () {
        S[key] = clamp((Number(S[key]) || 0) + delta, min, max);
        save(); syncInputs(); renderAll();
      });
    }
    step('par-dec', 'parents', 0, 4, -1);
    step('par-inc', 'parents', 0, 4, 1);
    step('ch-dec', 'children', 0, 6, -1);
    step('ch-inc', 'children', 0, 6, 1);
    step('sp-hh-dec', 'spHousehold', 1, 10, -1);
    step('sp-hh-inc', 'spHousehold', 1, 10, 1);

    /* 입력 */
    bindInput('in-notice', 'noticeDate', 'date');
    bindInput('in-birth', 'birth', 'date');
    bindInput('in-marriage', 'marriageDate', 'date');
    bindInput('in-dispose', 'disposeDate', 'date');
    bindInput('in-acct', 'acctDate', 'date');
    bindInput('in-spouse-acct', 'spouseAcctDate', 'date');
    bindInput('in-sp-marriage', 'spMarriageDate', 'date');

    bindInput('in-parents', 'parents', 'int');
    bindInput('in-children', 'children', 'int');
    bindInput('in-sp-hh', 'spHousehold', 'int');

    bindInput('in-d-income', 'dIncome', 'amount');
    bindInput('in-d-existing', 'dExisting', 'amount');
    bindInput('in-d-houseprice', 'dHousePrice', 'amount');
    bindInput('in-sp-income', 'spIncome', 'amount');


    if ($('in-d-rate')) {
      $('in-d-rate').addEventListener('input', function () {
        var v = parseFloat($('in-d-rate').value);
        if (!isFinite(v)) v = 0;
        S.dRate = clamp(Math.round(v * 100) / 100, 0, 30);
        save(); renderAll();
      });
      $('in-d-rate').addEventListener('blur', function () { $('in-d-rate').value = S.dRate; });
    }
    if ($('in-d-ratetype')) {
      $('in-d-ratetype').addEventListener('change', function () {
        S.dRateType = $('in-d-ratetype').value;
        save(); renderAll();
      });
    }
    if ($('chk-d-reg')) {
      $('chk-d-reg').addEventListener('change', function () {
        S.dRegulated = $('chk-d-reg').checked;
        save(); renderAll();
      });
    }

    /* 결과 버튼 (위임) */
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.id === 'calc-copy') copyText(lastCalcCopy, '청약 가점 결과를 복사했습니다!');
      else if (t.id === 'dsr-copy') copyText(lastDsrCopy, 'DSR·대출한도 결과를 복사했습니다!');
      else if (t.id === 'sp-copy') copyText(lastSpCopy, '특별공급 체크 결과를 복사했습니다!');
      else if (t.id === 'calc-reset') {
        var keep = { dIncome: S.dIncome, dExisting: S.dExisting, dRate: S.dRate, dTerm: S.dTerm, dMethod: S.dMethod, dRateType: S.dRateType, dRegion: S.dRegion, dLender: S.dLender, dHousePrice: S.dHousePrice, dRegulated: S.dRegulated, spType: S.spType, spNoHouse: S.spNoHouse, spEverOwned: S.spEverOwned, spAcctOk: S.spAcctOk, spTax5: S.spTax5, spBorn2024: S.spBorn2024, spProp3_3: S.spProp3_3, spMarried: S.spMarried, spMarriageDate: S.spMarriageDate, spChild: S.spChild, spUnder2: S.spUnder2, spSingle: S.spSingle, spIncome: S.spIncome, spHousehold: S.spHousehold, spDual: S.spDual, spHouseType: S.spHouseType };
        var d = copyDefaults();
        Object.keys(keep).forEach(function (k) { d[k] = keep[k]; });
        S = d; save(); syncInputs(); renderAll(); toast('청약 가점을 예시 값으로 되돌렸습니다.');
      } else if (t.id === 'dsr-reset') {
        var keep2 = copyDefaults();
        ['noticeDate', 'birth', 'married', 'marriageDate', 'ownState', 'disposeDate', 'parents', 'children', 'acctDate', 'spouseAcctDate', 'spType', 'spNoHouse', 'spEverOwned', 'spAcctOk', 'spTax5', 'spBorn2024', 'spProp3_3', 'spMarried', 'spMarriageDate', 'spChild', 'spUnder2', 'spSingle', 'spIncome', 'spHousehold', 'spDual', 'spHouseType'].forEach(function (k) { keep2[k] = S[k]; });
        S = keep2; save(); syncInputs(); renderAll(); toast('DSR 조건을 예시 값으로 되돌렸습니다.');
      } else if (t.id === 'sp-reset') {
        var keep3 = copyDefaults();
        ['noticeDate', 'birth', 'married', 'marriageDate', 'ownState', 'disposeDate', 'parents', 'children', 'acctDate', 'spouseAcctDate', 'dIncome', 'dExisting', 'dRate', 'dTerm', 'dMethod', 'dRateType', 'dRegion', 'dLender', 'dHousePrice', 'dRegulated', 'spType'].forEach(function (k) { keep3[k] = S[k]; });
        S = keep3; save(); syncInputs(); renderAll(); toast('특별공급 체크를 예시 값으로 되돌렸습니다.');
      }
    });
  }

  function renderAll() {
    renderCalc();
    renderDsr();
    renderSp();
  }

  function init() {
    load();
    bindAll();
    syncInputs();
    renderAll();
    showTab(tabFromUrl(), false);
    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
