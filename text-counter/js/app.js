/* 📝 자소서·레포트 글자수·바이트 세기 — 번제로 (번거로움 ZERO)
 * 100% 브라우저 로컬 처리: 입력한 글은 서버로 전송하지 않고 localStorage에만 임시 저장합니다.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var ta = $('text');
  var STORE_KEY = 'bnz_textcounter_v1';
  var encoder = new TextEncoder();

  var state = { target: 0, basis: 'with' };
  var current = null;
  var lastOver = false;
  var saveTimer = null;
  var toastTimer = null;
  var toastUndo = null;
  var clearArmed = false;
  var clearArmTimer = null;

  /* ---------------- 계산 ---------------- */
  function compute(text) {
    var cps = Array.from(text);
    var withSpace = cps.length;
    var withoutSpace = 0;
    var byte2 = 0;
    for (var i = 0; i < cps.length; i++) {
      var ch = cps[i];
      var cp = ch.codePointAt(0);
      if (!/\s/.test(ch)) withoutSpace++;
      if (ch === '\n') byte2 += 2;          // 한글 기준 엔터(줄바꿈) 2바이트
      else if (cp <= 0x7f) byte2 += 1;      // 영문·숫자·공백·기호
      else byte2 += 2;                       // 한글·한자·기타 비ASCII
    }
    var utf8 = encoder.encode(text).length;
    var trimmed = text.trim();
    var words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
    var lines = text === '' ? 0 : text.split('\n').length;
    var manuscript = withoutSpace === 0 ? 0 : Math.ceil(withoutSpace / 200);
    return {
      withSpace: withSpace,
      withoutSpace: withoutSpace,
      byte2: byte2,
      utf8: utf8,
      words: words,
      lines: lines,
      manuscript: manuscript
    };
  }

  function fmt(n) { return Number(n).toLocaleString('ko-KR'); }

  function fmtDur(sec) {
    sec = Math.round(sec);
    if (sec <= 0) return '0초';
    if (sec < 60) return sec + '초';
    var m = Math.floor(sec / 60), s = sec % 60;
    return s ? m + '분 ' + s + '초' : m + '분';
  }

  function speakRange(withoutSpace) {
    if (!withoutSpace) return '0초';
    var fast = Math.max(1, withoutSpace / 350 * 60); // 350자/분
    var slow = Math.max(1, withoutSpace / 300 * 60); // 300자/분
    var a = fmtDur(fast), b = fmtDur(slow);
    return a === b ? '약 ' + a : '약 ' + a + ' ~ ' + b;
  }

  function readTime(withoutSpace) {
    if (!withoutSpace) return '약 0초';
    return '약 ' + fmtDur(Math.max(1, withoutSpace / 500 * 60));
  }

  function setText(id, v) {
    var el = $(id);
    if (el && el.textContent !== v) el.textContent = v;
  }

  function basisValue(m, basis) {
    if (basis === 'without') return m.withoutSpace;
    if (basis === 'byte2') return m.byte2;
    return m.withSpace;
  }

  /* ---------------- 렌더 ---------------- */
  function render() {
    var m = compute(ta.value);
    current = m;

    setText('cnt-with', fmt(m.withSpace));
    setText('cnt-without', fmt(m.withoutSpace));
    setText('cnt-byte2', fmt(m.byte2));
    setText('cnt-utf8', fmt(m.utf8));

    setText('st-words', fmt(m.words) + '개');
    setText('st-lines', fmt(m.lines) + '줄');
    setText('st-manuscript', fmt(m.manuscript) + '매');
    setText('st-read', readTime(m.withoutSpace));
    setText('st-speak', speakRange(m.withoutSpace));

    renderTarget(m);
  }

  function renderTarget(m) {
    var panel = $('target-panel');
    var target = state.target;
    var used = basisValue(m, state.basis);
    var isByte = state.basis === 'byte2';
    var unit = isByte ? '바이트' : '자';
    var noun = isByte ? '바이트' : '글자';
    var fill = $('target-fill');
    var bar = $('target-bar');
    var over = false;

    if (!target) {
      panel.classList.remove('is-over', 'is-warn');
      $('progress-text').textContent = '목표 글자 수를 고르면 남은 글자 수를 알려드립니다.';
      $('progress-pct').textContent = '';
      fill.style.width = '0%';
      bar.setAttribute('aria-valuenow', '0');
      setOverCards(false);
      setOverAlert(false, '');
      lastOver = false;
      return;
    }

    var diff = target - used;
    var pct = (used / target) * 100;
    over = diff < 0;
    var warn = !over && pct >= 90;

    panel.classList.toggle('is-over', over);
    panel.classList.toggle('is-warn', warn);
    fill.style.width = (over ? 100 : Math.min(100, pct)).toFixed(1) + '%';
    bar.setAttribute('aria-valuenow', String(Math.min(100, Math.round(pct))));
    $('progress-pct').textContent = Math.round(pct) + '%';

    if (over) {
      $('progress-text').textContent = '⚠️ 목표 ' + fmt(target) + unit + ' 초과! ' + fmt(-diff) + unit + ' 넘었습니다 (' + fmt(used) + unit + ' 입력)';
    } else if (diff === 0) {
      $('progress-text').textContent = '딱 맞았습니다! 목표 ' + fmt(target) + unit + '와 똑같습니다';
    } else if (warn) {
      $('progress-text').textContent = '남은 ' + noun + ' ' + fmt(diff) + unit + ' · 거의 다 왔습니다! (목표 ' + fmt(target) + unit + ' 중 ' + fmt(used) + unit + ' 사용)';
    } else {
      $('progress-text').textContent = '남은 ' + noun + ' ' + fmt(diff) + unit + ' · 목표 ' + fmt(target) + unit + ' 중 ' + fmt(used) + unit + ' 사용';
    }

    setOverCards(over);
    if (over !== lastOver) {
      setOverAlert(over, over ? '목표 ' + fmt(target) + unit + '를 ' + fmt(-diff) + unit + ' 초과했습니다.' : '');
      lastOver = over;
    } else if (over) {
      setOverAlert(true, '목표 ' + fmt(target) + unit + '를 ' + fmt(-diff) + unit + ' 초과했습니다.');
    }
  }

  function setOverCards(over) {
    var cards = document.querySelectorAll('.count-card[data-basis]');
    for (var i = 0; i < cards.length; i++) {
      var on = over && cards[i].getAttribute('data-basis') === state.basis;
      cards[i].classList.toggle('is-over', on);
    }
  }

  function setOverAlert(on, msg) {
    var el = $('over-alert');
    if (!el) return;
    el.textContent = on ? msg : '';
  }

  /* ---------------- 목표 UI 동기화 ---------------- */
  function syncTargetChips() {
    var chips = document.querySelectorAll('.target-chip');
    for (var i = 0; i < chips.length; i++) {
      var on = Number(chips[i].getAttribute('data-target')) === state.target;
      chips[i].classList.toggle('is-on', on);
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var clearBtn = $('target-clear');
    if (clearBtn) clearBtn.classList.toggle('is-on', state.target === 0);
  }

  function syncBasisUI() {
    var segs = document.querySelectorAll('.seg[data-basis]');
    for (var i = 0; i < segs.length; i++) {
      var on = segs[i].getAttribute('data-basis') === state.basis;
      segs[i].classList.toggle('is-on', on);
      segs[i].setAttribute('aria-checked', on ? 'true' : 'false');
      segs[i].setAttribute('tabindex', on ? '0' : '-1');
    }
  }

  function setTarget(v, fromInput) {
    v = Number(v) || 0;
    if (v < 0) v = 0;
    if (v > 100000) v = 100000;
    state.target = v;
    var input = $('target-input');
    if (!fromInput) input.value = v > 0 ? String(v) : '';
    if (fromInput && v > 100000) input.value = '100000';
    syncTargetChips();
    render();
    queueSave();
  }

  /* ---------------- 임시저장 (localStorage) ---------------- */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hhmmss(d) { return two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()); }
  function stamp(d) {
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }

  function setSaveStatus(text, cls) {
    var el = $('save-status');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('is-saving', 'is-off');
    if (cls) el.classList.add(cls);
  }

  function saveNow() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        v: 1,
        text: ta.value,
        target: state.target,
        basis: state.basis,
        at: Date.now()
      }));
      setSaveStatus('✓ 이 기기에만 임시저장됨 · ' + hhmmss(new Date()));
    } catch (e) {
      setSaveStatus('이 브라우저에서는 임시저장이 안 됩니다', 'is-off');
    }
  }

  function queueSave() {
    setSaveStatus('저장 중…', 'is-saving');
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  }

  function loadSaved() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { return; }
    if (!raw) return;
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || typeof d !== 'object') return;

    if (d.basis === 'with' || d.basis === 'without' || d.basis === 'byte2') state.basis = d.basis;
    if (typeof d.target === 'number' && d.target > 0) {
      state.target = Math.min(100000, Math.floor(d.target));
      $('target-input').value = String(state.target);
    }
    syncBasisUI();
    syncTargetChips();

    if (typeof d.text === 'string' && d.text.length > 0) {
      ta.value = d.text;
      var note = $('restore-note');
      var when = d.at ? new Date(d.at) : null;
      $('restore-text').textContent = '이 기기에 임시저장된 글을 불러왔습니다' + (when && !isNaN(when.getTime()) ? ' (' + stamp(when) + ' 저장)' : '');
      note.hidden = false;
    }
  }

  /* ---------------- 토스트 ---------------- */
  function showToast(msg, undoFn) {
    var t = $('toast');
    $('toast-msg').textContent = msg;
    toastUndo = undoFn || null;
    $('toast-undo').hidden = !toastUndo;
    t.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('is-show');
      toastUndo = null;
    }, toastUndo ? 6000 : 2600);
  }

  $('toast-undo').addEventListener('click', function () {
    if (!toastUndo) return;
    var fn = toastUndo;
    toastUndo = null;
    if (toastTimer) clearTimeout(toastTimer);
    $('toast').classList.remove('is-show');
    fn();
  });

  /* ---------------- 텍스트 정리 함수 ---------------- */
  function tidyWhitespace(s) {
    var t = s.replace(/\r\n?/g, '\n');
    t = t.split('\n').map(function (line) {
      return line.replace(/[ \t\u00a0\u3000]+/g, ' ').trim();
    }).join('\n');
    t = t.replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
    return t;
  }

  function joinLines(s) {
    var t = s.replace(/\r\n?/g, '\n');
    t = t.replace(/[ \t\u00a0\u3000]*\n+[ \t\u00a0\u3000]*/g, ' ');
    t = t.replace(/[ \t\u00a0\u3000]+/g, ' ').trim();
    return t;
  }

  var ENTITIES = {
    nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    middot: '·', hellip: '…', ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'"
  };
  var ALLOWED = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9\s.,!?~'"()\[\]{}\-_:;\/·…%+&@#]/;

  function stripSpecial(s) {
    var t = s.replace(/\r\n?/g, '\n');
    t = t.replace(/<!--[\s\S]*?-->/g, '');          // HTML 주석
    t = t.replace(/<\/?[a-zA-Z][^>]*>/g, '');        // HTML 태그
    t = t.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, function (m, body) {
      var low = body.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(ENTITIES, low)) return ENTITIES[low];
      if (body.charAt(0) === '#') {
        var hex = body.charAt(1).toLowerCase() === 'x';
        var code = hex ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
        if (code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
          try { return String.fromCodePoint(code); } catch (e) { return ''; }
        }
      }
      return '';
    });
    t = Array.from(t).filter(function (ch) { return ALLOWED.test(ch); }).join('');
    t = t.split('\n').map(function (line) {
      return line.replace(/[ \t\u00a0\u3000]+/g, ' ').trim();
    }).join('\n');
    t = t.replace(/\n{3,}/g, '\n\n').trim();
    return t;
  }

  function toUpper(s) { return s.toUpperCase(); }
  function toLower(s) { return s.toLowerCase(); }
  function toTitle(s) {
    return s.toLowerCase().replace(/(^|[^A-Za-z'])([a-z])/g, function (_, p1, p2) {
      return p1 + p2.toUpperCase();
    });
  }

  function applyTransform(fn, label, doneMsg) {
    var before = ta.value;
    if (!before) { showToast('먼저 글을 입력하거나 붙여넣어 주시기 바랍니다'); return; }
    var after = fn(before);
    if (after === before) { showToast(doneMsg || '이미 깔끔합니다! 바뀐 내용이 없습니다'); return; }
    var b = compute(before), a = compute(after);
    ta.value = after;
    render();
    saveNow();
    showToast(label + ' · ' + fmt(b.withSpace) + '자 → ' + fmt(a.withSpace) + '자', function () {
      ta.value = before;
      render();
      saveNow();
      showToast('되돌렸습니다');
    });
  }

  /* ---------------- 복사 · 비우기 ---------------- */
  function fallbackCopy(text) {
    var tmp = document.createElement('textarea');
    tmp.value = text;
    tmp.setAttribute('readonly', '');
    tmp.style.position = 'fixed';
    tmp.style.top = '-1000px';
    tmp.style.opacity = '0';
    document.body.appendChild(tmp);
    tmp.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(tmp);
    return ok;
  }

  function copyText() {
    var all = ta.value;
    if (!all) { showToast('복사할 내용이 없습니다'); return; }
    var sel = '';
    try {
      if (ta.selectionStart !== ta.selectionEnd) sel = all.slice(ta.selectionStart, ta.selectionEnd);
    } catch (e) { sel = ''; }
    var payload = sel || all;
    var n = Array.from(payload).length;
    var done = function () { showToast((sel ? '선택한 ' : '') + fmt(n) + '자 복사했습니다 ✓'); };
    var fail = function () {
      if (fallbackCopy(payload)) done();
      else showToast('복사가 막혔습니다. 글을 길게 눌러 직접 복사하시기 바랍니다');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(done, fail);
    } else {
      fail();
    }
  }

  function disarmClear() {
    clearArmed = false;
    if (clearArmTimer) { clearTimeout(clearArmTimer); clearArmTimer = null; }
    var btn = $('btn-clear');
    btn.classList.remove('is-armed');
    btn.innerHTML = '<span aria-hidden="true">🗑️</span> 비우기';
  }

  function clearAll() {
    var before = ta.value;
    if (!before) { showToast('이미 비어 있습니다'); return; }
    var n = compute(before).withSpace;
    ta.value = '';
    render();
    saveNow();
    $('restore-note').hidden = true;
    showToast('모두 비웠습니다 (' + fmt(n) + '자)', function () {
      ta.value = before;
      render();
      saveNow();
      showToast('비우기 전 글로 되돌렸습니다');
    });
  }

  /* ---------------- 이벤트 연결 ---------------- */
  ta.addEventListener('input', function () {
    render();
    queueSave();
  });

  var chips = document.querySelectorAll('.target-chip');
  for (var i = 0; i < chips.length; i++) {
    chips[i].addEventListener('click', function () {
      setTarget(Number(this.getAttribute('data-target')), false);
    });
  }

  $('target-clear').addEventListener('click', function () { setTarget(0, false); });

  $('target-input').addEventListener('input', function () {
    var raw = this.value.replace(/[^0-9]/g, '');
    if (raw !== this.value) this.value = raw;
    setTarget(raw === '' ? 0 : parseInt(raw, 10), true);
  });
  $('target-input').addEventListener('blur', function () {
    if (state.target > 0) this.value = String(state.target);
    else this.value = '';
  });

  var segs = document.querySelectorAll('.seg[data-basis]');
  for (var j = 0; j < segs.length; j++) {
    segs[j].addEventListener('click', function () {
      var b = this.getAttribute('data-basis');
      if (b !== 'with' && b !== 'without' && b !== 'byte2') return;
      state.basis = b;
      syncBasisUI();
      render();
      queueSave();
    });
    segs[j].addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var order = ['with', 'without', 'byte2'];
      var idx = order.indexOf(state.basis);
      var next = order[(idx + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
      state.basis = next;
      syncBasisUI();
      render();
      queueSave();
      var el = document.querySelector('.seg[data-basis="' + next + '"]');
      if (el) el.focus();
    });
  }

  $('btn-tidy').addEventListener('click', function () {
    applyTransform(tidyWhitespace, '연속 공백·빈 줄 정리');
  });
  $('btn-join').addEventListener('click', function () {
    applyTransform(joinLines, '줄바꿈 한 줄로 합치기');
  });
  $('btn-strip').addEventListener('click', function () {
    applyTransform(stripSpecial, '특수문자·HTML 태그 제거');
  });
  $('btn-upper').addEventListener('click', function () {
    applyTransform(toUpper, '영문 모두 대문자');
  });
  $('btn-lower').addEventListener('click', function () {
    applyTransform(toLower, '영문 모두 소문자');
  });
  $('btn-title').addEventListener('click', function () {
    applyTransform(toTitle, '영문 첫 글자 대문자');
  });

  $('btn-copy').addEventListener('click', copyText);

  $('btn-clear').addEventListener('click', function () {
    if (!ta.value) { showToast('이미 비어 있습니다'); return; }
    if (!clearArmed) {
      clearArmed = true;
      var btn = this;
      btn.classList.add('is-armed');
      btn.innerHTML = '<span aria-hidden="true">⚠️</span> 한 번 더 누르면 비웁니다';
      if (clearArmTimer) clearTimeout(clearArmTimer);
      clearArmTimer = setTimeout(disarmClear, 3000);
      return;
    }
    disarmClear();
    clearAll();
  });

  $('btn-fresh').addEventListener('click', function () {
    var before = ta.value;
    if (!before) { $('restore-note').hidden = true; return; }
    ta.value = '';
    render();
    saveNow();
    $('restore-note').hidden = true;
    showToast('새로 쓰기를 시작하겠습니다', function () {
      ta.value = before;
      render();
      saveNow();
      showToast('되돌렸습니다');
    });
  });

  window.addEventListener('beforeunload', function () {
    if (saveTimer) { clearTimeout(saveTimer); saveNow(); }
  });

  /* ---------------- 시작 ---------------- */
  loadSaved();
  syncTargetChips();
  syncBasisUI();
  render();
  if (ta.value && !$('save-status').classList.contains('is-off')) {
    setSaveStatus('✓ 이 기기에만 임시저장됨 · 불러옴');
  }
})();
