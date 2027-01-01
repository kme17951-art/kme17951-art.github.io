/* ==========================================================================
   실손보험 청구 도우미 — 번제로 (번거로움 ZERO)
   · 2026년 기준 실손의료보험 1~5세대 표준 기준으로 예상 보험금을 계산합니다.
   · 모든 계산은 브라우저 안에서만 이루어지며 입력값을 서버로 보내지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function pct(r) { return (Math.round(r * 1000) / 10) + '%'; }

  /* ---------- 한글 금액 (예: 150000 → 십오만 오천 원) ---------- */
  function toKoreanAmount(value) {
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

  /* ---------- 상태 ---------- */
  var state = {
    gen: null,
    gen1Insurer: 'nonlife',
    gen1Min: 5000,
    gen2Type: 'sel1',
    gen3Type: 'std',
    gen5Rider: 'both',
    visit: 'outpatient',
    hospital: 'clinic',
    benefit: 0,
    nonBenefit: 0,
    gongdan: 0,
    nbKind: null,
    hasNbRider4: true,
    checked: {},
    visitDate: '',
    lastResult: null
  };

  var GEN_META = {
    1: {
      name: '1세대',
      title: '1세대 실손 (2009년 9월 이전 가입)',
      summary: '2009년 10월 표준화 이전에 팔린 <b>구 실손</b>입니다. 상품마다 조건이 달라서 증권의 ‘자기부담금’을 확인해야 합니다. 보통 손해보험사 상품은 자기부담(실손보험에서 내가 내는 몫)이 없고, 생명보험사 상품은 20%를 냅니다. 통원(병원에 다녀오는 진료)은 1회 5,000~10,000원을 먼저 뺍니다.',
      chips: ['손보 자기부담 0%', '생보 자기부담 20%', '통원 1회 5천~1만 원 공제', '재가입 없음'],
      warn: '1세대는 표준약관 이전 상품이라 회사·상품마다 조건이 다릅니다. 정확한 자기부담률·공제금액은 보험증권과 약관을 확인하시기 바랍니다.'
    },
    2: {
      name: '2세대',
      title: '2세대 실손 (2009년 10월 ~ 2017년 3월 가입)',
      summary: '2009년 10월 표준화 이후의 실손입니다. 급여(건강보험이 일부 내주는 진료비)와 비급여(건강보험이 안 내주는 진료비)를 합쳐 자기부담률을 적용하고, 통원(외래)은 1회 최소 공제금액(의원 1만 · 병원·종합 1만 5천 · 상급 2만 원, 약국 8천 원)을 뺍니다.',
      chips: ['급여·비급여 합산', '자기부담 10% 또는 20%', '통원 정액 공제', '입원 자기부담 연 200만 원 상한'],
      warn: '같은 2세대라도 가입 시기·상품에 따라 자기부담률과 통원 공제 방식이 다릅니다. 증권의 자기부담률을 확인해 아래 유형을 골라 주시기 바랍니다.'
    },
    3: {
      name: '3세대',
      title: '3세대 실손 (2017년 4월 ~ 2021년 6월 가입)',
      summary: '흔히 ‘착한 실손’이라고 부릅니다. 급여·비급여 자기부담률이 10% 또는 20%이고, 도수치료·비급여 주사·비급여 MRI 같은 3대 비급여(건강보험이 안 되는 고가 치료)는 따로 특약(추가 계약)으로 30%를 냅니다. 통원(외래)은 1회 최소 1만~2만 원, 약국은 8,000원을 뺍니다.',
      chips: ['급여 10~20% · 비급여 20%', '3대 비급여 특약 30% (통원 2만)', '통원 공제 의원 1만·병원 1.5만·상급 2만·약국 8천'],
      warn: '증권에 ‘자기부담 10%’(급여)로 적혀 있으면 선택형Ⅱ, ‘20%’면 표준형입니다.'
    },
    4: {
      name: '4세대',
      title: '4세대 실손 (2021년 7월 ~ 2026년 5월 5일 가입)',
      summary: '급여(주계약)와 비급여(특약)를 완전히 나눈 세대입니다. 급여는 내가 낸 급여 본인부담금의 20%, 비급여는 30%를 냅니다. 통원(외래)은 1회 최소 1만 원(병·의원) 또는 2만 원(종합·상급종합병원)을 급여에서, 3만 원을 비급여에서 먼저 뺍니다.',
      chips: ['급여 20%', '비급여 30%', '통원 최소공제 급여 1만·2만 / 비급여 3만', '통원 회당 한도 20만 원', '급여 입원 자기부담 연 200만 원 상한'],
      warn: '4세대는 비급여가 별도 특약입니다. 비급여 특약에 가입하지 않았다면 비급여 보험금은 0원입니다.'
    },
    5: {
      name: '5세대',
      title: '5세대 실손 (2026년 5월 6일 이후 가입)',
      summary: '2026년 5월 6일부터 판매하는 새 실손입니다. 급여는 입원 20%, 통원은 건강보험 본인부담률·20%·최소 공제(병·의원 1만 / 종합·상급 2만 원) 중 가장 큰 금액을 냅니다. 비급여는 중증 비급여(암·뇌혈관·심장질환·희귀난치질환 등 산정특례 대상 질환 치료)와 비중증 비급여(그 외)로 나뉘어 각각 30%·50%를 내고, 통원은 3만·5만 원 중 큰 금액을 뺍니다.',
      chips: ['급여 입원 20% · 통원 건보율 연동', '중증 비급여 30% (통원 3만)', '비중증 비급여 50% (통원 5만)', '통원 회당 한도 20만 원'],
      warn: '5세대는 비급여 특약1(중증)·특약2(비중증)를 따로 가입할 수 있습니다. 특약2에서 도수치료·체외충격파·비급여 주사는 보장되지 않습니다.'
    }
  };

  /* ---------- 유틸 ---------- */
  function eachEl(sel, fn) { $$(sel).forEach(fn); }
  function setPressed(container, attr, value) {
    var root = typeof container === 'string' ? $(container) : container;
    if (!root) return;
    $$('[' + attr + ']', root).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(value)));
    });
  }

  /* ---------- 1. 세대 상세 렌더 ---------- */
  function chipGroup(title, hint, key, options, current) {
    var plain = title.replace(/<[^>]+>/g, '');
    return '<div class="gd-sub">' +
      '<p class="gd-sub-title">' + title + (hint ? ' <span>' + hint + '</span>' : '') + '</p>' +
      '<div class="sub-chips" role="group" aria-label="' + plain + '">' +
      options.map(function (o) {
        var on = String(o.value) === String(current);
        return '<button type="button" class="sub-btn" data-subkey="' + key + '" data-subval="' + o.value + '" aria-pressed="' + on + '" data-gc="silson_subtype" data-gc-title="실손 세부 유형: ' + plain + ' ' + String(o.label).replace(/<[^>]+>/g, '') + '">' +
          o.label + (o.small ? '<small>' + o.small + '</small>' : '') + '</button>';
      }).join('') +
      '</div></div>';
  }

  function renderGenDetail() {
    var box = $('#gen-detail');
    if (!state.gen) {
      box.innerHTML = '<p class="gd-placeholder">👆 위에서 <b>내 실손보험 세대</b>를 골라 주시기 바랍니다. 세대를 모르면 <b>가입 연월</b>을 넣으면 자동으로 찾아드립니다.</p>';
      return;
    }
    var m = GEN_META[state.gen];
    var html = '<div class="gd-head">' +
      '<span class="gd-badge">' + m.name + '</span>' +
      '<div class="gd-headtext"><h3 class="gd-title">' + m.title + '</h3>' +
      '<p class="gd-sum">' + m.summary + '</p></div></div>' +
      '<div class="gd-chips">' + m.chips.map(function (c) { return '<span class="gd-chip">' + c + '</span>'; }).join('') + '</div>';

    if (state.gen === 1) {
      html += chipGroup('보험사 종류', '(증권의 회사 이름)', 'gen1Insurer', [
        { value: 'nonlife', label: '손해보험사', small: '자기부담 0%' },
        { value: 'life', label: '생명보험사', small: '자기부담 20%' }
      ], state.gen1Insurer);
      if (state.gen1Insurer === 'nonlife') {
        html += chipGroup('통원 1회 공제금액', '(증권 확인)', 'gen1Min', [
          { value: '5000', label: '5,000원', small: '대표적인 금액' },
          { value: '10000', label: '10,000원', small: '일부 상품' }
        ], state.gen1Min);
        html += '<p class="gd-sub-note">1세대 손해보험사 상품은 통원 공제금액이 상품마다 5,000원 또는 10,000원 정도입니다. 입원은 자기부담 없이 보상합니다.</p>';
      } else {
        html += '<p class="gd-sub-note">생명보험사 1세대는 대표 상품 기준으로 <b>통원 공제금액(5,000원, 처방조제 3,000원)을 뺀 뒤 남은 금액의 80%</b>를 보상합니다(20% 자기부담). 약관마다 다를 수 있습니다.</p>';
      }
    } else if (state.gen === 2) {
      html += chipGroup('가입 유형', '(증권의 자기부담률)', 'gen2Type', [
        { value: 'sel1', label: '선택형Ⅰ', small: '급여·비급여 10%' },
        { value: 'std', label: '표준형', small: '급여·비급여 20%' },
        { value: 'sel2', label: '선택형Ⅱ', small: '급여 10% · 비급여 20%' }
      ], state.gen2Type);
      html += '<p class="gd-sub-note">' + (state.gen2Type === 'sel1'
        ? '선택형Ⅰ은 통원에서 비율 대신 <b>병원 규모별 정액</b>(의원 1만 · 병원·종합 1만 5천 · 상급 2만 · 약국 8천 원)만 공제합니다.'
        : '통원은 <b>자기부담률을 곱한 금액과 최소 공제금액 중 큰 금액</b>을 뺍니다. (의원 1만 · 병원·종합 1만 5천 · 상급 2만 · 약국 8천 원)') + '</p>';
    } else if (state.gen === 3) {
      html += chipGroup('가입 유형', '(증권의 자기부담률)', 'gen3Type', [
        { value: 'std', label: '표준형', small: '급여·비급여 20%' },
        { value: 'sel2', label: '선택형Ⅱ', small: '급여 10% · 비급여 20%' }
      ], state.gen3Type);
      html += '<p class="gd-sub-note">통원은 <b>자기부담률을 곱한 금액과 최소 공제금액 중 큰 금액</b>을 뺍니다. (의원 1만 · 병원·종합 1만 5천 · 상급 2만 · 약국 8천 원)</p>';
    } else if (state.gen === 5) {
      html += chipGroup('가입한 비급여 특약', '(증권의 특약 목록)', 'gen5Rider', [
        { value: 'both', label: '중증 + 비중증 모두', small: '특약1 + 특약2' },
        { value: 'severe', label: '중증만', small: '특약1' },
        { value: 'nonsevere', label: '비중증만', small: '특약2' },
        { value: 'none', label: '비급여 특약 없음', small: '주계약 급여만' }
      ], state.gen5Rider);
    }
    html += '<p class="gd-warn">⚠️ ' + m.warn + '</p>';
    box.innerHTML = html;
  }

  /* ---------- 2. 병원 선택·조건부 블록 ---------- */
  function hospitalOptions() {
    var g = state.gen;
    if (!g || g === 1 || state.visit === 'inpatient') return [];
    if (state.visit === 'pharmacy') {
      if (g === 2 || g === 3) return [];
      return [
        { id: 'clinic', label: '병·의원 + 약국', small: '최소 공제 1만 원' },
        { id: 'tertiary', label: '종합·상급종합 + 약국', small: '최소 공제 2만 원' }
      ];
    }
    if (g === 2 || g === 3) {
      return [
        { id: 'clinic', label: '의원', small: '최소 공제 1만 원' },
        { id: 'hospital', label: '병원·종합병원', small: '최소 공제 1만 5천 원' },
        { id: 'tertiary', label: '상급종합병원', small: '최소 공제 2만 원' }
      ];
    }
    return [
      { id: 'clinic', label: '병·의원', small: '최소 공제 1만 원' },
      { id: 'tertiary', label: '종합·상급종합병원', small: '최소 공제 2만 원' }
    ];
  }

  function renderHospital() {
    var block = $('#hospital-block');
    var seg = $('#hospital-seg');
    var note = $('#hospital-note');
    var vnote = $('#visit-note');
    var g = state.gen;
    if (!g) { block.hidden = true; vnote.hidden = true; return; }
    var opts = hospitalOptions();
    if (opts.length) {
      if (!opts.some(function (o) { return o.id === state.hospital; })) state.hospital = opts[0].id;
      block.hidden = false;
      vnote.hidden = true;
      $('#hospital-title').innerHTML = state.visit === 'pharmacy'
        ? '처방전을 받은 병원은 어디입니까? <span>(같은 날 외래와 합쳐 1회로 계산합니다)</span>'
        : '어떤 병원입니까? <span>(통원 최소 공제금액이 다릅니다)</span>';
      seg.innerHTML = opts.map(function (o) {
        return '<button type="button" class="seg-btn" data-hospital="' + o.id + '" aria-pressed="' + (o.id === state.hospital) + '" data-gc="silson_hospital" data-gc-title="병원 규모: ' + o.label + '"><b>' + o.label + '</b><small>' + o.small + '</small></button>';
      }).join('');
      note.textContent = state.visit === 'pharmacy'
        ? '4·5세대는 같은 날 같은 병원의 외래와 약국을 합쳐 통원 1회로 계산합니다. 처방전을 받은 병원 종류를 골라 주시기 바랍니다.'
        : (state.gen === 2 || state.gen === 3
          ? '2·3세대는 의원 1만 원, 병원·종합병원 1만 5천 원, 상급종합병원 2만 원을 최소 공제금액으로 뺍니다.'
          : '4·5세대는 병원 규모에 따라 최소 공제금액이 1만 원(병·의원) 또는 2만 원(종합·상급종합병원)입니다.');
    } else {
      block.hidden = true;
      vnote.hidden = false;
      if (state.gen === 1) {
        vnote.textContent = '1세대는 병원 규모와 상관없이 약관에 정한 1회 공제금액을 뺍니다. (위에서 공제금액을 골라 주시기 바랍니다)';
      } else if (state.visit === 'inpatient') {
        vnote.textContent = '입원(병원에 묵으며 받은 치료)은 최소 공제금액 없이 자기부담률만 적용합니다.';
      } else if (state.visit === 'pharmacy') {
        vnote.textContent = '2·3세대 약국(처방조제)은 1회 8,000원을 뺍니다.';
      } else {
        vnote.textContent = '';
        vnote.hidden = true;
      }
    }
  }

  function nbKindDefaultFor(gen) {
    if (gen === 3) return 'general';
    if (gen === 5) return 'nonsevere';
    return null;
  }

  function renderNbKind() {
    var block = $('#nb-kind-block');
    var g = state.gen;
    var nb = state.nonBenefit;
    if (!g || nb <= 0 || (g !== 3 && g !== 4 && g !== 5)) {
      block.hidden = true;
      block.innerHTML = '';
      return;
    }
    block.hidden = false;
    var html = '';
    if (g === 3) {
      if (!state.nbKind || ['general', 'three', 'none'].indexOf(state.nbKind) < 0) state.nbKind = 'general';
      html += '<p class="nb-kind-title">이번 비급여는 어느 쪽입니까?<span>일반 비급여와 3대 비급여는 공제 방식이 다릅니다</span></p>' +
        '<div class="sub-chips" role="group" aria-label="3세대 비급여 종류">' +
        subBtn('nbKind', 'general', '일반 비급여 (20%)', '자기부담 20% · 통원 최소 공제 병원별 1만~2만 원', state.nbKind) +
        subBtn('nbKind', 'three', '3대 비급여 · 특약 가입 (30%)', '도수치료·체외충격파·증식치료, 비급여 주사, 비급여 MRI — 통원 최소 2만 원', state.nbKind) +
        subBtn('nbKind', 'none', '3대 비급여 · 특약 없음 (0원)', '특약에 가입하지 않았으면 보험금 없음', state.nbKind) +
        '</div>' +
        '<p class="nb-note">3대 비급여는 2017년 4월부터 따로 특약으로 팔았습니다. 증권의 특약 목록에 없으면 보상되지 않습니다.</p>';
      if (state.nbKind === 'none') {
        html += '<p class="nb-warn">⚠️ 3대 비급여 특약이 없으면 이 비급여는 0원으로 계산됩니다.</p>';
      }
    } else if (g === 4) {
      html += '<p class="nb-kind-title">비급여 특약에 가입했습니까?<span>4세대 비급여는 별도 특약입니다</span></p>' +
        '<div class="sub-chips" role="group" aria-label="4세대 비급여 특약 가입 여부">' +
        subBtn('hasNbRider4', 'true', '가입함 (30%)', '통원 최소 공제 3만 원', String(state.hasNbRider4)) +
        subBtn('hasNbRider4', 'false', '미가입 (0원)', '비급여 보험금 없음', String(state.hasNbRider4)) +
        '</div>';
      if (!state.hasNbRider4) {
        html += '<p class="nb-warn">⚠️ 비급여 특약에 가입하지 않았으면 이 비급여는 0원으로 계산됩니다.</p>';
      }
    } else if (g === 5) {
      if (state.nbKind !== 'severe' && state.nbKind !== 'nonsevere') state.nbKind = 'nonsevere';
      var kind = state.nbKind;
      var covered = kind === 'severe'
        ? (state.gen5Rider === 'both' || state.gen5Rider === 'severe')
        : (state.gen5Rider === 'both' || state.gen5Rider === 'nonsevere');
      html += '<p class="nb-kind-title">이번 비급여는 어느 쪽입니까?<span>치료비 금액이 아니라 ‘산정특례 대상 질환’인지로 나뉩니다</span></p>' +
        '<div class="sub-chips" role="group" aria-label="5세대 비급여 종류">' +
        subBtn('nbKind', 'severe', '중증 비급여 (30%)', '암·뇌혈관·심장질환·희귀난치질환 등 산정특례 대상 질환 치료 — 통원 최소 3만 원', kind) +
        subBtn('nbKind', 'nonsevere', '비중증 비급여 (50%)', '그 외 비급여 — 통원 최소 5만 원', kind) +
        '</div>' +
        '<p class="nb-note">도수치료·체외충격파·비급여 주사는 비중증 비급여(특약2)에서 보장되지 않습니다. (중증 질환 치료라면 특약1에서 보장)</p>';
      if (!covered) {
        html += '<p class="nb-warn">⚠️ 가입하신 비급여 특약(' + riderShort(state.gen5Rider) + ')에는 이 비급여가 없어 0원으로 계산됩니다.</p>';
      }
    }
    block.innerHTML = html;
  }

  function riderShort(v) {
    if (v === 'both') return '중증+비중증';
    if (v === 'severe') return '중증만';
    if (v === 'nonsevere') return '비중증만';
    return '비급여 특약 없음';
  }

  function subBtn(key, val, label, small, current) {
    var on = String(val) === String(current);
    return '<button type="button" class="sub-btn" data-nbkey="' + key + '" data-nbval="' + val + '" aria-pressed="' + on + '" data-gc="silson_nb_kind" data-gc-title="비급여 유형: ' + label.replace(/<[^>]+>/g, '') + '">' +
      label + (small ? '<small>' + small + '</small>' : '') + '</button>';
  }

  function updateGongdan() {
    var box = $('#gongdan-box');
    var show = state.gen === 5 && state.visit === 'outpatient' && state.benefit > 0;
    box.hidden = !show;
    var hint = $('#gongdan-hint');
    if (!show) return;
    if (state.gongdan > 0) {
      var rate = state.benefit / (state.benefit + state.gongdan);
      hint.classList.add('is-hit');
      hint.innerHTML = '건강보험 본인부담률 = ' + fmt(state.benefit) + ' ÷ (' + fmt(state.benefit) + ' + ' + fmt(state.gongdan) + ') = <b>' + pct(rate) + '</b> → 이 비율도 비교합니다.';
    } else {
      hint.classList.remove('is-hit');
      hint.innerHTML = '영수증의 ‘공단부담금’을 넣으면 5세대 급여 통원에서 <b>건강보험 본인부담률</b>(급여 본인부담금 ÷ (본인부담금 + 공단부담금))까지 비교합니다. 비워 두면 20%와 최소 공제금액만 비교합니다.';
    }
  }

  /* ---------- 3. 계산 ---------- */
  function minOutFor() {
    var g = state.gen;
    if (state.visit === 'inpatient') return 0;
    if (g === 1) return state.gen1Min;
    if (g === 2 || g === 3) {
      if (state.visit === 'pharmacy') return 8000;
      return state.hospital === 'clinic' ? 10000 : state.hospital === 'hospital' ? 15000 : 20000;
    }
    return state.hospital === 'tertiary' ? 20000 : 10000;
  }

  function visitLabel() {
    if (state.visit === 'inpatient') return '입원';
    if (state.visit === 'pharmacy') {
      if (state.gen === 4 || state.gen === 5) {
        return '약국 · ' + (state.hospital === 'tertiary' ? '종합·상급종합 + 약국' : '병·의원 + 약국');
      }
      return '약국(처방조제)';
    }
    var h = '';
    if (state.gen === 2 || state.gen === 3) {
      h = state.hospital === 'clinic' ? '의원' : state.hospital === 'hospital' ? '병원·종합병원' : '상급종합병원';
    } else if (state.gen === 4 || state.gen === 5) {
      h = state.hospital === 'tertiary' ? '종합·상급종합병원' : '병·의원';
    }
    return '통원' + (h ? ' · ' + h : '');
  }

  function makeRow(key, name, sub, paid, deduction, benefit, reason) {
    deduction = Math.max(0, Math.min(paid, Math.round(deduction)));
    benefit = Math.max(0, Math.round(benefit));
    if (deduction + benefit !== paid) benefit = paid - deduction;
    return { key: key, name: name, sub: sub, paid: paid, deduction: deduction, benefit: benefit, reason: reason, capCut: 0 };
  }

  function applyRowCap(row, cap) {
    if (row.benefit > cap) {
      var cut = row.benefit - cap;
      row.benefit = cap;
      row.deduction += cut;
      row.capCut += cut;
      row.reason += ' 다만 통원 1회 한도 ' + won(cap) + '이 적용돼 예상 보험금이 ' + won(cap) + '으로 줄었습니다.';
    }
    return row;
  }

  function applySharedCap(rows, cap) {
    var sum = rows.reduce(function (a, r) { return a + r.benefit; }, 0);
    if (sum <= cap) return;
    var cut = sum - cap;
    for (var i = rows.length - 1; i >= 0 && cut > 0; i--) {
      var take = Math.min(rows[i].benefit, cut);
      if (take <= 0) continue;
      rows[i].benefit -= take;
      rows[i].deduction += take;
      rows[i].capCut += take;
      cut -= take;
      rows[i].reason += ' 다만 통원 1회 한도 ' + won(cap) + '이 적용돼, 한도를 넘는 ' + won(take) + '은 지급되지 않습니다.';
    }
  }

  function compute() {
    var g = state.gen;
    var n = state.benefit;
    var nb = state.nonBenefit;
    var total = n + nb;
    if (!g || total <= 0) return null;

    var rows = [];
    var isIn = state.visit === 'inpatient';
    var isOut = !isIn;

    /* ---- 1세대 ---- */
    if (g === 1) {
      var life = state.gen1Insurer === 'life';
      var label = (n > 0 && nb > 0) ? '급여 + 비급여 합산' : (n > 0 ? '급여' : '비급여');
      var sub = life ? '생명보험사 · 자기부담 20%' : '손해보험사 · 자기부담 0%';
      if (isIn) {
        if (!life) {
          rows.push(makeRow('all', label, sub, total, 0, total,
            '1세대 손해보험사 상품은 입원(병원에 묵으며 받은 치료)비를 자기부담 없이 전액 보상합니다. (상품별로 다를 수 있습니다)'));
        } else {
          var d1 = Math.round(total * 0.2);
          rows.push(makeRow('all', label, sub, total, d1, total - d1,
            '1세대 생명보험사 상품은 입원비의 20%(' + won(d1) + ')를 공제하고 80%(' + won(total - d1) + ')를 보상합니다.'));
        }
      } else {
        var m1 = (state.visit === 'pharmacy' && life) ? 3000 : state.gen1Min;
        if (!life) {
          var ded1 = Math.min(total, m1);
          var ben1 = total - ded1;
          var r1 = ded1 >= total
            ? '낸 병원비 ' + won(total) + '이 1세대 통원 공제금액 ' + won(m1) + '보다 적거나 같아서 공제금액 빼고 0원입니다.'
            : '1세대 손해보험사는 통원 1회마다 ' + won(m1) + '을 빼고 돌려줍니다. (' + won(total) + ' − ' + won(ded1) + ' = ' + won(ben1) + ')';
          rows.push(makeRow('all', label, '손해보험사 · 1회 공제 ' + won(m1), total, ded1, ben1, r1));
        } else {
          if (total <= m1) {
            rows.push(makeRow('all', label, '생명보험사 · 공제 후 80%', total, total, 0,
              '낸 병원비 ' + won(total) + '이 1세대 생명보험사 통원 공제금액 ' + won(m1) + '보다 적거나 같아서 공제금액 빼고 0원입니다.'));
          } else {
            var ben1b = Math.round((total - m1) * 0.8);
            var ded1b = total - ben1b;
            rows.push(makeRow('all', label, '생명보험사 · 공제 후 80%', total, ded1b, ben1b,
              '1세대 생명보험사는 통원 공제금액 ' + won(m1) + '을 빼고 남은 ' + won(total - m1) + '의 80%(20% 자기부담)를 보상해 ' + won(ben1b) + '을 받습니다.'));
          }
        }
      }
    }

    /* ---- 2·3세대 (급여·비급여 합산 구조) ---- */
    else if (g === 2 || g === 3) {
      var rg, rb, subLabel;
      if (g === 2) {
        if (state.gen2Type === 'sel1') { rg = 0.10; rb = 0.10; subLabel = '선택형Ⅰ · 자기부담 10%'; }
        else if (state.gen2Type === 'std') { rg = 0.20; rb = 0.20; subLabel = '표준형 · 자기부담 20%'; }
        else { rg = 0.10; rb = 0.20; subLabel = '선택형Ⅱ · 급여 10% · 비급여 20%'; }
      } else {
        if (state.gen3Type === 'sel2') { rg = 0.10; rb = 0.20; subLabel = '선택형Ⅱ · 급여 10% · 비급여 20%'; }
        else { rg = 0.20; rb = 0.20; subLabel = '표준형 · 자기부담 20%'; }
      }
      var fixedOnly = (g === 2 && state.gen2Type === 'sel1');
      var sepThree = (g === 3 && state.nbKind === 'three');
      var threeNone = (g === 3 && state.nbKind === 'none');
      var mainNb = (sepThree || threeNone) ? 0 : nb;
      var minOut23 = minOutFor();

      if (isIn) {
        if (n > 0) {
          var dn23 = Math.round(n * rg);
          rows.push(makeRow('benefit', '급여', '자기부담 ' + pct(rg), n, dn23, n - dn23,
            '입원(병원에 묵으며 받은 치료) 급여 ' + won(n) + '은 최소 공제 없이 자기부담 ' + pct(rg) + '인 ' + won(dn23) + '을 빼고 ' + won(n - dn23) + '을 받습니다.'));
        }
        if (mainNb > 0) {
          var db23 = Math.round(nb * rb);
          rows.push(makeRow('nonbenefit', '비급여', '자기부담 ' + pct(rb), nb, db23, nb - db23,
            '입원 비급여 ' + won(nb) + '은 자기부담 ' + pct(rb) + '인 ' + won(db23) + '을 빼고 ' + won(nb - db23) + '을 받습니다.'));
        }
        if ((sepThree || threeNone) && nb > 0) {
          if (threeNone) {
            rows.push(makeRow('nonbenefit-three', '비급여 · 3대 비급여', '특약 미가입', nb, nb, 0,
              '3대 비급여(도수치료·체외충격파·증식치료, 비급여 주사, 비급여 MRI) 특약에 가입하지 않았으면 이 비급여는 공제금액 빼고 0원입니다.'));
          } else {
            var d3i = Math.round(nb * 0.30);
            rows.push(makeRow('nonbenefit-three', '비급여 · 3대 비급여', '특약 자기부담 30%', nb, d3i, nb - d3i,
              '3대 비급여 특약은 입원 비급여 ' + won(nb) + '의 30%인 ' + won(d3i) + '을 빼고 ' + won(nb - d3i) + '을 받습니다.'));
          }
        }
      } else {
        var mainPaid = n + mainNb;
        if (mainPaid > 0) {
          var isCombo = (n > 0 && mainNb > 0);
          var rowName = isCombo ? '급여 + 비급여 합산' : (n > 0 ? '급여' : '비급여');
          var rowSub = subLabel + ' · ' + (fixedOnly ? '정액 공제 ' + won(minOut23) : '최소 공제 ' + won(minOut23));
          var rateTxt = isCombo ? ('급여 ' + pct(rg) + ' + 비급여 ' + pct(rb)) : (n > 0 ? pct(rg) : pct(rb));
          var ded23, ben23, rsn23;
          if (fixedOnly) {
            ded23 = Math.min(mainPaid, minOut23);
            ben23 = mainPaid - ded23;
            rsn23 = ded23 >= mainPaid
              ? rowName + ' ' + won(mainPaid) + '이 통원 최소 공제금액 ' + won(minOut23) + '보다 적거나 같아서 공제금액 빼고 0원입니다.'
              : '2세대 선택형Ⅰ은 통원에서 비율 없이 정액 ' + won(minOut23) + '만 빼고 ' + won(ben23) + '을 받습니다.';
          } else {
            var rateDed = Math.round(n * rg + mainNb * rb);
            ded23 = Math.min(mainPaid, Math.max(rateDed, minOut23));
            ben23 = mainPaid - ded23;
            if (ben23 <= 0) {
              rsn23 = rowName + ' ' + won(mainPaid) + '이 최소 공제금액 ' + won(minOut23) + '보다 적거나 같아서 공제금액 빼고 0원입니다.';
            } else if (minOut23 > rateDed) {
              rsn23 = rowName + ' ' + won(mainPaid) + '은 자기부담(' + rateTxt + ') ' + won(rateDed) + '보다 최소 공제금액 ' + won(minOut23) + '이 더 커서 ' + won(ded23) + '을 빼고 ' + won(ben23) + '을 받습니다.';
            } else {
              rsn23 = rowName + ' ' + won(mainPaid) + '의 자기부담(' + rateTxt + ') ' + won(rateDed) + '이 최소 공제금액 ' + won(minOut23) + '보다 크거나 같아서 ' + won(ded23) + '을 빼고 ' + won(ben23) + '을 받습니다.';
            }
          }
          rows.push(makeRow('main', rowName, rowSub, mainPaid, ded23, ben23, rsn23));
        }
        if ((sepThree || threeNone) && nb > 0) {
          if (threeNone) {
            rows.push(makeRow('nonbenefit-three', '비급여 · 3대 비급여', '특약 미가입', nb, nb, 0,
              '3대 비급여 특약에 가입하지 않았으면 이 비급여 ' + won(nb) + '은 공제금액 빼고 0원입니다.'));
          } else {
            var rate3 = Math.round(nb * 0.30);
            var ded3 = Math.min(nb, Math.max(rate3, 20000));
            var ben3 = nb - ded3;
            var rsn3;
            if (ben3 <= 0) rsn3 = '3대 비급여 ' + won(nb) + '이 최소 공제금액 ' + won(20000) + '보다 적거나 같아서 공제금액 빼고 0원입니다.';
            else if (20000 > rate3) rsn3 = '3대 비급여 통원은 자기부담 30%(' + won(rate3) + ')보다 최소 공제금액 ' + won(20000) + '이 더 커서 ' + won(ded3) + '을 빼고 ' + won(ben3) + '을 받습니다.';
            else rsn3 = '3대 비급여 통원은 자기부담 30%인 ' + won(rate3) + '이 최소 공제금액 ' + won(20000) + '보다 크거나 같아서 ' + won(ded3) + '을 빼고 ' + won(ben3) + '을 받습니다.';
            rows.push(makeRow('nonbenefit-three', '비급여 · 3대 비급여', '특약 자기부담 30% · 최소 공제 2만 원', nb, ded3, ben3, rsn3));
          }
        }
        applySharedCap(rows, 300000);
      }
    }

    /* ---- 4세대 ---- */
    else if (g === 4) {
      var minOut4 = minOutFor();
      if (n > 0) {
        if (isIn) {
          var d4n = Math.round(n * 0.20);
          rows.push(makeRow('benefit', '급여', '입원 자기부담 20%', n, d4n, n - d4n,
            '4세대 급여 입원은 최소 공제 없이 자기부담 20%인 ' + won(d4n) + '을 빼고 ' + won(n - d4n) + '을 받습니다. (연간 자기부담 200만 원 상한은 계산에 넣지 않았습니다)'));
        } else {
          var r20 = Math.round(n * 0.20);
          var d4n2 = Math.min(n, Math.max(r20, minOut4));
          var b4n2 = n - d4n2;
          var rsn4n;
          if (b4n2 <= 0) rsn4n = '급여 통원 ' + won(n) + '이 최소 공제금액 ' + won(minOut4) + '보다 적거나 같아서 공제금액 빼고 0원입니다.';
          else if (minOut4 > r20) rsn4n = '급여 통원 ' + won(n) + '은 자기부담 20%(' + won(r20) + ')보다 최소 공제금액 ' + won(minOut4) + '이 더 커서 ' + won(d4n2) + '을 빼고 ' + won(b4n2) + '을 받습니다.';
          else rsn4n = '급여 통원 ' + won(n) + '의 자기부담 20%인 ' + won(r20) + '이 최소 공제금액 ' + won(minOut4) + '보다 크거나 같아서 ' + won(d4n2) + '을 빼고 ' + won(b4n2) + '을 받습니다.';
          var row4n = makeRow('benefit', '급여', '자기부담 20% · 최소 공제 ' + won(minOut4), n, d4n2, b4n2, rsn4n);
          if (isOut) applyRowCap(row4n, 200000);
          rows.push(row4n);
        }
      }
      if (nb > 0) {
        if (!state.hasNbRider4) {
          rows.push(makeRow('nonbenefit', '비급여', '특약 미가입', nb, nb, 0,
            '4세대 비급여는 별도 특약입니다. 특약에 가입하지 않았으면 비급여 ' + won(nb) + '은 공제금액 빼고 0원입니다.'));
        } else if (isIn) {
          var d4b = Math.round(nb * 0.30);
          rows.push(makeRow('nonbenefit', '비급여', '특약 자기부담 30%', nb, d4b, nb - d4b,
            '4세대 비급여 입원은 자기부담 30%인 ' + won(d4b) + '을 빼고 ' + won(nb - d4b) + '을 받습니다.'));
        } else {
          var r30 = Math.round(nb * 0.30);
          var d4b2 = Math.min(nb, Math.max(r30, 30000));
          var b4b2 = nb - d4b2;
          var rsn4b;
          if (b4b2 <= 0) rsn4b = '비급여 통원 ' + won(nb) + '이 최소 공제금액 ' + won(30000) + '보다 적거나 같아서 공제금액 빼고 0원입니다.';
          else if (30000 > r30) rsn4b = '비급여 통원 ' + won(nb) + '은 자기부담 30%(' + won(r30) + ')보다 최소 공제금액 ' + won(30000) + '이 더 커서 ' + won(d4b2) + '을 빼고 ' + won(b4b2) + '을 받습니다.';
          else rsn4b = '비급여 통원 ' + won(nb) + '의 자기부담 30%인 ' + won(r30) + '이 최소 공제금액 ' + won(30000) + '보다 크거나 같아서 ' + won(d4b2) + '을 빼고 ' + won(b4b2) + '을 받습니다.';
          var row4b = makeRow('nonbenefit', '비급여', '특약 자기부담 30% · 최소 공제 3만 원', nb, d4b2, b4b2, rsn4b);
          applyRowCap(row4b, 200000);
          rows.push(row4b);
        }
      }
    }

    /* ---- 5세대 ---- */
    else if (g === 5) {
      var minOut5 = minOutFor();
      if (n > 0) {
        if (isIn) {
          var d5n = Math.round(n * 0.20);
          rows.push(makeRow('benefit', '급여', '입원 자기부담 20%', n, d5n, n - d5n,
            '5세대 급여 입원은 최소 공제 없이 자기부담 20%인 ' + won(d5n) + '을 빼고 ' + won(n - d5n) + '을 받습니다. (연간 자기부담 200만 원 상한은 계산에 넣지 않았습니다)'));
        } else {
          var r20b = Math.round(n * 0.20);
          var gbRate = (state.gongdan > 0) ? n / (n + state.gongdan) : 0;
          var gbAmt = Math.round(n * gbRate);
          var cands = [
            { v: r20b, txt: '자기부담 20% ' + won(r20b) },
            { v: minOut5, txt: '최소 공제금액 ' + won(minOut5) }
          ];
          if (gbRate > 0) cands.push({ v: gbAmt, txt: '건강보험 본인부담률 ' + pct(gbRate) + ' ' + won(gbAmt) });
          var best = cands[0];
          cands.forEach(function (c) { if (c.v > best.v) best = c; });
          var d5n2 = Math.min(n, Math.round(best.v));
          var b5n2 = n - d5n2;
          var rsn5n;
          if (b5n2 <= 0) {
            rsn5n = '급여 통원 ' + won(n) + '이 가장 큰 공제금액 ' + won(d5n2) + '보다 적거나 같아서 공제금액 빼고 0원입니다.';
          } else {
            rsn5n = '5세대 급여 통원은 ' + cands.map(function (c) { return c.txt; }).join(', ') + ' 중 가장 큰 ' + won(d5n2) + '을 빼고 ' + won(b5n2) + '을 받습니다.' + (gbRate > 0 ? '' : ' (공단부담금을 넣으면 건강보험 본인부담률까지 비교해 더 정확해집니다)');
          }
          var row5n = makeRow('benefit', '급여', '자기부담 20%' + (gbRate > 0 ? ' · 건보 본인부담률 ' + pct(gbRate) : '') + ' · 최소 공제 ' + won(minOut5), n, d5n2, b5n2, rsn5n);
          if (isOut) applyRowCap(row5n, 200000);
          rows.push(row5n);
        }
      }
      if (nb > 0) {
        var kind = state.nbKind === 'severe' ? 'severe' : 'nonsevere';
        var rider = state.gen5Rider;
        var covered = kind === 'severe'
          ? (rider === 'both' || rider === 'severe')
          : (rider === 'both' || rider === 'nonsevere');
        var rate5 = kind === 'severe' ? 0.30 : 0.50;
        var min5 = kind === 'severe' ? 30000 : 50000;
        var kName = kind === 'severe' ? '비급여 · 중증 비급여' : '비급여 · 비중증 비급여';
        var kShort = kind === 'severe' ? '중증 비급여(특약1)' : '비중증 비급여(특약2)';
        if (!covered) {
          rows.push(makeRow('nonbenefit', kName, kShort + ' 미가입', nb, nb, 0,
            '가입하신 비급여 특약(' + riderShort(rider) + ')에 ' + kShort + '가 없어서 이 비급여 ' + won(nb) + '은 공제금액 빼고 0원입니다.'));
        } else if (isIn) {
          var d5b = Math.round(nb * rate5);
          rows.push(makeRow('nonbenefit', kName, kShort + ' · 입원 자기부담 ' + pct(rate5), nb, d5b, nb - d5b,
            '5세대 ' + kShort + ' 입원은 자기부담 ' + pct(rate5) + '인 ' + won(d5b) + '을 빼고 ' + won(nb - d5b) + '을 받습니다.' + (kind === 'nonsevere'
              ? ' (병·의원 입원 회당 300만 원 한도는 계산에 넣지 않았습니다)'
              : ' (상급·종합병원 입원 자기부담 연 500만 원 상한은 계산에 넣지 않았습니다)')));
        } else {
          var r5b = Math.round(nb * rate5);
          var d5b2 = Math.min(nb, Math.max(r5b, min5));
          var b5b2 = nb - d5b2;
          var rsn5b;
          if (b5b2 <= 0) rsn5b = kShort + ' 통원 ' + won(nb) + '이 최소 공제금액 ' + won(min5) + '보다 적거나 같아서 공제금액 빼고 0원입니다.';
          else if (min5 > r5b) rsn5b = kShort + ' 통원 ' + won(nb) + '은 자기부담 ' + pct(rate5) + '(' + won(r5b) + ')보다 최소 공제금액 ' + won(min5) + '이 더 커서 ' + won(d5b2) + '을 빼고 ' + won(b5b2) + '을 받습니다.';
          else rsn5b = kShort + ' 통원 ' + won(nb) + '의 자기부담 ' + pct(rate5) + '인 ' + won(r5b) + '이 최소 공제금액 ' + won(min5) + '보다 크거나 같아서 ' + won(d5b2) + '을 빼고 ' + won(b5b2) + '을 받습니다.';
          var row5b = makeRow('nonbenefit', kName, kShort + ' · 자기부담 ' + pct(rate5) + ' · 최소 공제 ' + won(min5), nb, d5b2, b5b2, rsn5b);
          applyRowCap(row5b, 200000);
          rows.push(row5b);
        }
      }
    }

    var totalPaid = 0, totalDed = 0, exp = 0;
    rows.forEach(function (r) { totalPaid += r.paid; totalDed += r.deduction; exp += r.benefit; });
    var zero = exp <= 0;
    var oneLiner;
    if (zero) {
      oneLiner = '낸 병원비 ' + won(totalPaid) + '에서 공제금액 ' + won(totalDed) + '을 빼면 0원입니다 — 이번 진료는 공제금액 빼고 0원입니다.';
    } else {
      oneLiner = '낸 병원비 ' + won(totalPaid) + ' 중 자기부담·최소 공제로 ' + won(totalDed) + '을 빼고 ' + won(exp) + '을 돌려받습니다.';
    }
    var vLabel = visitLabel();
    return {
      rows: rows,
      totalPaid: totalPaid,
      totalDeduction: totalDed,
      expected: exp,
      zero: zero,
      oneLiner: oneLiner,
      genTitle: GEN_META[g].title,
      genName: GEN_META[g].name,
      visitLabel: vLabel,
      basis: GEN_META[g].name + ' · ' + vLabel
    };
  }

  function renderResult() {
    var calc = compute();
    state.lastResult = calc;
    var empty = $('#result-empty');
    var body = $('#result-body');
    if (!calc) {
      empty.hidden = false;
      body.hidden = true;
      if (!state.gen && (state.benefit + state.nonBenefit) > 0) {
        empty.innerHTML = '병원비는 넣었습니다! <b>1단계</b>에서 내 실손보험 세대를 고르면 바로 계산됩니다.';
      } else {
        empty.innerHTML = '아직 계산할 내용이 없습니다. <b>1단계</b>에서 내 실손보험 세대를 고르고, <b>2단계</b>에 병원비를 넣으면 여기에 예상 금액이 나옵니다.';
      }
      return;
    }
    empty.hidden = true;
    body.hidden = false;

    $('#res-amount').textContent = fmt(calc.expected);
    $('#res-korean').textContent = toKoreanAmount(calc.expected);
    $('#result-hero').classList.toggle('is-zero', calc.zero);
    $('#res-verdict').innerHTML = calc.zero
      ? '<span class="v-badge is-zero">⚠️ 공제금액 빼고 0원</span><span class="v-text">이번 진료는 돌려받을 보험금이 없습니다</span>'
      : '<span class="v-badge is-ok">✓ 공제금액 빼고 0원 아님</span><span class="v-text">공제금액을 빼고 ' + won(calc.expected) + '을 돌려받습니다</span>';
    $('#res-oneline').textContent = calc.oneLiner;

    $('#res-breakdown').innerHTML = calc.rows.map(function (row) {
      var zeroCls = row.benefit <= 0 ? ' is-zero' : '';
      return '<li class="bd-row">' +
        '<div class="bd-top"><span class="bd-name">' + row.name + ' <small>' + row.sub + '</small></span>' +
        '<span class="bd-amount' + zeroCls + '">' + (row.benefit > 0 ? '+' : '') + won(row.benefit) + '</span></div>' +
        '<div class="bd-flow">' +
          '<span class="bf-chip">낸 돈 ' + won(row.paid) + '</span><span class="bf-arrow">→</span>' +
          '<span class="bf-chip is-ded">공제 ' + won(row.deduction) + '</span><span class="bf-arrow">→</span>' +
          '<span class="bf-chip ' + (row.benefit > 0 ? 'is-ben' : 'is-zero') + '">예상 보험금 ' + won(row.benefit) + '</span>' +
        '</div>' +
        '<p class="bd-reason">' + row.reason + '</p>' +
      '</li>';
    }).join('');

    $('#res-paid').textContent = won(calc.totalPaid);
    $('#res-deduction').textContent = won(calc.totalDeduction);
    $('#res-benefit').textContent = won(calc.expected);
    $('#res-note').textContent = '기준: ' + calc.basis + ' — 실제 지급액은 약관·특약·심사에 따라 달라질 수 있습니다. (연간 한도·자기부담 상한·면책·중복보험은 계산에 넣지 않았습니다.)';
  }

  /* ---------- 4. 준비 서류 체크리스트 ---------- */
  function buildChecklist() {
    var total = state.benefit + state.nonBenefit;
    var items = [];
    if (total <= 0) return items;

    items.push({ key: 'claim', title: '보험금 청구서', desc: '보험사 양식입니다. 보험사 앱·홈페이지에서 청구하면 화면 입력이 청구서를 대신합니다.', tag: '기본', tagClass: '' });
    items.push({ key: 'id', title: '청구인 신분증', desc: '본인 확인용입니다. 온라인 청구는 본인인증으로 대신하는 경우가 많습니다.', tag: '기본', tagClass: '' });
    items.push({ key: 'account', title: '보험금 받을 내 계좌', desc: '보험사에 등록된 계좌가 없을 때 필요합니다. (본인 명의 계좌)', tag: '기본', tagClass: '' });

    if (state.visit === 'pharmacy') {
      items.push({ key: 'pharm-receipt', title: '약제비 계산서·영수증', desc: '약국에서 받은 약제비 영수증입니다. 카드 매출전표는 급여·비급여 구분이 없어 인정되지 않습니다.', tag: '필수', tagClass: '' });
      items.push({ key: 'rx', title: '처방전 (환자보관용)', desc: '질병분류기호가 적힌 처방전이 있으면 청구와 진단명 확인에 도움이 됩니다.', tag: '있으면 유리', tagClass: 'is-opt' });
      if (state.nonBenefit > 0) items.push({ key: 'pharm-detail', title: '약제비 세부산정내역', desc: '비급여 약제가 있을 때 항목을 확인하는 서류입니다.', tag: '비급여', tagClass: 'is-opt' });
    } else if (state.visit === 'inpatient') {
      items.push({ key: 'receipt', title: '진료비 계산서·영수증', desc: '퇴원할 때 원무과에서 발급받습니다. 최초 1회 무료입니다.', tag: '필수', tagClass: '' });
      items.push({ key: 'detail', title: '진료비 세부내역서', desc: '급여·비급여 항목별 금액을 확인하는 서류입니다. 최초 1회 무료, 원무과에 요청하시기 바랍니다.', tag: '필수', tagClass: '' });
      if (total > 500000) {
        items.push({ key: 'dx', title: '진단서 (또는 입퇴원확인서)', desc: '진단명·입원기간이 적힌 서류입니다. 50만 원이 넘는 입원은 진단서가 원칙이고, 보험사가 추가 서류를 요청할 수 있습니다.', tag: '50만 원 초과', tagClass: 'is-warn' });
      } else {
        items.push({ key: 'admit', title: '입퇴원확인서 (진단명·입원기간 기재)', desc: '50만 원 이하 입원은 진단서 대신 입퇴원확인서·진료확인서로 대신할 수 있습니다. (발급 비용 상한 3,000원)', tag: '필수', tagClass: '' });
      }
      items.push({ key: 'surgery', title: '수술확인서·진단서 (수술한 경우)', desc: '수술을 받았다면 보험사가 수술확인서 등을 요청할 수 있습니다.', tag: '해당 시', tagClass: 'is-opt' });
    } else {
      items.push({ key: 'receipt', title: '진료비 계산서·영수증', desc: '카드 매출전표·현금영수증은 급여·비급여 구분이 없어 실손 청구 서류로 인정되지 않습니다.', tag: '필수', tagClass: '' });
      if (state.nonBenefit > 0 || total > 30000 || (state.gen && state.gen >= 3)) {
        items.push({
          key: 'detail', title: '진료비 세부내역서',
          desc: '급여·비급여 항목별 금액을 확인하는 서류입니다. 창구에 “실비 청구용 세부내역서”라고 하면 됩니다. 최초 1회 무료.' + (state.gen && state.gen >= 3 ? ' (2017년 4월 이후 가입한 실손은 통원에도 기본으로 챙깁니다)' : ''),
          tag: state.nonBenefit > 0 ? '비급여 포함' : '3만 원 초과', tagClass: ''
        });
      }
      if (total > 100000) {
        items.push({ key: 'dx', title: '진단명·질병코드가 적힌 서류', desc: '10만 원 초과 통원에 필요합니다. 진단서·소견서·진료확인서·처방전 등이 해당됩니다. 비싼 진단서(상한 2만 원)보다 질병분류기호가 적힌 처방전(무료)이나 진료확인서(상한 3,000원)로 되는지 보험사에 먼저 확인하시기 바랍니다.', tag: '10만 원 초과', tagClass: 'is-warn' });
      } else if (total > 30000) {
        items.push({ key: 'dx', title: '질병분류기호(KCD)가 적힌 처방전', desc: '3만 원 초과~10만 원 이하 통원은 질병분류기호가 적힌 처방전으로 진단명을 대신할 수 있습니다. (피부과·산부인과·비뇨기과·항문외과 등은 별도 확인)', tag: '3만 원 초과', tagClass: '' });
      }
      if (state.nonBenefit > 0) {
        items.push({ key: 'nonbenefit', title: '비급여 진료 서류 (소견서·검사결과지·진료기록)', desc: '도수치료·MRI·비급여 주사 등을 반복·고액으로 받았다면 보험사가 치료 필요성 소견서나 검사결과지를 요청할 수 있습니다.', tag: '비급여', tagClass: 'is-opt' });
      }
    }

    items.push({ key: 'silson24', title: '실손24 참여 병원·약국인지 확인', desc: '참여 기관이면 종이 서류 없이 전자 전송됩니다. 네이버 지도에서 ‘실손24’를 검색하거나 필터로 확인하시기 바랍니다. (2026년 9월 말 연계율 약 47.7%)', tag: '있으면 편리', tagClass: 'is-opt' });
    return items;
  }

  function buildDocsHint() {
    var total = state.benefit + state.nonBenefit;
    if (total <= 0) return '';
    var out = '';
    if (state.visit === 'pharmacy') {
      out = '약국(처방조제)은 <b>약제비 계산서·영수증</b>과 <b>처방전</b>을 챙기시기 바랍니다. 실손24 참여 약국이면 전자 전송도 됩니다.';
    } else if (state.visit === 'inpatient') {
      out = '입원은 <b>진료비 계산서·영수증</b>, <b>세부내역서</b>, <b>입퇴원확인서(또는 진단서)</b>가 기본입니다. 진료비 계산서·영수증과 세부내역서는 최초 1회 무료입니다.';
    } else {
      if (total <= 30000) out = '통원 3만 원 이하는 <b>영수증만으로 청구</b>할 수 있는 경우가 많습니다. 다만 비급여가 있거나 보험사가 요청하면 세부내역서가 필요합니다.';
      else if (total <= 100000) out = '3만 원 초과~10만 원 이하 통원은 <b>질병분류기호가 적힌 처방전</b>으로 진단명을 대신할 수 있습니다. 처방전을 2부 받아 두면 편합니다.';
      else out = '10만 원이 넘는 통원은 <b>진단명·질병코드가 적힌 서류</b>가 필요합니다. 비싼 진단서를 떼기 전에 처방전·진료확인서로 되는지 보험사에 먼저 확인하시기 바랍니다.';
      if (state.nonBenefit > 0) out += ' 비급여가 있으면 <b>진료비 세부내역서</b>를 꼭 챙기시기 바랍니다.';
    }
    return out;
  }

  function renderChecklist() {
    var items = buildChecklist();
    var list = $('#check-list');
    var progress = $('#docs-progress');
    var hint = $('#docs-hint');

    if (!items.length) {
      list.innerHTML = '<li><p class="check-empty">2단계에서 <b>병원비</b>를 넣으면 진료 유형·금액에 맞는 준비 서류를 자동으로 골라 드립니다.</p></li>';
      progress.hidden = true;
      hint.hidden = true;
      hint.innerHTML = '';
      return;
    }
    var keys = {};
    items.forEach(function (it) { keys[it.key] = true; });
    Object.keys(state.checked).forEach(function (k) { if (!keys[k]) delete state.checked[k]; });

    list.innerHTML = items.map(function (it) {
      var isChecked = !!state.checked[it.key];
      return '<li>' +
        '<label class="check-item' + (isChecked ? ' is-checked' : '') + '">' +
          '<input type="checkbox" data-key="' + it.key + '"' + (isChecked ? ' checked' : '') + '>' +
          '<span class="ci-box" aria-hidden="true"></span>' +
          '<span class="ci-body">' +
            '<span class="ci-top"><span class="ci-title">' + it.title + '</span>' +
            (it.tag ? '<em class="ci-tag ' + (it.tagClass || '') + '">' + it.tag + '</em>' : '') + '</span>' +
            '<span class="ci-desc">' + it.desc + '</span>' +
          '</span>' +
        '</label></li>';
    }).join('');

    progress.hidden = false;
    var done = items.filter(function (it) { return state.checked[it.key]; }).length;
    $('#dp-fill').style.width = Math.round(done / items.length * 100) + '%';
    $('#dp-text').textContent = done + ' / ' + items.length + ' 준비';
    hint.hidden = false;
    hint.innerHTML = buildDocsHint();
  }

  function updateChecklistProgress() {
    var items = buildChecklist();
    if (!items.length) return;
    var done = items.filter(function (it) { return state.checked[it.key]; }).length;
    $('#dp-fill').style.width = Math.round(done / items.length * 100) + '%';
    $('#dp-text').textContent = done + ' / ' + items.length + ' 준비';
  }

  /* ---------- 5. 소멸시효 ---------- */
  function fmtDateK(d) {
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  function initCutoff() {
    var t = new Date();
    var c = new Date(t.getFullYear() - 3, t.getMonth(), t.getDate());
    var el = $('#cutoff-date');
    if (el) el.textContent = fmtDateK(c);
  }

  function updateDeadline() {
    var out = $('#deadline-result');
    var v = $('#visit-date').value;
    if (!v) {
      out.textContent = '';
      out.classList.remove('is-over');
      return;
    }
    var p = v.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    var due = new Date(d.getFullYear() + 3, d.getMonth(), d.getDate());
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var days = Math.round((due - today) / 86400000);
    if (days < 0) {
      out.classList.add('is-over');
      out.textContent = '⏰ ' + fmtDateK(due) + '에 3년이 지났습니다 — 청구권이 이미 사라졌을 수 있습니다. 그래도 보험사에 예외 여부를 문의해 보시기 바랍니다.';
    } else if (days === 0) {
      out.classList.remove('is-over');
      out.textContent = '⏳ 청구 마감일이 바로 오늘(' + fmtDateK(due) + ')입니다 — 오늘 안에 청구하시기 바랍니다!';
    } else {
      out.classList.remove('is-over');
      out.textContent = '⏳ 청구 마감일은 ' + fmtDateK(due) + ' — 오늘 기준 ' + fmt(days) + '일 남았습니다.';
    }
  }

  /* ---------- 6. 복사·토스트 ---------- */
  var toastTimer = null;
  function showToast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2400);
  }

  function buildCopyText() {
    var r = state.lastResult;
    if (!r) return '';
    var lines = [];
    lines.push('[실손보험 예상 청구 결과 — 번제로]');
    lines.push('· 내 세대: ' + r.genTitle);
    lines.push('· 진료: ' + r.visitLabel);
    r.rows.forEach(function (row) {
      lines.push('· ' + row.name + ': 낸 돈 ' + won(row.paid) + ' → 공제 ' + won(row.deduction) + ' → 예상 보험금 ' + won(row.benefit));
    });
    lines.push('· 낸 병원비 합계: ' + won(r.totalPaid) + ' / 공제금액 합계: ' + won(r.totalDeduction));
    lines.push('· 예상 돌려받는 금액: ' + won(r.expected) + ' (' + (r.zero ? '공제금액 빼고 0원' : '공제금액 빼고 0원 아님') + ')');
    lines.push('· 한 줄 요약: ' + r.oneLiner);
    lines.push('※ 참고용 예상 금액입니다. 실제 지급액은 가입한 보험사의 약관·특약·심사에 따라 달라질 수 있습니다.');
    return lines.join('\n');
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

  /* ---------- 7. 입력 핸들러 ---------- */
  function parseDigits(str) {
    var digits = String(str || '').replace(/[^0-9]/g, '');
    if (digits.length > 12) digits = digits.slice(0, 12);
    return digits ? parseInt(digits, 10) : 0;
  }

  function bindAmountInput(inputSel, krSel, key) {
    var el = $(inputSel);
    var kr = $(krSel);
    el.addEventListener('input', function () {
      var num = parseDigits(el.value);
      el.value = num ? fmt(num) : '';
      state[key] = num;
      kr.textContent = '한글 금액: ' + toKoreanAmount(num);
      if (key === 'benefit') updateGongdan();
      renderNbKind();
      renderResult();
      renderChecklist();
    });
  }

  function selectGen(gen) {
    if (state.gen !== gen) {
      state.gen = gen;
      state.hospital = 'clinic';
      if (gen === 3) state.nbKind = 'general';
      else if (gen === 5) state.nbKind = 'nonsevere';
      else state.nbKind = null;
      if (gen === 4) state.hasNbRider4 = true;
    }
    eachEl('#gen-grid .gen-btn', function (b) {
      b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-gen')) === gen));
    });
    renderGenDetail();
    renderHospital();
    updateGongdan();
    renderNbKind();
    renderResult();
    renderChecklist();
  }

  function renderAll() {
    renderGenDetail();
    renderHospital();
    updateGongdan();
    renderNbKind();
    renderResult();
    renderChecklist();
  }

  function genFromYM(v) {
    var p = v.split('-');
    var k = Number(p[0]) * 100 + Number(p[1]);
    if (k < 200910) return 1;
    if (k <= 201703) return 2;
    if (k <= 202106) return 3;
    if (k <= 202605) return 4;
    return 5;
  }

  function resetAll() {
    state.benefit = 0;
    state.nonBenefit = 0;
    state.gongdan = 0;
    state.visit = 'outpatient';
    state.hospital = 'clinic';
    state.checked = {};
    state.visitDate = '';
    if (state.gen === 3) state.nbKind = 'general';
    else if (state.gen === 5) state.nbKind = 'nonsevere';
    else state.nbKind = null;
    if (state.gen === 4) state.hasNbRider4 = true;

    $('#amt-benefit').value = '';
    $('#amt-nonbenefit').value = '';
    $('#amt-gongdan').value = '';
    $('#amt-benefit-kr').textContent = '한글 금액: 영 원';
    $('#amt-nonbenefit-kr').textContent = '한글 금액: 영 원';
    $('#visit-date').value = '';
    updateDeadline();
    setPressed('#visit-seg', 'data-visit', 'outpatient');
    renderAll();
    showToast('입력을 지웠습니다.');
  }

  /* ---------- 8. 이벤트 연결 ---------- */
  function bindEvents() {
    // 세대 버튼
    $('#gen-grid').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.gen-btn') : null;
      if (!btn) return;
      var gen = Number(btn.getAttribute('data-gen'));
      var ym = $('#join-ym');
      if (ym.value) {
        ym.value = '';
        $('#ym-clear').hidden = true;
        var hint = $('#ym-hint');
        hint.className = 'ym-hint';
        hint.textContent = gen + '세대를 직접 골랐습니다.';
      }
      selectGen(gen);
    });

    // 가입 연월
    var ymEl = $('#join-ym');
    ymEl.addEventListener('change', function () {
      var v = ymEl.value;
      var clearBtn = $('#ym-clear');
      var hint = $('#ym-hint');
      clearBtn.hidden = !v;
      if (!v) {
        hint.className = 'ym-hint';
        hint.textContent = '예: 2019년 5월 가입 → 3세대. 연월을 몰라도 아래에서 세대를 직접 고를 수 있습니다.';
        return;
      }
      var gen = genFromYM(v);
      selectGen(gen);
      var p = v.split('-');
      var label = Number(p[0]) + '년 ' + Number(p[1]) + '월';
      if (v === '2026-05') {
        hint.className = 'ym-hint is-warn';
        hint.textContent = label + '은 5월 5일까지 4세대, 5월 6일부터 5세대입니다. 지금은 4세대로 골랐습니다 — 증권의 정확한 계약일을 확인하시기 바랍니다.';
      } else if (Number(p[0]) < 2005) {
        hint.className = 'ym-hint is-hit';
        hint.textContent = label + ' 가입 → 1세대입니다. (1세대는 상품마다 조건이 다릅니다)';
      } else {
        hint.className = 'ym-hint is-hit';
        hint.textContent = label + ' 가입 → ' + gen + '세대입니다. 증권의 최초 계약일 기준입니다.';
      }
    });
    $('#ym-clear').addEventListener('click', function () {
      ymEl.value = '';
      this.hidden = true;
      var hint = $('#ym-hint');
      hint.className = 'ym-hint';
      hint.textContent = '예: 2019년 5월 가입 → 3세대. 연월을 몰라도 아래에서 세대를 직접 고를 수 있습니다.';
      ymEl.focus();
    });

    // 세대 상세 내부 서브 버튼
    $('#gen-detail').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-subkey]') : null;
      if (!btn) return;
      var key = btn.getAttribute('data-subkey');
      var val = btn.getAttribute('data-subval');
      if (key === 'gen1Min') state.gen1Min = Number(val);
      else if (key === 'gen1Insurer') state.gen1Insurer = val;
      else if (key === 'gen2Type') state.gen2Type = val;
      else if (key === 'gen3Type') state.gen3Type = val;
      else if (key === 'gen5Rider') state.gen5Rider = val;
      renderGenDetail();
      renderHospital();
      updateGongdan();
      renderNbKind();
      renderResult();
      renderChecklist();
    });

    // 진료 유형
    $('#visit-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.seg-btn[data-visit]') : null;
      if (!btn) return;
      state.visit = btn.getAttribute('data-visit');
      setPressed('#visit-seg', 'data-visit', state.visit);
      renderHospital();
      updateGongdan();
      renderResult();
      renderChecklist();
    });

    // 병원 종류
    $('#hospital-seg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.seg-btn[data-hospital]') : null;
      if (!btn) return;
      state.hospital = btn.getAttribute('data-hospital');
      setPressed('#hospital-seg', 'data-hospital', state.hospital);
      renderResult();
      renderChecklist();
    });

    // 비급여 종류
    $('#nb-kind-block').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button[data-nbkey]') : null;
      if (!btn) return;
      var key = btn.getAttribute('data-nbkey');
      var val = btn.getAttribute('data-nbval');
      if (key === 'nbKind') state.nbKind = val;
      else if (key === 'hasNbRider4') state.hasNbRider4 = (val === 'true');
      renderNbKind();
      renderResult();
      renderChecklist();
    });

    // 금액 입력
    bindAmountInput('#amt-benefit', '#amt-benefit-kr', 'benefit');
    bindAmountInput('#amt-nonbenefit', '#amt-nonbenefit-kr', 'nonBenefit');
    // 공단부담금은 한글 금액 대신 힌트(#gongdan-hint)를 갱신하므로 전용 리스너로 처리
    var gongdanEl = $('#amt-gongdan');
    gongdanEl.addEventListener('input', function () {
      var num = parseDigits(gongdanEl.value);
      gongdanEl.value = num ? fmt(num) : '';
      state.gongdan = num;
      updateGongdan();
      renderResult();
    });

    // 체크리스트 체크
    $('#check-list').addEventListener('change', function (e) {
      var cb = e.target;
      if (!cb || cb.type !== 'checkbox') return;
      var key = cb.getAttribute('data-key');
      if (cb.checked) state.checked[key] = true;
      else delete state.checked[key];
      var label = cb.closest ? cb.closest('.check-item') : null;
      if (label) label.classList.toggle('is-checked', cb.checked);
      updateChecklistProgress();
    });

    // 초기화
    $('#reset-btn').addEventListener('click', resetAll);

    // 복사
    $('#copy-btn').addEventListener('click', function () {
      if (!state.lastResult) return;
      var text = buildCopyText();
      copyText(text).then(function () {
        showToast('예상 결과를 복사했습니다.');
      }).catch(function () {
        showToast('복사하지 못했습니다. 화면의 금액을 길게 눌러 복사하시기 바랍니다.');
      });
    });

    // 진료일 → 청구 마감일
    $('#visit-date').addEventListener('change', updateDeadline);
    $('#visit-date').addEventListener('input', updateDeadline);
  }

  /* ---------- 시작 ---------- */
  function init() {
    /* 가입 연월은 이번 달까지만 고를 수 있게 한다 (연도가 바뀌어도 상한이 굳지 않도록) */
    var nowYM = new Date();
    var ymMax = nowYM.getFullYear() + '-' + (nowYM.getMonth() < 9 ? '0' : '') + (nowYM.getMonth() + 1);
    $('#join-ym').max = ymMax;
    initCutoff();
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
