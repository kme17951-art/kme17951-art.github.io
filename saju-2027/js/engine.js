/*!
 * 정미 사주 — 만세력 계산 엔진 (SajuEngine)
 * 의존: js/data/jieqi.js (24절기 시각, KST), js/data/lunar.js (한국 음력 테이블 1900~2050)
 *
 * 계산 기준
 *  - 연주: 입춘(立春) 시각 기준. 입춘 전 출생은 전년도 간지.
 *  - 월주: 12절(소한·입춘·경칩·청명·입하·망종·소서·입추·백로·한로·입동·대설) 시각 기준.
 *  - 일주: 율리우스일(JDN) 연속 60갑자. 자시(23:00) 기준/자정(00:00) 기준 선택 가능.
 *  - 시주: 2시간 단위 12시진, 일간에 따른 시간두법.
 *  - 절기 시각은 한국 표준시(KST) 분 단위, 출생 시각도 KST로 입력받는다.
 */
(function (global) {
  'use strict';

  var STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var STEM_KO = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
  var STEM_HANJA = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var BRANCH_KO = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
  var ANIMALS = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  var ANIMALS_HANJA = ['鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬'];
  var STEM_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];      // 0목 1화 2토 3금 4수
  var BRANCH_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  var ELEMS = ['목', '화', '토', '금', '수'];
  var ELEMS_HANJA = ['木', '火', '土', '金', '水'];
  var HIDDEN = {
    '子': ['癸'], '丑': ['己', '癸', '辛'], '寅': ['甲', '丙', '戊'], '卯': ['乙'],
    '辰': ['戊', '乙', '癸'], '巳': ['丙', '戊', '庚'], '午': ['丁', '己'], '未': ['己', '丁', '乙'],
    '申': ['庚', '壬', '戊'], '酉': ['辛'], '戌': ['戊', '辛', '丁'], '亥': ['壬', '甲']
  };
  var HIDDEN_W = [0.6, 0.3, 0.1];
  var STAGES = ['장생', '목욕', '관대', '임관', '제왕', '쇠', '병', '사', '묘', '절', '태', '양'];
  var LONG_SHENG = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];    // 일간별 장생 지지
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  var DAY_OFFSET = 49;                                  // 일주 = (JDN + 49) mod 60  (KASI 일진 대조로 검증)

  // 2027 정미년
  var YEAR_2027 = { year: 2027, stem: 3, branch: 7 };

  var JIEQI = global.JIEQI_DATA;
  var JIEQI_NAMES = global.JIEQI_NAMES || ['소한', '대한', '입춘', '우수', '경칩', '춘분', '청명', '곡우', '입하', '소만', '망종', '하지', '소서', '대서', '입추', '처서', '백로', '추분', '한로', '상강', '입동', '소설', '대설', '동지'];
  var LUNAR = global.LUNAR_DATA;

  /* ---------------------------------------------------------------- 날짜 유틸 */

  function toJDN(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var yy = y + 4800 - a;
    var mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }

  function fromJDN(jdn) {
    var a = jdn + 32044;
    var b = Math.floor((4 * a + 3) / 146097);
    var c = a - Math.floor(146097 * b / 4);
    var d = Math.floor((4 * c + 3) / 1461);
    var e = c - Math.floor(1461 * d / 4);
    var m = Math.floor((5 * e + 2) / 153);
    return {
      d: e - Math.floor((153 * m + 2) / 5) + 1,
      m: m + 3 - 12 * Math.floor(m / 10),
      y: 100 * b + d - 4800 + Math.floor(m / 10)
    };
  }

  function weekdayName(jdn) {
    return WEEKDAYS[(jdn + 1) % 7];          // JDN 2451545 = 2000-01-01(토)
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------------------------------------------------------------- 음력 변환 */

  var LUNAR_YEARS = null;

  function lunarYears() {
    if (LUNAR_YEARS) return LUNAR_YEARS;
    var out = [];
    for (var i = 0; i < LUNAR.tokens.length; i++) {
      var t = LUNAR.tokens[i];
      out.push({
        year: LUNAR.baseYear + i,
        leap: parseInt(t.charAt(0), 16),
        bits: t.substr(1, 12),
        leapBig: t.charAt(13) === '1'
      });
    }
    // 누적 일수
    var cum = 0;
    for (var j = 0; j < out.length; j++) {
      out[j].startJDN = LUNAR_BASE_JDN + cum;
      cum += lunarYearLength(out[j]);
    }
    LUNAR_YEARS = out;
    return out;
  }

  var LUNAR_BASE_JDN = toJDN(LUNAR.baseSolar[0], LUNAR.baseSolar[1], LUNAR.baseSolar[2]);

  function lunarMonthLength(y, m, isLeap) {
    if (isLeap) {
      if (!y.leap || y.leap !== m) throw new Error('해당 연도에 윤' + m + '월이 없습니다.');
      return y.leapBig ? 30 : 29;
    }
    return y.bits.charAt(m - 1) === '1' ? 30 : 29;
  }

  function lunarYearLength(y) {
    var days = 0;
    for (var m = 1; m <= 12; m++) days += lunarMonthLength(y, m, false);
    if (y.leap) days += lunarMonthLength(y, y.leap, true);
    return days;
  }

  function jdnToLunar(jdn) {
    var ys = lunarYears();
    if (jdn < ys[0].startJDN) return null;
    var y = null;
    for (var i = ys.length - 1; i >= 0; i--) {
      if (jdn >= ys[i].startJDN) { y = ys[i]; break; }
    }
    if (!y) return null;
    var offset = jdn - y.startJDN;
    for (var m = 1; m <= 12; m++) {
      var len = lunarMonthLength(y, m, false);
      if (offset < len) return { year: y.year, month: m, day: offset + 1, leap: false };
      offset -= len;
      if (y.leap === m) {
        var llen = lunarMonthLength(y, m, true);
        if (offset < llen) return { year: y.year, month: m, day: offset + 1, leap: true };
        offset -= llen;
      }
    }
    return null;
  }

  function lunarToJDN(ly, lm, ld, isLeap) {
    var ys = lunarYears();
    var y = null;
    for (var i = 0; i < ys.length; i++) if (ys[i].year === ly) { y = ys[i]; break; }
    if (!y) throw new Error('음력 ' + ly + '년 데이터가 없습니다. (1900~2050년 지원)');
    if (lm < 1 || lm > 12) throw new Error('음력 월은 1~12 사이여야 합니다.');
    if (isLeap && y.leap !== lm) throw new Error(ly + '년에는 윤' + lm + '월이 없습니다.');
    var offset = 0;
    for (var m = 1; m < lm; m++) {
      offset += lunarMonthLength(y, m, false);
      if (y.leap === m) offset += lunarMonthLength(y, m, true);
    }
    if (isLeap && y.leap === lm) offset += lunarMonthLength(y, lm, false);
    var maxDay = lunarMonthLength(y, lm, !!isLeap);
    if (ld < 1 || ld > maxDay) throw new Error(ly + '년 음력 ' + lm + '월은 ' + maxDay + '일까지입니다.');
    return y.startJDN + offset + (ld - 1);
  }

  function lunarLeapMonthOf(year) {
    var ys = lunarYears();
    for (var i = 0; i < ys.length; i++) if (ys[i].year === year) return ys[i].leap;
    return 0;
  }

  /* ---------------------------------------------------------------- 절기 */

  var MOMENT_NAMES = ['소한', '입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설'];
  var MOMENT_MONTH = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];  // 월건(인월=1 ... 축월=12)
  var EVENTS = null;

  function termMoment(year, idx) {
    var v = JIEQI[year] && JIEQI[year][idx];
    if (v == null) return null;
    var doy = Math.floor(v / 1440);
    var min = v % 1440;
    return { year: year, idx: idx, name: JIEQI_NAMES[idx], jdn: toJDN(year, 1, 1) + doy - 1, min: min };
  }

  function events() {
    if (EVENTS) return EVENTS;
    var list = [];
    var ys = Object.keys(JIEQI).map(Number).sort(function (a, b) { return a - b; });
    for (var i = 0; i < ys.length; i++) {
      for (var k = 0; k < 12; k++) {
        var idx = k * 2;                       // 절(節)은 24절기 중 짝수 번째
        var t = termMoment(ys[i], idx);
        if (!t) continue;
        t.order = MOMENT_MONTH[k];             // 월건
        list.push(t);
      }
    }
    list.sort(function (a, b) { return (a.jdn * 1440 + a.min) - (b.jdn * 1440 + b.min); });
    EVENTS = list;
    return list;
  }

  function momentValue(m) { return m.jdn * 1440 + m.min; }

  function lastEventOnOrBefore(jdn, min) {
    var list = events();
    var target = jdn * 1440 + min;
    var lo = 0, hi = list.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (momentValue(list[mid]) <= target) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans >= 0 ? list[ans] : null;
  }

  function yearTerms(year) {
    var out = [];
    for (var i = 0; i < 24; i++) {
      var t = termMoment(year, i);
      if (t) out.push(t);
    }
    return out;
  }

  function formatMoment(m) {
    var d = fromJDN(m.jdn);
    return d.y + '-' + pad2(d.m) + '-' + pad2(d.d) + ' ' + pad2(Math.floor(m.min / 60)) + ':' + pad2(m.min % 60);
  }

  /* ---------------------------------------------------------------- 간지 · 오행 · 십성 */

  function ganzhi(stem, branch) { return STEMS[stem] + BRANCHES[branch]; }
  function ganjiKo(stem, branch) { return STEM_KO[stem] + BRANCH_KO[branch]; }

  function sipsin(dayStem, targetStem) {
    var de = STEM_ELEM[dayStem], te = STEM_ELEM[targetStem];
    var same = (dayStem % 2) === (targetStem % 2);
    if (de === te) return same ? '비견' : '겁재';
    if ((de + 1) % 5 === te) return same ? '식신' : '상관';   // 내가 생하는 오행
    if ((de + 2) % 5 === te) return same ? '편재' : '정재';   // 내가 극하는 오행
    if ((te + 2) % 5 === de) return same ? '편관' : '정관';   // 나를 극하는 오행
    return same ? '편인' : '정인';                             // 나를 생하는 오행
  }

  function unsung(dayStem, branch) {
    var base = LONG_SHENG[dayStem];
    var dir = (dayStem % 2 === 0) ? 1 : -1;
    var idx = ((branch - base) * dir % 12 + 12) % 12;
    return STAGES[idx];
  }

  function yinYang(stem) { return stem % 2 === 0 ? '양' : '음'; }

  var CHEONEUL = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [0, 8], 5: [0, 8], 2: [11, 9], 3: [11, 9], 8: [3, 5], 9: [3, 5], 7: [2, 6] };

  var CLASH = { '子': '午', '丑': '未', '寅': '申', '卯': '酉', '辰': '戌', '巳': '亥', '午': '子', '未': '丑', '申': '寅', '酉': '卯', '戌': '辰', '亥': '巳' };
  var YUKHAP = { '子': '丑', '丑': '子', '寅': '亥', '卯': '戌', '辰': '酉', '巳': '申', '午': '未', '未': '午', '申': '巳', '酉': '辰', '戌': '卯', '亥': '寅' };
  var PA = { '子': '酉', '酉': '子', '午': '卯', '卯': '午', '寅': '亥', '亥': '寅', '巳': '申', '申': '巳', '辰': '丑', '丑': '辰', '戌': '未', '未': '戌' };
  var HAE = { '子': '未', '未': '子', '丑': '午', '午': '丑', '寅': '巳', '巳': '寅', '卯': '辰', '辰': '卯', '申': '亥', '亥': '申', '酉': '戌', '戌': '酉' };
  var HYEONG_GROUP = [['寅', '巳', '申'], ['丑', '戌', '未'], ['子', '卯']];
  var SAMHAP_GROUP = [['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑'], ['申', '子', '辰']];
  var SAMHAP_ELEM = ['목', '화', '금', '수'];

  function relationBetween(a, b) {
    var out = [];
    if (!a || !b) return out;
    if (CLASH[a] === b) out.push({ type: '충', label: a + b + ' 충(沖)' });
    if (YUKHAP[a] === b) out.push({ type: '합', label: a + b + ' 육합(六合)' });
    if (PA[a] === b) out.push({ type: '파', label: a + b + ' 파(破)' });
    if (HAE[a] === b) out.push({ type: '해', label: a + b + ' 해(害)' });
    for (var i = 0; i < HYEONG_GROUP.length; i++) {
      var g = HYEONG_GROUP[i];
      if (g.indexOf(a) >= 0 && g.indexOf(b) >= 0 && a !== b) out.push({ type: '형', label: a + b + ' 형(刑)' });
    }
    for (var j = 0; j < SAMHAP_GROUP.length; j++) {
      var s = SAMHAP_GROUP[j];
      if (s.indexOf(a) >= 0 && s.indexOf(b) >= 0 && a !== b) {
        if (!out.some(function (x) { return x.type === '삼합'; })) out.push({ type: '삼합', label: a + b + ' ' + SAMHAP_ELEM[j] + ' 삼합(三合)' });
      }
    }
    return out;
  }

  /* ---------------------------------------------------------------- 본 계산 */

  function analyze(input) {
    var warnings = [];
    var cal = input.calendar === 'lunar' ? 'lunar' : 'solar';
    var y = Number(input.year), m = Number(input.month), d = Number(input.day);
    var hourKnown = input.hour !== null && input.hour !== undefined && input.hour !== '';
    var hour = hourKnown ? Number(input.hour) : 12;
    var minute = hourKnown ? Number(input.minute || 0) : 0;
    var jdn;
    var lunarInfo = null;

    if (!y || !m || !d) throw new Error('생년월일을 입력하시기 바랍니다.');
    if (cal === 'lunar') {
      jdn = lunarToJDN(y, m, d, !!input.leap);
      lunarInfo = { year: y, month: m, day: d, leap: !!input.leap };
    } else {
      if (y < 1900 || y > 2050) throw new Error('양력 생년월일은 1900~2050년 사이만 계산할 수 있습니다.');
      jdn = toJDN(y, m, d);
      var check = fromJDN(jdn);
      if (check.y !== y || check.m !== m || check.d !== d) throw new Error('존재하지 않는 날짜입니다.');
      lunarInfo = jdnToLunar(jdn);
    }

    if (hourKnown) {
      if (hour < 0 || hour > 23) throw new Error('태어난 시각을 확인하시기 바랍니다.');
      if (minute < 0 || minute > 59) minute = 0;
    }
    var minuteOfDay = hour * 60 + minute;

    // 절기 기반 세운/월건 (KST 기준 순간)
    var ev = lastEventOnOrBefore(jdn, minuteOfDay);
    if (!ev) throw new Error('지원 범위(1900~2051년)를 벗어난 날짜입니다.');
    if (!hourKnown) {
      var sameDay = events().filter(function (e) { return e.jdn === jdn; });
      if (sameDay.length) warnings.push('태어난 날이 절기일(' + sameDay.map(function (e) { return e.name; }).join(', ') + ')인데 시각을 모르므로, 시각에 따라 월주·연주가 달라질 수 있습니다.');
    }

    // 연주: 마지막 입춘
    var lichun = lastEventOnOrBefore(jdn, minuteOfDay);
    var evList = events();
    var liIdx = -1;
    for (var i = evList.length - 1; i >= 0; i--) {
      if (evList[i].name === '입춘' && momentValue(evList[i]) <= jdn * 1440 + minuteOfDay) { liIdx = i; break; }
    }
    if (liIdx < 0) throw new Error('입춘 데이터 범위를 벗어났습니다.');
    var sajuYear = evList[liIdx].year;

    var yearStem = ((sajuYear - 4) % 10 + 10) % 10;
    var yearBranch = ((sajuYear - 4) % 12 + 12) % 12;

    // 월주
    var monthOrder = ev.order;                                  // 인월=1 ... 축월=12
    var monthStem = (yearStem * 2 + monthOrder + 1) % 10;
    var monthBranch = (monthOrder + 1) % 12;                    // 인=2, 묘=3 ...

    // 일주 (자시/자정 기준)
    var boundary = input.dayBoundary === 'midnight' ? 'midnight' : 'ja';
    var dayJdn = jdn;
    var timeAdjustNote = '';
    var trueSolarMin = minuteOfDay;
    if (input.trueSolar && input.longitude) {
      var delta = Math.round((Number(input.longitude) - 135) * 4);
      if (delta) {
        trueSolarMin = minuteOfDay + delta;
        timeAdjustNote = '진태양시 보정 ' + (delta > 0 ? '+' : '') + delta + '분';
      }
    }
    var dayMinute = trueSolarMin;
    if (dayMinute < 0) { dayJdn -= 1; dayMinute += 1440; }
    if (dayMinute >= 1440) { dayJdn += 1; dayMinute -= 1440; }
    if (hourKnown && boundary === 'ja' && dayMinute >= 23 * 60) dayJdn += 1;

    var dayIdx = ((dayJdn + DAY_OFFSET) % 60 + 60) % 60;
    var dayStem = dayIdx % 10;
    var dayBranch = dayIdx % 12;

    // 시주
    var timeStem = null, timeBranch = null, timeGanzhi = null;
    if (hourKnown) {
      var hh = Math.floor(dayMinute / 60);
      var branchIdx = Math.floor(((hh + 1) % 24) / 2);
      timeBranch = branchIdx;
      timeStem = ((dayStem % 5) * 2 + branchIdx) % 10;
      timeGanzhi = ganzhi(timeStem, timeBranch);
    }

    var pillars = [
      { pos: 'year', label: '년주', stem: yearStem, branch: yearBranch, ganzhi: ganzhi(yearStem, yearBranch) },
      { pos: 'month', label: '월주', stem: monthStem, branch: monthBranch, ganzhi: ganzhi(monthStem, monthBranch) },
      { pos: 'day', label: '일주', stem: dayStem, branch: dayBranch, ganzhi: ganzhi(dayStem, dayBranch) },
      { pos: 'time', label: '시주', stem: timeStem, branch: timeBranch, ganzhi: timeGanzhi }
    ];

    // 오행 분포 (천간 1.0 + 지지 지장간 0.6/0.3/0.1)
    var elemScore = [0, 0, 0, 0, 0];
    var elemCount = [0, 0, 0, 0, 0];
    pillars.forEach(function (p) {
      if (p.stem === null) return;
      elemScore[STEM_ELEM[p.stem]] += 1;
      elemCount[STEM_ELEM[p.stem]] += 1;
      var hid = HIDDEN[BRANCHES[p.branch]];
      hid.forEach(function (hs, k) {
        var si = STEMS.indexOf(hs);
        elemScore[STEM_ELEM[si]] += HIDDEN_W[k] || 0.1;
      });
      elemCount[BRANCH_ELEM[p.branch]] += 1;
    });
    var knownPillars = timeGanzhi ? 4 : 3;
    var totalScore = elemScore.reduce(function (a, b) { return a + b; }, 0);
    var elemPercent = elemScore.map(function (v) { return totalScore ? Math.round(v / totalScore * 1000) / 10 : 0; });

    // 십성
    var sipsinList = [];
    pillars.forEach(function (p) {
      if (p.stem === null) return;
      sipsinList.push({ pos: p.pos, where: '천간', char: STEMS[p.stem], ko: STEM_KO[p.stem], sipsin: p.pos === 'day' ? '일간(본인)' : sipsin(dayStem, p.stem), hid: false });
      HIDDEN[BRANCHES[p.branch]].forEach(function (hs, k) {
        var si = STEMS.indexOf(hs);
        sipsinList.push({ pos: p.pos, where: '지지', char: hs, ko: STEM_KO[si], sipsin: sipsin(dayStem, si), hid: true, main: k === 0 });
      });
    });
    var sipsinCount = {};
    ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'].forEach(function (k) { sipsinCount[k] = 0; });
    sipsinList.forEach(function (s) {
      if (s.pos === 'day' && s.where === '천간') return;
      if (s.where === '천간') sipsinCount[s.sipsin] += 1;
      else if (s.main) sipsinCount[s.sipsin] += 1;
    });

    // 십이운성 · 공망 · 천을귀인
    var unsungList = {};
    pillars.forEach(function (p) {
      if (p.branch === null) return;
      unsungList[p.pos] = unsung(dayStem, p.branch);
    });
    var xunOffset = dayIdx % 10;
    var xunBranch = ((dayBranch - xunOffset) % 12 + 12) % 12;      // 일주가 속한 순(旬)의 첫 간지 지지
    var gongmang = [BRANCHES[(xunBranch + 10) % 12], BRANCHES[(xunBranch + 11) % 12]];
    var cheoneulTargets = (CHEONEUL[dayStem] || []).map(function (b) { return BRANCHES[b]; });
    var cheoneulHits = [];
    pillars.forEach(function (p) {
      if (p.branch !== null && cheoneulTargets.indexOf(BRANCHES[p.branch]) >= 0) {
        cheoneulHits.push(p.label + ' ' + BRANCHES[p.branch]);
      }
    });

    // 격국 (월지 본기)
    var monthMain = STEMS.indexOf(HIDDEN[BRANCHES[monthBranch]][0]);
    var monthSipsin = sipsin(dayStem, monthMain);
    var gyeokguk = monthSipsin === '비견' ? '건록격(建祿格)' : (monthSipsin === '겁재' ? '양인격(羊刃格)' : monthSipsin + '격');

    // 신강·신약 (간이 점수)
    var de = STEM_ELEM[dayStem];
    var supportCount = 0;
    pillars.forEach(function (p) {
      if (p.stem === null) return;
      var se = STEM_ELEM[p.stem];
      if (se === de || (se + 1) % 5 === de) supportCount += 1;
      var mainElem = STEM_ELEM[STEMS.indexOf(HIDDEN[BRANCHES[p.branch]][0])];
      if (mainElem === de || (mainElem + 1) % 5 === de) supportCount += 0.8;
    });
    var monthElem = STEM_ELEM[monthMain];
    var strengthScore = supportCount;
    if (monthElem === de) strengthScore += 2.2;
    else if ((monthElem + 1) % 5 === de) strengthScore += 1.6;
    else if ((monthElem + 2) % 5 === de) strengthScore -= 0.6;
    var dayBranchElem = STEM_ELEM[STEMS.indexOf(HIDDEN[BRANCHES[dayBranch]][0])];
    if (dayBranchElem === de) strengthScore += 1.2;
    else if ((dayBranchElem + 1) % 5 === de) strengthScore += 0.8;
    if (!timeGanzhi) strengthScore -= 0.5;
    var strengthLabel = strengthScore >= 6.0 ? '신강(身强)' : (strengthScore <= 4.0 ? '신약(身弱)' : '중화(中和)');

    // 용신(간이): 신강 → 식상·재성·관성 중 가장 부족한 오행, 신약 → 인성
    var yongElem;
    if (strengthLabel === '신약(身弱)') {
      yongElem = (de + 4) % 5;                       // 인성
    } else {
      var cands = [(de + 1) % 5, (de + 2) % 5, (de + 3) % 5];
      var best = cands[0];
      cands.forEach(function (c) { if (elemScore[c] < elemScore[best]) best = c; });
      yongElem = best;
    }
    var weakest = 0;
    elemScore.forEach(function (v, i) { if (v < elemScore[weakest]) weakest = i; });

    // 대운
    var daeun = computeDaeun(input, sajuYear, yearStem, monthStem, monthBranch, jdn, minuteOfDay, dayStem);

    // 2027 세운
    var seun = computeSeun(dayStem, dayBranch, pillars, strengthLabel, elemScore);

    return {
      input: {
        name: input.name || '',
        gender: input.gender === 'f' ? 'f' : 'm',
        calendar: cal, leap: !!input.leap,
        year: y, month: m, day: d,
        hour: hourKnown ? hour : null, minute: hourKnown ? minute : null,
        hourKnown: hourKnown,
        dayBoundary: boundary,
        trueSolar: !!input.trueSolar,
        longitude: input.longitude || null,
        timeAdjustNote: timeAdjustNote
      },
      solar: (function () { var s = fromJDN(jdn); return { year: s.y, month: s.m, day: s.d, weekday: weekdayName(jdn), text: s.y + '년 ' + s.m + '월 ' + s.d + '일 (' + weekdayName(jdn) + ')' }; })(),
      lunar: lunarInfo ? Object.assign({}, lunarInfo, { text: lunarInfo.year + '년 ' + (lunarInfo.leap ? '윤' : '') + lunarInfo.month + '월 ' + lunarInfo.day + '일' }) : null,
      sajuYear: sajuYear,
      sajuMonthLabel: ['인월', '묘월', '진월', '사월', '오월', '미월', '신월', '유월', '술월', '해월', '자월', '축월'][monthOrder - 1],
      monthStart: ev ? { name: ev.name, time: formatMoment(ev) } : null,
      yearAnimal: ANIMALS[yearBranch],
      yearAnimalHanja: ANIMALS_HANJA[yearBranch],
      pillars: pillars,
      activePillars: knownPillars,
      dayMaster: { stem: dayStem, branch: dayBranch, stemKo: STEM_KO[dayStem], branchKo: BRANCH_KO[dayBranch], hanja: STEMS[dayStem], element: ELEMS[STEM_ELEM[dayStem]], elementHanja: ELEMS_HANJA[STEM_ELEM[dayStem]], yinYang: yinYang(dayStem) },
      ohaeng: {
        scores: ELEMS.map(function (e, i) { return { element: e, hanja: ELEMS_HANJA[i], score: Math.round(elemScore[i] * 100) / 100, count: elemCount[i], percent: elemPercent[i] }; }),
        strongest: ELEMS.reduce(function (a, e, i) { return elemScore[i] > elemScore[ELEMS.indexOf(a)] ? e : a; }, ELEMS[0]),
        weakest: ELEMS[weakest],
        yongsin: ELEMS[yongElem],
        yongsinHanja: ELEMS_HANJA[yongElem]
      },
      sipsin: { list: sipsinList, count: sipsinCount, month: monthSipsin },
      unsung: unsungList,
      gongmang: gongmang,
      cheoneul: cheoneulHits,
      gyeokguk: gyeokguk,
      strength: { score: Math.round(strengthScore * 10) / 10, label: strengthLabel },
      daeun: daeun,
      seun: seun,
      warnings: warnings
    };
  }

  /* ---------------------------------------------------------------- 대운 */

  function computeDaeun(input, sajuYear, yearStem, monthStem, monthBranch, jdn, minuteOfDay, dayStem) {
    var male = input.gender !== 'f';
    var yangYear = yearStem % 2 === 0;
    var forward = (yangYear && male) || (!yangYear && !male);
    // 생일에서 다음(순행)/이전(역행) '절' 까지의 일수
    var list = events();
    var target = jdn * 1440 + minuteOfDay;
    var diffMin = null;
    for (var i = 0; i < list.length; i++) {
      var v = momentValue(list[i]);
      if (forward && v > target) { diffMin = v - target; break; }
      if (!forward && v >= target) { diffMin = target - momentValue(list[i - 1] || list[0]); break; }
    }
    if (forward && diffMin === null) diffMin = 30 * 1440;
    if (!forward && diffMin === null) diffMin = 30 * 1440;
    var diffDays = diffMin / 1440;
    var years = Math.floor(diffDays / 3);
    var remainderDays = diffDays - years * 3;
    var months = Math.round(remainderDays * 4);       // 1일 = 4개월
    if (months >= 12) { years += 1; months -= 12; }

    var baseIdx = -1;
    for (var k = 0; k < 60; k++) {
      if (k % 10 === monthStem && k % 12 === monthBranch) { baseIdx = k; break; }
    }
    var steps = [];
    for (var s = 1; s <= 9; s++) {
      var idx = ((baseIdx + (forward ? s : -s)) % 60 + 60) % 60;
      var st = idx % 10, br = idx % 12;
      var ageFrom = years + (s - 1) * 10;
      steps.push({
        index: s,
        ganzhi: ganzhi(st, br),
        ganjiKo: ganjiKo(st, br),
        stem: st, branch: br,
        ageFrom: ageFrom,
        yearFrom: sajuYear + ageFrom,
        sipsin: sipsin(dayStem, st),
        unsung: unsung(dayStem, br)
      });
    }
    return {
      forward: forward,
      startAge: { years: years, months: months, text: years + '년 ' + months + '개월' },
      steps: steps,
      note: forward ? '순행(다음 절기까지)' : '역행(이전 절기까지)'
    };
  }

  /* ---------------------------------------------------------------- 2027 세운 */

  function computeSeun(dayStem, dayBranch, pillars, strengthLabel, elemScore) {
    var stem = YEAR_2027.stem, branch = YEAR_2027.branch;
    var stemSipsin = sipsin(dayStem, stem);
    var branchMain = STEMS.indexOf(HIDDEN[BRANCHES[branch]][0]);
    var branchSipsin = sipsin(dayStem, branchMain);

    var relations = [];
    pillars.forEach(function (p) {
      if (p.branch === null) return;
      relationBetween(BRANCHES[branch], BRANCHES[p.branch]).forEach(function (r) {
        relations.push({ target: p.label, branch: BRANCHES[p.branch], type: r.type, label: r.label });
      });
    });
    // 세운 천간과 일간 관계는 십성으로 표현

    // 월별 (2027년 입춘~2028년 소한)
    var months = [];
    var evs = events();
    var startIdx = -1;
    for (var i = 0; i < evs.length; i++) {
      if (evs[i].year === 2027 && evs[i].name === '입춘') { startIdx = i; break; }
    }
    if (startIdx >= 0) {
      for (var k = 0; k < 12; k++) {
        var e = evs[startIdx + k];
        var next = evs[startIdx + k + 1];
        if (!e || !next) break;
        var order = e.order;
        var mStem = (stem * 2 + order + 1) % 10;
        var mBranch = (order + 1) % 12;
        var from = fromJDN(e.jdn);
        var to = fromJDN(next.jdn - (next.min === 0 ? 1 : 0));
        months.push({
          order: order,
          name: ['인월', '묘월', '진월', '사월', '오월', '미월', '신월', '유월', '술월', '해월', '자월', '축월'][order - 1],
          ganzhi: ganzhi(mStem, mBranch),
          stem: mStem, branch: mBranch,
          sipsin: sipsin(dayStem, mStem),
          branchSipsin: sipsin(dayStem, STEMS.indexOf(HIDDEN[BRANCHES[mBranch]][0])),
          from: from.m + '/' + from.d,
          to: to.m + '/' + to.d,
          fromDate: from,
          toDate: to,
          startName: e.name,
          relations: relationBetween(BRANCHES[branch], BRANCHES[mBranch]).map(function (r) { return r.label; })
        });
      }
    }

    // 운세 점수 (간이 모델: 신강/신약 × 십성 선호도 + 지지 관계 보정)
    var fav = seunFavorability(strengthLabel);
    var base = fav[stemSipsin] != null ? fav[stemSipsin] : 60;
    var adj = 0;
    relations.forEach(function (r) {
      if (r.type === '합' || r.type === '삼합') adj += 4;
      if (r.type === '충') adj -= 6;
      if (r.type === '형' || r.type === '파' || r.type === '해') adj -= 3;
    });
    var clamp = function (v) { return Math.max(35, Math.min(96, Math.round(v))); };
    return {
      year: 2027,
      label: '2027 정미년(丁未年)',
      ganzhi: '丁未',
      stem: stem, branch: branch,
      stemSipsin: stemSipsin,
      branchSipsin: branchSipsin,
      relations: relations,
      months: months,
      scores: {
        overall: clamp(base + adj),
        money: clamp(base + adj + (['정재', '편재', '식신'].indexOf(stemSipsin) >= 0 ? 6 : -2)),
        love: clamp(base + adj + (['정관', '정재', '식신', '정인'].indexOf(stemSipsin) >= 0 ? 4 : 0)),
        work: clamp(base + adj + (['정관', '편관', '식신', '상관'].indexOf(stemSipsin) >= 0 ? 5 : 0)),
        health: clamp(62 + adj * 0.7 + (['정인', '비견'].indexOf(stemSipsin) >= 0 ? 6 : 0))
      }
    };
  }

  function seunFavorability(strengthLabel) {
    if (strengthLabel === '신약(身弱)') {
      return { '비견': 78, '겁재': 70, '식신': 56, '상관': 46, '편재': 50, '정재': 52, '편관': 40, '정관': 46, '편인': 60, '정인': 66 };
    }
    if (strengthLabel === '신강(身强)') {
      return { '비견': 44, '겁재': 40, '식신': 80, '상관': 72, '편재': 82, '정재': 85, '편관': 68, '정관': 78, '편인': 48, '정인': 54 };
    }
    return { '비견': 58, '겁재': 55, '식신': 74, '상관': 66, '편재': 74, '정재': 76, '편관': 62, '정관': 70, '편인': 54, '정인': 60 };
  }

  /* ---------------------------------------------------------------- 공개 API */

  var api = {
    analyze: analyze,
    // 유틸 (테스트·페이지에서 사용)
    toJDN: toJDN,
    fromJDN: fromJDN,
    jdnToLunar: jdnToLunar,
    lunarToJDN: lunarToJDN,
    lunarLeapMonthOf: lunarLeapMonthOf,
    sipsin: sipsin,
    unsung: unsung,
    yearTerms: yearTerms,
    termMoment: termMoment,
    formatMoment: formatMoment,
    events: events,
    lastEventOnOrBefore: lastEventOnOrBefore,
    relationBetween: relationBetween,
    constants: {
      STEMS: STEMS, STEM_KO: STEM_KO, BRANCHES: BRANCHES, BRANCH_KO: BRANCH_KO,
      ELEMS: ELEMS, ELEMS_HANJA: ELEMS_HANJA, ANIMALS: ANIMALS, HIDDEN: HIDDEN, STAGES: STAGES,
      JIEQI_NAMES: JIEQI_NAMES, MOMENT_NAMES: MOMENT_NAMES, DAY_OFFSET: DAY_OFFSET
    }
  };

  global.SajuEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
