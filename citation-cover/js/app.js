/* ==========================================================================
   📚 레포트 참고문헌(APA·MLA·한국어) + 표지 10초 생성기 — 번제로
   100% 브라우저 로컬 처리 · 입력값 서버 전송 없음
   ========================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  var toastTimer = null;
  function toast(msg, isErr) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2400);
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  function copyText(text, okMsg) {
    if (!text) { toast('복사할 내용이 없습니다', true); return; }
    function done(ok) {
      if (ok) toast(okMsg || '클립보드에 복사했습니다');
      else toast('복사에 실패했습니다. 길게 눌러 직접 복사하시기 바랍니다', true);
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    } else {
      done(fallbackCopy(text));
    }
  }

  /* ========================================================================
     1) 참고문헌(인용문) 자동 포맷 엔진
     ======================================================================== */
  var HANGUL = /[\uAC00-\uD7A3]/;
  var TYPES = {
    book: { label: '책', fields: ['authors', 'year', 'title', 'publisher', 'edition', 'url'], required: ['authors', 'year', 'title', 'publisher'] },
    article: { label: '학술논문', fields: ['authors', 'year', 'title', 'journal', 'volume', 'issue', 'pages', 'doi'], required: ['authors', 'year', 'title', 'journal'] },
    web: { label: '웹·뉴스', fields: ['authors', 'date', 'title', 'sitename', 'url', 'accessed'], required: ['title', 'sitename', 'url'] },
    video: { label: '유튜브·영상', fields: ['authors', 'date', 'title', 'url'], required: ['authors', 'title', 'url'] }
  };
  var STYLE_LABEL = { apa: 'APA 7판', mla: 'MLA 9판', ko: '한국어 양식' };
  var FIELD_LABELS = {
    authors: '저자', year: '연도', title: '제목', publisher: '출판사', edition: '판', url: 'URL',
    journal: '학술지명', volume: '권', issue: '호', pages: '페이지', doi: 'DOI',
    date: '발행일', sitename: '웹사이트명', accessed: '검색일'
  };
  function labelFor(type, k) {
    if (type === 'video' && k === 'authors') return '채널명';
    if (type === 'web' && k === 'date') return '발행일';
    return FIELD_LABELS[k] || k;
  }

  var EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];

  function parseYMD(str) {
    if (!str) return null;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(str).trim());
    if (!m) return null;
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (!y || !mo || !d || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: y, m: mo, d: d };
  }
  function apaDate(ymd) { return ymd.y + ', ' + EN_MONTHS[ymd.m - 1] + ' ' + ymd.d; }
  function mlaDate(ymd) { return ymd.d + ' ' + MLA_MONTHS[ymd.m - 1] + ' ' + ymd.y; }
  function koDate(ymd) { return ymd.y + '. ' + ymd.m + '. ' + ymd.d + '.'; }

  function splitAuthorTokens(raw) {
    var s = String(raw || '').trim();
    if (!s) return [];
    if (/[;；\n]/.test(s)) {
      return s.split(/[;；\n]+/).map(function (t) { return t.trim(); }).filter(Boolean);
    }
    if (HANGUL.test(s)) {
      return s.split(/,|\s+(?:and|&|와|과)\s+/).map(function (t) { return t.trim(); }).filter(Boolean);
    }
    var parts = s.split(/\s+(?:and|&)\s+/i).map(function (t) { return t.trim(); }).filter(Boolean);
    var out = [];
    parts.forEach(function (p) {
      var chunks = p.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
      if (chunks.length <= 2) {
        out.push(p);
      } else {
        for (var i = 0; i < chunks.length; i += 2) {
          out.push(chunks[i] + (chunks[i + 1] ? ', ' + chunks[i + 1] : ''));
        }
      }
    });
    return out;
  }

  function parseAuthor(token) {
    var raw = String(token || '').trim();
    if (HANGUL.test(raw)) return { raw: raw, korean: true, family: raw, given: '' };
    var ci = raw.indexOf(',');
    if (ci >= 0) {
      return { raw: raw, korean: false, family: raw.slice(0, ci).trim(), given: raw.slice(ci + 1).trim() };
    }
    var toks = raw.split(/\s+/).filter(Boolean);
    if (toks.length <= 1) return { raw: raw, korean: false, family: toks[0] || raw, given: '' };
    var family = toks.pop();
    return { raw: raw, korean: false, family: family, given: toks.join(' ') };
  }

  function initials(given) {
    return String(given || '').split(/[\s\-]+/).filter(Boolean)
      .map(function (w) { return w.charAt(0).toUpperCase() + '.'; }).join(' ');
  }

  function apaAuthors(a) {
    if (!a.length) return '';
    var allKo = a.every(function (x) { return x.korean; });
    var names = a.map(function (x) {
      if (x.korean) return x.raw;
      return x.family + (x.given ? ', ' + initials(x.given) : '');
    });
    if (names.length === 1) return names[0];
    if (allKo) return names.join(', ');
    if (names.length === 2) return names[0] + ', & ' + names[1];
    return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
  }

  function mlaAuthors(a) {
    if (!a.length) return '';
    if (a.every(function (x) { return x.korean; })) {
      return a.map(function (x) { return x.raw; }).join(', ');
    }
    function inv(x) { return x.korean ? x.raw : (x.family + (x.given ? ', ' + x.given : '')); }
    function nat(x) { return x.korean ? x.raw : ((x.given ? x.given + ' ' : '') + x.family); }
    var first = inv(a[0]);
    if (a.length === 1) return first;
    var rest = a.slice(1).map(nat);
    if (rest.length === 1) return first + ', and ' + rest[0];
    return first + ', ' + rest.slice(0, -1).join(', ') + ', and ' + rest[rest.length - 1];
  }

  function koAuthors(a) {
    if (!a.length) return '';
    if (a.length >= 4) return a[0].raw + ' 외';
    return a.map(function (x) { return x.raw; }).join(', ');
  }

  function normPages(p, dash) {
    return String(p || '').trim().replace(/\s*(?:-|~|–|—)\s*/g, dash);
  }

  function normUrl(v) {
    v = String(v || '').trim().replace(/[.,;]+$/, '');
    if (!v) return '';
    if (/^10\.\d{4,9}\/\S+$/.test(v)) return 'https://doi.org/' + v;
    if (/^doi:\s*/i.test(v)) return 'https://doi.org/' + v.replace(/^doi:\s*/i, '').trim();
    if (/^https?:\/\//i.test(v)) return v;
    if (/^www\./i.test(v)) return 'https://' + v;
    return 'https://' + v;
  }

  function missingRequired(type, f) {
    return TYPES[type].required.filter(function (k) { return !f[k]; });
  }

  /* ---- APA 7판 ---- */
  function buildAPA(type, f) {
    var a = splitAuthorTokens(f.authors).map(parseAuthor);
    if (type === 'book') {
      var auth = apaAuthors(a) || '[저자]';
      var year = f.year || '[연도]';
      var title = f.title || '[제목]';
      var pub = f.publisher || '[출판사]';
      var tp = '*' + title + '*' + (f.edition ? ' (' + f.edition + ')' : '') + (/[?!]$/.test(title) ? '' : '.');
      var s = auth + ' (' + year + '). ' + tp + ' ' + pub + '.';
      if (f.url) s += ' ' + normUrl(f.url);
      return s;
    }
    if (type === 'article') {
      var auth2 = apaAuthors(a) || '[저자]';
      var year2 = f.year || '[연도]';
      var title2 = f.title || '[제목]';
      var journal = f.journal || '[학술지명]';
      var jp = '*' + journal + (f.volume ? ', ' + f.volume : '') + '*' +
        (f.issue ? '(' + f.issue + ')' : '') + (f.pages ? ', ' + normPages(f.pages, '–') : '');
      var s2 = auth2 + ' (' + year2 + '). ' + title2 + (/[?!.]$/.test(title2) ? '' : '.') + ' ' + jp + '.';
      if (f.doi) s2 += ' ' + normUrl(f.doi);
      return s2;
    }
    if (type === 'web') {
      var ymd = parseYMD(f.date);
      var dpart = ymd ? apaDate(ymd) : 'n.d.';
      var title3 = f.title || '[제목]';
      var site = f.sitename || '[사이트명]';
      var url = f.url ? normUrl(f.url) : '[URL]';
      var authW = apaAuthors(a);
      var s3;
      if (authW) {
        s3 = authW + ' (' + dpart + '). *' + title3 + '*';
        if (site && authW.replace(/[.]$/, '') !== site) s3 += '. ' + site + '.';
        else s3 += '.';
        s3 += ' ' + url;
      } else {
        s3 = '*' + title3 + '*. (' + dpart + '). ' + site + '. ' + url;
      }
      return s3;
    }
    // video
    var chan = apaAuthors(a) || '[채널명]';
    var ymdV = parseYMD(f.date);
    var dv = ymdV ? apaDate(ymdV) : 'n.d.';
    var titleV = f.title || '[제목]';
    var urlV = f.url ? normUrl(f.url) : '[URL]';
    return chan + ' (' + dv + '). *' + titleV + '* [Video]. YouTube. ' + urlV;
  }

  /* ---- MLA 9판 ---- */
  function buildMLA(type, f) {
    var a = splitAuthorTokens(f.authors).map(parseAuthor);
    if (type === 'book') {
      var auth = mlaAuthors(a) || '[저자]';
      var title = f.title || '[제목]';
      var pub = f.publisher || '[출판사]';
      var yr = f.year || '[연도]';
      var ed = '';
      if (f.edition) {
        ed = (/판$/.test(f.edition) || /ed\.?$/i.test(f.edition)) ? f.edition.replace(/\.$/, '') : f.edition + ' ed.';
      }
      var mid = ed ? ed + ', ' + pub : pub;
      var s = auth + '. *' + title + '*. ' + mid + ', ' + yr + '.';
      if (f.url) s += ' ' + normUrl(f.url) + '.';
      return s;
    }
    if (type === 'article') {
      var auth2 = mlaAuthors(a) || '[저자]';
      var title2 = (f.title || '[제목]').replace(/[.]+$/, '');
      var journal = f.journal || '[학술지명]';
      var parts = [];
      if (f.volume) parts.push('vol. ' + f.volume);
      if (f.issue) parts.push('no. ' + f.issue);
      parts.push(f.year || '[연도]');
      if (f.pages) {
        var pg = normPages(f.pages, '–');
        parts.push((/[-–—]/.test(pg) ? 'pp. ' : 'p. ') + pg);
      }
      var s2 = auth2 + '. "' + title2 + '." *' + journal + '*, ' + parts.join(', ') + '.';
      if (f.doi) s2 += ' ' + normUrl(f.doi) + '.';
      return s2;
    }
    if (type === 'web') {
      var authW = mlaAuthors(a);
      var title3 = (f.title || '[제목]').replace(/[.]+$/, '');
      var site = f.sitename || '[사이트명]';
      var ymd = parseYMD(f.date);
      var bits = ['*' + site + '*'];
      if (ymd) bits.push(mlaDate(ymd));
      bits.push(f.url ? normUrl(f.url) : '[URL]');
      var s3 = (authW ? authW + '. ' : '') + '"' + title3 + '." ' + bits.join(', ') + '.';
      var acc = parseYMD(f.accessed);
      if (acc) s3 += ' Accessed ' + mlaDate(acc) + '.';
      return s3;
    }
    // video
    var chan = mlaAuthors(a);
    var titleV = (f.title || '[제목]').replace(/[.]+$/, '');
    var ymdV = parseYMD(f.date);
    var bitsV = ['*YouTube*'];
    if (ymdV) bitsV.push(mlaDate(ymdV));
    bitsV.push(f.url ? normUrl(f.url) : '[URL]');
    return (chan ? chan + '. ' : '') + '"' + titleV + '." ' + bitsV.join(', ') + '.';
  }

  /* ---- 한국어(국내 학회) ---- */
  function buildKO(type, f) {
    var a = splitAuthorTokens(f.authors).map(parseAuthor);
    var accYmd = parseYMD(f.accessed);
    if (type === 'book') {
      var auth = koAuthors(a) || '[저자]';
      var year = f.year || '[연도]';
      var title = f.title || '[제목]';
      var pub = f.publisher || '[출판사]';
      var s = auth + '(' + year + '). *' + title + '*' + (f.edition ? ' (' + f.edition + ')' : '') + '. ' + pub + '.';
      if (f.url) s += ' ' + normUrl(f.url);
      return s;
    }
    if (type === 'article') {
      var auth2 = koAuthors(a) || '[저자]';
      var year2 = f.year || '[연도]';
      var title2 = f.title || '[제목]';
      var journal = f.journal || '[학술지명]';
      var j = '*' + journal + '*' + (f.volume ? ', ' + f.volume : '') +
        (f.issue ? '(' + f.issue + ')' : '') + (f.pages ? ', ' + normPages(f.pages, '-') : '');
      var s2 = auth2 + '(' + year2 + '). ' + title2 + (/[.?!]$/.test(title2) ? ' ' : '. ') + j + '.';
      if (f.doi) s2 += ' ' + normUrl(f.doi);
      return s2;
    }
    if (type === 'web') {
      var ymd = parseYMD(f.date);
      var dk = ymd ? koDate(ymd) : '연도';
      var site = f.sitename || '[사이트명]';
      var title3 = f.title || '[제목]';
      var url = f.url ? normUrl(f.url) : '[URL]';
      var authW = koAuthors(a);
      var s3 = authW
        ? authW + '(' + dk + '). ' + title3 + '. ' + site + '. ' + url
        : site + '(' + dk + '). ' + title3 + '. ' + url;
      if (accYmd) s3 += ' (검색일: ' + koDate(accYmd) + ')';
      return s3;
    }
    // video
    var chan = koAuthors(a) || '[채널명]';
    var ymdV = parseYMD(f.date);
    var dkV = ymdV ? koDate(ymdV) : '연도';
    var titleV = f.title || '[제목]';
    var urlV = f.url ? normUrl(f.url) : '[URL]';
    return chan + '(' + dkV + '). ' + titleV + ' [유튜브 영상]. ' + urlV;
  }

  function buildForStyle(type, f, style) {
    if (style === 'mla') return buildMLA(type, f);
    if (style === 'ko') return buildKO(type, f);
    return buildAPA(type, f);
  }
  function renderCite(text) {
    var out = esc(text).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\*/g, '');
    return out;
  }
  function plainCite(text) { return String(text).replace(/\*/g, ''); }

  /* ========================================================================
     2) 상태 · UI
     ======================================================================== */
  var LS_KEY = 'bunzero_refs_v1';
  var state = {
    type: 'book',
    list: [],
    sort: 'author',
    listStyle: 'apa',
    coverStyle: 'univ',
    coverColor: 'navy'
  };

  function readFields(type) {
    var f = {};
    TYPES[type].fields.forEach(function (k) {
      var el = $(type + '-' + k);
      f[k] = el ? String(el.value || '').trim() : '';
    });
    return f;
  }

  function setType(type) {
    if (!TYPES[type]) type = 'book';
    state.type = type;
    Array.prototype.forEach.call(document.querySelectorAll('.type-btn'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-type') === type ? 'true' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.type-fields'), function (g) {
      g.hidden = g.getAttribute('data-type') !== type;
    });
    hideWarn();
    updateCite();
  }

  function updateCite() {
    var type = state.type;
    var f = readFields(type);
    var any = TYPES[type].fields.some(function (k) { return !!f[k]; });
    var miss = missingRequired(type, f);
    ['apa', 'mla', 'ko'].forEach(function (style) {
      var el = $('cite-' + style);
      var missEl = $('miss-' + style);
      if (!el) return;
      if (!any) {
        el.classList.add('is-empty');
        el.textContent = '자료 정보를 입력하면 ' + STYLE_LABEL[style] + ' 형식이 여기에 만들어집니다.';
        if (missEl) missEl.textContent = '';
      } else {
        el.classList.remove('is-empty');
        el.innerHTML = renderCite(buildForStyle(type, f, style));
        if (missEl) {
          missEl.textContent = miss.length
            ? '빠진 항목: ' + miss.map(function (k) { return labelFor(type, k); }).join(', ')
            : '';
        }
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll('.style-card'), function (c) {
      c.classList.toggle('is-ready', any && miss.length === 0);
    });
  }

  function showWarn(msg) {
    var w = $('cite-warn');
    if (!w) return;
    w.textContent = msg;
    w.hidden = false;
  }
  function hideWarn() {
    var w = $('cite-warn');
    if (w) { w.hidden = true; w.textContent = ''; }
    Array.prototype.forEach.call(document.querySelectorAll('.type-fields input'), function (i) {
      i.classList.remove('invalid');
    });
  }

  function saveList() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state.list)); } catch (e) { /* 저장 실패해도 화면은 동작 */ }
  }
  function loadList() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        state.list = arr.filter(function (x) { return x && x.type && TYPES[x.type] && x.f && typeof x.f === 'object'; });
      }
    } catch (e) { state.list = []; }
  }

  function addCurrent() {
    var type = state.type;
    var f = readFields(type);
    var miss = missingRequired(type, f);
    if (miss.length) {
      miss.forEach(function (k) {
        var el = $(type + '-' + k);
        if (el) el.classList.add('invalid');
      });
      showWarn('필수 항목을 채워 주시기 바랍니다: ' + miss.map(function (k) { return labelFor(type, k); }).join(', '));
      var first = $(type + '-' + miss[0]);
      if (first) first.focus();
      return;
    }
    hideWarn();
    state.list.push({ id: 'r' + Date.now() + Math.random().toString(36).slice(2, 7), type: type, f: f });
    saveList();
    renderList();
    toast('참고문헌 목록에 추가했습니다 (' + state.list.length + '개)');
  }

  function sortKey(item) {
    var a = splitAuthorTokens(item.f.authors).map(parseAuthor);
    if (a.length) return a[0].korean ? a[0].raw : a[0].family;
    return item.f.title || '';
  }
  function yearVal(item) {
    var raw = item.f.year || (item.f.date ? String(item.f.date).slice(0, 4) : '');
    var y = parseInt(raw, 10);
    return isNaN(y) ? 9999 : y;
  }
  function sortedList() {
    var arr = state.list.slice();
    if (state.sort === 'added') return arr;
    if (state.sort === 'year') {
      return arr.sort(function (x, y) { return yearVal(x) - yearVal(y); });
    }
    return arr.sort(function (x, y) {
      var kx = sortKey(x), ky = sortKey(y);
      var c = kx.localeCompare(ky, 'ko', { sensitivity: 'base' });
      if (c !== 0) return c;
      return yearVal(x) - yearVal(y);
    });
  }

  function renderList() {
    var listEl = $('ref-list');
    if (!listEl) return;
    var items = sortedList();
    var style = state.listStyle;
    listEl.innerHTML = '';
    items.forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'ref-item';
      var body = document.createElement('span');
      body.className = 'ref-body';
      body.innerHTML = '<span class="ref-type">' + esc(TYPES[item.type].label) + '</span>' +
        renderCite(buildForStyle(item.type, item.f, style));
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'ref-del';
      del.setAttribute('data-del', item.id);
      del.setAttribute('aria-label', '이 참고문헌 삭제');
      del.textContent = '×';
      li.appendChild(body);
      li.appendChild(del);
      listEl.appendChild(li);
    });
    var n = state.list.length;
    $('ref-count').textContent = n + '개';
    $('ref-empty').hidden = n > 0;
    $('copy-all').disabled = n === 0;
    $('clear-all').disabled = n === 0;
  }

  function listAsText() {
    return sortedList().map(function (item) {
      return plainCite(buildForStyle(item.type, item.f, state.listStyle));
    }).join('\n');
  }

  /* ---- 인용 예시 ---- */
  var CITE_EXAMPLES = {
    book: { authors: '홍길동, 김철수', year: '2023', edition: '2판', title: '인지심리학의 이해', publisher: '학지사', url: '' },
    article: { authors: '박지수', year: '2024', title: '청소년의 스마트폰 사용과 우울감의 관계', journal: '한국심리학회지: 일반', volume: '39', issue: '2', pages: '123-145', doi: '' },
    web: { authors: '김민재', date: '2026-12-10', accessed: '', title: '2026년 대학생 학자금 지원 확대', sitename: '한국일보', url: 'https://www.korea.kr/' },
    video: { authors: 'EBSDocumentary', date: '2024-05-03', title: '다큐프라임 - 인간의 조건', url: 'https://www.youtube.com/' }
  };

  function fillCiteExample() {
    var type = state.type;
    var ex = CITE_EXAMPLES[type];
    TYPES[type].fields.forEach(function (k) {
      var el = $(type + '-' + k);
      if (el) el.value = ex[k] || '';
    });
    if (type === 'web' && !$('web-accessed').value) $('web-accessed').value = todayISO();
    hideWarn();
    updateCite();
    toast('예시를 채웠습니다 — 숫자와 이름을 내 자료로 바꿔 보시기 바랍니다');
  }

  function clearCiteFields() {
    TYPES[state.type].fields.forEach(function (k) {
      var el = $(state.type + '-' + k);
      if (el) el.value = '';
    });
    hideWarn();
    updateCite();
  }

  /* ========================================================================
     3) 레포트 표지 캔버스 렌더러 (A4 · 2480 × 3508px · 300dpi)
     ======================================================================== */
  var COVER_W = 2480, COVER_H = 3508;
  var COVER_PALETTE = {
    navy: { main: '#1e3a5f', accent: '#3b6ea5', soft: '#e9eff6' },
    bordeaux: { main: '#7f1d3a', accent: '#a83a5c', soft: '#f7e9ee' },
    forest: { main: '#14532d', accent: '#2f7d4f', soft: '#e7f2eb' },
    charcoal: { main: '#1f2937', accent: '#4b5563', soft: '#eef0f3' },
    gold: { main: '#7a5c12', accent: '#a98a2e', soft: '#f6f0de' }
  };
  var SANS_STACK = '"Pretendard","Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic","NanumGothic",sans-serif';
  var SERIF_STACK = '"Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR","AppleMyungjo","Batang",serif';
  var INK = '#17150f';
  var INK2 = '#4a4438';
  var MUTED = '#7c7466';

  function setFont(ctx, weight, size, serif) {
    ctx.font = weight + ' ' + size + 'px ' + (serif ? SERIF_STACK : SANS_STACK);
  }

  function wrapLines(ctx, text, maxW) {
    var lines = [];
    String(text).split('\n').forEach(function (par) {
      var t = par.replace(/\s+/g, ' ').trim();
      if (!t) return;
      var line = '';
      var chars = Array.from(t);
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        var test = line + ch;
        if (ctx.measureText(test).width > maxW && line) {
          var sp = line.lastIndexOf(' ');
          if (sp > 0 && ch !== ' ' && (line.length - sp) < 18) {
            lines.push(line.slice(0, sp).trim());
            line = line.slice(sp + 1) + ch;
          } else {
            lines.push(line);
            line = ch === ' ' ? '' : ch;
          }
        } else {
          line = test;
        }
      }
      if (line.trim()) lines.push(line.trim());
    });
    return lines;
  }

  function fitSize(ctx, text, weight, size, maxW, serif, minSize) {
    var s = size;
    var min = minSize || 24;
    while (s > min) {
      setFont(ctx, weight, s, serif);
      if (ctx.measureText(text).width <= maxW) break;
      s -= 2;
    }
    setFont(ctx, weight, s, serif);
    return s;
  }

  function drawDiamond(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function spacedText(ctx, text, x, y, gap) {
    var cx = x;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      ctx.fillText(ch, cx, y);
      cx += ctx.measureText(ch).width + gap;
    }
    return cx - gap;
  }

  function coverData() {
    return {
      school: $('cv-school').value.trim(),
      dept: $('cv-dept').value.trim(),
      course: $('cv-course').value.trim(),
      prof: $('cv-prof').value.trim(),
      title: $('cv-title').value.trim(),
      subtitle: $('cv-subtitle').value.trim(),
      sid: $('cv-student-id').value.trim(),
      name: $('cv-name').value.trim(),
      date: $('cv-date').value
    };
  }

  function fmtKoDate(v) {
    var ymd = parseYMD(v);
    if (!ymd) return '';
    return ymd.y + '년 ' + ymd.m + '월 ' + ymd.d + '일';
  }
  function fmtDotDate(v) {
    var ymd = parseYMD(v);
    if (!ymd) return '';
    return ymd.y + '. ' + pad2(ymd.m) + '. ' + pad2(ymd.d) + '.';
  }

  function coverVals() {
    var d = coverData();
    var prof = d.prof ? (/교수/.test(d.prof) ? d.prof : d.prof + ' 교수님') : '○○○ 교수님';
    return {
      school: d.school || '○○대학교',
      dept: d.dept || '○○학과',
      course: d.course || '과목명을 입력하시기 바랍니다',
      prof: prof,
      title: d.title || '레포트 제목을 입력하시기 바랍니다',
      subtitle: d.subtitle || '',
      sid: d.sid || '202600000',
      name: d.name || '홍길동',
      dateKo: fmtKoDate(d.date) || fmtKoDate(todayISO()),
      dateDot: fmtDotDate(d.date) || fmtDotDate(todayISO())
    };
  }

  /* ---- 템플릿 1: 🎓 대학교명 (중앙 정렬 · 명조 · 정보박스) ---- */
  function drawUniv(ctx, v, pal) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, COVER_W, COVER_H);

    // 상단 포인트 바
    ctx.fillStyle = pal.main;
    ctx.fillRect(0, 0, COVER_W, 24);

    // 학교명
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.main;
    var schSize = fitSize(ctx, v.school, 700, 92, 1860, true, 44);
    ctx.fillText(v.school, COVER_W / 2, 322);

    // 학과
    setFont(ctx, 500, 48, true);
    ctx.fillStyle = INK2;
    var deptSize = fitSize(ctx, v.dept, 500, 48, 1600, true, 30);
    ctx.fillText(v.dept, COVER_W / 2, 322 - schSize * 0.28 + deptSize + 46);

    // 장식선 (이중선)
    var ruleY = 470;
    ctx.fillStyle = pal.main;
    ctx.fillRect(COVER_W / 2 - 250, ruleY, 500, 6);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(COVER_W / 2 - 70, ruleY + 18, 140, 2);

    // 제목 블록
    var centerY = 1340;
    var titleSize = 118;
    var tLines;
    for (; titleSize >= 76; titleSize -= 10) {
      setFont(ctx, 700, titleSize, true);
      tLines = wrapLines(ctx, v.title, 1900);
      if (tLines.length <= 3) break;
    }
    setFont(ctx, 700, titleSize, true);
    tLines = wrapLines(ctx, v.title, 1900);
    var tLH = Math.round(titleSize * 1.36);

    var sSize = 60;
    var sLines = [];
    if (v.subtitle) {
      for (; sSize >= 40; sSize -= 6) {
        setFont(ctx, 500, sSize, true);
        sLines = wrapLines(ctx, v.subtitle, 1700);
        if (sLines.length <= 2) break;
      }
      setFont(ctx, 500, sSize, true);
      sLines = wrapLines(ctx, v.subtitle, 1700);
    }
    var sLH = Math.round(sSize * 1.4);
    var totalH = tLines.length * tLH + (sLines.length ? 76 + sLines.length * sLH : 0);
    var top = centerY - totalH / 2;

    ctx.fillStyle = INK;
    setFont(ctx, 700, titleSize, true);
    ctx.textAlign = 'center';
    var ty = top + titleSize * 0.86;
    tLines.forEach(function (ln) { ctx.fillText(ln, COVER_W / 2, ty); ty += tLH; });

    if (sLines.length) {
      var ornY = ty - tLH + titleSize * 0.86 - 30 + 44;
      // 제목 아래 짧은 장식선
      ctx.fillStyle = pal.accent;
      ctx.fillRect(COVER_W / 2 - 46, ornY, 92, 4);
      ctx.fillStyle = INK2;
      setFont(ctx, 500, sSize, true);
      var sy = ornY + 34 + sSize * 0.82;
      sLines.forEach(function (ln) { ctx.fillText(ln, COVER_W / 2, sy); sy += sLH; });
    }

    // 정보 박스
    var rows = [
      ['과목명', v.course],
      ['담당 교수', v.prof],
      ['학번', v.sid],
      ['이름', v.name],
      ['제출일', v.dateKo]
    ];
    var bx = 500, bw = COVER_W - 1000, rowH = 112, padY = 42;
    var bh = rows.length * rowH + padY * 2;
    var by = 2470;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = 4;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = pal.main;
    ctx.fillRect(bx, by, bw, 14);

    var labelX = bx + bw / 2 - 30;
    var valX = bx + bw / 2 + 30;
    rows.forEach(function (r, i) {
      var rowTop = by + padY + i * rowH;
      if (i > 0) {
        ctx.strokeStyle = '#ebe5d8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx + 44, rowTop);
        ctx.lineTo(bx + bw - 44, rowTop);
        ctx.stroke();
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.main;
      setFont(ctx, 800, 46, false);
      ctx.fillText(r[0], labelX, rowTop + rowH / 2 + 17);
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      setFont(ctx, 600, 50, false);
      var vs = fitSize(ctx, r[1], 600, 50, bw / 2 - 60, false, 30);
      ctx.fillText(r[1], valX, rowTop + rowH / 2 + (vs * 0.34));
    });
  }

  /* ---- 템플릿 2: ✨ 심플 모던 (왼쪽 정렬 · 컬러 포인트) ---- */
  function drawModern(ctx, v, pal) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, COVER_W, COVER_H);

    // 왼쪽 컬러 바
    ctx.fillStyle = pal.main;
    ctx.fillRect(0, 0, 92, COVER_H);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(92, 0, 16, COVER_H);

    var LX = 310, RX = COVER_W - 300;

    // 상단: 학교명 · 학과 (왼쪽), 날짜 (오른쪽)
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    var schS = fitSize(ctx, v.school, 800, 56, 1200, false, 34);
    ctx.fillText(v.school, LX, 330);
    ctx.fillStyle = MUTED;
    var deptS = fitSize(ctx, v.dept, 600, 42, 1200, false, 30);
    ctx.fillText(v.dept, LX, 330 + deptS + 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.accent;
    setFont(ctx, 700, 42, false);
    ctx.fillText(v.dateDot, RX, 330);

    // 구분선
    ctx.fillStyle = '#ddd6c7';
    ctx.fillRect(LX, 470, RX - LX, 2);

    // REPORT 태그
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    setFont(ctx, 800, 34, false);
    var tagEnd = spacedText(ctx, 'REPORT', LX, 620, 10);
    ctx.fillStyle = '#ddd6c7';
    ctx.fillRect(tagEnd + 34, 606, RX - (tagEnd + 34), 2);

    // 제목
    var tSize = 150;
    var tLines;
    for (; tSize >= 88; tSize -= 12) {
      setFont(ctx, 800, tSize, false);
      tLines = wrapLines(ctx, v.title, RX - LX);
      if (tLines.length <= 3) break;
    }
    setFont(ctx, 800, tSize, false);
    tLines = wrapLines(ctx, v.title, RX - LX);
    var tLH = Math.round(tSize * 1.2);

    // 포인트 바
    ctx.fillStyle = pal.accent;
    ctx.fillRect(LX, 760, 150, 14);

    var ty = 760 + 60 + tSize * 0.9;
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    tLines.forEach(function (ln) { ctx.fillText(ln, LX, ty); ty += tLH; });
    var afterTitle = ty - tLH + tSize * 0.24;

    // 부제목
    if (v.subtitle) {
      var sSize = 64;
      var sLines;
      for (; sSize >= 42; sSize -= 6) {
        setFont(ctx, 500, sSize, false);
        sLines = wrapLines(ctx, v.subtitle, RX - LX - 60);
        if (sLines.length <= 2) break;
      }
      setFont(ctx, 500, sSize, false);
      sLines = wrapLines(ctx, v.subtitle, RX - LX - 60);
      var sy = afterTitle + 120;
      ctx.fillStyle = pal.accent;
      ctx.fillRect(LX, sy - sSize * 0.86, 6, sLines.length * Math.round(sSize * 1.42) - 10);
      ctx.fillStyle = INK2;
      sLines.forEach(function (ln) { ctx.fillText(ln, LX + 30, sy); sy += Math.round(sSize * 1.42); });
    }

    // 하단 정보 (2열 그리드)
    ctx.fillStyle = '#ddd6c7';
    ctx.fillRect(LX, 2640, RX - LX, 2);

    var cells = [
      ['과목명', v.course], ['담당 교수', v.prof],
      ['학과', v.dept], ['학번', v.sid],
      ['이름', v.name], ['제출일', v.dateDot]
    ];
    var colX = [LX, LX + 980];
    var rowY = [2740, 2920, 3100];
    cells.forEach(function (c, i) {
      var cx = colX[i % 2];
      var cy = rowY[Math.floor(i / 2)];
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.accent;
      setFont(ctx, 800, 30, false);
      var endX = spacedText(ctx, c[0], cx, cy, 2);
      ctx.fillStyle = INK;
      var fSize = fitSize(ctx, c[1], 700, 52, 880, false, 30);
      ctx.fillText(c[1], cx, cy + 62);
    });
  }

  /* ---- 템플릿 3: 🏛️ 클래식 (이중 테두리 · 명조 · 중앙 정렬) ---- */
  function drawClassic(ctx, v, pal) {
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, COVER_W, COVER_H);

    // 이중 테두리
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = 8;
    ctx.strokeRect(110, 110, COVER_W - 220, COVER_H - 220);
    ctx.lineWidth = 2;
    ctx.strokeRect(158, 158, COVER_W - 316, COVER_H - 316);

    // 모서리 장식
    [[158, 158], [COVER_W - 158, 158], [158, COVER_H - 158], [COVER_W - 158, COVER_H - 158]].forEach(function (p) {
      drawDiamond(ctx, p[0], p[1], 15, pal.main);
    });

    // 상단 장식
    var cx = COVER_W / 2;
    ctx.fillStyle = pal.accent;
    ctx.fillRect(cx - 300, 330, 230, 2);
    ctx.fillRect(cx + 70, 330, 230, 2);
    drawDiamond(ctx, cx, 331, 16, pal.main);

    // 학교명 · 학과
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.main;
    var schS = fitSize(ctx, v.school, 700, 84, 1700, true, 42);
    ctx.fillText(v.school, cx, 520);
    ctx.fillStyle = INK2;
    setFont(ctx, 500, 44, true);
    ctx.fillText(v.dept, cx, 520 + 70);

    // 제목 블록
    var centerY = 1340;
    var tSize = 124;
    var tLines;
    for (; tSize >= 78; tSize -= 10) {
      setFont(ctx, 700, tSize, true);
      tLines = wrapLines(ctx, v.title, 1800);
      if (tLines.length <= 3) break;
    }
    setFont(ctx, 700, tSize, true);
    tLines = wrapLines(ctx, v.title, 1800);
    var tLH = Math.round(tSize * 1.38);

    var sSize = 58;
    var sLines = [];
    if (v.subtitle) {
      for (; sSize >= 40; sSize -= 6) {
        setFont(ctx, 500, sSize, true);
        sLines = wrapLines(ctx, v.subtitle, 1650);
        if (sLines.length <= 2) break;
      }
      setFont(ctx, 500, sSize, true);
      sLines = wrapLines(ctx, v.subtitle, 1650);
    }
    var sLH = Math.round(sSize * 1.42);
    var totalH = tLines.length * tLH + (sLines.length ? 92 + sLines.length * sLH : 0);
    var top = centerY - totalH / 2;

    ctx.fillStyle = INK;
    setFont(ctx, 700, tSize, true);
    ctx.textAlign = 'center';
    var ty = top + tSize * 0.86;
    tLines.forEach(function (ln) { ctx.fillText(ln, cx, ty); ty += tLH; });

    if (sLines.length) {
      var ornY = ty - tLH + tSize * 0.24 + 40;
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 190, ornY, 150, 2);
      ctx.fillRect(cx + 40, ornY, 150, 2);
      drawDiamond(ctx, cx, ornY + 1, 11, pal.main);
      ctx.fillStyle = INK2;
      setFont(ctx, 500, sSize, true);
      var sy = ornY + 44 + sSize * 0.9;
      var mid = Math.ceil(sLines.length / 2) - 1;
      sLines.forEach(function (ln) { ctx.fillText(ln, cx, sy); sy += sLH; });
    }

    // 하단 정보 (중앙 정렬표)
    var rows = [
      ['학과', v.dept],
      ['과목명', v.course],
      ['담당 교수', v.prof],
      ['학번', v.sid],
      ['이름', v.name],
      ['제출일', v.dateKo]
    ];
    var rowH = 106;
    var ry0 = 2500;
    rows.forEach(function (r, i) {
      var baseY = ry0 + i * rowH + 56;
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.main;
      setFont(ctx, 700, 46, true);
      ctx.fillText(r[0], cx - 40, baseY);
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      fitSize(ctx, r[1], 500, 50, 1080, true, 30);
      ctx.fillText(r[1], cx + 6, baseY);
    });

    // 하단 장식
    drawDiamond(ctx, cx, COVER_H - 252, 12, pal.accent);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(cx - 220, COVER_H - 253, 180, 2);
    ctx.fillRect(cx + 40, COVER_H - 253, 180, 2);
  }

  var coverRaf = null;
  function scheduleCover() {
    if (coverRaf) return;
    coverRaf = window.requestAnimationFrame(function () { coverRaf = null; drawCover(); });
  }

  function drawCover() {
    var canvas = $('cover-canvas');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var pal = COVER_PALETTE[state.coverColor] || COVER_PALETTE.navy;
    var v = coverVals();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, COVER_W, COVER_H);
    ctx.textBaseline = 'alphabetic';
    if (state.coverStyle === 'modern') drawModern(ctx, v, pal);
    else if (state.coverStyle === 'classic') drawClassic(ctx, v, pal);
    else drawUniv(ctx, v, pal);
  }

  function coverFileName(ext) {
    var d = coverData();
    var base = (d.title || '레포트표지').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || '레포트표지';
    var ymd = parseYMD(d.date) || parseYMD(todayISO());
    var ds = ymd ? (ymd.y + '-' + pad2(ymd.m) + '-' + pad2(ymd.d)) : '';
    return '레포트표지_' + base + (ds ? '_' + ds : '') + '.' + ext;
  }

  function downloadCoverPng() {
    drawCover();
    var canvas = $('cover-canvas');
    var name = coverFileName('png');
    function saveBlob(blob) {
      if (!blob) { toast('PNG를 만들지 못했습니다. 다시 시도하시기 바랍니다', true); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      toast('고화질 PNG(2480×3508px · 300dpi)로 저장했습니다');
      if (window.gcEvent) { try { window.gcEvent('cover_png_saved', '표지 PNG 저장'); } catch (e) {} }
    }
    if (canvas.toBlob) {
      canvas.toBlob(saveBlob, 'image/png');
    } else {
      var a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('고화질 PNG로 저장했습니다');
    }
  }

  function printCover() {
    drawCover();
    var canvas = $('cover-canvas');
    var img = $('print-img');
    img.src = canvas.toDataURL('image/png');
    var go = function () {
      setTimeout(function () {
        try { window.print(); } catch (e) { toast('인쇄 창을 열 수 없습니다. PNG 저장을 이용하시기 바랍니다', true); }
      }, 80);
    };
    if (img.decode) img.decode().then(go, go);
    else setTimeout(go, 140);
  }

  var COVER_EXAMPLE = {
    'cv-school': '번제로대학교',
    'cv-dept': '경영학과',
    'cv-course': '마케팅 원론',
    'cv-prof': '김철수',
    'cv-title': '온라인 소비자의 구매 결정 요인에 관한 연구',
    'cv-subtitle': '20대 대학생 설문조사를 중심으로',
    'cv-student-id': '202612345',
    'cv-name': '홍길동'
  };
  function fillCoverExample() {
    Object.keys(COVER_EXAMPLE).forEach(function (id) {
      var el = $(id);
      if (el) el.value = COVER_EXAMPLE[id];
    });
    $('cv-date').value = todayISO();
    drawCover();
    toast('예시 표지를 채웠습니다 — 내 정보로 바꿔 보시기 바랍니다');
  }
  function clearCover() {
    Object.keys(COVER_EXAMPLE).forEach(function (id) {
      var el = $(id);
      if (el) el.value = '';
    });
    $('cv-date').value = todayISO();
    drawCover();
  }

  /* ========================================================================
     4) 모드 전환 · 초기화 · 이벤트 연결
     ======================================================================== */
  function setMode(mode, syncHash) {
    var isCover = mode === 'cover';
    $('panel-citation').hidden = isCover;
    $('panel-cover').hidden = !isCover;
    $('mode-btn-citation').setAttribute('aria-pressed', isCover ? 'false' : 'true');
    $('mode-btn-cover').setAttribute('aria-pressed', isCover ? 'true' : 'false');
    if (isCover) drawCover(); else updateCite();
    if (syncHash !== false && window.history && history.replaceState) {
      try {
        var url = location.pathname + location.search + (isCover ? '#cover' : '#citation');
        history.replaceState(null, '', url);
      } catch (e) { /* ignore */ }
    }
  }

  function init() {
    // 날짜 기본값: 오늘
    if ($('web-accessed') && !$('web-accessed').value) $('web-accessed').value = todayISO();
    if ($('cv-date') && !$('cv-date').value) $('cv-date').value = todayISO();

    // 모드 탭
    Array.prototype.forEach.call(document.querySelectorAll('.mode-tab'), function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    // 자료 유형
    Array.prototype.forEach.call(document.querySelectorAll('.type-btn'), function (b) {
      b.addEventListener('click', function () { setType(b.getAttribute('data-type')); });
    });

    // 인용 입력 → 실시간
    Array.prototype.forEach.call(document.querySelectorAll('.type-fields input'), function (inp) {
      inp.addEventListener('input', function () {
        inp.classList.remove('invalid');
        updateCite();
      });
      inp.addEventListener('change', updateCite);
    });

    // 예시 / 비우기
    $('cite-example-btn').addEventListener('click', fillCiteExample);
    $('cite-clear-btn').addEventListener('click', clearCiteFields);

    // 양식별 복사
    Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (b) {
      b.addEventListener('click', function () {
        var style = b.getAttribute('data-copy');
        var el = $('cite-' + style);
        if (!el || el.classList.contains('is-empty')) {
          toast('먼저 자료 정보를 입력하시기 바랍니다', true);
          return;
        }
        var f = readFields(state.type);
        copyText(plainCite(buildForStyle(state.type, f, style)), STYLE_LABEL[style] + ' 참고문헌을 복사했습니다');
      });
    });

    // 목록에 추가
    $('add-btn').addEventListener('click', addCurrent);

    // 정렬 · 목록 양식
    $('sort-mode').addEventListener('change', function () {
      state.sort = this.value;
      renderList();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-lstyle]'), function (b) {
      b.addEventListener('click', function () {
        state.listStyle = b.getAttribute('data-lstyle');
        Array.prototype.forEach.call(document.querySelectorAll('[data-lstyle]'), function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        renderList();
      });
    });

    // 목록 삭제(위임)
    $('ref-list').addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-del]') : null;
      if (!btn) return;
      var id = btn.getAttribute('data-del');
      state.list = state.list.filter(function (x) { return x.id !== id; });
      saveList();
      renderList();
      toast('삭제했습니다');
    });

    $('copy-all').addEventListener('click', function () {
      if (!state.list.length) { toast('복사할 참고문헌이 없습니다', true); return; }
      copyText(listAsText(), STYLE_LABEL[state.listStyle] + ' 목록 ' + state.list.length + '개를 복사했습니다');
    });
    $('clear-all').addEventListener('click', function () {
      if (!state.list.length) return;
      if (window.confirm('모아둔 참고문헌 ' + state.list.length + '개를 모두 지우겠습니까?')) {
        state.list = [];
        saveList();
        renderList();
        toast('목록을 비웠습니다');
      }
    });

    // 표지 스타일 · 색상
    Array.prototype.forEach.call(document.querySelectorAll('.style-btn'), function (b) {
      b.addEventListener('click', function () {
        state.coverStyle = b.getAttribute('data-cstyle');
        Array.prototype.forEach.call(document.querySelectorAll('.style-btn'), function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        drawCover();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.swatch'), function (b) {
      b.addEventListener('click', function () {
        state.coverColor = b.getAttribute('data-color');
        Array.prototype.forEach.call(document.querySelectorAll('.swatch'), function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        drawCover();
      });
    });

    // 표지 입력 → 실시간 미리보기
    ['cv-school', 'cv-dept', 'cv-course', 'cv-prof', 'cv-title', 'cv-subtitle', 'cv-student-id', 'cv-name', 'cv-date'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', scheduleCover);
      el.addEventListener('change', scheduleCover);
    });

    $('cover-example-btn').addEventListener('click', fillCoverExample);
    $('cover-clear-btn').addEventListener('click', clearCover);
    $('cover-print-btn').addEventListener('click', printCover);
    $('cover-png-btn').addEventListener('click', downloadCoverPng);

    // 저장된 목록 불러오기
    loadList();
    renderList();
    updateCite();

    // 첫 렌더링 (모드 해시 반영)
    var startMode = (location.hash || '').toLowerCase().indexOf('cover') >= 0 ? 'cover' : 'citation';
    setMode(startMode, false);
    drawCover();
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { drawCover(); });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
