/* ==========================================================================
   🍼 아기 예방접종·영유아 건강검진 일정 계산기 — 일정 데이터 · 날짜 계산 (번제로)
   - 근거: 질병관리청 표준예방접종일정표(2026) · 「예방접종의 실시기준 및 방법」
           (질병관리청고시 제2026-1호) · 국민건강보험공단 영유아 건강검진 안내
           · 「건강검진 실시기준」 별표 3 (보건복지부고시)
   - 계산 규칙
     · 생후 N개월이 되는 날 = 출생일에서 N개월 뒤 같은 날짜 (그 달에 같은 날짜가 없으면 그 달 말일)
     · 기간의 끝 = (M+1)개월이 되는 날의 전날  ← "생후 4~6개월"은 7개월이 되기 전날까지
     · 1차 검진(생후 14~35일)은 출생일을 1일째로 세어 출생일+13일 ~ 출생일+34일
   - 100% 브라우저 안에서만 계산합니다 (서버 전송 없음)
   ========================================================================== */
(function (root) {
  'use strict';

  /* ---------------------------- 날짜 도우미 ---------------------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fromISO(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) return null;
    return d;
  }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  /* 민법 제160조: 그 달에 같은 날짜가 없으면 그 달 말일 (공단 검진일자 조회와 같은 방식) */
  function addMonths(d, n) {
    var y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
    var target = new Date(y, m + n, 1);
    var last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, last));
    return target;
  }
  function diffDays(from, to) {
    var a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
    var b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
    return Math.round((b - a) / 86400000);
  }
  /* 오늘(한국 시간 기준) — 기기 시간대와 상관없이 KST 날짜로 계산 */
  function todayKST() {
    var now = new Date();
    try {
      var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
      var d = fromISO(p);
      if (d) return d;
    } catch (e) {}
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  function offsetDate(birth, off) {
    var d = new Date(birth.getFullYear(), birth.getMonth(), birth.getDate());
    if (off.mo) d = addMonths(d, off.mo);
    if (off.d) d = addDays(d, off.d);
    return d;
  }

  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDate(d) { return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }
  function fmtDateW(d) { return fmtDate(d) + '(' + WEEK[d.getDay()] + ')'; }
  function fmtDot(d) { return d.getMonth() + 1 + '/' + d.getDate(); }

  /* ---------------------------- 접종 묶음 ---------------------------- */
  var GROUPS = [
    { id: 'g0', name: '출생 ~ 생후 1개월', sub: '신생아기 · 병원에서 첫 백신' },
    { id: 'g1', name: '생후 2 ~ 6개월', sub: '기초접종 집중 구간 · 거의 매달 병원' },
    { id: 'g2', name: '생후 12 ~ 23개월', sub: '돌 무렵 추가접종 + 첫 검진의 달' },
    { id: 'g3', name: '생후 24 ~ 35개월', sub: '일본뇌염 3차(사백신)' },
    { id: 'g4', name: '만 4 ~ 6세', sub: '취학 전 추가접종 3종' },
    { id: 'g5', name: '만 6세 · 만 11~12세', sub: '초등 입학 전 · 청소년 접종' }
  ];

  /* ---------------------------- 예방접종 일정 (2026 기준) ----------------------------
     start/end: 출생일 기준 오프셋. {d:일수} 또는 {mo:개월}
     timing: 표준예방접종일정표에 적힌 시기 그대로
     note: 부모가 궁금해하는 실제 조건
  -------------------------------------------------------------------------------- */
  var VACCINES = [
    /* ===== g0 : 출생 ~ 1개월 ===== */
    { id: 'hepb1', group: 'g0', name: 'B형간염(HepB)', dose: '1차', timing: '출생 시 (가능하면 12시간 이내)',
      start: { d: 0 }, end: { d: 27 },
      note: '태어나서 병원에서 가장 먼저 맞는 백신입니다. 산모가 B형간염 보유자라면 면역글로불린을 함께 맞습니다.' },
    { id: 'bcg', group: 'g0', name: '결핵(BCG, 피내용)', dose: '1회', timing: '출생 직후 ~ 생후 4주 이내',
      start: { d: 0 }, end: { d: 27 },
      note: '피내용 BCG만 무료입니다(경피용은 본인 부담). 생후 3개월이 넘으면 결핵검사(TST) 결과가 음성일 때 무료 지원됩니다.' },
    { id: 'hepb2', group: 'g0', name: 'B형간염(HepB)', dose: '2차', timing: '생후 1개월',
      start: { mo: 1 }, end: { mo: 2, d: -1 },
      note: '1차를 맞은 지 1개월 뒤입니다. 1차를 늦게 맞았다면 1차 접종일 기준 1개월 뒤에 맞힙니다.' },

    /* ===== g1 : 2 ~ 6개월 ===== */
    { id: 'dtap1', group: 'g1', name: 'DTaP (디프테리아·파상풍·백일해)', dose: '1차', timing: '생후 2개월',
      start: { mo: 2 }, end: { mo: 3, d: -1 },
      note: 'DTaP·IPV·Hib·폐렴구균을 한 번에 맞는 혼합백신(4가·5가·6가)으로 접종할 수 있습니다. 병원에 보유 백신이 다릅니다.' },
    { id: 'ipv1', group: 'g1', name: '폴리오(IPV)', dose: '1차', timing: '생후 2개월',
      start: { mo: 2 }, end: { mo: 3, d: -1 },
      note: '주사형 폴리오입니다. 3차는 생후 6~18개월 사이에 맞아도 됩니다.' },
    { id: 'hib1', group: 'g1', name: 'b형헤모필루스인플루엔자(Hib)', dose: '1차', timing: '생후 2개월',
      start: { mo: 2 }, end: { mo: 3, d: -1 },
      note: '뇌수막염·폐렴을 일으키는 Hib 균을 막습니다. 생후 59개월까지 무료 지원입니다.' },
    { id: 'pcv1', group: 'g1', name: '폐렴구균(PCV)', dose: '1차', timing: '생후 2개월',
      start: { mo: 2 }, end: { mo: 3, d: -1 },
      note: '폐렴·뇌수막염·중이염의 원인인 폐렴구균을 막습니다. 2026년에는 PCV15·PCV20도 지원 백신입니다.' },
    { id: 'rota1', group: 'g1', name: '로타바이러스(RV)', dose: '1차', timing: '생후 2개월 (늦어도 생후 14주 6일까지)',
      start: { mo: 2 }, end: { d: 104 }, hard: '생후 14주 6일(출생일+104일)까지 맞아야 합니다. 이 날을 넘기면 1차를 시작할 수 없습니다.',
      note: '먹이는 백신입니다. 2023년 3월부터 국가예방접종으로 무료입니다.' },
    { id: 'dtap2', group: 'g1', name: 'DTaP', dose: '2차', timing: '생후 4개월',
      start: { mo: 4 }, end: { mo: 5, d: -1 }, note: '1차와 8주(2개월) 간격을 지킵니다.' },
    { id: 'ipv2', group: 'g1', name: '폴리오(IPV)', dose: '2차', timing: '생후 4개월',
      start: { mo: 4 }, end: { mo: 5, d: -1 }, note: '1차와 8주 간격입니다.' },
    { id: 'hib2', group: 'g1', name: 'Hib', dose: '2차', timing: '생후 4개월',
      start: { mo: 4 }, end: { mo: 5, d: -1 }, note: '1차와 8주 간격입니다.' },
    { id: 'pcv2', group: 'g1', name: '폐렴구균(PCV)', dose: '2차', timing: '생후 4개월',
      start: { mo: 4 }, end: { mo: 5, d: -1 }, note: '1차와 8주 간격입니다.' },
    { id: 'rota2', group: 'g1', name: '로타바이러스(RV)', dose: '2차', timing: '생후 4개월 (늦어도 생후 8개월 0일까지)',
      start: { mo: 4 }, end: { mo: 8, d: -1 }, hard: '2~3차는 생후 8개월 0일까지 맞아야 합니다.',
      note: 'RV1은 2회, RV5는 3회로 접종을 마칩니다. 위에서 백신 종류를 고르면 횟수가 맞춰집니다.' },
    { id: 'dtap3', group: 'g1', name: 'DTaP', dose: '3차', timing: '생후 6개월',
      start: { mo: 6 }, end: { mo: 7, d: -1 }, note: '기초접종 3차까지 마치면 15~18개월 4차가 남습니다.' },
    { id: 'ipv3', group: 'g1', name: '폴리오(IPV)', dose: '3차', timing: '생후 6개월 (6~18개월 사이 가능)',
      start: { mo: 6 }, end: { mo: 19, d: -1 }, note: '6개월에 맞으면 4차(만 4~6세)까지 남습니다.' },
    { id: 'hib3', group: 'g1', name: 'Hib', dose: '3차', timing: '생후 6개월',
      start: { mo: 6 }, end: { mo: 7, d: -1 }, note: '3차 뒤 12~15개월에 4차를 맞습니다.' },
    { id: 'pcv3', group: 'g1', name: '폐렴구균(PCV)', dose: '3차', timing: '생후 6개월',
      start: { mo: 6 }, end: { mo: 7, d: -1 }, note: '3차 뒤 12~15개월에 4차를 맞습니다.' },
    { id: 'rota3', group: 'g1', name: '로타바이러스(RV)', dose: '3차', timing: '생후 6개월 (RV5만 3회)',
      start: { mo: 6 }, end: { mo: 8, d: -1 }, rv: 'rv5', hard: '2~3차는 생후 8개월 0일까지 맞아야 합니다.',
      note: 'RV1(로타릭스)은 2회로 끝나서 3차가 없습니다.' },
    { id: 'hepb3', group: 'g1', name: 'B형간염(HepB)', dose: '3차', timing: '생후 6개월',
      start: { mo: 6 }, end: { mo: 7, d: -1 }, note: '1차를 출생 시 맞았다면 생후 6개월이 3차입니다.' },
    { id: 'flu', group: 'g1', name: '인플루엔자(독감)', dose: '매년', timing: '생후 6개월부터 매년 (2026-27절기 6개월~14세 무료)',
      start: { mo: 6 }, end: { mo: 156, d: -1 }, annual: true,
      note: '생후 6개월~9세 미만에서 처음 맞거나 1회만 맞았다면 4주 간격 2회, 그 뒤로는 매년 1회입니다. 2026-27절기는 9월 21일부터 시작했습니다.' },

    /* ===== g2 : 12 ~ 23개월 ===== */
    { id: 'hib4', group: 'g2', name: 'Hib', dose: '4차', timing: '생후 12~15개월',
      start: { mo: 12 }, end: { mo: 16, d: -1 }, note: '기초 3차를 마친 아이가 대상입니다.' },
    { id: 'pcv4', group: 'g2', name: '폐렴구균(PCV)', dose: '4차', timing: '생후 12~15개월',
      start: { mo: 12 }, end: { mo: 16, d: -1 }, note: '고위험군은 24~59개월에 추가접종을 더 합니다.' },
    { id: 'mmr1', group: 'g2', name: 'MMR (홍역·유행성이하선염·풍진)', dose: '1차', timing: '생후 12~15개월',
      start: { mo: 12 }, end: { mo: 16, d: -1 }, note: '돌 지나서 맞는 첫 MMR입니다. 4~6세에 2차를 맞습니다.' },
    { id: 'var1', group: 'g2', name: '수두(VAR)', dose: '1회', timing: '생후 12~15개월',
      start: { mo: 12 }, end: { mo: 16, d: -1 }, note: '수두는 한 번만 맞으면 됩니다(13세 이상은 2회).' },
    { id: 'hepa1', group: 'g2', name: 'A형간염(HepA)', dose: '1차', timing: '생후 12~23개월',
      start: { mo: 12 }, end: { mo: 24, d: -1 }, note: '2014년 1월 1일 이후 출생아는 무료 지원 대상입니다.' },
    { id: 'hepa2', group: 'g2', name: 'A형간염(HepA)', dose: '2차', timing: '1차 접종 6개월 후 (6~12개월 간격)',
      start: { mo: 18 }, end: { mo: 24, d: -1 }, relative: '1차 접종일부터 6개월 뒤',
      note: '1차를 늦게 맞았다면 1차 접종일에서 6개월(최소 6개월) 뒤에 맞힙니다. 12개월을 넘기지 않는 게 좋습니다.' },
    { id: 'ijev1', group: 'g2', name: '일본뇌염 불활성화 백신(IJEV)', dose: '1차', timing: '생후 12~23개월',
      start: { mo: 12 }, end: { mo: 24, d: -1 }, je: 'ijev',
      note: '모기가 옮기는 일본뇌염을 막습니다. 사백신은 1·2차를 1개월 간격으로 맞고, 총 5회입니다.' },
    { id: 'ijev2', group: 'g2', name: '일본뇌염 불활성화 백신(IJEV)', dose: '2차', timing: '1차 접종 1개월 후 (생후 13~23개월)',
      start: { mo: 13 }, end: { mo: 24, d: -1 }, je: 'ijev', relative: '1차 접종일부터 1개월 뒤',
      note: '최소 4주 간격을 지킵니다. 1차를 늦게 맞았다면 1차 접종일에서 1개월 뒤입니다.' },
    { id: 'ljev1', group: 'g2', name: '일본뇌염 약독화 생백신(LJEV)', dose: '1차', timing: '생후 12~23개월',
      start: { mo: 12 }, end: { mo: 24, d: -1 }, je: 'ljev',
      note: '생백신은 1차 뒤 12개월 후 2차, 총 2회입니다. 사백신과 섞어 맞히는 교차접종은 권장하지 않습니다.' },
    { id: 'dtap4', group: 'g2', name: 'DTaP', dose: '4차', timing: '생후 15~18개월',
      start: { mo: 15 }, end: { mo: 19, d: -1 }, note: '3차 뒤 6개월 이상 지나서 맞습니다.' },

    /* ===== g3 : 24 ~ 35개월 ===== */
    { id: 'ijev3', group: 'g3', name: '일본뇌염 불활성화 백신(IJEV)', dose: '3차', timing: '생후 24~35개월 (2차 접종 11개월 후)',
      start: { mo: 24 }, end: { mo: 36, d: -1 }, je: 'ijev', note: '2차 접종일부터 11개월(최소 6개월) 뒤입니다.' },
    { id: 'ljev2', group: 'g3', name: '일본뇌염 약독화 생백신(LJEV)', dose: '2차', timing: '1차 접종 12개월 후 (생후 24~35개월)',
      start: { mo: 24 }, end: { mo: 36, d: -1 }, je: 'ljev', relative: '1차 접종일부터 12개월 뒤',
      note: '생백신은 이 2차로 접종이 끝납니다.' },

    /* ===== g4 : 만 4 ~ 6세 ===== */
    { id: 'dtap5', group: 'g4', name: 'DTaP', dose: '5차', timing: '만 4~6세',
      start: { mo: 48 }, end: { mo: 84, d: -1 }, note: '취학 전 확인 접종입니다. 4세에 맞으면 초등 입학 준비가 끝납니다.' },
    { id: 'ipv4', group: 'g4', name: '폴리오(IPV)', dose: '4차', timing: '만 4~6세',
      start: { mo: 48 }, end: { mo: 84, d: -1 }, note: '3차 뒤 6개월 이상 지나서 맞습니다.' },
    { id: 'mmr2', group: 'g4', name: 'MMR', dose: '2차', timing: '만 4~6세',
      start: { mo: 48 }, end: { mo: 84, d: -1 }, note: '1차 뒤 최소 1개월(권장 4주 이상) 지나서 맞습니다.' },

    /* ===== g5 : 만 6세 · 만 11~12세 ===== */
    { id: 'ijev4', group: 'g5', name: '일본뇌염 불활성화 백신(IJEV)', dose: '4차', timing: '만 6세',
      start: { mo: 72 }, end: { mo: 84, d: -1 }, je: 'ijev', note: '3차 뒤 3~4년(최소 2년) 뒤 추가접종입니다.' },
    { id: 'tdap', group: 'g5', name: 'Tdap/Td (파상풍·디프테리아·백일해)', dose: '6차', timing: '만 11~12세',
      start: { mo: 132 }, end: { mo: 156, d: -1 }, note: 'DTaP 5차를 마친 뒤 5~6년(최소 5년) 뒤입니다. 초등 6학년 무렵입니다.' },
    { id: 'ijev5', group: 'g5', name: '일본뇌염 불활성화 백신(IJEV)', dose: '5차', timing: '만 12세',
      start: { mo: 144 }, end: { mo: 156, d: -1 }, je: 'ijev', note: '사백신 마지막 5차입니다(6세 4차 뒤 6년).' },
    { id: 'hpv1', group: 'g5', name: '사람유두종바이러스(HPV)', dose: '1차', timing: '만 12세 (여아 12~17세, 남아도 2026년부터 단계 확대)',
      start: { mo: 144 }, end: { mo: 156, d: -1 }, note: '2026년 5월 6일부터 12세 남학생(2014년생)도 무료입니다. 매년 한 살씩 넓혀 2028년에는 12~14세 남아까지 지원합니다.' },
    { id: 'hpv2', group: 'g5', name: '사람유두종바이러스(HPV)', dose: '2차', timing: '1차 접종 6개월 후',
      start: { mo: 150 }, end: { mo: 156, d: -1 }, relative: '1차 접종일부터 6개월 뒤',
      note: '12~14세에 1차를 맞으면 2회로 끝납니다(0·6개월). 15세 이후에 시작하면 3회입니다.' }
  ];

  /* ---------------------------- 영유아 건강검진 (8회) ---------------------------- */
  var CHECKUPS = [
    { id: 'chk1', no: 1, timing: '생후 14~35일', start: { d: 13 }, end: { d: 34 },
      items: '문진·진찰, 신체계측(키·몸무게·머리둘레), 건강교육(모유수유·수면·안전사고)',
      tip: '산후조리원에서 나온 직후라 바쁩니다. 3주 안에 가는 게 좋습니다.' },
    { id: 'chk2', no: 2, timing: '생후 4~6개월', start: { mo: 4 }, end: { mo: 7, d: -1 },
      items: '문진·진찰, 신체계측, 건강교육(안전사고·영양·전자미디어 노출)',
      tip: '예방접종 2차와 같은 날 묶어서 가면 한 번에 끝납니다.' },
    { id: 'chk3', no: 3, timing: '생후 9~12개월', start: { mo: 9 }, end: { mo: 13, d: -1 },
      items: '문진·진찰, 신체계측, 발달선별검사(K-DST) 및 상담, 건강교육',
      tip: '이때부터 발달선별검사(K-DST) 문진표를 미리 작성해 갑니다.' },
    { id: 'chk4', no: 4, timing: '생후 18~24개월', start: { mo: 18 }, end: { mo: 25, d: -1 },
      items: '문진·진찰, 신체계측, 발달선별검사(K-DST) 및 상담, 건강교육',
      tip: '구강검진 1차(18~29개월)와 기간이 겹칩니다. 같은 날 치과에서 함께 받을 수 있습니다.' },
    { id: 'chk5', no: 5, timing: '생후 30~36개월', start: { mo: 30 }, end: { mo: 37, d: -1 },
      items: '문진·진찰, 신체계측, 발달선별검사(K-DST) 및 상담, 건강교육',
      tip: '구강검진 2차(30~41개월)와 함께 챙기면 좋습니다.' },
    { id: 'chk6', no: 6, timing: '생후 42~48개월', start: { mo: 42 }, end: { mo: 49, d: -1 },
      items: '문진·진찰(귓속말검사), 신체계측, 발달선별검사 및 상담, 건강교육',
      tip: '귓속말검사로 청각을 확인합니다. 조용한 곳에서 하는 검사입니다.' },
    { id: 'chk7', no: 7, timing: '생후 54~60개월', start: { mo: 54 }, end: { mo: 61, d: -1 },
      items: '문진·진찰, 신체계측, 발달선별검사 및 상담, 건강교육(취학 전 준비)',
      tip: '구강검진 4차(54~65개월)가 마지막 구강검진입니다.' },
    { id: 'chk8', no: 8, timing: '생후 66~71개월', start: { mo: 66 }, end: { mo: 72, d: -1 },
      items: '문진·진찰(예방접종 확인·시력검사), 신체계측(BMI), 발달선별검사 및 상담, 건강교육',
      tip: '초등 입학 전 마지막 검진입니다. 예방접종 확인서로도 쓸 수 있습니다.' }
  ];

  /* ---------------------------- 영유아 구강검진 (4회) ---------------------------- */
  var DENTAL = [
    { id: 'dent1', no: 1, timing: '생후 18~29개월', start: { mo: 18 }, end: { mo: 30, d: -1 },
      items: '구강문진 및 진찰, 치아검사(충치·충치 의심), 구강보건교육' },
    { id: 'dent2', no: 2, timing: '생후 30~41개월', start: { mo: 30 }, end: { mo: 42, d: -1 },
      items: '구강문진 및 진찰, 치아검사, 구강보건교육' },
    { id: 'dent3', no: 3, timing: '생후 42~53개월', start: { mo: 42 }, end: { mo: 54, d: -1 },
      items: '구강문진 및 진찰, 치아검사, 구강보건교육' },
    { id: 'dent4', no: 4, timing: '생후 54~65개월', start: { mo: 54 }, end: { mo: 66, d: -1 },
      items: '구강문진 및 진찰, 치아검사, 기타 부위 검사, 구강보건교육' }
  ];

  /* ---------------------------- 일정 만들기 ---------------------------- */
  function makeItem(base, birth, today, done, kind) {
    var start = offsetDate(birth, base.start);
    var end = offsetDate(birth, base.end);
    if (end < start) end = start;
    var it = {
      id: base.id, kind: kind, group: base.group || '',
      no: base.no || 0,
      name: base.name || '', dose: base.dose || '',
      timing: base.timing, items: base.items || '',
      note: base.note || base.tip || '', hard: base.hard || '', relative: base.relative || '',
      startISO: iso(start), endISO: iso(end), start: start, end: end,
      done: !!done[base.id]
    };
    var t0 = today.getTime();
    if (base.annual) { it.annual = true; it.status = it.done ? 'done' : 'annual'; it.dday = 0; it.span = 0; it.progress = 0; return it; }
    if (it.done) { it.status = 'done'; it.dday = 0; }
    else if (t0 < start.getTime()) { it.status = 'future'; it.dday = diffDays(today, start); }
    else if (t0 > end.getTime()) { it.status = 'past'; it.dday = diffDays(end, today); }
    else { it.status = 'now'; it.dday = diffDays(today, end); }
    it.span = diffDays(start, end) + 1;
    it.progress = it.status === 'now' ? Math.min(100, Math.max(0, Math.round((diffDays(start, today) / Math.max(1, it.span - 1)) * 100))) : (it.status === 'past' ? 100 : 0);
    return it;
  }

  function buildPlan(birth, opts, today) {
    opts = opts || {};
    var done = opts.done || {};
    var je = opts.je === 'ljev' ? 'ljev' : 'ijev';
    var rv = opts.rv === 'rv1' ? 'rv1' : 'rv5';
    var t = today || todayKST();

    var vacs = VACCINES.filter(function (v) {
      if (v.je && v.je !== je) return false;
      if (v.rv && v.rv !== rv) return false;
      if (v.id === 'rota3' && rv === 'rv1') return false;
      return true;
    }).map(function (v) { return makeItem(v, birth, t, done, 'vac'); });

    var chks = CHECKUPS.map(function (c) { return makeItem(c, birth, t, done, 'chk'); });
    var dents = DENTAL.map(function (c) { return makeItem(c, birth, t, done, 'dental'); });

    /* 다음에 챙길 것: 지금 기간인 것 중 마감이 가장 급한 것 → 없으면 가장 가까운 예정 */
    var all = vacs.concat(chks, dents).filter(function (i) { return !i.done; });
    var nowList = all.filter(function (i) { return i.status === 'now' && i.id !== 'flu'; })
      .sort(function (a, b) { return a.end - b.end; });
    var next = null;
    if (nowList.length) {
      next = nowList[0];
      next.isNow = true;
    } else {
      var fut = all.filter(function (i) { return i.status === 'future'; }).sort(function (a, b) { return a.start - b.start; });
      next = fut[0] || null;
      if (next) next.isNow = false;
    }

    var total = vacs.length + chks.length + dents.length;
    var doneCount = vacs.concat(chks, dents).filter(function (i) { return i.done; }).length;
    var pastCount = all.filter(function (i) { return i.status === 'past'; }).length;

    return {
      birth: birth, today: t, vaccines: vacs, checkups: chks, dental: dents,
      groups: GROUPS, next: next, total: total, doneCount: doneCount, pastCount: pastCount,
      je: je, rv: rv
    };
  }

  /* ---------------------------- 나이 표시 ---------------------------- */
  function ageOf(birth, today) {
    var months = 0;
    while (months < 240) {
      var cand = addMonths(birth, months + 1);
      if (cand.getTime() > today.getTime()) break;
      months += 1;
    }
    var anchor = addMonths(birth, months);
    var days = diffDays(anchor, today);
    return { months: months, days: days };
  }
  function ageLabel(birth, today) {
    var a = ageOf(birth, today);
    var totalDays = diffDays(birth, today);
    var s;
    if (totalDays < 0) return { main: '태어나기 전', sub: '출산 예정일까지 ' + (-totalDays) + '일', months: a.months, days: a.days, totalDays: totalDays };
    if (totalDays === 0) return { main: '오늘 태어났습니다', sub: '신생아 · 생후 1일째', months: 0, days: 0, totalDays: 0 };
    if (a.months < 1) s = '생후 ' + totalDays + '일';
    else if (a.months < 24) s = '생후 ' + a.months + '개월' + (a.days ? ' ' + a.days + '일' : '');
    else s = '만 ' + Math.floor(a.months / 12) + '세' + (a.months % 12 ? ' ' + (a.months % 12) + '개월' : '');
    return { main: s, sub: '태어난 지 ' + totalDays.toLocaleString('ko-KR') + '일', months: a.months, days: a.days, totalDays: totalDays };
  }

  var api = {
    GROUPS: GROUPS, VACCINES: VACCINES, CHECKUPS: CHECKUPS, DENTAL: DENTAL,
    buildPlan: buildPlan, ageOf: ageOf, ageLabel: ageLabel,
    iso: iso, fromISO: fromISO, addDays: addDays, addMonths: addMonths, diffDays: diffDays,
    todayKST: todayKST, offsetDate: offsetDate,
    fmtDate: fmtDate, fmtDateW: fmtDateW, fmtDot: fmtDot, pad2: pad2
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BabyCheckup = api;
})(typeof window !== 'undefined' ? window : globalThis);
