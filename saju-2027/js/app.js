/* ============================================================================
 * 정미 사주 — 화면 렌더링 및 입력 처리
 * ==========================================================================*/
(function () {
  'use strict';

  var CFG = window.SAJU_CONFIG || {};
  var E = window.SajuEngine;
  var C = window.SAJU_CONTENT;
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

    // 태어난 시각: 5분 단위 목록(00:00~23:55) + 맨 아래 '직접 설정'
    var tSel = $('#birth-time');
    for (var h = 0; h < 24; h++) {
      for (var mi = 0; mi < 60; mi += 5) {
        tSel.appendChild(el('option', { value: pad2(h) + ':' + pad2(mi) }, pad2(h) + ':' + pad2(mi)));
      }
    }
    tSel.appendChild(el('option', { value: CUSTOM_TIME }, '직접 설정 (시·분 직접 입력)'));
    tSel.value = '';
    setCustomVisible(false);

    var citySel = $('#city');
    CITIES.forEach(function (c) { citySel.appendChild(el('option', { value: c[1] }, c[0] + ' (' + c[1] + '°)')); });
    citySel.value = '126.98';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function branchIndexOf(hour) { return Math.floor(((hour + 1) % 24) / 2); }

  /* 직접 설정 입력칸 표시/숨김 (숨길 때는 입력도 비활성화) */
  function setCustomVisible(on) {
    var box = $('#custom-time');
    if (!box) return;
    box.hidden = !on;
    box.style.display = on ? '' : 'none';
    var hIn = $('#birth-hour-input'), mIn = $('#birth-minute-input');
    if (hIn) hIn.disabled = !on;
    if (mIn) mIn.disabled = !on;
  }

  /* 직접 설정할 때 시진이 어떻게 잡히는지 미리 보여 준다 */
  function updateTimeEcho() {
    var echo = $('#time-echo');
    var tSel = $('#birth-time');
    if (!echo || !tSel) return;
    if (tSel.value !== CUSTOM_TIME) { echo.textContent = ''; return; }
    var hRaw = $('#birth-hour-input').value.trim();
    var mRaw = $('#birth-minute-input').value.trim();
    var h = Number(hRaw);
    if (hRaw === '' || !isFinite(h) || h < 0 || h > 23) {
      echo.textContent = '시(0~23)를 적으면 시진이 표시됩니다.';
      return;
    }
    var m = mRaw === '' ? 0 : Number(mRaw);
    var mLbl = (isFinite(m) && m >= 0 && m <= 59) ? pad2(Math.floor(m)) : '—';
    var b = BRANCH_NAMES[branchIndexOf(h)];
    echo.textContent = '→ ' + pad2(Math.floor(h)) + ':' + mLbl + ' · ' + b + '시생 (시주는 ' + b + '시로 계산)';
  }

  /* 입력 폼의 태어난 시각을 {hour, minute}로 읽는다 (모르면 hour=null) */
  function readTime() {
    var tSel = $('#birth-time');
    var v = tSel ? tSel.value : '';
    if (!v) return { hour: null, minute: 0 };
    if (v === CUSTOM_TIME) {
      var hRaw = $('#birth-hour-input').value.trim();
      var mRaw = $('#birth-minute-input').value.trim();
      if (hRaw === '') throw new Error('태어난 시각을 직접 입력하려면 시(0~23)를 적어 주세요. 시각을 모르면 목록 맨 위의 “시간 모름”을 골라 주세요.');
      var h = Number(hRaw);
      var m = mRaw === '' ? 0 : Number(mRaw);
      if (!isFinite(h) || h < 0 || h > 23) throw new Error('태어난 시각의 시는 0부터 23 사이 숫자로 적어 주세요.');
      if (!isFinite(m) || m < 0 || m > 59) throw new Error('태어난 시각의 분은 0부터 59 사이 숫자로 적어 주세요.');
      return { hour: Math.floor(h), minute: Math.floor(m) };
    }
    var parts = v.split(':');
    return { hour: Number(parts[0]), minute: Number(parts[1]) || 0 };
  }

  /* 주소 파라미터(h/n)를 시각 UI에 반영한다. 5분 배수가 아니면 직접 설정으로 연다. */
  function applyTimeQuery(hour, minute) {
    var tSel = $('#birth-time');
    if (!tSel) return;
    if (hour === null || hour === undefined || hour === '') {
      tSel.value = '';
      setCustomVisible(false);
      return;
    }
    var h = Number(hour), m = Number(minute) || 0;
    if (m % 5 === 0) {
      tSel.value = pad2(h) + ':' + pad2(m);
      setCustomVisible(false);
    } else {
      tSel.value = CUSTOM_TIME;
      setCustomVisible(true);
      $('#birth-hour-input').value = String(h);
      $('#birth-minute-input').value = pad2(m);
      updateTimeEcho();
    }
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

    /* --- 원국 */
    html += '<section class="card rise">' +
      '<div class="section-label">四柱原局 · 사주 원국</div>' +
      '<div class="pillars ' + (r.input.hourKnown ? '' : 'cols-3') + '">' +
      (r.input.hourKnown ? pillarCell(r, 'time') : '') +
      pillarCell(r, 'day') + pillarCell(r, 'month') + pillarCell(r, 'year') +
      '</div>' +
      '<div class="pillar-legend">' +
      '천간 위 글자는 <b>십성</b>, 아래는 <b>십이운성</b>입니다. ' +
      '일간(日干) ' + esc(r.dayMaster.hanja) + '(' + esc(dm.element) + ')는 나를 뜻하는 글자입니다.<br>' +
      '이달의 월건은 ' + esc(r.sajuMonthLabel) + ' · 절기 ' + esc(r.monthStart ? r.monthStart.name + ' ' + r.monthStart.time : '-') + ' 이후 출생' +
      (r.input.hourKnown ? '' : '<br>태어난 시각을 몰라 <b>시주(時柱)는 비웠습니다.</b>') +
      '</div>' +
      '</section>';

    /* --- 일간 */
    html += '<section class="card rise">' +
      '<div class="section-label">日干 · 나의 중심</div>' +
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
      '<div class="section-label">五行 · 오행의 균형</div>' +
      '<h3 class="card-title" style="font-size:17px">가장 강한 기운은 ' + esc(oh.strongest) + ', 가장 약한 기운은 ' + esc(oh.weakest) + '</h3>' +
      '<p class="card-sub">천간 1점 + 지지 지장간(본기 0.6·중기 0.3·여기 0.1) 가중치로 계산했습니다.</p>' +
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
      '보완이 필요한 오행은 <b>' + esc(yong) + '(' + esc(oh.yongsinHanja) + ')</b>입니다. ' +
      esc(yongInfo.nature || '') + '. ' +
      (yongPercent < 15 ? esc(yongInfo.weak || '') : esc(yongInfo.strong || '')) +
      '</div>' +
      luckyRow(yongInfo) +
      '</section>';

    /* --- 십성 */
    html += '<section class="card rise">' +
      '<div class="section-label">十星 · 관계의 결</div>' +
      '<p class="card-sub">일간과 다른 글자의 관계를 열 가지로 나눈 것입니다. 개수보다 <b>어디에 몰려 있는지</b>가 중요합니다.</p>' +
      '<div class="tags">' +
      Object.keys(r.sipsin.count).filter(function (k) { return r.sipsin.count[k] > 0; })
        .sort(function (a, b) { return r.sipsin.count[b] - r.sipsin.count[a]; })
        .map(function (k) { return '<span class="tag">' + esc(k) + ' ' + r.sipsin.count[k] + '</span>'; }).join('') +
      '</div>' +
      '<div class="sub-list" style="margin-top:16px">' +
      (C.sipsin[sipsinMain] ? subItem(sipsinMain + '의 기운', C.sipsin[sipsinMain].essence + ' — ' + C.sipsin[sipsinMain].light) : '') +
      (C.sipsin[sipsinMain] ? subItem('주의할 점', C.sipsin[sipsinMain].shadow) : '') +
      '<div class="sub-item"><h4>공망 · 천을귀인</h4><p>공망은 ' + esc(r.gongmang.join('·')) + '입니다. ' +
      (r.cheoneul.length ? '천을귀인이 ' + esc(r.cheoneul.join(', ')) + '에 있어 어려울 때 도움을 주는 사람이 따릅니다.' : '천을귀인은 사주 안에 없지만, 흐름에 따라 들어오는 해가 있습니다.') +
      '</p></div>' +
      '</div>' +
      '</section>';

    html += adHtml('mid');

    /* --- 2027 세운 */
    html += '<section class="card rise" id="seun">' +
      '<div class="section-label">歲運 · 2027 정미년</div>' +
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
      '<div class="section-label">月運 · 2027년 월별 흐름</div>' +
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
        '<div class="section-label">大運 · 10년의 흐름</div>' +
        '<p class="card-sub">' + esc(r.daeun.note) + ' · 대운수 ' + esc(r.daeun.startAge.text) + ' (만 나이 기준)</p>' +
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
          alert('이 브라우저에서는 공유를 지원하지 않습니다. 이미지 저장을 이용해 주세요.');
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
      showError(err && err.message ? err.message : '태어난 시각을 확인해 주세요.');
      return;
    }
    var btn = $('#submit-btn');
    btn.disabled = true;
    btn.textContent = '만세력 계산 중…';
    setTimeout(function () {
      try {
        var r = E.analyze(input);
        render(r);
      } catch (err) {
        showError(err && err.message ? err.message : '계산 중 문제가 생겼습니다. 입력값을 확인해 주세요.');
      } finally {
        btn.disabled = false;
        btn.textContent = '내 사주 · 2027 운세 보기';
      }
    }, 60);
  }

  function bindForm() {
    $('#birth-year').addEventListener('change', fillDays);
    $('#birth-month').addEventListener('change', fillDays);
    $('#birth-time').addEventListener('change', function () {
      var isCustom = this.value === CUSTOM_TIME;
      setCustomVisible(isCustom);
      updateTimeEcho();
      if (isCustom) {
        var hIn = $('#birth-hour-input');
        if (hIn && hIn.value.trim() === '') hIn.focus({ preventScroll: true });
      }
    });
    ['#birth-hour-input', '#birth-minute-input'].forEach(function (sel) {
      var node = $(sel);
      if (node) node.addEventListener('input', updateTimeEcho);
    });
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
      box.innerHTML = '<div class="card"><p>계산 모듈을 불러오지 못했습니다. 새로고침해 주세요.</p></div>';
      return;
    }
    initSelects();
    renderFaq();
    bindForm();

    var contact = $('#contact-link');
    if (contact && CFG.contact) {
      contact.textContent = CFG.contact.label || '문의';
    }

    var q = readQuery();
    if (q && applyQuery(q)) {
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
