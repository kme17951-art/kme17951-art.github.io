/* 눈치 보이는 카톡·문자 3초 생성기 — 동작
 * - 상황·말투 선택과 키워드 입력은 브라우저 안에서만 쓰이고 어디에도 저장/전송하지 않습니다.
 */
(function () {
  'use strict';

  var DATA = window.TALK_DATA;
  if (!DATA) return;

  var state = {
    sitId: DATA.situations[0].id,
    toneId: DATA.tones[0].id,
    vals: {}
  };

  var elSitGrid = document.getElementById('sit-grid');
  var elToneGrid = document.getElementById('tone-grid');
  var elFields = document.getElementById('fields');
  var elOutGrid = document.getElementById('out-grid');
  var elOutSit = document.getElementById('out-sit');
  var elOutTone = document.getElementById('out-tone');
  var elTipsSit = document.getElementById('tips-sit');
  var elTipList = document.getElementById('tip-list');
  var elTermList = document.getElementById('term-list');
  var elToast = document.getElementById('toast');
  var toastTimer = null;

  function situation() {
    for (var i = 0; i < DATA.situations.length; i++) {
      if (DATA.situations[i].id === state.sitId) return DATA.situations[i];
    }
    return DATA.situations[0];
  }
  function tone() {
    for (var i = 0; i < DATA.tones.length; i++) {
      if (DATA.tones[i].id === state.toneId) return DATA.tones[i];
    }
    return DATA.tones[0];
  }

  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 1800);
  }

  function copyText(text, onDone) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) onDone();
        else toast('복사가 안 됐습니다. 문장을 길게 눌러 복사하시기 바랍니다.');
      } catch (e) {
        toast('복사가 안 됐습니다. 문장을 길게 눌러 복사하시기 바랍니다.');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onDone, fallback);
    } else {
      fallback();
    }
  }

  function renderSituations() {
    elSitGrid.innerHTML = '';
    DATA.situations.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sit';
      b.setAttribute('aria-pressed', s.id === state.sitId ? 'true' : 'false');
      b.setAttribute('data-gc', 'talk_situation');
      b.setAttribute('data-gc-title', '상황: ' + s.short);
      var em = document.createElement('span');
      em.className = 'em';
      em.setAttribute('aria-hidden', 'true');
      em.textContent = s.emoji;
      var tx = document.createElement('span');
      tx.textContent = s.label;
      b.appendChild(em);
      b.appendChild(tx);
      b.addEventListener('click', function () {
        if (state.sitId === s.id) return;
        state.sitId = s.id;
        state.vals = {};
        renderSituations();
        renderFields();
        renderOutput();
        renderTips();
      });
      elSitGrid.appendChild(b);
    });
  }

  function renderTones() {
    elToneGrid.innerHTML = '';
    DATA.tones.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tone';
      b.setAttribute('aria-pressed', t.id === state.toneId ? 'true' : 'false');
      b.setAttribute('data-gc', 'talk_tone');
      b.setAttribute('data-gc-title', '말투: ' + t.name);
      var em = document.createElement('span');
      em.className = 't-em';
      em.setAttribute('aria-hidden', 'true');
      em.textContent = t.emoji;
      var wrap = document.createElement('span');
      var bd = document.createElement('b');
      bd.textContent = t.name;
      var d = document.createElement('span');
      d.className = 'd';
      d.textContent = t.desc;
      wrap.appendChild(bd);
      wrap.appendChild(d);
      b.appendChild(em);
      b.appendChild(wrap);
      b.addEventListener('click', function () {
        if (state.toneId === t.id) return;
        state.toneId = t.id;
        renderTones();
        renderOutput();
      });
      elToneGrid.appendChild(b);
    });
  }

  function renderFields() {
    var s = situation();
    elFields.innerHTML = '';
    s.fields.forEach(function (f) {
      var lab = document.createElement('label');
      lab.className = 'field';
      lab.setAttribute('for', 'fld-' + f.key);
      var cap = document.createElement('span');
      cap.textContent = f.label;
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.id = 'fld-' + f.key;
      inp.name = f.key;
      inp.placeholder = f.ph;
      inp.autocomplete = 'off';
      inp.enterKeyHint = 'done';
      inp.maxLength = 40;
      inp.value = state.vals[f.key] || '';
      inp.addEventListener('input', function () {
        state.vals[f.key] = inp.value;
        renderOutput();
      });
      lab.appendChild(cap);
      lab.appendChild(inp);
      elFields.appendChild(lab);
    });
  }

  function fill(tpl, s) {
    var vals = {};
    s.fields.forEach(function (f) {
      var raw = state.vals[f.key];
      var v = (raw == null ? '' : String(raw)).trim();
      vals[f.key] = v || f.def;
    });
    return tpl.replace(/\{(\w+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : m;
    });
  }

  function renderOutput() {
    var s = situation();
    var t = tone();
    elOutSit.textContent = s.short;
    elOutTone.textContent = t.name + ' 말투';
    elOutGrid.innerHTML = '';

    var msgs = (s.msgs[t.id] || []).map(function (m) { return fill(m, s); });

    msgs.forEach(function (text, i) {
      var v = DATA.versions[i] || { label: String(i + 1), hint: '' };
      var card = document.createElement('article');
      card.className = 'msg-card tone-' + t.id;

      var head = document.createElement('div');
      head.className = 'msg-head';
      var badge = document.createElement('span');
      badge.className = 'msg-badge';
      badge.textContent = String(i + 1);
      var h3 = document.createElement('h3');
      h3.textContent = v.label;
      var hint = document.createElement('span');
      hint.className = 'msg-hint';
      hint.textContent = v.hint;
      head.appendChild(badge);
      head.appendChild(h3);
      head.appendChild(hint);

      var bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.textContent = text;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.setAttribute('data-gc', 'talk_copy');
      btn.setAttribute('data-gc-title', '복사: ' + s.short + ' / ' + t.name + ' / ' + v.label);
      btn.textContent = '복사';
      btn.setAttribute('aria-label', v.label + ' 문장 복사');
      var doneTimer = null;
      btn.addEventListener('click', function () {
        copyText(text, function () {
          btn.classList.add('done');
          btn.textContent = '복사됨';
          toast('복사됨 ✓ 카톡·문자에 붙여 넣으시기 바랍니다');
          clearTimeout(doneTimer);
          doneTimer = setTimeout(function () {
            btn.classList.remove('done');
            btn.textContent = '복사';
          }, 2000);
        });
      });

      card.appendChild(head);
      card.appendChild(bubble);
      card.appendChild(btn);
      elOutGrid.appendChild(card);
    });
  }

  function renderTips() {
    var s = situation();
    elTipsSit.textContent = s.short;
    elTipList.innerHTML = '';
    (s.tips || []).forEach(function (tip) {
      var li = document.createElement('li');
      li.textContent = tip;
      elTipList.appendChild(li);
    });
    elTermList.innerHTML = '';
    (s.terms || []).forEach(function (tm) {
      var row = document.createElement('div');
      row.className = 'term';
      var dt = document.createElement('dt');
      dt.textContent = tm.t;
      var dd = document.createElement('dd');
      dd.textContent = tm.d;
      row.appendChild(dt);
      row.appendChild(dd);
      elTermList.appendChild(row);
    });
  }

  renderSituations();
  renderTones();
  renderFields();
  renderOutput();
  renderTips();
})();
