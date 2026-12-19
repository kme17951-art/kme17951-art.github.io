/* 📊 엑셀 수식·함수 3초 해결기 — 동작
 * - 상황 선택·칸 주소 입력은 브라우저 안에서만 쓰이고 어디에도 저장/전송하지 않습니다.
 */
(function () {
  'use strict';

  var DATA = window.EXCEL_DATA;
  if (!DATA) return;
  var XL = DATA.xl;
  var SITS = DATA.situations;

  var state = { sitId: SITS[0].id, varId: null, vals: {}, groupOn: {} };

  var elSitGrid = document.getElementById('sit-grid');
  var elVariantTabs = document.getElementById('variant-tabs');
  var elPreview = document.getElementById('live-preview');
  var elFields = document.getElementById('fields');
  var elOutTitle = document.getElementById('out-title');
  var elOutNow = document.getElementById('out-now');
  var elOutWarn = document.getElementById('out-warn');
  var elOutGrid = document.getElementById('out-grid');
  var elOutExtra = document.getElementById('out-extra');
  var elTipsSit = document.getElementById('tips-sit');
  var elTipList = document.getElementById('tip-list');
  var elTermList = document.getElementById('term-list');
  var elToast = document.getElementById('toast');
  var toastTimer = null;

  function findSit(id) {
    for (var i = 0; i < SITS.length; i++) if (SITS[i].id === id) return SITS[i];
    return SITS[0];
  }
  function situation() { return findSit(state.sitId); }
  function currentVariant() {
    var sit = situation();
    if (!sit.variants) return null;
    for (var i = 0; i < sit.variants.length; i++) if (sit.variants[i].id === state.varId) return sit.variants[i];
    return sit.variants[0];
  }
  function fieldsOf(sit, vid) {
    if (!sit.fields) return [];
    return typeof sit.fields === 'function' ? sit.fields(vid) : sit.fields;
  }
  function groupVisible(id) { return state.groupOn[id] !== false; }
  function defaultsOf(fields) {
    var o = {};
    fields.forEach(function (f) { o[f.key] = f.def == null ? '' : String(f.def); });
    return o;
  }
  function effective(f) {
    var raw = state.vals[f.key];
    if (raw === undefined || raw === null) raw = f.def == null ? '' : String(f.def);
    if (f.kind === 'sep') return String(raw);
    var s = String(raw).trim();
    if (s === '') return f.def == null ? '' : String(f.def);
    return s;
  }

  function validateField(f, v) {
    if ((v === '' || v === undefined) && f.optional) return '';
    switch (f.kind) {
      case 'cell':
        return XL.parseCell(v) ? '' : '칸 주소가 조금 이상합니다. A2, $A$2, 시트2!A2처럼 적어 주시기 바랍니다.';
      case 'range':
        return XL.parseRange(v) ? '' : '범위가 조금 이상합니다. A2:A100, B:C, 시트2!A:C처럼 적어 주시기 바랍니다. (시트 이름에 띄어쓰기가 있으면 \'시트 2\'!A:C처럼 따옴표로 감쌉니다.)';
      case 'cellOrToday':
        return XL.parseCellOrToday(v) ? '' : '칸 주소(D2)나 TODAY()로 적어 주시기 바랍니다.';
      case 'num': {
        var s = String(v).trim();
        if (!/^\d+$/.test(s)) return '숫자만 적어 주시기 바랍니다.';
        var n = parseInt(s, 10);
        if (f.min != null && n < f.min) return f.min + ' 이상의 숫자를 적어 주시기 바랍니다.';
        if (f.max != null && n > f.max) return '숫자가 너무 큽니다. ' + f.max + ' 이하로 적어 주시기 바랍니다.';
        return '';
      }
      case 'sep':
        return String(v).length > 5 ? '구분자는 5글자 이하로 짧게 적어 주시기 바랍니다.' : '';
      case 'text':
        if (f.max && String(v).length > f.max) return '조금 짧게 적어 주시기 바랍니다. (' + f.max + '자 이하)';
        return '';
      case 'value':
      default:
        return '';
    }
  }

  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 1900);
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
        else toast('복사가 안 됐습니다. 수식을 길게 눌러 직접 복사하시기 바랍니다.');
      } catch (e) {
        toast('복사가 안 됐습니다. 수식을 길게 눌러 직접 복사하시기 바랍니다.');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onDone, fallback);
    } else {
      fallback();
    }
  }

  function bindCopyButton(btn, text, defaultLabel, doneLabel, toastMsg, gcTitle) {
    var t = null;
    btn.addEventListener('click', function () {
      copyText(text, function () {
        btn.classList.add('done');
        btn.textContent = doneLabel;
        if (toastMsg) toast(toastMsg);
        clearTimeout(t);
        t = setTimeout(function () {
          btn.classList.remove('done');
          btn.textContent = defaultLabel;
        }, 2000);
      });
    });
  }

  /* ---------- 1. 상황 선택 ---------- */
  function renderSituations() {
    elSitGrid.innerHTML = '';
    SITS.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sit';
      b.setAttribute('aria-pressed', s.id === state.sitId ? 'true' : 'false');
      b.setAttribute('data-gc', 'excel_situation');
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
        selectSituation(s.id);
      });
      elSitGrid.appendChild(b);
    });
  }

  /* ---------- 2. 함수 선택 탭 ---------- */
  function renderVariantTabs() {
    var sit = situation();
    var vars = sit.variants || [];
    elVariantTabs.innerHTML = '';
    elVariantTabs.hidden = !vars.length;
    if (!vars.length) return;
    vars.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'var';
      b.setAttribute('aria-pressed', state.varId === v.id ? 'true' : 'false');
      b.setAttribute('data-gc', 'excel_variant');
      b.setAttribute('data-gc-title', '함수: ' + sit.short + ' / ' + v.name);
      var bd = document.createElement('b');
      bd.textContent = v.name;
      var ds = document.createElement('span');
      ds.textContent = v.desc;
      b.appendChild(bd);
      b.appendChild(ds);
      b.addEventListener('click', function () {
        if (state.varId === v.id) return;
        switchVariant(v.id);
      });
      elVariantTabs.appendChild(b);
    });
  }

  /* ---------- 3. 내 시트 칸·범위 입력 ---------- */
  function renderFields() {
    var sit = situation();
    var fields = fieldsOf(sit, state.varId);
    elFields.innerHTML = '';
    if (!fields.length) {
      var p = document.createElement('p');
      p.className = 'fields-empty';
      p.textContent = '단축키 편은 바꿀 칸이 없습니다. 아래 "필수 실무 단축키"를 바로 보면 됩니다.';
      elFields.appendChild(p);
      return;
    }

    // LEFT / MID / RIGHT 그룹이 있는 상황: 필요한 것만 켜 두고 볼 수 있게
    var hasGroups = false;
    fields.forEach(function (f) { if (f.group) hasGroups = true; });
    if (hasGroups && sit.groups && sit.groups.length) {
      var gt = document.createElement('div');
      gt.className = 'gtoggles';
      gt.setAttribute('role', 'group');
      gt.setAttribute('aria-label', '뽑을 부분 선택 — 필요한 것만 켜 두시기 바랍니다');
      var gcap = document.createElement('span');
      gcap.className = 'gt-cap';
      gcap.textContent = '필요한 것만 켜 두시기 바랍니다:';
      gt.appendChild(gcap);
      sit.groups.forEach(function (g) {
        var gb = document.createElement('button');
        gb.type = 'button';
        gb.className = 'gtoggle g-' + g.id;
        var on = groupVisible(g.id);
        gb.setAttribute('aria-pressed', on ? 'true' : 'false');
        gb.setAttribute('data-gc', 'excel_group');
        gb.setAttribute('data-gc-title', '그룹: ' + sit.short + ' / ' + g.label);
        gb.setAttribute('title', g.desc);
        gb.setAttribute('aria-label', g.label + ' — ' + g.desc + (on ? ' (켜짐)' : ' (꺼짐)'));
        var gl = document.createElement('b');
        gl.textContent = g.label;
        var gs = document.createElement('span');
        gs.textContent = g.short || g.desc;
        gb.appendChild(gl);
        gb.appendChild(gs);
        gb.addEventListener('click', function () {
          var cur = groupVisible(g.id);
          if (cur) {
            var others = 0;
            sit.groups.forEach(function (x) { if (x.id !== g.id && groupVisible(x.id)) others++; });
            if (others === 0) { toast('LEFT·MID·RIGHT 중 하나는 켜 두시기 바랍니다'); return; }
          }
          state.groupOn[g.id] = !cur;
          renderFields();
          renderOutput();
        });
        gt.appendChild(gb);
      });
      elFields.appendChild(gt);
    }

    var lastGroup = null;
    fields.forEach(function (f) {
      if (f.group && !groupVisible(f.group)) return;
      if (f.group && f.group !== lastGroup && sit.groups && sit.groups.length) {
        var gm = null;
        for (var gi = 0; gi < sit.groups.length; gi++) if (sit.groups[gi].id === f.group) gm = sit.groups[gi];
        if (gm) {
          var gh = document.createElement('div');
          gh.className = 'fgroup g-' + gm.id;
          var ghl = document.createElement('b');
          ghl.textContent = gm.label;
          var ghd = document.createElement('span');
          ghd.textContent = gm.desc;
          gh.appendChild(ghl);
          gh.appendChild(ghd);
          elFields.appendChild(gh);
        }
        lastGroup = f.group;
      }
      var lab = document.createElement('label');
      lab.className = 'field';
      lab.setAttribute('for', 'fld-' + f.key);
      var cap = document.createElement('span');
      cap.className = 'fcap';
      var ct = document.createElement('span');
      ct.textContent = f.label;
      cap.appendChild(ct);
      if (f.optional) {
        var opt = document.createElement('span');
        opt.className = 'opt';
        opt.textContent = '선택';
        cap.appendChild(opt);
      }
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.id = 'fld-' + f.key;
      inp.name = f.key;
      inp.autocomplete = 'off';
      inp.spellcheck = false;
      inp.placeholder = f.def || '';
      inp.maxLength = f.max ? f.max : 60;
      if (f.kind === 'num') inp.inputMode = 'numeric';
      if (f.kind === 'cell' || f.kind === 'range' || f.kind === 'cellOrToday') inp.setAttribute('autocapitalize', 'characters');
      inp.value = state.vals[f.key] == null ? (f.def || '') : state.vals[f.key];
      var hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = f.hint || '';
      var live = document.createElement('span');
      live.className = 'flive';
      live.id = 'live-' + f.key;
      live.hidden = true;
      var err = document.createElement('span');
      err.className = 'ferr';
      err.id = 'err-' + f.key;
      err.setAttribute('role', 'alert');
      lab.appendChild(cap);
      lab.appendChild(inp);
      lab.appendChild(hint);
      lab.appendChild(live);
      lab.appendChild(err);
      elFields.appendChild(lab);

      function sync() {
        state.vals[f.key] = inp.value;
        var v = effective(f);
        var msg = validateField(f, v);
        inp.classList.toggle('invalid', !!msg);
        inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
        err.textContent = msg;
        err.classList.toggle('show', !!msg);
        renderOutput();
      }
      inp.addEventListener('input', sync);
      var m0 = validateField(f, effective(f));
      if (m0) { inp.classList.add('invalid'); err.textContent = m0; err.classList.add('show'); }
    });
  }

  /* ---------- 결과: 완성 수식 ---------- */
  function buildFormulaCard(fx, i, sit, varName) {
    var card = document.createElement('article');
    card.className = 'fx-card';
    var head = document.createElement('div');
    head.className = 'fx-head';
    var badge = document.createElement('span');
    badge.className = 'fx-badge';
    badge.textContent = String(i + 1);
    var h3 = document.createElement('h3');
    h3.textContent = fx.label;
    head.appendChild(badge);
    head.appendChild(h3);

    var pre = document.createElement('pre');
    pre.className = 'fx-code';
    pre.tabIndex = 0;
    var code = document.createElement('code');
    code.textContent = fx.code;
    pre.appendChild(code);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.setAttribute('data-gc', 'excel_copy');
    btn.setAttribute('data-gc-title', '복사: ' + sit.short + (varName ? ' / ' + varName : '') + ' / ' + fx.label);
    btn.textContent = '수식 복사';
    btn.setAttribute('aria-label', fx.label + ' 수식 복사');
    bindCopyButton(btn, fx.code, '수식 복사', '복사됨 ✓', '복사됨 ✓ 엑셀 수식 칸에 붙여 넣으시기 바랍니다');

    card.appendChild(head);
    card.appendChild(pre);
    card.appendChild(btn);

    if (fx.explain) {
      var p = document.createElement('p');
      p.className = 'fx-explain';
      p.textContent = fx.explain;
      card.appendChild(p);
    }
    if (fx.args && fx.args.length) {
      var ul = document.createElement('ul');
      ul.className = 'fx-args';
      ul.setAttribute('aria-label', '수식 각 부분의 뜻');
      fx.args.forEach(function (a) {
        var li = document.createElement('li');
        var cd = document.createElement('code');
        cd.textContent = a.k;
        var sp = document.createElement('span');
        sp.textContent = a.v;
        li.appendChild(cd);
        li.appendChild(sp);
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }
    return card;
  }

  /* 예시 표 */
  function buildXT(spec, extraCls) {
    var wrap = document.createElement('div');
    wrap.className = 'xt-wrap' + (extraCls ? ' ' + extraCls : '');
    if (spec.cap) {
      var cap = document.createElement('div');
      cap.className = 'xt-cap';
      cap.textContent = spec.cap;
      wrap.appendChild(cap);
    }
    var tbl = document.createElement('table');
    tbl.className = 'xt';
    var thead = document.createElement('thead');
    var htr = document.createElement('tr');
    (spec.cols || []).forEach(function (col) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.textContent = col;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    tbl.appendChild(thead);
    var tbody = document.createElement('tbody');
    (spec.rows || []).forEach(function (row) {
      var tr = document.createElement('tr');
      row.forEach(function (cell, ci) {
        var td = document.createElement('td');
        var v = '', t = '';
        if (cell && typeof cell === 'object') { v = cell.v; t = cell.t || ''; }
        else if (cell != null) { v = String(cell); }
        td.textContent = (v === '' || v == null) ? '\u00a0' : String(v);
        var cls = [];
        if (t) cls.push('t-' + t);
        if (spec.hlCol === ci) cls.push('t-col');
        if (cls.length) td.className = cls.join(' ');
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    return wrap;
  }

  function renderExample(ex) {
    var sec = document.createElement('section');
    sec.className = 'card example';
    sec.setAttribute('aria-label', '예시로 보기');
    var h3 = document.createElement('h3');
    h3.appendChild(document.createTextNode('예시로 보기 '));
    var sub = document.createElement('span');
    sub.className = 'ex-sub';
    sub.textContent = 'Before → After';
    h3.appendChild(sub);
    sec.appendChild(h3);

    if (ex.source) sec.appendChild(buildXT(ex.source, 'xt-source'));

    if (ex.before || ex.after) {
      var flow = document.createElement('div');
      flow.className = 'ex-flow';
      if (ex.before) flow.appendChild(buildXT(ex.before));
      if (ex.before && ex.after) {
        var arrow = document.createElement('div');
        arrow.className = 'ex-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        flow.appendChild(arrow);
      }
      if (ex.after) flow.appendChild(buildXT(ex.after));
      sec.appendChild(flow);
    }
    if (ex.note) {
      var p = document.createElement('p');
      p.className = 'ex-note';
      p.textContent = ex.note;
      sec.appendChild(p);
    }
    return sec;
  }

  function renderSteps(steps) {
    var sec = document.createElement('section');
    sec.className = 'card steps-card';
    var h3 = document.createElement('h3');
    h3.textContent = steps.title;
    sec.appendChild(h3);
    var ol = document.createElement('ol');
    ol.className = 'step-list';
    (steps.items || []).forEach(function (it) {
      var li = document.createElement('li');
      li.textContent = it;
      ol.appendChild(li);
    });
    sec.appendChild(ol);
    return sec;
  }

  /* ---------- 결과: 단축키 모음 ---------- */
  function shortcutTextOf(groups) {
    return groups.map(function (g) {
      return '[' + g.title + ']\n' + g.items.map(function (it) { return it.keys + ' — ' + it.desc; }).join('\n');
    }).join('\n\n');
  }

  function renderShortcuts(res) {
    var groups = res.shortcutGroups || [];
    elOutGrid.className = 'sc-wrap';

    // 전체 복사 버튼
    var top = document.createElement('div');
    top.className = 'sc-top';
    var allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'sc-all-btn';
    allBtn.setAttribute('data-gc', 'excel_copy');
    allBtn.setAttribute('data-gc-title', '복사: 단축키 전체');
    allBtn.textContent = '⌨️ 단축키 전체 복사';
    bindCopyButton(allBtn, shortcutTextOf(groups), '⌨️ 단축키 전체 복사', '복사됨 ✓', '복사됨 ✓ 메모나 메신저에 붙여 넣으시기 바랍니다');
    top.appendChild(allBtn);
    elOutGrid.appendChild(top);

    var wrap = document.createElement('div');
    wrap.className = 'sc-groups';
    groups.forEach(function (g) {
      var sec = document.createElement('section');
      sec.className = 'card sc-group';
      var gh = document.createElement('div');
      gh.className = 'sc-ghead';
      var h3 = document.createElement('h3');
      h3.textContent = g.title;
      var mini = document.createElement('button');
      mini.type = 'button';
      mini.className = 'copy-mini';
      mini.setAttribute('data-gc', 'excel_copy');
      mini.setAttribute('data-gc-title', '복사: 단축키 묶음 / ' + g.title);
      mini.textContent = '이 묶음 복사';
      bindCopyButton(mini, '[' + g.title + ']\n' + g.items.map(function (it) { return it.keys + ' — ' + it.desc; }).join('\n'), '이 묶음 복사', '복사됨 ✓', '복사됨 ✓');
      gh.appendChild(h3);
      gh.appendChild(mini);
      sec.appendChild(gh);

      var ul = document.createElement('ul');
      ul.className = 'sc-list';
      g.items.forEach(function (it) {
        var li = document.createElement('li');
        var keys = document.createElement('div');
        keys.className = 'sc-keys';
        var toks = String(it.keys).split(' + ');
        toks.forEach(function (tk, ti) {
          if (ti > 0) {
            var plus = document.createElement('span');
            plus.className = 'sc-plus';
            plus.setAttribute('aria-hidden', 'true');
            plus.textContent = '+';
            keys.appendChild(plus);
          }
          var kb = document.createElement('kbd');
          kb.textContent = tk;
          keys.appendChild(kb);
        });
        var desc = document.createElement('div');
        desc.className = 'sc-desc';
        desc.textContent = it.desc;
        li.appendChild(keys);
        li.appendChild(desc);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      wrap.appendChild(sec);
    });
    elOutGrid.appendChild(wrap);

    if (res.shortcutNotes && res.shortcutNotes.length) {
      var note = document.createElement('section');
      note.className = 'card sc-note';
      var nh = document.createElement('h3');
      nh.textContent = '꼭 알아둘 점';
      note.appendChild(nh);
      var nlist = document.createElement('ul');
      nlist.className = 'tip-list';
      res.shortcutNotes.forEach(function (t) {
        var li = document.createElement('li');
        li.textContent = t;
        nlist.appendChild(li);
      });
      note.appendChild(nlist);
      elOutGrid.appendChild(note);
    }

    var sit = situation();
    if (sit.f4Example) {
      var ex = document.createElement('section');
      ex.className = 'card ex-f4';
      var eh = document.createElement('h3');
      eh.textContent = 'F4 한 번으로 절대참조 $ 붙이기';
      ex.appendChild(eh);
      var p1 = document.createElement('p');
      p1.className = 'f4-cap';
      p1.textContent = 'Before — A2를 그냥 쓴 수식 (아래로 채우면 A3, A4로 밀립니다)';
      var pre1 = document.createElement('pre');
      pre1.className = 'fx-code sm';
      var c1 = document.createElement('code');
      c1.textContent = sit.f4Example.before;
      pre1.appendChild(c1);
      var p2 = document.createElement('p');
      p2.className = 'f4-cap';
      p2.textContent = 'After — 수식 칸에서 A2를 고르고 F4를 한 번 누르면';
      var pre2 = document.createElement('pre');
      pre2.className = 'fx-code sm';
      var c2 = document.createElement('code');
      c2.textContent = sit.f4Example.after;
      pre2.appendChild(c2);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.setAttribute('data-gc', 'excel_copy');
      btn.setAttribute('data-gc-title', '복사: F4 적용 예시 수식');
      btn.textContent = '수식 복사';
      btn.setAttribute('aria-label', 'F4 적용 예시 수식 복사');
      bindCopyButton(btn, sit.f4Example.after, '수식 복사', '복사됨 ✓', '복사됨 ✓ 엑셀 수식 칸에 붙여 넣으시기 바랍니다');
      ex.appendChild(p1);
      ex.appendChild(pre1);
      ex.appendChild(p2);
      ex.appendChild(pre2);
      ex.appendChild(btn);
      elOutExtra.appendChild(ex);
    }
  }

  /* ---------- 샘플 데이터로 미리보기 ---------- */
  function renderPreview(pv) {
    if (!elPreview) return;
    elPreview.innerHTML = '';
    if (!pv) { elPreview.hidden = true; return; }
    elPreview.hidden = false;

    var head = document.createElement('div');
    head.className = 'lp-head';
    var title = document.createElement('b');
    title.textContent = '👀 샘플 데이터로 미리보기';
    head.appendChild(title);
    if (pv.sampleLabel) {
      var slab = document.createElement('span');
      slab.className = 'lp-label';
      slab.textContent = pv.sampleLabel;
      head.appendChild(slab);
    }
    elPreview.appendChild(head);

    if (pv.sample) {
      var sm = document.createElement('div');
      sm.className = 'lp-sample';
      var scap = document.createElement('span');
      scap.className = 'lp-sample-cap';
      scap.textContent = '샘플';
      var sval = document.createElement('code');
      sval.textContent = pv.sample;
      sm.appendChild(scap);
      sm.appendChild(sval);
      elPreview.appendChild(sm);
    }

    var list = document.createElement('div');
    list.className = 'lp-rows';
    (pv.rows || []).forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'lp-row';
      var tag = document.createElement('span');
      tag.className = 'lp-tag' + (r.group ? ' g-' + r.group : '');
      tag.textContent = r.tag || '';
      row.appendChild(tag);
      if (r.parts && r.parts.length) {
        var str = document.createElement('code');
        str.className = 'lp-str';
        r.parts.forEach(function (pt) {
          var sp = document.createElement('span');
          if (pt.hl) sp.className = 'lp-cut';
          sp.textContent = pt.t;
          str.appendChild(sp);
        });
        row.appendChild(str);
      }
      if (r.out != null && r.out !== '') {
        var arrow = document.createElement('span');
        arrow.className = 'lp-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        row.appendChild(arrow);
        var out = document.createElement('code');
        out.className = 'lp-out' + (r.bad ? ' bad' : '');
        out.textContent = String(r.out);
        row.appendChild(out);
      }
      if (r.desc) {
        var ds = document.createElement('span');
        ds.className = 'lp-desc';
        ds.textContent = r.desc;
        row.appendChild(ds);
      }
      list.appendChild(row);
    });
    elPreview.appendChild(list);

    if (pv.note) {
      var p = document.createElement('p');
      p.className = 'lp-note';
      p.textContent = pv.note;
      elPreview.appendChild(p);
    }
  }

  function renderFieldLives(fields, pv) {
    var map = {};
    if (pv && pv.rows) {
      pv.rows.forEach(function (r) {
        var ks = r.keys || (r.key ? [r.key] : []);
        ks.forEach(function (k) { if (!map[k]) map[k] = []; map[k].push(r); });
      });
    }
    fields.forEach(function (f) {
      var el = document.getElementById('live-' + f.key);
      if (!el) return;
      var rows = map[f.key];
      if (!rows || !rows.length) { el.hidden = true; el.textContent = ''; return; }
      el.hidden = false;
      el.textContent = '';
      var pre = document.createElement('span');
      pre.className = 'flive-cap';
      pre.textContent = '샘플 결과';
      el.appendChild(pre);
      rows.forEach(function (r) {
        var b = document.createElement('b');
        b.textContent = r.out != null ? String(r.out) : '';
        el.appendChild(b);
      });
    });
  }

  function renderOutput() {
    var sit = situation();
    var vid = state.varId;
    var varObj = currentVariant();
    var varName = varObj ? varObj.name : '';
    var fields = fieldsOf(sit, vid);
    var eff = {};
    var fieldWarn = [];
    fields.forEach(function (f) {
      var v = effective(f);
      eff[f.key] = v;
      var err = validateField(f, v);
      if (err) fieldWarn.push(f.label + ' — ' + err);
    });

    var pv = sit.preview ? sit.preview(eff, vid, { groups: state.groupOn }) : null;
    renderPreview(pv);
    renderFieldLives(fields, pv);

    var res = sit.build(eff, vid, { groups: state.groupOn }) || {};
    var warns = fieldWarn.concat(res.warn || []);

    elOutTitle.textContent = sit.outTitle || '완성 수식';
    elOutNow.textContent = sit.short + (varName ? ' · ' + varName : '');

    elOutWarn.innerHTML = '';
    if (warns.length) {
      var wb = document.createElement('div');
      wb.className = 'warnbox';
      wb.setAttribute('role', 'note');
      var wt = document.createElement('b');
      wt.textContent = '⚠ 잠깐 확인하시기 바랍니다';
      wb.appendChild(wt);
      var wl = document.createElement('ul');
      warns.forEach(function (w) {
        var li = document.createElement('li');
        li.textContent = w;
        wl.appendChild(li);
      });
      wb.appendChild(wl);
      elOutWarn.appendChild(wb);
    }

    elOutGrid.innerHTML = '';
    elOutExtra.innerHTML = '';
    elOutGrid.className = 'fx-grid';

    if (res.shortcutGroups) {
      renderShortcuts(res);
      return;
    }

    var formulas = res.formulas || [];
    formulas.forEach(function (fx, i) {
      elOutGrid.appendChild(buildFormulaCard(fx, i, sit, varName));
    });
    if (res.example) elOutExtra.appendChild(renderExample(res.example));
    if (res.steps) elOutExtra.appendChild(renderSteps(res.steps));
  }

  function renderTips() {
    var sit = situation();
    elTipsSit.textContent = sit.short;
    elTipList.innerHTML = '';
    (sit.tips || []).forEach(function (tip) {
      var li = document.createElement('li');
      li.textContent = tip;
      elTipList.appendChild(li);
    });
    elTermList.innerHTML = '';
    (sit.terms || []).forEach(function (tm) {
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

  function switchVariant(vid) {
    var sit = situation();
    var old = state.vals || {};
    state.varId = vid;
    state.groupOn = {};
    var fields = fieldsOf(sit, vid);
    var nv = {};
    fields.forEach(function (f) {
      if (old[f.key] !== undefined && String(old[f.key]).trim() !== '') nv[f.key] = old[f.key];
      else nv[f.key] = f.def == null ? '' : String(f.def);
    });
    state.vals = nv;
    renderVariantTabs();
    renderFields();
    renderOutput();
  }

  function selectSituation(id) {
    var sit = findSit(id);
    state.sitId = id;
    state.varId = sit.variants ? sit.variants[0].id : null;
    state.vals = defaultsOf(fieldsOf(sit, state.varId));
    state.groupOn = {};
    renderSituations();
    renderVariantTabs();
    renderFields();
    renderOutput();
    renderTips();
  }

  selectSituation(SITS[0].id);
})();
