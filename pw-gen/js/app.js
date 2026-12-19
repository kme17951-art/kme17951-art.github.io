/* 🔐 뚫리지 않는 비밀번호 생성기·안전도 체크 — 번제로 (번거로움 ZERO)
 * 100% 브라우저 로컬 처리: 생성·검사한 비밀번호는 서버로 전송하지 않고 localStorage에도 저장하지 않습니다.
 * 난수: crypto.getRandomValues (편향 없는 균등 추출)
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var WORDS = (window.PWGEN_WORDS && window.PWGEN_WORDS.ko && window.PWGEN_WORDS.en)
    ? window.PWGEN_WORDS : { ko: ['사과', '기차', '바다'], en: ['apple', 'train', 'ocean'] };

  var SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/~';
  var SIMILAR = '0O1lI';           // 헷갈리는 글자: 0/O, 1/l/I
  var SETS = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digit: '0123456789',
    symbol: SYMBOLS
  };
  var PASSYMS = '!@#$%&*?';

  var GEN_HZ = 1e10;               // 초당 100억 회 시도 가정

  /* ---------------- 암호학적 난수 유틸 ---------------- */
  function randInt(max) {
    if (max <= 0) return 0;
    var c = window.crypto || window.msCrypto;
    if (!c || !c.getRandomValues) {
      // (모던 브라우저에서는 도달하지 않음) 안전하지 않음을 알리기 위한 흔적
      throw new Error('crypto.getRandomValues를 쓸 수 없습니다');
    }
    if (max <= 0x100000000) {
      var limit = Math.floor(0x100000000 / max) * max;
      var arr = new Uint32Array(1);
      var x;
      do { c.getRandomValues(arr); x = arr[0]; } while (x >= limit);
      return x % max;
    }
    var n = Math.floor(max / 0x100000000) + 1;
    var big = new Uint32Array(n);
    var total = 0, mult = 1;
    c.getRandomValues(big);
    for (var i = 0; i < n; i++) { total += big[i] * mult; mult *= 0x100000000; }
    return total % max;
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function pickSample(list, n) {
    var pool = list.slice();
    shuffle(pool);
    return pool.slice(0, n);
  }

  /* ---------------- 엔트로피 · 등급 ---------------- */
  var GRADE_LABEL = ['매우 위험', '약함', '보통', '강함', '매우 강함'];
  var GRADE_SUB = ['금방 뚫립니다', '아직 약합니다', '무난하지만 부족', '충분히 강합니다', '사실상 뚫리지 않음'];
  var GRADE_NOTE = [
    '이대로는 금방 뚫립니다. 12자 이상 새 비밀번호를 만드시기 바랍니다.',
    '약합니다. 길이를 늘리고 대/소문자·숫자·특수문자를 섞어 주시기 바랍니다.',
    '보통입니다. 12자 이상으로 늘리고 글자 종류를 섞으면 더 안전합니다.',
    '강합니다! 사이트마다 새로 만들어 쓰면 충분히 안전합니다.',
    '매우 강합니다! 무차별 대입으로는 사실상 뚫리지 않습니다.'
  ];

  function gradeFromEntropy(e) {
    if (e < 28) return 0;
    if (e < 45) return 1;
    if (e < 65) return 2;
    if (e < 85) return 3;
    return 4;
  }

  function log10CrackSeconds(eff) {
    // 평균적으로 절반(2^(eff-1)) 시도 후 발견된다고 가정, 초당 1e10회
    return (eff - 1) * Math.log10(2) - Math.log10(GEN_HZ);
  }

  function fmtNum(v) {
    var r;
    if (v >= 100) r = Math.round(v);
    else if (v >= 10) r = Math.round(v * 10) / 10;
    else r = Math.round(v * 100) / 100;
    return r.toLocaleString('ko-KR');
  }

  function crackTimeText(eff) {
    if (eff <= 0) return '즉시 (0초)';
    var L = log10CrackSeconds(eff);
    var sec = Math.pow(10, L);
    if (L < 0) return '1초 미만 (즉시!)';
    if (sec < 60) return '약 ' + Math.round(sec) + '초';
    if (sec < 3600) return '약 ' + fmtNum(sec / 60) + '분';
    if (sec < 86400) return '약 ' + fmtNum(sec / 3600) + '시간';
    var day = 86400;
    if (sec < day * 30) return '약 ' + fmtNum(sec / day) + '일';
    var yr = day * 365;
    if (sec < yr) return '약 ' + fmtNum(sec / (day * 30)) + '개월';
    if (sec < yr * 1e4) return '약 ' + fmtNum(sec / yr) + '년';
    if (sec < yr * 1e8) return '약 ' + fmtNum(sec / (yr * 1e4)) + '만 년';
    if (sec < yr * 1e12) return '약 ' + fmtNum(sec / (yr * 1e8)) + '억 년';
    if (sec < yr * 1e16) return '약 ' + fmtNum(sec / (yr * 1e12)) + '조 년';
    return '사실상 뚫리지 않음 (1경 년 이상)';
  }

  function combosText(eff) {
    if (eff <= 0) return '—';
    var l10 = eff * Math.log10(2);
    if (l10 < 6) return Math.round(Math.pow(2, eff)).toLocaleString('ko-KR') + '가지';
    var exp = Math.floor(l10);
    var mant = Math.pow(10, l10 - exp);
    return '약 ' + mant.toFixed(1) + ' × 10^' + exp + '가지';
  }

  /* ---------------- 비밀번호 분석(안전도 체크) ---------------- */
  var COMMON_EXACT = (function () {
    var list = ('123456 password 12345678 qwerty 123456789 12345 1234 111111 1234567 dragon 123123 baseball abc123 ' +
      'football monkey letmein shadow master 666666 qwertyuiop 123321 mustang 1234567890 michael 654321 superman ' +
      '1qaz2wsx 7777777 121212 000000 qazwsx 123qwe killer trustno1 jordan jennifer zxcvbnm asdfgh hunter buster ' +
      'soccer harley batman andrew tigger sunshine iloveyou 2000 charlie robert thomas hockey ranger daniel ' +
      'starwars 112233 george computer michelle jessica pepper 1111 zxcvbn 555555 11111111 131313 freedom 777777 ' +
      'pass maggie 159753 aaaaaa ginger princess joshua cheese amanda summer love ashley 696969 nicole chelsea ' +
      'biteme matthew access yankees 987654321 dallas austin thunder taylor matrix william corvette hello martin ' +
      'heather secret merlin diamond 1234qwer gfhjkm hammer silver 222222 88888888 anthony justin test bailey ' +
      'q1w2e3r4t5 patrick internet scooter orange 11111 golfer cookie richard samantha bigdog guitar jackson ' +
      'whatever mickey chicken sparky snoopy maverick phoenix camaro sexy peanut morgan welcome falcon cowboy ' +
      'ferrari samsung andrea smokey steelers joseph mercedes dakota arsenal eagles melissa boomer booboo spider ' +
      'nascar monster tigers yellow xxxxxx 123123123 gateway marina diablo bulldog qwer1234 qwerty123 1q2w3e4r ' +
      '1q2w3e 1q2w3e4r5t admin administrator root pass1234 password1 password123 abcdef abcd1234 aaa111 123abc ' +
      '0000 123456a wow1234 01012345678 rkddmlals 비밀번호 비번 사랑해 대한민국 홍길동 김철수 이영희 축구 야구 ' +
      '서울 한국 집주소 010 12345678910 password! qwerty1234 asdf1234 asdfasdf qweqwe qweqwe123').split(' ');
    var s = {};
    for (var i = 0; i < list.length; i++) s[list[i]] = true;
    return s;
  })();

  var COMMON_PARTS = ['password', 'passwd', 'admin', 'welcome', 'letmein', 'iloveyou', 'monkey', 'dragon',
    'sunshine', 'princess', 'football', 'baseball', 'master', 'shadow', 'superman', 'batman', 'trustno1',
    'qwerty', 'secret', 'computer', 'internet', 'hello', 'love', 'test', 'guest', 'login', 'user', 'root',
    '사랑', '비밀', '안녕', '축구', '야구', '서울', '대한민국', '홍길동', '김철수', '이영희', '선생님', '학교', '회사'];

  var KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  var SEQ_DIGITS = /(?:012|123|234|345|456|567|678|789|987|876|765|654|543|432|321|210)/;
  var SEQ_LETTERS = /(?:abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz|cba|dcb|edc|fed|gfe|hgf|ihg|jih|kji|lkj|mlk|nml|onm|pon|qpo|rqp|srq|tsr|uts|vut|wvu|xwv|yxw|zyx)/i;

  function hasKeyboardRun(low) {
    for (var r = 0; r < KEY_ROWS.length; r++) {
      var row = KEY_ROWS[r];
      var rev = row.split('').reverse().join('');
      for (var i = 0; i + 4 <= row.length; i++) {
        if (low.indexOf(row.substr(i, 4)) !== -1) return true;
        if (low.indexOf(rev.substr(i, 4)) !== -1) return true;
      }
    }
    return false;
  }

  function hasRepeatedBlock(pw) {
    for (var size = 2; size <= 4; size++) {
      for (var i = 0; i + size * 2 <= pw.length; i++) {
        var block = pw.substr(i, size);
        // 같은 글자만 반복되는 경우는 따로 처리
        var same = true;
        for (var k = 1; k < block.length; k++) if (block[k] !== block[0]) { same = false; break; }
        if (same) continue;
        if (pw.substr(i + size, size) === block) return true;
      }
    }
    return false;
  }

  // 단어 목록 조합(패스프레이즈)으로 보이면 단어 수 기준으로 엔트로피를 낮춰 잡는다.
  var KO_SET = (function () { var o = {}; for (var i = 0; i < WORDS.ko.length; i++) o[WORDS.ko[i]] = true; return o; })();
  var EN_SET = (function () { var o = {}; for (var i = 0; i < WORDS.en.length; i++) o[WORDS.en[i]] = true; return o; })();
  function wordlistEstimate(pw) {
    var tokens = pw.split(/[-_.\s]+/).filter(function (t) { return t.length > 0; });
    if (tokens.length < 3) return null;
    var matched = 0, extraBits = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      var low = t.toLowerCase();
      if (KO_SET[t] || EN_SET[low]) { matched++; continue; }
      if (/^\d{1,6}$/.test(t)) extraBits += t.length * Math.log2(10);
      else if (/^[!-\/:-@\[-`{-~]+$/.test(t)) extraBits += t.length * Math.log2(33);
      else extraBits += t.length * 2.5;
    }
    if (matched < 3) return null;
    if (matched / tokens.length < 0.6) return null;
    var per = Math.log2(Math.max(WORDS.ko.length, WORDS.en.length));
    return { bits: matched * per + extraBits, words: matched };
  }

  function analyze(pw) {
    var chars = Array.from(pw);
    var len = chars.length;
    var hasLower = /[a-z]/.test(pw);
    var hasUpper = /[A-Z]/.test(pw);
    var hasDigit = /[0-9]/.test(pw);
    var hasSymbol = /[!-\/:-@\[-`{-~]/.test(pw);
    var hasSpace = /\s/.test(pw);
    var hasOther = /[^\x00-\x7F]/.test(pw);     // 한글 등 유니코드
    var pool = 0, typeCount = 0, typeNames = [];
    if (hasLower) { pool += 26; typeCount++; typeNames.push('소문자'); }
    if (hasUpper) { pool += 26; typeCount++; typeNames.push('대문자'); }
    if (hasDigit) { pool += 10; typeCount++; typeNames.push('숫자'); }
    if (hasSymbol) { pool += 33; typeCount++; typeNames.push('기호'); }
    if (hasOther) { pool += 1000; typeCount++; typeNames.push('한글·유니코드'); }
    if (hasSpace) { pool += 1; }

    var base = (pool > 0 && len > 0) ? len * Math.log2(pool) : 0;
    var low = pw.toLowerCase();
    var warnings = [];
    var penalty = 0;
    var capped = false;

    var exactCommon = len > 0 && COMMON_EXACT[low] === true;
    if (exactCommon) {
      capped = true;
      warnings.push({ lv: 'bad', ico: '🚨', text: '자주 쓰이는(유출된) 비밀번호 목록에 있습니다 — 반드시 다른 비밀번호로 바꾸시기 바랍니다' });
    }

    if (len > 0) {
      if (len < 8) warnings.push({ lv: 'bad', ico: '⚠️', text: '길이가 ' + len + '자 — 8자 미만은 너무 짧습니다 (12자 이상 권장)' });
      else if (len < 12) warnings.push({ lv: 'warn', ico: '⚠️', text: '길이가 ' + len + '자 — 12자 이상이면 훨씬 안전합니다' });

      if (typeCount === 1 && !exactCommon) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: (typeNames[0] || '한 종류') + '만 씁니다 — 대문자·소문자·숫자·특수문자를 섞어 주시기 바랍니다' });
      }

      if (!exactCommon) {
        for (var p = 0; p < COMMON_PARTS.length; p++) {
          if (low.indexOf(COMMON_PARTS[p]) !== -1) {
            warnings.push({ lv: 'warn', ico: '⚠️', text: '흔한 단어 "' + COMMON_PARTS[p] + '"가 들어 있습니다 — 해커가 먼저 시도하는 단어입니다' });
            penalty += 10;
            break;
          }
        }
      }

      var seqHit = SEQ_DIGITS.test(pw) || SEQ_LETTERS.test(pw);
      if (seqHit) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '연속된 숫자·문자(예: 1234, abcd)가 들어 있습니다' });
        penalty += 10;
      }

      if (hasKeyboardRun(low)) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '키보드 배열(qwerty, asdfgh 등)이 그대로 보입니다' });
        penalty += 10;
      }

      if (/(.)\1{2,}/u.test(pw)) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '같은 글자가 3번 이상 반복됩니다 (예: aaa, 111)' });
        penalty += 6;
      }

      if (hasRepeatedBlock(pw)) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '되풀이되는 패턴(예: abcabc, 1212)이 있습니다' });
        penalty += 8;
      }

      var dateHit = /(?:19|20)\d{2}[-._\s]?(?:0[1-9]|1[0-2])[-._\s]?(?:0[1-9]|[12]\d|3[01])/.test(pw);
      var yearHit = /(?:19|20)\d{2}/.test(pw);
      var phoneHit = /01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/.test(pw);
      if (dateHit) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '생일·날짜(8자리) 패턴이 보입니다 — 생년월일은 가장 먼저 시도됩니다' });
        penalty += 12;
      } else if (yearHit) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '연도(예: 1990, 2026)가 들어 있습니다' });
        penalty += 8;
      }
      if (phoneHit) {
        warnings.push({ lv: 'warn', ico: '⚠️', text: '휴대폰 번호 패턴이 보입니다 — 이름·전화번호는 바로 추측됩니다' });
        penalty += 12;
      }

      // 고유 글자가 지나치게 적으면(반복 위주) 추가 감점
      var uniq = {};
      var uniqN = 0;
      for (var u = 0; u < len; u++) { if (!uniq[chars[u]]) { uniq[chars[u]] = true; uniqN++; } }
      if (len >= 8 && uniqN / len < 0.5 && !exactCommon) {
        penalty += 8;
      }

      if (warnings.length === 0 || !warnings.some(function (w) { return w.lv === 'bad' || w.lv === 'warn'; })) {
        // no-op — 아래에서 good 메시지 추가
      }
    }

    var eff;
    if (len === 0) eff = 0;
    else if (exactCommon) eff = 4;
    else {
      eff = Math.max(4, base - penalty);
      var pp = wordlistEstimate(pw);
      if (pp && pp.bits < eff) {
        eff = Math.max(4, pp.bits);
        warnings.push({ lv: 'info', ico: '💬', text: '단어 ' + pp.words + '개를 이어 붙인 문장형(패스프레이즈)으로 추정 — 단어 4개 이상 + 숫자·기호를 권합니다' });
      }
    }

    if (len > 0) {
      var hasBadOrWarn = warnings.some(function (w) { return w.lv === 'bad' || w.lv === 'warn'; });
      if (len >= 12 && !hasBadOrWarn) warnings.push({ lv: 'good', ico: '✅', text: '12자 이상으로 충분한 길이입니다' });
      if (typeCount >= 3) warnings.push({ lv: 'good', ico: '✅', text: typeNames.join('·') + ' — ' + typeCount + '종류의 글자를 섞었습니다' });
      if (!hasBadOrWarn) warnings.push({ lv: 'good', ico: '✅', text: '흔한 비밀번호·연속 숫자·반복·생일 패턴이 보이지 않습니다' });
      if (eff >= 85) warnings.push({ lv: 'good', ico: '🛡️', text: '무차별 대입으로는 사실상 뚫리지 않는 수준입니다' });
    }
    var grade = len === 0 ? -1 : gradeFromEntropy(eff);
    var points = len === 0 ? 0 : Math.min(100, Math.max(0, Math.round(eff)));

    return {
      len: len, typeCount: typeCount, typeNames: typeNames, pool: pool,
      base: base, eff: eff, grade: grade, points: points,
      warnings: warnings, exactCommon: exactCommon
    };
  }

  /* ---------------- 토스트 ---------------- */
  var toastTimer = null;
  function showToast(msg) {
    var t = $('toast');
    $('toast-msg').textContent = msg;
    $('toast-undo').hidden = true;
    t.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2800);
  }

  /* ---------------- 생성기 ---------------- */
  var gen = {
    mode: 'random',
    length: 16,
    sets: { upper: true, lower: true, digit: true, symbol: true },
    exclude: false,
    count: 4,
    lang: 'ko',
    sep: '-',
    num: true,
    sym: true,
    cap: false,
    current: '',
    currentIsKo: false,
    entropy: 0,
    comboLabel: ''
  };

  function setString(srcSet, exclude) {
    var out = '';
    for (var i = 0; i < srcSet.length; i++) {
      var ch = srcSet.charAt(i);
      if (exclude && SIMILAR.indexOf(ch) !== -1) continue;
      out += ch;
    }
    return out;
  }

  function randomPassword() {
    var sets = [];
    var keys = ['upper', 'lower', 'digit', 'symbol'];
    for (var i = 0; i < keys.length; i++) {
      if (gen.sets[keys[i]]) {
        var s = setString(SETS[keys[i]], gen.exclude);
        if (s.length) sets.push(s);
      }
    }
    if (!sets.length) sets.push(setString(SETS.lower, gen.exclude));
    var pool = sets.join('');
    var length = Math.max(gen.length, sets.length);
    var chars = [];
    // 선택한 글자 종류를 각각 최소 1개씩 보장
    for (var k = 0; k < sets.length; k++) chars.push(sets[k].charAt(randInt(sets[k].length)));
    for (var j = chars.length; j < length; j++) chars.push(pool.charAt(randInt(pool.length)));
    shuffle(chars);

    var entropy = length * Math.log2(pool.length);
    var enabledNames = [];
    if (gen.sets.upper) enabledNames.push('대문자');
    if (gen.sets.lower) enabledNames.push('소문자');
    if (gen.sets.digit) enabledNames.push('숫자');
    if (gen.sets.symbol) enabledNames.push('기호');
    return {
      value: chars.join(''),
      entropy: entropy,
      comboLabel: length + '자 · ' + enabledNames.join('/') + (gen.exclude ? ' · 헷갈리는 글자 제외' : ''),
      isKo: false
    };
  }

  function pad3(n) { return (n < 100 ? (n < 10 ? '00' : '0') : '') + n; }

  function passphrase() {
    var list = WORDS[gen.lang] || WORDS.ko;
    var n = Math.max(3, Math.min(gen.count, list.length));
    var words = pickSample(list, n).map(function (w) {
      if (gen.lang === 'en' && gen.cap) return w.charAt(0).toUpperCase() + w.slice(1);
      return w;
    });
    var value = words.join(gen.sep);
    var tail = '';
    if (gen.num) tail += pad3(100 + randInt(900));
    if (gen.sym) tail += PASSYMS.charAt(randInt(PASSYMS.length));
    if (tail) value += gen.sep + tail;

    var bits = n * Math.log2(list.length);
    if (gen.num) bits += Math.log2(900);
    if (gen.sym) bits += Math.log2(PASSYMS.length);
    var sepName = gen.sep === '-' ? '하이픈' : gen.sep === '_' ? '밑줄' : gen.sep === '.' ? '마침표' : '띄어쓰기';
    var comboLabel = n + '단어 · ' + (gen.lang === 'ko' ? '한국어' : '영문') + ' · ' + sepName +
      (gen.num ? ' + 숫자' : '') + (gen.sym ? ' + 기호' : '');
    return { value: value, entropy: bits, comboLabel: comboLabel, isKo: gen.lang === 'ko' };
  }

  function renderGenSummary(entropy, comboLabel) {
    var grade = gradeFromEntropy(entropy);
    var gEl = $('gen-grade');
    gEl.textContent = GRADE_LABEL[grade];
    gEl.className = 's-val g' + grade;
    $('gen-grade-sub').textContent = GRADE_SUB[grade];
    $('gen-entropy').textContent = Math.round(entropy) + '비트';
    $('gen-crack').textContent = crackTimeText(entropy);
    $('gen-combo').textContent = comboLabel;
  }

  function generate() {
    var out;
    try {
      out = gen.mode === 'pass' ? passphrase() : randomPassword();
    } catch (e) {
      $('pw-value').textContent = '이 브라우저에서는 암호학적 난수(crypto.getRandomValues)를 쓸 수 없습니다';
      showToast('이 브라우저에서는 안전한 난수를 만들 수 없습니다');
      return;
    }
    gen.current = out.value;
    gen.currentIsKo = out.isKo;
    gen.entropy = out.entropy;
    gen.comboLabel = out.comboLabel;

    var val = $('pw-value');
    val.textContent = out.value;
    val.classList.toggle('is-ko', out.isKo);
    val.setAttribute('aria-label', '생성된 비밀번호 ' + out.value + ' — 누르면 다시 만들기');
    renderGenSummary(out.entropy, out.comboLabel);
  }

  /* ---------------- 생성기 UI 동기화 ---------------- */
  function syncGenUI() {
    var isPass = gen.mode === 'pass';
    $('opt-random').hidden = isPass;
    $('opt-pass').hidden = !isPass;
    $('pw-out-label').textContent = isPass ? '방금 만든 문장형 패스프레이즈' : '방금 만든 비밀번호';
    $('pw-out-note').textContent = '누르면 다시 만들기 · 자동 저장 안 됨';

    var modes = document.querySelectorAll('.seg[data-mode]');
    for (var i = 0; i < modes.length; i++) {
      var on = modes[i].getAttribute('data-mode') === gen.mode;
      modes[i].classList.toggle('is-on', on);
      modes[i].setAttribute('aria-checked', on ? 'true' : 'false');
      modes[i].setAttribute('tabindex', on ? '0' : '-1');
    }

    var chks = ['upper', 'lower', 'digit', 'symbol'];
    for (var c = 0; c < chks.length; c++) {
      var key = chks[c];
      var box = $('chk-' + key);
      if (box) {
        box.checked = !!gen.sets[key];
        var lab = box.closest ? box.closest('.chk') : box.parentNode;
        if (lab && lab.classList) lab.classList.toggle('is-on', !!gen.sets[key]);
      }
    }
    $('chk-exclude').checked = gen.exclude;
    $('chk-exclude').closest('.switch').classList.toggle('is-on', gen.exclude);

    $('len-range').value = String(gen.length);
    $('len-val').textContent = gen.length + '자';

    var chips = document.querySelectorAll('.chip[data-count]');
    for (var j = 0; j < chips.length; j++) {
      var onC = Number(chips[j].getAttribute('data-count')) === gen.count;
      chips[j].classList.toggle('is-on', onC);
      chips[j].setAttribute('aria-pressed', onC ? 'true' : 'false');
    }
    var langs = document.querySelectorAll('.seg[data-lang]');
    for (var l = 0; l < langs.length; l++) {
      var onL = langs[l].getAttribute('data-lang') === gen.lang;
      langs[l].classList.toggle('is-on', onL);
      langs[l].setAttribute('aria-checked', onL ? 'true' : 'false');
      langs[l].setAttribute('tabindex', onL ? '0' : '-1');
    }
    var seps = document.querySelectorAll('.chip[data-sep]');
    for (var s = 0; s < seps.length; s++) {
      var onS = seps[s].getAttribute('data-sep') === gen.sep;
      seps[s].classList.toggle('is-on', onS);
      seps[s].setAttribute('aria-pressed', onS ? 'true' : 'false');
    }
    var pnum = $('pp-num'), psym = $('pp-sym'), pcap = $('pp-cap');
    pnum.checked = gen.num; pnum.closest('.chk').classList.toggle('is-on', gen.num);
    psym.checked = gen.sym; psym.closest('.chk').classList.toggle('is-on', gen.sym);
    pcap.checked = gen.cap; pcap.closest('.chk').classList.toggle('is-on', gen.cap);
  }

  /* ---------------- 복사 ---------------- */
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

  function copyGenerated() {
    if (!gen.current) { showToast('먼저 비밀번호를 만들어 주시기 바랍니다'); return; }
    var payload = gen.current;
    var done = function () { showToast('복사했습니다 ✓ 붙여넣은 뒤 클립보드도 비워 주시기 바랍니다'); };
    var fail = function () {
      if (fallbackCopy(payload)) done();
      else showToast('복사가 막혔습니다. 비밀번호를 길게 눌러 직접 복사하시기 바랍니다');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(done, fail);
    } else { fail(); }
  }

  /* ---------------- 안전도 체크 렌더 ---------------- */
  function renderCheck() {
    var pw = $('check-input').value;
    var gauge = $('gauge');
    var warnList = $('warn-list');
    if (!pw) {
      gauge.setAttribute('data-grade', '-1');
      $('grade-label').textContent = '비밀번호를 입력하시기 바랍니다';
      $('grade-score').innerHTML = '<b>0</b>점 / 100';
      $('gauge-note').textContent = '입력하는 즉시 예상 해킹 시간·패턴 경고·안전도 점수가 나타납니다.';
      $('chk-time').textContent = '—';
      $('chk-time').classList.remove('is-short');
      $('chk-len').textContent = '0자';
      $('chk-types').textContent = '—';
      $('chk-entropy').textContent = '—';
      $('chk-combos').textContent = '—';
      warnList.innerHTML = '';
      return;
    }

    var r = analyze(pw);
    gauge.setAttribute('data-grade', String(r.grade));
    $('grade-label').textContent = GRADE_LABEL[r.grade];
    $('grade-score').innerHTML = '<b>' + r.points + '</b>점 / 100';
    $('gauge-note').textContent = GRADE_NOTE[r.grade];

    var crack = crackTimeText(r.eff);
    var timeEl = $('chk-time');
    timeEl.textContent = crack;
    timeEl.classList.toggle('is-short', r.eff < 45);

    $('chk-len').textContent = r.len + '자';
    $('chk-types').textContent = r.typeNames.length ? r.typeNames.join('·') : '공백만';
    $('chk-entropy').textContent = Math.round(r.eff) + '비트';
    $('chk-combos').textContent = combosText(r.eff);

    warnList.innerHTML = '';
    for (var i = 0; i < r.warnings.length; i++) {
      var w = r.warnings[i];
      var div = document.createElement('div');
      div.className = 'warn-item ' + w.lv;
      var ico = document.createElement('span');
      ico.className = 'wi-ico';
      ico.setAttribute('aria-hidden', 'true');
      ico.textContent = w.ico;
      var txt = document.createElement('span');
      txt.textContent = w.text;
      div.appendChild(ico);
      div.appendChild(txt);
      warnList.appendChild(div);
    }
  }

  /* ---------------- 탭 전환 ---------------- */
  var tabs = [$('tab-gen'), $('tab-check')];
  var panels = [$('panel-gen'), $('panel-check')];
  function selectTab(idx) {
    for (var i = 0; i < tabs.length; i++) {
      var on = i === idx;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].setAttribute('tabindex', on ? '0' : '-1');
      panels[i].hidden = !on;
    }
  }
  tabs[0].addEventListener('click', function () { selectTab(0); });
  tabs[1].addEventListener('click', function () { selectTab(1); });
  for (var ti = 0; ti < tabs.length; ti++) {
    (function (idx) {
      tabs[idx].addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        var next = (idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        selectTab(next);
        tabs[next].focus();
      });
    })(ti);
  }

  /* ---------------- 생성기 이벤트 ---------------- */
  var modeBtns = document.querySelectorAll('.seg[data-mode]');
  for (var mi = 0; mi < modeBtns.length; mi++) {
    modeBtns[mi].addEventListener('click', function () {
      gen.mode = this.getAttribute('data-mode') === 'pass' ? 'pass' : 'random';
      syncGenUI();
      generate();
    });
  }

  var lenRange = $('len-range');
  lenRange.addEventListener('input', function () {
    var v = parseInt(this.value, 10);
    gen.length = isNaN(v) ? 16 : Math.max(8, Math.min(32, v));
    $('len-val').textContent = gen.length + '자';
    generate();
  });

  ['upper', 'lower', 'digit', 'symbol'].forEach(function (key) {
    var box = $('chk-' + key);
    box.addEventListener('change', function () {
      if (!this.checked) {
        var any = false;
        ['upper', 'lower', 'digit', 'symbol'].forEach(function (k2) { if (k2 !== key && gen.sets[k2]) any = true; });
        if (!any) {
          this.checked = true;
          showToast('글자 종류는 최소 1개는 선택해야 합니다');
          return;
        }
      }
      gen.sets[key] = this.checked;
      this.closest('.chk').classList.toggle('is-on', this.checked);
      generate();
    });
  });

  $('chk-exclude').addEventListener('change', function () {
    gen.exclude = this.checked;
    this.closest('.switch').classList.toggle('is-on', this.checked);
    generate();
  });

  var countChips = document.querySelectorAll('.chip[data-count]');
  for (var ci = 0; ci < countChips.length; ci++) {
    countChips[ci].addEventListener('click', function () {
      gen.count = Number(this.getAttribute('data-count')) || 4;
      syncGenUI();
      generate();
    });
  }
  var langSegs = document.querySelectorAll('.seg[data-lang]');
  for (var li = 0; li < langSegs.length; li++) {
    langSegs[li].addEventListener('click', function () {
      gen.lang = this.getAttribute('data-lang') === 'en' ? 'en' : 'ko';
      syncGenUI();
      generate();
    });
  }
  var sepChips = document.querySelectorAll('.chip[data-sep]');
  for (var si = 0; si < sepChips.length; si++) {
    sepChips[si].addEventListener('click', function () {
      gen.sep = this.getAttribute('data-sep');
      syncGenUI();
      generate();
    });
  }
  $('pp-num').addEventListener('change', function () {
    gen.num = this.checked; this.closest('.chk').classList.toggle('is-on', this.checked); generate();
  });
  $('pp-sym').addEventListener('change', function () {
    gen.sym = this.checked; this.closest('.chk').classList.toggle('is-on', this.checked); generate();
  });
  $('pp-cap').addEventListener('change', function () {
    gen.cap = this.checked; this.closest('.chk').classList.toggle('is-on', this.checked); generate();
  });

  $('btn-regen').addEventListener('click', generate);
  $('btn-copy').addEventListener('click', copyGenerated);
  $('pw-value').addEventListener('click', generate);
  $('pw-value').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); generate(); }
  });

  /* ---------------- 체크 이벤트 ---------------- */
  var checkInput = $('check-input');
  checkInput.addEventListener('input', renderCheck);
  $('btn-show').addEventListener('click', function () {
    var show = checkInput.type === 'password';
    checkInput.type = show ? 'text' : 'password';
    this.setAttribute('aria-pressed', show ? 'true' : 'false');
    this.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기');
    this.textContent = show ? '🙈' : '👁️';
  });
  $('btn-check-clear').addEventListener('click', function () {
    checkInput.value = '';
    renderCheck();
    checkInput.focus();
    showToast('입력한 비밀번호를 지웠습니다');
  });
  $('btn-go-gen').addEventListener('click', function () {
    selectTab(0);
    $('btn-regen').focus();
  });

  // 창을 닫거나 다른 곳으로 이동하면 검사 입력값을 즉시 비웁니다.
  window.addEventListener('pagehide', function () { checkInput.value = ''; });
  window.addEventListener('beforeunload', function () { checkInput.value = ''; });

  /* ---------------- 시작 ---------------- */
  syncGenUI();
  generate();
  renderCheck();
})();
