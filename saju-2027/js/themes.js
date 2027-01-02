/*!
 * 정미 사주 — 테마별 전문 풀이 계산 (SajuThemes)
 * 의존: js/engine.js (SajuEngine), js/content.js (SAJU_CONTENT), js/content-themes.js (SAJU_THEME_CONTENT)
 * 모든 결과는 r(analyze 결과)의 실제 값(일간·일지·십성 분포·오행 비율·신살·2027 세운)으로 계산한다.
 */
(function (global) {
  'use strict';

  var ELEMS = ['목', '화', '토', '금', '수'];
  var STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var ANIMALS = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  var STEM_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  var BRANCH_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  var HIDDEN_W = [0.6, 0.3, 0.1];

  /* 신살(神煞) 표 */
  var DOHWA = { '寅': '卯', '午': '卯', '戌': '卯', '申': '酉', '子': '酉', '辰': '酉', '巳': '午', '酉': '午', '丑': '午', '亥': '子', '卯': '子', '未': '子' };
  var HWAGAE = { '寅': '戌', '午': '戌', '戌': '戌', '申': '辰', '子': '辰', '辰': '辰', '巳': '丑', '酉': '丑', '丑': '丑', '亥': '未', '卯': '未', '未': '未' };
  var YEOKMA = { '寅': '申', '午': '申', '戌': '申', '申': '寅', '子': '寅', '辰': '寅', '巳': '亥', '酉': '亥', '丑': '亥', '亥': '巳', '卯': '巳', '未': '巳' };
  var HONGYEOM = ['午', '午', '寅', '未', '辰', '辰', '戌', '酉', '子', '申'];       // 일간 甲~癸
  var YANGIN = ['卯', '寅', '午', '巳', '午', '巳', '酉', '申', '子', '亥'];
  var MUNCHANG = ['巳', '午', '申', '酉', '申', '酉', '亥', '子', '寅', '卯'];
  var GEUMYEO = ['辰', '巳', '未', '申', '未', '申', '戌', '亥', '丑', '寅'];
  var CHEONEUL = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [0, 8], 5: [0, 8], 2: [11, 9], 3: [11, 9], 8: [3, 5], 9: [3, 5], 7: [2, 6] };
  var GWAE_GANG = ['庚辰', '庚戌', '壬辰', '戊戌'];
  var CHEONDEOK = { 2: '丁', 3: '申', 4: '壬', 5: '辛', 6: '亥', 7: '甲', 8: '癸', 9: '寅', 10: '丙', 11: '乙', 0: '巳', 1: '庚' }; // 월지 인덱스 → 글자
  var WOLDCUB = ['丙', '壬', '甲', '庚']; // 인오술·신자진·해묘미·사유축 월덕

  var GROUP = {
    '비견': '비겁', '겁재': '비겁', '식신': '식상', '상관': '식상',
    '정재': '재성', '편재': '재성', '정관': '관성', '편관': '관성', '편인': '인성', '정인': '인성'
  };

  function clamp(v, lo, hi) { return Math.max(lo == null ? 35 : lo, Math.min(hi == null ? 96 : hi, Math.round(v))); }
  function pct1(v) { return Math.round(v * 10) / 10; }
  function joinKo(arr) { return arr && arr.length ? arr.join('·') : ''; }

  function getK() { return global.SAJU_THEME_CONTENT || {}; }
  function getC() { return global.SAJU_CONTENT || {}; }

  function mainStemIdx(branchIdx) {
    var H = global.SajuEngine.constants.HIDDEN;
    return STEMS.indexOf(H[BRANCHES[branchIdx]][0]);
  }
  function branchSipsin(dayStem, branchIdx) {
    return global.SajuEngine.sipsin(dayStem, mainStemIdx(branchIdx));
  }

  /* ------------------------------------------------------------ 사실 정리 */
  function buildFacts(r) {
    var dayStem = r.dayMaster.stem;
    var dayBranch = r.dayMaster.branch;
    var pct = {};
    r.ohaeng.scores.forEach(function (s) { pct[s.element] = s.percent; });
    var pctArr = ELEMS.map(function (e) { return pct[e] || 0; });

    var pillars = r.pillars.filter(function (p) { return p.stem !== null; }).map(function (p) {
      return {
        pos: p.pos, label: p.label, stemIdx: p.stem, branchIdx: p.branch,
        stem: STEMS[p.stem], branch: BRANCHES[p.branch],
        stemElemIdx: STEM_ELEM[p.stem], branchElemIdx: BRANCH_ELEM[p.branch],
        stemElem: ELEMS[STEM_ELEM[p.stem]], branchElem: ELEMS[BRANCH_ELEM[p.branch]],
        stemSipsin: p.pos === 'day' ? '일간' : global.SajuEngine.sipsin(dayStem, p.stem),
        branchSipsin: branchSipsin(dayStem, p.branch)
      };
    });
    var counts = r.sipsin.count;
    var groups = { 비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0 };
    Object.keys(counts).forEach(function (k) { groups[GROUP[k]] += counts[k]; });

    return {
      r: r, counts: counts, groups: groups,
      dayStem: dayStem, dayBranch: dayBranch,
      dayStemChar: STEMS[dayStem], dayBranchChar: BRANCHES[dayBranch],
      dayStemElemIdx: STEM_ELEM[dayStem], dayElem: ELEMS[STEM_ELEM[dayStem]],
      dayBranchElemIdx: BRANCH_ELEM[dayBranch], dayBranchElem: ELEMS[BRANCH_ELEM[dayBranch]],
      gender: r.input.gender === 'f' ? 'f' : 'm',
      pillars: pillars, pct: pct, pctArr: pctArr,
      strongIdx: ELEMS.indexOf(r.ohaeng.strongest), weakIdx: ELEMS.indexOf(r.ohaeng.weakest),
      yongIdx: ELEMS.indexOf(r.ohaeng.yongsin), yongElem: r.ohaeng.yongsin,
      yongPct: pct[r.ohaeng.yongsin] || 0,
      strength: r.strength.label.indexOf('신강') >= 0 ? '신강' : (r.strength.label.indexOf('신약') >= 0 ? '신약' : '중화'),
      strengthLabel: r.strength.label,
      cheoneulHits: r.cheoneul || [],
      sipsinMonth: r.sipsin.month
    };
  }

  /* ------------------------------------------------------------ 신살 탐지 */
  function detectSinsal(r, F) {
    var K = getK();
    var out = { 도화: [], 홍염: [], 화개: [], 역마: [], 양인: [], 문창귀인: [], 금여: [], 천을귀인: [], 천덕귀인: [], 월덕귀인: [], 괴강: [] };

    function add(type, branchChar, posLabel) {
      var arr = out[type];
      if (!arr) return;
      for (var i = 0; i < arr.length; i++) if (arr[i].branch === branchChar && arr[i].pos === posLabel) return;
      arr.push({ branch: branchChar, pos: posLabel });
    }
    function posName(p) { return { year: '년지', month: '월지', day: '일지', time: '시지' }[p.pos]; }

    var yearBranchChar = F.pillars.filter(function (p) { return p.pos === 'year'; })[0].branch;
    var dayBranchChar = F.dayBranchChar;
    var bases = [yearBranchChar, dayBranchChar];

    F.pillars.forEach(function (p) {
      var b = p.branch;
      for (var i = 0; i < bases.length; i++) {
        var base = bases[i];
        if (DOHWA[base] === b) add('도화', b, posName(p));
        if (HWAGAE[base] === b) add('화개', b, posName(p));
        if (YEOKMA[base] === b) add('역마', b, posName(p));
      }
      if (HONGYEOM[F.dayStem] === b) add('홍염', b, posName(p));
      if (YANGIN[F.dayStem] === b) add('양인', b, posName(p));
      if (MUNCHANG[F.dayStem] === b) add('문창귀인', b, posName(p));
      if (GEUMYEO[F.dayStem] === b) add('금여', b, posName(p));
    });

    // 천을귀인
    var ceTargets = (CHEONEUL[F.dayStem] || []).map(function (bi) { return BRANCHES[bi]; });
    F.pillars.forEach(function (p) {
      if (ceTargets.indexOf(p.branch) >= 0) add('천을귀인', p.branch, posName(p));
    });

    // 천덕귀인 · 월덕귀인
    var monthBranchChar = F.pillars.filter(function (p) { return p.pos === 'month'; })[0].branch;
    var monthBranchIdx = BRANCHES.indexOf(monthBranchChar);
    var cheonDeokChar = CHEONDEOK[monthBranchIdx];
    var allChars = [];
    F.pillars.forEach(function (p) { allChars.push(p.stem); allChars.push(p.branch); });
    F.pillars.forEach(function (p) {
      if (cheonDeokChar && (p.stem === cheonDeokChar || p.branch === cheonDeokChar)) add('천덕귀인', p.branch, posName(p));
    });
    var samhapIdx = { '寅': 0, '午': 0, '戌': 0, '申': 1, '子': 1, '辰': 1, '亥': 2, '卯': 2, '未': 2, '巳': 3, '酉': 3, '丑': 3 }[monthBranchChar];
    var wolDeokChar = WOLDCUB[samhapIdx];
    F.pillars.forEach(function (p) {
      if (p.stem === wolDeokChar) add('월덕귀인', p.branch, posName(p));
    });

    // 괴강 (일주)
    var dayPillar = r.pillars.filter(function (p) { return p.pos === 'day'; })[0];
    if (GWAE_GANG.indexOf(dayPillar.ganzhi) >= 0) {
      out['괴강'].push({ branch: dayPillar.ganzhi, pos: '일주' });
    }

    // 각 신살 별 위치 문자열 추가
    Object.keys(out).forEach(function (k) {
      out[k].forEach(function (h) { h.where = h.pos; });
    });
    out._meta = K.sinsal || {};
    return out;
  }

  function sinsalWhere(list) {
    var seen = [];
    (list || []).forEach(function (h) { if (seen.indexOf(h.pos) < 0) seen.push(h.pos); });
    return seen.join('·');
  }
  function hasSinsal(list) { return list && list.length > 0; }

  /* ------------------------------------------------------------ 월(月) 도우미 */
  function monthWhen(m) {
    var f = m.from.split('/'), t = m.to.split('/');
    return f[0] + '월 ' + f[1] + '일~' + t[0] + '월 ' + t[1] + '일 (' + m.name + ' · ' + m.ganzhi + ')';
  }
  function monthShort(m) {
    var f = m.from.split('/'), t = m.to.split('/');
    return f[0] + '/' + f[1] + '~' + t[0] + '/' + t[1] + ' (' + m.name + ' ' + m.ganzhi + ')';
  }
  function relTypes(aChar, bChar) {
    return global.SajuEngine.relationBetween(aChar, bChar).map(function (x) { return x.type; });
  }
  function relHas(types, arr) {
    for (var i = 0; i < arr.length; i++) if (types.indexOf(arr[i]) >= 0) return true;
    return false;
  }
  function relPriority(types) {
    var order = ['합', '삼합', '충', '형', '파', '해'];
    for (var i = 0; i < order.length; i++) if (types.indexOf(order[i]) >= 0) return order[i];
    return 'none';
  }
  function relLabel(type) {
    return { '합': '육합(六合 · 서로 묶이는 관계)', '삼합': '삼합(三合 · 같은 편으로 뭉치는 관계)', '충': '충(沖 · 정면으로 부딪히는 관계)', '형': '형(刑 · 서로 견제하는 관계)', '파': '파(破 · 틈이 벌어지는 관계)', '해': '해(害 · 은근히 마음이 상하는 관계)', 'none': '특별한 합·충 없음' }[type] || type;
  }

  function yearPillar(year, F) {
    var s = ((year - 4) % 10 + 10) % 10;
    var b = ((year - 4) % 12 + 12) % 12;
    var gz = STEMS[s] + BRANCHES[b];
    var types = relTypes(BRANCHES[b], F.dayBranchChar);
    return {
      year: year, stem: s, branch: b, ganzhi: gz,
      stemSipsin: global.SajuEngine.sipsin(F.dayStem, s),
      branchSipsin: branchSipsin(F.dayStem, b),
      branchElem: ELEMS[BRANCH_ELEM[b]],
      relations: types, rel: relPriority(types)
    };
  }
  function yearPillarWith(prev, dayStem, dayBranchChar) {
    var s = ((prev - 4) % 10 + 10) % 10;
    var b = ((prev - 4) % 12 + 12) % 12;
    var types = relTypes(BRANCHES[b], dayBranchChar);
    return {
      year: prev, stem: s, branch: b, ganzhi: STEMS[s] + BRANCHES[b],
      stemSipsin: global.SajuEngine.sipsin(dayStem, s),
      branchSipsin: branchSipsin(dayStem, b),
      branchElem: ELEMS[BRANCH_ELEM[b]],
      relations: types, rel: relPriority(types)
    };
  }

  /* ============================================================ 1. 연애·이성운 */
  function computeLove(r, F) {
    var K = getK().love || {};
    var gender = F.gender;
    var gkey = gender === 'f' ? 'female' : 'male';
    var starNames = gender === 'f' ? ['정관', '편관'] : ['정재', '편재'];
    var starGroup = gender === 'f' ? '관성' : '재성';
    var nMain = F.counts[starNames[0]], nAlt = F.counts[starNames[1]];
    var starCount = nMain + nAlt;
    var starMain = starCount === 0 ? null : (nMain >= nAlt ? starNames[0] : starNames[1]);
    var starWord = starMain || (gender === 'f' ? '관성' : '재성');
    var starElemIdx = gender === 'f' ? (F.dayStemElemIdx + 3) % 5 : (F.dayStemElemIdx + 2) % 5;
    var starElem = ELEMS[starElemIdx];
    var occ = [];
    r.sipsin.list.forEach(function (s) {
      if (s.pos === 'day' && s.where === '천간') return;
      if (s.hid && !s.main) return;
      if (starNames.indexOf(s.sipsin) >= 0) {
        var lab = { year: '년주', month: '월주', day: '일지', time: '시주' }[s.pos];
        if (occ.indexOf(lab) < 0) occ.push(lab);
      }
    });

    var ss = detectSinsal(r, F);
    var romanceSinsal = [];
    ['도화', '홍염', '화개', '역마'].forEach(function (k) {
      if (hasSinsal(ss[k])) {
        var meta = (getK().sinsal || {})[k] || {};
        romanceSinsal.push({ key: k, name: meta.name || k, easy: meta.easy || '', desc: meta.desc || '', where: sinsalWhere(ss[k]), count: ss[k].length });
      }
    });

    // 2027년 월별 인연 점수
    var months = r.seun.months.map(function (m) {
      var sc = 0, whyG = [], whyB = [];
      if (starNames.indexOf(m.sipsin) >= 0) { sc += 3; whyG.push(starWord + '이 천간에 들어옴'); }
      if (starNames.indexOf(m.branchSipsin) >= 0) { sc += 2; whyG.push('지지에도 ' + starWord + '이 자리함'); }
      var isDohwa = ss['도화'].some(function (h) { return h.branch === BRANCHES[m.branch]; });
      var isHong = HONGYEOM[F.dayStem] === BRANCHES[m.branch];
      if (isDohwa) { sc += 2; whyG.push('도화(매력의 별)가 들어오는 달'); }
      if (isHong) { sc += 2; whyG.push('홍염(매혹의 별)이 들어오는 달'); }
      var rt = relTypes(BRANCHES[m.branch], F.dayBranchChar);
      if (relHas(rt, ['합', '삼합'])) { sc += 2; whyG.push('일지(배우자궁)와 ' + relPriority(rt)); }
      if (rt.indexOf('충') >= 0) { sc -= 3; whyB.push('일지와 충(부딪힘) — 감정적 결정·다툼 주의'); }
      if (['식신', '상관'].indexOf(m.sipsin) >= 0) sc += 1;
      if (['정인', '편인'].indexOf(m.sipsin) >= 0) sc += 0.5;
      if (ELEMS[BRANCH_ELEM[m.branch]] === F.yongElem) sc += 1;
      return { m: m, sc: sc, whyG: whyG, whyB: whyB };
    });
    months.sort(function (a, b) { return b.sc - a.sc || a.m.order - b.m.order; });
    var timing = months.slice(0, 3).map(function (x) {
      var why = x.whyG.length ? x.whyG.join(', ') : '크게 자극은 없고 관계를 다지기 좋은 달';
      if (x.whyB.length) why += ' — 단, ' + x.whyB.join(', ');
      if (x.whyG.length && x.sc < 2) why += ' — 뚜렷하게 강하지는 않지만 무난한 달';
      return {
        when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi,
        kind: x.sc >= 4 ? 'best' : 'good',
        why: why
      };
    });

    // 해운 (2026~2028)
    var years = [2026, 2027, 2028].map(function (y) {
      var yp = yearPillarWith(y, F.dayStem, F.dayBranchChar);
      var good = starNames.indexOf(yp.stemSipsin) >= 0 || starNames.indexOf(yp.branchSipsin) >= 0;
      var hap = relHas(yp.relations, ['합', '삼합']);
      var clash = yp.relations.indexOf('충') >= 0;
      var kind = good ? (hap ? 'best' : 'good') : (clash ? 'warn' : 'neutral');
      var text = good ? (starWord + '(이성의 별)이 ' + y + '년에 들어옵니다. ' + (hap ? '일지와도 합을 이뤄 인연이 깊어지기 좋은 해입니다.' : '새로운 만남을 미루지 마세요.'))
        : (clash ? '일지와 충이 생겨 관계에 변동·다툼이 있기 쉬운 해입니다. 감정적인 결별·결정은 피하세요.'
          : '이성의 별이 직접 들어오지는 않지만, 매력을 다지고 관계를 정리하기 좋은 해입니다.');
      return { year: y, ganzhi: yp.ganzhi, sipsin: yp.stemSipsin, kind: kind, text: text };
    }).map(function (x) { x.label = x.year + ' ' + x.ganzhi + '년'; return x; });

    // 점수
    var sc = r.seun.scores.love;
    if (starNames.indexOf(r.seun.stemSipsin) >= 0) sc += 4;
    if (starNames.indexOf(r.seun.branchSipsin) >= 0) sc += 2;
    if (hasSinsal(ss['도화']) || hasSinsal(ss['홍염'])) sc += 3;
    if (starCount === 0) sc -= 4;
    if (r.seun.relations.some(function (x) { return x.type === '충'; })) sc -= 3;
    sc = clamp(sc, 35, 96);

    var headline;
    if (starNames.indexOf(r.seun.stemSipsin) >= 0 && (hasSinsal(ss['도화']) || hasSinsal(ss['홍염']))) headline = '이성의 별과 매력의 별이 함께 들어오는 해 — 인연이 구체화됩니다';
    else if (starNames.indexOf(r.seun.stemSipsin) >= 0) headline = '2027년, 이성의 별(' + r.seun.stemSipsin + ')이 직접 들어오는 해';
    else if (hasSinsal(ss['도화']) || hasSinsal(ss['홍염'])) headline = '매력이 빛나는 해 — 인연이 먼저 다가옵니다';
    else if (starCount === 0) headline = '표현을 키우는 해 — 인연은 늦게라도 깊어집니다';
    else headline = '한 사람을 알아 가고 관계를 다지는 해';

    var summary = '일간(日干 · 나를 대표하는 글자) ' + F.dayStemChar + '(' + F.dayElem + ')의 사주로 보면, 이성의 별은 ' +
      (gender === 'f' ? '관성(정관·편관)' : '재성(정재·편재)') + '입니다. 내 원국에는 ' +
      (starCount > 0
        ? starMain + '가 중심이 되어 ' + starCount + '개(' + (occ.length ? occ.join('·') : '지지 안') + ') 있습니다. ' + (starCount >= 3 ? '이성의 별이 많아 인기가 많고 연애 기회도 잦지만, 고르는 눈이 중요합니다.' : '한 사람에게 집중하는 편입니다.')
        : '이성의 별이 직접 드러나지 않았습니다. 이성운은 운(세운·월운)에서 그 별이 들어오는 때에 열립니다.') +
      ' 2027 정미년에는 ' + r.seun.stemSipsin + '(천간)·' + r.seun.branchSipsin + '(지지)의 기운이 들어와 연애 지수 ' + sc + '점입니다.';

    var partner = {
      starTitle: starMain ? K.spouseStar[gkey][starMain].title : K.spouseStar[gkey]['none'].title,
      starDesc: starMain ? K.spouseStar[gkey][starMain].desc : K.spouseStar[gkey]['none'].desc,
      elemTitle: '이성의 별 오행 — ' + starElem + '(' + ['木', '火', '土', '金', '水'][starElemIdx] + ')',
      elemDesc: K.partnerElem[starElem]
    };

    // 조심할 이성 패턴
    var cautionList = [];
    if (F.counts['상관'] >= 2) cautionList.push(K.cautions['상관']);
    if (F.counts['겁재'] >= 2) cautionList.push(K.cautions['겁재']);
    if (gender === 'f' && F.counts['편관'] >= 2) cautionList.push(K.cautions['편관']);
    if (F.counts['편인'] >= 2) cautionList.push(K.cautions['편인']);
    if (hasSinsal(ss['화개'])) cautionList.push(K.cautions['화개']);
    if (starCount + F.counts['식신'] + F.counts['상관'] >= 4 && F.strength === '신약') cautionList.push(K.cautions['재다신약']);
    if ((hasSinsal(ss['도화']) || hasSinsal(ss['홍염'])) && F.counts['겁재'] >= 1) cautionList.push(K.cautions['도화겁재']);
    if (!cautionList.length) cautionList.push(K.cautions['basic']);
    cautionList = cautionList.slice(0, 3);

    var style = (K.styleByStem && K.styleByStem[F.dayStemChar]) || '';
    var styleTag = F.groups['식상'] >= 2 ? '표현형' : (F.groups['관성'] >= 2 ? '신중형' : (F.groups['재성'] >= 2 ? '현실형' : (F.groups['인성'] >= 2 ? '관찰형' : '주도형')));
    var styleExtra = '십성 분포로 보면 ' + (F.groups['식상'] >= 2 ? '식상(표현의 별)이 강해 마음을 말과 행동으로 잘 드러내는 ' : (F.groups['관성'] >= 2 ? '관성(책임의 별)이 강해 상대를 배려하느라 속마음을 늦게 여는 ' : (F.groups['재성'] >= 2 ? '재성(현실의 별)이 강해 조건과 현실을 함께 보는 ' : (F.groups['인성'] >= 2 ? '인성(배움의 별)이 강해 신중하고 관찰이 많은 ' : '비겁(자아의 별)이 강해 내 방식이 분명한 ')))) + styleTag + '입니다.';

    var advice = [];
    if (starCount === 0) advice.push('이성의 별이 없으니, 좋아하는 사람이 생기면 다음 날 바로 한 번 더 연락하는 규칙을 지켜 보세요. 표현이 인연을 만듭니다.');
    if (starMain === '편재' || starMain === '편관') advice.push(starMain + '가 중심이라 활동적인 인연에 끌립니다. 초반의 설렘만 보고 급하게 결정하지 말고, 3개월 뒤의 모습을 한 번 확인하세요.');
    if (starMain === '정재' || starMain === '정관') advice.push(starMain + '가 중심이라 안정적인 인연이 잘 맞습니다. 표현이 잔잔하니, 고마움과 보고 싶음을 말로 꼭 전하세요.');
    if (r.cheoneul && r.cheoneul.length) advice.push('천을귀인(天乙貴人 · 도움의 귀인 별)이 있어 소개·지인 연결에서 좋은 인연이 들어오기 쉽습니다. 모임·소개를 거절하지 마세요.');
    advice.push('내 사주에 부족한 ' + F.yongElem + ' 기운을 가진 사람 — ' + ((getK().luck && getK().luck.time) ? getK().luck.time[F.yongElem] : F.yongElem) + '의 분위기와 ' + F.yongElem + ' 계열 색·소품이 마음을 안정시켜 줍니다.');
    advice = advice.slice(0, 3);

    var actions = [];
    actions.push(timing[0] ? timing[0].when + '에 모임·소개 자리에 하나 이상 나가기' : '월 1회 이상 새로운 사람을 만나는 자리 만들기');
    actions.push((hasSinsal(ss['도화']) || hasSinsal(ss['홍염'])) ? '매력이 넘치는 달일수록 연락·약속의 선을 분명히 해 오해를 막기' : '외모·목소리·옷차림 중 하나를 다듬어 첫인상에 자신감 더하기');
    actions.push('표현 연습 — 고마운 일이 있으면 그날 안에 말이나 메시지로 전하기');

    return {
      key: 'love', score: sc, headline: headline, summary: summary,
      style: { text: style + ' ' + styleExtra, tag: styleTag },
      star: { main: starMain, names: starNames, count: starCount, occ: occ, elem: starElem, elemHanja: ['木', '火', '土', '金', '水'][starElemIdx] },
      partner: partner,
      sinsal: romanceSinsal,
      timing: timing,
      years: years,
      cautions: cautionList,
      advice: advice,
      actions: actions
    };
  }

  /* ============================================================ 2. 결혼·배우자운 */
  function computeMarriage(r, F) {
    var K = getK().marriage || {};
    var gender = F.gender;
    var starNames = gender === 'f' ? ['정관', '편관'] : ['정재', '편재'];
    var nMain = F.counts[starNames[0]], nAlt = F.counts[starNames[1]];
    var starCount = nMain + nAlt;
    var starMain = starCount === 0 ? null : (nMain >= nAlt ? starNames[0] : starNames[1]);

    var palaceChar = F.dayBranchChar;
    var palMeta = K.palace[palaceChar];
    var palSipsin = branchSipsin(F.dayStem, F.dayBranch);
    var palSipsinText = K.palaceSipsin[palSipsin];

    // 2026~2028 결혼운
    var years = [2026, 2027, 2028].map(function (y) {
      var yp = yearPillarWith(y, F.dayStem, F.dayBranchChar);
      var sc = 0;
      var hasStar = starNames.indexOf(yp.stemSipsin) >= 0 || starNames.indexOf(yp.branchSipsin) >= 0;
      if (hasStar) sc += 3;
      var hap = relHas(yp.relations, ['합', '삼합']);
      var clash = yp.relations.indexOf('충') >= 0;
      if (hap) sc += 3;
      if (yp.relations.indexOf('형') >= 0) sc -= 1;
      if (clash) sc -= 3;
      var kind, text;
      if (clash && !hap) { kind = 'warn'; text = K.yearMarriage.warn; }
      else if (hasStar && hap) { kind = 'good'; text = K.yearMarriage.goodHap; }
      else if (hasStar) { kind = 'good'; text = K.yearMarriage.good; }
      else { kind = 'neutral'; text = K.yearMarriage.neutral; }
      var curY = new Date().getFullYear();
      var tag = y === curY ? '올해' : (y === curY + 1 ? '내년' : (y === curY - 1 ? '지난해' : ''));
      return { year: y, label: y + ' ' + yp.ganzhi + '년', tag: tag, score: clamp(60 + sc * 4, 35, 95), kind: kind, text: text };
    });

    // 대운에서 배우자운이 열리는 구간
    var windows = [];
    r.daeun.steps.forEach(function (st) {
      var types = relTypes(BRANCHES[st.branch], F.dayBranchChar);
      var starIn = starNames.indexOf(st.sipsin) >= 0;
      var hapIn = relHas(types, ['합', '삼합']);
      if (starIn || hapIn) {
        windows.push({
          ageFrom: st.ageFrom, ageTo: st.ageFrom + 9, yearFrom: st.yearFrom, yearTo: st.yearFrom + 9,
          ganzhi: st.ganzhi, sipsin: st.sipsin,
          why: starIn ? '배우자 별(' + st.sipsin + ')이 대운에 들어옴' : '대운 지지가 배우자궁과 ' + relPriority(types) + '을 이룸'
        });
      }
    });
    var myAge2027 = 2027 - Number(r.input.year) + 1;
    var curWin = null;
    for (var i = 0; i < windows.length; i++) { if (windows[i].yearFrom <= 2027 && 2027 <= windows[i].yearTo) { curWin = windows[i]; break; } }
    var nextWin = null;
    for (var j = 0; j < windows.length; j++) { if (windows[j].yearFrom > 2027) { nextWin = windows[j]; break; } }
    var bestTiming;
    if (curWin) bestTiming = '지금 ' + curWin.ganzhi + ' 대운(' + curWin.ageFrom + '~' + curWin.ageTo + '세, ' + curWin.yearFrom + '~' + curWin.yearTo + '년)이 배우자운이 열리는 구간입니다 — ' + curWin.why + '.';
    else if (nextWin) bestTiming = '결혼 적기는 ' + nextWin.ageFrom + '~' + nextWin.ageTo + '세(' + nextWin.yearFrom + '~' + nextWin.yearTo + '년, ' + nextWin.ganzhi + ' 대운)입니다 — ' + nextWin.why + '.';
    else bestTiming = '대운에서 뚜렷한 배우자 별은 두드러지지 않지만, 세운(한 해의 운)에서 이성의 별이 들어오는 해에 인연이 열립니다.';
    var nowAgeTxt = '2027년 기준 만 ' + (2027 - Number(r.input.year)) + '세 전후';

    // 갈등 포인트
    var conflictPoints = [];
    ['year', 'month', 'time'].forEach(function (pos) {
      var p = r.pillars.filter(function (x) { return x.pos === pos; })[0];
      if (!p || p.branch === null) return;
      var types = relTypes(F.dayBranchChar, BRANCHES[p.branch]);
      var posKo = { year: '년', month: '월', time: '시' }[pos];
      if (types.indexOf('충') >= 0) conflictPoints.push(K.conflict['충_' + posKo]);
      else if (types.indexOf('형') >= 0) conflictPoints.push(K.conflict['형']);
      else if (types.indexOf('파') >= 0) conflictPoints.push(K.conflict['파']);
      else if (types.indexOf('해') >= 0) conflictPoints.push(K.conflict['해']);
    });
    if (palSipsin === '상관') conflictPoints.push('배우자궁(일지)에 상관(傷官 · 날카로운 말의 별)이 앉아 말로 상처를 주기 쉽습니다. 고치려는 말보다 인정하는 말을 먼저 하세요.');
    if (palSipsin === '편관') conflictPoints.push('배우자궁에 편관(偏官 · 압박의 별)이 앉아 서로 통제하려 들기 쉽습니다. 각자가 혼자 결정할 영역을 정해 두세요.');
    if (palSipsin === '겁재') conflictPoints.push('배우자궁에 겁재(劫財 · 경쟁의 별)가 앉아 돈 관리·양가 문제로 부딪히기 쉽습니다. 재정을 투명하게 공유하세요.');
    if (palSipsin === '비견') conflictPoints.push('서로 물러서지 않으면 주도권 다툼이 됩니다. 결정을 번갈아 맡고, 이기려는 말은 멈추세요.');
    if (!conflictPoints.length) conflictPoints.push(K.conflict['기본']);
    var seenCp = [];
    conflictPoints = conflictPoints.filter(function (t) { if (seenCp.indexOf(t) >= 0) return false; seenCp.push(t); return true; }).slice(0, 3);

    var yElemInfo = (getC().elements || {})[F.yongElem] || {};
    var fix = '갈등이 올 때는 내 용신(用神 · 균형을 맞춰 주는 기운)인 ' + F.yongElem + '의 방식으로 풀어 보세요 — ' + (yElemInfo.item || '') + '. 특히 ' + (K.palace[palaceChar].tip) + '';

    // 점수
    var sc = r.seun.scores.love;
    var y27 = years[1];
    if (y27.kind === 'good') sc += 5; else if (y27.kind === 'warn') sc -= 5;
    if (starMain === '정관' || starMain === '정재') sc += 3;
    if (palSipsin === '정관' || palSipsin === '정재' || palSipsin === '식신' || palSipsin === '정인') sc += 3;
    if (palSipsin === '상관' || palSipsin === '편관' || palSipsin === '겁재') sc -= 3;
    sc = clamp(sc, 35, 96);

    var headline;
    if (curWin && y27.kind === 'good') headline = '배우자운이 열린 대운, 2027년에 관계가 결실을 맺기 좋은 해';
    else if (starCount >= 2 && y27.kind !== 'warn') headline = '배우자 별이 든든한 해 — 결혼·약속 이야기가 오가는 2027년';
    else if (y27.kind === 'warn') headline = '관계에 변화가 생기기 쉬운 해 — 서두르지 말고 대화로 풀어야';
    else if (starCount === 0) headline = '배우자 별이 운에서 들어오는 때를 기다리는 해';
    else headline = '배우자궁을 살펴 관계의 틀을 다지는 해';

    var summary = '배우자궁은 일지(日支 · 태어난 날의 아래 글자) ' + palaceChar + '(' + palMeta.animal + '·' + palMeta.elem + ')입니다. 이 자리에 ' + palSipsin + '(' +
      ({ '비견': '나와 같은 기운', '겁재': '경쟁의 기운', '식신': '표현의 기운', '상관': '날카로운 표현의 기운', '편재': '활동의 재물 기운', '정재': '안정의 재물 기운', '편관': '압박의 기운', '정관': '책임의 기운', '편인': '독특한 생각의 기운', '정인': '보호의 기운' }[palSipsin] || '') +
      ') 십성이 앉아 있어 ' + palSipsinText + ' 또 이성의 별(' + (gender === 'f' ? '정관·편관' : '정재·편재') + ')은 ' +
      (starCount ? starMain + '가 중심이며 ' + starCount + '개 있습니다.' : '원국에 직접 드러나지 않았습니다.') +
      ' 2027 정미년 결혼 지수는 ' + sc + '점입니다.';

    var advice = [];
    advice.push('배우자 상 — ' + palMeta.character + ' 이런 사람과 잘 맞습니다: ' + palMeta.job + ' 계열.');
    if (starCount === 0) advice.push('이성의 별이 원국에 없으니 소개·모임처럼 우연한 만남의 통로를 넓혀 두세요. 소개받는 자리를 거절하지 않는 것이 첫걸음입니다.');
    if (starCount >= 3) advice.push('이성의 별이 많아 인연의 선택지가 많은 대신, 기준이 없으면 관계가 흔들립니다. 결혼 전 꼭 합의할 3가지(돈·집안일·거주지)를 적어 보세요.');
    advice.push('결혼 상대와는 ' + (K.palace[palaceChar].tip));
    advice = advice.slice(0, 3);

    var actions = [
      (y27.kind === 'good' ? '2027년 안에 관계를 한 단계 구체화할 약속(상견례·동거·약속 등)을 정해 보기' : '2027년에는 큰 결정보다 서로의 생활 리듬을 맞추는 데 집중하기'),
      '배우자궁 ' + palaceChar + '의 성향을 기억하고, 월 1회 재정·가사 분담을 함께 점검하기',
      '갈등이 오르면 24시간 뒤에 대화하기 — 그 사이 ' + (yElemInfo.item || '용신 소품') + '으로 기분 전환하기'
    ];

    return {
      key: 'marriage', score: sc, headline: headline, summary: summary,
      palace: {
        char: palaceChar, animal: palMeta.animal, elem: palMeta.elem,
        looks: palMeta.looks, character: palMeta.character, job: palMeta.job, life: palMeta.life, tip: palMeta.tip,
        sipsin: palSipsin, sipsinText: palSipsinText
      },
      star: { main: starMain, count: starCount, names: starNames },
      years: years, bestTiming: bestTiming, nowAgeTxt: nowAgeTxt,
      windows: windows.slice(0, 3),
      conflicts: conflictPoints, fix: fix,
      advice: advice, actions: actions
    };
  }

  /* ============================================================ 3. 금전·재물운 */
  function computeMoney(r, F) {
    var K = getK().money || {};
    var jeong = F.counts['정재'], pyeon = F.counts['편재'];
    var typeKey = jeong > 0 && pyeon > 0 ? '혼합형' : (jeong > 0 ? '정재형' : (pyeon > 0 ? '편재형' : '무재성'));
    var typeMeta = K.type[typeKey];
    var starElemIdx = (F.dayStemElemIdx + 2) % 5;
    var starElem = ELEMS[starElemIdx];
    var elemMeta = K.byElement[starElem];

    // 새는 돈
    var groupOrder = ['비겁', '식상', '인성', '관성', '재성'];
    var leakKey = null, maxG = 0;
    groupOrder.forEach(function (g) { if (F.groups[g] > maxG) { maxG = F.groups[g]; leakKey = g; } });
    if (maxG === 0) leakKey = '없음';
    var leakText = K.leak[leakKey];
    var strengthText = K.strength[F.strength];

    // 재고 · 금여
    var jaegoBranches = [];
    F.pillars.forEach(function (p) { if ([4, 10, 1, 7].indexOf(p.branchIdx) >= 0 && jaegoBranches.indexOf(p.branch) < 0) jaegoBranches.push(p.branch); });
    var ss = detectSinsal(r, F);
    var geumyeoList = ss['금여'] || [];
    var jaeDaSinYak = (jeong + pyeon >= 3) && F.strength === '신약';

    // 2027 재물 월
    var mScored = r.seun.months.map(function (m) {
      var sc = 0, whyG = [], whyB = [];
      if (['정재', '편재'].indexOf(m.sipsin) >= 0) { sc += 3; whyG.push(m.sipsin + '(재물의 별)이 천간에'); }
      else if (['식신', '상관'].indexOf(m.sipsin) >= 0) { sc += 2; whyG.push(m.sipsin + '(재능의 별)이 돈을 낳는 달'); }
      if (['정재', '편재'].indexOf(m.branchSipsin) >= 0) { sc += 2; whyG.push('지지에도 ' + m.branchSipsin + '(재물의 별)이 자리함'); }
      else if (['식신', '상관'].indexOf(m.branchSipsin) >= 0) { sc += 1; whyG.push('지지에 ' + m.branchSipsin + '(재능의 별)'); }
      var rt = relTypes(BRANCHES[m.branch], F.dayBranchChar);
      if (relHas(rt, ['합', '삼합'])) { sc += 2; whyG.push('일지와 ' + relPriority(rt)); }
      if (ELEMS[BRANCH_ELEM[m.branch]] === F.yongElem) { sc += 1; whyG.push('용신 ' + F.yongElem + ' 기운이 들어오는 달'); }
      if (['비견', '겁재'].indexOf(m.sipsin) >= 0) { sc -= 3; whyB.push(m.sipsin + '(경쟁·지출의 별)이 들어와 지출이 커짐'); }
      if (rt.indexOf('충') >= 0) { sc -= 3; whyB.push('일지와 충 — 계약·지출 변동 주의'); }
      return { m: m, sc: sc, whyG: whyG, whyB: whyB };
    });
    var goodMonths = mScored.slice().sort(function (a, b) { return b.sc - a.sc || a.m.order - b.m.order; }).slice(0, 3).map(function (x) {
      return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, kind: x.sc >= 4 ? 'best' : 'good', why: x.whyG.length ? x.whyG.join(', ') : '재물의 흐름이 무난한 달' };
    });
    var warnMonths = mScored.slice().sort(function (a, b) { return a.sc - b.sc || a.m.order - b.m.order; }).filter(function (x) { return x.sc <= -1 || x.whyB.length > 0; }).slice(0, 2).map(function (x) {
      return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, kind: 'warn', why: x.whyB.join(', ') };
    });
    if (!warnMonths.length) {
      var w = mScored.slice().sort(function (a, b) { return a.sc - b.sc || a.m.order - b.m.order; })[0];
      warnMonths.push({ when: monthWhen(w.m), short: monthShort(w.m), name: w.m.name, ganzhi: w.m.ganzhi, kind: 'warn', why: '큰 손재는 없지만 충동 지출을 조심 — 가장 조심할 달' });
    }

    // 주의 항목
    var cautions = [];
    if (F.groups['비겁'] >= 2) cautions.push(K.caution['보증']);
    if (pyeon >= 1 || typeKey === '편재형' || typeKey === '혼합형') cautions.push(K.caution['투자']);
    if (F.groups['비겁'] >= 1) cautions.push(K.caution['동업']);
    if (F.groups['식상'] >= 2) cautions.push(K.caution['충동']);
    if (jaeDaSinYak) cautions.push('재다신약(財多身弱 · 돈은 많으나 내 기운이 약해 감당하기 벅찬 구조) — 수입의 30%는 자동 저축·예금으로 분리하고, 빚을 내 투자·보증은 절대 하지 마세요.');
    if (!cautions.length) cautions.push(K.caution['충동']);
    cautions = cautions.filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 3);

    // 점수
    var sc = r.seun.scores.money;
    if (['정재', '편재'].indexOf(r.seun.stemSipsin) >= 0) sc += 4;
    if (jaegoBranches.length) sc += 2;
    if (hasSinsal(geumyeoList)) sc += 2;
    if (jaeDaSinYak) sc -= 5;
    if (r.seun.stemSipsin === '겁재' || r.seun.stemSipsin === '비견') sc -= 4;
    sc = clamp(sc, 35, 96);

    var seunHead;
    if (['정재', '편재'].indexOf(r.seun.stemSipsin) >= 0) seunHead = '2027년, 재물의 별(' + r.seun.stemSipsin + ')이 직접 들어오는 해';
    else if (['식신', '상관'].indexOf(r.seun.stemSipsin) >= 0) seunHead = '2027년, 실력·표현(식상)이 돈이 되는 해';
    else if (['비견', '겁재'].indexOf(r.seun.stemSipsin) >= 0) seunHead = '2027년, 지출과 경쟁이 커지는 해 — 새는 돈부터 막아야';
    else if (['정관', '편관'].indexOf(r.seun.stemSipsin) >= 0) seunHead = '2027년, 직책·계약으로 돈이 들어오는 해';
    else seunHead = '2027년, 배움·문서로 돈이 들어오는 해';

    var summary = typeMeta.title + '입니다. ' + typeMeta.desc + ' 재물의 별 오행은 ' + starElem + ' — ' + elemMeta + ' ' + strengthText +
      ' 2027 정미년에는 ' + r.seun.stemSipsin + '(천간)·' + r.seun.branchSipsin + '(지지)의 기운이 들어와 재물 지수 ' + sc + '점입니다.' +
      (jaegoBranches.length ? ' 재고(財庫 · 돈이 고이는 창고) ' + jaegoBranches.join('·') + '가 있어 모으는 그릇이 있습니다.' : '');

    var flow = {
      income: elemMeta,
      leak: leakText,
      keep: jaegoBranches.length
        ? '재고 ' + jaegoBranches.join('·') + '가 있어 목돈을 만들 그릇이 있습니다. 적금·예금·연금처럼 묶어 두는 저축이 잘 맞습니다.'
        : '재고가 뚜렷하지 않아 돈이 쉽게 흩어지기 쉬우니, 수입이 들어오는 날 자동 이체로 먼저 떼어 놓는 방식이 꼭 필요합니다.'
    };

    var actions = [
      goodMonths[0].short + ' 무렵 수입·계약·투자 결정 등 돈이 오가는 일정을 잡아 보기',
      typeKey === '편재형' ? '수익의 30%는 자동으로 안전한 통장에 분리하기' : (typeKey === '정재형' ? '월급 통장과 생활비 통장을 분리하고 자동 저축을 늘리기' : '본업 수입의 20%를 부업·투자 실험 자금으로만 쓰기'),
      warnMonths[0].short + '에는 5만 원 이상 지출은 하루 묵혀 결정하기'
    ];

    return {
      key: 'money', score: sc, headline: seunHead, summary: summary,
      type: { key: typeKey, title: typeMeta.title, desc: typeMeta.desc },
      star: { jeong: jeong, pyeon: pyeon, elem: starElem, elemHanja: ['木', '火', '土', '金', '水'][starElemIdx] },
      flow: flow, strengthText: strengthText, jaeDaSinYak: jaeDaSinYak,
      jaego: jaegoBranches, geumyeo: geumyeoList.map(function (h) { return h.pos + ' ' + h.branch; }),
      goodMonths: goodMonths, warnMonths: warnMonths,
      cautions: cautions, actions: actions
    };
  }

  /* ============================================================ 4. 직장·이직·사업운 */
  function computeWork(r, F) {
    var K = getK().work || {};
    var c = F.counts;
    var emp = c['정관'] * 2 + c['편관'] * 1.5 + c['정인'] * 1.5 + c['편인'] * 1;
    var biz = c['식신'] * 1.5 + c['상관'] * 1.5 + c['정재'] * 1.2 + c['편재'] * 1.5 + c['비견'] * 1 + c['겁재'] * 1.2;
    var tot = emp + biz;
    var empPct = tot ? Math.round(emp / tot * 100) : 50;
    empPct = Math.max(12, Math.min(88, empPct));
    var bizPct = 100 - empPct;
    var typeKey;
    if (c['편관'] >= 2 && (c['정인'] + c['편인']) >= 1 && empPct >= 45) typeKey = '전문직형';
    else if (empPct >= 62) typeKey = '직장인형';
    else if (bizPct >= 62) typeKey = '사업가형';
    else typeKey = '하이브리드형';
    var typeMeta = K.type[typeKey];

    // 십성 묶음 상위
    var groupsArr = ['관성', '식상', '인성', '재성', '비겁'].map(function (g) { return { g: g, n: F.groups[g] }; })
      .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; });
    var groupBullets = groupsArr.slice(0, 3).map(function (x) { return { group: x.g, count: x.n, text: K.groups[x.g] }; });

    // 적성 분야
    var C = getC();
    var dmJobs = ((C.elements || {})[F.dayElem] || {}).jobs || '';
    var yongJobs = ((C.elements || {})[F.yongElem] || {}).jobs || '';
    var topGroup = groupsArr.length ? groupsArr[0].g : '관성';
    var groupJobs = K.fieldsByGroup[topGroup] || '';
    var fields = [];
    [dmJobs, groupJobs, yongJobs].join('·').split('·').forEach(function (f) {
      f = f.trim(); if (f && fields.indexOf(f) < 0) fields.push(f);
    });
    fields = fields.slice(0, 9);

    // 상사 / 동료
    var bossText;
    if (c['상관'] >= 2) bossText = K.boss['상관'];
    else if (c['편관'] >= 1 && c['편관'] >= c['정관']) bossText = K.boss['편관'];
    else if (c['정관'] >= 1) bossText = K.boss['정관'];
    else if (c['겁재'] >= 2) bossText = K.boss['겁재'];
    else if (c['비견'] >= 2) bossText = K.boss['비견'];
    else bossText = K.boss['기본'];
    var peerText;
    if (c['겁재'] >= 2) peerText = K.boss['겁재'];
    else if (c['비견'] >= 2) peerText = K.boss['비견'];
    else peerText = '동료 사이에 큰 경쟁은 없지만, 역할과 마감을 글로 남겨 두면 오해가 줄어듭니다.';

    // 2027 월별 — 승진 / 이직 / 주의
    var monthBranchChar = r.pillars.filter(function (p) { return p.pos === 'month'; })[0].branch;
    var mScored = r.seun.months.map(function (m) {
      var rt = relTypes(BRANCHES[m.branch], F.dayBranchChar);
      var rtWork = relTypes(BRANCHES[m.branch], monthBranchChar);
      var pro = 0, change = 0, whyPro = [], whyCh = [], whyB = [];
      if (['정관', '편관'].indexOf(m.sipsin) >= 0) { pro += 3; whyPro.push(m.sipsin + '(직책의 별)이 들어옴'); }
      if (['정인', '편인'].indexOf(m.sipsin) >= 0) { pro += 2; whyPro.push(m.sipsin + '(자격·문서의 별)'); }
      if (['식신', '상관'].indexOf(m.sipsin) >= 0) { change += 3; whyCh.push(m.sipsin + '(재능의 별)이 실력을 드러냄'); }
      if (['정재', '편재'].indexOf(m.sipsin) >= 0) { change += 3; whyCh.push(m.sipsin + '(성과의 별)'); }
      if (['식신', '상관'].indexOf(m.branchSipsin) >= 0) change += 1;
      if (['정관', '편관'].indexOf(m.branchSipsin) >= 0) pro += 1;
      if (relHas(rt, ['합', '삼합'])) { pro += 1; change += 1; }
      if (rtWork.indexOf('충') >= 0) { pro -= 2; change -= 2; whyB.push('월지(직장 자리)와 충 — 직장 변동 주의'); }
      if (['상관', '겁재'].indexOf(m.sipsin) >= 0) { pro -= 1; change -= 1; whyB.push(m.sipsin + '(날카로움·경쟁의 별)이 들어옴'); }
      if (ELEMS[BRANCH_ELEM[m.branch]] === F.yongElem) { pro += 1; change += 1; }
      return { m: m, pro: pro, change: change, whyPro: whyPro, whyCh: whyCh, whyB: whyB };
    });
    function topMonths(key, whyKey, n) {
      return mScored.slice().sort(function (a, b) { return b[key] - a[key] || a.m.order - b.m.order; })
        .filter(function (x) { return x[key] >= 2; }).slice(0, n).map(function (x) {
          return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, kind: 'good', why: x[whyKey].length ? x[whyKey].join(', ') : '흐름이 무난한 달' };
        });
    }
    var promoteMonths = topMonths('pro', 'whyPro', 2);
    var changeMonths = topMonths('change', 'whyCh', 2);
    if (!promoteMonths.length) {
      var bp = mScored.slice().sort(function (a, b) { return b.pro - a.pro || a.m.order - b.m.order; })[0];
      promoteMonths.push({ when: monthWhen(bp.m), short: monthShort(bp.m), name: bp.m.name, ganzhi: bp.m.ganzhi, kind: 'good', why: '강한 달은 아니지만 승진·평가에 무난한 달' });
    }
    if (!changeMonths.length) {
      var bc = mScored.slice().sort(function (a, b) { return b.change - a.change || a.m.order - b.m.order; })[0];
      changeMonths.push({ when: monthWhen(bc.m), short: monthShort(bc.m), name: bc.m.name, ganzhi: bc.m.ganzhi, kind: 'good', why: '강한 달은 아니지만 이직·업무 변화에 무난한 달' });
    }
    var warnMonths = mScored.slice().sort(function (a, b) { return (a.pro + a.change) - (b.pro + b.change) || a.m.order - b.m.order; }).slice(0, 2).map(function (x) {
      return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, kind: 'warn', why: x.whyB.length ? x.whyB.join(', ') : '직장·업무 변동에 신중해야 할 달' };
    });

    var sc = r.seun.scores.work;
    if (['정관', '편관'].indexOf(r.seun.stemSipsin) >= 0) sc += 4;
    if (['식신', '상관'].indexOf(r.seun.stemSipsin) >= 0) sc += 2;
    if (r.seun.relations.some(function (x) { return x.type === '충'; })) sc -= 3;
    sc = clamp(sc, 35, 96);

    var headline;
    if (['정관', '편관'].indexOf(r.seun.stemSipsin) >= 0) headline = '2027년, 직책·평가가 오르는 해 — 승진·이직에 힘이 실립니다';
    else if (['식신', '상관'].indexOf(r.seun.stemSipsin) >= 0) headline = '2027년, 실력이 드러나는 해 — 이직·수주·부업에 유리';
    else if (['정재', '편재'].indexOf(r.seun.stemSipsin) >= 0) headline = '2027년, 성과가 소득으로 확인되는 해';
    else if (['비견', '겁재'].indexOf(r.seun.stemSipsin) >= 0) headline = '2027년, 독립·경쟁의 해 — 역할 분담이 관건';
    else headline = '2027년, 자격·배움으로 자리를 굳히는 해';

    var summary = typeMeta.title + '입니다. ' + typeMeta.desc + ' 십성 분포로 보면 직장인 적성 ' + empPct + '% · 사업가 적성 ' + bizPct + '%이며, ' +
      '가장 강한 기운은 ' + topGroup + '(' + F.groups[topGroup] + '개)입니다. 2027 정미년 직업 지수는 ' + sc + '점입니다.';

    var actions = [
      changeMonths[0].short + ' — 이직·지원·수주·제안서를 내기 좋은 달',
      promoteMonths[0].short + ' — 승진·평가·보고가 잘 통하는 달, 성과를 숫자로 정리해 올리기',
      warnMonths[0].short + ' — 계약·이직 결정은 한 번 더 확인하고 시기 조율하기'
    ];

    return {
      key: 'work', score: sc, headline: headline, summary: summary,
      fit: { typeKey: typeKey, title: typeMeta.title, desc: typeMeta.desc, empPct: empPct, bizPct: bizPct },
      groups: groupBullets,
      fields: fields,
      relations: { boss: { title: '상사·윗사람', text: bossText }, peer: { title: '동료·협업', text: peerText } },
      promoteMonths: promoteMonths, changeMonths: changeMonths, warnMonths: warnMonths,
      actions: actions
    };
  }

  /* ============================================================ 5. 건강·체질운 */
  function computeHealth(r, F) {
    var K = getK().health || {};
    var excess = [], deficient = [];
    ELEMS.forEach(function (e, i) {
      var p = F.pctArr[i];
      var meta = K.byElement[e];
      if (p >= 25 || i === F.strongIdx && p >= 20) {
        excess.push({ elem: e, hanja: ['木', '火', '土', '金', '水'][i], percent: p, organ: meta.organ, text: meta.excess, care: meta.care });
      }
      if (p <= 12 || i === F.weakIdx && p <= 15) {
        deficient.push({ elem: e, hanja: ['木', '火', '土', '金', '水'][i], percent: p, organ: meta.organ, text: meta.deficient, care: meta.care });
      }
    });
    excess.sort(function (a, b) { return b.percent - a.percent; });
    deficient.sort(function (a, b) { return a.percent - b.percent; });
    if (!excess.length) excess.push({ elem: ELEMS[F.strongIdx], hanja: ['木', '火', '土', '金', '水'][F.strongIdx], percent: F.pctArr[F.strongIdx], organ: K.byElement[ELEMS[F.strongIdx]].organ, text: K.byElement[ELEMS[F.strongIdx]].excess, care: K.byElement[ELEMS[F.strongIdx]].care });
    if (!deficient.length) deficient.push({ elem: ELEMS[F.weakIdx], hanja: ['木', '火', '土', '金', '水'][F.weakIdx], percent: F.pctArr[F.weakIdx], organ: K.byElement[ELEMS[F.weakIdx]].organ, text: K.byElement[ELEMS[F.weakIdx]].deficient, care: K.byElement[ELEMS[F.weakIdx]].care });

    var excessElems = excess.map(function (x) { return x.elem; });

    // 2027 월별 — 주의 / 회복
    var mScored = r.seun.months.map(function (m) {
      var el = ELEMS[BRANCH_ELEM[m.branch]];
      var rt = relTypes(BRANCHES[m.branch], F.dayBranchChar);
      var warn = 0, good = 0, whyW = [], whyG = [];
      if (excessElems.indexOf(el) >= 0) { warn += 3; whyW.push(el + ' 기운이 겹치는 달'); }
      if (rt.indexOf('충') >= 0) { warn += 2; whyW.push('일지와 충 — 체력 소모'); }
      if (['편관', '상관'].indexOf(m.sipsin) >= 0) warn += 1;
      if (el === F.yongElem) { good += 3; whyG.push('보완이 필요한 ' + F.yongElem + ' 기운이 들어오는 달'); }
      if (['정인', '편인'].indexOf(m.sipsin) >= 0) good += 1;
      if (relHas(rt, ['합', '삼합'])) good += 1;
      return { m: m, warn: warn, good: good, whyW: whyW, whyG: whyG };
    });
    function pick(key, whyKey, n) {
      return mScored.slice().sort(function (a, b) { return b[key] - a[key] || a.m.order - b.m.order; })
        .filter(function (x) { return x[key] >= 2; }).slice(0, n).map(function (x) {
          return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, why: x[whyKey].length ? x[whyKey].join(', ') : '흐름이 무난한 달' };
        });
    }
    var seasonalWarn = pick('warn', 'whyW', 3);
    var seasonalGood = pick('good', 'whyG', 2);
    if (!seasonalWarn.length) {
      var w0 = mScored.slice().sort(function (a, b) { return b.warn - a.warn || a.m.order - b.m.order; })[0];
      seasonalWarn.push({ when: monthWhen(w0.m), short: monthShort(w0.m), name: w0.m.name, ganzhi: w0.m.ganzhi, why: '큰 자극은 없지만 환절기 체력 관리가 필요한 달' });
    }

    var constitution = excess[0].elem + '(' + excess[0].hanja + ') 기운이 강하고 ' + deficient[0].elem + '(' + deficient[0].hanja + ') 기운이 부족한 체질 — ' +
      excess[0].organ + ' 쪽은 기운이 넘쳐 탈이 나기 쉽고, ' + deficient[0].organ + ' 쪽은 기운이 부족해 지기 쉬운 체질입니다. ' +
      (F.strength === '신강' ? '신강(身强 · 내 기운이 강한 편)이라 체력의 바탕은 좋지만 과로를 모릅니다. 일정을 비워 쉬는 것도 계획에 넣으세요.' : (F.strength === '신약' ? '신약(身弱 · 내 기운이 약한 편)이라 회복이 느립니다. 잠과 식사를 먼저 챙기고 무리한 다이어트·야근을 피하세요.' : '중화(中和 · 균형이 잡힌 편)이라 컨디션 기복은 적지만, 생활 리듬이 흐트러지면 빨리 무너집니다.'));

    var stressText = K.stress[ELEMS[F.strongIdx]] || '';
    var yFood = K.food[F.yongElem] || '';
    var sc = r.seun.scores.health;
    if (F.yongPct >= 12) sc += 3;
    if (F.yongPct < 8) sc -= 5;
    if (excess[0].percent >= 35) sc -= 3;
    sc = clamp(sc, 35, 96);

    var headline = F.yongPct < 10
      ? deficient[0].elem + ' 기운이 부족한 체질 — 쉬지 않으면 먼저 드러나는 해'
      : (excess[0].percent >= 32 ? excess[0].elem + ' 기운이 넘치는 해 — 열·과로를 식혀야' : '오행이 비교적 고른 편 — 체력 관리가 곧 재산인 해');

    var summary = '오행 비율은 ' + ELEMS.map(function (e, i) { return e + ' ' + pct1(F.pctArr[i]) + '%'; }).join(', ') + '입니다. ' +
      '가장 강한 ' + excess[0].elem + ' ' + pct1(excess[0].percent) + '%는 ' + excess[0].organ + ' 쪽을 자극하고, 가장 약한 ' + deficient[0].elem + ' ' + pct1(deficient[0].percent) + '%는 ' + deficient[0].organ + ' 쪽을 보호해 줄 기운이 부족합니다.';

    var actions = [
      '매일 물 1.5~2L와 수면 7시간 지키기 — 부족한 ' + F.yongElem + ' 기운을 채우는 기본',
      excess[0].elem + ' 과다를 식히는 습관: ' + stressText.split('.')[0] + '.',
      seasonalWarn[0].short + ' 무렵 컨디션 체크(혈압·수면·소화)와 정기검진 일정 잡기'
    ];

    return {
      key: 'health', score: sc, headline: headline, summary: summary,
      constitution: constitution,
      excess: excess.slice(0, 2), deficient: deficient.slice(0, 2),
      seasonalWarn: seasonalWarn, seasonalGood: seasonalGood,
      stress: stressText, foods: yFood, avoid: K.stress[ELEMS[F.strongIdx]] ? (getK().luck && getK().luck.avoid ? getK().luck.avoid[ELEMS[F.strongIdx]] : '') : '',
      habits: (getK().luck && getK().luck.habit ? getK().luck.habit[F.yongElem] : []).slice(0, 3),
      actions: actions
    };
  }

  /* ============================================================ 6. 대인·귀인·구설운 */
  function computePeople(r, F) {
    var K = getK().people || {};
    var ss = detectSinsal(r, F);

    // 귀인 띠 · 오행 (천을귀인 기준)
    var ceTargets = (CHEONEUL[F.dayStem] || []).map(function (bi) {
      return { branch: BRANCHES[bi], animal: ANIMALS[bi], elem: ELEMS[BRANCH_ELEM[bi]] };
    });
    var nobleAnimals = ceTargets.map(function (t) { return t.animal + '띠(' + t.branch + '·' + t.elem + ')'; });
    var nobleElem = ceTargets[0] ? ceTargets[0].elem : F.yongElem;
    var nobleTrait = K.noble[nobleElem] || '';

    var cheoneulHits = ss['천을귀인'];
    var nobleHits = [];
    ['천을귀인', '천덕귀인', '월덕귀인', '문창귀인', '금여'].forEach(function (k) {
      if (hasSinsal(ss[k])) nobleHits.push({ key: k, name: (getK().sinsal[k] || {}).name || k, easy: (getK().sinsal[k] || {}).easy || '', desc: (getK().sinsal[k] || {}).desc || '', where: sinsalWhere(ss[k]) });
    });

    // 인간관계 성향 (상위 3개 십성)
    var sorted = Object.keys(F.counts).filter(function (k) { return F.counts[k] > 0; })
      .sort(function (a, b) { return F.counts[b] - F.counts[a]; });
    var relationBullets = sorted.slice(0, 3).map(function (k) { return { star: k, count: F.counts[k], text: K.relation[k] || '' }; });

    // 2027 월별 구설·관재 주의 / 좋은 인연
    var mScored = r.seun.months.map(function (m) {
      var rt = relTypes(BRANCHES[m.branch], F.dayBranchChar);
      var warn = 0, good = 0, whyW = [], whyG = [];
      if (['상관', '편관', '겁재'].indexOf(m.sipsin) >= 0) {
        warn += (m.sipsin === '상관' ? 3 : 2.5);
        whyW.push(m.sipsin + '(' + (m.sipsin === '상관' ? '말실수' : (m.sipsin === '편관' ? '압박·관재' : '경쟁·시비')) + '의 별)이 천간에');
      }
      if (['상관', '편관', '겁재'].indexOf(m.branchSipsin) >= 0) warn += 1;
      if (rt.indexOf('충') >= 0) { warn += 2; whyW.push('일지와 충 — 말다툼·계약 분쟁'); }
      if (rt.indexOf('형') >= 0) { warn += 1; whyW.push('일지와 형 — 서운함·견제'); }
      if (['정인', '편인', '정관'].indexOf(m.sipsin) >= 0) { good += 2.5; whyG.push(m.sipsin + '(도움·신뢰의 별)이 들어옴'); }
      if (ceTargets.some(function (t) { return t.branch === BRANCHES[m.branch]; })) { good += 2; whyG.push('귀인 띠(' + BRANCHES[m.branch] + ')가 들어오는 달'); }
      if (relHas(rt, ['합', '삼합'])) good += 2;
      if (ELEMS[BRANCH_ELEM[m.branch]] === F.yongElem) good += 1;
      return { m: m, warn: warn, good: good, whyW: whyW, whyG: whyG };
    });
    var warnMonths = mScored.slice().sort(function (a, b) { return b.warn - a.warn || a.m.order - b.m.order; })
      .filter(function (x) { return x.warn >= 2.5; }).slice(0, 3).map(function (x) {
        return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, why: x.whyW.join(', ') };
      });
    var goodMonths = mScored.slice().sort(function (a, b) { return b.good - a.good || a.m.order - b.m.order; })
      .filter(function (x) { return x.good >= 2; }).slice(0, 2).map(function (x) {
        return { when: monthWhen(x.m), short: monthShort(x.m), name: x.m.name, ganzhi: x.m.ganzhi, why: x.whyG.join(', ') };
      });
    if (!warnMonths.length) {
      var w0 = mScored.slice().sort(function (a, b) { return b.warn - a.warn || a.m.order - b.m.order; })[0];
      warnMonths.push({ when: monthWhen(w0.m), short: monthShort(w0.m), name: w0.m.name, ganzhi: w0.m.ganzhi, why: '큰 구설은 없지만 말실수·계약 확인이 필요한 달' });
    }
    if (!goodMonths.length) {
      var g0 = mScored.slice().sort(function (a, b) { return b.good - a.good || a.m.order - b.m.order; })[0];
      goodMonths.push({ when: monthWhen(g0.m), short: monthShort(g0.m), name: g0.m.name, ganzhi: g0.m.ganzhi, why: '귀인·도움의 흐름이 무난한 달' });
    }

    var guanJae = (F.counts['편관'] >= 2 || F.counts['상관'] >= 2)
      ? '구설·관재(官司 · 법적 분쟁) 주의 신호가 있습니다. 계약서·보증·SNS 글·말 한마디를 특히 조심하고, 중요한 약속은 반드시 문서로 남기세요.'
      : '큰 관재(법적 분쟁) 신호는 드물지만, 말실수와 계약서 확인만 습관으로 들이면 충분합니다.';

    var sc = 62 + cheoneulHits.length * 6 + (hasSinsal(ss['천덕귀인']) ? 4 : 0) + (hasSinsal(ss['월덕귀인']) ? 4 : 0) +
      F.groups['인성'] * 2 + F.counts['정관'] * 1.5 - F.counts['상관'] * 1.5 - F.counts['편관'] * 1.5 - F.counts['겁재'] * 1;
    if (r.seun.relations.some(function (x) { return x.type === '충'; })) sc -= 3;
    sc = clamp(sc, 35, 96);

    var headline;
    if (cheoneulHits.length) headline = '천을귀인이 원국에 있는 해 — 어려울 때 도와주는 사람이 따릅니다';
    else if (hasSinsal(ss['천덕귀인']) || hasSinsal(ss['월덕귀인'])) headline = '천덕·월덕의 덕 — 말과 행동이 신뢰를 만드는 해';
    else if (F.counts['상관'] >= 2 || F.counts['편관'] >= 2) headline = '말과 계약을 조심해야 하는 해 — 구설을 줄이면 사람이 남습니다';
    else headline = '귀인 띠(' + (ceTargets[0] ? ceTargets[0].animal : '') + '띠 등)를 곁에 두면 힘이 되는 해';

    var summary = '일간 ' + F.dayStemChar + '(' + F.dayElem + ') 기준 천을귀인(天乙貴人 · 최고의 귀인 별)은 ' + nobleAnimals.join('·') + '입니다. ' +
      (cheoneulHits.length ? '원국에 천을귀인이 ' + sinsalWhere(cheoneulHits) + '에 있어 어려울 때 도움을 주는 사람이 따릅니다.' : '원국에는 천을귀인이 직접 보이지 않지만, 위 띠를 가진 사람이나 그 띠가 들어오는 해·달에 귀인을 만납니다.') + ' ' +
      '2027 정미년 대인 지수는 ' + sc + '점입니다.';

    var advice = [];
    advice.push('나를 돕는 귀인 — ' + nobleAnimals.join(', ') + ' 사람입니다. ' + nobleTrait);
    advice.push(getK().luck && getK().luck.habit ? ('내 용신 ' + F.yongElem + ' 기운의 사람과 어울리면 편합니다 — ' + (getK().luck.time[F.yongElem] || '') + '에 태어난 사람, ' + F.yongElem + ' 계열 일을 하는 사람.') : '');
    advice.push(guanJae);
    advice = advice.filter(Boolean).slice(0, 3);

    var actions = [
      goodMonths[0].short + ' — 소개·미팅·사람을 만나기에 좋은 달',
      warnMonths[0].short + ' — 중요한 말·계약·SNS 글은 하루 묵혀서 올리기',
      '귀인 띠(' + (ceTargets.map(function (t) { return t.animal; }).join('·')) + ') 사람에게 한 달에 한 번 먼저 안부 전하기'
    ];

    return {
      key: 'people', score: sc, headline: headline, summary: summary,
      cheoneul: { hits: cheoneulHits.map(function (h) { return h.pos + ' ' + h.branch; }), targets: ceTargets, animals: nobleAnimals, elem: nobleElem, trait: nobleTrait },
      nobleHits: nobleHits,
      relations: relationBullets,
      warnMonths: warnMonths, goodMonths: goodMonths,
      guanJae: guanJae, advice: advice, actions: actions,
      sinsalAll: ss
    };
  }

  /* ============================================================ 8. 개운 처방 */
  function computeLuck(r, F) {
    var K = getK().luck || {};
    var C = getC();
    var yongIdx = F.yongIdx;
    var helperIdx = (yongIdx + 4) % 5;
    var yongElem = ELEMS[yongIdx];
    var helperElem = ELEMS[helperIdx];
    var avoidIdx = F.strongIdx;
    if (avoidIdx === yongIdx || avoidIdx === helperIdx) {
      var alt = 0; F.pctArr.forEach(function (v, i) { if (i !== yongIdx && i !== helperIdx && v > F.pctArr[alt]) alt = i; });
      avoidIdx = alt;
    }
    var avoidElem = ELEMS[avoidIdx];
    var yi = C.elements[yongElem] || {};
    var hi = C.elements[helperElem] || {};
    var ai = C.elements[avoidElem] || {};
    var dev = 0; F.pctArr.forEach(function (v) { dev += Math.abs(v - 20); });
    var sc = clamp(100 - dev * 0.9, 30, 97);

    var habits = (K.habit[yongElem] || []).slice();
    var time = K.time[yongElem] || '';
    var avoidText = K.avoid[avoidElem] || '';
    var seunElem = '화·토';
    var seunHelps = yongElem === '화' || yongElem === '토' || helperElem === '화' || helperElem === '토';

    var headline = F.yongPct < 10
      ? '부족한 ' + yongElem + '(' + yi.hanja + ') 기운이 열쇠 — 색·방향·습관으로 채우세요'
      : '용신 ' + yongElem + '(' + yi.hanja + ') 기운을 곁에 두면 운이 트입니다';

    var summary = '내 사주의 용신(用神 · 균형을 맞춰 주는 가장 필요한 기운)은 ' + yongElem + '(' + yi.hanja + ')이고 현재 비율은 ' + pct1(F.yongPct) + '%입니다. ' +
      yi.nature + '. ' + (F.yongPct < 15 ? (yi.weak || '') : (yi.strong || '')) + ' ' +
      '희신(喜神 · 용신을 도와주는 기운)은 ' + helperElem + '(' + hi.hanja + ')이며, 지나쳐 균형을 깨는 기신(忌神)은 ' + avoidElem + '(' + ai.hanja + ' ' + pct1(F.pctArr[avoidIdx]) + '%)입니다.';

    var plan2027 = [];
    plan2027.push('2027 정미년은 丁화·未토의 해입니다. ' + (seunHelps ? '용신 ' + yongElem + ' 기운을 도와주는 해이니, 새 시작·이직·관계·투자 공부를 적극적으로 움직이세요.' : '화·토 기운이 강해져 ' + yongElem + '이 더 필요합니다. ' + (habits[0] ? habits[0] + '부터 매일 실천하세요.' : '생활 습관으로 보완하세요.')));
    plan2027.push('행운의 시간대 — ' + time + '에 중요한 약속·미팅·지원을 잡으면 한결 편합니다.');
    plan2027.push('옷·소품·방 색은 ' + (yi.color || []).join('·') + '을 메인으로, ' + (ai.color || []).join('·') + '은 포인트 정도로만 씁니다.');

    return {
      key: 'luck', score: sc, headline: headline, summary: summary,
      yong: { elem: yongElem, hanja: yi.hanja, percent: pct1(F.yongPct), nature: yi.nature || '', season: yi.season || '', color: yi.color || [], numbers: yi.numbers || [], direction: yi.direction || '', body: yi.body || '', item: yi.item || '', jobs: yi.jobs || '' },
      helper: { elem: helperElem, hanja: hi.hanja, percent: pct1(F.pctArr[helperIdx]), color: hi.color || [], numbers: hi.numbers || [], direction: hi.direction || '', item: hi.item || '' },
      avoid: { elem: avoidElem, hanja: ai.hanja, percent: pct1(F.pctArr[avoidIdx]), text: avoidText, color: ai.color || [] },
      habits: habits, foods: (getK().health && getK().health.food ? getK().health.food[yongElem] : '') || '', time: time,
      plan2027: plan2027, scoreLabel: '오행 균형 지수'
    };
  }

  /* ============================================================ 7. 두 사람 궁합 */
  function compatStem(a, b) {
    var sa = a.dayStem, sb = b.dayStem;
    var ea = STEM_ELEM[sa], eb = STEM_ELEM[sb];
    var pair = STEMS[sa] + ' · ' + STEMS[sb];
    var type, specific;
    if ((sa + 5) % 10 === sb) {
      var hapElem = ['토', '금', '수', '목', '화'][Math.min(sa, sb) % 5];
      type = '합';
      specific = STEMS[sa] + '과 ' + STEMS[sb] + '은 천간합(天干合)을 이루어 ' + hapElem + ' 기운을 만듭니다.';
    } else if ((sa + 6) % 10 === sb) {
      type = '충';
      specific = STEMS[sa] + '과 ' + STEMS[sb] + '은 천간충(天干沖)으로 정면으로 부딪힙니다.';
    } else if (ea === eb) {
      type = '같음';
      specific = STEMS[sa] + '과 ' + STEMS[sb] + '은 같은 ' + ELEMS[ea] + ' 기운입니다.';
    } else if ((ea + 1) % 5 === eb) {
      type = '상생';
      specific = 'A의 ' + ELEMS[ea] + ' 기운이 B의 ' + ELEMS[eb] + ' 기운을 살려 줍니다.';
    } else if ((eb + 1) % 5 === ea) {
      type = '상생';
      specific = 'B의 ' + ELEMS[eb] + ' 기운이 A의 ' + ELEMS[ea] + ' 기운을 살려 줍니다.';
    } else {
      type = '상극';
      specific = (ea + 2) % 5 === eb ? ('A의 ' + ELEMS[ea] + ' 기운이 B의 ' + ELEMS[eb] + ' 기운을 누릅니다.') : ('B의 ' + ELEMS[eb] + ' 기운이 A의 ' + ELEMS[ea] + ' 기운을 누릅니다.');
    }
    var meta = (getK().compat || {}).stemRelation[type];
    return { type: type, pair: pair, title: meta.title, desc: meta.desc + ' ' + specific };
  }

  function compatBranch(a, b) {
    var types = relTypes(a.dayBranchChar, b.dayBranchChar);
    var primary = relPriority(types);
    var rels = global.SajuEngine.relationBetween(a.dayBranchChar, b.dayBranchChar);
    var meta = (getK().compat || {}).branchRelation[primary];
    var same = a.dayBranchChar === b.dayBranchChar;
    return {
      primary: primary, types: types, same: same,
      chips: rels.map(function (x) { return x.label; }).concat(same ? [a.dayBranchChar + '·' + b.dayBranchChar + ' 같은 글자'] : []),
      pair: a.dayBranchChar + ' · ' + b.dayBranchChar,
      title: meta.title, desc: (same ? '두 사람의 배우자궁이 같은 ' + a.dayBranchChar + ' 글자로 생활 방식이 닮아 있어 편하지만, 고집이 겹치면 누구도 물러서지 않습니다. ' : '') + meta.desc
    };
  }

  function compat(rA, rB) {
    var FA = buildFacts(rA), FB = buildFacts(rB);
    var K = getK().compat || {};
    var K2 = getK();

    var stem = compatStem(FA, FB);
    var branch = compatBranch(FA, FB);

    // 오행 보완
    var coverA = [], coverB = [], overlap = [];
    ELEMS.forEach(function (e, i) {
      var pa = FA.pctArr[i], pb = FB.pctArr[i];
      if (pa < 13 && pb >= 18) coverA.push({ elem: e, a: pa, b: pb });
      if (pb < 13 && pa >= 18) coverB.push({ elem: e, a: pa, b: pb });
      if (pa >= 28 && pb >= 28) overlap.push({ elem: e, a: pa, b: pb });
    });
    var yongInB = FB.yongPct >= 15, yongInA = FA.yongPct >= 15;
    var coverCount = Math.min(coverA.length + coverB.length, 3);

    // 서로를 보는 십성
    var aSeesB = global.SajuEngine.sipsin(FA.dayStem, FB.dayStem);
    var bSeesA = global.SajuEngine.sipsin(FB.dayStem, FA.dayStem);
    var crossA = (K.crossStar || {})[aSeesB] || '', crossB = (K.crossStar || {})[bSeesA] || '';

    // 점수
    var stemAdj = { '합': 14, '상생': 7, '같음': 1, '상극': -6, '충': -8 }[stem.type];
    var branchAdj = { '합': 13, '삼합': 10, '충': -13, '형': -8, '파': -6, '해': -5, 'none': 0 }[branch.primary];
    var base = 57 + stemAdj + branchAdj;
    base += Math.min(coverA.length + coverB.length, 2) * 4;
    base += (yongInB ? 4 : 0) + (yongInA ? 4 : 0);
    if (overlap.length) base -= 4;
    if ((FA.dayStem % 2) !== (FB.dayStem % 2)) base += 3;

    var ssA = detectSinsal(rA, FA), ssB = detectSinsal(rB, FB);
    var charmA = hasSinsal(ssA['도화']) || hasSinsal(ssA['홍염']);
    var charmB = hasSinsal(ssB['도화']) || hasSinsal(ssB['홍염']);
    var fireAvg = (FA.pctArr[1] + FB.pctArr[1]) / 2;

    var loveScore = clamp(base + (charmA ? 2 : 0) + (charmB ? 2 : 0) + (fireAvg >= 18 ? 2 : 0));
    // 결혼: 배우자 별 cross
    var mArr = FA.gender === 'm' ? ['정재', '편재'] : ['정관', '편관'];
    var fArr = FB.gender === 'f' ? ['정관', '편관'] : ['정재', '편재'];
    var marryBonus = 0;
    if (mArr.indexOf(bSeesA) >= 0 || fArr.indexOf(aSeesB) >= 0) marryBonus += 5;
    if (mArr.indexOf(aSeesB) >= 0 || fArr.indexOf(bSeesA) >= 0) marryBonus += 5;
    var marriageScore = clamp(base + marryBonus + (branch.primary === '합' ? 4 : (branch.primary === '충' ? -4 : 0)));

    // 속궁합
    var intimacy = 55 + { '합': 16, '삼합': 12, '충': 4, '형': -4, '파': -5, '해': -3, 'none': 0 }[branch.primary];
    intimacy += (FA.dayStem % 2) !== (FB.dayStem % 2) ? 6 : 0;
    intimacy += (charmA ? 3 : 0) + (charmB ? 3 : 0);
    intimacy += { '합': 6, '상생': 3, '충': -4, '상극': -3, '같음': 0 }[stem.type];
    if (FA.pctArr[4] >= 12 && FB.pctArr[4] >= 12 && FA.pctArr[1] >= 12 && FB.pctArr[1] >= 12) intimacy += 3;
    intimacy = clamp(intimacy);

    // 사업 궁합
    var biz = 56 + Math.min(coverA.length + coverB.length, 2) * 4 + (yongInB ? 3 : 0) + (yongInA ? 3 : 0);
    biz += { '합': 5, '삼합': 8, '충': -8, '형': -6, '파': -4, '해': -2, 'none': 0 }[branch.primary];
    var grpA = GROUP[bSeesA], grpB = GROUP[aSeesB];
    if (grpA === '재성' || grpA === '식상') biz += 4; else if (grpA === '관성') biz += 2; else if (grpA === '비겁') biz -= 3;
    if (grpB === '재성' || grpB === '식상') biz += 4; else if (grpB === '관성') biz += 2; else if (grpB === '비겁') biz -= 3;
    biz = clamp(biz);

    var overall = clamp(loveScore * 0.25 + marriageScore * 0.3 + intimacy * 0.2 + biz * 0.25 + 3, 30, 98);
    var grade = '';
    (K.scoreLabel || []).forEach(function (row) { if (!grade && overall >= row[0]) grade = row[1]; });

    // 테마별 한 줄 설명
    var branchShort = { '합': '육합', '삼합': '삼합', '충': '충', '형': '형', '파': '파', '해': '해', 'none': '무합무충' }[branch.primary];
    var loveText = '연애에서는 ' + stem.title.split('(')[0] + '의 일간 조합과 배우자궁 ' + branchShort + '이 핵심입니다. ' +
      (branch.primary === '합' || branch.primary === '삼합' ? '처음부터 말이 잘 통하고 함께 있으면 편안함이 큽니다.' :
        branch.primary === '충' ? '서로 강하게 끌리지만 생활 습관에서 부딪히기 쉬우니 데이트 규칙을 정해 두세요.' : '담담하지만 꾸준하게 쌓아 가는 연애에 어울립니다.') +
      (charmA || charmB ? ' 도화·홍염의 매력이 있어 서로에게 설렘을 주는 사이입니다.' : '');
    var marriageText = '결혼 생활에서는 배우자궁의 ' + relLabel(branch.primary) + '이 ' + (branch.primary === '합' || branch.primary === '삼합' ? '좋게 작용해 가정을 꾸리는 데 유리합니다.' : (branch.primary === '충' ? '걸림돌이 되니 화해 규칙과 재정 분담을 문서로 정해 두세요.' : '있다면 작은 배려와 대화로 다잡을 수 있습니다.')) +
      ' 서로가 보는 십성은 A→B ' + aSeesB + ', B→A ' + bSeesA + '입니다.';
    var intimacyText = '속궁합은 일지 ' + relLabel(branch.primary) + '과 음양 ' + ((FA.dayStem % 2) !== (FB.dayStem % 2) ? '조화(서로 다른 음양)' : '같음') + ', ' +
      (charmA || charmB ? '도화·홍염의 매력' : '매력 별은 없음') + '으로 봅니다. ' +
      (branch.primary === '합' || branch.primary === '삼합' ? '몸과 마음의 리듬이 잘 맞아 친밀감이 자연스럽습니다.' : (branch.primary === '충' ? '끌림은 강하지만 성급함·잔소리가 분위기를 깨니 여유를 두세요.' : '대체로 무난하며, 표현을 자주 하면 더 좋아집니다.'));
    var bizText = '사업·동반 궁합은 오행 보완 ' + (coverA.length + coverB.length) + '곳과 일지 ' + relLabel(branch.primary) + '(으)로 봅니다. ' +
      (coverCount >= 2 ? '서로에게 부족한 오행을 채워 주어 함께하면 시너지가 납니다.' : '서로의 강점이 겹치지 않게 역할을 나누면 좋습니다.') +
      (branch.primary === '충' ? ' 다만 의사결정 방식이 달라 다툼이 생기니 지분·역할을 문서로 정하세요.' : '');

    // 주의사항
    var cautions = [];
    if (branch.primary === '충') cautions.push('일지가 충(沖 · 부딪힘) — 생활 습관·소비·시간 약속에서 부딪히기 쉽습니다. 싸우면 그날 다투지 않고 24시간 뒤에 대화하는 규칙을 두세요.');
    if (branch.primary === '형') cautions.push('일지가 형(刑 · 견제) — 서로의 고집과 잔소리가 예민함을 건드립니다. 지적 대신 요청으로 말하세요.');
    if (branch.primary === '파' || branch.primary === '해') cautions.push('일지에 ' + branch.primary + '가 있어 작은 서운함이 쌓이기 쉽습니다. 고마움·아쉬움을 그날 말하는 연습이 필요합니다.');
    if (stem.type === '상극' || stem.type === '충') cautions.push('일간이 ' + stem.type + ' — 처음엔 강한 끌림이 있지만 주도권 다툼이 되기 쉽습니다. 결정권을 분야별로 나누세요.');
    if (overlap.length) cautions.push('둘 다 ' + overlap.map(function (x) { return x.elem; }).join('·') + ' 기운이 과해 함께 있으면 열이 오르고 고집이 커질 수 있습니다. ' + (K2 && K2.luck && K2.luck.avoid ? overlap[0].elem + ' 기운을 식히는 생활(운동·휴식)을 함께 하세요.' : ''));
    if (!cautions.length) cautions.push('큰 충돌 신호는 없습니다. 다만 익숙함에 무뎌지지 않게 정기적인 데이트·대화 시간을 정해 두세요.');

    var advice = (K.advice || []).slice();
    advice.push('서로의 용신 — A의 용신은 ' + FA.yongElem + ', B의 용신은 ' + FB.yongElem + '입니다. ' + (FA.yongElem === FB.yongElem ? '용신이 같아 생활 리듬과 취향이 잘 통합니다.' : '서로의 용신 색·소품을 선물하면 기운을 채워 주는 좋은 선물이 됩니다.'));

    return {
      overall: overall, grade: grade,
      scores: { love: loveScore, marriage: marriageScore, intimacy: intimacy, business: biz },
      headline: grade,
      people: {
        a: { name: rA.input.name || '나', label: rA.input.name ? rA.input.name + '님' : '나', dayStem: FA.dayStemChar, dayElem: FA.dayElem, dayBranch: FA.dayBranchChar, animal: ANIMALS[FA.dayBranch], yong: FA.yongElem, strength: FA.strength, yinYang: FA.dayStem % 2 === 0 ? '양' : '음', birth: rA.solar.text },
        b: { name: rB.input.name || '상대', label: rB.input.name ? rB.input.name + '님' : '상대방', dayStem: FB.dayStemChar, dayElem: FB.dayElem, dayBranch: FB.dayBranchChar, animal: ANIMALS[FB.dayBranch], yong: FB.yongElem, strength: FB.strength, yinYang: FB.dayStem % 2 === 0 ? '양' : '음', birth: rB.solar.text }
      },
      stem: stem, branch: branch,
      ohaeng: {
        coverA: coverA, coverB: coverB, overlap: overlap, yongInA: yongInA, yongInB: yongInB,
        text: (coverA.length ? 'A(' + rA.input.name + '님)에게 부족한 ' + coverA.map(function (x) { return x.elem; }).join('·') + '을 B가 채워 줍니다. ' : '') +
          (coverB.length ? 'B에게 부족한 ' + coverB.map(function (x) { return x.elem; }).join('·') + '을 A가 채워 줍니다. ' : '') +
          (!coverA.length && !coverB.length ? '서로에게 부족한 오행을 직접 채워 주지는 않지만, 각자 균형을 이루는 편입니다. ' : '') +
          (overlap.length ? '둘 다 ' + overlap.map(function (x) { return x.elem + ' ' + pct1(x.a) + '/' + pct1(x.b) + '%'; }).join(', ') + '로 과한 기운이 있어 함께 있을 때 지치지 않게 쉬어 가세요.' : '')
      },
      cross: { aSeesB: { star: aSeesB, group: GROUP[aSeesB], text: crossA }, bSeesA: { star: bSeesA, group: GROUP[bSeesA], text: crossB } },
      themes: {
        love: { score: loveScore, text: loveText },
        marriage: { score: marriageScore, text: marriageText },
        intimacy: { score: intimacy, text: intimacyText },
        business: { score: biz, text: bizText }
      },
      cautions: cautions.slice(0, 3), advice: advice.slice(0, 3)
    };
  }

  /* ------------------------------------------------------------ 공개 API */
  function compute(r) {
    var F = buildFacts(r);
    var ss = detectSinsal(r, F);
    return {
      facts: F,
      sinsal: ss,
      love: computeLove(r, F),
      marriage: computeMarriage(r, F),
      money: computeMoney(r, F),
      work: computeWork(r, F),
      health: computeHealth(r, F),
      people: computePeople(r, F),
      luck: computeLuck(r, F)
    };
  }

  global.SajuThemes = {
    compute: compute,
    compat: compat,
    monthWhen: monthWhen,
    monthShort: monthShort,
    _internals: { buildFacts: buildFacts, detectSinsal: detectSinsal, yearPillar: yearPillar }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
