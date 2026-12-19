/* ==========================================================================
 * 2026 인생 연말정산 — 앱 로직
 *  - 10문항 진행 → 영수증/키워드 결과 계산 → DOM 렌더
 *  - 결과를 1080×1920 PNG로 생성(캔버스 직접 드로잉) 후 저장/공유
 * ========================================================================*/
(function () {
  'use strict';

  var D = window.YE26;
  var SITE = D.SITE, TYPES = D.TYPES, QUESTIONS = D.QUESTIONS, PAIR = D.PAIR, GROUPS = D.GROUPS;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayInfo() {
    var d = new Date();
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    return {
      dot: y + '. ' + m + '. ' + day,
      ymdHyphen: y + '-' + pad2(m) + pad2(day),
      ymdSpace: y + ' ' + pad2(m) + pad2(day),
      year: y
    };
  }

  var GROUPS_BY_TYPE = {
    taste: 'flavor', wander: 'flavor',
    night: 'impulse',
    care: 'people',
    growth: 'learn',
    nest: 'home',
    saver: 'safe',
    heal: 'recover'
  };

  var ADS = { enabled: false, client: '', slot: '' }; // 애드센스 승인 후 채우면 자동 삽입

  var PRODUCTS = {
    planner: {
      icon: '📔', name: '2027 미니멀 플래너 PDF', meta: '크몽 · 9,000원',
      url: SITE.kmong, tag: '내 상품'
    },
    jaenung: {
      icon: '✍️', name: '블로그·홍보 원고 (5,000원~)', meta: '재능넷 · 미니멀페이퍼',
      url: SITE.jaenung, tag: '내 상품'
    },
    phone: {
      icon: '📱', name: '안 쓰는 폰, 1분 만에 매입가 확인', meta: '폰가비 · 무료 견적',
      url: 'https://poery.me/t8hhnvl15v', tag: '제휴'
    },
    cert: {
      icon: '🌱', name: '약용식물자원관리사 무료 상담', meta: '자격증 준비생 모집',
      url: 'https://poery.me/t8hhnvnzlv', tag: '제휴'
    },
    move: {
      icon: '📦', name: '포장이사 무료 방문견적 비교', meta: '모두이사 · 무료 견적',
      url: 'https://poery.me/t8hhnvmhlf', tag: '제휴'
    }
  };

  var state = { answers: [], index: 0, result: null, code: '' };

  /* ------------------------------------------------------------ 유틸 */
  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2400);
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  /* ------------------------------------------------------------ 화면 전환 */
  function show(name) {
    ['intro', 'quiz', 'result'].forEach(function (key) {
      var el = $(key);
      if (el) el.hidden = key !== name;
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ------------------------------------------------------------ 결과 계산 */
  function computeResult(answers) {
    var scores = {};
    D.TYPE_ORDER.forEach(function (k) { scores[k] = 0; });

    var rows = GROUPS.filter(function (g) { return g.key !== 'safe'; }).map(function (g) {
      return { key: g.key, label: g.label, count: 0, amount: 0, types: g.types };
    });
    var byKey = {};
    rows.forEach(function (r) { byKey[r.key] = r; });

    var savings = { count: 0, amount: 0 };
    var lastType = null;

    answers.forEach(function (ai, qi) {
      var option = QUESTIONS[qi].options[ai];
      if (!option) return;
      scores[option.t] += 2;
      scores[PAIR[option.t]] += 1;
      var gk = GROUPS_BY_TYPE[option.t];
      if (gk === 'safe') {
        savings.count += 1;
        savings.amount += option.amount;
      } else if (byKey[gk]) {
        byKey[gk].count += 1;
        byKey[gk].amount += option.amount;
      }
      lastType = option.t;
    });

    // 최고점 유형 (동점이면 마지막 응답 유형 우선)
    var best = D.TYPE_ORDER[0], bestScore = -1;
    D.TYPE_ORDER.forEach(function (k) {
      if (scores[k] > bestScore) { bestScore = scores[k]; best = k; }
    });
    if (scores[lastType] === bestScore) best = lastType;

    var type = TYPES[best];
    var total = rows.reduce(function (sum, r) { return sum + r.amount; }, 0);
    var vat = Math.round(total * 0.1 / 1000) * 1000;
    var grand = total + vat;

    var refund = Math.round((
      byKey.recover.amount * 0.42 +
      byKey.learn.amount * 0.30 +
      byKey.people.amount * 0.22 +
      byKey.flavor.amount * 0.12 -
      byKey.impulse.amount * 0.06 +
      90000
    ) / 1000) * 1000;
    if (refund < 29000) refund = 29000;
    if (refund > grand * 0.4) refund = Math.round(grand * 0.4 / 1000) * 1000;

    // 가장 큰 지출 항목 표시
    var top = rows.slice().sort(function (a, b) { return b.amount - a.amount; })[0];
    rows.forEach(function (r) { r.dominant = top && r.key === top.key && r.count > 0; });

    var visibleRows = rows.filter(function (r) { return r.count > 0; });

    return {
      answers: answers.slice(),
      type: type,
      scores: scores,
      rows: visibleRows,
      allRows: rows,
      savings: savings,
      total: total,
      vat: vat,
      grand: grand,
      refund: refund,
      code: answers.join(''),
      serial: todayInfo().ymdHyphen + '-' + String(answers.join('')).slice(0, 4) + '9'
    };
  }

  /* ------------------------------------------------------------ 결과 DOM */
  function barcodeHTML(seed) {
    var bars = '';
    var h = 0;
    for (var i = 0; i < seed.length * 2; i++) {
      var ch = seed.charCodeAt(i % seed.length) + i * 37;
      h = (h * 31 + ch) % 997;
      var w = 1 + (h % 4);
      var tall = (h % 3) === 0 ? 100 : 74 + (h % 26);
      bars += '<i style="width:' + w + 'px;height:' + tall + '%"></i>';
    }
    return bars;
  }

  function receiptHTML(r) {
    var rows = r.rows.map(function (row) {
      return '' +
        '<li class="r-row' + (row.dominant ? ' is-dominant' : '') + '">' +
          '<span class="r-name">' + (row.dominant ? '<span class="r-star">★</span>' : '') + esc(row.label) + '</span>' +
          '<span class="r-count">' + row.count + '건</span>' +
          '<span class="r-amt">' + fmt(row.amount) + '</span>' +
        '</li>';
    }).join('');

    var savingsLine = r.savings.count > 0
      ? '<div class="r-vat" style="color:#2F6B4A"><span>공제(빼준 돈) · 저축으로 남긴 돈</span><span>+' + fmt(r.savings.amount) + '</span></div>'
      : '';

    return '' +
    '<article class="receipt" aria-label="2026 인생 연말정산 영수증">' +
      '<div class="r-stamp">환급<br>대상<span>REFUND</span></div>' +
      '<header class="r-head">' +
        '<p class="r-kicker">LIFE TAX SETTLEMENT</p>' +
        '<h3 class="r-title">인생 연말정산 영수증</h3>' +
        '<p class="r-date">' + todayInfo().dot + ' · 승인번호(전표 번호) ' + esc(r.serial) + '</p>' +
      '</header>' +
      '<div class="r-dash"></div>' +
      '<div class="r-meta">' +
        '<div><span>결제 수단</span><b>카드 + 의지</b></div>' +
        '<div><span>정산 기간</span><b>2026.01.01 – 12.31</b></div>' +
        '<div><span>담당</span><b>미래의 나</b></div>' +
      '</div>' +
      '<div class="r-dash"></div>' +
      '<ul class="r-rows">' + rows + '</ul>' +
      '<div class="r-dash"></div>' +
      '<div class="r-sum"><span>합계<small>(항목을 다 더한 값)</small></span><b>' + fmt(r.total) + '</b></div>' +
      '<div class="r-vat"><span>부가세 (웃음 10%)</span><span>' + fmt(r.vat) + '</span></div>' +
      '<div class="r-total"><span>총 결제<small>(세금 아님 · 장난)</small></span><b>' + fmt(r.grand) + '</b></div>' +
      savingsLine +
      '<div class="r-refund">' +
        '<span>환급 예정액<small>2027년에 돌려받습니다 · 웃음 기준</small></span>' +
        '<b>' + fmt(r.refund) + '</b>' +
      '</div>' +
      '<div class="r-type">' +
        '<p class="r-type-label">MY TYPE</p>' +
        '<span class="r-type-emoji" aria-hidden="true">' + r.type.emoji + '</span>' +
        '<p class="r-type-name">' + esc(r.type.name) + '</p>' +
        '<p class="r-type-tag">' + esc(r.type.tagline) + '</p>' +
      '</div>' +
      '<div class="r-barcode" aria-hidden="true">' + barcodeHTML(r.code) + '</div>' +
      '<p class="r-code">' + esc(r.serial.replace(/\D/g, '')) + '</p>' +
    '</article>';
  }

  function keywordHTML(r) {
    return '' +
    '<article class="kw-card" style="--kw-color:' + r.type.color + '">' +
      '<p class="kw-label">2027 신년 키워드</p>' +
      '<p class="kw-word">' + esc(r.type.keyword) + '</p>' +
      '<p class="kw-line">' + esc(r.type.keywordLine) + '</p>' +
      '<p class="kw-desc">' + esc(r.type.keywordDesc) + '</p>' +
    '</article>';
  }

  function typeHTML(r) {
    return '' +
    '<section class="type-card">' +
      '<h3>TYPE NOTE · 왜 이 유형일까</h3>' +
      '<p class="type-name"><span aria-hidden="true">' + r.type.emoji + '</span>' + esc(r.type.name) + ' · ' + esc(r.type.role) + '</p>' +
      '<p class="desc">' + esc(r.type.desc) + '</p>' +
    '</section>';
  }

  function sajuHTML() {
    return '' +
    '<section class="saju-card">' +
      '<p class="saju-eyebrow">2027 정미년 · DING WEI</p>' +
      '<h3 class="saju-title">2027년, 내 사주로<br>보는 신년운세</h3>' +
      '<p class="saju-desc">생년월일시로 만세력을 계산해 사주팔자·오행을 풀이하고, 2027년 열두 달의 흐름을 정리해 드립니다. 무료.</p>' +
      '<a class="btn" href="' + SITE.saju + '" target="_blank" rel="noopener">2027 신년운세 무료로 보기 →</a>' +
      '<p class="saju-note">같은 곳에서 만든 무료 사주 웹앱입니다. 로그인 없이 1분.</p>' +
    '</section>';
  }

  function rxHTML(r) {
    var list = r.type.rx.map(function (item, i) {
      return '<li><span class="rx-no">' + (i + 1) + '</span><span>' + esc(item) + '</span></li>';
    }).join('');
    return '' +
    '<section class="rx">' +
      '<h3>2027년 처방 3가지</h3>' +
      '<ul class="rx-list">' + list + '</ul>' +
    '</section>';
  }

  function productsHTML(r) {
    var keys = ['planner'];
    if (r.type.key === 'nest') {
      keys = keys.concat(['move', 'phone', 'cert']);
    } else if (r.type.key === 'growth') {
      keys = keys.concat(['cert', 'jaenung', 'phone']);
    } else if (r.type.key === 'saver' || r.type.key === 'night') {
      keys = keys.concat(['phone', 'cert', 'jaenung']);
    } else {
      keys = keys.concat(['phone', 'cert', 'jaenung']);
    }

    var items = keys.map(function (k) {
      var p = PRODUCTS[k];
      if (!p) return '';
      return '' +
      '<li><a class="product" href="' + p.url + '" target="_blank" rel="noopener sponsored">' +
        '<span class="product-icon" aria-hidden="true">' + p.icon + '</span>' +
        '<span class="product-body"><b>' + esc(p.name) + '</b><small>' + esc(p.meta) + '</small></span>' +
        '<span class="product-go" aria-hidden="true">→</span>' +
      '</a></li>';
    }).join('');

    return '' +
    '<section class="products">' +
      '<div class="products-head"><h3>2027년 준비물</h3><span>AD · 제휴</span></div>' +
      '<ul class="product-list">' + items + '</ul>' +
      '<p class="affiliate-note">이 영역은 제휴·소문내기 링크를 포함합니다. 이 글은 텐핑 소문내기 활동의 일환으로 일정액의 수수료를 제공받습니다. #광고 · 크몽·재능넷을 통한 구매 시에도 수수료가 발생할 수 있으며, 가격·혜택은 판매처 기준입니다.</p>' +
    '</section>';
  }

  function adHTML() {
    var dev = /[?&]dev=1/.test(location.search);
    return '' +
    '<div class="ad-slot' + (dev ? ' is-visible' : '') + '" id="ad-result" aria-label="광고 영역">' +
      '<div class="ad-ph">광고 영역<br><span style="opacity:.7">Google AdSense 승인 후 이 자리에 광고가 표시됩니다</span></div>' +
    '</div>';
  }


  var GLOSSARY = [
    ['정산', '한 해 동안 쓴 돈을 한 번에 모아 계산하는 일. 세금 신고가 아니라 그냥 결산입니다.'],
    ['공제', '세금에서 빼주는 항목. 이 영수증에서는 "저축으로 남긴 돈"을 빼준 것으로 셉니다.'],
    ['과세', '세금을 매기는 일. 이 테스트는 과세와 아무 관계가 없습니다.'],
    ['부가세(웃음 10%)', '실제 부가세는 10%지만, 여기서는 "웃음"에 10%를 붙인 장난입니다. 내는 세금이 아닙니다.'],
    ['합계 · 총 결제', '항목을 다 더한 값이 합계, 거기에 부가세(웃음)까지 붙인 값이 총 결제입니다.'],
    ['환급', '원래 내 돈이었다가 돌아오는 돈. 여기 숫자는 2027년에 돌려받을 "웃음"이고 실제 돈이 아닙니다.'],
    ['승인번호', '카드 전표에 찍히는 번호. 여기서는 고른 답 열 자리로 만든 장난 번호입니다.'],
    ['MY TYPE', '내 소비 유형. 같은 답을 고른 사람끼리 같은 유형이 나옵니다.']
  ];

  function glossaryHTML(cls) {
    return '<details class="glossary ' + (cls || '') + '">' +
      '<summary>영수증 용어, 쉽게 풀어 보기</summary>' +
      '<dl>' + GLOSSARY.map(function (g) {
        return '<div><dt>' + esc(g[0]) + '</dt><dd>' + esc(g[1]) + '</dd></div>';
      }).join('') + '</dl></details>';
  }

  function disclaimerHTML() {
    return '' +
    '<p class="result-disclaimer">이 영수증은 재미를 위한 콘텐츠입니다. 표시된 금액은 답변을 바탕으로 계산된 가상의 수치이며, 실제 지출·세무·환급과 무관합니다. ‘환급 예정액’은 금전적 청구권이 아닙니다.</p>' +
    '<div class="restart-row"><button type="button" class="link-btn" id="restart-btn">다시 하기</button></div>';
  }

  function actionsHTML() {
    return '' +
    '<div class="result-actions">' +
      '<div class="btn-row">' +
        '<button type="button" class="btn btn-primary" id="save-btn"><span aria-hidden="true">⬇</span> 이미지로 저장</button>' +
        '<button type="button" class="btn btn-ghost" id="copy-btn"><span aria-hidden="true">🔗</span> 링크 복사</button>' +
      '</div>' +
      '<button type="button" class="btn btn-share" id="share-btn"><span aria-hidden="true">📤</span> 공유하기 (인스타·카톡)</button>' +
      '<p class="actions-note">저장한 이미지는 인스타 스토리(9:16)에 딱 맞습니다.</p>' +
    '</div>';
  }

  function renderResult(r) {
    var eyebrow = $('result-date-eyebrow');
    if (eyebrow) eyebrow.textContent = todayInfo().dot + ' · 발급 완료';
    $('result-body').innerHTML = receiptHTML(r) + glossaryHTML('gloss-result') + keywordHTML(r) + actionsHTML() + typeHTML(r) + sajuHTML(r) + rxHTML(r) + productsHTML(r) + adHTML() + disclaimerHTML();

    var restart = $('restart-btn');
    if (restart) restart.addEventListener('click', restartQuiz);
    bindActions();
    initAds();
  }

  function bindActions() {
    var save = $('save-btn'), copy = $('copy-btn'), share = $('share-btn');
    if (save) save.addEventListener('click', onSaveImage);
    if (copy) copy.addEventListener('click', onCopy);
    if (share) share.addEventListener('click', onShare);
  }

  /* ------------------------------------------------------------ 진행 */
  function startQuiz() {
    document.title = '2026 인생 연말정산 — 내 1년 영수증 발급 (10문항 · 1분)';
    state.answers = [];
    state.index = 0;
    state.result = null;
    $('friend-banner').hidden = true;
    show('quiz');
    renderQuestion();
  }

  function restartQuiz() {
    history.replaceState(null, '', location.pathname);
    startQuiz();
  }

  function renderQuestion() {
    var q = QUESTIONS[state.index];
    var card = $('q-card');
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';

    $('q-no').textContent = 'Q' + (state.index + 1);
    $('q-title').textContent = q.q;
    $('q-now').textContent = String(state.index + 1);
    $('progress-fill').style.width = ((state.index + 1) / QUESTIONS.length * 100) + '%';
    $('back-btn').disabled = state.index === 0;

    var picked = state.answers[state.index];
    var opts = $('opts');
    opts.innerHTML = '';
    q.options.forEach(function (option, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt' + (picked === i ? ' is-picked' : '');
      btn.innerHTML = '<span class="opt-key">' + 'ABCD'[i] + '</span><span class="opt-text">' + esc(option.label) + '</span>';
      btn.addEventListener('click', function () { pick(i); });
      opts.appendChild(btn);
    });
  }

  var picking = false;
  function pick(i) {
    if (picking) return;
    picking = true;
    var buttons = $('opts').querySelectorAll('.opt');
    buttons.forEach(function (b) { b.classList.remove('is-picked'); });
    if (buttons[i]) buttons[i].classList.add('is-picked');

    state.answers[state.index] = i;
    state.answers.length = state.index + 1;

    setTimeout(function () {
      if (state.index < QUESTIONS.length - 1) {
        state.index += 1;
        renderQuestion();
      } else {
        finish();
      }
      picking = false;
    }, 210);
  }

  function goBack() {
    if (state.index === 0) {
      show('intro');
      return;
    }
    state.index -= 1;
    renderQuestion();
  }

  function finish() {
    var result = computeResult(state.answers);
    state.result = result;
    state.code = result.code;
    renderResult(result);
    show('result');
    document.title = result.type.name + ' · 2026 인생 연말정산';
    try {
      history.replaceState(null, '', '?r=' + result.code);
    } catch (e) { /* file:// 등에서 실패해도 무시 */ }
    if (window.gcEvent) window.gcEvent('yearend_result', '연말정산 결과 · ' + result.type.name);
  }

  /* ------------------------------------------------------------ 공유 */
  function shareURL() {
    return location.origin + location.pathname + '?r=' + (state.code || '');
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(okMsg); } catch (e) { toast('복사에 실패했습니다. 주소창의 링크를 복사하시기 바랍니다.'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else {
      fallback();
    }
  }

  function onCopy() {
    if (!state.result) return;
    copyText(shareURL(), '결과 링크를 복사했습니다. 친구에게 붙여넣어 보시기 바랍니다.');
  }

  function onShare() {
    if (!state.result) return;
    var r = state.result;
    var text = '내 2026 인생 연말정산 결과는 "' + r.type.name + '", 2027 키워드는 "' + r.type.keyword + '" 🧾';
    if (navigator.share) {
      navigator.share({ title: '2026 인생 연말정산', text: text, url: shareURL() })
        .catch(function () { /* 사용자가 취소한 경우 */ });
    } else {
      copyText(text + ' ' + shareURL(), '공유 문구와 링크를 복사했습니다.');
    }
  }

  /* ------------------------------------------------------------ 이미지 저장 */
  function downloadBlob(url, filename) {
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); }, 1000);
  }

  var modalURL = null;
  function openModal(url, blob) {
    $('toast').classList.remove('is-on');
    modalURL = url;
    var img = $('modal-img');
    img.src = url;
    $('modal').hidden = false;
    document.body.style.overflow = 'hidden';

    var actions = $('modal-actions');
    actions.innerHTML = '';

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = '기기에 저장';
    saveBtn.addEventListener('click', function () {
      downloadBlob(url, '2026-인생-연말정산-' + (state.result ? state.result.type.keyword : '') + '.png');
      toast(isIOS() ? '저장이 안 되면 이미지를 길게 눌러 저장하시기 바랍니다.' : '이미지 저장을 시작했습니다.');
    });
    actions.appendChild(saveBtn);

    if (blob && navigator.canShare) {
      try {
        var file = new File([blob], '2026-인생-연말정산-' + (state.result ? state.result.type.keyword : '') + '.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          var shareBtn = document.createElement('button');
          shareBtn.type = 'button';
          shareBtn.className = 'btn btn-ghost';
          shareBtn.textContent = '인스타·카톡으로 이미지 공유';
          shareBtn.addEventListener('click', function () {
            navigator.share({
              files: [file],
              title: '2026 인생 연말정산',
              text: '내 2026 인생 연말정산 결과 🧾'
            }).catch(function () {});
          });
          actions.appendChild(shareBtn);
        }
      } catch (e) { /* File 미지원 브라우저 */ }
    }
  }

  function closeModal() {
    $('modal').hidden = true;
    document.body.style.overflow = '';
    if (modalURL) {
      setTimeout(function () { URL.revokeObjectURL(modalURL); modalURL = null; }, 400);
    }
  }

  function onSaveImage() {
    if (!state.result) return;
    toast('카드를 만드는 중…');
    Promise.resolve()
      .then(function () { return buildCard(state.result); })
      .then(function (canvas) {
        return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
      })
      .then(function (blob) {
        if (!blob) { toast('이미지를 만들지 못했습니다. 잠시 후 다시 시도하시기 바랍니다.'); return; }
        openModal(URL.createObjectURL(blob), blob);
      })
      .catch(function (err) {
        console.error(err);
        toast('이미지를 만들지 못했습니다. 잠시 후 다시 시도하시기 바랍니다.');
      });
  }

  /* ------------------------------------------------------------ 캔버스 카드 */
  var FONT_SANS = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
  var FONT_MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,"Noto Sans Mono CJK KR",monospace';

  function font(size, weight, mono) {
    return (weight || 500) + ' ' + size + 'px ' + (mono ? FONT_MONO : FONT_SANS);
  }

  function wrapLines(ctx, text, maxWidth) {
    var words = String(text).split(/\s+/);
    var lines = [], line = '';
    words.forEach(function (word) {
      var test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width <= maxWidth || !line) {
        if (!line && ctx.measureText(test).width > maxWidth) {
          // 단어 하나가 너무 길면 글자 단위로 자름
          var chars = Array.from(test), buf = '';
          chars.forEach(function (ch) {
            if (ctx.measureText(buf + ch).width > maxWidth && buf) {
              lines.push(buf);
              buf = ch;
            } else {
              buf += ch;
            }
          });
          line = buf;
        } else {
          line = test;
        }
      } else {
        lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function spacedText(ctx, text, cx, y, spacing, color, size, weight, align) {
    ctx.font = font(size, weight || 700);
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    var chars = Array.from(text);
    var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + spacing * (chars.length - 1);
    var x = align === 'left' ? cx : cx - total / 2;
    chars.forEach(function (ch, i) {
      ctx.fillText(ch, x, y);
      x += widths[i] + spacing;
    });
  }

  function dashed(ctx, x, y, w, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function buildCard(r) {
    return Promise.all([loadImage('assets/qr.png')]).then(function (assets) {
      var qrImg = assets[0];
      var W = 1080, H = 1920;
      var canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext('2d');

      /* ---------------- 배경 ---------------- */
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#F6EDDC');
      bg.addColorStop(.55, '#F0E5D2');
      bg.addColorStop(1, '#E9DDC7');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      var glow = ctx.createRadialGradient(W * 0.15, -100, 60, W * 0.15, -100, 700);
      glow.addColorStop(0, 'rgba(255,250,238,0.95)');
      glow.addColorStop(1, 'rgba(255,250,238,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 720);

      var glow2 = ctx.createRadialGradient(W, H * 0.72, 40, W, H * 0.72, 620);
      glow2.addColorStop(0, 'rgba(226,84,44,0.10)');
      glow2.addColorStop(1, 'rgba(226,84,44,0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, W, H);

      var seed = 12345;
      function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
      ctx.fillStyle = 'rgba(90,70,40,0.05)';
      for (var i = 0; i < 2400; i++) {
        var px = rnd() * W, py = rnd() * H, s = rnd() * 1.7 + .3;
        ctx.fillRect(px, py, s, s);
      }

      /* ---------------- 헤더 ---------------- */
      spacedText(ctx, 'LIFE TAX SETTLEMENT · 2026', W / 2, 74, 6, '#8B8270', 19, 700);
      ctx.textAlign = 'center';
      ctx.font = font(40, 800);
      ctx.fillStyle = '#17150F';
      ctx.fillText('2026 인생 연말정산', W / 2, 122);

      /* ---------------- 영수증 ---------------- */
      var RX = 84, RW = W - RX * 2;
      var RY = 164, tooth = 12;
      var padX = 48, padTop = 38;

      var rows = r.rows;
      ctx.font = font(21, 500);
      var taglineLines = wrapLines(ctx, r.type.tagline, RW - padX * 2 - 20);

      var S = {
        title: 44,
        sub: 30,
        serial: 28,
        dash1: 28,
        meta: 32 * 2,
        dash2: 28,
        row: 50,
        dash3: 14,
        sum: 38,
        vat: 30,
        total: 80,
        savings: r.savings.count > 0 ? 30 : 0,
        refund: 88,
        refundGap: 22,
        dash4: 26,
        typeLabel: 24,
        typeName: 46,
        tag: 26 * taglineLines.length,
        typeGap: 14,
        barcode: 66,
        code: 16
      };
      var contentH = S.title + S.sub + S.serial + S.dash1 + S.meta + S.dash2 +
        S.row * rows.length + S.dash3 + S.sum + S.vat + S.total + S.savings +
        S.refund + S.refundGap + S.dash4 + S.typeLabel + S.typeName + S.tag +
        S.typeGap + S.barcode + S.code;
      var RH = padTop * 2 + contentH;

      // 그림자 + 종이
      ctx.save();
      ctx.shadowColor = 'rgba(80,58,26,0.30)';
      ctx.shadowBlur = 44;
      ctx.shadowOffsetY = 20;
      ctx.fillStyle = '#FFFCF5';
      receiptShape(ctx, RX, RY, RW, RH, tooth);
      ctx.fill();
      ctx.restore();

      // 종이 결
      ctx.save();
      receiptShape(ctx, RX, RY, RW, RH, tooth);
      ctx.clip();
      ctx.fillStyle = 'rgba(23,21,15,0.022)';
      for (var yy = RY + padTop; yy < RY + RH; yy += 30) ctx.fillRect(RX, yy, RW, 1);
      ctx.restore();

      // 스탬프
      ctx.save();
      ctx.translate(RX + RW - 96, RY + 92);
      ctx.rotate(-13 * Math.PI / 180);
      ctx.strokeStyle = 'rgba(181,64,31,0.55)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 45, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(181,64,31,0.75)';
      ctx.textAlign = 'center';
      ctx.font = font(24, 800);
      ctx.fillText('환급', 0, -4);
      ctx.fillText('대상', 0, 24);
      ctx.font = font(9, 700);
      ctx.fillText('R E F U N D', 0, 40);
      ctx.restore();

      var x0 = RX + padX, x1 = RX + RW - padX, cx = RX + RW / 2;
      var y = RY + padTop;

      // 제목
      ctx.textAlign = 'center';
      ctx.fillStyle = '#17150F';
      ctx.font = font(36, 800);
      ctx.fillText('인생 연말정산 영수증', cx, y + 16);
      y += S.title;

      ctx.font = font(16, 500, true);
      ctx.fillStyle = '#8B8270';
      ctx.fillText(todayInfo().dot + '  ·  LIFE TAX SETTLEMENT', cx, y + 10);
      y += S.sub;
      ctx.fillText('승인번호 ' + r.serial, cx, y + 9);
      y += S.serial;

      dashed(ctx, x0, y + 4, RW - padX * 2, '#D9CDB8');
      y += S.dash1;

      // 메타
      var metas = [['결제 수단', '카드 + 의지'], ['담당', '미래의 나']];
      metas.forEach(function (m) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#8B8270';
        ctx.font = font(20, 500);
        ctx.fillText(m[0], x0, y + 8);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#3F392E';
        ctx.font = font(20, 600);
        ctx.fillText(m[1], x1, y + 8);
        y += 32;
      });

      dashed(ctx, x0, y, RW - padX * 2, '#D9CDB8');
      y += S.dash2;

      // 항목
      rows.forEach(function (row) {
        ctx.textAlign = 'left';
        ctx.fillStyle = row.dominant ? '#17150F' : '#33302A';
        ctx.font = font(25, row.dominant ? 800 : 600);
        var label = (row.dominant ? '★ ' : '') + row.label;
        ctx.fillText(label, x0, y + 17);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#8B8270';
        ctx.font = font(18, 500, true);
        ctx.fillText(row.count + '건', x1 - 200, y + 16);

        ctx.fillStyle = '#17150F';
        ctx.font = font(26, 700, true);
        ctx.fillText(fmt(row.amount), x1, y + 17);
        y += S.row;
      });

      dashed(ctx, x0, y - 12, RW - padX * 2, '#D9CDB8');
      y += S.dash3;

      // 합계
      ctx.textAlign = 'left';
      ctx.fillStyle = '#4A4438';
      ctx.font = font(22, 600);
      ctx.fillText('합계', x0, y + 20);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#17150F';
      ctx.font = font(26, 700, true);
      ctx.fillText(fmt(r.total), x1, y + 20);
      y += S.sum;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#8B8270';
      ctx.font = font(18, 500, true);
      ctx.fillText('부가세 (웃음 10%)', x0, y + 15);
      ctx.textAlign = 'right';
      ctx.fillText(fmt(r.vat), x1, y + 15);
      y += S.vat;

      // 총 결제
      ctx.strokeStyle = '#17150F';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, y + 6);
      ctx.lineTo(x1, y + 6);
      ctx.stroke();
      y += 24;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#17150F';
      ctx.font = font(23, 800);
      ctx.fillText('총 결제', x0, y + 20);
      ctx.textAlign = 'right';
      ctx.font = font(40, 800, true);
      ctx.fillText(fmt(r.grand), x1, y + 24);
      y += 56;

      if (r.savings.count > 0) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#2F6B4A';
        ctx.font = font(18, 600, true);
        ctx.fillText('공제 · 저축으로 남긴 돈', x0, y + 10);
        ctx.textAlign = 'right';
        ctx.fillText('+' + fmt(r.savings.amount), x1, y + 10);
        y += S.savings;
      }

      // 환급 박스
      var boxH = 84;
      roundRect(ctx, x0, y + 2, RW - padX * 2, boxH, 14);
      ctx.fillStyle = 'rgba(226,84,44,0.09)';
      ctx.fill();
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(226,84,44,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#A63A17';
      ctx.font = font(21, 800);
      ctx.fillText('환급 예정액', x0 + 22, y + 38);
      ctx.font = font(13, 500);
      ctx.fillStyle = 'rgba(166,58,23,0.78)';
      ctx.fillText('2027년에 돌려받습니다 · 웃음 기준', x0 + 22, y + 62);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#B5401F';
      ctx.font = font(36, 800, true);
      ctx.fillText(fmt(r.refund), x1 - 22, y + 54);
      y += S.refund + S.refundGap;

      dashed(ctx, x0, y, RW - padX * 2, '#D9CDB8');
      y += S.dash4;

      // 유형
      spacedText(ctx, 'MY TYPE · 나의 유형', cx, y + 4, 5, '#8B8270', 14, 700);
      y += S.typeLabel;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#17150F';
      ctx.font = font(38, 800);
      ctx.fillText(r.type.name, cx, y + 30);
      y += S.typeName;

      ctx.fillStyle = '#7A7263';
      ctx.font = font(21, 500);
      taglineLines.forEach(function (line) {
        ctx.fillText(line, cx, y + 16);
        y += 26;
      });
      y += S.typeGap;

      // 바코드
      var bars = [], barsW = 0;
      for (var b = 0; b < 58; b++) {
        var hh = (r.code.charCodeAt(b % r.code.length) * 17 + b * 53) % 89;
        var bw = 2 + (hh % 5);
        var bh = 34 + (hh % 26);
        bars.push({ w: bw, h: bh });
        barsW += bw + 3;
      }
      var bx = cx - barsW / 2;
      ctx.fillStyle = '#17150F';
      bars.forEach(function (bar) {
        ctx.fillRect(bx, y + (S.barcode - bar.h) / 2, bar.w, bar.h);
        bx += bar.w + 3;
      });
      y += S.barcode;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#8B8270';
      ctx.font = font(13, 500, true);
      ctx.fillText(todayInfo().ymdSpace + ' ' + r.code + ' ' + todayInfo().year, cx, y + 10);

      var receiptBottom = RY + RH;

      /* ---------------- 키워드 카드 ---------------- */
      var KWX = 84, KWW = W - KWX * 2;
      var KWY = receiptBottom + 42;
      var FOOT_TOP = 1736;
      var KWH = FOOT_TOP - 36 - KWY;

      ctx.save();
      ctx.shadowColor = 'rgba(40,28,10,0.42)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      var kwGrad = ctx.createLinearGradient(KWX, KWY, KWX + KWW, KWY + KWH);
      kwGrad.addColorStop(0, '#1E1B14');
      kwGrad.addColorStop(1, '#12100B');
      ctx.fillStyle = kwGrad;
      roundRect(ctx, KWX, KWY, KWW, KWH, 32);
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRect(ctx, KWX, KWY, KWW, KWH, 32);
      ctx.clip();
      var kwGlow = ctx.createRadialGradient(KWX + KWW, KWY + KWH, 20, KWX + KWW, KWY + KWH, 430);
      kwGlow.addColorStop(0, hexToRgba(r.type.color, 0.55));
      kwGlow.addColorStop(1, hexToRgba(r.type.color, 0));
      ctx.fillStyle = kwGlow;
      ctx.fillRect(KWX, KWY, KWW, KWH);
      ctx.restore();

      var kx = KWX + 48;
      var ky = KWY + 46;
      spacedText(ctx, '2027 신년 키워드', kx, ky, 5, '#C0B49C', 17, 700, 'left');
      ky += 36;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFF9EC';
      ctx.font = font(104, 800);
      ctx.fillText(r.type.keyword, kx, ky + 74);
      ky += 96;

      ctx.fillStyle = r.type.color;
      roundRect(ctx, kx, ky, 68, 7, 4);
      ctx.fill();
      ky += 38;

      ctx.fillStyle = '#F0E7D6';
      ctx.font = font(26, 600);
      wrapLines(ctx, r.type.keywordLine, KWW - 100).slice(0, 3).forEach(function (line) {
        ctx.fillText(line, kx, ky + 18);
        ky += 34;
      });

      if (ky + 74 < KWY + KWH) {
        ctx.fillStyle = '#B5A991';
        ctx.font = font(20, 400);
        wrapLines(ctx, r.type.keywordDesc, KWW - 100).slice(0, 2).forEach(function (line) {
          ctx.fillText(line, kx, ky + 22);
          ky += 30;
        });
      }

      // 배경 워터마크
      ctx.save();
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,249,236,0.045)';
      ctx.font = font(190, 800);
      ctx.fillText('2027', KWX + KWW - 40, KWY + KWH - 70);
      ctx.restore();

      // 다음 정산일
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(180,168,148,0.75)';
      ctx.font = font(15, 500, true);
      ctx.fillText('NEXT SETTLEMENT · 2027. 12. 31', kx, KWY + KWH - 34);
      ctx.textAlign = 'right';
      ctx.fillStyle = hexToRgba(r.type.color, 0.85);
      ctx.beginPath();
      ctx.arc(KWX + KWW - 44, KWY + KWH - 40, 6, 0, Math.PI * 2);
      ctx.fill();

      /* ---------------- 푸터 ---------------- */
      var footY = 1790;
      var qrSize = 104;
      var qx = W - 84 - qrSize;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5F5849';
      ctx.font = font(19, 700);
      ctx.fillText('2026 인생 연말정산 · 10문항 1분', KWX, footY);

      ctx.fillStyle = '#8B8270';
      ctx.font = font(15, 500, true);
      ctx.fillText('kme17951-art.github.io/year-end-2026', KWX, footY + 28);

      ctx.font = font(14, 400);
      ctx.fillStyle = '#9A917F';
      ctx.fillText('재미로 보는 결과입니다. 금액은 답변으로 계산된 가상 수치입니다.', KWX, footY + 56);

      ctx.fillStyle = '#A79C87';
      ctx.font = font(13, 500);
      ctx.fillText('© 2026 미니멀페이퍼', KWX, footY + 82);

      if (qrImg) {
        ctx.fillStyle = '#FFFDF6';
        roundRect(ctx, qx - 8, 1740, qrSize + 16, qrSize + 16, 12);
        ctx.fill();
        ctx.drawImage(qrImg, qx, 1748, qrSize, qrSize);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#8C8270';
        ctx.font = font(12, 600);
        ctx.fillText('스캔해서 나도 해보기', qx + qrSize / 2, 1748 + qrSize + 26);
      }

      return canvas;
    });
  }

  function hexToRgba(hex, alpha) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substring(0, 2), 16);
    var g = parseInt(h.substring(2, 4), 16);
    var b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function receiptShape(ctx, x, y, w, h, tooth) {
    var n = Math.round(w / 26);
    var step = w / n;
    ctx.beginPath();
    ctx.moveTo(x, y + tooth);
    for (var i = 0; i < n; i++) {
      ctx.lineTo(x + i * step + step / 2, y);
      ctx.lineTo(x + (i + 1) * step, y + tooth);
    }
    ctx.lineTo(x + w, y + h - tooth);
    for (var j = n - 1; j >= 0; j--) {
      ctx.lineTo(x + j * step + step / 2, y + h);
      ctx.lineTo(x + j * step, y + h - tooth);
    }
    ctx.lineTo(x, y + tooth);
    ctx.closePath();
  }

  /* ------------------------------------------------------------ 애드센스 */
  var adsBooted = false;
  function initAds() {
    if (adsBooted || !ADS.enabled || !ADS.client) return;
    var slot = $('ad-result');
    if (!slot) return;
    slot.classList.add('is-visible');
    slot.innerHTML = '<ins class="adsbygoogle" style="display:block;width:100%" data-ad-client="' + ADS.client + '" data-ad-slot="' + ADS.slot + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    if (!window.__adsScript) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS.client;
      s.crossOrigin = 'anonymous';
      s.onload = function () { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {} };
      document.head.appendChild(s);
      window.__adsScript = true;
    } else {
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    }
    adsBooted = true;
  }

  /* ------------------------------------------------------------ 부트 */
  function boot() {
    // 미리보기 키워드 순환
    var kwEl = $('preview-keyword');
    var kwList = ['맛있게', '천천히', '다정하게', '끝까지', '넓게', '편안하게', '대담하게', '다시'];
    var kwIdx = 0;
    if (kwEl && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setInterval(function () {
        kwIdx = (kwIdx + 1) % kwList.length;
        kwEl.style.opacity = 0;
        setTimeout(function () {
          kwEl.textContent = kwList[kwIdx];
          kwEl.style.opacity = 1;
        }, 220);
      }, 2200);
      kwEl.style.transition = 'opacity .22s ease';
    }

    $('start-btn').addEventListener('click', startQuiz);
    $('back-btn').addEventListener('click', goBack);

    $('friend-restart').addEventListener('click', restartQuiz);

    // 모달 닫기
    $('modal').addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('modal').hidden) closeModal();
    });

    // 공유 링크로 들어온 경우
    var params = new URLSearchParams(location.search);
    var code = params.get('r');
    if (code && /^[0-3]{10}$/.test(code)) {
      state.answers = code.split('').map(Number);
      state.index = QUESTIONS.length - 1;
      var result = computeResult(state.answers);
      state.result = result;
      state.code = result.code;
      renderResult(result);
      show('result');
      $('friend-banner').hidden = false;
      document.title = result.type.name + ' · 2026 인생 연말정산';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // 테스트용 노출
  window.YE26_APP = {
    computeResult: computeResult,
    buildCard: buildCard,
    state: state,
    startQuiz: startQuiz
  };
})();
