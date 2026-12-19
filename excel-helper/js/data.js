/* 📊 엑셀 수식·함수 3초 해결기 — 상황별 데이터와 완성 수식 생성
 * - 칸 주소·범위는 브라우저 안에서만 계산되어 완성 수식이 되고, 어디에도 저장/전송하지 않습니다.
 */
(function () {
  'use strict';

  /* ===================== 셀 주소 도우미 ===================== */
  function colToNum(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; }
  function numToCol(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function normRaw(v) {
    return String(v == null ? '' : v)
      .replace(/！/g, '!').replace(/：/g, ':').replace(/，/g, ',').replace(/\u00a0/g, ' ').trim();
  }
  function splitSheet(s) {
    var inQ = false, last = -1;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === "'") {
        if (inQ && s.charAt(i + 1) === "'") { i++; continue; }
        inQ = !inQ;
      } else if (ch === '!' && !inQ) { last = i; }
    }
    if (last < 0) return { prefix: '', addr: s };
    return { prefix: s.slice(0, last + 1).trim(), addr: s.slice(last + 1) };
  }
  function validPrefix(p) {
    if (!p) return '';
    if (p.charAt(p.length - 1) !== '!') return null;
    var name = p.slice(0, -1);
    if (name.length >= 2 && name.charAt(0) === "'" && name.charAt(name.length - 1) === "'") return p;
    if (!name) return null;
    if (/[!\[\]*\/\\?:]/.test(name)) return null;
    if (/\s/.test(name)) return "'" + name.replace(/'/g, "''") + "'!";
    return p;
  }

  function parseCell(v) {
    var raw = normRaw(v); if (!raw) return null;
    var sp = splitSheet(raw);
    var prefix = validPrefix(sp.prefix); if (prefix === null) return null;
    var addr = sp.addr.replace(/\s+/g, '').toUpperCase();
    var m = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(addr);
    if (!m) return null;
    var c = colToNum(m[1]), r = parseInt(m[2], 10);
    if (c < 1 || c > 16384 || r < 1 || r > 1048576) return null;
    return { prefix: prefix, addr: addr, col: m[1], row: r, norm: prefix + addr };
  }

  function parseRange(v) {
    var raw = normRaw(v); if (!raw) return null;
    var sp = splitSheet(raw);
    var prefix = validPrefix(sp.prefix); if (prefix === null) return null;
    var a = sp.addr.replace(/\s+/g, '').toUpperCase();
    var parts = a.split(':');
    if (parts.length === 1) {
      var m = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(a);
      if (!m) return null;
      var c = colToNum(m[1]), r = parseInt(m[2], 10);
      if (c < 1 || c > 16384 || r < 1 || r > 1048576) return null;
      return { prefix: prefix, kind: 'cell', startCol: m[1], startRow: r, endCol: m[1], endRow: r,
        startColN: c, endColN: c, cols: 1, rows: 1, wholeCol: false, wholeRow: false,
        norm: prefix + m[1] + m[2], normAnchor: prefix + '$' + m[1] + '$' + m[2] };
    }
    if (parts.length !== 2) return null;
    var p1 = parts[0], p2 = parts[1], mm1, mm2;
    if (/^\$?[A-Z]{1,3}$/.test(p1) && /^\$?[A-Z]{1,3}$/.test(p2)) {
      var c1 = colToNum(p1.replace(/\$/g, '')), c2 = colToNum(p2.replace(/\$/g, ''));
      if (c1 < 1 || c2 < 1 || c1 > 16384 || c2 > 16384) return null;
      if (c1 > c2) { var t = c1; c1 = c2; c2 = t; }
      var sc = numToCol(c1), ec = numToCol(c2);
      return { prefix: prefix, kind: 'cols', startCol: sc, endCol: ec, startRow: null, endRow: null,
        startColN: c1, endColN: c2, cols: c2 - c1 + 1, rows: 1048576, wholeCol: true, wholeRow: false,
        norm: prefix + sc + ':' + ec, normAnchor: prefix + '$' + sc + ':$' + ec };
    }
    if (/^\$?\d+$/.test(p1) && /^\$?\d+$/.test(p2)) {
      var r1 = parseInt(p1.replace(/\$/g, ''), 10), r2 = parseInt(p2.replace(/\$/g, ''), 10);
      if (r1 < 1 || r2 < 1 || r1 > 1048576 || r2 > 1048576) return null;
      if (r1 > r2) { var tr = r1; r1 = r2; r2 = tr; }
      return { prefix: prefix, kind: 'rows', startCol: null, endCol: null, startRow: r1, endRow: r2,
        startColN: 1, endColN: 16384, cols: 16384, rows: r2 - r1 + 1, wholeCol: false, wholeRow: true,
        norm: prefix + r1 + ':' + r2, normAnchor: prefix + '$' + r1 + ':$' + r2 };
    }
    mm1 = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(p1);
    mm2 = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(p2);
    if (!mm1 || !mm2) return null;
    var a1 = colToNum(mm1[1]), b1 = parseInt(mm1[2], 10), a2 = colToNum(mm2[1]), b2 = parseInt(mm2[2], 10);
    if (a1 < 1 || a2 < 1 || a1 > 16384 || a2 > 16384 || b1 < 1 || b2 < 1 || b1 > 1048576 || b2 > 1048576) return null;
    var sc2 = Math.min(a1, a2), ec2 = Math.max(a1, a2), sr2 = Math.min(b1, b2), er2 = Math.max(b1, b2);
    var sCL = numToCol(sc2), eCL = numToCol(ec2);
    return { prefix: prefix, kind: 'range', startCol: sCL, endCol: eCL, startRow: sr2, endRow: er2,
      startColN: sc2, endColN: ec2, cols: ec2 - sc2 + 1, rows: er2 - sr2 + 1, wholeCol: false, wholeRow: false,
      norm: prefix + sCL + sr2 + ':' + eCL + er2, normAnchor: prefix + '$' + sCL + '$' + sr2 + ':$' + eCL + '$' + er2 };
  }

  function cellStr(v) { var p = parseCell(v); return p ? p.norm : normRaw(v); }
  function rangeStr(v) { var p = parseRange(v); return p ? p.norm : normRaw(v); }
  function anchorOf(v) { var p = parseRange(v); return p ? p.normAnchor : normRaw(v); }

  function nthColRange(v, n) {
    var p = parseRange(v);
    if (!p || p.kind === 'rows') return null;
    if (n < 1 || n > p.cols) return null;
    var col = numToCol(p.startColN + n - 1);
    if (p.kind === 'cols') return p.prefix + col + ':' + col;
    if (p.kind === 'cell') return p.prefix + col + p.startRow;
    return p.prefix + col + p.startRow + ':' + col + p.endRow;
  }

  function firstCellParts(v) {
    var p = parseRange(v);
    if (!p || p.kind === 'cols' || p.kind === 'rows') return null;
    return {
      prefix: p.prefix, col: p.startCol, row: p.startRow,
      rel: p.startCol + p.startRow,
      anchor: p.prefix + '$' + p.startCol + '$' + p.startRow
    };
  }

  function parseCellOrToday(v) {
    var raw = normRaw(v); if (!raw) return null;
    if (/^TODAY\(\)$/i.test(raw)) return { norm: 'TODAY()', isToday: true };
    var p = parseCell(raw);
    if (p) return { norm: p.norm, isToday: false };
    return null;
  }

  function quoteText(s) { return '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"'; }
  function valueLiteral(v) {
    var s = normRaw(v);
    if (s === '') return '""';
    if (/^-?\d+(\.\d+)?$/.test(s)) return s;
    if (/^".*"$/.test(s)) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function fmtInt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  var XL = {
    normRaw: normRaw, parseCell: parseCell, parseRange: parseRange, cellStr: cellStr, rangeStr: rangeStr,
    anchorOf: anchorOf, nthColRange: nthColRange, firstCellParts: firstCellParts,
    parseCellOrToday: parseCellOrToday, quoteText: quoteText, valueLiteral: valueLiteral,
    colToNum: colToNum, numToCol: numToCol, fmtInt: fmtInt
  };

  function c(v, t) { return { v: v, t: t || '' }; }

  var KDOWN = ['일', '월', '화', '수', '목', '금', '토'];
  function dateYMD(d) { return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }
  function datedifParts(start, end) {
    var sy = start.getFullYear(), sm = start.getMonth(), sd = start.getDate();
    var ey = end.getFullYear(), em = end.getMonth(), ed = end.getDate();
    var totalMonths = (ey - sy) * 12 + (em - sm) - (ed < sd ? 1 : 0);
    var years = Math.floor(totalMonths / 12), ym = totalMonths % 12;
    var days = Math.floor((end - start) / 86400000);
    return { years: years, months: totalMonths, ym: ym, days: days };
  }

  /* ===================== 상황별 데이터 ===================== */
  var situations = [];

  /* ---------- 1. 다른 표에서 값 찾아오기 (VLOOKUP / XLOOKUP) ---------- */
  var LOOKUP_COLS = ['A 이름', 'B 부서', 'C 내선'];
  var LOOKUP_ROWS = [['김민수', '총무팀', '101'], ['이영희', '영업팀', '102'], ['박지훈', '개발팀', '103']];
  situations.push({
    id: 'lookup', emoji: '🔎', label: '다른 표에서\n값 찾아오기', short: '다른 표에서 값 찾아오기',
    variants: [
      { id: 'vlookup', name: 'VLOOKUP', desc: '어느 엑셀에서나' },
      { id: 'xlookup', name: 'XLOOKUP', desc: '엑셀 2021·365' }
    ],
    fields: [
      { key: 'lookupCell', label: '찾을 값이 적힌 칸', def: 'A2', kind: 'cell', hint: '찾을 값이 적힌 칸 — 예: A2에 "김민수", H2에 "이영희", 주문!A2' },
      { key: 'tableRange', label: '값을 가져올 표 범위', def: '시트2!A:C', kind: 'range', hint: '찾는 값이 첫 열(A)에 있는 표 전체 — 예: 시트2!A:C (A=이름, B=부서, C=내선)' },
      { key: 'colNum', label: '가져올 열 번호 (표 왼쪽부터 몇 번째)', def: '3', kind: 'num', min: 1, max: 50, hint: '표 왼쪽부터 몇 번째 열인지 — 예: 3 → 세 번째 열(C)의 내선번호 101' },
      { key: 'ifMissing', label: '못 찾았을 때 대신 표시할 값 (선택)', def: '없음', kind: 'value', hint: '못 찾으면 대신 표시 — 글자 "없음"(자동 따옴표), 숫자 0, 비우면 #N/A 그대로' }
    ],
    build: function (vals, variant) {
      var warn = [];
      var lookup = XL.cellStr(vals.lookupCell);
      var table = XL.rangeStr(vals.tableRange);
      var pr = XL.parseRange(vals.tableRange);
      var n = parseInt(vals.colNum, 10);
      if (isNaN(n) || n < 1) n = 1;
      if (pr && n > pr.cols) {
        warn.push('표 범위 ' + pr.norm + '는 ' + pr.cols + '개 열뿐인데 ' + n + '번째 열을 요청했습니다. 엑셀에서 #REF! 오류가 나니 열 번호를 ' + pr.cols + ' 이하로 바꿔 주시기 바랍니다.');
      }
      var missRaw = XL.normRaw(vals.ifMissing);
      var hasMiss = missRaw !== '';
      var miss = XL.valueLiteral(vals.ifMissing);
      var formulas = [];
      if (variant === 'xlookup') {
        var firstCol = XL.nthColRange(vals.tableRange, 1);
        var retCol = XL.nthColRange(vals.tableRange, n);
        if (!firstCol || !retCol) { firstCol = firstCol || table; retCol = retCol || table; }
        formulas.push({
          label: 'XLOOKUP으로 찾기',
          code: '=XLOOKUP(' + lookup + ', ' + firstCol + ', ' + retCol + (hasMiss ? ', ' + miss : '') + ')',
          explain: lookup + '의 값을 ' + firstCol + '(표의 첫 열)에서 찾아, 같은 줄의 ' + retCol + ' 값을 가져옵니다. XLOOKUP은 찾을 열과 가져올 열을 따로 적어서 표가 왼쪽에 있어야 하는 제약이 없습니다. (네 번째 값 ' + miss + '는 못 찾았을 때 대신 보여 줄 값입니다.)',
          args: [
            { k: lookup, v: '찾을 값 (이 칸의 글자)' },
            { k: firstCol, v: '찾을 값들이 있는 첫 열' },
            { k: retCol, v: '가져올 열 (표 왼쪽부터 ' + n + '번째)' },
            { k: miss, v: '없을 때 대신 표시 (선택)' }
          ]
        });
      } else {
        var base = 'VLOOKUP(' + lookup + ', ' + table + ', ' + n + ', FALSE)';
        formulas.push({
          label: 'VLOOKUP으로 찾기',
          code: '=' + base,
          explain: lookup + '의 값(예: 김민수)을 ' + table + '의 첫 열에서 찾아, 찾은 줄의 ' + n + '번째 열 값을 가져옵니다. (맨 뒤 FALSE는 "똑같은 값만 찾기"라는 뜻입니다. 0으로 써도 됩니다.)',
          args: [
            { k: lookup, v: '찾을 값 (이 칸의 글자)' },
            { k: table, v: '찾을 표 전체 (찾는 값이 첫 열에 있어야 합니다)' },
            { k: String(n), v: '표 왼쪽부터 ' + n + '번째 열' },
            { k: 'FALSE', v: '정확히 같은 것만 (0과 같습니다)' }
          ]
        });
        if (hasMiss) {
          formulas.push({
            label: '오류가 나도 깔끔하게 (IFERROR)',
            code: '=IFERROR(' + base + ', ' + miss + ')',
            explain: '값이 없으면 #N/A(못 찾음 오류) 대신 ' + miss + '을 보여 줍니다. (IFERROR는 "오류가 나면 대신 이 값을 보여 줘"라는 함수입니다.)',
            args: [
              { k: 'IFERROR', v: '오류를 다른 값으로 바꿔 주는 함수' },
              { k: miss, v: '오류일 때 대신 표시할 값' }
            ]
          });
        }
      }
      var rc = Math.min(Math.max(n - 1, 0), LOOKUP_COLS.length - 1);
      var result = LOOKUP_ROWS[0][rc];
      var s1 = LOOKUP_COLS[rc];
      var example = {
        source: {
          cap: '시트2 — 찾을 표 (첫 열 A에 찾을 값이 있습니다)',
          cols: LOOKUP_COLS,
          rows: [
            [c('김민수', 'key'), c('총무팀'), c('101')],
            [c('이영희'), c('영업팀'), c('102')],
            [c('박지훈'), c('개발팀'), c('103')]
          ],
          hlCol: rc
        },
        before: { cap: 'Before · 내 시트', cols: ['A', 'B'], rows: [[c('김민수', 'key'), c('?', 'ph')]] },
        after: { cap: 'After · 수식 결과', cols: ['A', 'B'], rows: [[c('김민수'), c(result, 'ok')]] },
        note: '시트2의 첫 열 A에서 "김민수"를 찾아, 같은 줄의 ' + (rc + 1) + '번째 열(' + s1.slice(2) + ') 값을 B2에 가져옵니다.'
      };
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals, variant) {
      var n = parseInt(vals.colNum, 10);
      if (isNaN(n) || n < 1) n = 1;
      var pr = XL.parseRange(vals.tableRange);
      var maxCols = pr ? pr.cols : LOOKUP_COLS.length;
      var ok = n <= maxCols && n <= LOOKUP_COLS.length;
      var lc = XL.parseCell(vals.lookupCell);
      var missRaw = XL.normRaw(vals.ifMissing);
      return {
        sampleLabel: (lc ? lc.addr : 'A2') + '에 "김민수"가 적혀 있고, 표가 시트2!A:C(이름·부서·내선)일 때',
        sample: '김민수',
        rows: [{
          keys: ['colNum'],
          tag: n + '번째 열',
          out: ok ? LOOKUP_ROWS[0][n - 1] : '(없는 열)',
          desc: ok ? LOOKUP_COLS[n - 1].slice(2) + ' 값' : '표 범위에 ' + maxCols + '개 열뿐입니다'
        }],
        note: missRaw !== '' ? '찾는 값이 표 첫 열에 없으면 "' + vals.ifMissing + '"이 표시됩니다.' : '찾는 값이 표 첫 열에 없으면 #N/A가 그대로 표시됩니다.'
      };
    },
    tips: [
      '찾을 값은 표의 첫 열에 있어야 합니다. (VLOOKUP은 첫 열에서만 찾습니다. 찾을 값이 오른쪽 열에 있으면 XLOOKUP을 쓰거나 열 순서를 바꿔 주시기 바랍니다.)',
      '맨 뒤 FALSE(또는 0)를 빼먹지 않으시기 바랍니다. (TRUE는 "대충 비슷하게"라서 엉뚱한 값을 찾아올 수 있습니다.)',
      '칸을 아래로 채울 때는 표 범위를 $로 고정하시기 바랍니다. (예: 시트2!$A$2:$C$50. "순위 매기기" 편에 자세히 나옵니다.)',
      '#N/A가 뜨면 찾는 값 앞뒤 공백이나 띄어쓰기를 확인하시기 바랍니다. (IFERROR 탭처럼 오류일 때 표시할 값을 정해 둘 수도 있습니다.)'
    ],
    terms: [
      { t: 'VLOOKUP', d: '세로 표의 첫 열에서 값을 찾아 오른쪽 열의 값을 가져오는 함수' },
      { t: 'XLOOKUP', d: '찾을 열과 가져올 열을 따로 적는 최신 함수 (엑셀 2021·365)' },
      { t: '절대참조($)', d: '수식을 아래로 복사해도 주소가 바뀌지 않게 고정하는 표시' },
      { t: '#N/A', d: '찾는 값이 표에 없을 때 나는 오류' }
    ]
  });

  /* ---------- 2. 조건 맞는 것만 더하기·세기 (SUMIFS / COUNTIFS) ---------- */
  var SUM_SAMPLE = [
    ['영업팀', '1,200,000', true],
    ['총무팀', '850,000', false],
    ['영업팀', '1,250,000', true],
    ['개발팀', '2,100,000', false]
  ];
  situations.push({
    id: 'sumifs', emoji: '➕', label: '조건 맞는 것만\n더하기·세기', short: '조건 맞는 것만 더하기·세기',
    variants: [
      { id: 'sumifs', name: 'SUMIFS 합계', desc: '조건 맞는 것만 더하기' },
      { id: 'countifs', name: 'COUNTIFS 개수', desc: '조건 맞는 것만 세기' }
    ],
    fields: function (variant) {
      var f = [
        { key: 'critRange', label: '조건이 적힌 범위 (예: 부서 열)', def: 'B2:B100', kind: 'range', hint: '조건이 적힌 범위 — 예: B2:B100 (B=부서, "영업팀"이 적힌 열)' },
        { key: 'critValue', label: '조건 값이 적힌 칸', def: 'H2', kind: 'cell', hint: '조건 값이 적힌 칸 — 예: H2에 "영업팀"이 적혀 있으면 H2' }
      ];
      if (variant !== 'countifs') {
        f.push({ key: 'sumRange', label: '합계를 낼 숫자 범위', def: 'D2:D100', kind: 'range', hint: '합계를 낼 숫자 범위 — 예: D2:D100 (D=금액). 조건 범위와 줄 수를 꼭 맞추시기 바랍니다' });
      }
      f.push({ key: 'crit2Range', label: '조건 2가 적힌 범위 (선택)', def: '', kind: 'range', optional: true, hint: '조건을 하나 더 걸 때 범위 — 예: C2:C100 (C=날짜). 조건이 하나면 비워 두시기 바랍니다' });
      f.push({ key: 'crit2Value', label: '조건 2 값이 적힌 칸 (선택)', def: '', kind: 'cell', optional: true, hint: '두 번째 조건 값 칸 — 예: H3. 범위와 값을 함께 적어야 적용됩니다' });
      return f;
    },
    build: function (vals, variant) {
      var warn = [];
      var cr = XL.rangeStr(vals.critRange);
      var cv = XL.cellStr(vals.critValue);
      var sr = XL.rangeStr(vals.sumRange || '');
      var c2rRaw = XL.normRaw(vals.crit2Range), c2vRaw = XL.normRaw(vals.crit2Value);
      var hasC2 = c2rRaw !== '' && c2vRaw !== '';
      if ((c2rRaw !== '') !== (c2vRaw !== '')) {
        warn.push('조건 2는 범위와 값을 함께 적어 주시기 바랍니다. 한쪽만 적혀 있으면 조건 2를 빼고 수식을 만들었습니다.');
      }
      var c2r = hasC2 ? XL.rangeStr(vals.crit2Range) : '';
      var c2v = hasC2 ? XL.cellStr(vals.crit2Value) : '';
      var extra = hasC2 ? ', ' + c2r + ', ' + c2v : '';
      var pc = XL.parseRange(vals.critRange);
      if (variant !== 'countifs') {
        var ps = XL.parseRange(vals.sumRange || '');
        if (pc && ps && pc.rows !== ps.rows && !(pc.wholeCol && ps.wholeCol)) {
          warn.push('조건 범위(' + pc.norm + ')는 ' + XL.fmtInt(pc.rows) + '칸인데 합계 범위(' + ps.norm + ')는 ' + XL.fmtInt(ps.rows) + '칸입니다. 두 범위의 크기가 다르면 엑셀에서 #VALUE! 오류가 납니다. 같은 크기로 맞춰 주시기 바랍니다.');
        }
      }
      if (hasC2) {
        var pc2 = XL.parseRange(vals.crit2Range);
        if (pc && pc2 && pc.rows !== pc2.rows && !(pc.wholeCol && pc2.wholeCol)) {
          warn.push('조건 2 범위(' + pc2.norm + ')의 크기가 조건 범위(' + pc.norm + ')와 다릅니다. 같은 줄 수로 맞춰 주시기 바랍니다.');
        }
      }
      var formulas = [];
      var isCount = variant === 'countifs';
      var mainCode = isCount
        ? '=COUNTIFS(' + cr + ', ' + cv + extra + ')'
        : '=SUMIFS(' + sr + ', ' + cr + ', ' + cv + extra + ')';
      formulas.push({
        label: isCount ? 'COUNTIFS로 개수 세기' : 'SUMIFS로 조건 합계 구하기',
        code: mainCode,
        explain: isCount
          ? cr + '에서 ' + cv + '와 같은 줄만 셉니다.' + (hasC2 ? ' 여기에 ' + c2r + '가 ' + c2v + '인 줄까지 두 조건을 함께 만족하는 것만 셉니다.' : '') + ' (COUNTIFS = "조건에 맞는 칸이 몇 개인지 세기"입니다. 범위와 조건을 짝으로 넣습니다.)'
          : cr + '에서 ' + cv + '(예: 영업팀)와 같은 줄만 골라 ' + sr + '의 숫자를 다 더합니다.' + (hasC2 ? ' 여기에 ' + c2r + '가 ' + c2v + '인 줄까지 두 조건을 함께 만족하는 것만 더합니다.' : '') + ' (SUMIFS = "조건을 만족하는 것만 더하기"입니다. 합계 범위를 맨 앞에 쓰는 게 포인트입니다.)',
        args: isCount
          ? [{ k: cr, v: '조건을 확인할 범위' }, { k: cv, v: '조건 값 (이 칸과 같은 줄만)' }].concat(hasC2 ? [{ k: c2r, v: '조건 2 범위' }, { k: c2v, v: '조건 2 값' }] : [])
          : [{ k: sr, v: '더할 숫자 범위' }, { k: cr, v: '조건을 확인할 범위' }, { k: cv, v: '조건 값 (이 칸과 같은 줄만)' }].concat(hasC2 ? [{ k: c2r, v: '조건 2 범위' }, { k: c2v, v: '조건 2 값' }] : [])
      });
      if (!hasC2) {
        formulas.push({
          label: '조건이 1개일 때 더 짧게 (' + (isCount ? 'COUNTIF' : 'SUMIF') + ')',
          code: isCount ? '=COUNTIF(' + cr + ', ' + cv + ')' : '=SUMIF(' + cr + ', ' + cv + ', ' + sr + ')',
          explain: isCount
            ? '조건이 하나뿐이면 COUNTIF가 더 짧습니다. (순서: 조건 범위, 조건 값)'
            : '조건이 하나뿐이면 SUMIF가 더 짧습니다. (순서: 조건 범위, 조건 값, 합계 범위 — SUMIFS와 순서가 다릅니다!)',
          args: isCount
            ? [{ k: cr, v: '조건을 확인할 범위' }, { k: cv, v: '조건 값' }]
            : [{ k: cr, v: '조건을 확인할 범위' }, { k: cv, v: '조건 값' }, { k: sr, v: '더할 숫자 범위' }]
        });
      }
      var matched = SUM_SAMPLE.filter(function (r) { return r[2]; });
      var sumVal = 0, cnt = 0;
      matched.forEach(function (r) { sumVal += parseInt(r[1].replace(/,/g, ''), 10); cnt++; });
      var example = {
        source: {
          cap: '주문 표 (B=부서, D=금액) — 조건과 같은 줄을 초록색으로 표시했습니다',
          cols: ['B 부서', 'D 금액'],
          rows: SUM_SAMPLE.map(function (r) { return [c(r[0], r[2] ? 'sel' : ''), c(r[1], r[2] ? 'sel' : '')]; })
        },
        before: { cap: 'Before · 조건 칸', cols: ['H (조건 값)'], rows: [[c('영업팀', 'key')]] },
        after: {
          cap: 'After · 수식 결과',
          cols: [isCount ? '개수' : '합계'],
          rows: [[isCount ? c(cnt + '건', 'ok') : c(XL.fmtInt(sumVal) + '원', 'ok')]]
        },
        note: '조건 칸에 "영업팀"이 적혀 있을 때입니다. 칸 주소를 바꾸면 그 칸의 값에 따라 결과가 달라집니다.'
      };
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals, variant) {
      var isCount = variant === 'countifs';
      var sumVal = 0, cnt = 0;
      SUM_SAMPLE.forEach(function (r) {
        if (r[2]) { sumVal += parseInt(r[1].replace(/,/g, ''), 10); cnt++; }
      });
      return {
        sampleLabel: 'H2에 "영업팀"이 적혀 있고, 표가 부서(B)·금액(D) 4줄일 때',
        sample: '영업팀',
        rows: [{
          tag: isCount ? 'COUNTIFS 결과' : 'SUMIFS 결과',
          out: isCount ? cnt + '건' : XL.fmtInt(sumVal) + '원',
          desc: isCount ? '영업팀 줄 2개 (1·3번째 줄)' : '영업팀 1,200,000 + 1,250,000'
        }],
        note: '조건 2까지 넣으면 두 조건을 모두 만족하는 줄만 계산됩니다. (예시 표 기준)'
      };
    },
    tips: [
      '범위와 조건은 항상 짝으로 넣습니다. (조건이 두 개면 범위, 조건, 범위, 조건 순서로 이어서 적습니다.)',
      '합계 범위와 조건 범위의 줄 수가 같아야 합니다. (D2:D100과 B2:B100은 둘 다 99칸이라 OK! D:D와 B2:B100은 크기가 달라 #VALUE! 오류가 납니다.)',
      '조건에 글자를 직접 쓰려면 따옴표로 감쌉니다. (예: "영업팀". 칸 주소를 넣으면 그 칸이 바뀔 때 자동으로 따라가서 편합니다.)',
      'SUMIF와 SUMIFS는 순서가 다릅니다. (SUMIF는 조건이 먼저, SUMIFS는 합계 범위가 먼저입니다.)'
    ],
    terms: [
      { t: 'SUMIFS', d: '여러 조건을 만족하는 줄의 숫자만 더하는 함수' },
      { t: 'COUNTIFS', d: '여러 조건을 만족하는 칸의 개수를 세는 함수' },
      { t: '조건 범위', d: '조건을 확인할 범위. 조건 값 칸과 짝을 이룹니다' },
      { t: '#VALUE!', d: '범위 크기가 다르거나 값 종류가 맞지 않을 때 나는 오류' }
    ]
  });

  /* ---------- 3. 조건에 따라 글자/등급 표시 (IF / IFS) ---------- */
  situations.push({
    id: 'if', emoji: '🏅', label: '조건에 따라\n등급 표시', short: '조건에 따라 등급 표시',
    variants: [
      { id: 'if', name: 'IF 합격·불합격', desc: '조건이 2개일 때' },
      { id: 'ifs', name: 'IFS 등급 4단계', desc: '조건이 여러 개일 때' }
    ],
    fields: function (variant) {
      if (variant === 'ifs') {
        return [
          { key: 'scoreCell', label: '점수가 적힌 칸', def: 'C2', kind: 'cell', hint: '점수가 적힌 칸 — 예: C2 (C열=점수, 2번째 줄)' }
        ];
      }
      return [
        { key: 'scoreCell', label: '점수가 적힌 칸', def: 'C2', kind: 'cell', hint: '점수가 적힌 칸 — 예: C2 (C열=점수, 2번째 줄)' },
        { key: 'cut', label: '합격 기준 점수', def: '80', kind: 'num', min: 0, max: 1000, hint: '이 점수 이상이면 합격 — 예: 80 (80점도 합격이면 >=, 80점은 불합격이면 >)' },
        { key: 'yesText', label: '기준 이상일 때 표시', def: '합격', kind: 'text', hint: '기준 이상일 때 표시 — 예: 합격, 통과, O' },
        { key: 'noText', label: '기준 미만일 때 표시', def: '불합격', kind: 'text', hint: '기준 미만일 때 표시 — 예: 불합격, 탈락, X' }
      ];
    },
    build: function (vals, variant) {
      var warn = [];
      var sc = XL.cellStr(vals.scoreCell);
      var formulas = [];
      var example;
      if (variant === 'ifs') {
        var main = 'IFS(' + sc + '>=90, "A", ' + sc + '>=80, "B", ' + sc + '>=70, "C", TRUE, "D")';
        formulas.push({
          label: 'IFS로 A~D 등급 매기기',
          code: '=' + main,
          explain: sc + ' 점수를 위에서부터 차례대로 검사해서 처음 맞는 등급을 돌려줍니다. 90점 이상은 A, 80점 이상은 B, 70점 이상은 C, 나머지는 D입니다. (IFS는 조건과 결과를 짝으로 줄줄이 적는 함수입니다. 맨 끝 TRUE는 "나머지 전부"라는 뜻입니다.)',
          args: [
            { k: sc + '>=90', v: '90점 이상이면 → "A"' },
            { k: sc + '>=80', v: '80점 이상이면 → "B"' },
            { k: sc + '>=70', v: '70점 이상이면 → "C"' },
            { k: 'TRUE', v: '그 밖의 나머지 → "D"' }
          ]
        });
        formulas.push({
          label: '빈칸이면 빈칸으로 두기',
          code: '=IF(' + sc + '="", "", ' + main + ')',
          explain: '점수가 아직 없는 빈 줄까지 아래로 채워도 "D"가 생기지 않게 합니다. (IF를 한 번 더 감싸서 "빈칸이면 빈칸, 아니면 등급 계산"으로 만든 것입니다.)',
          args: [{ k: sc + '=""', v: '점수 칸이 비어 있으면' }, { k: '""', v: '빈칸을 그대로 보여 줍니다' }]
        });
        example = {
          source: { cap: '내 시트 (C=점수)', cols: ['C 점수'], rows: [[c('85', 'key')]] },
          before: { cap: 'Before · 점수만 있을 때', cols: ['C'], rows: [[c('85', 'key')]] },
          after: { cap: 'After · 등급 결과', cols: ['등급'], rows: [[c('B', 'ok')]] },
          note: 'C2에 85점이 들어 있을 때입니다. 90점 이상이면 A, 80점 이상이면 B입니다.'
        };
      } else {
        var cut = parseInt(vals.cut, 10);
        if (isNaN(cut)) cut = 0;
        var yes = XL.quoteText(vals.yesText == null ? '' : vals.yesText);
        var no = XL.quoteText(vals.noText == null ? '' : vals.noText);
        var mainIf = 'IF(' + sc + '>=' + cut + ', ' + yes + ', ' + no + ')';
        formulas.push({
          label: 'IF로 합격·불합격 표시',
          code: '=' + mainIf,
          explain: sc + ' 점수가 ' + cut + '점 이상이면 ' + yes + ', 아니면 ' + no + '이라고 씁니다. (>=는 "크거나 같으면", IF는 "만약 ~이면 A, 아니면 B"를 만드는 함수입니다. 80점도 합격이면 >=, 80점은 불합격이면 >로 바꾸시기 바랍니다.)',
          args: [
            { k: sc + '>=' + cut, v: '조건: ' + sc + ' 점수가 ' + cut + ' 이상이면' },
            { k: yes, v: '맞을 때 표시할 글자' },
            { k: no, v: '아닐 때 표시할 글자' }
          ]
        });
        formulas.push({
          label: '빈칸이면 빈칸으로 두기',
          code: '=IF(' + sc + '="", "", ' + mainIf + ')',
          explain: '점수가 아직 없는 빈 줄에 "불합격"이 뜨지 않게 합니다. (IF를 한 번 더 감싼 것뿐입니다.)',
          args: [{ k: sc + '=""', v: '점수 칸이 비어 있으면' }, { k: '""', v: '빈칸을 그대로 보여 줍니다' }]
        });
        var res = 85 >= cut ? String(vals.yesText || '') : String(vals.noText || '');
        if (!res) res = '(빈칸)';
        example = {
          source: { cap: '내 시트 (C=점수)', cols: ['C 점수'], rows: [[c('85', 'key')]] },
          before: { cap: 'Before · 점수만 있을 때', cols: ['C'], rows: [[c('85', 'key')]] },
          after: { cap: 'After · 수식 결과', cols: ['결과'], rows: [[c(res, 'ok')]] },
          note: 'C2에 85점이 들어 있을 때입니다. 기준이 ' + cut + '점 이상이면 85점은 ' + yes + '입니다.'
        };
      }
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals, variant) {
      if (variant === 'ifs') {
        return {
          sampleLabel: 'C2에 85점이 들어 있을 때',
          sample: '85점',
          rows: [{ tag: 'IFS 등급', out: '85점 → B', desc: '90↑ A · 80↑ B · 70↑ C · 나머지 D' }]
        };
      }
      var cut = parseInt(vals.cut, 10);
      if (isNaN(cut)) cut = 0;
      var ok = 85 >= cut;
      var txt = ok ? String(vals.yesText == null ? '' : vals.yesText) : String(vals.noText == null ? '' : vals.noText);
      return {
        sampleLabel: 'C2에 85점이 들어 있을 때',
        sample: '85점',
        rows: [{ keys: ['cut'], tag: 'IF 결과', out: txt || '(빈칸)', desc: '85점 vs 기준 ' + cut + '점 이상' }]
      };
    },
    tips: [
      '이상은 >=, 초과는 >, 미만은 <, 이하는 <=입니다. (80점도 합격이면 >=, 80점은 불합격이면 >를 씁니다.)',
      '글자로 표시할 때는 따옴표가 꼭 필요합니다. (수식 안에 합격이라고만 쓰면 엑셀이 함수 이름으로 착각합니다.)',
      '등급이 4개 이상이면 IFS가 읽기 쉽습니다. (오래된 엑셀에 IFS가 없다면 IF를 여러 번 겹쳐 씁니다.)',
      '아래로 쭉 채울 때는 빈칸 처리 수식(두 번째 수식)을 쓰시기 바랍니다. (빈 줄이 "불합격"으로 보이는 걸 막아 줍니다.)'
    ],
    terms: [
      { t: 'IF', d: '조건이 맞으면 A, 아니면 B를 돌려주는 함수' },
      { t: 'IFS', d: '조건 여러 개를 차례로 검사해 처음 맞는 결과를 돌려주는 함수 (엑셀 2019 이상)' },
      { t: 'TRUE', d: 'IFS 맨 끝에서 "나머지 전부"를 뜻할 때 쓰는 값' },
      { t: '따옴표("")', d: '수식 안에서 글자를 쓸 때 감싸는 기호. 빈칸은 ""입니다' }
    ]
  });

  /* ---------- 4. 에러 깔끔하게 숨기기 (IFERROR / IFNA) ---------- */
  situations.push({
    id: 'iferror', emoji: '🧹', label: '에러(#N/A) 깔끔하게\n숨기기', short: '에러 깔끔하게 숨기기',
    variants: [
      { id: 'iferror', name: 'IFERROR', desc: '모든 오류 숨기기' },
      { id: 'ifna', name: 'IFNA', desc: '#N/A만 숨기기' }
    ],
    fields: [
      { key: 'formula', label: '원래 쓰려던 수식 (= 빼고)', def: 'VLOOKUP(A2, 시트2!A:C, 3, 0)', kind: 'text', max: 180, hint: '감쌀 원래 수식 — 예: VLOOKUP(A2, 시트2!A:C, 3, 0) (=는 빼고 적어도 되고, 붙여도 자동 정리)' },
      { key: 'fallback', label: '오류가 났을 때 대신 표시할 값', def: '없음', kind: 'value', hint: '오류일 때 대신 표시 — 글자는 자동 따옴표("없음"), 숫자는 0 그대로, 빈칸은 ""' }
    ],
    build: function (vals, variant) {
      var warn = [];
      var f = XL.normRaw(vals.formula).replace(/^=+/, '').trim();
      var fb = XL.valueLiteral(vals.fallback);
      var fbRaw = XL.normRaw(vals.fallback);
      if (!f) { f = 'SUM(A2:A10)'; warn.push('원래 수식이 비어 있어 예시로 SUM(A2:A10)을 넣었습니다.'); }
      var isNa = variant === 'ifna';
      var name = isNa ? 'IFNA' : 'IFERROR';
      var formulas = [{
        label: name + '로 한 번 감싸기',
        code: '=' + name + '(' + f + ', ' + fb + ')',
        explain: isNa
          ? '원래 수식이 #N/A(못 찾음) 오류를 낼 때만 ' + fb + '을 보여 줍니다. 0으로 나눠서 나는 #DIV/0! 같은 계산 오류는 그대로 보여서 실수를 빨리 알아챌 수 있습니다. (IFNA는 "찾기 오류만 감춰 주는" 함수입니다.)'
          : '원래 수식이 오류를 내면 지저분한 #N/A, #DIV/0! 대신 ' + fb + '을 보여 줍니다. (#N/A는 못 찾음, #DIV/0!는 0으로 나눔, #VALUE!는 값 종류가 다름입니다. IFERROR는 이 오류들을 한 번에 다 바꿉니다.)',
        args: [
          { k: f, v: '원래 쓰려던 수식' },
          { k: fb, v: '오류가 났을 때 대신 보여 줄 값' }
        ]
      }];
      var disp;
      if (fb === '""') disp = '(빈칸)';
      else if (/^".*"$/.test(fb)) disp = fb.slice(1, -1).replace(/""/g, '"');
      else disp = fb;
      var example = {
        source: {
          cap: '시트2 — 표에 "김하늘"이 없습니다',
          cols: ['A 이름', 'B 부서', 'C 내선'],
          rows: [[c('김민수'), c('총무팀'), c('101')], [c('이영희'), c('영업팀'), c('102')]]
        },
        before: { cap: 'Before · 수식만 쓸 때', cols: ['B 결과'], rows: [[c('#N/A', 'bad')]] },
        after: { cap: 'After · ' + name + ' 감싸기', cols: ['B 결과'], rows: [[c(disp, 'ok')]] },
        note: '찾는 값 "김하늘"이 시트2에 없을 때입니다. ' + name + '가 없으면 B2에 지저분한 #N/A가 그대로 보입니다.'
      };
      if (variant !== 'ifna') {
        formulas.push({
          label: '#N/A만 숨기고 싶다면 (IFNA)',
          code: '=IFNA(' + f + ', ' + fb + ')',
          explain: '찾기 오류(#N/A)만 ' + fb + '으로 바꾸고 나머지 오류는 그대로 보여 줍니다. (계산 실수는 숨기지 않고 바로 찾고 싶을 때 좋습니다.)',
          args: [{ k: 'IFNA', v: '#N/A만 바꿔 주는 함수' }]
        });
      }
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals, variant) {
      var fb = XL.valueLiteral(vals.fallback);
      var disp = fb === '""' ? '(빈칸)' : (/^".*"$/.test(fb) ? fb.slice(1, -1).replace(/""/g, '"') : fb);
      var nm = variant === 'ifna' ? 'IFNA' : 'IFERROR';
      return {
        sampleLabel: '찾는 값 "김하늘"이 표에 없어 #N/A가 났을 때',
        sample: '#N/A',
        rows: [
          { tag: '원래 수식', out: '#N/A', bad: true },
          { keys: ['fallback'], tag: nm, out: disp, desc: '오류 대신 이 값을 보여 줍니다' }
        ]
      };
    },
    tips: [
      'IFERROR는 모든 오류를 숨깁니다. (#N/A, #DIV/0!, #VALUE!, #REF! 전부)',
      '#N/A만 숨기고 싶으면 IFNA를 쓰시기 바랍니다. (계산 오류는 그대로 보여서 틀린 부분을 빨리 찾을 수 있습니다.)',
      '숨기기 전에 원인은 한 번만 확인하시기 바랍니다. (#DIV/0!는 나누는 값이 0이거나 빈칸, #N/A는 표에 없다는 뜻입니다.)',
      '원래 수식이 길면 먼저 정상으로 동작하는지 확인한 뒤 IFERROR로 감싸시기 바랍니다. (괄호 하나가 빠지면 #NAME? 오류가 납니다.)'
    ],
    terms: [
      { t: 'IFERROR', d: '수식이 어떤 오류든 내면 대신 다른 값을 보여 주는 함수' },
      { t: 'IFNA', d: '#N/A 오류만 다른 값으로 바꿔 주는 함수' },
      { t: '#DIV/0!', d: '0이나 빈칸으로 나눴을 때 나는 오류' },
      { t: '#VALUE!', d: '숫자 칸에 글자가 들어가는 등 값 종류가 안 맞을 때 나는 오류' }
    ]
  });

  /* ---------- 5. 날짜·텍스트 자르기/합치기 (LEFT/MID/RIGHT, TEXTJOIN) ---------- */
  var CUT_SAMPLE = '010-1234-5678';
  var JOIN_SAMPLE = ['김민수', '총무팀', '과장'];
  function cutParts(start, len) {
    var s = Math.max(0, Math.min(start, CUT_SAMPLE.length));
    var e = Math.max(s, Math.min(start + len, CUT_SAMPLE.length));
    var arr = [];
    if (s > 0) arr.push({ t: CUT_SAMPLE.slice(0, s) });
    if (e > s) arr.push({ t: CUT_SAMPLE.slice(s, e), hl: true });
    if (e < CUT_SAMPLE.length) arr.push({ t: CUT_SAMPLE.slice(e) });
    return arr;
  }
  situations.push({
    id: 'textcut', emoji: '✂️', label: '글자 자르기·\n합치기', short: '글자 자르기·합치기',
    variants: [
      { id: 'cut', name: 'LEFT·MID·RIGHT 자르기', desc: '앞·가운데·뒤에서 잘라내기' },
      { id: 'join', name: 'TEXTJOIN·& 합치기', desc: '여러 칸 글자 이어 붙이기' }
    ],
    groups: [
      { id: 'left', label: 'LEFT', short: '앞에서', desc: '앞(왼쪽)에서 자르기 — "010" 뽑기' },
      { id: 'mid', label: 'MID', short: '가운데', desc: '가운데에서 자르기 — "1234" 뽑기' },
      { id: 'right', label: 'RIGHT', short: '뒤에서', desc: '뒤(오른쪽)에서 자르기 — "5678" 뽑기' }
    ],
    fields: function (variant) {
      if (variant === 'join') {
        return [
          { key: 'joinRange', label: '합칠 범위', def: 'B2:D2', kind: 'range', hint: '나란히 있는 칸 범위 — 예: B2:D2 (B=이름 김민수, C=부서 총무팀, D=직급 과장)' },
          { key: 'delim', label: '사이에 넣을 구분자', def: '-', kind: 'sep', hint: '사이에 넣을 글자 — 예: - → "김민수-총무팀-과장". /, 공백도 가능, 비우면 붙여 쓰기' }
        ];
      }
      return [
        { key: 'textCell', label: '자를 글자가 적힌 칸', def: 'A2', kind: 'cell', hint: '예: A2에 전화번호 "010-1234-5678"이 적혀 있을 때' },
        { key: 'leftN', label: '왼쪽에서 몇 글자 (LEFT)', def: '3', kind: 'num', min: 1, max: 60, group: 'left', hint: '앞자리 "010"만 뽑기 → 3글자 (010-1234-5678 → 010)' },
        { key: 'midStart', label: '가운데 시작 위치 (MID)', def: '5', kind: 'num', min: 1, max: 60, group: 'mid', hint: '010-1234-5678에서 "1234"가 시작하는 위치 → 5번째 (첫 글자가 1번)' },
        { key: 'midN', label: '가운데 몇 글자 (MID)', def: '4', kind: 'num', min: 1, max: 60, group: 'mid', hint: '가운데 "1234"만 뽑기 → 4글자' },
        { key: 'rightN', label: '오른쪽에서 몇 글자 (RIGHT)', def: '4', kind: 'num', min: 1, max: 60, group: 'right', hint: '뒤 4자리 "5678"만 뽑기 → 4글자' }
      ];
    },
    build: function (vals, variant, opts) {
      var warn = [];
      var formulas = [];
      var example;
      if (variant === 'join') {
        var jr = XL.rangeStr(vals.joinRange);
        var delimRaw = vals.delim == null ? '' : String(vals.delim);
        var delim = delimRaw;
        var dq = XL.quoteText(delim);
        formulas.push({
          label: 'TEXTJOIN으로 구분자 넣어 합치기',
          code: '=TEXTJOIN(' + dq + ', TRUE, ' + jr + ')',
          explain: jr + '의 글자들을 ' + (delim === '' ? '구분자 없이' : '"' + delim + '"' + '로') + ' 이어 붙입니다. (TEXTJOIN은 "사이에 구분자를 넣어 합치기"입니다. TRUE는 "빈칸은 건너뛰기"라서 빈 칸 자리에 구분자가 붙지 않습니다.)',
          args: [
            { k: dq, v: '사이에 넣을 구분자' },
            { k: 'TRUE', v: '빈 칸은 건너뛰기' },
            { k: jr, v: '합칠 범위' }
          ]
        });
        var parts = [];
        var horizontal = false;
        var pr = XL.parseRange(vals.joinRange);
        var pe = pr && (pr.kind === 'range' || pr.kind === 'cell');
        if (pe) {
          for (var cc = pr.startColN; cc <= pr.endColN; cc++) {
            for (var rr = pr.startRow; rr <= pr.endRow; rr++) {
              parts.push(XL.numToCol(cc) + rr);
            }
          }
          horizontal = (pr.rows === 1);
        }
        if (horizontal && parts.length >= 2 && parts.length <= 8) {
          var joinedAnd = parts.join('&' + XL.quoteText(delim) + '&');
          formulas.push({
            label: '&로 직접 이어 붙이기 (칸이 적을 때)',
            code: '=' + joinedAnd,
            explain: '구분자를 직접 사이사이에 넣어 글자를 이어 붙입니다. (&는 "글자 이어 붙이기" 연산자입니다. 칸이 두세 개면 이게 더 짧아 보입니다.)',
            args: parts.map(function (p) { return { k: p, v: '합칠 칸' }; })
          });
        }
        var joined = JOIN_SAMPLE.join(delim);
        example = {
          source: { cap: '내 시트 (B~D에 나란히)', cols: ['B 이름', 'C 부서', 'D 직급'], rows: [[c('김민수', 'key'), c('총무팀', 'key'), c('과장', 'key')]] },
          before: { cap: 'Before · 칸이 따로따로', cols: ['B', 'C', 'D'], rows: [[c('김민수'), c('총무팀'), c('과장')]] },
          after: { cap: 'After · 합친 결과', cols: ['결과'], rows: [[c(joined, 'ok')]] },
          note: 'B2:D2에 "김민수", "총무팀", "과장"이 있을 때입니다.'
        };
      } else {
        var tc = XL.cellStr(vals.textCell);
        var ln = parseInt(vals.leftN, 10) || 1;
        var ms = parseInt(vals.midStart, 10) || 1;
        var mn = parseInt(vals.midN, 10) || 1;
        var rn = parseInt(vals.rightN, 10) || 1;
        var on = (opts && opts.groups) || {};
        var vis = function (id) { return on[id] !== false; };
        if (vis('left')) formulas.push({
          group: 'left',
          label: '왼쪽에서 ' + ln + '글자 — LEFT',
          code: '=LEFT(' + tc + ', ' + ln + ')',
          explain: tc + ' 글자의 왼쪽부터 ' + ln + '글자만 잘랍니다. (LEFT = 왼쪽에서 잘라내기입니다. 괄호 안 두 번째 숫자는 "몇 글자"입니다.)',
          args: [{ k: tc, v: '자를 글자가 든 칸' }, { k: String(ln), v: '왼쪽부터 ' + ln + '글자' }]
        });
        if (vis('mid')) formulas.push({
          group: 'mid',
          label: '가운데 ' + mn + '글자 — MID',
          code: '=MID(' + tc + ', ' + ms + ', ' + mn + ')',
          explain: tc + '의 ' + ms + '번째 글자부터 ' + mn + '글자를 잘랍니다. (MID = "몇 번째부터 몇 개"를 적습니다. 첫 글자는 1번입니다.)',
          args: [{ k: tc, v: '자를 글자가 든 칸' }, { k: String(ms), v: ms + '번째 글자부터' }, { k: String(mn), v: mn + '글자' }]
        });
        if (vis('right')) formulas.push({
          group: 'right',
          label: '오른쪽에서 ' + rn + '글자 — RIGHT',
          code: '=RIGHT(' + tc + ', ' + rn + ')',
          explain: tc + '의 오른쪽 끝부터 ' + rn + '글자를 잘랍니다. (RIGHT = 오른쪽에서 잘라내기입니다.)',
          args: [{ k: tc, v: '자를 글자가 든 칸' }, { k: String(rn), v: '오른쪽부터 ' + rn + '글자' }]
        });
        var leftRes = CUT_SAMPLE.slice(0, ln) || '(없음)';
        var midRes = CUT_SAMPLE.substr(ms - 1, mn) || '(없음)';
        var rightRes = CUT_SAMPLE.slice(Math.max(0, CUT_SAMPLE.length - rn)) || '(없음)';
        var exCols = [], exRow = [];
        if (vis('left')) { exCols.push('LEFT'); exRow.push(c(leftRes, 'ok')); }
        if (vis('mid')) { exCols.push('MID'); exRow.push(c(midRes, 'ok')); }
        if (vis('right')) { exCols.push('RIGHT'); exRow.push(c(rightRes, 'ok')); }
        example = {
          source: { cap: '내 시트 (A=전화번호)', cols: ['A 전화번호'], rows: [[c(CUT_SAMPLE, 'key')]] },
          before: { cap: 'Before · 번호 한 덩어리', cols: ['A'], rows: [[c(CUT_SAMPLE, 'key')]] },
          after: { cap: 'After · 잘라낸 결과', cols: exCols, rows: [exRow] },
          note: 'A2에 "' + CUT_SAMPLE + '"가 들어 있을 때입니다. 숫자를 바꾸면 결과도 바로 바뀝니다.'
        };
      }
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals, variant, opts) {
      if (variant === 'join') {
        var delim = vals.delim == null ? '' : String(vals.delim);
        var joined = JOIN_SAMPLE.join(delim);
        return {
          sampleLabel: 'B2:D2에 김민수 · 총무팀 · 과장이 나란히 있을 때',
          sample: JOIN_SAMPLE.join(' / '),
          rows: [{ tag: '합친 결과', out: joined || '(빈칸)', desc: '"' + delim + '" 구분자로 이어 붙입니다' }]
        };
      }
      var ln2 = parseInt(vals.leftN, 10) || 1;
      var ms2 = parseInt(vals.midStart, 10) || 1;
      var mn2 = parseInt(vals.midN, 10) || 1;
      var rn2 = parseInt(vals.rightN, 10) || 1;
      var on2 = (opts && opts.groups) || {};
      var vis2 = function (id) { return on2[id] !== false; };
      var leftOut = CUT_SAMPLE.slice(0, ln2);
      var midOut = CUT_SAMPLE.substr(ms2 - 1, mn2);
      var rightStart = Math.max(0, CUT_SAMPLE.length - rn2);
      var rightOut = CUT_SAMPLE.slice(rightStart);
      var rows = [
        { group: 'left', keys: ['leftN'], tag: 'LEFT', parts: cutParts(0, ln2), out: leftOut || '(없음)', desc: '왼쪽부터 ' + ln2 + '글자' },
        { group: 'mid', keys: ['midStart', 'midN'], tag: 'MID', parts: cutParts(ms2 - 1, mn2), out: midOut || '(없음)', desc: ms2 + '번째부터 ' + mn2 + '글자' },
        { group: 'right', keys: ['rightN'], tag: 'RIGHT', parts: cutParts(rightStart, rn2), out: rightOut || '(없음)', desc: '오른쪽부터 ' + rn2 + '글자' }
      ].filter(function (r) { return vis2(r.group); });
      return {
        sampleLabel: 'A2에 "' + CUT_SAMPLE + '"가 들어 있을 때 — 노란 부분이 잘려 나옵니다',
        rows: rows
      };
    },
    tips: [
      'LEFT·MID·RIGHT의 마지막 숫자는 "몇 글자"입니다. (010-1234-5678에서 MID(A2, 5, 4)는 "5번째 글자부터 4개" → "1234"입니다.)',
      'MID의 시작 위치가 글자 수보다 크면 빈칸이 나옵니다. (오류가 아니라 빈칸입니다.)',
      'TEXTJOIN의 TRUE는 빈칸은 건너뛰기입니다. (FALSE로 바꾸면 빈칸 자리에도 구분자가 붙어 "김민수--과장"이 됩니다.)',
      '합칠 칸이 두세 개라면 =B2&"-"&C2처럼 &로 이어 붙이는 게 더 짧습니다.'
    ],
    terms: [
      { t: 'LEFT/MID/RIGHT', d: '글자의 왼쪽 / 가운데 / 오른쪽에서 원하는 글자 수만큼 잘라내는 함수' },
      { t: 'TEXTJOIN', d: '사이에 구분자를 넣어 여러 칸 글자를 하나로 합치는 함수 (엑셀 2019 이상)' },
      { t: '& (앰퍼샌드)', d: '글자와 글자를 그냥 이어 붙이는 연산자' },
      { t: '구분자', d: '합칠 때 사이에 넣는 글자 (예: -, /, 공백)' }
    ]
  });

  /* ---------- 6. 중복값 찾기·제거 (COUNTIF) ---------- */
  situations.push({
    id: 'dup', emoji: '👯', label: '중복값\n찾기·표시', short: '중복값 찾기·표시',
    fields: [
      { key: 'range', label: '중복을 확인할 명단 범위', def: 'A2:A100', kind: 'range', hint: '중복을 확인할 명단 범위 — 예: A2:A100 (A=이름). 열 전체 A:A보다 A2:A100처럼 적는 걸 추천' }
    ],
    build: function (vals) {
      var warn = [];
      var pr = XL.parseRange(vals.range);
      var rng = XL.rangeStr(vals.range);
      var anchor = XL.anchorOf(vals.range);
      var fc = XL.firstCellParts(vals.range);
      var formulas = [];
      var assumeStart = '';
      if (!fc) {
        warn.push('범위가 열 전체(A:A)로 되어 있습니다. 두 번째 수식은 어디서부터 셀지 알아야 해서 A2부터 시작하는 것으로 계산했습니다. A2:A100처럼 시작 칸이 있는 범위를 넣어 주시기 바랍니다.');
      }
      var sp = fc || (pr && pr.kind === 'cols' ? { prefix: pr.prefix, col: pr.startCol, row: 2 } : null);
      if (!sp) {
        sp = { prefix: '', col: 'A', row: 2 };
      }
      var startCell = sp.prefix + sp.col + sp.row;
      var growingAnchor = sp.prefix + '$' + sp.col + '$' + sp.row;
      var growingEnd = sp.col + sp.row;
      formulas.push({
        label: '중복이면 "중복" 표시 (첫 번째 포함)',
        code: '=IF(COUNTIF(' + anchor + ', ' + startCell + ')>1, "중복", "")',
        explain: anchor + '에서 ' + startCell + '(지금 줄)의 값이 2번 이상 나오면 "중복", 아니면 빈칸으로 보여 줍니다. (COUNTIF = 범위에서 같은 값이 몇 개인지 세기. $A$2처럼 $를 붙인 건 수식을 아래로 채워도 범위가 안 밀리게 고정한 것입니다.)',
        args: [
          { k: anchor, v: '중복을 확인할 범위 (아래로 채워도 안 밀리게 $ 고정)' },
          { k: startCell, v: '지금 줄의 값 (아래로 가면 A3, A4로 따라갑니다)' },
          { k: '>1', v: '2개 이상이면 중복' },
          { k: '"중복"', v: '맞을 때 표시할 글자' }
        ]
      });
      formulas.push({
        label: '두 번째부터만 "중복" 표시 (진짜 중복만 찾기)',
        code: '=IF(COUNTIF(' + growingAnchor + ':' + growingEnd + ', ' + startCell + ')>1, "중복", "")',
        explain: '처음 나온 값은 빈칸, 두 번째부터 "중복"이라고 표시합니다. (위에서부터 지금 줄까지의 누적 범위 ' + growingAnchor + ':' + growingEnd + '를 세는 방법입니다. 처음 나온 값은 그냥 두고 진짜 겹친 것만 표시할 때 좋습니다.)',
        args: [
          { k: growingAnchor + ':' + growingEnd, v: '맨 위부터 지금 줄까지 (점점 넓어집니다)' },
          { k: startCell, v: '지금 줄의 값' }
        ]
      });
      formulas.push({
        label: '몇 번 나오는지 숫자로 세기',
        code: '=COUNTIF(' + anchor + ', ' + startCell + ')',
        explain: startCell + ' 값이 전체에서 모두 몇 번 나오는지 숫자로 보여 줍니다. (2, 3처럼 숫자라서 필터로 "2 이상"만 골라낼 수도 있습니다.)',
        args: [{ k: anchor, v: '전체 범위' }, { k: startCell, v: '지금 줄의 값' }]
      });
      var example = {
        source: {
          cap: '내 시트 (A=이름) — "김민수"가 두 번 있습니다',
          cols: ['A 이름'],
          rows: [[c('김민수', 'key')], [c('이영희')], [c('김민수', 'key')], [c('박지훈')]]
        },
        before: { cap: 'Before · 이름만 있을 때', cols: ['A'], rows: [[c('김민수')], [c('이영희')], [c('김민수')], [c('박지훈')]] },
        after: {
          cap: 'After · B에 수식, C에 개수',
          cols: ['B 중복 표시', 'C 개수'],
          rows: [
            [c('', ''), c('2', 'ok')],
            [c('', ''), c('1', 'ok')],
            [c('중복', 'ok'), c('2', 'ok')],
            [c('', ''), c('1', 'ok')]
          ]
        },
        note: 'B2에 수식을 넣고 B2:B5까지 아래로 채우면 됩니다. 두 번째 수식을 쓰면 위의 김민수는 빈칸, 아래 김민수만 "중복"이 됩니다.'
      };
      var steps = {
        title: '중복값 한 번에 지우는 방법 (데이터 → 중복된 항목 제거)',
        items: [
          '① 먼저 위 수식으로 진짜 중복인지 확인하고, 원본 범위를 복사해 다른 곳에 백업해 두시기 바랍니다.',
          '② 지울 범위(예: A1:A100, 머리글 포함)를 고르고 위쪽 메뉴의 [데이터] → [중복된 항목 제거]를 누르시기 바랍니다.',
          '③ 머리글 확인 상자에 체크하고 지울 열(예: 이름)을 체크한 뒤 [확인]을 누르면 한 번에 지워집니다. (지우기는 Ctrl+Z로 안 돌아오는 경우가 있어 백업이 꼭 필요합니다.)'
        ]
      };
      return { formulas: formulas, warn: warn, example: example, steps: steps };
    },
    preview: function () {
      return {
        sampleLabel: 'A2:A5에 김민수 · 이영희 · 김민수 · 박지훈이 있을 때',
        sample: '김민수 (2줄)',
        rows: [
          { tag: '김민수', out: '2번 → "중복"', desc: '두 번째 줄부터 표시' },
          { tag: '이영희', out: '1번 → 빈칸' },
          { tag: '박지훈', out: '1번 → 빈칸' }
        ]
      };
    },
    tips: [
      '$를 붙인 범위는 아래로 채워도 안 밀립니다. (COUNTIF($A$2:$A$100, A2)의 두 번째 A2는 $ 없이 두어야 아래로 갈 때 A3, A4로 따라갑니다.)',
      '지우기 전에 꼭 복사해 백업하시기 바랍니다. (데이터 → 중복된 항목 제거는 되돌리기가 안 되는 경우가 있습니다.)',
      '진짜 중복만 표시하고 싶으면 누적 범위($A$2:A2) 수식을 쓰시기 바랍니다. (처음 나온 값은 통과, 두 번째부터 "중복")',
      '중복을 지우기 전에 정렬해서 나란히 놓고 눈으로 확인해도 좋습니다.'
    ],
    terms: [
      { t: 'COUNTIF', d: '범위에서 조건과 같은 값이 몇 개인지 세는 함수' },
      { t: '절대참조($)', d: '수식을 아래로 복사해도 범위가 밀리지 않게 고정하는 표시' },
      { t: '중복된 항목 제거', d: '데이터 탭에 있는, 고른 열의 중복 줄을 한 번에 지우는 기능' },
      { t: '누적 범위($A$2:A2)', d: '맨 위는 고정하고 끝만 아래로 늘어나는 범위' }
    ]
  });

  /* ---------- 7. 날짜 차이·근속일수 계산 (DATEDIF) ---------- */
  situations.push({
    id: 'datedif', emoji: '📅', label: '날짜 차이·\n근속일수 계산', short: '날짜 차이·근속일수 계산',
    fields: [
      { key: 'startCell', label: '시작일(입사일) 칸', def: 'B2', kind: 'cell', hint: '입사일이 적힌 칸 — 예: B2에 2021-03-02' },
      { key: 'endCell', label: '기준일(퇴사일) 칸', def: 'TODAY()', kind: 'cellOrToday', hint: '기준일 — 오늘이면 TODAY() 그대로, 퇴사일 날짜 칸이면 D2' }
    ],
    build: function (vals) {
      var warn = [];
      var st = XL.cellStr(vals.startCell);
      var ep = XL.parseCellOrToday(vals.endCell);
      var en = ep ? ep.norm : XL.cellStr(vals.endCell);
      if (!ep) warn.push('기준일 칸은 D2 같은 칸 주소나 TODAY()로 적어 주시기 바랍니다.');
      var formulas = [
        {
          label: '근속 연수 (년)',
          code: '=DATEDIF(' + st + ', ' + en + ', "Y")',
          explain: st + ' 입사일부터 ' + en + '까지 몇 년째인지 셉니다. (DATEDIF = 두 날짜 사이 기간을 세는 함수입니다. "Y"는 만 년, "M"은 만 개월, "D"는 일수입니다.)',
          args: [{ k: st, v: '시작일(입사일)' }, { k: en, v: '기준일(오늘 = TODAY())' }, { k: '"Y"', v: '만 년으로 세기' }]
        },
        {
          label: '몇 년 몇 개월 (근속 표시)',
          code: '=DATEDIF(' + st + ', ' + en + ', "Y")&"년 "&DATEDIF(' + st + ', ' + en + ', "YM")&"개월"',
          explain: '"5년 9개월"처럼 보여 줍니다. ("YM"은 년을 빼고 남은 개월만 세는 것입니다. &는 글자를 이어 붙이기입니다.)',
          args: [{ k: '"Y"', v: '년' }, { k: '"YM"', v: '년을 뺀 남은 개월' }, { k: '&', v: '글자 이어 붙이기' }]
        },
        {
          label: '총 개월 수',
          code: '=DATEDIF(' + st + ', ' + en + ', "M")',
          explain: '두 날짜 사이가 모두 몇 개월인지 셉니다. ("M"은 만 개월입니다.)',
          args: [{ k: '"M"', v: '만 개월로 세기' }]
        },
        {
          label: '총 일수 (근무일수)',
          code: '=DATEDIF(' + st + ', ' + en + ', "D")',
          explain: '두 날짜 사이가 모두 며칠인지 셉니다. (DATEDIF 없이 =' + en + '-' + st + '처럼 빼기로 구해도 됩니다. 셀 서식을 "일반"으로 바꾸면 숫자로 보입니다.)',
          args: [{ k: '"D"', v: '일수로 세기' }]
        }
      ];
      var now = new Date();
      var startD = new Date(2021, 2, 2);
      var parts = datedifParts(startD, now);
      var ymd = parts.years + '년 ' + parts.ym + '개월';
      var example = {
        source: { cap: '내 시트 (B=입사일)', cols: ['B 입사일'], rows: [[c('2021-03-02', 'key')]] },
        before: { cap: 'Before · 입사일만 있을 때', cols: ['B'], rows: [[c('2021-03-02', 'key')]] },
        after: { cap: 'After · 오늘(' + now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate() + ') 기준', cols: ['근속', '총 일수'], rows: [[c(ymd, 'ok'), c(XL.fmtInt(parts.days) + '일', 'ok')]] },
        note: 'B2에 2021-03-02가 들어 있을 때입니다. TODAY()는 파일을 열 때마다 오늘 날짜로 바뀝니다.'
      };
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals) {
      var now = new Date();
      var parts = datedifParts(new Date(2021, 2, 2), now);
      var ep = XL.parseCellOrToday(vals.endCell);
      var todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      return {
        sampleLabel: 'B2에 2021-03-02가 있고, 기준일이 ' + (ep && ep.isToday ? 'TODAY() — 오늘 ' + todayStr : '오늘 ' + todayStr + '인 칸') + '일 때',
        sample: '2021-03-02',
        rows: [
          { tag: '근속', out: parts.years + '년 ' + parts.ym + '개월', desc: '년 · 남은 개월' },
          { tag: '총 일수', out: XL.fmtInt(parts.days) + '일' }
        ]
      };
    },
    tips: [
      'DATEDIF는 시작일이 기준일보다 늦으면 #NUM! 오류가 납니다. (입사일과 기준일 순서를 확인하시기 바랍니다.)',
      '"Y"는 만 년, "M"은 만 개월, "D"는 일수입니다. ("YM"은 년을 빼고 남은 개월만 셉니다.)',
      '오늘 날짜는 TODAY()라고 적으면 파일을 열 때마다 자동으로 바뀝니다. (날짜를 직접 적지 않아도 됩니다.)',
      '날짜 칸이 글자로 되어 있으면 오류가 날 수 있습니다. (셀 서식을 날짜로 바꾸거나 DATEVALUE로 날짜로 바꿔 주시기 바랍니다.)'
    ],
    terms: [
      { t: 'DATEDIF', d: '두 날짜 사이의 년·개월·일수를 세는 함수' },
      { t: 'TODAY()', d: '오늘 날짜를 자동으로 넣어 주는 함수 (괄호 안은 비웁니다)' },
      { t: '#NUM!', d: '날짜 순서가 거꾸로이거나 숫자가 잘못됐을 때 나는 오류' },
      { t: '만 나이·만 년', d: '태어난 날·시작일을 채워야 1년으로 세는 방식' }
    ]
  });

  /* ---------- 8. 공백·줄바꿈 한 번에 지우기 (TRIM / CLEAN) ---------- */
  situations.push({
    id: 'cleanup', emoji: '🫧', label: '공백·줄바꿈\n한 번에 정리', short: '공백·줄바꿈 정리',
    fields: [
      { key: 'cell', label: '지저분한 글자가 있는 칸', def: 'A2', kind: 'cell', hint: '지저분한 글자가 적힌 칸 — 예: A2 (앞뒤 공백이 섞인 "␣김␣민␣수␣")' }
    ],
    build: function (vals) {
      var warn = [];
      var cl = XL.cellStr(vals.cell);
      var formulas = [
        {
          label: '앞뒤·중복 공백 정리 — TRIM',
          code: '=TRIM(' + cl + ')',
          explain: '글자 앞뒤 빈칸을 지우고, 단어 사이에 여러 칸 띄운 공백도 1칸으로 줄입니다. (TRIM = 다듬기. 다른 곳에서 복사·붙여넣기한 자료에 은근히 많은 문제를 한 번에 해결합니다.)',
          args: [{ k: cl, v: '정리할 글자가 든 칸' }]
        },
        {
          label: '줄바꿈·안 보이는 문자까지 — CLEAN(TRIM())',
          code: '=CLEAN(TRIM(' + cl + '))',
          explain: 'TRIM으로 공백을 정리하고, 줄바꿈처럼 눈에 안 보이는 글자까지 지웁니다. (CLEAN = 보이지 않는 제어 문자 제거. Alt+Enter로 넣은 줄바꿈도 없어집니다.)',
          args: [{ k: 'CLEAN', v: '안 보이는 글자 지우기' }, { k: 'TRIM', v: '공백 정리' }]
        },
        {
          label: '줄바꿈만 공백으로 바꾸기 (단어가 붙지 않게)',
          code: '=SUBSTITUTE(SUBSTITUTE(' + cl + ', CHAR(10), " "), CHAR(13), " ")',
          explain: '줄바꿈을 없애되 단어 사이가 붙지 않게 공백으로 바꿉니다. ("빨간색" 줄바꿈 "파란색"을 "빨간색 파란색"으로 만듭니다. CHAR(10)은 줄바꿈 기호입니다.)',
          args: [{ k: 'CHAR(10)', v: '줄바꿈 기호' }, { k: '" "', v: '공백 한 칸으로 바꾸기' }]
        },
        {
          label: '공백을 전부 없애기 ("김 민 수" → "김민수")',
          code: '=SUBSTITUTE(' + cl + ', " ", "")',
          explain: '글자 사이의 공백까지 싹 없앱니다. (이름·사번처럼 공백이 들어가면 안 되는 자료를 정리할 때 씁니다. 단어 사이 공백을 살려야 하면 위의 TRIM을 쓰시기 바랍니다.)',
          args: [{ k: '" "', v: '찾을 글자: 공백' }, { k: '""', v: '바꿀 글자: 빈칸(지우기)' }]
        }
      ];
      var example = {
        source: { cap: '내 시트 (A=원본) — ␣는 눈에 안 보이는 공백입니다', cols: ['A 원본'], rows: [[c('␣김␣민␣수␣', 'key')]] },
        before: { cap: 'Before · 공백이 섞인 이름', cols: ['A'], rows: [[c('␣김␣민␣수␣', 'key')]] },
        after: { cap: 'After · 정리한 결과', cols: ['TRIM 결과', '공백 모두 제거'], rows: [[c('김 민 수', 'ok'), c('김민수', 'ok')]] },
        note: 'A2에 앞뒤 공백과 글자 사이 공백이 섞여 있을 때입니다. 이름만 깔끔하게 모을 때는 오른쪽 결과를 쓰시기 바랍니다.'
      };
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function () {
      return {
        sampleLabel: 'A2에 "␣김␣민␣수␣"처럼 공백이 섞여 있을 때 (␣ = 공백 한 칸)',
        sample: '␣김␣민␣수␣',
        rows: [
          { tag: 'TRIM', out: '김 민 수', desc: '앞뒤 공백 제거 · 사이 공백 1칸' },
          { tag: 'CLEAN(TRIM)', out: '김 민 수', desc: '줄바꿈 같은 안 보이는 글자까지 제거' },
          { tag: '공백 모두 제거', out: '김민수' }
        ]
      };
    },
    tips: [
      'TRIM은 글자 앞뒤 공백을 지우고, 글자 사이 여러 공백을 1칸으로 줄입니다. ("김 민 수"처럼 한 칸씩 띄어 쓴 건 그대로입니다.)',
      '이름·사번처럼 공백이 아예 들어가면 안 되는 자료는 SUBSTITUTE로 공백을 모두 지우시기 바랍니다.',
      'CLEAN은 줄바꿈(Alt+Enter)처럼 눈에 안 보이는 글자를 지웁니다.',
      '정리한 결과를 복사한 뒤 "값으로 붙여넣기"하면 원본을 지워도 남습니다. (Ctrl+C → 마우스 오른쪽 → 값 붙여넣기, V)'
    ],
    terms: [
      { t: 'TRIM', d: '앞뒤 공백을 지우고 글자 사이 여러 공백을 한 칸으로 줄이는 함수' },
      { t: 'CLEAN', d: '줄바꿈처럼 눈에 안 보이는 제어 문자를 지우는 함수' },
      { t: 'CHAR(10)', d: '셀 안 줄바꿈(Alt+Enter)을 나타내는 글자' },
      { t: 'SUBSTITUTE', d: '찾은 글자를 다른 글자로 바꾸는 함수 (빈칸으로 바꾸면 지우기)' }
    ]
  });

  /* ---------- 9. 순위 매기기 (RANK.EQ) ---------- */
  var RANK_ROWS = [['김민수', 88], ['이영희', 95], ['박지훈', 79], ['최유진', 95]];
  function rankDesc(arr, val) { var r = 1; for (var i = 0; i < arr.length; i++) if (arr[i] > val) r++; return r; }
  situations.push({
    id: 'rank', emoji: '🥇', label: '순위\n매기기', short: '순위 매기기',
    fields: [
      { key: 'valueCell', label: '순위를 매길 점수 칸', def: 'C2', kind: 'cell', hint: '순위를 매길 내 점수 칸 — 예: C2 (C열=점수, 2번째 줄)' },
      { key: 'range', label: '전체 점수 범위', def: 'C2:C10', kind: 'range', hint: '전체 점수 범위 — 예: C2:C10. 자동으로 $를 붙여 고정($C$2:$C$10)해 드립니다' }
    ],
    build: function (vals) {
      var warn = [];
      var vc = XL.cellStr(vals.valueCell);
      var anchor = XL.anchorOf(vals.range);
      var pr = XL.parseRange(vals.range);
      var vcp = XL.parseCell(vals.valueCell);
      var sp = XL.firstCellParts(vals.range);
      if (!sp) {
        warn.push('범위가 열 전체(C:C)로 되어 있습니다. 자동 등수 수식은 어디서부터 셀지 알아야 해서 C2부터 시작하는 것으로 계산했습니다. C2:C100처럼 시작 칸이 있는 범위를 넣어 주시기 바랍니다.');
        sp = { prefix: pr ? pr.prefix : '', col: pr ? pr.startCol : 'C', row: 2 };
      }
      var growPrefix = sp.prefix;
      var growStart = '$' + sp.col + '$' + sp.row;
      var vcol = vcp ? vcp.col : sp.col;
      var vrow = vcp ? vcp.row : sp.row;
      var growEnd = vcol + vrow;
      var formulas = [
        {
          label: '큰 점수부터 1등 (내림차순)',
          code: '=RANK.EQ(' + vc + ', ' + anchor + ')',
          explain: vc + ' 점수가 ' + anchor + ' 중에서 큰 순서로 몇 등인지 셉니다. (' + anchor + '처럼 $로 고정하면 수식을 아래로 채워도 범위가 안 밀립니다. RANK.EQ는 점수가 같으면 같은 등수로 표시합니다.)',
          args: [
            { k: vc, v: '순위를 매길 점수 칸' },
            { k: anchor, v: '전체 점수 범위 ($ 고정)' },
            { k: '생략(0)', v: '큰 값이 1등 (내림차순)' }
          ]
        },
        {
          label: '작은 점수부터 1등 (오름차순)',
          code: '=RANK.EQ(' + vc + ', ' + anchor + ', 1)',
          explain: '맨 뒤에 1을 붙이면 작은 값이 1등이 됩니다. (기록·시간처럼 작을수록 좋은 점수일 때 씁니다.)',
          args: [{ k: '1', v: '작은 값이 1등 (오름차순)' }]
        },
        {
          label: '동점이어도 등수 안 겹치게',
          code: '=RANK.EQ(' + vc + ', ' + anchor + ')+COUNTIF(' + growPrefix + growStart + ':' + growEnd + ', ' + vc + ')-1',
          explain: '같은 점수가 있으면 위에 있는 사람이 먼저 등수가 됩니다. (COUNTIF(' + growPrefix + growStart + ':' + growEnd + ', ' + vc + ')가 맨 위부터 지금 줄까지 같은 점수가 몇 번인지 세는 부분입니다. -1은 처음 사람이 원래 등수가 되게 보정한 것입니다.)',
          args: [
            { k: growStart + ':' + growEnd, v: '맨 위부터 지금 줄까지 (점점 넓어집니다)' },
            { k: vc, v: '지금 줄의 점수' },
            { k: '-1', v: '1부터 시작하게 보정' }
          ]
        }
      ];
      var scores = RANK_ROWS.map(function (r) { return r[1]; });
      var idx = 0;
      if (vcp && sp && vcp.row >= sp.row) idx = Math.min(vcp.row - sp.row, RANK_ROWS.length - 1);
      var seen = {};
      var afterRows = RANK_ROWS.map(function (r, i) {
        var sc = r[1];
        var rank = rankDesc(scores, sc);
        var key = String(sc);
        seen[key] = (seen[key] || 0) + 1;
        var uniq = rank + seen[key] - 1;
        var hi = i === idx ? 'ok' : '';
        return [c(String(rank), hi), c(String(uniq), hi)];
      });
      var example = {
        source: {
          cap: '내 시트 (C=점수) — 95점이 두 명입니다',
          cols: ['이름', 'C 점수'],
          rows: RANK_ROWS.map(function (r, i) { return [c(r[0]), c(String(r[1]), i === idx ? 'key' : '')]; })
        },
        before: { cap: 'Before · 점수만 있을 때', cols: ['C 점수'], rows: RANK_ROWS.map(function (r, i) { return [c(String(r[1]), i === idx ? 'key' : '')]; }) },
        after: { cap: 'After · 순위 결과', cols: ['RANK.EQ', '안 겹치게'], rows: afterRows },
        note: 'RANK.EQ는 95점 두 명을 모두 1등으로, 88점은 3등으로 표시합니다. 안 겹치게 수식은 위에서부터 1, 2, 3, 4로 줄을 세웁니다.'
      };
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals) {
      var sp = XL.firstCellParts(vals.range);
      var vcp = XL.parseCell(vals.valueCell);
      var scores = RANK_ROWS.map(function (r) { return r[1]; });
      var idx = 0;
      if (vcp && sp && vcp.row >= sp.row) idx = Math.min(vcp.row - sp.row, RANK_ROWS.length - 1);
      var sc = RANK_ROWS[idx][1];
      var rank = rankDesc(scores, sc);
      var seen = 0;
      for (var i = 0; i <= idx; i++) if (RANK_ROWS[i][1] === sc) seen++;
      return {
        sampleLabel: '점수 범위에 88 · 95 · 79 · 95점이 있고, ' + (vcp ? vcp.addr : 'C2') + ' 줄은 ' + sc + '점일 때',
        sample: sc + '점',
        rows: [
          { tag: 'RANK.EQ', out: rank + '등', desc: '동점(95점 2명)은 같은 등수' },
          { tag: '동점 안 겹치게', out: (rank + seen - 1) + '등', desc: '위 줄부터 차례대로' }
        ]
      };
    },
    tips: [
      'RANK.EQ는 같은 점수면 같은 등수로 표시합니다. (95, 95가 있으면 둘 다 1등, 다음 사람은 3등입니다.)',
      '범위는 꼭 $로 고정하시기 바랍니다. ($C$2:$C$10 — 안 그러면 아래로 채울 때 범위가 밀립니다. 이 도구는 자동으로 붙여 줍니다.)',
      '동점자에게 다른 등수를 주고 싶으면 세 번째 수식을 쓰시기 바랍니다. (위에 있는 사람이 더 높은 등수가 됩니다.)',
      'RANK도 똑같이 동작합니다. (RANK는 옛 함수라 새 버전에서는 RANK.EQ를 권합니다.)'
    ],
    terms: [
      { t: 'RANK.EQ', d: '범위 안에서 몇 등인지 구하는 함수. 동점은 같은 등수로 표시' },
      { t: '절대참조($)', d: '수식을 아래로 복사해도 범위가 밀리지 않게 고정하는 표시' },
      { t: 'COUNTIF', d: '범위에서 같은 값이 몇 개인지 세는 함수 (동점 줄 세우기에 사용)' },
      { t: '내림차순', d: '큰 값부터 1등으로 세는 순서' }
    ]
  });

  /* ---------- 10. 필수 실무 단축키 모음 ---------- */
  var SHORTCUT_GROUPS = [
    {
      title: '① 표·셀 빨리 고르기',
      items: [
        { keys: 'Ctrl + A', desc: '현재 표 전체 선택 (한 번 더 누르면 시트 전체)' },
        { keys: 'Ctrl + Shift + 방향키', desc: '표 끝까지 한 번에 선택' },
        { keys: 'Shift + Space', desc: '선택한 칸이 속한 행 전체 선택' },
        { keys: 'Ctrl + Space', desc: '선택한 칸이 속한 열 전체 선택' },
        { keys: 'Ctrl + T', desc: '우리 표를 "표(테이블)"로 만들기' }
      ]
    },
    {
      title: '② 행·열 넣기 / 지우기',
      items: [
        { keys: 'Ctrl + Shift + =', desc: '선택한 칸 위에 행·열 추가 (삽입)' },
        { keys: 'Ctrl + -', desc: '선택한 행·열 지우기' },
        { keys: 'Alt + H + O + I', desc: '열 너비 자동 맞춤 (글자에 맞게 넓히기)' },
        { keys: 'Ctrl + Shift + L', desc: '필터 켜기 / 끄기' }
      ]
    },
    {
      title: '③ 수식·참조 필수',
      items: [
        { keys: 'F4', desc: '절대참조 $ 켜기/끄기 (A1 → $A$1 → A$1 → $A1 순환)' },
        { keys: 'F2', desc: '셀 내용 고치기 (수식 칸에서 방향키로 이동)' },
        { keys: 'Alt + =', desc: '자동 합계 SUM 한 번에 넣기' },
        { keys: 'Ctrl + D', desc: '위 칸 내용을 아래로 복사 (채우기)' },
        { keys: 'Ctrl + R', desc: '왼쪽 칸 내용을 오른쪽으로 복사' },
        { keys: 'Ctrl + `', desc: '수식 한눈에 보기 (결과 대신 수식만 보기)' }
      ]
    },
    {
      title: '④ 날짜·줄바꿈·서식',
      items: [
        { keys: 'Ctrl + ;', desc: '오늘 날짜 넣기' },
        { keys: 'Ctrl + Shift + ;', desc: '지금 시각 넣기' },
        { keys: 'Alt + Enter', desc: '한 칸 안에서 줄바꿈' },
        { keys: 'Ctrl + 1', desc: '셀 서식 창 열기 (숫자·날짜·테두리 한 번에)' },
        { keys: 'Ctrl + E', desc: '빠른 채우기 (앞 칸 예시대로 나머지 자동 입력)' },
        { keys: 'Ctrl + H', desc: '찾기 / 바꾸기' }
      ]
    }
  ];
  situations.push({
    id: 'shortcuts', emoji: '⌨️', label: '필수 실무\n단축키 모음', short: '필수 실무 단축키',
    fields: [],
    outTitle: '필수 실무 단축키 모음',
    shortcutGroups: SHORTCUT_GROUPS,
    shortcutNotes: [
      '노트북은 F4 대신 Fn + F4를 눌러야 할 수 있습니다. (노트북 제조사마다 설정이 다릅니다.)',
      'Mac은 Ctrl 대신 ⌘(command)를 누르시기 바랍니다. (일부 단축키는 Option 키를 씁니다.)',
      '한글 입력 상태여도 Ctrl 조합 단축키는 그대로 동작합니다. (F4만 한/영 상태에 따라 다를 수 있으니 영문 상태에서 누르시기 바랍니다.)',
      'Ctrl + Shift + = 는 키보드에 따라 Ctrl + Shift + + 로 보입니다. 행·열을 고른 뒤 누르면 한 번에 추가됩니다.'
    ],
    f4Example: {
      before: '=VLOOKUP(A2, 시트2!A:C, 3, FALSE)',
      after: '=VLOOKUP($A$2, 시트2!A:C, 3, FALSE)'
    },
    build: function () {
      return { formulas: [], warn: [], shortcutGroups: SHORTCUT_GROUPS };
    },
    tips: [
      '노트북은 F4 대신 Fn + F4를 눌러야 할 수 있습니다. (노트북 제조사마다 설정이 다릅니다.)',
      'Mac은 Ctrl 대신 ⌘(command)를 누르시기 바랍니다. (일부는 Option 키를 씁니다.)',
      '수식 칸을 고치다가 F4를 누르면 커서가 있는 칸 주소에 $가 붙습니다. (A2 → $A$2 → A$2 → $A2 순서로 돌아갑니다.)',
      '자주 쓰는 단축키 5개만 먼저 외우시기 바랍니다. (F4, Alt+=, Ctrl+; , Alt+Enter, Ctrl+Shift+L)'
    ],
    terms: [
      { t: '절대참조($)', d: '수식을 아래로 복사해도 주소가 안 바뀌게 고정하는 표시 (F4)' },
      { t: '빠른 채우기(Ctrl+E)', d: '앞 칸에 예시를 적으면 나머지 줄을 패턴대로 자동 입력해 주는 기능' },
      { t: '자동 합계(Alt+=)', d: 'SUM 수식을 알아서 만들어 넣는 단축키' },
      { t: '필터(Ctrl+Shift+L)', d: '머리글에 화살표를 달아 원하는 값만 골라 보는 기능' }
    ]
  });

  /* ---------- 11. 글자 일부 바꾸기·지우기 (SUBSTITUTE) ---------- */
  situations.push({
    id: 'substitute', emoji: '🔁', label: '글자 일부\n바꾸기·지우기', short: '글자 일부 바꾸기·지우기',
    fields: [
      { key: 'cell', label: '글자가 적힌 칸', def: 'A2', kind: 'cell', hint: '글자가 적힌 칸 — 예: A2에 "010-1234-5678"' },
      { key: 'from', label: '바꿀 글자', def: '-', kind: 'text', hint: '찾을 글자 — 예: - (하이픈 지우기), 주식회사, .' },
      { key: 'to', label: '바꿔 넣을 글자', def: '', kind: 'text', hint: '바꿔 넣을 글자 — 비우면 지우기. 공백을 넣으려면 스페이스 한 칸' }
    ],
    build: function (vals) {
      var warn = [];
      var cl = XL.cellStr(vals.cell);
      var fromRaw = vals.from == null ? '' : String(vals.from);
      var toRaw = vals.to == null ? '' : String(vals.to);
      if (fromRaw === '') { fromRaw = '-'; warn.push('바꿀 글자가 비어 있어 예시 "-"로 계산했습니다.'); }
      var fq = XL.quoteText(fromRaw), tq = XL.quoteText(toRaw);
      var formulas = [{
        label: toRaw === '' ? '"' + fromRaw + '" 지우기' : '"' + fromRaw + '" → "' + toRaw + '" 바꾸기',
        code: '=SUBSTITUTE(' + cl + ', ' + fq + ', ' + tq + ')',
        explain: toRaw === ''
          ? cl + '에 있는 "' + fromRaw + '"를 빈칸으로 바꿉니다. 즉 지웁니다. (SUBSTITUTE는 "찾은 글자를 다른 글자로 바꾸기"입니다. 세 번째 칸을 빈칸 ""로 두면 지우기가 됩니다.)'
          : cl + '에 있는 "' + fromRaw + '"를 모두 "' + toRaw + '"로 바꿉니다. (SUBSTITUTE는 범위에서 찾은 글자를 다른 글자로 바꾸는 함수입니다. 찾은 곳을 전부 바꿉니다.)',
        args: [
          { k: cl, v: '바꿀 글자가 든 칸' },
          { k: fq, v: '찾을 글자' },
          { k: tq, v: toRaw === '' ? '빈칸 = 지우기' : '바꿔 넣을 글자' }
        ]
      }];
      if (toRaw === '' && fromRaw !== ' ') {
        formulas.push({
          label: '공백까지 한 번에 지우기',
          code: '=SUBSTITUTE(SUBSTITUTE(' + cl + ', ' + fq + ', ""), " ", "")',
          explain: '"' + fromRaw + '"도 지우고 공백도 지웁니다. (SUBSTITUTE를 두 번 겹쳐 쓴 것입니다. 안쪽부터 차례대로 바꿉니다.)',
          args: [{ k: 'SUBSTITUTE(안쪽)', v: '"' + fromRaw + '" 지우기' }, { k: 'SUBSTITUTE(바깥쪽)', v: '공백 지우기' }]
        });
      }
      var result = '010-1234-5678'.split(fromRaw).join(toRaw);
      var result2 = result.replace(/ /g, '');
      var example = {
        source: { cap: '내 시트 (A=전화번호)', cols: ['A 번호'], rows: [[c('010-1234-5678', 'key')]] },
        before: { cap: 'Before · 기호가 섞여 있을 때', cols: ['A'], rows: [[c('010-1234-5678', 'key')]] },
        after: { cap: 'After · 바꾼 결과', cols: ['결과'], rows: [[c(result || '(빈칸)', 'ok')]] },
        note: 'A2에 "010-1234-5678"이 들어 있을 때입니다. "바꿀 글자"와 "바꿔 넣을 글자"를 바꾸면 결과도 바로 바뀝니다.'
      };
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals) {
      var fromRaw = vals.from == null ? '' : String(vals.from);
      var toRaw = vals.to == null ? '' : String(vals.to);
      if (fromRaw === '') fromRaw = '-';
      var result = '010-1234-5678'.split(fromRaw).join(toRaw);
      return {
        sampleLabel: 'A2에 "010-1234-5678"이 들어 있을 때',
        sample: '010-1234-5678',
        rows: [{
          keys: ['from', 'to'],
          tag: '"' + fromRaw + '" ' + (toRaw === '' ? '지우기' : '→ "' + toRaw + '"'),
          out: result || '(빈칸)',
          desc: 'SUBSTITUTE 결과'
        }]
      };
    },
    tips: [
      'SUBSTITUTE는 대소문자를 구분합니다. (대소문자 상관없이 바꾸려면 UPPER·LOWER와 함께 쓰거나 REPLACE를 활용하시기 바랍니다.)',
      '지우려면 세 번째 칸을 비우면 됩니다. (SUBSTITUTE(A2, "-", "") → "-" 삭제)',
      'SUBSTITUTE는 찾은 곳을 전부 바꿉니다. (원하는 위치 한 곳만 바꾸려면 REPLACE를 쓰시기 바랍니다.)',
      '여러 글자를 한 번에 지우려면 SUBSTITUTE를 두 번 겹쳐 쓰시기 바랍니다.'
    ],
    terms: [
      { t: 'SUBSTITUTE', d: '찾은 글자를 다른 글자로 모두 바꾸는 함수' },
      { t: 'REPLACE', d: '몇 번째 글자부터 몇 개를 다른 글자로 바꾸는 함수' },
      { t: 'CHAR', d: '줄바꿈(10) 같은 특수한 글자를 나타내는 함수' },
      { t: '대소문자 구분', d: 'SUBSTITUTE는 대문자·소문자를 다른 글자로 봅니다' }
    ]
  });

  /* ---------- 12. 날짜·금액 표시 형식 바꾸기 (TEXT / ROUND) ---------- */
  situations.push({
    id: 'format', emoji: '🎨', label: '날짜·금액\n표시 형식 바꾸기', short: '날짜·금액 표시 형식',
    variants: [
      { id: 'date', name: '날짜 (TEXT)', desc: '연·월, 요일, 월·일만' },
      { id: 'money', name: '금액 (TEXT·ROUND)', desc: '천 단위 원, 만 원 단위' }
    ],
    fields: function (variant) {
      if (variant === 'money') {
        return [{ key: 'numCell', label: '금액(숫자)이 적힌 칸', def: 'B2', kind: 'cell', hint: '금액(숫자) 칸 — 예: B2에 1234567이 적혀 있을 때' }];
      }
      return [{ key: 'dateCell', label: '날짜가 적힌 칸', def: 'A2', kind: 'cell', hint: '날짜 칸 — 예: A2에 2026-12-18이 적혀 있을 때' }];
    },
    build: function (vals, variant) {
      var warn = [];
      var formulas = [];
      var example;
      if (variant === 'money') {
        var nc = XL.cellStr(vals.numCell);
        formulas.push({
          label: '천 단위 쉼표 + "원" (글자)',
          code: '=TEXT(' + nc + ', "#,##0")&"원"',
          explain: nc + '의 숫자를 "1,234,567원"처럼 보여 줍니다. ("#,##0"은 천 단위마다 쉼표를 넣는 표시 형식입니다. &로 글자 "원"을 뒤에 붙였습니다.)',
          args: [{ k: nc, v: '금액 칸' }, { k: '"#,##0"', v: '천 단위 쉼표' }, { k: '&"원"', v: '"원" 글자 붙이기' }]
        });
        formulas.push({
          label: '만원 단위로 반올림 (예: 123만 원)',
          code: '=ROUND(' + nc + '/10000, 0)&"만 원"',
          explain: '금액을 10,000으로 나눈 뒤 반올림해서 "123만 원"처럼 보여 줍니다. (ROUND = 반올림. 두 번째 숫자 0은 소수점 첫째 자리에서 반올림한다는 뜻입니다.)',
          args: [{ k: nc + '/10000', v: '만 원으로 바꾸려고 10000으로 나누기' }, { k: '0', v: '소수점 없이 반올림' }]
        });
        formulas.push({
          label: '소수 첫째 자리까지 (예: 123.5만 원)',
          code: '=TEXT(' + nc + '/10000, "0.0")&"만 원"',
          explain: '"123.5만 원"처럼 소수 첫째 자리까지 보여 줍니다. ("0.0"은 소수 첫째 자리까지 표시한다는 뜻입니다.)',
          args: [{ k: '"0.0"', v: '소수 첫째 자리까지' }]
        });
        formulas.push({
          label: '천 단위 반올림 (숫자 그대로)',
          code: '=ROUND(' + nc + ', -3)',
          explain: '1,234,567을 1,235,000처럼 천 단위로 반올림합니다. (두 번째 숫자가 -3이면 천의 자리에서 반올림합니다. 결과가 글자가 아니라 숫자라서 다시 계산에 쓸 수 있습니다.)',
          args: [{ k: '-3', v: '천의 자리에서 반올림' }]
        });
        var n = 1234567;
        var formatted = XL.fmtInt(n) + '원';
        var man = Math.round(n / 10000) + '만 원';
        var man1 = (n / 10000).toFixed(1) + '만 원';
        var rounded = XL.fmtInt(Math.round(n / 1000) * 1000);
        example = {
          source: { cap: '내 시트 (B=금액)', cols: ['B 금액'], rows: [[c('1234567', 'key')]] },
          before: { cap: 'Before · 숫자만 있을 때', cols: ['B'], rows: [[c('1234567', 'key')]] },
          after: {
            cap: 'After · 수식별 결과',
            cols: ['수식', '결과'],
            rows: [
              [c('#,##0 & "원"'), c(formatted, 'ok')],
              [c('ROUND(/10000, 0)'), c(man, 'ok')],
              [c('TEXT(/10000,"0.0")'), c(man1, 'ok')],
              [c('ROUND(,-3)'), c(rounded, 'ok')]
            ]
          },
          note: 'B2에 1234567이 들어 있을 때입니다. TEXT 결과는 글자라서 계산에 쓰면 안 됩니다. (계산에 쓸 값은 ROUND!)'
        };
      } else {
        var dc = XL.cellStr(vals.dateCell);
        formulas.push({
          label: '연·월만: 2026년 12월',
          code: '=TEXT(' + dc + ', "yyyy년 m월")',
          explain: dc + ' 날짜를 "2026년 12월"처럼 보여 줍니다. (TEXT = 숫자·날짜를 원하는 글자 모양으로 바꾸는 함수입니다. "yyyy"는 4자리 년, "m"은 월입니다.)',
          args: [{ k: dc, v: '날짜 칸' }, { k: '"yyyy년 m월"', v: '네 자리 년 + 월' }]
        });
        formulas.push({
          label: '요일까지: 2026-12-18 (금)',
          code: '=TEXT(' + dc + ', "yyyy-mm-dd (aaa)")',
          explain: '날짜 옆에 괄호로 요일을 붙여 줍니다. ("aaa"는 한글 요일 한 글자 — 일, 월, 화… 영문 엑셀이면 "ddd"입니다.)',
          args: [{ k: '"yyyy-mm-dd"', v: '2026-12-18 모양' }, { k: '"aaa"', v: '한글 요일 한 글자' }]
        });
        formulas.push({
          label: '요일만: 금',
          code: '=TEXT(' + dc + ', "aaa")',
          explain: '날짜에서 요일만 뽑습니다. (요일별로 개수를 셀 때 유용합니다.)',
          args: [{ k: '"aaa"', v: '한글 요일 한 글자' }]
        });
        formulas.push({
          label: '월·일만: 12월 18일',
          code: '=TEXT(' + dc + ', "m월 d일")',
          explain: '월과 일만 보여 줍니다. ("d"는 일입니다.)',
          args: [{ k: '"m월 d일"', v: '월 + 일' }]
        });
        var sampleD = new Date(2026, 11, 18);
        var gy = sampleD.getFullYear(), gm = sampleD.getMonth() + 1, gd = sampleD.getDate(), gw = KDOWN[sampleD.getDay()];
        var mm = String(gm).padStart(2, '0'), dd = String(gd).padStart(2, '0');
        example = {
          source: { cap: '내 시트 (A=날짜)', cols: ['A 날짜'], rows: [[c('2026-12-18', 'key')]] },
          before: { cap: 'Before · 날짜만 있을 때', cols: ['A'], rows: [[c('2026-12-18', 'key')]] },
          after: {
            cap: 'After · 수식별 결과',
            cols: ['수식', '결과'],
            rows: [
              [c('yyyy년 m월'), c(gy + '년 ' + gm + '월', 'ok')],
              [c('yyyy-mm-dd (aaa)'), c(gy + '-' + mm + '-' + dd + ' (' + gw + ')', 'ok')],
              [c('aaa'), c(gw, 'ok')],
              [c('m월 d일'), c(gm + '월 ' + gd + '일', 'ok')]
            ]
          },
          note: 'A2에 2026-12-18이 들어 있을 때입니다. 한글 엑셀 기준 표시 형식입니다.'
        };
      }
      return { formulas: formulas, warn: warn, example: example };
    },
    preview: function (vals, variant) {
      if (variant === 'money') {
        var n = 1234567;
        return {
          sampleLabel: 'B2에 1234567이 들어 있을 때',
          sample: '1234567',
          rows: [
            { tag: '천 단위 원', out: XL.fmtInt(n) + '원' },
            { tag: '만원 반올림', out: Math.round(n / 10000) + '만 원' },
            { tag: '소수 1자리', out: (n / 10000).toFixed(1) + '만 원' },
            { tag: '천 단위 반올림', out: XL.fmtInt(Math.round(n / 1000) * 1000) }
          ]
        };
      }
      var d = new Date(2026, 11, 18);
      var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate(), w = KDOWN[d.getDay()];
      var mm = String(m).padStart(2, '0'), dd = String(day).padStart(2, '0');
      return {
        sampleLabel: 'A2에 2026-12-18이 들어 있을 때',
        sample: '2026-12-18',
        rows: [
          { tag: '연·월', out: y + '년 ' + m + '월' },
          { tag: '요일까지', out: y + '-' + mm + '-' + dd + ' (' + w + ')' },
          { tag: '요일만', out: w },
          { tag: '월·일만', out: m + '월 ' + day + '일' }
        ]
      };
    },
    tips: [
      'TEXT 결과는 글자입니다. (다시 계산에 쓰면 안 됩니다. 계산에 쓸 값은 ROUND나 셀 서식으로 바꾸시기 바랍니다.)',
      '날짜 서식의 "aaa"는 한글 요일 한 글자입니다. (일, 월, 화… 영문 엑셀은 "ddd"입니다.)',
      '셀 서식(Ctrl+1)으로 바꾸면 화면에 보이는 모양만 바뀌고 원래 숫자는 그대로 남습니다.',
      '날짜 칸이 글자로 되어 있으면 TEXT가 이상하게 나올 수 있습니다. (셀 서식을 날짜로 바꿔 주시기 바랍니다.)'
    ],
    terms: [
      { t: 'TEXT', d: '숫자·날짜를 원하는 글자 모양(표시 형식)으로 바꾸는 함수' },
      { t: 'ROUND', d: '숫자를 원하는 자리에서 반올림하는 함수' },
      { t: '셀 서식(Ctrl+1)', d: '숫자는 그대로 두고 화면에 보이는 모양만 바꾸는 기능' },
      { t: '표시 형식', d: '"yyyy년 m월", "#,##0"처럼 보여 주는 모양을 정하는 약속' }
    ]
  });

  window.EXCEL_DATA = {
    situations: situations,
    xl: XL
  };
})();
