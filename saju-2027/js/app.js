/* ============================================================================
 * 정미 사주 — 화면 렌더링 및 입력 처리
 * ==========================================================================*/
(function () {
  'use strict';

  var CFG = window.SAJU_CONFIG || {};
  var E = window.SajuEngine;
  var C = window.SAJU_CONTENT;
  var TC = window.SAJU_THEME_CONTENT || {};
  var T = window.SajuThemes || null;
  var SITE = CFG.site || {};

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (html != null) node.innerHTML = html;
    return node;
  }

  var ELEM_COLORS = { '목': 'var(--wood)', '화': 'var(--fire)', '토': 'var(--earth)', '금': 'var(--metal)', '수': 'var(--water)' };
  var ELEM_EMOJI_DOT = { '목': '#4c7a5b', '화': '#b04a3a', '토': '#b08a4f', '금': '#8a8f98', '수': '#3f5e7a' };
  var STEM_ELEM = { '甲': '목', '乙': '목', '丙': '화', '丁': '화', '戊': '토', '己': '토', '庚': '금', '辛': '금', '壬': '수', '癸': '수' };
  var BRANCH_ELEM = { '子': '수', '丑': '토', '寅': '목', '卯': '목', '辰': '토', '巳': '화', '午': '화', '未': '토', '申': '금', '酉': '금', '戌': '토', '亥': '수' };
  var CUSTOM_TIME = '__custom__';
  var BRANCH_NAMES = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
  var CITIES = [
    ['서울', 126.98], ['부산', 129.08], ['대구', 128.57], ['인천', 126.71], ['광주', 126.85],
    ['대전', 127.38], ['울산', 129.31], ['세종', 127.29], ['수원', 127.02], ['청주', 127.49],
    ['전주', 127.15], ['강릉', 128.90], ['포항', 129.34], ['제주', 126.53], ['목포', 126.38]
  ];

  /* ---------------------------------------------------------------- 초기화 */
  function initSelects() {
    var ySel = $('#birth-year'), mSel = $('#birth-month'), dSel = $('#birth-day');
    var now = new Date();
    var thisYear = 2050;
    for (var y = 1900; y <= thisYear; y++) ySel.appendChild(el('option', { value: y }, y + '년'));
    ySel.value = '1990';
    for (var m = 1; m <= 12; m++) mSel.appendChild(el('option', { value: m }, m + '월'));
    mSel.value = '1';
    fillDays();

    // 태어난 시각: 시 드롭다운(00~23) + 분 드롭다운(5분 단위) + 맨 아래 '직접 설정'
    var hSel = $('#birth-hour'), mSel = $('#birth-minute');
    for (var h = 0; h < 24; h++) hSel.appendChild(el('option', { value: h }, pad2(h) + '시'));
    hSel.value = '';
    for (var mi = 0; mi < 60; mi += 5) mSel.appendChild(el('option', { value: mi }, pad2(mi) + '분'));
    mSel.appendChild(el('option', { value: CUSTOM_TIME }, '직접 설정'));
    mSel.value = '0';
    syncTimeSelects();

    var citySel = $('#city');
    CITIES.forEach(function (c) { citySel.appendChild(el('option', { value: c[1] }, c[0] + ' (' + c[1] + '°)')); });
    citySel.value = '126.98';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function branchIndexOf(hour) { return Math.floor(((hour + 1) % 24) / 2); }

  /* '시간 모름'이면 분 선택을 잠그고, 분에서 '직접 설정'을 고르면 입력칸을 연다 */
  function syncTimeSelects() {
    var hSel = $('#birth-hour'), mSel = $('#birth-minute');
    if (!hSel || !mSel) return;
    var unknown = hSel.value === '';
    mSel.disabled = unknown;
    if (unknown) {
      setCustomVisible(false);
      return;
    }
    setCustomVisible(mSel.value === CUSTOM_TIME);
  }

  /* 직접 설정 입력칸 표시/숨김 (숨길 때는 입력도 비활성화) */
  function setCustomVisible(on) {
    var box = $('#custom-time');
    if (!box) return;
    box.hidden = !on;
    box.style.display = on ? '' : 'none';
    var mIn = $('#birth-minute-input');
    if (mIn) mIn.disabled = !on;
  }

  /* 고른 시각이 어느 시진으로 잡히는지 미리 보여 준다 */
  function updateTimeEcho() {
    var echo = $('#time-echo');
    var hSel = $('#birth-hour'), mSel = $('#birth-minute');
    if (!echo || !hSel || !mSel) return;
    if (hSel.value === '') { echo.textContent = ''; return; }
    var h = Number(hSel.value);
    var m;
    if (mSel.value === CUSTOM_TIME) {
      var mRaw = $('#birth-minute-input').value.trim();
      if (mRaw === '') {
        var b0 = BRANCH_NAMES[branchIndexOf(h)];
        echo.textContent = '→ ' + pad2(h) + ':00 · ' + b0 + '시생 (분을 적으면 그 시각으로 바뀝니다)';
        return;
      }
      m = Number(mRaw);
      if (!isFinite(m) || m < 0 || m > 59) {
        echo.textContent = '분은 0부터 59 사이 숫자로 적어 주시기 바랍니다.';
        return;
      }
    } else {
      m = Number(mSel.value) || 0;
    }
    var b = BRANCH_NAMES[branchIndexOf(h)];
    echo.textContent = '→ ' + pad2(h) + ':' + pad2(Math.floor(m)) + ' · ' + b + '시생 (시주는 ' + b + '시로 계산)';
  }

  /* 입력 폼의 태어난 시각을 {hour, minute}로 읽는다 (모르면 hour=null) */
  function readTime() {
    var hSel = $('#birth-hour'), mSel = $('#birth-minute');
    if (!hSel || hSel.value === '') return { hour: null, minute: 0 };
    var h = Number(hSel.value);
    if (!isFinite(h) || h < 0 || h > 23) {
      throw new Error('태어난 시각의 시는 목록에서 00시부터 23시 사이로 골라 주시기 바랍니다.');
    }
    if (!mSel) return { hour: h, minute: 0 };
    if (mSel.value === CUSTOM_TIME) {
      var mRaw = $('#birth-minute-input').value.trim();
      if (mRaw === '') return { hour: h, minute: 0 };
      var m = Number(mRaw);
      if (!isFinite(m) || m < 0 || m > 59) {
        throw new Error('태어난 시각의 분은 0부터 59 사이 숫자로 적어 주시기 바랍니다. 5분 단위로 충분하면 분 목록에서 바로 고르시기 바랍니다.');
      }
      return { hour: Math.floor(h), minute: Math.floor(m) };
    }
    return { hour: h, minute: Number(mSel.value) || 0 };
  }

  /* 주소 파라미터(h/n)를 시각 UI에 반영한다. 5분 배수가 아니면 분을 '직접 설정'으로 연다. */
  function applyTimeQuery(hour, minute) {
    var hSel = $('#birth-hour'), mSel = $('#birth-minute');
    if (!hSel || !mSel) return;
    if (hour === null || hour === undefined || hour === '') {
      hSel.value = '';
      mSel.value = '0';
      syncTimeSelects();
      updateTimeEcho();
      return;
    }
    var h = Number(hour), m = Number(minute) || 0;
    if (!isFinite(h) || h < 0 || h > 23) h = 0;
    hSel.value = String(h);
    if (m % 5 === 0) {
      mSel.value = String(m);
    } else {
      mSel.value = CUSTOM_TIME;
      var mIn = $('#birth-minute-input');
      if (mIn) mIn.value = String(m);
    }
    syncTimeSelects();
    updateTimeEcho();
  }

  function fillDays() {
    var y = Number($('#birth-year').value);
    var m = Number($('#birth-month').value);
    var dSel = $('#birth-day');
    var keep = dSel.value;
    var days = new Date(y, m, 0).getDate();
    dSel.innerHTML = '';
    for (var d = 1; d <= days; d++) dSel.appendChild(el('option', { value: d }, d + '일'));
    dSel.value = keep && Number(keep) <= days ? keep : '1';
  }

  function currentCalendar() {
    var checked = $('input[name="calendar"]:checked');
    return checked ? checked.value : 'solar';
  }

  /* ---------------------------------------------------------------- 용어 풀이 */
  function glossaryHtml() {
    var list = (C.glossary || []).concat(TC.glossaryExtra || []);
    if (!list.length) return '';
    return '<dl class="gloss-list">' + list.map(function (g) {
      return '<div class="gi"><dt>' + esc(g.term) + '</dt><dd>' + esc(g.desc) + '</dd></div>';
    }).join('') + '</dl>';
  }

  function renderGlossary() {
    var box = $('#glossary-list');
    if (!box) return;
    box.innerHTML = glossaryHtml();
  }

  /* ---------------------------------------------------------------- FAQ */
  function renderFaq() {
    var box = $('#faq-list');
    if (!box || !C.faq) return;
    box.innerHTML = C.faq.map(function (f) {
      return '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a) + '</p></details>';
    }).join('');
  }

  /* ---------------------------------------------------------------- 광고 */
  function adHtml(slot) {
    var a = CFG.adsense || {};
    var enabled = a.enabled && a.client;
    var showPlaceholder = a.showPlaceholders || /[?&]dev=1/.test(location.search);
    if (enabled) {
      var id = (a.slots && a.slots[slot]) || '';
      return '<div class="ad-slot" data-slot="' + slot + '">' +
        '<div class="ad-label">광고</div>' +
        '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(a.client) + '"' +
        (id ? ' data-ad-slot="' + esc(id) + '"' : '') +
        ' data-ad-format="auto" data-full-width-responsive="true"></ins>' +
        '</div>';
    }
    if (!showPlaceholder) {
      return '<!-- 애드센스 광고 자리(' + slot + ') · js/config.js 의 adsense.enabled 와 client/slots 를 채우면 표시됩니다 -->';
    }
    return '<div class="ad-slot" data-slot="' + slot + '"><div class="ad-label">광고</div><div class="ad-box">광고 영역 (' + slot + ')</div></div>';
  }

  function mountAds(root) {
    var a = CFG.adsense || {};
    if (!(a.enabled && a.client)) return;
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(a.client);
    script.crossOrigin = 'anonymous';
    document.head.appendChild(script);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (e) { /* 광고 스크립트 미로딩 시 무시 */ }
  }

  /* ---------------------------------------------------------------- 결과 렌더 */
  function render(r) {
    var box = $('#result');
    var dm = r.dayMaster;
    var stemInfo = C.stems[dm.hanja] || {};
    var oh = r.ohaeng;
    var yong = oh.yongsin;
    var yongInfo = C.elements[yong] || {};
    var seun = r.seun;
    var seunText = (C.seun && C.seun[seun.stemSipsin]) || {};
    var sipsinMain = pickMainSipsin(r);
    var yongPercent = oh.scores.filter(function (s) { return s.element === yong; })[0];
    yongPercent = yongPercent ? yongPercent.percent : 0;

    var hourLabel = r.input.hourKnown ? pad2(r.input.hour) + ':' + pad2(r.input.minute) + ' (' + branchHourLabel(r.pillars[3].branch) + '시)' : '시각 모름';
    var nameLabel = r.input.name ? esc(r.input.name) + '님' : '나의 사주';
    var genderLabel = r.input.gender === 'f' ? '여성' : '남성';

    var html = '';
    html += '<div class="result-head rise">' +
      '<div class="who">' + nameLabel + '의 사주</div>' +
      '<div class="when">' + esc(r.solar.text) + ' ' + hourLabel + ' · ' + genderLabel + '</div>' +
      '<div class="animal">' + esc(r.yearAnimal) + '띠 · ' + r.sajuYear + '년 ' + esc(r.pillars[0].ganzhi) + '년 · 음력 ' + esc(r.lunar ? r.lunar.text : '-') + '</div>' +
      '</div>';

    if (r.warnings && r.warnings.length) {
      html += '<div class="warn-box">' + r.warnings.map(esc).join('<br>') + '</div>';
    }
    if (r.input.timeAdjustNote) {
      html += '<div class="warn-box">' + esc(r.input.timeAdjustNote) + '을 적용했습니다. (시주 판정에만 적용)</div>';
    }

    html += adHtml('top');

    /* --- 테마별 전문 풀이 (점집에서 하나씩 물어보는 주제별 깊은 풀이) */
    html += themeShellHtml();

    /* --- 원국 */
    html += '<section class="card rise">' +
      '<div class="section-label">四柱原局 · 사주 원국 <em>(태어난 연·월·일·시로 세운 여덟 글자)</em></div>' +
      '<div class="pillars ' + (r.input.hourKnown ? '' : 'cols-3') + '">' +
      (r.input.hourKnown ? pillarCell(r, 'time') : '') +
      pillarCell(r, 'day') + pillarCell(r, 'month') + pillarCell(r, 'year') +
      '</div>' +
      '<div class="pillar-legend">' +
      '기둥마다 위 글자는 <b>천간</b>(하늘 기운), 아래 글자는 <b>지지</b>(땅 기운)입니다. ' +
      '옆의 작은 글자는 <b>십성</b>(나와 그 글자의 관계), 맨 아래는 <b>십이운성</b>(기운이 어느 단계에 있는지)입니다. ' +
      '가운데 <b>일간(日干)</b> ' + esc(r.dayMaster.hanja) + '(' + esc(dm.element) + ')는 여덟 글자 중 <b>나를 대표하는 글자</b>입니다.<br>' +
      '이달의 <b>월건</b>(그 달을 대표하는 간지)은 ' + esc(r.sajuMonthLabel) + ' · <b>절기</b>(계절이 바뀌는 기준점) ' + esc(r.monthStart ? r.monthStart.name + ' ' + r.monthStart.time : '-') + ' 이후 출생' +
      (r.input.hourKnown ? '' : '<br>태어난 시각을 몰라 <b>시주(時柱 · 태어난 시간으로 정해지는 기둥)는 비웠습니다.</b>') +
      '</div>' +
      '</section>';

    /* --- 일간 */
    html += '<section class="card rise">' +
      '<div class="section-label">日干 · 나의 중심 <em>(나를 대표하는 글자)</em></div>' +
      '<div class="daymaster">' +
      '<div class="badge"><div><div class="h">' + esc(dm.hanja) + '</div><div class="k">' + esc(dm.elementHanja) + ' ' + esc(dm.yinYang) + '</div></div></div>' +
      '<div class="txt"><h3>' + esc(stemInfo.title || dm.hanja) + '</h3><p>' + esc(stemInfo.image || '') + '</p></div>' +
      '</div>' +
      '<div class="tags">' +
      (stemInfo.keyword ? '<span class="tag gold">' + esc(stemInfo.keyword) + '</span>' : '') +
      '<span class="tag">' + esc(r.gyeokguk) + '</span>' +
      '<span class="tag">' + esc(r.strength.label) + ' ' + r.strength.score + '</span>' +
      '<span class="tag">정미년 ' + esc(seun.stemSipsin) + '·' + esc(seun.branchSipsin) + '</span>' +
      '</div>' +
      '<p class="term-note"><b>격국</b>(' + esc(r.gyeokguk.split('(')[0]) + ') = 사주 전체의 짜임새를 한 이름으로 부른 것 · ' +
      '<b>신강·신약</b> = 내 기운이 스스로 서는 편인지(신강), 주변의 도움을 받아야 하는 편인지(신약) — 뒤 숫자가 클수록 내 기운이 강합니다 · ' +
      '<b>세운</b> = 한 해의 운</p>' +
      '<div class="prose" style="margin-top:14px"><p>' + esc(stemInfo.traits || '') + '</p></div>' +
      '<div class="sub-list">' +
      subItem('강점', stemInfo.strength) +
      subItem('약점', stemInfo.weakness) +
      subItem('연애', stemInfo.love) +
      subItem('일과 직업', stemInfo.work) +
      subItem('재물', stemInfo.money) +
      subItem('건강', stemInfo.health) +
      '</div>' +
      '</section>';

    /* --- 오행 */
    html += '<section class="card rise">' +
      '<div class="section-label">五行 · 오행의 균형 <em>(목·화·토·금·수 다섯 기운의 분포)</em></div>' +
      '<h3 class="card-title" style="font-size:17px">가장 강한 기운은 ' + esc(oh.strongest) + ', 가장 약한 기운은 ' + esc(oh.weakest) + '</h3>' +
      '<p class="card-sub">천간 1점 + 지지 지장간(숨은 천간 — 본기 0.6·중기 0.3·여기 0.1) 가중치로 계산했습니다.</p>' +
      '<div class="ohaeng">' +
      oh.scores.map(function (s) {
        return '<div class="oh-row' + (s.element === oh.strongest ? ' strong' : '') + '">' +
          '<div class="oh-hanja">' + s.hanja + '</div>' +
          '<div class="oh-name">' + s.element + '</div>' +
          '<div class="oh-bar"><span data-w="' + Math.max(2, s.percent) + '" style="background:' + ELEM_COLORS[s.element] + '"></span></div>' +
          '<div class="oh-val">' + s.percent.toFixed(1) + '%</div>' +
          '</div>';
      }).join('') +
      '</div>' +
      '<div class="oh-note">' +
      '보완이 필요한 오행, 곧 <b>용신(用神 · 내 사주 균형을 맞춰 주는 가장 필요한 기운)</b>은 <b>' + esc(yong) + '(' + esc(oh.yongsinHanja) + ')</b>입니다. ' +
      esc(yongInfo.nature || '') + '. ' +
      (yongPercent < 15 ? esc(yongInfo.weak || '') : esc(yongInfo.strong || '')) +
      '</div>' +
      luckyRow(yongInfo) +
      '</section>';

    /* --- 십성 */
    html += '<section class="card rise">' +
      '<div class="section-label">十星 · 관계의 결 <em>(나와 다른 글자의 관계를 열 가지로 나눈 것)</em></div>' +
      '<p class="card-sub">다섯 묶음으로 보면 쉽습니다 — <b>비겁</b>(비견·겁재)은 자아·경쟁, <b>식상</b>(식신·상관)은 표현·재능, <b>재성</b>(정재·편재)은 재물·성과, <b>관성</b>(정관·편관)은 직장·책임, <b>인성</b>(정인·편인)은 학업·문서·도움입니다. 개수보다 <b>어디에 몰려 있는지</b>가 중요합니다.</p>' +
      '<div class="tags">' +
      Object.keys(r.sipsin.count).filter(function (k) { return r.sipsin.count[k] > 0; })
        .sort(function (a, b) { return r.sipsin.count[b] - r.sipsin.count[a]; })
        .map(function (k) { return '<span class="tag">' + esc(k) + ' ' + r.sipsin.count[k] + '</span>'; }).join('') +
      '</div>' +
      '<div class="sub-list" style="margin-top:16px">' +
      (C.sipsin[sipsinMain] ? subItem(sipsinMain + '의 기운', C.sipsin[sipsinMain].essence + ' — ' + C.sipsin[sipsinMain].light) : '') +
      (C.sipsin[sipsinMain] ? subItem('주의할 점', C.sipsin[sipsinMain].shadow) : '') +
      '<div class="sub-item"><h4>공망 · 천을귀인</h4><p><b>공망</b>(空亡 · 기운이 비어 있다고 보는 두 글자)은 ' + esc(r.gongmang.join('·')) + '입니다. ' +
      (r.cheoneul.length ? '<b>천을귀인</b>(天乙貴人 · 어려울 때 도와주는 사람이 따른다고 보는 길성)이 ' + esc(r.cheoneul.join(', ')) + '에 있어 어려울 때 도움을 주는 사람이 따릅니다.' : '천을귀인은 사주 안에 없지만, 흐름에 따라 들어오는 해가 있습니다.') +
      '</p></div>' +
      '</div>' +
      '</section>';

    html += adHtml('mid');

    /* --- 2027 세운 */
    html += '<section class="card rise" id="seun">' +
      '<div class="section-label">歲運 · 2027 정미년 <em>(한 해의 운)</em></div>' +
      '<div class="seun-head">' +
      '<span class="gz">' + esc(seun.ganzhi) + '</span>' +
      '<span class="lbl">정미년 · ' + esc(seun.stemSipsin) + '(천간) · ' + esc(seun.branchSipsin) + '(지지) · 세운 점수 ' + seun.scores.overall + '점</span>' +
      '</div>' +
      '<div class="seun-headline">' + esc(seunText.headline || '') + '</div>' +
      '<div class="prose"><p>' + esc(seunText.summary || '') + '</p></div>' +
      '<div class="sub-list">' +
      subItem('재물운', seunText.money) +
      subItem('연애운', seunText.love) +
      subItem('직업·사업운', seunText.work) +
      subItem('건강운', seunText.health) +
      '</div>' +
      (seun.relations.length ? relationChips(seun.relations) : '<p class="card-sub" style="margin-top:14px">올해 세운의 지지 未와 내 사주 지지가 직접 부딪히거나 묶이는 자리는 없습니다. 큰 변동보다 완만한 흐름입니다.</p>') +
      '<div class="score-grid" style="margin-top:18px">' +
      scoreBox('종합', seun.scores.overall) + scoreBox('재물', seun.scores.money) +
      scoreBox('연애', seun.scores.love) + scoreBox('직업', seun.scores.work) +
      scoreBox('건강', seun.scores.health) +
      '</div>' +
      '<p class="card-sub" style="margin-top:10px">점수는 신강·신약과 세운 십성의 선호도, 지지 관계를 조합한 참고 지표입니다.</p>' +
      '</section>';

    /* --- 월별 */
    html += '<section class="card rise">' +
      '<div class="section-label">月運 · 2027년 월별 흐름 <em>(절기 기준 12달)</em></div>' +
      '<p class="card-sub">절기 기준으로 나눈 12개월입니다. 달력의 1일이 아니라 입춘·경칩 같은 절기에 달이 바뀝니다.</p>' +
      '<div class="table-scroll"><table class="month-table"><thead><tr>' +
      '<th>월건</th><th>기간</th><th>간지</th><th>십성</th><th>조언</th>' +
      '</tr></thead><tbody>' +
      seun.months.map(function (m) {
        var adv = (C.months && C.months[m.name] ? C.months[m.name] + ' ' : '') + (C.sipsin[m.sipsin] ? C.sipsin[m.sipsin].month : '');
        var toLabel = (m.toDate && m.toDate.y !== 2027 ? m.toDate.y + ' ' : '') + m.to;
        return '<tr><td class="gz">' + esc(m.name) + '</td><td class="date">' + esc(m.from) + '~' + esc(toLabel) + '</td>' +
          '<td class="gz">' + esc(m.ganzhi) + '</td><td>' + esc(m.sipsin) + '</td>' +
          '<td class="advice">' + esc(adv) + '</td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      '</section>';

    /* --- 대운 */
    if (CFG.features === undefined || CFG.features.daeun) {
      html += '<section class="card rise">' +
        '<div class="section-label">大運 · 10년의 흐름 <em>(10년마다 바뀌는 큰 운)</em></div>' +
        '<p class="card-sub">' + esc(r.daeun.note) + ' · <b>대운수</b>(첫 대운이 시작되는 나이) ' + esc(r.daeun.startAge.text) + ' (만 나이 기준)</p>' +
        '<div class="daeun-scroll">' +
        r.daeun.steps.map(function (s) {
          var now = 2027;
          var isNow = now >= s.yearFrom && now < s.yearFrom + 10;
          return '<div class="daeun' + (isNow ? ' now' : '') + '">' +
            '<div class="age">' + s.ageFrom + '세~</div>' +
            '<div class="gz">' + esc(s.ganzhi) + '</div>' +
            '<div class="ss">' + esc(s.sipsin) + '</div>' +
            '<div class="yr">' + s.yearFrom + '~' + (s.yearFrom + 9) + '</div>' +
            '</div>';
        }).join('') +
        '</div>' +
        '<p class="card-sub">2027년은 ' + esc(currentDaeunLabel(r)) + '에 해당합니다. 대운은 10년의 큰 배경, 세운은 그 위에 얹히는 한 해의 날씨로 읽습니다.</p>' +
        '</section>';
    }

    /* --- 유료 리포트 CTA */
    /* --- 용어 풀이 */
    if (C.glossary && C.glossary.length) {
      html += '<section class="card rise">' +
        '<div class="section-label">用語 · 여기 나온 말 다시 보기</div>' +
        '<details class="glossary"><summary>결과에 나오는 사주 용어 풀이 펼쳐 보기</summary>' + glossaryHtml() + '</details>' +
        '</section>';
    }

    html += paidCta();

    /* --- 제휴 */
    html += affiliateBlock(yong);

    html += adHtml('bottom');

    /* --- 공유 */
    html += '<section class="card rise share-card">' +
      '<div class="section-label">結果 카드</div>' +
      '<p class="card-sub">이미지로 저장해 두거나 친구에게 보낼 수 있습니다.</p>' +
      '<img class="preview-img" id="share-preview" alt="사주 결과 카드 미리보기">' +
      '<div class="btn-row">' +
      '<button class="btn btn-gold" id="btn-save-card" type="button">이미지 저장</button>' +
      '<button class="btn btn-ghost" id="btn-share-card" type="button">공유하기</button>' +
      '<button class="btn btn-ghost" id="btn-copy-link" type="button">링크 복사</button>' +
      '</div>' +
      '<p class="share-note">카드에는 이름·생년월일·사주 여덟 글자와 2027년 핵심 운세만 담깁니다.</p>' +
      '</section>';

    html += '<div class="card pad-sm"><p class="disclaimer">' + esc(C.disclaimers.long) + '</p>' +
      '<div class="btn-row" style="margin-top:14px"><button class="btn btn-ghost btn-sm" id="btn-again" type="button">다른 생년월일로 보기</button></div></div>';

    box.innerHTML = html;
    box.classList.remove('hidden');

    // 애니메이션: 오행 바, 점수 바
    requestAnimationFrame(function () {
      $$('.oh-bar span', box).forEach(function (s) { s.style.width = s.getAttribute('data-w') + '%'; });
      $$('.score .bar span', box).forEach(function (s) { s.style.width = s.getAttribute('data-w') + '%'; });
    });

    mountAds(box);
    buildShareCard(r);
    bindResultEvents(r);

    // 주소에 결과 저장
    if (CFG.features === undefined || CFG.features.urlRestore !== false) {
      try { history.replaceState(null, '', '?' + buildQuery(r.input)); } catch (e) { /* file:// 등 */ }
    }

    // 테마별 전문 풀이 탭 초기화 (주소 저장 뒤에 실행해 t= 파라미터를 얹는다)
    initThemes(r);

    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function subItem(title, text) {
    if (!text) return '';
    return '<div class="sub-item"><h4>' + esc(title) + '</h4><p>' + esc(text) + '</p></div>';
  }

  function pillarCell(r, pos) {
    var p = r.pillars.filter(function (x) { return x.pos === pos; })[0];
    if (!p || p.stem === null) {
      return '<div class="pillar"><div class="pos">시주</div><div class="ss">—</div>' +
        '<div class="ch" style="color:var(--muted)">?</div><div class="ko">시각 모름</div><div class="un">—</div></div>';
    }
    var stemSipsin = pos === 'day' ? '일간' : r.sipsin.list.filter(function (s) { return s.pos === pos && s.where === '천간'; })[0].sipsin;
    var un = r.unsung[pos] || '';
    return '<div class="pillar' + (pos === 'day' ? ' is-day' : '') + '">' +
      '<div class="pos">' + p.label + '</div>' +
      '<div class="ss">' + esc(stemSipsin) + '</div>' +
      '<div class="ch"><span class="stem">' + esc(p.ganzhi[0]) + '</span><br><span class="branch">' + esc(p.ganzhi[1]) + '</span></div>' +
      '<div class="ko">' + esc(E.constants.STEM_KO[p.stem]) + esc(E.constants.BRANCH_KO[p.branch]) +
      '<span class="elem-dot" style="background:' + ELEM_EMOJI_DOT[STEM_ELEM[p.ganzhi[0]]] + '"></span></div>' +
      '<div class="un">' + esc(un) + '</div>' +
      '</div>';
  }

  function branchHourLabel(branchIdx) {
    return ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'][branchIdx] || '';
  }

  function pickMainSipsin(r) {
    var count = r.sipsin.count;
    var best = null, bestN = 0;
    Object.keys(count).forEach(function (k) { if (count[k] > bestN) { best = k; bestN = count[k]; } });
    return best || r.sipsin.month;
  }

  function luckyRow(info) {
    if (!info) return '';
    return '<div class="score-grid" style="margin-top:14px">' +
      '<div class="score"><div class="k">행운의 컬러</div><div class="v" style="font-size:16px">' + esc(info.color.join(' · ')) + '</div></div>' +
      '<div class="score"><div class="k">행운의 숫자</div><div class="v" style="font-size:16px">' + esc(info.numbers.join(' · ')) + '</div></div>' +
      '<div class="score"><div class="k">행운의 방위</div><div class="v" style="font-size:16px">' + esc(info.direction) + '</div></div>' +
      '</div>' +
      '<p class="card-sub" style="margin-top:10px">' + esc(info.item) + '처럼 ' + esc(info.hanja) + ' 기운을 상징하는 것을 곁에 두면 마음이 잡히는 데 도움이 됩니다.</p>';
  }

  function scoreBox(label, v) {
    return '<div class="score"><div class="k"><span>' + esc(label) + '</span><span>' + v + '</span></div>' +
      '<div class="bar"><span data-w="' + v + '"></span></div></div>';
  }

  function relationChips(rels) {
    var good = { '합': 1, '삼합': 1 };
    var bad = { '충': 1, '형': 1, '파': 1, '해': 1 };
    var chips = rels.map(function (r) {
      var cls = good[r.type] ? 'chip good' : (bad[r.type] ? 'chip warn' : 'chip');
      return '<span class="' + cls + '">' + esc(r.target) + ' ' + esc(r.label) + '</span>';
    }).join('');
    var notes = [];
    rels.forEach(function (r) {
      if (C.relationNotes && C.relationNotes[r.type] && notes.indexOf(r.type) < 0) {
        notes.push(r.type);
      }
    });
    return '<div class="rel-chips">' + chips + '</div>' +
      notes.map(function (t) { return '<div class="sub-item" style="margin-top:12px"><h4>' + esc(t) + '</h4><p>' + esc(C.relationNotes[t]) + '</p></div>'; }).join('');
  }

  function currentDaeunLabel(r) {
    var now = 2027;
    var cur = r.daeun.steps.filter(function (s) { return now >= s.yearFrom && now < s.yearFrom + 10; })[0];
    return cur ? (cur.ganzhi + ' 대운(' + cur.ageFrom + '세~' + (cur.ageFrom + 9) + '세, ' + cur.sipsin + ')') : '첫 대운 이전';
  }

  function paidCta() {
    var p = CFG.paid || {};
    if (!p.enabled) return '';
    var live = p.status === '판매 중' && p.url;
    var href = p.url || (p.kmongUrl || '#');
    var btn = live
      ? '<a class="btn btn-gold" href="' + esc(href) + '" target="_blank" rel="noopener sponsored">정밀 리포트 신청하기</a>'
      : '<span class="btn btn-gold is-disabled" role="button" aria-disabled="true">' + esc(p.status || '준비 중') + '</span>';
    return '<section class="cta rise">' +
      '<div class="eyebrow">PREMIUM REPORT</div>' +
      '<h3>' + esc(p.title) + '</h3>' +
      '<p class="sub">' + esc(p.subtitle) + '</p>' +
      '<ul>' + (p.includes || []).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>' +
      '<div class="price-row"><span class="price">' + esc(p.price) + '</span><span class="price-note">' + esc(p.priceNote) + '</span></div>' +
      btn +
      '<p class="note">' + esc(p.note) + '</p>' +
      '</section>';
  }

  function affiliateBlock(yong) {
    var a = CFG.affiliate || {};
    if (!a.enabled || !a.items || !a.items.length) return '';
    var items = a.items.slice();
    var picked = [];
    var yongItem = items.filter(function (i) { return i.element === yong; })[0];
    if (yongItem) picked.push(yongItem);
    var common = items.filter(function (i) { return i.element === '공통' && picked.indexOf(i) < 0; })[0];
    if (common) picked.push(common);
    items.forEach(function (i) { if (picked.length < 3 && picked.indexOf(i) < 0) picked.push(i); });
    return '<section class="card rise">' +
      '<div class="section-label">推薦 · 생활 정보</div>' +
      '<h3 class="card-title" style="font-size:17px">' + esc(a.title) + '</h3>' +
      '<p class="card-sub">정미년을 준비하는 데 도움이 될 만한 생활 정보를 모았습니다. 아래 링크는 제휴 링크입니다.</p>' +
      '<div class="aff-list">' +
      picked.map(function (i) {
        return '<a class="aff" href="' + esc(i.url) + '" target="_blank" rel="noopener sponsored nofollow">' +
          '<div><span class="badge">' + esc(i.badge) + '</span><h4 style="margin-top:6px">' + esc(i.title) + '</h4>' +
          '<p>' + esc(i.desc) + '</p><div class="price">' + esc(i.price) + '</div></div></a>';
      }).join('') +
      '</div>' +
      '<p class="aff-note">' + esc(a.note || '') + '</p>' +
      '</section>';
  }

  /* ---------------------------------------------------------------- 공유 카드 */
  var cardCanvas = null;
  function buildShareCard(r) {
    if (CFG.features && CFG.features.shareCard === false) return;
    if (!window.SajuCard) return;
    try {
      cardCanvas = window.SajuCard.render(r, C, CFG);
      var img = $('#share-preview');
      if (img) img.src = cardCanvas.toDataURL('image/png');
    } catch (e) {
      console.warn('카드 생성 실패', e);
    }
  }

  function bindResultEvents(r) {
    var again = $('#btn-again');
    if (again) again.addEventListener('click', function () {
      $('#saju').scrollIntoView({ behavior: 'smooth' });
      $('#name-input').focus({ preventScroll: true });
    });

    var save = $('#btn-save-card');
    if (save) save.addEventListener('click', function () {
      if (!cardCanvas) return;
      var a = document.createElement('a');
      a.download = 'saju-2027-' + (r.input.name || 'result') + '.png';
      a.href = cardCanvas.toDataURL('image/png');
      a.click();
    });

    var share = $('#btn-share-card');
    if (share) share.addEventListener('click', function () {
      if (!cardCanvas) return;
      cardCanvas.toBlob(function (blob) {
        if (!blob) return;
        var file = new File([blob], 'saju-2027.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({
            files: [file],
            title: '2027 정미년 내 사주',
            text: (r.input.name ? r.input.name + '님의 ' : '') + '2027 정미년 사주 풀이'
          }).catch(function () { /* 취소 */ });
        } else if (navigator.share) {
          navigator.share({ title: '2027 정미년 내 사주', url: location.href }).catch(function () { });
        } else {
          alert('이 브라우저에서는 공유를 지원하지 않습니다. 이미지 저장을 이용하시기 바랍니다.');
        }
      }, 'image/png');
    });

    var copy = $('#btn-copy-link');
    if (copy) copy.addEventListener('click', function () {
      var text = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast(copy, '복사했습니다'); });
      } else {
        var t = document.createElement('textarea');
        t.value = text; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); toast(copy, '복사했습니다'); } catch (e) { }
        document.body.removeChild(t);
      }
    });

    var contact = $('#contact-link');
    if (contact) contact.addEventListener('click', function (e) {
      var c = CFG.contact || {};
      if (c.url) { e.preventDefault(); window.open(c.url, '_blank', 'noopener'); }
      else if (c.email) { e.preventDefault(); location.href = 'mailto:' + c.email; }
    });
  }

  function toast(node, msg) {
    var old = node.textContent;
    node.textContent = msg;
    setTimeout(function () { node.textContent = old; }, 1600);
  }

  /* ================================================================ 테마별 전문 풀이 */
  var THEMES = [
    { key: 'love', emoji: '💕', label: '연애·이성운', short: '연애운' },
    { key: 'marriage', emoji: '💍', label: '결혼·배우자운', short: '결혼운' },
    { key: 'money', emoji: '💰', label: '금전·재물운', short: '금전운' },
    { key: 'work', emoji: '💼', label: '직장·이직·사업운', short: '직장운' },
    { key: 'health', emoji: '🏥', label: '건강·체질운', short: '건강운' },
    { key: 'people', emoji: '🤝', label: '대인·귀인·구설운', short: '대인운' },
    { key: 'compat', emoji: '💑', label: '두 사람 궁합', short: '궁합' },
    { key: 'luck', emoji: '🧭', label: '개운 처방', short: '개운' }
  ];

  var themeState = { key: 'love', r: null, data: null, partnerResult: null, form: null };
  var pendingTheme = null;

  function themeDef(key) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].key === key) return THEMES[i];
    return THEMES[0];
  }
  function readThemeQuery() {
    try { return new URLSearchParams(location.search).get('t'); } catch (e) { return null; }
  }
  function updateThemeQuery(key) {
    try {
      var p = new URLSearchParams(location.search);
      if (!p.get('y')) return;
      p.set('t', key);
      history.replaceState(null, '', '?' + p.toString());
    } catch (e) { /* file:// 등 */ }
  }

  function themeShellHtml() {
    var tabs = THEMES.map(function (t) {
      return '<button type="button" class="theme-tab" role="tab" id="ttab-' + t.key + '" aria-controls="theme-panel" aria-selected="false" data-theme="' + t.key + '">' +
        '<span class="tt-emoji" aria-hidden="true">' + t.emoji + '</span><span class="tt-label">' + esc(t.label) + '</span></button>';
    }).join('');
    return '<section class="card rise theme-card" id="themes" aria-labelledby="themes-title">' +
      '<div class="section-label">고민별 전문 풀이 <em>(점집에서 하나씩 콕 집어 묻는 주제별 깊은 풀이)</em></div>' +
      '<h3 class="card-title" id="themes-title" style="font-size:19px">무엇이 궁금하십니까?</h3>' +
      '<p class="card-sub">연애·결혼·금전·직장·건강·대인·궁합·개운 — 내 사주 여덟 글자와 2027 정미년 세운을 실제로 계산해 주제마다 따로 깊게 풀어 드립니다. 궁금한 탭을 하나 골라 보시기 바랍니다.</p>' +
      '<div class="theme-tabs" id="theme-tabs" role="tablist" aria-label="전문 테마 선택">' + tabs + '</div>' +
      '<div id="theme-panel" class="theme-panel" role="tabpanel" aria-live="polite"></div>' +
      '</section>';
  }

  function initThemes(r) {
    themeState.r = r;
    themeState.partnerResult = null;
    themeState.form = null;
    try {
      themeState.data = (T && TC.love) ? T.compute(r) : null;
    } catch (e) {
      console.warn('테마 계산 실패', e);
      themeState.data = null;
    }
    var key = pendingTheme;
    pendingTheme = null;
    var picker = $('input[name="theme"]:checked');
    if (!key && picker && picker.value) key = picker.value;
    if (!key || !THEMES.some(function (t) { return t.key === key; })) key = 'love';
    bindThemeTabs();
    setTheme(key, true);
  }

  function setTheme(key, updateUrl) {
    if (themeState.key === 'compat' && $('#pt-year')) capturePartnerForm();
    themeState.key = key;
    var pick = $('input[name="theme"][value="' + key + '"]');
    if (pick) pick.checked = true;
    $$('#theme-tabs .theme-tab').forEach(function (b) {
      var on = b.getAttribute('data-theme') === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    renderThemePanel();
    if (updateUrl) updateThemeQuery(key);
  }

  function bindThemeTabs() {
    var nav = $('#theme-tabs');
    if (!nav || nav.getAttribute('data-bound') === '1') return;
    nav.setAttribute('data-bound', '1');
    nav.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.theme-tab') : null;
      if (!btn) return;
      var key = btn.getAttribute('data-theme');
      if (key && key !== themeState.key) setTheme(key, true);
    });
    nav.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var idx = 0;
      THEMES.forEach(function (t, i) { if (t.key === themeState.key) idx = i; });
      idx = (idx + (e.key === 'ArrowRight' ? 1 : THEMES.length - 1)) % THEMES.length;
      var next = THEMES[idx].key;
      setTheme(next, true);
      var b = document.getElementById('ttab-' + next);
      if (b) b.focus();
      e.preventDefault();
    });
  }

  function renderThemePanel() {
    var box = $('#theme-panel');
    if (!box) return;
    var D = themeState.data;
    var html = '';
    if (!D) {
      html = '<div class="th-box"><p>테마별 풀이 모듈을 불러오지 못했습니다. 새로고침하시기 바랍니다.</p></div>';
    } else {
      switch (themeState.key) {
        case 'love': html = panelLove(D.love); break;
        case 'marriage': html = panelMarriage(D.marriage); break;
        case 'money': html = panelMoney(D.money); break;
        case 'work': html = panelWork(D.work); break;
        case 'health': html = panelHealth(D.health); break;
        case 'people': html = panelPeople(D.people); break;
        case 'compat': html = panelCompat(themeState.r); break;
        case 'luck': html = panelLuck(D.luck); break;
        default: html = panelLove(D.love);
      }
    }
    box.innerHTML = html;
    requestAnimationFrame(function () {
      $$('[data-w]', box).forEach(function (s) {
        if (s.classList.contains('oh-bar') || s.tagName === 'SPAN') s.style.width = s.getAttribute('data-w') + '%';
      });
    });
    if (themeState.key === 'compat') bindCompatForm();
  }

  /* ---------------------------------------------------------------- 공통 조각 */
  function thHead(key, score, headline, summary, scoreLabel) {
    var t = themeDef(key);
    return '<div class="th-head">' +
      '<div class="th-title-wrap"><span class="th-emoji" aria-hidden="true">' + t.emoji + '</span>' +
      '<div><div class="th-kicker">' + esc(t.label) + '</div><h4 class="th-headline">' + esc(headline) + '</h4></div></div>' +
      (score != null ? '<div class="th-score"><div class="th-score-num">' + score + '<small>점</small></div><div class="th-score-k">' + esc(scoreLabel || '2027 지수') + '</div><div class="bar"><span data-w="' + score + '"></span></div></div>' : '') +
      '</div>' +
      '<p class="th-summary">' + esc(summary) + '</p>';
  }
  function thSection(title, body, sub) {
    return '<div class="th-section"><h5 class="th-h">' + esc(title) + '</h5>' + (sub ? '<p class="th-sub">' + esc(sub) + '</p>' : '') + body + '</div>';
  }
  function thP(text) { return '<p class="th-p">' + esc(text) + '</p>'; }
  function thList(arr) { return '<ul class="th-ul">' + (arr || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }
  function thBox(title, text, cls) {
    return '<div class="th-box' + (cls ? ' ' + cls : '') + '">' + (title ? '<div class="th-box-t">' + esc(title) + '</div>' : '') + '<p>' + esc(text) + '</p></div>';
  }
  function thMonths(items) {
    if (!items || !items.length) return '';
    return '<div class="th-months">' + items.map(function (x) {
      return '<div class="th-month ' + (x.kind || 'good') + '">' +
        '<div class="th-month-when">' + esc(x.when) + '</div>' +
        '<div class="th-month-why">' + esc(x.why) + '</div></div>';
    }).join('') + '</div>';
  }
  function thActions(arr) {
    if (!arr || !arr.length) return '';
    return thSection('실천 플랜', '<ol class="th-ol">' + arr.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>');
  }
  function thGlossary() {
    var extra = TC.glossaryExtra || [];
    if (!extra.length) return '';
    return '<details class="glossary th-gloss"><summary>이 테마에 나온 명리 용어 풀이 보기</summary><dl class="gloss-list">' +
      extra.map(function (g) { return '<div class="gi"><dt>' + esc(g.term) + '</dt><dd>' + esc(g.desc) + '</dd></div>'; }).join('') + '</dl></details>';
  }
  function thSinsal(list) {
    if (!list || !list.length) return '';
    return '<div class="th-sins">' + list.map(function (s) {
      return '<div class="th-sin"><div class="th-sin-top"><b>' + esc(s.name) + '</b><span class="th-sin-easy">' + esc(s.easy) + '</span><span class="th-sin-where">' + esc(s.where) + '</span></div><p>' + esc(s.desc) + '</p></div>';
    }).join('') + '</div>';
  }
  function thYears(years) {
    return '<div class="th-years">' + years.map(function (y) {
      var tag = y.kind === 'best' ? '최고' : (y.kind === 'good' ? '좋음' : (y.kind === 'warn' ? '주의' : '무난'));
      return '<div class="th-year ' + y.kind + '"><div class="th-year-top"><b>' + esc(y.label) + (y.tag ? ' · ' + esc(y.tag) : '') + '</b><span class="th-year-tag">' + tag + '</span></div><p>' + esc(y.text) + '</p></div>';
    }).join('') + '</div>';
  }

  /* ---------------------------------------------------------------- 1. 연애·이성운 */
  function panelLove(d) {
    var h = thHead('love', d.score, d.headline, d.summary);
    h += thSection('연애 스타일', '<p class="th-p">' + esc(d.style.text) + '</p>');
    h += thSection('이성의 별(배우자성) — 원국에 ' + (d.star.count ? d.star.count + '개' : '없음'),
      thBox(d.partner.starTitle, d.partner.starDesc) +
      thBox(d.partner.elemTitle, d.partner.elemDesc) +
      (d.star.occ.length ? '<div class="tags" style="margin-top:10px">' + d.star.occ.map(function (o) { return '<span class="tag gold">' + esc(o) + '</span>'; }).join('') + '</div>' : ''));
    h += thSection('연애 신살(매력의 별)',
      d.sinsal.length ? thSinsal(d.sinsal) : thP('연애를 직접 자극하는 도화·홍염 같은 신살(神煞 · 특별한 작용을 하는 별)은 두드러지지 않습니다. 대신 이성의 별과 운(세운·월운)에서 인연이 들어오는 때를 봅니다.'));
    h += thSection('2027년 인연 들어오는 시기 (월별)', thMonths(d.timing), '절기 기준 12달 중 이성의 별·도화·합이 들어오는 달을 골랐습니다. 기간은 2027년 기준입니다.');
    h += thSection('2026~2028 흐름', thYears(d.years));
    h += thSection('조심할 이성 패턴', thList(d.cautions));
    h += thSection('연애 조언', thList(d.advice));
    h += thActions(d.actions);
    h += thGlossary();
    return h;
  }

  /* ---------------------------------------------------------------- 2. 결혼·배우자운 */
  function panelMarriage(d) {
    var h = thHead('marriage', d.score, d.headline, d.summary);
    var p = d.palace;
    h += thSection('배우자궁(일지) — ' + p.char + ' · ' + p.animal + ' · ' + p.elem,
      '<div class="palace-grid">' +
        '<div class="pg-item"><span>일지 십성</span><b>' + esc(p.sipsin) + '</b><p>' + esc(p.sipsinText) + '</p></div>' +
        '<div class="pg-item"><span>외모·인상</span><b>' + esc(p.looks) + '</b></div>' +
        '<div class="pg-item"><span>성향</span><b>' + esc(p.character) + '</b></div>' +
        '<div class="pg-item"><span>직업 기질</span><b>' + esc(p.job) + '</b></div>' +
        '<div class="pg-item"><span>가정에서의 모습</span><b>' + esc(p.life) + '</b></div>' +
      '</div>');
    h += thSection('결혼 적기', thP(d.bestTiming) +
      (d.windows.length ? '<div class="tags">' + d.windows.map(function (w) { return '<span class="tag gold">' + w.ageFrom + '~' + w.ageTo + '세 · ' + esc(w.ganzhi) + ' 대운(' + w.yearFrom + '~' + w.yearTo + ')</span>'; }).join('') + '</div>' : ''),
      '대운(大運 · 10년마다 바뀌는 큰 운)의 흐름과 세운(歲運 · 한 해의 운)으로 봅니다.');
    h += thSection('2026~2028 결혼운', thYears(d.years));
    h += thSection('부부 갈등 포인트와 처방', thList(d.conflicts) + thBox('처방', d.fix));
    h += thSection('배우자운 조언', thList(d.advice));
    h += thActions(d.actions);
    h += thGlossary();
    return h;
  }

  /* ---------------------------------------------------------------- 3. 금전·재물운 */
  function panelMoney(d) {
    var h = thHead('money', d.score, d.headline, d.summary);
    h += thSection('재물 구조 — ' + d.type.title,
      thP(d.type.desc) +
      '<div class="tags">' +
      '<span class="tag gold">정재(정기 재물) ' + d.star.jeong + '개</span>' +
      '<span class="tag gold">편재(기회 재물) ' + d.star.pyeon + '개</span>' +
      '<span class="tag">재성 오행 ' + esc(d.star.elem) + '(' + d.star.elemHanja + ')</span>' +
      (d.jaego.length ? '<span class="tag">재고 ' + esc(d.jaego.join('·')) + '</span>' : '') +
      (d.geumyeo.length ? '<span class="tag">금여 ' + esc(d.geumyeo.join(', ')) + '</span>' : '') +
      '</div>');
    h += thSection('돈이 모이는 방식', thBox('수입의 통로', d.flow.income) + thBox('새는 돈', d.flow.leak) + thBox('모으는 법', d.flow.keep));
    h += thSection('내 기운과 재물 그릇', thP(d.strengthText + (d.jaeDaSinYak ? ' 특히 재다신약(財多身弱 · 돈은 많으나 감당하기 벅찬 구조)이니, 수입의 30%는 자동 저축으로 분리하세요.' : '')));
    h += thSection('2027년 재물 상승 월', thMonths(d.goodMonths));
    h += thSection('2027년 손재·지출 주의 월', thMonths(d.warnMonths));
    h += thSection('보증·투자·동업 주의', thList(d.cautions));
    h += thActions(d.actions);
    h += thGlossary();
    return h;
  }

  /* ---------------------------------------------------------------- 4. 직장·이직·사업운 */
  function panelWork(d) {
    var h = thHead('work', d.score, d.headline, d.summary);
    h += thSection('직장인 vs 사업가 적성 — ' + d.fit.title,
      '<div class="dual">' +
        '<div class="dual-row"><div class="dual-k"><span>직장인 적성</span><b>' + d.fit.empPct + '%</b></div><div class="dual-bar"><span data-w="' + d.fit.empPct + '" style="background:var(--water)"></span></div></div>' +
        '<div class="dual-row"><div class="dual-k"><span>사업가 적성</span><b>' + d.fit.bizPct + '%</b></div><div class="dual-bar"><span data-w="' + d.fit.bizPct + '" style="background:var(--seal)"></span></div></div>' +
      '</div>' +
      '<p class="th-p" style="margin-top:12px">' + esc(d.fit.desc) + '</p>',
      '관성·인성(조직·자격)과 식상·재성·비겁(창업·독립)의 비중을 간이 계산한 적성 비율입니다.');
    h += thSection('강한 십성(十星 · 나와 다른 글자의 관계를 열 가지로 나눈 것)', d.groups.map(function (g) { return thBox(g.group + ' ' + g.count + '개', g.text); }).join(''));
    h += thSection('추천 적성 분야', '<div class="tags">' + d.fields.map(function (f) { return '<span class="tag gold">' + esc(f) + '</span>'; }).join('') + '</div>');
    h += thSection('상사·동료 관계', thBox(d.relations.boss.title, d.relations.boss.text) + thBox(d.relations.peer.title, d.relations.peer.text));
    h += thSection('2027년 승진·평가에 유리한 달', thMonths(d.promoteMonths));
    h += thSection('2027년 이직·사업 변화에 유리한 달', thMonths(d.changeMonths));
    h += thSection('2027년 직장 변동 주의 월', thMonths(d.warnMonths));
    h += thActions(d.actions);
    h += thGlossary();
    return h;
  }

  /* ---------------------------------------------------------------- 5. 건강·체질운 */
  function panelHealth(d) {
    var h = thHead('health', d.score, d.headline, d.summary);
    h += thSection('체질', thP(d.constitution));
    var exHtml = d.excess.map(function (x) {
      return '<div class="th-box warn"><div class="th-box-t">' + esc(x.elem) + '(' + x.hanja + ') 과다 · ' + pct1(x.percent) + '% — ' + esc(x.organ) + '</div><p>' + esc(x.text) + '</p><p class="th-box-care">관리: ' + esc(x.care) + '</p></div>';
    }).join('');
    var dfHtml = d.deficient.map(function (x) {
      return '<div class="th-box"><div class="th-box-t">' + esc(x.elem) + '(' + x.hanja + ') 부족 · ' + pct1(x.percent) + '% — ' + esc(x.organ) + '</div><p>' + esc(x.text) + '</p><p class="th-box-care">관리: ' + esc(x.care) + '</p></div>';
    }).join('');
    h += thSection('오행 과다 — 먼저 식혀야 할 곳', exHtml);
    h += thSection('오행 부족 — 먼저 보해야 할 곳', dfHtml);
    h += thSection('2027년 계절별 컨디션 주의', thMonths(d.seasonalWarn));
    if (d.seasonalGood.length) h += thSection('2027년 회복에 좋은 달', thMonths(d.seasonalGood));
    h += thSection('스트레스 해소법', thP(d.stress) + (d.avoid ? thP('피하면 좋은 것: ' + d.avoid) : ''));
    h += thSection('체질에 맞는 음식·생활', thBox('추천 음식', d.foods) + thList(d.habits));
    h += thActions(d.actions);
    h += thGlossary();
    return h;
  }

  /* ---------------------------------------------------------------- 6. 대인·귀인·구설운 */
  function panelPeople(d) {
    var h = thHead('people', d.score, d.headline, d.summary);
    h += thSection('나를 돕는 귀인 — ' + d.cheoneul.animals.join(' · '),
      thBox('천을귀인(天乙貴人 · 최고의 귀인 별)',
        (d.cheoneul.hits.length ? '내 원국 ' + d.cheoneul.hits.join(', ') + '에 천을귀인이 있습니다. ' : '내 원국에는 천을귀인이 직접 보이지 않지만, 귀인 띠가 들어오는 해·달에 만나게 됩니다. ') + d.cheoneul.trait) +
      (d.nobleHits.length ? thSinsal(d.nobleHits.map(function (n) { return { name: n.name, easy: n.easy, where: n.where, desc: n.desc }; })) : ''));
    h += thSection('인간관계 성향 (많은 십성 순)', d.relations.map(function (r) { return thBox(r.star + ' ' + r.count + '개', r.text); }).join(''), '십성(十星 · 나와 다른 글자의 관계를 열 가지로 나눈 것)이 많은 순서입니다.');
    h += thSection('2027년 구설·관재 주의 시기', thMonths(d.warnMonths));
    h += thSection('구설·관재 처방', thP(d.guanJae));
    h += thSection('2027년 좋은 인연의 달', thMonths(d.goodMonths));
    h += thSection('인간관계 조언', thList(d.advice));
    h += thActions(d.actions);
    h += thGlossary();
    return h;
  }

  /* ---------------------------------------------------------------- 8. 개운 처방 */
  function panelLuck(d) {
    var h = thHead('luck', d.score, d.headline, d.summary, d.scoreLabel || '오행 균형 지수');
    h += thSection('내 용신(用神) — ' + d.yong.elem + '(' + d.yong.hanja + ') ' + d.yong.percent + '%',
      thP(d.yong.nature + ' ' + (d.yong.percent < 15 ? '부족하니 일상에서 자주 채워 주세요.' : '이미 기운은 있지만 과하지 않게 다스리면 좋습니다.')));
    h += '<div class="luck-grid">' +
      luckCard('행운의 색', d.yong.color.join(' · '), d.yong.elem + ' 기운의 색 — 옷·소품·방에 활용') +
      luckCard('행운의 숫자', d.yong.numbers.join(' · '), '비밀번호·좌석·금액 끝자리에') +
      luckCard('행운의 방향', d.yong.direction, '책상·침대 머리·자주 가는 방향') +
      luckCard('행운의 시간', d.time, '중요한 일정·미팅을 잡기 좋은 때') +
      luckCard('행운의 소품', d.yong.item, '가방·책상·차 안에 두면 좋습니다') +
      luckCard('행운의 계절', d.yong.season, '이 계절에 새 시작·계약을') +
      '</div>';
    h += thSection('용신을 돕는 희신(喜神) — ' + d.helper.elem + '(' + d.helper.hanja + ') ' + d.helper.percent + '%',
      thP('희신은 용신을 도와주는 기운입니다. ' + d.helper.elem + '의 색(' + d.helper.color.join('·') + ')과 방향(' + d.helper.direction + '), 소품(' + d.helper.item + ')을 함께 쓰면 더 좋습니다.'));
    h += thSection('지나쳐 균형을 깨는 기신(忌神) — ' + d.avoid.elem + '(' + d.avoid.hanja + ') ' + d.avoid.percent + '%',
      thP(d.avoid.elem + ' 기운이 과합니다. ' + d.avoid.elem + ' 계열 생활을 줄이세요: ' + d.avoid.text));
    h += thSection('개운 생활 습관 5가지', thList(d.habits));
    h += thSection('개운 음식', thBox('추천 음식', d.foods));
    h += thSection('2027 정미년 개운 플랜', thList(d.plan2027));
    h += thGlossary();
    return h;
  }
  function luckCard(k, v, sub) {
    return '<div class="luck-card"><div class="lk-k">' + esc(k) + '</div><div class="lk-v">' + esc(v) + '</div><div class="lk-sub">' + esc(sub) + '</div></div>';
  }
  function pct1(v) { return Math.round(v * 10) / 10; }

  /* ---------------------------------------------------------------- 7. 두 사람 궁합 */
  function compatFormHtml(r) {
    var f = themeState.form || { calendar: 'solar', year: 1992, month: 1, day: 1, hour: '', minute: 0, gender: (r.input.gender === 'f' ? 'm' : 'f') };
    var years = '';
    for (var y = 1950; y <= 2015; y++) years += '<option value="' + y + '"' + (y === Number(f.year) ? ' selected' : '') + '>' + y + '년</option>';
    var months = '';
    for (var m = 1; m <= 12; m++) months += '<option value="' + m + '"' + (m === Number(f.month) ? ' selected' : '') + '>' + m + '월</option>';
    var hours = '<option value="">시간 모름</option>';
    for (var hh = 0; hh < 24; hh++) hours += '<option value="' + hh + '"' + (String(hh) === String(f.hour) ? ' selected' : '') + '>' + pad2(hh) + '시</option>';
    var mins = '';
    for (var mi = 0; mi < 60; mi += 5) mins += '<option value="' + mi + '"' + (mi === Number(f.minute) ? ' selected' : '') + '>' + pad2(mi) + '분</option>';
    return '<div class="compat-form">' +
      '<div class="section-label">두 사람 궁합 <em>(상대의 생년월일을 넣으면 바로 계산됩니다 · 입력값은 서버로 보내지 않습니다)</em></div>' +
      '<h4 class="th-headline" style="margin-bottom:8px">상대방 생년월일을 넣어 보시기 바랍니다</h4>' +
      '<p class="th-sub" style="margin-top:0">일간(천간합)·일지(육합·삼합·충·형)·오행 보완·서로 보는 십성을 계산해 연애·결혼·속궁합·사업 궁합 점수와 조언을 드립니다.</p>' +
      '<form id="compat-form" novalidate>' +
        '<div class="field"><span class="field-label">양력 / 음력</span>' +
          '<div class="segmented" role="radiogroup" aria-label="상대 달력 종류">' +
            '<label><input type="radio" name="pcal" value="solar"' + (f.calendar === 'solar' ? ' checked' : '') + '><span>양력</span></label>' +
            '<label><input type="radio" name="pcal" value="lunar"' + (f.calendar === 'lunar' ? ' checked' : '') + '><span>음력</span></label>' +
          '</div></div>' +
        '<div class="field"><span class="field-label">상대 생년월일</span>' +
          '<div class="field-row date">' +
            '<div class="field" style="margin:0"><label class="sr-only" for="pt-year">상대 출생 연도</label><select id="pt-year" name="ptYear">' + years + '</select></div>' +
            '<div class="field" style="margin:0"><label class="sr-only" for="pt-month">상대 출생 월</label><select id="pt-month" name="ptMonth">' + months + '</select></div>' +
            '<div class="field" style="margin:0"><label class="sr-only" for="pt-day">상대 출생 일</label><select id="pt-day" name="ptDay">' + partnerDaysHtml(Number(f.year), Number(f.month), f.calendar, Number(f.day)) + '</select></div>' +
          '</div></div>' +
        '<div class="field"><span class="field-label">태어난 시각 <span class="hint">(모르면 그대로 두시기 바랍니다)</span></span>' +
          '<div class="field-row">' +
            '<div class="field" style="margin:0"><label class="sr-only" for="pt-hour">상대 출생 시</label><select id="pt-hour" name="ptHour">' + hours + '</select></div>' +
            '<div class="field" style="margin:0"><label class="sr-only" for="pt-minute">상대 출생 분</label><select id="pt-minute" name="ptMinute">' + mins + '</select></div>' +
          '</div></div>' +
        '<div class="field"><span class="field-label">상대 성별</span>' +
          '<div class="segmented" role="radiogroup" aria-label="상대 성별">' +
            '<label><input type="radio" name="pgender" value="m"' + (f.gender === 'm' ? ' checked' : '') + '><span>남성</span></label>' +
            '<label><input type="radio" name="pgender" value="f"' + (f.gender === 'f' ? ' checked' : '') + '><span>여성</span></label>' +
          '</div></div>' +
        '<p class="error-msg" id="pt-error" role="alert"></p>' +
        '<button type="submit" class="btn btn-gold" id="pt-submit" style="margin-top:6px">두 사람 궁합 보기</button>' +
      '</form>' +
      '<div id="compat-result"></div>' +
      '</div>';
  }

  function partnerDaysHtml(y, m, cal, selected) {
    var days = cal === 'lunar' ? 30 : new Date(y, m, 0).getDate();
    var out = '';
    for (var d = 1; d <= days; d++) out += '<option value="' + d + '"' + (d === Number(selected) ? ' selected' : '') + '>' + d + '일</option>';
    return out;
  }

  function panelCompat(r) {
    return compatFormHtml(r) + thGlossary();
  }

  function bindCompatForm() {
    var form = $('#compat-form');
    if (!form) return;
    function refreshDays() {
      var y = Number($('#pt-year').value), m = Number($('#pt-month').value);
      var cal = ($('input[name="pcal"]:checked') || {}).value || 'solar';
      var dSel = $('#pt-day');
      var keep = Number(dSel.value) || 1;
      dSel.innerHTML = partnerDaysHtml(y, m, cal, keep);
      dSel.value = String(Math.min(keep, dSel.options.length));
    }
    $('#pt-year').addEventListener('change', refreshDays);
    $('#pt-month').addEventListener('change', refreshDays);
    $$('input[name="pcal"]').forEach(function (x) { x.addEventListener('change', refreshDays); });
    form.addEventListener('submit', submitCompat);
    if (themeState.partnerResult) renderCompatResult();
  }

  function readPartnerForm() {
    var cal = ($('input[name="pcal"]:checked') || {}).value || 'solar';
    var g = ($('input[name="pgender"]:checked') || {}).value || 'f';
    var hv = $('#pt-hour').value;
    return {
      calendar: cal === 'lunar' ? 'lunar' : 'solar',
      year: Number($('#pt-year').value), month: Number($('#pt-month').value), day: Number($('#pt-day').value),
      hour: hv === '' ? null : Number(hv), minute: Number($('#pt-minute').value) || 0, gender: g
    };
  }
  function capturePartnerForm() {
    try { if ($('#pt-year')) themeState.form = readPartnerForm(); } catch (e) { /* 무시 */ }
  }

  function submitCompat(e) {
    if (e) e.preventDefault();
    var errBox = $('#pt-error');
    if (errBox) { errBox.textContent = ''; errBox.classList.remove('show'); }
    try {
      var f = readPartnerForm();
      themeState.form = f;
      var input = {
        calendar: f.calendar, leap: false, year: f.year, month: f.month, day: f.day,
        hour: f.hour, minute: f.minute, gender: f.gender,
        dayBoundary: 'ja', trueSolar: false, longitude: null, name: ''
      };
      var rB = E.analyze(input);
      var cmp = T.compat(themeState.r, rB);
      themeState.partnerResult = { cmp: cmp, rB: rB };
      renderCompatResult();
      var res = $('#compat-result');
      if (res && res.scrollIntoView) res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      themeState.partnerResult = null;
      var res2 = $('#compat-result'); if (res2) res2.innerHTML = '';
      var box = $('#pt-error');
      if (box) { box.textContent = (err && err.message) ? err.message : '상대 생년월일을 확인하시기 바랍니다.'; box.classList.add('show'); }
    }
  }

  function personBox(p) {
    return '<div class="cp-person">' +
      '<div class="cp-name">' + esc(p.label) + '</div>' +
      '<div class="cp-dm">' + esc(p.dayStem) + '·' + esc(p.dayBranch) + ' <small>' + esc(p.dayElem) + ' · ' + esc(p.animal) + '띠 · ' + esc(p.yinYang) + '</small></div>' +
      '<div class="cp-meta">일간 ' + esc(p.dayStem) + '(' + esc(p.dayElem) + ') · 용신 ' + esc(p.yong) + ' · ' + esc(p.strength) + '</div>' +
      '</div>';
  }

  function renderCompatResult() {
    var box = $('#compat-result');
    if (!box) return;
    var pr = themeState.partnerResult;
    if (!pr) { box.innerHTML = ''; return; }
    var c = pr.cmp;
    var h = '';
    h += '<div class="compat-hero">' +
      '<div class="compat-score"><div class="cs-num">' + c.overall + '<small>점</small></div><div class="cs-k">종합 궁합</div></div>' +
      '<div class="compat-grade">' + esc(c.grade) + '</div>' +
      '</div>';
    h += '<div class="score-grid compat-scores">' +
      scoreBox('연애 궁합', c.scores.love) + scoreBox('결혼 궁합', c.scores.marriage) +
      scoreBox('속궁합', c.scores.intimacy) + scoreBox('사업 궁합', c.scores.business) +
      '</div>';
    h += '<div class="compat-people">' + personBox(c.people.a) + '<div class="cp-vs">VS</div>' + personBox(c.people.b) + '</div>';
    h += thSection('일간 궁합 — ' + c.stem.pair, thBox(c.stem.title, c.stem.desc));
    h += thSection('일지 궁합 — ' + c.branch.pair,
      (c.branch.chips.length ? '<div class="rel-chips">' + c.branch.chips.map(function (x) { var good = /합/.test(x); var bad = /충|형|파|해/.test(x); return '<span class="chip ' + (good ? 'good' : (bad ? 'warn' : '')) + '">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
      thBox(c.branch.title, c.branch.desc));
    h += thSection('오행 보완', thP(c.ohaeng.text || '두 사주의 오행을 비교했습니다.'));
    h += thSection('서로를 보는 십성',
      thBox('A → B · ' + c.cross.aSeesB.star + '(' + c.cross.aSeesB.group + ')', c.cross.aSeesB.text) +
      thBox('B → A · ' + c.cross.bSeesA.star + '(' + c.cross.bSeesA.group + ')', c.cross.bSeesA.text));
    h += thSection('주제별 궁합 풀이',
      '<div class="cp-theme"><div class="cp-theme-score"><span>연애</span><b>' + c.themes.love.score + '</b></div><p>' + esc(c.themes.love.text) + '</p></div>' +
      '<div class="cp-theme"><div class="cp-theme-score"><span>결혼</span><b>' + c.themes.marriage.score + '</b></div><p>' + esc(c.themes.marriage.text) + '</p></div>' +
      '<div class="cp-theme"><div class="cp-theme-score"><span>속궁합</span><b>' + c.themes.intimacy.score + '</b></div><p>' + esc(c.themes.intimacy.text) + '</p></div>' +
      '<div class="cp-theme"><div class="cp-theme-score"><span>사업</span><b>' + c.themes.business.score + '</b></div><p>' + esc(c.themes.business.text) + '</p></div>');
    h += thSection('주의할 점', thList(c.cautions));
    h += thSection('궁합 조언', thList(c.advice));
    box.innerHTML = h;
    requestAnimationFrame(function () {
      $$('[data-w]', box).forEach(function (s) { s.style.width = s.getAttribute('data-w') + '%'; });
    });
  }

  /* ---------------------------------------------------------------- 주소 파라미터 */
  function buildQuery(input) {
    var q = [];
    q.push('y=' + input.year, 'm=' + input.month, 'd=' + input.day);
    q.push('c=' + (input.leap ? 'lunar-leap' : input.calendar));
    if (input.hourKnown) q.push('h=' + input.hour, 'n=' + input.minute);
    q.push('g=' + input.gender);
    if (input.dayBoundary === 'midnight') q.push('b=midnight');
    if (input.trueSolar && input.longitude) q.push('ts=1', 'lon=' + input.longitude);
    if (input.name) q.push('name=' + encodeURIComponent(input.name));
    return q.join('&');
  }

  function readQuery() {
    var p = new URLSearchParams(location.search);
    if (!p.get('y')) return null;
    return {
      year: p.get('y'), month: p.get('m'), day: p.get('d'),
      calendar: p.get('c') || 'solar', hour: p.get('h'), minute: p.get('n') || 0,
      gender: p.get('g') || 'm', boundary: p.get('b') || 'ja',
      trueSolar: p.get('ts') === '1', longitude: p.get('lon'), name: p.get('name') || ''
    };
  }

  /* ---------------------------------------------------------------- 폼 */
  function readForm() {
    var cal = currentCalendar();
    var time = readTime();
    return {
      calendar: cal === 'solar' ? 'solar' : 'lunar',
      leap: cal === 'lunar-leap',
      year: Number($('#birth-year').value),
      month: Number($('#birth-month').value),
      day: Number($('#birth-day').value),
      hour: time.hour,
      minute: time.minute,
      gender: ($('input[name="gender"]:checked') || {}).value || 'm',
      dayBoundary: $('#boundary').value,
      trueSolar: $('#true-solar').checked,
      longitude: Number($('#city').value) || null,
      name: $('#name-input').value.trim()
    };
  }

  function showError(msg) {
    var box = $('#form-error');
    box.textContent = msg;
    box.classList.add('show');
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function clearError() { $('#form-error').classList.remove('show'); }

  function submit(e) {
    if (e) e.preventDefault();
    clearError();
    var input;
    try {
      input = readForm();
    } catch (err) {
      showError(err && err.message ? err.message : '태어난 시각을 확인하시기 바랍니다.');
      return;
    }
    var pk = $('input[name="theme"]:checked');
    pendingTheme = pk ? pk.value : null;
    var btn = $('#submit-btn');
    btn.disabled = true;
    btn.textContent = '만세력 계산 중…';
    setTimeout(function () {
      try {
        var r = E.analyze(input);
        render(r);
      } catch (err) {
        showError(err && err.message ? err.message : '계산 중 문제가 생겼습니다. 입력값을 확인하시기 바랍니다.');
      } finally {
        btn.disabled = false;
        btn.textContent = '내 사주 · 2027 운세 보기';
      }
    }, 60);
  }

  function bindForm() {
    $('#birth-year').addEventListener('change', fillDays);
    $('#birth-month').addEventListener('change', fillDays);
    $('#birth-hour').addEventListener('change', function () {
      syncTimeSelects();
      updateTimeEcho();
      var mIn = $('#birth-minute-input');
      if (this.value !== '' && $('#birth-minute').value === CUSTOM_TIME && mIn && mIn.value.trim() === '') {
        mIn.focus({ preventScroll: true });
      }
    });
    $('#birth-minute').addEventListener('change', function () {
      syncTimeSelects();
      updateTimeEcho();
      if (this.value === CUSTOM_TIME) {
        var mIn = $('#birth-minute-input');
        if (mIn && mIn.value.trim() === '') mIn.focus({ preventScroll: true });
      }
    });
    var mInput = $('#birth-minute-input');
    if (mInput) mInput.addEventListener('input', updateTimeEcho);
    $('#true-solar').addEventListener('change', function () {
      $('#city-wrap').style.display = this.checked ? 'block' : 'none';
    });
    $('#saju-form').addEventListener('submit', submit);
    $$('input[name="calendar"]').forEach(function (r) {
      r.addEventListener('change', function () {
        var y = Number($('#birth-year').value);
        if (r.value !== 'solar' && (y < 1900 || y > 2050)) $('#birth-year').value = '1990';
      });
    });
  }

  function applyQuery(q) {
    if (!q) return false;
    var cal = q.calendar === 'lunar-leap' ? 'lunar-leap' : (q.calendar === 'lunar' ? 'lunar' : 'solar');
    var radio = $('input[name="calendar"][value="' + cal + '"]');
    if (radio) radio.checked = true;
    $('#birth-year').value = String(q.year);
    $('#birth-month').value = String(q.month);
    fillDays();
    $('#birth-day').value = String(q.day);
    applyTimeQuery(q.hour, q.minute);
    var g = $('input[name="gender"][value="' + q.gender + '"]');
    if (g) g.checked = true;
    $('#boundary').value = q.boundary === 'midnight' ? 'midnight' : 'ja';
    if (q.trueSolar) {
      $('#true-solar').checked = true;
      $('#city-wrap').style.display = 'block';
      if (q.longitude) $('#city').value = q.longitude;
    }
    if (q.name) $('#name-input').value = q.name;
    return true;
  }

  /* ---------------------------------------------------------------- 부트 */
  function boot() {
    if (!window.SajuEngine || !window.JIEQI_DATA) {
      var box = $('#result');
      box.classList.remove('hidden');
      box.innerHTML = '<div class="card"><p>계산 모듈을 불러오지 못했습니다. 새로고침하시기 바랍니다.</p></div>';
      return;
    }
    initSelects();
    renderFaq();
    renderGlossary();
    bindForm();

    var contact = $('#contact-link');
    if (contact && CFG.contact) {
      contact.textContent = CFG.contact.label || '문의';
    }

    var q = readQuery();
    if (q && applyQuery(q)) {
      var tq = readThemeQuery();
      if (tq && THEMES.some(function (t) { return t.key === tq; })) {
        var tr = $('input[name="theme"][value="' + tq + '"]');
        if (tr) tr.checked = true;
      }
      setTimeout(submit, 30);
    }

    if (/[?&]dev=1/.test(location.search)) {
      document.body.setAttribute('data-dev', '1');
    }
  }

  var booted = false;
  function safeBoot() { if (booted) return; booted = true; boot(); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', safeBoot);
    // 스크립트가 로드 완료 뒤에 실행되는 환경(테스트·지연 로딩)을 위한 안전장치
    setTimeout(safeBoot, 0);
  } else {
    safeBoot();
  }
})();
