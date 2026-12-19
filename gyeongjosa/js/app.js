/* ==========================================================================
   경조사비·봉투·문자 키트 — 번제로 (번거로움 ZERO)
   · 경조사비 추천(4·9만 원 자동 회피 + 3단 비교)
   · 봉투 앞·뒷면 미리보기 + 고해상도 PNG 저장(캔버스)
   · 축하·위로·답례 문자 3가지 + 원클릭 복사
   · 모든 처리는 브라우저 안에서만 이루어지며 입력값을 서버로 보내지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  var D = window.GJ_DATA || {};
  var SITS = D.SITS, RELS = D.RELS, CLOSES = D.CLOSES, CLOSE_MUL = D.CLOSE_MUL,
    MESSAGES = D.MESSAGES, MTYPES = D.MTYPES, TONES = D.TONES;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('ko-KR'); }

  /* ---------- 매너 금액 단위 (만 원) ---------- */
  var GRID = [3, 5, 7, 10, 15, 20, 30, 50, 100];
  function snap(raw) {
    if (raw < 4) return 3;
    if (raw < 6) return 5;
    if (raw < 8.5) return 7;
    if (raw < 12.5) return 10;
    if (raw < 17.5) return 15;
    if (raw < 25) return 20;
    if (raw < 40) return 30;
    if (raw < 75) return 50;
    return 100;
  }
  function prevGrid(m) { var i = GRID.indexOf(m); return i > 0 ? GRID[i - 1] : m; }
  function nextGrid(m) { var i = GRID.indexOf(m); return (i >= 0 && i < GRID.length - 1) ? GRID[i + 1] : m; }
  function man(m) { return m + '만 원'; }
  function won(m) { return fmt(m * 10000) + '원'; }

  /* ---------- 상태 ---------- */
  var state = {
    sit: 'wedding',
    rel: 'colleague',
    close: 2,
    attend: 'yes',
    region: 'hall',
    phraseIdx: 0,
    script: 'hanja-vertical',
    name: '',
    org: '',
    mtype: 'absent',
    tone: 'formal',
    to: '',
    from: ''
  };

  var toastEl = $('#toast');
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }

  function setPressed(containerSel, attr, value) {
    var root = typeof containerSel === 'string' ? $(containerSel) : containerSel;
    if (!root) return;
    $$('[' + attr + ']', root).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(value)));
    });
  }

  /* ======================================================================
     1. 적정 금액 추천기
     ====================================================================== */
  function calcMoney() {
    var s = SITS[state.sit];
    var relMul = s.relMul[state.rel] || 1;
    var closeMul = CLOSE_MUL[state.close] || 1;
    var attendMul = s.attendMul[state.attend] || 1;
    var regionMul = s.regionMul[state.region] || 1;
    var region = s.regions.filter(function (r) { return r.id === state.region; })[0] || s.regions[1];
    var raw = s.base * relMul * closeMul * attendMul * regionMul;
    var mid = snap(raw);
    return {
      s: s, raw: raw, mid: mid, low: prevGrid(mid), high: nextGrid(mid),
      relMul: relMul, closeMul: closeMul, attendMul: attendMul, regionMul: regionMul, region: region
    };
  }

  function buildReason(c) {
    var s = c.s;
    var attendTxt = state.attend === 'yes' ? s.attendYes : s.attendNo;
    var head = RELS[state.rel] + ' · ' + CLOSES[state.close] + ' · ' + attendTxt + ' · ' + c.region.label + ' 기준입니다. ';
    var tail = state.attend === 'yes' ? s.tip : s.tipNo;
    var regionNote = '';
    if (c.regionMul >= 1.3) regionNote = ' 식대가 높은 곳이라 조금 더 잡았습니다.';
    else if (c.regionMul <= 0.85) regionNote = ' 규모가 작거나 지방이라 조금 낮췄습니다.';
    return head + tail + regionNote;
  }

  function renderMoney() {
    var c = calcMoney();
    var s = c.s;
    $('#rec-label').textContent = '추천 ' + s.moneyLabel;
    $('#rec-main').textContent = man(c.mid);
    $('#rec-won').textContent = won(c.mid);
    var reason = buildReason(c);
    $('#rec-reason').textContent = reason;

    var tiers = [
      { key: 'low', label: '부담 없는 편', amt: c.low, desc: '가볍게 인사하는 사이에' },
      { key: 'mid', label: '평균 · 추천', amt: c.mid, desc: '가장 무난한 기준선' },
      { key: 'high', label: '많이 내는 편', amt: c.high, desc: '아주 가깝거나 신세를 진 경우' }
    ];
    $('#rec-tiers').innerHTML = tiers.map(function (t) {
      return '<div class="tier' + (t.key === 'mid' ? ' is-mid' : '') + '">' +
        '<span class="tier-label">' + t.label + '</span>' +
        '<p class="tier-amt">' + man(t.amt) + '</p>' +
        '<span class="tier-won">' + won(t.amt) + '</span>' +
        '<span class="tier-desc">' + t.desc + '</span>' +
        '</div>';
    }).join('');

    var attendTxt = state.attend === 'yes' ? s.attendYes : s.attendNo;
    $('#rec-breakdown').textContent =
      '기본 ' + s.base + '만 원 × 관계(' + RELS[state.rel] + ') ' + c.relMul +
      ' × 친밀도(' + CLOSES[state.close] + ') ' + c.closeMul +
      ' × ' + attendTxt + ' ' + c.attendMul +
      ' × ' + c.region.label + ' ' + c.regionMul +
      ' = ' + c.raw.toFixed(1) + '만 원 → ' + man(c.mid) + ' (4·9가 들어간 금기 금액을 피해 가장 가까운 매너 단위로 맞췄습니다)';

    var rounded = Math.round(c.raw);
    if (/[49]/.test(String(rounded))) {
      $('#rec-note').textContent = '계산값 ' + c.raw.toFixed(1) + '만 원은 4·9가 들어간 금액이라 건너뛰고 ' + man(c.mid) + '으로 맞췄습니다. 5·7·10·15·20만 원처럼 깔끔한 단위가 매너입니다.';
    } else {
      $('#rec-note').textContent = '계산값 ' + c.raw.toFixed(1) + '만 원을 매너 금액 단위(3·5·7·10·15·20·30·50만 원)에 맞췄습니다. 4·9가 들어간 금액은 쓰지 않습니다.';
    }
  }

  function renderRegions() {
    var s = SITS[state.sit];
    var box = $('#region-seg');
    box.innerHTML = s.regions.map(function (r) {
      var on = r.id === state.region;
      return '<button type="button" class="chip" data-region="' + r.id + '" aria-pressed="' + on + '" ' +
        'data-gc="gj_region" data-gc-title="지역·장소: ' + r.label + '">' + r.label +
        ' <small>' + r.desc + '</small></button>';
    }).join('');
  }

  /* ======================================================================
     2. 봉투 미리보기 · PNG 저장
     ====================================================================== */
  function currentPhrase() {
    var s = SITS[state.sit];
    var idx = Math.min(Math.max(state.phraseIdx, 0), s.phrases.length - 1);
    return s.phrases[idx];
  }

  function renderPhrases() {
    var s = SITS[state.sit];
    if (state.phraseIdx >= s.phrases.length) state.phraseIdx = 0;
    $('#phrase-sit-label').textContent = '(' + s.name + ')';
    $('#phrase-seg').innerHTML = s.phrases.map(function (p, i) {
      var on = i === state.phraseIdx;
      return '<button type="button" class="chip" data-phrase="' + i + '" aria-pressed="' + on + '" ' +
        'data-gc="gj_phrase" data-gc-title="봉투 문구: ' + p.read + '">' +
        '<span class="ph-hanja">' + p.hanja + '</span> <small>' + p.read + '</small></button>';
    }).join('');
    var p = currentPhrase();
    $('#phrase-meaning').innerHTML = '<b>' + p.hanja + ' (' + p.read + ')</b> — ' + p.meaning;
  }

  function phraseForScript() {
    var p = currentPhrase();
    if (state.script === 'hanja-vertical') return p.hanja;
    return p.ko;
  }

  function applyLenClass(el, text) {
    var n = String(text || '').replace(/\s/g, '').length;
    // horizontal 한국어는 띄어쓰기 포함 길이로 글자 크기 조정
    if (el.classList.contains('is-horizontal')) n = String(text || '').length;
    n = Math.max(1, Math.min(6, n));
    el.classList.remove('len-1', 'len-2', 'len-3', 'len-4', 'len-5', 'len-6');
    el.classList.add('len-' + n);
  }

  function renderEnvelope() {
    var text = phraseForScript();
    var front = $('#env-front');
    var back = $('#env-back');
    var ft = $('#env-front-text');
    var horizontal = state.script === 'hangul-horizontal';
    var isKo = state.script !== 'hanja-vertical';

    front.classList.toggle('is-horizontal', horizontal);
    front.classList.toggle('is-ko', isKo);
    back.classList.toggle('is-horizontal', horizontal);
    ft.textContent = text;
    applyLenClass(front, text);

    var name = state.name.trim();
    var org = state.org.trim();
    var nameEl = $('#env-name');
    var orgEl = $('#env-org');
    if (name) {
      nameEl.textContent = name;
      nameEl.classList.remove('is-empty');
    } else {
      nameEl.textContent = '이름';
      nameEl.classList.add('is-empty');
    }
    nameEl.classList.toggle('is-long', horizontal ? name.length > 6 : name.length > 4);

    if (org) {
      orgEl.textContent = org;
      orgEl.hidden = false;
      orgEl.classList.remove('is-empty');
      orgEl.classList.toggle('is-long', horizontal ? org.length > 12 : org.length > 9);
    } else {
      orgEl.textContent = '';
      orgEl.hidden = true;
    }

    var warn = $('#env-warn');
    if (state.sit === 'funeral') {
      warn.hidden = false;
      warn.textContent = '🕯️ 장례식 봉투는 흰 봉투에 검은 글씨로 쓰고 붉은색 펜은 피합니다. 축하용 봉투(祝結婚 등)를 가져가지 않도록 문구를 꼭 확인하시기 바랍니다.';
    } else {
      warn.hidden = true;
    }
  }

  /* ---------- 캔버스로 봉투 앞·뒷면 고해상도 PNG 만들기 ---------- */
  var SERIF_STACK = '"Noto Serif KR","Noto Serif CJK KR","Nanum Myeongjo","AppleMyungjo","Batang",serif';
  var SANS_STACK = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",sans-serif';

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawEnvelope(ctx, x, y, w, h, side) {
    // 종이 + 그림자
    ctx.save();
    ctx.shadowColor = 'rgba(24,20,12,.22)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#fffefb');
    g.addColorStop(0.55, '#fcf8ef');
    g.addColorStop(1, '#f8f2e4');
    ctx.fillStyle = g;
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#d9d0bd';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.stroke();

    // 안쪽 테두리
    ctx.strokeStyle = 'rgba(176,138,79,.38)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 18, y + 18, w - 36, h - 36);

    var text = phraseForScript();
    var horizontal = state.script === 'hangul-horizontal';
    var serif = state.script === 'hanja-vertical';

    if (side === 'front') {
      ctx.fillStyle = '#1a1712';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (!horizontal) {
        var chars = String(text).replace(/\s/g, '').split('');
        var n = chars.length;
        var fs = n <= 1 ? 112 : n === 2 ? 86 : n === 3 ? 70 : n === 4 ? 58 : 50;
        var gap = fs * 0.2;
        var total = n * fs + (n - 1) * gap;
        var startY = y + (h - total) / 2 + fs / 2;
        ctx.font = '700 ' + fs + 'px ' + (serif ? SERIF_STACK : SANS_STACK);
        chars.forEach(function (ch, i) {
          ctx.fillText(ch, x + w / 2, startY + i * (fs + gap));
        });
      } else {
        var len = String(text).length;
        var hfs = len <= 2 ? 70 : len === 3 ? 60 : len === 4 ? 54 : len === 5 ? 46 : 40;
        ctx.font = '800 ' + hfs + 'px ' + SANS_STACK;
        var maxW = w - 70;
        var tw = ctx.measureText(text).width;
        if (tw > maxW) {
          hfs = Math.floor(hfs * maxW / tw);
          ctx.font = '800 ' + hfs + 'px ' + SANS_STACK;
        }
        ctx.fillText(text, x + w / 2, y + h / 2);
      }
      return;
    }

    // 뒷면: 봉투 뚜껑 접힘선
    ctx.strokeStyle = '#d9d0bd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.lineTo(x + w / 2, y + h * 0.26);
    ctx.lineTo(x + w - 1, y + 1);
    ctx.stroke();

    var name = state.name.trim() || '이름';
    var org = state.org.trim();
    ctx.fillStyle = '#1a1712';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (!horizontal) {
      // 이름 세로 — 왼쪽 아래
      var nfs = name.length <= 3 ? 32 : name.length <= 5 ? 27 : 22;
      var ngap = nfs * 0.14;
      var nTotal = name.length * nfs + (name.length - 1) * ngap;
      var nStart = y + h - 46 - nTotal + nfs / 2;
      var nx = x + 50;
      ctx.font = '800 ' + nfs + 'px ' + SANS_STACK;
      for (var i = 0; i < name.length; i++) {
        ctx.fillText(name.charAt(i), nx, nStart + i * (nfs + ngap));
      }
      if (org) {
        var ofs = org.length <= 6 ? 21 : org.length <= 10 ? 18 : 15;
        var ogap = ofs * 0.12;
        var oTotal = org.length * ofs + (org.length - 1) * ogap;
        var oStart = y + h - 46 - oTotal + ofs / 2;
        var ox = nx + nfs / 2 + ofs + 14;
        ctx.font = '600 ' + ofs + 'px ' + SANS_STACK;
        ctx.fillStyle = '#4a4438';
        for (var j = 0; j < org.length; j++) {
          ctx.fillText(org.charAt(j), ox, oStart + j * (ofs + ogap));
        }
      }
    } else {
      // 가로쓰기 — 왼쪽 아래 이름, 그 위에 소속
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      var bh = y + h - 44;
      var hnfs = name.length <= 6 ? 28 : 22;
      ctx.font = '800 ' + hnfs + 'px ' + SANS_STACK;
      ctx.fillText(name, x + 40, bh);
      if (org) {
        var hofs = org.length <= 12 ? 18 : 15;
        ctx.font = '600 ' + hofs + 'px ' + SANS_STACK;
        ctx.fillStyle = '#4a4438';
        ctx.fillText(org, x + 40, bh - hnfs - 10);
      }
    }
  }

  function saveEnvelopePNG() {
    var name = state.name.trim();
    if (!name) {
      showToast('보내는 사람 이름을 먼저 입력하시기 바랍니다.');
      var el = $('#sender-name');
      if (el) el.focus();
      return;
    }
    var scale = 2;
    var W = 820, H = 760;
    var c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    var ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    // 배경
    ctx.fillStyle = '#f7f4ed';
    ctx.fillRect(0, 0, W, H);

    var eW = 300, eH = 600, eY = 92;
    drawEnvelope(ctx, 80, eY, eW, eH, 'front');
    drawEnvelope(ctx, 440, eY, eW, eH, 'back');

    // 라벨
    ctx.fillStyle = '#4a4438';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 19px ' + SANS_STACK;
    ctx.fillText('앞면 — 가운데 문구', 80 + eW / 2, 60);
    ctx.fillText('뒷면 — 왼쪽 아래 이름', 440 + eW / 2, 60);

    // 아래 캡션
    ctx.fillStyle = '#7c7466';
    ctx.font = '600 15px ' + SANS_STACK;
    ctx.fillText('번제로 (번거로움 ZERO) · 경조사비·봉투·문자 키트', W / 2, 726);
    ctx.font = '500 13px ' + SANS_STACK;
    ctx.fillText('일반 봉투(9×18cm)에 맞춰 인쇄한 뒤 봉투 밑에 대고 따라 쓰시기 바랍니다.', W / 2, 748);

    var sitName = SITS[state.sit].name;
    c.toBlob(function (blob) {
      if (!blob) {
        showToast('PNG를 만들지 못했습니다. 다시 시도하시기 바랍니다.');
        return;
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '경조사봉투_' + sitName + '_' + name + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      showToast('봉투 앞·뒷면 PNG를 저장했습니다.');
    }, 'image/png');
  }

  /* ======================================================================
     3. 문자 3초 완성
     ====================================================================== */
  function personalize(text) {
    var out = text;
    var to = state.to.trim();
    var from = state.from.trim();
    var formal = state.tone === 'formal';

    if (to) {
      var call;
      if (formal) {
        call = /님$/.test(to) ? to : to + '님';
      } else {
        call = to;
      }
      out = call + ', ' + out;
    }
    if (from) {
      out += '\n— ' + from + (formal ? ' 드림' : '');
    }
    return out;
  }

  function renderMessages() {
    var s = SITS[state.sit];
    $('#msg-sit-badge').textContent = s.emoji + ' ' + s.name;
    var mt = MTYPES[state.mtype];
    $('#mtype-note').textContent = mt.desc + (state.mtype === 'thanks' ? ' (' + s.thanksWord + '을 받은 ' + s.hostWord + ' 쪽에서 보내는 인사)' : '');

    var list = (MESSAGES[state.sit] && MESSAGES[state.sit][state.mtype] && MESSAGES[state.sit][state.mtype][state.tone]) || [];
    $('#msg-list').innerHTML = list.map(function (t, i) {
      var txt = personalize(t);
      var esc = txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return '<div class="msg-card">' +
        '<span class="msg-idx">' + (TONES[state.tone].label) + ' · ' + mt.short + ' ' + (i + 1) + '</span>' +
        '<p class="msg-text">' + esc + '</p>' +
        '<button type="button" class="msg-copy" data-idx="' + i + '" data-gc="gj_copy_msg" data-gc-title="경조사 문자 복사">📋 복사</button>' +
        '</div>';
    }).join('');
    // 복사 버튼이 텍스트를 다시 계산하지 않도록 원문 보관
    $('#msg-list').setAttribute('data-base', JSON.stringify(list));
  }

  /* ======================================================================
     이벤트
     ====================================================================== */
  function onSituationChange(id) {
    state.sit = id;
    state.phraseIdx = 0;
    setPressed('#sit-seg', 'data-sit', id);
    var s = SITS[id];
    var yesDesc = $('#attend-yes-desc');
    if (yesDesc) {
      var descMap = { wedding: '식사·자리 함께', funeral: '조문·자리 함께', dol: '식사·자리 함께', housewarming: '식사·자리 함께', opening: '방문·자리 함께' };
      yesDesc.textContent = descMap[id] || '자리 함께';
    }
    renderRegions();
    renderPhrases();
    renderMoney();
    renderEnvelope();
    renderMessages();
  }

  function bindEvents() {
    // 상황
    $('#sit-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-sit]') : null;
      if (!btn) return;
      onSituationChange(btn.getAttribute('data-sit'));
    });

    // 관계
    $('#rel-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-rel]') : null;
      if (!btn) return;
      state.rel = btn.getAttribute('data-rel');
      setPressed('#rel-seg', 'data-rel', state.rel);
      renderMoney();
    });

    // 친밀도
    $('#close-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-close]') : null;
      if (!btn) return;
      state.close = Number(btn.getAttribute('data-close'));
      setPressed('#close-seg', 'data-close', state.close);
      renderMoney();
    });

    // 참석 여부
    $('#attend-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-attend]') : null;
      if (!btn) return;
      state.attend = btn.getAttribute('data-attend');
      setPressed('#attend-seg', 'data-attend', state.attend);
      renderMoney();
    });

    // 지역
    $('#region-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-region]') : null;
      if (!btn) return;
      state.region = btn.getAttribute('data-region');
      setPressed('#region-seg', 'data-region', state.region);
      renderMoney();
    });

    // 추천 금액 복사
    $('#copy-rec-btn').addEventListener('click', function () {
      var c = calcMoney();
      var s = c.s;
      var attendTxt = state.attend === 'yes' ? s.attendYes : s.attendNo;
      var text = '[' + s.full + ' 추천 ' + s.moneyLabel + ']\n' +
        man(c.mid) + ' (' + won(c.mid) + ')\n' +
        '- 부담 없는 편: ' + man(c.low) + ' / 평균: ' + man(c.mid) + ' / 많이 내는 편: ' + man(c.high) + '\n' +
        '조건: ' + RELS[state.rel] + ' · ' + CLOSES[state.close] + ' · ' + attendTxt + ' · ' + c.region.label + '\n' +
        '이유: ' + buildReason(c) + '\n' +
        '※ 4만 원·9만 원은 피하는 매너 금액 기준입니다. (번제로 경조사 키트)';
      copyText(text).then(function () {
        showToast('추천 금액과 이유를 복사했습니다.');
      }).catch(function () {
        showToast('복사하지 못했습니다. 화면의 금액을 길게 눌러 복사하시기 바랍니다.');
      });
    });

    // 봉투 문구
    $('#phrase-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-phrase]') : null;
      if (!btn) return;
      state.phraseIdx = Number(btn.getAttribute('data-phrase'));
      renderPhrases();
      renderEnvelope();
    });

    // 표기 방식
    $('#script-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-script]') : null;
      if (!btn) return;
      state.script = btn.getAttribute('data-script');
      setPressed('#script-seg', 'data-script', state.script);
      renderEnvelope();
    });

    // 이름·소속
    $('#sender-name').addEventListener('input', function () {
      state.name = this.value;
      renderEnvelope();
    });
    $('#sender-org').addEventListener('input', function () {
      state.org = this.value;
      renderEnvelope();
    });

    // PNG 저장
    $('#save-png-btn').addEventListener('click', saveEnvelopePNG);

    // 문자 종류
    $('#mtype-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-mtype]') : null;
      if (!btn) return;
      state.mtype = btn.getAttribute('data-mtype');
      setPressed('#mtype-seg', 'data-mtype', state.mtype);
      renderMessages();
    });

    // 말투
    $('#tone-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-tone]') : null;
      if (!btn) return;
      state.tone = btn.getAttribute('data-tone');
      setPressed('#tone-seg', 'data-tone', state.tone);
      renderMessages();
    });

    // 받는 분·보내는 사람
    $('#msg-to').addEventListener('input', function () { state.to = this.value; renderMessages(); });
    $('#msg-from').addEventListener('input', function () { state.from = this.value; renderMessages(); });

    // 문자 복사 (목록 위임)
    $('#msg-list').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button.msg-copy') : null;
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-idx'));
      var base = [];
      try { base = JSON.parse(this.getAttribute('data-base') || '[]'); } catch (err) { base = []; }
      if (!base[idx]) return;
      var txt = personalize(base[idx]);
      copyText(txt).then(function () {
        showToast('문자를 복사했습니다. 카톡·문자에 붙여 넣으시기 바랍니다.');
      }).catch(function () {
        showToast('복사하지 못했습니다. 문장을 길게 눌러 복사하시기 바랍니다.');
      });
    });
  }

  function init() {
    renderRegions();
    renderPhrases();
    renderMoney();
    renderEnvelope();
    renderMessages();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
