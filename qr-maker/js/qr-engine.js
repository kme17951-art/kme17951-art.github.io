/*!
 * 번제로 QR 엔진 — 순수 자바스크립트 QR 코드 인코더 (ISO/IEC 18004)
 * · 바이트 모드(UTF-8), 버전 1~40 자동 선택, 오류 정정 L/M/Q/H, 마스크 자동 최적화
 * · 외부 라이브러리·네트워크 요청 없음. QR에 담을 값은 브라우저 안에서만 처리됩니다.
 */
(function (root) {
  'use strict';

  // [버전-1][오류정정 0=L, 1=M, 2=Q, 3=H] = [블록당 EC 바이트, 블록1 수, 블록1 데이터, 블록2 수, 블록2 데이터]
  var ECC_TABLE = [
  [[7,1,19,0,0],[10,1,16,0,0],[13,1,13,0,0],[17,1,9,0,0]],
  [[10,1,34,0,0],[16,1,28,0,0],[22,1,22,0,0],[28,1,16,0,0]],
  [[15,1,55,0,0],[26,1,44,0,0],[18,2,17,0,0],[22,2,13,0,0]],
  [[20,1,80,0,0],[18,2,32,0,0],[26,2,24,0,0],[16,4,9,0,0]],
  [[26,1,108,0,0],[24,2,43,0,0],[18,2,15,2,16],[22,2,11,2,12]],
  [[18,2,68,0,0],[16,4,27,0,0],[24,4,19,0,0],[28,4,15,0,0]],
  [[20,2,78,0,0],[18,4,31,0,0],[18,2,14,4,15],[26,4,13,1,14]],
  [[24,2,97,0,0],[22,2,38,2,39],[22,4,18,2,19],[26,4,14,2,15]],
  [[30,2,116,0,0],[22,3,36,2,37],[20,4,16,4,17],[24,4,12,4,13]],
  [[18,2,68,2,69],[26,4,43,1,44],[24,6,19,2,20],[28,6,15,2,16]],
  [[20,4,81,0,0],[30,1,50,4,51],[28,4,22,4,23],[24,3,12,8,13]],
  [[24,2,92,2,93],[22,6,36,2,37],[26,4,20,6,21],[28,7,14,4,15]],
  [[26,4,107,0,0],[22,8,37,1,38],[24,8,20,4,21],[22,12,11,4,12]],
  [[30,3,115,1,116],[24,4,40,5,41],[20,11,16,5,17],[24,11,12,5,13]],
  [[22,5,87,1,88],[24,5,41,5,42],[30,5,24,7,25],[24,11,12,7,13]],
  [[24,5,98,1,99],[28,7,45,3,46],[24,15,19,2,20],[30,3,15,13,16]],
  [[28,1,107,5,108],[28,10,46,1,47],[28,1,22,15,23],[28,2,14,17,15]],
  [[30,5,120,1,121],[26,9,43,4,44],[28,17,22,1,23],[28,2,14,19,15]],
  [[28,3,113,4,114],[26,3,44,11,45],[26,17,21,4,22],[26,9,13,16,14]],
  [[28,3,107,5,108],[26,3,41,13,42],[30,15,24,5,25],[28,15,15,10,16]],
  [[28,4,116,4,117],[26,17,42,0,0],[28,17,22,6,23],[30,19,16,6,17]],
  [[28,2,111,7,112],[28,17,46,0,0],[30,7,24,16,25],[24,34,13,0,0]],
  [[30,4,121,5,122],[28,4,47,14,48],[30,11,24,14,25],[30,16,15,14,16]],
  [[30,6,117,4,118],[28,6,45,14,46],[30,11,24,16,25],[30,30,16,2,17]],
  [[26,8,106,4,107],[28,8,47,13,48],[30,7,24,22,25],[30,22,15,13,16]],
  [[28,10,114,2,115],[28,19,46,4,47],[28,28,22,6,23],[30,33,16,4,17]],
  [[30,8,122,4,123],[28,22,45,3,46],[30,8,23,26,24],[30,12,15,28,16]],
  [[30,3,117,10,118],[28,3,45,23,46],[30,4,24,31,25],[30,11,15,31,16]],
  [[30,7,116,7,117],[28,21,45,7,46],[30,1,23,37,24],[30,19,15,26,16]],
  [[30,5,115,10,116],[28,19,47,10,48],[30,15,24,25,25],[30,23,15,25,16]],
  [[30,13,115,3,116],[28,2,46,29,47],[30,42,24,1,25],[30,23,15,28,16]],
  [[30,17,115,0,0],[28,10,46,23,47],[30,10,24,35,25],[30,19,15,35,16]],
  [[30,17,115,1,116],[28,14,46,21,47],[30,29,24,19,25],[30,11,15,46,16]],
  [[30,13,115,6,116],[28,14,46,23,47],[30,44,24,7,25],[30,59,16,1,17]],
  [[30,12,121,7,122],[28,12,47,26,48],[30,39,24,14,25],[30,22,15,41,16]],
  [[30,6,121,14,122],[28,6,47,34,48],[30,46,24,10,25],[30,2,15,64,16]],
  [[30,17,122,4,123],[28,29,46,14,47],[30,49,24,10,25],[30,24,15,46,16]],
  [[30,4,122,18,123],[28,13,46,32,47],[30,48,24,14,25],[30,42,15,32,16]],
  [[30,20,117,4,118],[28,40,47,7,48],[30,43,24,22,25],[30,10,15,67,16]],
  [[30,19,118,6,119],[28,18,47,31,48],[30,34,24,34,25],[30,20,15,61,16]]
];

  // 정렬 패턴 좌표 (버전 2~40)
  var ALIGN_POS = [
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
  [6, 28, 50, 72, 94],
  [6, 26, 50, 74, 98],
  [6, 30, 54, 78, 102],
  [6, 28, 54, 80, 106],
  [6, 32, 58, 84, 110],
  [6, 30, 58, 86, 114],
  [6, 34, 62, 90, 118],
  [6, 26, 50, 74, 98, 122],
  [6, 30, 54, 78, 102, 126],
  [6, 26, 52, 78, 104, 130],
  [6, 30, 56, 82, 108, 134],
  [6, 34, 60, 86, 112, 138],
  [6, 30, 58, 86, 114, 142],
  [6, 34, 62, 90, 118, 146],
  [6, 30, 54, 78, 102, 126, 150],
  [6, 24, 50, 76, 102, 128, 154],
  [6, 28, 54, 80, 106, 132, 158],
  [6, 32, 58, 84, 110, 136, 162],
  [6, 26, 54, 82, 110, 138, 166],
  [6, 30, 58, 86, 114, 142, 170]
];

  var ECL_INDEX = { L: 0, M: 1, Q: 2, H: 3 };
  var ECL_FORMAT = [1, 0, 3, 2]; // L=01, M=00, Q=11, H=10
  var PENALTY_N1 = 3, PENALTY_N2 = 3, PENALTY_N3 = 40, PENALTY_N4 = 10;

  function numRawDataModules(ver) {
    var result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function numDataCodewords(ver, eclIdx) {
    var t = ECC_TABLE[ver - 1][eclIdx];
    var numBlocks = t[1] + t[3];
    return Math.floor(numRawDataModules(ver) / 8) - t[0] * numBlocks;
  }

  function utf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    // 아주 오래된 브라우저용 폴백
    var out = [], s = unescape(encodeURIComponent(text));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return new Uint8Array(out);
  }

  function maxBytesForVersion(ver, eclIdx) {
    var lenBits = ver <= 9 ? 8 : 16;
    var bits = numDataCodewords(ver, eclIdx) * 8 - 4 - lenBits;
    return Math.max(0, Math.floor(bits / 8));
  }

  function maxBytes(eclName) {
    var eclIdx = ECL_INDEX[eclName];
    return maxBytesForVersion(40, eclIdx);
  }

  // ---------- GF(256) Reed-Solomon ----------
  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xFF;
  }

  function rsDivisor(degree) {
    var result = new Uint8Array(degree);
    result[degree - 1] = 1;
    var root = 1;
    for (var i = 0; i < degree; i++) {
      for (var j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return result;
  }

  function rsRemainder(data, divisor) {
    var result = new Uint8Array(divisor.length);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ result[0];
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (var j = 0; j < result.length; j++) result[j] ^= gfMul(divisor[j], factor);
    }
    return result;
  }

  function addEccAndInterleave(data, ver, eclIdx) {
    var t = ECC_TABLE[ver - 1][eclIdx];
    var blockEccLen = t[0];
    var numBlocks = t[1] + t[3];
    var rawCodewords = Math.floor(numRawDataModules(ver) / 8);
    var numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    var shortBlockLen = Math.floor(rawCodewords / numBlocks);
    var divisor = rsDivisor(blockEccLen);
    var datBlocks = [], eccBlocks = [], k = 0;
    for (var i = 0; i < numBlocks; i++) {
      var datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      var dat = data.slice(k, k + datLen);
      k += datLen;
      datBlocks.push(dat);
      eccBlocks.push(rsRemainder(dat, divisor));
    }
    var result = [];
    var maxDataLen = shortBlockLen - blockEccLen + 1;
    for (var c = 0; c < maxDataLen; c++) {
      for (var b = 0; b < numBlocks; b++) {
        if (c < datBlocks[b].length) result.push(datBlocks[b][c]);
      }
    }
    for (var e = 0; e < blockEccLen; e++) {
      for (var b2 = 0; b2 < numBlocks; b2++) result.push(eccBlocks[b2][e]);
    }
    return new Uint8Array(result);
  }

  // ---------- 데이터 코드워드 ----------
  function makeDataCodewords(bytes, ver, eclIdx) {
    var bits = [];
    function put(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    put(0x4, 4); // 바이트 모드
    put(bytes.length, ver <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) put(bytes[i], 8);
    var capacityBits = numDataCodewords(ver, eclIdx) * 8;
    // 종단자 (최대 4비트 0)
    for (var t = 0; t < Math.min(4, capacityBits - bits.length); t++) bits.push(0);
    // 바이트 경계 맞춤
    while (bits.length % 8 !== 0) bits.push(0);
    var out = [];
    for (var p = 0; p < bits.length; p += 8) {
      var val = 0;
      for (var q = 0; q < 8; q++) val = (val << 1) | bits[p + q];
      out.push(val);
    }
    // 패딩 바이트 0xEC, 0x11 반복
    var pad = [0xEC, 0x11];
    for (var r = 0; out.length < capacityBits / 8; r++) out.push(pad[r % 2]);
    return new Uint8Array(out);
  }

  // ---------- 행렬 생성 ----------
  function buildMatrix(ver, eclIdx, dataCodewords, maskChoice) {
    var size = ver * 4 + 17;
    var modules = new Uint8Array(size * size);
    var isFunc = new Uint8Array(size * size);

    function setFunc(x, y, dark) {
      modules[y * size + x] = dark ? 1 : 0;
      isFunc[y * size + x] = 1;
    }
    function getBit(x, i) { return ((x >>> i) & 1) !== 0; }

    function drawFinderPattern(x, y) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          var xx = x + dx, yy = y + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            setFunc(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    }
    function drawAlignmentPattern(x, y) {
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          setFunc(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    function drawFormatBits(mask) {
      var dataBits = (ECL_FORMAT[eclIdx] << 3) | mask;
      var rem = dataBits;
      for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((dataBits << 10) | rem) ^ 0x5412;
      for (var a = 0; a <= 5; a++) setFunc(8, a, getBit(bits, a));
      setFunc(8, 7, getBit(bits, 6));
      setFunc(8, 8, getBit(bits, 7));
      setFunc(7, 8, getBit(bits, 8));
      for (var b = 9; b < 15; b++) setFunc(14 - b, 8, getBit(bits, b));
      for (var c = 0; c < 8; c++) setFunc(size - 1 - c, 8, getBit(bits, c));
      for (var d = 8; d < 15; d++) setFunc(8, size - 15 + d, getBit(bits, d));
      setFunc(8, size - 8, true);
    }
    function drawVersion() {
      if (ver < 7) return;
      var rem = ver;
      for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var bits = (ver << 12) | rem;
      for (var j = 0; j < 18; j++) {
        var bit = getBit(bits, j);
        var a = size - 11 + (j % 3), b = Math.floor(j / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // 기능 패턴
    for (var i = 0; i < size; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }
    drawFinderPattern(3, 3);
    drawFinderPattern(size - 4, 3);
    drawFinderPattern(3, size - 4);
    var align = ver >= 2 ? ALIGN_POS[ver - 2] : [];
    var na = align.length;
    for (var ai = 0; ai < na; ai++) {
      for (var aj = 0; aj < na; aj++) {
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === na - 1) || (ai === na - 1 && aj === 0)) continue;
        drawAlignmentPattern(align[ai], align[aj]);
      }
    }
    drawFormatBits(0);
    drawVersion();

    // 데이터 비트 배치 (오른쪽 아래에서 지그재그)
    var bitIdx = 0;
    var totalBits = dataCodewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          var upward = ((right + 1) & 2) === 0;
          var y = upward ? size - 1 - vert : vert;
          var idx = y * size + x;
          if (!isFunc[idx] && bitIdx < totalBits) {
            modules[idx] = (dataCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
        }
      }
    }

    function applyMask(mask) {
      for (var yy = 0; yy < size; yy++) {
        for (var xx = 0; xx < size; xx++) {
          var idx2 = yy * size + xx;
          if (isFunc[idx2]) continue;
          var invert;
          switch (mask) {
            case 0: invert = (xx + yy) % 2 === 0; break;
            case 1: invert = yy % 2 === 0; break;
            case 2: invert = xx % 3 === 0; break;
            case 3: invert = (xx + yy) % 3 === 0; break;
            case 4: invert = (Math.floor(xx / 3) + Math.floor(yy / 2)) % 2 === 0; break;
            case 5: invert = ((xx * yy) % 2 + (xx * yy) % 3) === 0; break;
            case 6: invert = (((xx * yy) % 2 + (xx * yy) % 3) % 2) === 0; break;
            case 7: invert = (((xx + yy) % 2 + (xx * yy) % 3) % 2) === 0; break;
          }
          if (invert) modules[idx2] ^= 1;
        }
      }
    }

    function finderPenaltyAddHistory(runLen, hist) {
      if (hist[0] === 0) runLen += size;
      for (var k = hist.length - 1; k >= 1; k--) hist[k] = hist[k - 1];
      hist[0] = runLen;
    }
    function finderPenaltyCountPatterns(hist) {
      var n = hist[1];
      var core = n > 0 && hist[2] === n && hist[3] === n * 3 && hist[4] === n && hist[5] === n;
      return (core && hist[0] >= n * 4 && hist[6] >= n ? 1 : 0) +
             (core && hist[6] >= n * 4 && hist[0] >= n ? 1 : 0);
    }
    function finderPenaltyTerminateAndCount(runColor, runLen, hist) {
      if (runColor) {
        finderPenaltyAddHistory(runLen, hist);
        runLen = 0;
      }
      runLen += size;
      finderPenaltyAddHistory(runLen, hist);
      return finderPenaltyCountPatterns(hist);
    }
    function penaltyScore() {
      var result = 0;
      var y, x, runColor, runLen, hist;
      // 행
      for (y = 0; y < size; y++) {
        runColor = 0; runLen = 0; hist = [0, 0, 0, 0, 0, 0, 0];
        for (x = 0; x < size; x++) {
          var m = modules[y * size + x];
          if (m === runColor) {
            runLen++;
            if (runLen === 5) result += PENALTY_N1;
            else if (runLen > 5) result++;
          } else {
            finderPenaltyAddHistory(runLen, hist);
            if (!runColor) result += finderPenaltyCountPatterns(hist) * PENALTY_N3;
            runColor = m;
            runLen = 1;
          }
        }
        result += finderPenaltyTerminateAndCount(runColor, runLen, hist) * PENALTY_N3;
      }
      // 열
      for (x = 0; x < size; x++) {
        runColor = 0; runLen = 0; hist = [0, 0, 0, 0, 0, 0, 0];
        for (y = 0; y < size; y++) {
          var m2 = modules[y * size + x];
          if (m2 === runColor) {
            runLen++;
            if (runLen === 5) result += PENALTY_N1;
            else if (runLen > 5) result++;
          } else {
            finderPenaltyAddHistory(runLen, hist);
            if (!runColor) result += finderPenaltyCountPatterns(hist) * PENALTY_N3;
            runColor = m2;
            runLen = 1;
          }
        }
        result += finderPenaltyTerminateAndCount(runColor, runLen, hist) * PENALTY_N3;
      }
      // 2x2 같은 색 블록
      for (y = 0; y < size - 1; y++) {
        for (x = 0; x < size - 1; x++) {
          var c0 = modules[y * size + x];
          if (c0 === modules[y * size + x + 1] && c0 === modules[(y + 1) * size + x] && c0 === modules[(y + 1) * size + x + 1]) {
            result += PENALTY_N2;
          }
        }
      }
      // 어두운/밝은 비율
      var dark = 0;
      for (var k = 0; k < modules.length; k++) dark += modules[k];
      var total = size * size;
      var ratio = Math.floor(Math.abs(dark * 20 - total * 10) / total);
      result += ratio * PENALTY_N4;
      return result;
    }

    var mask;
    if (maskChoice === undefined || maskChoice === null) {
      var bestMask = 0, minPenalty = Infinity;
      for (var mk = 0; mk < 8; mk++) {
        applyMask(mk);
        drawFormatBits(mk);
        var score = penaltyScore();
        if (score < minPenalty) { minPenalty = score; bestMask = mk; }
        applyMask(mk); // 되돌리기
      }
      mask = bestMask;
    } else {
      mask = maskChoice;
    }
    applyMask(mask);
    drawFormatBits(mask);

    var rows = [];
    for (var ry = 0; ry < size; ry++) rows.push(modules.slice(ry * size, ry * size + size));
    return { size: size, version: ver, eclIdx: eclIdx, mask: mask, modules: rows };
  }

  /**
   * text: QR에 담을 문자열(UTF-8), ecl: 'L'|'M'|'Q'|'H', opts: { mask: 0~7 (선택) }
   * 반환: { size, version, ecl, mask, modules(y행→Uint8Array), get(x,y) }
   * 용량 초과 시 Error(code='TOO_LONG', maxBytes, maxVersionBytes) 던짐.
   */
  function encode(text, eclName, opts) {
    eclName = (eclName || 'M').toUpperCase();
    if (!(eclName in ECL_INDEX)) throw new Error('Unknown ECC level: ' + eclName);
    var eclIdx = ECL_INDEX[eclName];
    var bytes = utf8Bytes(String(text));
    var ver = -1;
    for (var v = 1; v <= 40; v++) {
      if (4 + (v <= 9 ? 8 : 16) + bytes.length * 8 <= numDataCodewords(v, eclIdx) * 8) { ver = v; break; }
    }
    if (ver < 0) {
      var err = new Error('QR 내용이 너무 길어요');
      err.code = 'TOO_LONG';
      err.maxBytes = maxBytes(eclName);
      throw err;
    }
    var dataCw = makeDataCodewords(bytes, ver, eclIdx);
    var allCw = addEccAndInterleave(dataCw, ver, eclIdx);
    var m = buildMatrix(ver, eclIdx, allCw, opts && typeof opts.mask === 'number' ? opts.mask : null);
    m.ecl = eclName;
    m.byteLength = bytes.length;
    m.get = function (x, y) { return m.modules[y][x] === 1; };
    return m;
  }

  var api = { encode: encode, maxBytes: maxBytes, ECL_INDEX: ECL_INDEX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QREngine = api;
})(typeof window !== 'undefined' ? window : this);
