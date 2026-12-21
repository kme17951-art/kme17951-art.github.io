/* ==========================================================================
   🎡 사다리타기·룰렛 1초 뽑기 — 번제로 (번거로움 ZERO)
   - 사다리타기: 참가자 2~10명 · 결과 자동 매칭 · 경로 단계별 애니메이션 · 전체 결과표
   - 룰렛: 선택지 2~12개 · 부드러운 감속 회전 · 당첨 강조 · 프리셋 4종
   - 무작위: 브라우저 내장 암호학적 난수(crypto.getRandomValues)
   - 저장: localStorage 'bunzero.ladderRoulette.v1' (이 기기에만, 서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.ladderRoulette.v1';
  var PALETTE = ['#6d28d9', '#d97706', '#0d9488', '#e11d48', '#2563eb', '#65a30d',
                 '#b45309', '#be185d', '#0369a1', '#15803d', '#c2410c', '#7c3aed'];
  var WHEEL_COLORS = ['#6d28d9', '#d97706', '#0d9488', '#e11d48', '#2563eb', '#65a30d',
                      '#b45309', '#be185d', '#0369a1', '#15803d', '#c2410c', '#7c3aed'];

  var LADDER_PRESETS = {
    lunch: {
      label: '점심 메뉴 4명',
      people: '김철수\n이영희\n박민수\n최지우',
      results: '김치찌개\n된장찌개\n제육덮밥\n비빔밥'
    },
    coffee: {
      label: '커피 내기 5명',
      people: '김철수\n이영희\n박민수\n최지우\n정하늘',
      results: '커피 쏘기\n면제\n면제\n면제\n면제'
    },
    duty: {
      label: '회식 당번 6명',
      people: '김철수\n이영희\n박민수\n최지우\n정하늘\n오세훈',
      results: '이번 주 당번\n다음 주 당번\n면제\n면제\n면제\n면제'
    },
    team: {
      label: '제비뽑기 2팀',
      people: '김철수\n이영희\n박민수\n최지우\n정하늘\n오세훈',
      results: 'A팀\nB팀\nA팀\nB팀\nA팀\nB팀'
    }
  };

  var WHEEL_PRESETS = {
    lunch: { label: '점심 메뉴', items: '김치찌개\n된장찌개\n제육덮밥\n비빔밥\n돈까스\n마라탕\n햄버거\n국밥' },
    dinner: { label: '저녁 메뉴', items: '삼겹살\n치킨\n피자\n족발\n곱창\n초밥\n샤브샤브\n떡볶이' },
    coffee: { label: '커피 내기', items: '김철수\n이영희\n박민수\n최지우\n정하늘' },
    duty: { label: '회식 당번', items: '김철수\n이영희\n박민수\n최지우\n정하늘\n오세훈' }
  };

  var MAX_PEOPLE = 10;
  var MAX_RESULTS = 10;
  var MAX_ITEMS = 12;

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function trim(s) { return String(s == null ? '' : s).replace(/\u00a0/g, ' ').trim(); }

  function randInt(n) {
    if (!(n > 1)) return 0;
    var a = new Uint32Array(1);
    var limit = Math.floor(4294967296 / n) * n;
    var r;
    do { crypto.getRandomValues(a); r = a[0]; } while (r >= limit);
    return r % n;
  }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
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
      toast(ok ? (okMsg || '복사했습니다.') : '복사가 되지 않았습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다.'); }, fallback);
    } else fallback();
  }

  function parseLines(text, max) {
    var arr = String(text == null ? '' : text).split(/\r?\n/).map(trim).filter(function (s) { return s.length > 0; });
    if (arr.length === 1 && arr[0].indexOf(',') >= 0) {
      arr = arr[0].split(',').map(trim).filter(function (s) { return s.length > 0; });
    }
    if (max && arr.length > max) arr = arr.slice(0, max);
    return arr;
  }

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function josa(word, a, b) {
    var s = trim(word);
    if (!s) return b;
    var code = s.charCodeAt(s.length - 1);
    if (code < 0xAC00 || code > 0xD7A3) return b;
    return ((code - 0xAC00) % 28) ? a : b;
  }

  function isWinResult(s) {
    var t = trim(s).replace(/\s+/g, '');
    if (!t) return false;
    return !/^(꽝|면제|없음|탈락|패스|다음|아니오|x|X|-|—|없슴)$/.test(t);
  }

  /* ---------- 상태 ---------- */
  function defaultState() {
    return {
      ladder: { people: LADDER_PRESETS.lunch.people, results: LADDER_PRESETS.lunch.results, rows: 7 },
      wheel: { items: WHEEL_PRESETS.lunch.items }
    };
  }
  var S = defaultState();

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && o.ladder && typeof o.ladder.people === 'string' && typeof o.ladder.results === 'string') {
        S.ladder.people = o.ladder.people;
        S.ladder.results = o.ladder.results;
        S.ladder.rows = (o.ladder.rows === 5 || o.ladder.rows === 9) ? o.ladder.rows : 7;
      }
      if (o && o.wheel && typeof o.wheel.items === 'string') S.wheel.items = o.wheel.items;
    } catch (e) { /* 저장값이 깨졌으면 기본값을 씁니다 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장 실패는 무시 */ }
  }

  /* ======================================================================
     사다리타기
     ====================================================================== */
  var ladderState = { data: null, reveal: false, animTimer: null, pathTimer: null };
  var lastLadderCopy = '';

  function buildLadder(people, resultsIn, rows) {
    var n = people.length;
    var given = resultsIn.slice(0, n);
    var res = given.slice();
    var filled = 0;
    while (res.length < n) { res.push('꽝'); filled++; }
    var bottom = shuffle(res.slice());
    var bars = [];
    for (var r = 0; r < rows; r++) {
      var row = new Array(Math.max(0, n - 1));
      for (var k = 0; k < row.length; k++) row[k] = false;
      var c = 0;
      while (c < n - 1) {
        if (randInt(100) < 38) { row[c] = true; c += 2; } else { c += 1; }
      }
      bars.push(row);
    }
    // 각 참가자 경로 추적
    var endCol = [];
    var paths = [];
    for (var i = 0; i < n; i++) {
      var col = i;
      var segs = [{ c: col, r: -1 }];
      for (var rr = 0; rr < rows; rr++) {
        var moved = false;
        if (col < n - 1 && bars[rr][col]) { col = col + 1; moved = true; }
        else if (col > 0 && bars[rr][col - 1]) { col = col - 1; moved = true; }
        if (moved) segs.push({ c: col, r: rr });
      }
      endCol.push(col);
      paths.push(segs);
    }
    var mapping = [];
    for (var p = 0; p < n; p++) mapping.push(bottom[endCol[p]]);
    return { n: n, people: people.slice(), results: res, given: given, filled: filled, bottom: bottom, rows: rows, bars: bars, endCol: endCol, paths: paths, mapping: mapping };
  }

  function truncateLabel(s, maxChars) {
    s = trim(s);
    if (maxChars < 1) maxChars = 1;
    if (s.length <= maxChars) return s;
    if (maxChars <= 1) return s.slice(0, 1);
    return s.slice(0, maxChars - 1) + '…';
  }

  function ladderSvgGeometry(n) {
    var W = 1000;
    var margin = 54;
    var span = W - margin * 2;
    var xs = [];
    for (var i = 0; i < n; i++) xs.push(n === 1 ? W / 2 : margin + (span * i) / (n - 1));
    var spacing = n > 1 ? span / (n - 1) : span;
    var fs = n <= 4 ? 30 : (n <= 6 ? 26 : (n <= 8 ? 23 : 21));
    var topY = 8, boxH = 44;
    var y0 = topY + boxH + 22;
    var rowGap = n >= 9 ? 40 : 46;
    var y1 = y0 + rowGap * (ladderState.data ? ladderState.data.rows : 7);
    return { W: W, xs: xs, spacing: spacing, fs: fs, topY: topY, boxH: boxH, y0: y0, y1: y1, rowGap: rowGap };
  }

  function drawLadder(data, reveal, animate) {
    var svg = $('ladder-svg');
    var stageNote = $('ladder-empty');
    if (!svg) return;
    if (ladderState.animTimer) { clearTimeout(ladderState.animTimer); ladderState.animTimer = null; }
    if (ladderState.pathTimer) { clearTimeout(ladderState.pathTimer); ladderState.pathTimer = null; }
    if (!data || data.n < 2) {
      svg.innerHTML = '';
      svg.setAttribute('viewBox', '0 0 1000 120');
      if (stageNote) stageNote.hidden = false;
      ladderState.data = null;
      return;
    }
    if (stageNote) stageNote.hidden = true;
    ladderState.data = data;
    ladderState.reveal = !!reveal;

    var n = data.n, rows = data.rows;
    var g = ladderSvgGeometry(n);
    var H = g.y1 + 12 + g.boxH + 16;
    svg.setAttribute('viewBox', '0 0 ' + g.W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '참가자 ' + n + '명의 사다리타기 사다리 (' + rows + '줄)');

    var boxW = Math.min(g.spacing - 8, 190);
    var maxChars = Math.max(2, Math.floor((boxW - 12) / (g.fs * 0.98)));
    var out = [];

    // 세로 기둥선
    for (var i = 0; i < n; i++) {
      out.push('<line class="lad-line" x1="' + g.xs[i] + '" y1="' + g.y0 + '" x2="' + g.xs[i] + '" y2="' + g.y1 + '"/>');
    }
    // 가로 막대
    for (var r = 0; r < rows; r++) {
      var y = g.y0 + (r + 0.5) * g.rowGap;
      for (var c = 0; c < n - 1; c++) {
        if (data.bars[r][c]) {
          out.push('<line class="lad-bar" data-bar="' + r + '-' + c + '" x1="' + g.xs[c] + '" y1="' + y + '" x2="' + g.xs[c + 1] + '" y2="' + y + '"/>');
        }
      }
    }
    // 위쪽 참가자 이름
    for (var a = 0; a < n; a++) {
      var tx = g.xs[a];
      out.push('<rect class="lad-name-bg" x="' + (tx - boxW / 2) + '" y="' + g.topY + '" width="' + boxW + '" height="' + g.boxH + '" rx="12"/>');
      out.push('<text x="' + tx + '" y="' + (g.topY + g.boxH / 2 + g.fs * 0.36) + '" text-anchor="middle" font-size="' + g.fs + '">' + escHtml(truncateLabel(data.people[a], maxChars)) + '</text>');
      // 시작 점
      out.push('<circle class="lad-dot lad-start-dot" data-startdot="' + a + '" cx="' + tx + '" cy="' + g.y0 + '" r="6" fill="' + PALETTE[a % PALETTE.length] + '"/>');
      // 아래쪽 결과
      var win = isWinResult(data.bottom[a]);
      var by = g.y1 + 12;
      out.push('<rect class="lad-res-bg' + (win && reveal ? ' is-win' : '') + '" data-rescol="' + a + '" x="' + (tx - boxW / 2) + '" y="' + by + '" width="' + boxW + '" height="' + g.boxH + '" rx="12"/>');
      out.push('<text data-restext="' + a + '" x="' + tx + '" y="' + (by + g.boxH / 2 + g.fs * 0.36) + '" text-anchor="middle" font-size="' + g.fs + '">' + escHtml(truncateLabel(data.bottom[a], maxChars)) + '</text>');
      out.push('<circle class="lad-dot lad-end-dot" data-enddot="' + a + '" cx="' + tx + '" cy="' + g.y1 + '" r="6" fill="#9a8f7c"/>');
    }

    // 경로 그룹
    out.push('<g id="ladder-paths"></g>');
    svg.innerHTML = out.join('');

    if (reveal) {
      if (!animate) {
        addAllPaths(data, g, false);
        setBottomHighlight(data, g, true);
        colorEndDots(data);
      } else {
        addAllPaths(data, g, true);
      }
    }
  }

  function pathD(data, i, g) {
    var pts = [];
    var startX = g.xs[i];
    pts.push([startX, g.y0]);
    var cur = i;
    for (var r = 0; r < data.rows; r++) {
      var y = g.y0 + (r + 0.5) * g.rowGap;
      if (cur < data.n - 1 && data.bars[r][cur]) {
        pts.push([g.xs[cur], y]);
        pts.push([g.xs[cur + 1], y]);
        cur = cur + 1;
      } else if (cur > 0 && data.bars[r][cur - 1]) {
        pts.push([g.xs[cur], y]);
        pts.push([g.xs[cur - 1], y]);
        cur = cur - 1;
      }
    }
    pts.push([g.xs[cur], g.y1]);
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var k = 1; k < pts.length; k++) d += ' L' + pts[k][0].toFixed(1) + ' ' + pts[k][1].toFixed(1);
    return d;
  }

  function addAllPaths(data, g, animate) {
    var group = $('ladder-paths');
    if (!group) return;
    var frag = document.createDocumentFragment();
    var nodes = [];
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (var i = 0; i < data.n; i++) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', pathD(data, i, g));
      p.setAttribute('class', 'lad-path');
      p.setAttribute('stroke', PALETTE[i % PALETTE.length]);
      p.setAttribute('data-path', String(i));
      frag.appendChild(p);
      nodes.push(p);
    }
    group.appendChild(frag);

    if (!animate || reduce) {
      for (var a = 0; a < nodes.length; a++) nodes[a].classList.add('is-drawn');
      if (animate && reduce) finishLadderReveal(data);
      return;
    }
    // stroke-dash 애니메이션
    for (var b = 0; b < nodes.length; b++) {
      var len = 0;
      try { len = nodes[b].getTotalLength(); } catch (e) { len = 600; }
      nodes[b].style.strokeDasharray = len + ' ' + len;
      nodes[b].style.strokeDashoffset = String(len);
    }
    // 강제 리플로우 후 전환
    void group.getBoundingClientRect();
    for (var c = 0; c < nodes.length; c++) {
      var ln = 0;
      try { ln = nodes[c].getTotalLength(); } catch (e) { ln = 600; }
      nodes[c].style.transition = 'stroke-dashoffset 1.35s cubic-bezier(.5,.05,.35,1) ' + (c * 130) + 'ms, opacity .2s ' + (c * 130) + 'ms';
      nodes[c].classList.add('is-drawn');
      nodes[c].style.strokeDashoffset = '0';
    }
    colorEndDots(data);
    var total = 1350 + (data.n - 1) * 130 + 180;
    ladderState.animTimer = setTimeout(function () {
      ladderState.animTimer = null;
      finishLadderReveal(data);
    }, total);
  }

  function setBottomHighlight(data, g, on) {
    for (var col = 0; col < data.n; col++) {
      var rect = document.querySelector('#ladder-svg [data-rescol="' + col + '"]');
      if (rect) rect.classList.toggle('is-win', on && isWinResult(data.bottom[col]));
    }
  }

  function colorEndDots(data) {
    for (var i = 0; i < data.n; i++) {
      var col = PALETTE[i % PALETTE.length];
      var startDot = document.querySelector('#ladder-svg [data-startdot="' + i + '"]');
      if (startDot) startDot.setAttribute('fill', col);
      var endDot = document.querySelector('#ladder-svg [data-enddot="' + data.endCol[i] + '"]');
      if (endDot) endDot.setAttribute('fill', col);
    }
  }

  function finishLadderReveal(data) {
    setBottomHighlight(data, null, true);
    colorEndDots(data);
    ladderState.reveal = true;
    renderLadderResult(data, false);
  }

  function hideLadderResult(msgTitle) {
    var hero = $('ladder-hero');
    if (hero) {
      $('lad-res-label').textContent = '🪜 사다리타기 준비됨';
      $('lad-res-sub').textContent = '사다리 준비';
      $('lad-res-title').textContent = msgTitle || '사다리타기 시작을 누르시면 경로가 그려지고 결과가 나옵니다';
      $('lad-res-amount').textContent = '준비 완료';
      $('lad-res-line').innerHTML = '참가자와 결과를 확인하고 <b>🪜 사다리타기 시작</b>을 누르시기 바랍니다.';
    }
    var ranks = $('ladder-ranks');
    if (ranks) ranks.innerHTML = '';
    lastLadderCopy = '';
  }

  function renderLadderResult(data, isAnimStart) {
    var hero = $('ladder-hero');
    if (!hero || !data) return;
    if (isAnimStart) {
      $('lad-res-label').textContent = '🪜 사다리타기 진행 중';
      $('lad-res-sub').textContent = '경로를 따라 내려가는 중';
      $('lad-res-title').textContent = '사다리를 타고 있습니다. 잠시만 기다리시기 바랍니다.';
      $('lad-res-amount').textContent = '타는 중…';
      $('lad-res-sub2') && ($('lad-res-sub2').textContent = '');
      $('lad-res-line').innerHTML = '참가자 ' + data.n + '명이 사다리를 내려가는 중입니다.';
      var ranks0 = $('ladder-ranks');
      if (ranks0) ranks0.innerHTML = '';
      return;
    }
    var first = data.people[0] + ' → ' + data.mapping[0];
    $('lad-res-label').textContent = '🪜 사다리타기 결과';
    $('lad-res-sub').textContent = '참가자 ' + data.n + '명 매칭 완료';
    $('lad-res-title').textContent = '참가자 ' + data.n + '명의 결과가 자동으로 매칭되었습니다';
    $('lad-res-amount').textContent = first;
    $('lad-res-sub2') && ($('lad-res-sub2').textContent = '');
    $('lad-res-line').innerHTML = '참가자 <b>' + data.n + '명</b> · 사다리 <b>' + data.rows + '줄</b> · 결과 항목 <b>' + data.given.length + '개</b>'
      + (data.filled > 0 ? ' (꽝 <b>' + data.filled + '개</b> 자동 채움)' : '')
      + ' · 전체 결과는 아래 표에서 한눈에 확인하실 수 있습니다.';

    var rowsHtml = '';
    for (var i = 0; i < data.n; i++) {
      var col = PALETTE[i % PALETTE.length];
      var win = isWinResult(data.mapping[i]);
      rowsHtml += '<div class="bd-row' + (win ? ' is-pick' : '') + '" data-lad-row="' + i + '">' +
        '<div class="bd-l"><b><span class="bd-dot" style="background:' + col + '"></span>' + escHtml(data.people[i]) + '</b>' +
        '<em>경로 ' + (i + 1) + ' · ' + data.rows + '줄</em></div>' +
        '<b><span class="bd-arrow">→</span>' + escHtml(data.mapping[i]) + '</b></div>';
    }
    var ranks = $('ladder-ranks');
    if (ranks) ranks.innerHTML = rowsHtml;

    var lines = ['🪜 사다리타기 결과 (' + data.n + '명 · ' + data.rows + '줄)'];
    for (var k = 0; k < data.n; k++) lines.push(data.people[k] + ' → ' + data.mapping[k]);
    lastLadderCopy = lines.join('\n');
  }

  function parseLadderInputs() {
    var peopleAll = parseLines(S.ladder.people, 0);
    var resultsAll = parseLines(S.ladder.results, 0);
    var people = peopleAll.slice(0, MAX_PEOPLE);
    var results = resultsAll.slice(0, MAX_RESULTS);
    return { peopleAll: peopleAll, resultsAll: resultsAll, people: people, results: results };
  }

  function updateLadderCounts() {
    var p = parseLadderInputs();
    var pc = $('people-count'), rc = $('results-count');
    if (pc) {
      var warn = p.peopleAll.length > MAX_PEOPLE || p.peopleAll.length < 2;
      pc.className = 'ta-count' + (warn ? ' is-warn' : '');
      pc.innerHTML = '참가자 <b>' + Math.min(p.peopleAll.length, MAX_PEOPLE) + '명</b> / 최대 ' + MAX_PEOPLE + '명' +
        (p.peopleAll.length > MAX_PEOPLE ? ' · 앞의 ' + MAX_PEOPLE + '명만 사용합니다' : (p.peopleAll.length < 2 ? ' · 2명 이상 필요합니다' : ''));
    }
    if (rc) {
      var warnR = p.resultsAll.length > MAX_RESULTS || p.resultsAll.length < 1;
      var note = '';
      if (p.resultsAll.length > MAX_RESULTS) note = ' · 앞의 ' + MAX_RESULTS + '개만 사용합니다';
      else if (p.resultsAll.length < 1) note = ' · 1개 이상 필요합니다';
      else if (p.resultsAll.length < p.people.length) note = ' · 남는 자리는 ‘꽝’으로 자동으로 채워집니다';
      else if (p.resultsAll.length > p.people.length) note = ' · 참가자 수만큼 앞에서 사용합니다';
      rc.className = 'ta-count' + (warnR ? ' is-warn' : '');
      rc.innerHTML = '결과 <b>' + Math.min(p.resultsAll.length, MAX_RESULTS) + '개</b> / 최대 ' + MAX_RESULTS + '개' + note;
    }
  }

  function prepareLadder() {
    var p = parseLadderInputs();
    updateLadderCounts();
    if (p.people.length < 2) {
      drawLadder(null, false, false);
      hideLadderResult('참가자를 2명 이상 입력하시기 바랍니다 (한 줄에 한 명씩)');
      return;
    }
    if (p.results.length < 1) {
      drawLadder(null, false, false);
      hideLadderResult('결과 항목을 1개 이상 입력하시기 바랍니다');
      return;
    }
    var data = buildLadder(p.people, p.results, S.ladder.rows);
    drawLadder(data, false, false);
    hideLadderResult('참가자 ' + data.n + '명 · 결과 ' + data.given.length + '개' + (data.filled > 0 ? ' (꽝 ' + data.filled + '개 자동)' : '') + ' · 사다리 ' + data.rows + '줄 — \'🪜 사다리타기 시작\'을 누르시기 바랍니다');
  }

  function runLadder() {
    var p = parseLadderInputs();
    updateLadderCounts();
    if (p.people.length < 2) {
      drawLadder(null, false, false);
      hideLadderResult('참가자를 2명 이상 입력하시기 바랍니다 (한 줄에 한 명씩)');
      toast('참가자를 2명 이상 입력하시기 바랍니다.');
      return;
    }
    if (p.results.length < 1) {
      drawLadder(null, false, false);
      hideLadderResult('결과 항목을 1개 이상 입력하시기 바랍니다');
      toast('결과 항목을 1개 이상 입력하시기 바랍니다.');
      return;
    }
    var data = buildLadder(p.people, p.results, S.ladder.rows);
    renderLadderResult(data, true);
    drawLadder(data, true, true);
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) finishLadderReveal(data);
  }

  /* ======================================================================
     룰렛
     ====================================================================== */
  var wheel = { items: [], angle: 0, winner: -1, spinning: false, raf: 0, lastTs: 0, startAngle: 0, total: 0, startTs: 0, duration: 4300 };

  function parseWheelItems() {
    var all = parseLines(S.wheel.items, 0);
    var used = all.slice(0, MAX_ITEMS);
    return { all: all, used: used };
  }

  function updateWheelCount() {
    var p = parseWheelItems();
    var el = $('items-count');
    if (!el) return;
    var warn = p.all.length < 2 || p.all.length > MAX_ITEMS;
    var note = '';
    if (p.all.length < 2) note = ' · 2개 이상 필요합니다';
    else if (p.all.length > MAX_ITEMS) note = ' · 앞의 ' + MAX_ITEMS + '개만 사용합니다';
    el.className = 'ta-count' + (warn ? ' is-warn' : '');
    el.innerHTML = '선택지 <b>' + Math.min(p.all.length, MAX_ITEMS) + '개</b> / 최대 ' + MAX_ITEMS + '개' + note;
  }

  function truncateWheelLabel(s, maxChars) {
    s = trim(s);
    if (s.length <= maxChars) return s;
    if (maxChars <= 1) return s.slice(0, 1);
    return s.slice(0, maxChars - 1) + '…';
  }

  function drawWheel() {
    var canvas = $('wheel-canvas');
    if (!canvas) return;
    var n = wheel.items.length;
    var cssSize = canvas.clientWidth || canvas.parentNode.clientWidth || 320;
    if (cssSize < 40) cssSize = 320;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var px = Math.round(cssSize * dpr);
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);
    var cx = cssSize / 2, cy = cssSize / 2;
    var R = cssSize / 2 - 4;
    if (n < 1) {
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = '#efe9dc'; ctx.fill();
      ctx.fillStyle = '#7c7466'; ctx.font = '700 ' + Math.round(cssSize * 0.045) + 'px ' + fontFamily(); ctx.textAlign = 'center';
      ctx.fillText('선택지를 입력하시기 바랍니다', cx, cy + 4);
      return;
    }
    var seg = (Math.PI * 2) / n;
    for (var i = 0; i < n; i++) {
      var start = wheel.angle + i * seg - Math.PI / 2;
      var end = start + seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, start, end);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      if (n > 1) {
        ctx.strokeStyle = 'rgba(255,253,248,.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      // 당첨 강조
      if (!wheel.spinning && wheel.winner === i) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R - 1, start, end);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 5;
        ctx.stroke();
      }
    }

    // 라벨
    var fs = Math.max(11, R * (n <= 4 ? 0.145 : (n <= 6 ? 0.12 : (n <= 8 ? 0.104 : (n <= 10 ? 0.088 : 0.078)))));
    var maxChars = Math.max(2, Math.floor((R * 0.74) / (fs * 0.96)));
    ctx.font = '800 ' + Math.round(fs) + 'px ' + fontFamily();
    ctx.fillStyle = '#fffdf8';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < n; k++) {
      var mid = wheel.angle + (k + 0.5) * seg - Math.PI / 2;
      var label = n === 1 ? truncateWheelLabel(wheel.items[k], Math.max(4, maxChars)) : truncateWheelLabel(wheel.items[k], maxChars);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(mid);
      if (Math.cos(mid) < 0) {
        ctx.rotate(Math.PI);
        ctx.textAlign = 'left';
        ctx.fillText(label, -(R - 14), 0);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(label, R - 14, 0);
      }
      ctx.restore();
    }

    // 바깥 테두리
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#17150f'; ctx.lineWidth = Math.max(4, cssSize * 0.012); ctx.stroke();
    // 가운데 축
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf8'; ctx.fill();
    ctx.strokeStyle = '#17150f'; ctx.lineWidth = Math.max(3, cssSize * 0.009); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.085, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24'; ctx.fill();
  }

  function fontFamily() {
    return '"Pretendard",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  }

  function setWheelHeroIdle(msg) {
    $('wheel-res-label').textContent = '🎡 룰렛 준비 완료';
    $('wheel-res-sub').textContent = '선택지 ' + wheel.items.length + '개';
    $('wheel-res-title').textContent = msg || '룰렛 돌리기를 누르시면 원판이 돌아가고 결과가 나옵니다';
    $('wheel-res-amount').textContent = '준비 완료';
    $('wheel-res-line').innerHTML = '선택지를 확인하고 <b>🎡 룰렛 돌리기</b>를 누르시기 바랍니다.';
    lastWheelCopy = '';
  }

  function setWheelItemsFromInput(resetWinner) {
    var p = parseWheelItems();
    wheel.items = p.used;
    updateWheelCount();
    if (resetWinner !== false) {
      wheel.winner = -1;
      cancelAnimationFrame(wheel.raf);
      wheel.spinning = false;
      var btn = $('wheel-spin');
      if (btn) { btn.disabled = p.used.length < 2; btn.innerHTML = '🎡 룰렛 돌리기<span class="wheel-sub">원판을 눌러도 돌아갑니다</span>'; }
      if (p.used.length >= 2) setWheelHeroIdle();
      else {
        $('wheel-res-label').textContent = '🎡 선택지 입력 필요';
        $('wheel-res-sub').textContent = '선택지 ' + p.used.length + '개';
        $('wheel-res-title').textContent = '선택지를 2개 이상 입력하시기 바랍니다';
        $('wheel-res-amount').textContent = '대기 중';
        $('wheel-res-line').innerHTML = '한 줄에 하나씩 입력합니다. 최대 <b>' + MAX_ITEMS + '개</b>까지 사용할 수 있습니다.';
        lastWheelCopy = '';
      }
    }
    drawWheel();
  }

  var lastWheelCopy = '';

  function spinWheel() {
    if (wheel.spinning) return;
    if (wheel.items.length < 2) { toast('선택지를 2개 이상 입력하시기 바랍니다.'); return; }
    var n = wheel.items.length;
    var seg = (Math.PI * 2) / n;
    var winner = randInt(n);
    var jitter = (randInt(1001) / 1000 - 0.5) * 0.5; // -0.25 ~ +0.25 구간 안쪽
    var phi = (winner + 0.5 + jitter) * seg;
    var twoPi = Math.PI * 2;
    var curMod = ((wheel.angle % twoPi) + twoPi) % twoPi;
    var targetMod = ((-phi % twoPi) + twoPi) % twoPi;
    var delta = ((targetMod - curMod) % twoPi + twoPi) % twoPi;
    var turns = 4 + randInt(3); // 4~6바퀴
    var total = turns * twoPi + delta;

    wheel.spinning = true;
    wheel.winner = -1;
    wheel.startAngle = wheel.angle;
    wheel.total = total;
    wheel.startTs = 0;
    wheel.duration = 4300;
    var btn = $('wheel-spin');
    if (btn) { btn.disabled = true; btn.innerHTML = '🎡 돌아가는 중…<span class="wheel-sub">잠시만 기다리시기 바랍니다</span>'; }
    $('wheel-res-label').textContent = '🎡 룰렛 회전 중';
    $('wheel-res-sub').textContent = '선택지 ' + n + '개';
    $('wheel-res-title').textContent = '룰렛이 돌아가고 있습니다. 잠시만 기다리시기 바랍니다.';
    $('wheel-res-amount').textContent = '회전 중…';
    $('wheel-res-line').innerHTML = '총 <b>' + turns + '바퀴</b>를 돌아 멈춥니다.';

    function frame(ts) {
      if (!wheel.startTs) wheel.startTs = ts;
      var t = Math.min(1, (ts - wheel.startTs) / wheel.duration);
      var ease = 1 - Math.pow(1 - t, 4);
      wheel.angle = wheel.startAngle + wheel.total * ease;
      drawWheel();
      if (t < 1) {
        wheel.raf = requestAnimationFrame(frame);
      } else {
        wheel.spinning = false;
        wheel.winner = winner;
        wheel.angle = wheel.startAngle + wheel.total;
        wheel.angle = wheel.angle % (Math.PI * 2);
        drawWheel();
        finishWheel(winner, n, turns);
      }
    }
    wheel.raf = requestAnimationFrame(frame);
  }

  function finishWheel(winner, n, turns) {
    var item = wheel.items[winner];
    var btn = $('wheel-spin');
    if (btn) { btn.disabled = wheel.items.length < 2; btn.innerHTML = '🎡 룰렛 돌리기<span class="wheel-sub">원판을 눌러도 돌아갑니다</span>'; }
    $('wheel-res-label').textContent = '🎡 룰렛 결과';
    $('wheel-res-sub').textContent = '선택지 ' + n + '개 중 1개';
    $('wheel-res-title').textContent = '룰렛이 멈췄습니다 — 오늘의 선택은';
    $('wheel-res-amount').textContent = item;
    $('wheel-res-line').innerHTML = '선택지 <b>' + n + '개</b> 중 <b>' + escHtml(item) + '</b>' + josa(item, '이', '가') + ' 선택되었습니다. 회전 <b>' + turns + '바퀴</b> · 암호학적 난수(crypto.getRandomValues)로 당첨 항목과 회전량을 정했습니다.';
    lastWheelCopy = '🎡 룰렛 결과: ' + item + ' (선택지 ' + n + '개 중 1개)';
    toast('🎉 ‘' + item + '’' + josa(item, '이', '가') + ' 선택되었습니다.');
  }

  /* ======================================================================
     탭 · 이벤트
     ====================================================================== */
  var TAB_IDS = { ladder: 'panel-ladder', roulette: 'panel-roulette', guide: 'panel-guide' };

  function tabFromUrl() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'roulette' || h === 'wheel') return 'roulette';
    if (h === 'guide') return 'guide';
    return 'ladder';
  }

  function showTab(name, pushHash) {
    if (!TAB_IDS[name]) name = 'ladder';
    Object.keys(TAB_IDS).forEach(function (k) {
      var tab = document.getElementById('tab-' + k);
      var panel = document.getElementById(TAB_IDS[k]);
      var on = k === name;
      if (tab) {
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.setAttribute('tabindex', on ? '0' : '-1');
      }
      if (panel) panel.hidden = !on;
    });
    if (pushHash) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* hash 변경 실패는 무시 */ }
    }
    if (name === 'roulette') drawWheel();
  }

  function debounce(fn, ms) {
    var t = null;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }

  var onLadderInput = debounce(function () {
    S.ladder.people = $('in-ladder-people').value;
    S.ladder.results = $('in-ladder-results').value;
    save();
    prepareLadder();
  }, 180);

  var onWheelInput = debounce(function () {
    S.wheel.items = $('in-wheel-items').value;
    save();
    setWheelItemsFromInput(true);
  }, 180);

  function syncLadderInputs() {
    var pi = $('in-ladder-people'), ri = $('in-ladder-results');
    if (pi) pi.value = S.ladder.people;
    if (ri) ri.value = S.ladder.results;
    $$('[data-ladder-rows]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-ladder-rows')) === S.ladder.rows ? 'true' : 'false');
    });
    updateLadderCounts();
  }

  function syncWheelInput() {
    var wi = $('in-wheel-items');
    if (wi) wi.value = S.wheel.items;
    $$('[data-wheel-preset]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    updateWheelCount();
  }

  function bindAll() {
    // 탭 버튼
    $$('.mode-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-tab');
        showTab(name, true);
      });
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var keys = ['ladder', 'roulette', 'guide'];
        var cur = keys.indexOf(btn.getAttribute('data-tab'));
        var next = keys[(cur + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
        showTab(next, true);
        var nt = document.getElementById('tab-' + next);
        if (nt) nt.focus();
      });
    });

    // 사다리 입력
    var pi = $('in-ladder-people'), ri = $('in-ladder-results');
    if (pi) pi.addEventListener('input', onLadderInput);
    if (ri) ri.addEventListener('input', onLadderInput);

    // 룰렛 입력
    var wi = $('in-wheel-items');
    if (wi) wi.addEventListener('input', onWheelInput);

    // 룰렛 원판 클릭으로 돌리기
    var canvas = $('wheel-canvas');
    if (canvas) canvas.addEventListener('click', function () { if (!wheel.spinning) spinWheel(); });

    // 클릭 위임
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;

      if (t.hasAttribute('data-ladder-preset')) {
        var key = t.getAttribute('data-ladder-preset');
        var ex = LADDER_PRESETS[key];
        if (ex) {
          S.ladder.people = ex.people;
          S.ladder.results = ex.results;
          save();
          syncLadderInputs();
          $$('[data-ladder-preset]').forEach(function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
          runLadder();
          toast('‘' + ex.label + '’ 예시로 사다리를 새로 뽑았습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-ladder-rows')) {
        var rr = Number(t.getAttribute('data-ladder-rows'));
        if (rr === 5 || rr === 7 || rr === 9) {
          S.ladder.rows = rr;
          save();
          $$('[data-ladder-rows]').forEach(function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
          prepareLadder();
          toast('사다리 줄 수를 ' + rr + '줄로 바꿨습니다.');
        }
        return;
      }
      if (t.id === 'ladder-run') { runLadder(); return; }
      if (t.id === 'ladder-refresh') { runLadder(); return; }
      if (t.id === 'ladder-copy') {
        if (!lastLadderCopy) { toast('먼저 사다리타기를 시작하시기 바랍니다.'); return; }
        copyText(lastLadderCopy, '사다리타기 결과를 복사했습니다.');
        return;
      }

      if (t.hasAttribute('data-wheel-preset')) {
        var wkey = t.getAttribute('data-wheel-preset');
        var wx = WHEEL_PRESETS[wkey];
        if (wx) {
          S.wheel.items = wx.items;
          save();
          syncWheelInput();
          $$('[data-wheel-preset]').forEach(function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
          setWheelItemsFromInput(true);
          toast('‘' + wx.label + '’ 선택지로 채웠습니다.');
        }
        return;
      }
      if (t.id === 'wheel-spin') { spinWheel(); return; }
      if (t.id === 'wheel-copy') {
        if (!lastWheelCopy) { toast('먼저 룰렛을 돌리시기 바랍니다.'); return; }
        copyText(lastWheelCopy, '룰렛 결과를 복사했습니다.');
        return;
      }
    });

    window.addEventListener('resize', debounce(function () { drawWheel(); }, 120));
    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  function init() {
    load();
    syncLadderInputs();
    syncWheelInput();
    bindAll();

    // 사다리 첫 화면: 기본 예시 사다리를 바로 보여 줍니다 (경로·결과 포함)
    var p = parseLadderInputs();
    if (p.people.length >= 2 && p.results.length >= 1) {
      var data = buildLadder(p.people, p.results, S.ladder.rows);
      drawLadder(data, true, false);
      renderLadderResult(data, false);
    } else {
      prepareLadder();
    }

    // 룰렛 첫 화면
    setWheelItemsFromInput(true);

    showTab(tabFromUrl(), false);
    drawWheel();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
