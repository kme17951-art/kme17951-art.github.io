/* 한국 음력 데이터 (1900~2050) — 한국천문연구원/우주항공청 달력자료 기반 테이블
 * (사주-2027 도구와 같은 기준: 음력 1900-01-01 = 양력 1900-01-31)
 * 각 토큰 14자리: [0] 윤달 번호(16진, 0이면 윤달 없음) [1..12] 1~12월 크기(1=30일, 0=29일) [13] 윤달 크기
 * 100% 브라우저 로컬 계산 — 어디에도 전송하지 않는다. */
(function (global) {
  'use strict';

  var BASE_YEAR = 1900;
  var BASE_SOLAR = [1900, 1, 31];
  var TOKENS = [
      '80100101111010', '00100101011100', '01010010101110', '50101010011010', '01101001001100', '01101100101010', '40110010101011', '00101011010100',
      '01001101011010', '20101010111010', '00100101011100', '61010010110110', '01010010011010', '01101001001010', '51101101010010', '01011010101010',
      '00101011010100', '21010110110100', '01001010111010', '70100101110110', '00100100110110', '01010010010110', '51011010010110', '00110101010010',
      '01010110101000', '41011101101010', '00010101101100', '01001010110110', '20101001101110', '00100100101110', '60110010101100', '01110010010100',
      '01110101001010', '50110101010011', '00101101101010', '00010101101100', '31000101011101', '01001001011100', '71100100011011', '01100100101010',
      '01101010010100', '61101100010101', '01011011010010', '00101011011010', '40010010110111', '00010010111010', '01001001011010', '21101001010110',
      '01010100101010', '71101010101010', '01011010010100', '01011010101010', '50101010101011', '00100110110110', '00010010110110', '31000010101111',
      '00101001010110', '81010100110110', '00110100101010', '00110101010100', '61010111010100', '01010101101010', '00100101101100', '41010101011100',
      '01010010101110', '00101001001110', '30111001001100', '01101100101010', '70110101101010', '00101011010100', '01001101011010', '50100110111010',
      '00100101011100', '01010010011100', '41101010011010', '01101001001010', '81101010110010', '01011010101000', '01101011010100', '61001010110101',
      '01001010110110', '00100100110110', '41010100110110', '01010010010110', 'a1011001001110', '00110101001010', '00110110101000', '61011011101010',
      '00010101101100', '01001010110110', '50100101101110', '00100100101110', '00110010010110', '30111010010100', '01110101001010', '80110110110010',
      '00101101011010', '00010101101100', '51001011011100', '01001001011100', '01100100101100', '41110100101010', '01101010010100', '01101101001010',
      '20111010101010', '00101011011000', '71010101110110', '00010010111010', '01001001011010', '51100101010110', '01010100101010', '01011010010100',
      '31011010010101', '01011010101010', '90101010111010', '00100101110100', '01010010110110', '50101010101110', '00101001010110', '01010100101010',
      '41011100101010', '00110101010100', '01010110101010', '20110101101010', '00100101101100', '61010011011100', '01010010101110', '00101001001110',
      '50110101001100', '01101100100110', '00101101010100', '31011011010100', '01001011011010', 'b0100101011110', '00100101011100', '01010010011010',
      '61101000011011', '01101001001010', '01101010100100', '51101110101000', '01011011010100', '01001011011010', '20101010110110', '00100100110110',
      '71010010101110', '01010010010110', '01011001001010', '51011001001011', '00110110101000', '01010110110100', '31000101101101'
  ];

  function toJDN(y, m, d) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function fromJDN(j) {
    var a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
    var d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    var day = e - Math.floor((153 * m + 2) / 5) + 1;
    var month = m + 3 - 12 * Math.floor(m / 10);
    var year = 100 * b + d - 4800 + Math.floor(m / 10);
    return { y: year, m: month, d: day };
  }

  var YEARS = null;
  function buildYears() {
    if (YEARS) return YEARS;
    var base = toJDN(BASE_SOLAR[0], BASE_SOLAR[1], BASE_SOLAR[2]);
    var out = [], cum = 0;
    for (var i = 0; i < TOKENS.length; i++) {
      var t = TOKENS[i];
      var y = { year: BASE_YEAR + i, leap: parseInt(t.charAt(0), 16), bits: t.substr(1, 12), leapBig: t.charAt(13) === '1' };
      var len = 0;
      for (var m = 1; m <= 12; m++) len += y.bits.charAt(m - 1) === '1' ? 30 : 29;
      if (y.leap) len += y.leapBig ? 30 : 29;
      y.startJDN = base + cum;
      y.len = len;
      cum += len;
      out.push(y);
    }
    YEARS = out;
    return out;
  }

  function yearOf(y) {
    var ys = buildYears();
    for (var i = 0; i < ys.length; i++) if (ys[i].year === y) return ys[i];
    return null;
  }

  /* 양력 → 음력. 지원 범위(1900~2050)를 벗어나면 null */
  function solarToLunar(y, m, d) {
    var jdn = toJDN(y, m, d);
    var ys = buildYears();
    if (jdn < ys[0].startJDN || jdn >= ys[ys.length - 1].startJDN + ys[ys.length - 1].len) return null;
    var yy = null;
    for (var i = ys.length - 1; i >= 0; i--) { if (jdn >= ys[i].startJDN) { yy = ys[i]; break; } }
    if (!yy) return null;
    var off = jdn - yy.startJDN;
    for (var mo = 1; mo <= 12; mo++) {
      var len = yy.bits.charAt(mo - 1) === '1' ? 30 : 29;
      if (off < len) return { year: yy.year, month: mo, day: off + 1, leap: false };
      off -= len;
      if (yy.leap === mo) {
        var llen = yy.leapBig ? 30 : 29;
        if (off < llen) return { year: yy.year, month: mo, day: off + 1, leap: true };
        off -= llen;
      }
    }
    return null;
  }

  /* 음력 → 양력. 범위를 벗어나거나 없는 날짜면 null */
  function lunarToSolar(ly, lm, ld, isLeap) {
    var yy = yearOf(ly);
    if (!yy || lm < 1 || lm > 12) return null;
    if (isLeap && yy.leap !== lm) return null;
    var off = 0;
    for (var mo = 1; mo < lm; mo++) {
      off += yy.bits.charAt(mo - 1) === '1' ? 30 : 29;
      if (yy.leap === mo) off += yy.leapBig ? 30 : 29;
    }
    if (isLeap) off += yy.bits.charAt(lm - 1) === '1' ? 30 : 29;
    var maxDay = isLeap ? (yy.leapBig ? 30 : 29) : (yy.bits.charAt(lm - 1) === '1' ? 30 : 29);
    if (ld < 1 || ld > maxDay) return null;
    return fromJDN(yy.startJDN + off + (ld - 1));
  }

  /* 손없는날: 음력 9·10·19·20·29·30일 */
  function isSonEomneun(lunar) {
    if (!lunar) return false;
    var dd = lunar.day;
    return dd === 9 || dd === 10 || dd === 19 || dd === 20 || dd === 29 || dd === 30;
  }

  function monthLength(ly, lm, isLeap) {
    var yy = yearOf(ly);
    if (!yy) return 0;
    if (isLeap) return yy.leap === lm ? (yy.leapBig ? 30 : 29) : 0;
    return yy.bits.charAt(lm - 1) === '1' ? 30 : 29;
  }

  global.BUNZERO_LUNAR = {
    MIN_YEAR: BASE_YEAR,
    MAX_YEAR: BASE_YEAR + TOKENS.length - 1,
    solarToLunar: solarToLunar,
    lunarToSolar: lunarToSolar,
    isSonEomneun: isSonEomneun,
    monthLength: monthLength
  };
})(typeof window !== 'undefined' ? window : this);
