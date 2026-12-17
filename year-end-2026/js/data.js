/* ==========================================================================
 * 2026 인생 연말정산 — 콘텐츠 데이터
 * 유형 8종 × 문항 10개 × 선택지 4개. 선택지는 모두 서로 다른 유형에 대응합니다.
 * ========================================================================*/
(function (window) {
  'use strict';

  var SITE = {
    name: '2026 인생 연말정산',
    url: 'https://kme17951-art.github.io/year-end-2026/',
    saju: 'https://kme17951-art.github.io/saju-2027/?utm_source=yearend&utm_medium=result&utm_campaign=2027',
    kmong: 'https://kmong.com/@%EB%AF%B8%EB%8B%88%EB%A9%80%ED%8E%98%EC%9D%B4%ED%8D%BC',
    jaenung: 'https://www.jaenung.net/@%EB%AF%B8%EB%8B%88%EB%A9%80%ED%8E%98%EC%9D%B4%ED%8D%BC',
    year: 2026
  };

  /* 유형 정의 ---------------------------------------------------------- */
  var TYPES = {
    taste: {
      key: 'taste',
      emoji: '🍜',
      name: '이번 생은 맛있다',
      role: '미식가형',
      stamp: '맛있게',
      color: '#E2542C',
      tagline: '올해 가장 확실했던 투자는 한 끼였다',
      desc: '당신의 지출은 대부분 "오늘을 버티는 방법"이었습니다. 배달앱은 야간 응급실이었고, 그 돈은 후회보다 만족으로 돌아왔습니다. 통장이 아니라 체중계만 조금 걱정하면, 꽤 건강한 소비입니다.',
      keyword: '맛있게',
      keywordLine: '2027년은 "참으면서 사는 해"가 아니라 "맛있게 사는 해"입니다.',
      keywordDesc: '무리한 절약보다 좋아하는 것을 제대로 즐기는 쪽으로. 다만 결제 버튼 앞에서 3초만 더 생각해 보세요.',
      rx: [
        '주 1회는 배달 대신 걸어서 — 몸이 먼저 좋아합니다',
        '좋아하는 메뉴 3개를 정해 두고, 그 외는 넘기기',
        '식비는 줄이지 말고 시간을 줄이기 (배달 30분 → 요리 15분)'
      ]
    },
    night: {
      key: 'night',
      emoji: '🌙',
      name: '장바구니는 무죄',
      role: '새벽결제러',
      stamp: '천천히',
      color: '#5B5BD6',
      tagline: '밤 11시의 나는 다른 사람이었다',
      desc: '당신의 지출은 낮보다 밤에 컸습니다. 장바구니에 담아 두고 잊은 물건이 어느 날 문 앞에 도착했고, 그 순간만큼은 확실히 행복했습니다. 다만 아직 뜯지 않은 상자가 있다면, 그건 소비가 아니라 보관입니다.',
      keyword: '천천히',
      keywordLine: '2027년의 당신에게 필요한 건 결제 버튼이 아니라 하루입니다.',
      keywordDesc: '장바구니에 담고 24시간 뒤에 다시 보세요. 그때도 사고 싶다면, 그건 진짜입니다.',
      rx: [
        '장바구니 24시간 규칙, 딱 하나만 지키기',
        '새벽 1시 이후 결제는 다음 날 아침으로 미루기',
        '안 뜯은 택배는 반품 기간 안에 정리하기'
      ]
    },
    care: {
      key: 'care',
      emoji: '🤝',
      name: '관계 인플레',
      role: '다정한 지출가',
      stamp: '다정하게',
      color: '#C2405C',
      tagline: '당신의 카드는 사람에게 부드럽습니다',
      desc: '당신은 밥값, 커피값, 축의금으로 통장을 조금씩 비웠습니다. 그중 상당수는 돌아오지 않지만, 돌아온 것도 많습니다. 다만 "연락해야지" 하면서 미룬 사람이 있다면, 그 사람에게 필요한 건 돈이 아니라 5분입니다.',
      keyword: '다정하게',
      keywordLine: '2027년에도 사람에게 쓰세요. 단, 그 목록에 나 자신도 넣고요.',
      keywordDesc: '당신의 다정함은 자산입니다. 그 자산의 이자가 마이너스가 되지 않도록, 관계의 수익률도 가끔 계산해 보세요.',
      rx: [
        '한 달에 한 번, 미뤄 둔 연락 하나 보내기',
        '모임은 "참석"보다 "다음에"라고 말해도 괜찮다고 연습하기',
        '나를 위한 지출을 월 1회 고정 항목으로 만들기'
      ]
    },
    growth: {
      key: 'growth',
      emoji: '📚',
      name: '3강에서 멈춘 사람',
      role: '자기계발 환불러',
      stamp: '끝까지',
      color: '#1F6F63',
      tagline: '결제한 순간, 절반은 이룬 셈이다',
      desc: '당신은 올해 배우려는 마음만으로도 여러 번 결제했습니다. 문제는 강의가 아니라 "시작"과 "끝" 사이의 그 구간입니다. 3강까지 들은 클래스가 세 개 있다면, 2027년엔 새 결제 대신 4강을 보세요.',
      keyword: '끝까지',
      keywordLine: '2027년, 당신은 시작하는 사람이 아니라 끝내는 사람입니다.',
      keywordDesc: '새로운 것을 사는 대신 이미 가진 것 하나를 끝내는 해. 가장 싸고 가장 확실한 자기계발입니다.',
      rx: [
        '결제 전 "이걸 끝낼 시간이 있나" 한 줄 적어 보기',
        '진행 중인 강의 하나만 골라 완주하기',
        '배운 것은 한 번은 남에게 설명해 보기'
      ]
    },
    wander: {
      key: 'wander',
      emoji: '🧭',
      name: '사진 4,000장',
      role: '경험 수집가',
      stamp: '넓게',
      color: '#2C6FA8',
      tagline: '통장은 얇아지고, 앨범은 두꺼워졌다',
      desc: '당신은 물건보다 장면을 샀습니다. 그 돈은 사라진 게 아니라 사진과 기억으로 남았습니다. 다만 여행 후 정산하지 않은 카드값이 아직 있다면, 그건 추억이 아니라 숙제입니다.',
      keyword: '넓게',
      keywordLine: '2027년은 더 멀리보다, 더 자주 떠나는 해입니다.',
      keywordDesc: '큰 여행 한 번보다 가까운 곳 여러 번. 지출은 비슷해도 기억의 밀도가 다릅니다.',
      rx: [
        '여행 예산은 "쓸 돈"을 먼저 떼어 두고 출발하기',
        '다녀온 곳 중 한 곳만 다시 가 보기',
        '사진은 한 달에 한 번 정리, 추억은 계속'
      ]
    },
    nest: {
      key: 'nest',
      emoji: '🛋️',
      name: '배송만 기다린다',
      role: '집에 진심인 사람',
      stamp: '편안하게',
      color: '#8A6A3B',
      tagline: '올해 가장 많이 간 곳은 침대',
      desc: '당신의 지출은 집으로 향했습니다. 이불, 조명, 가습기, 작은 수납장. 밖으로 나가는 대신 안을 좋게 만든 해였습니다. 그 선택은 나쁘지 않습니다. 다만 집이 너무 좋아서 사람을 안 만나게 되는 건 조금 아쉽습니다.',
      keyword: '편안하게',
      keywordLine: '2027년, 편안함은 당신의 무기가 아니라 연료입니다.',
      keywordDesc: '집에서 충전한 만큼 한 달에 한 번은 문을 열고 나가 보세요. 그 한 번이 다음 한 달을 지탱합니다.',
      rx: [
        '한 달에 한 번은 "밖에서 하는 취미" 하나',
        '집에 들어온 물건 하나는 나가는 물건 하나와 교환',
        '주말 하루는 알람 없이, 하루는 밖에서'
      ]
    },
    saver: {
      key: 'saver',
      emoji: '🏦',
      name: '통장이 안전하다',
      role: '무지출 수도자',
      stamp: '대담하게',
      color: '#3D7A4E',
      tagline: '올해의 최고 인기 메뉴는 집밥이었다',
      desc: '당신은 쓸 수 있었지만 안 썼습니다. 그 결심이 만든 잔고는 분명한 성과입니다. 다만 "아껴서"가 아니라 "참아서"가 된 순간, 그 돈은 당신을 지켜 주지 못합니다. 가끔은 안전한 곳에서 한 번쯤 새어 나가도 괜찮습니다.',
      keyword: '대담하게',
      keywordLine: '2027년에는 조금 써도 괜찮습니다. 당신은 이미 절약을 증명했습니다.',
      keywordDesc: '저축은 유지하되 "나를 위한 예산" 항목을 하나 만드세요. 그게 오래 가는 절약의 비결입니다.',
      rx: [
        '월 소득의 5%는 "그냥 쓰는 돈"으로 정해 두기',
        '아낀 돈으로 한 번은 경험 사기',
        '가계부에는 숫자보다 기분도 함께 적기'
      ]
    },
    heal: {
      key: 'heal',
      emoji: '🌿',
      name: '정신없지만 살아남음',
      role: '멘탈 회복러',
      stamp: '다시',
      color: '#4F7C6A',
      tagline: '올해 당신은 버티는 데 돈을 썼다',
      desc: '병원, 상담, 운동, 잠. 당신의 지출 중 일부는 "회복"이었습니다. 눈에 보이는 물건은 남지 않았지만, 당신은 여기까지 왔습니다. 그게 올해 가장 남는 장사입니다.',
      keyword: '다시',
      keywordLine: '2027년의 당신은 더 강해지는 대신, 더 빨리 회복하는 사람입니다.',
      keywordDesc: '넘어지지 않는 삶보다 넘어진 뒤 빨리 일어나는 삶이 오래 갑니다. 회복에 쓰는 돈은 아깝지 않습니다.',
      rx: [
        '잘 자는 시간을 첫 번째 지출로 정하기',
        '기분이 가라앉는 날의 "최소 루틴" 3가지 만들어 두기',
        '도움을 요청하는 데 익숙해지기'
      ]
    }
  };

  /* 문항 -------------------------------------------------------------- */
  var QUESTIONS = [
    {
      q: '2026년 카드 명세서, 가장 많이 찍힌 항목은?',
      options: [
        { t: 'taste', label: '배달앱. 치킨·마라탕·야식이 골고루.' },
        { t: 'night', label: '새벽 1시의 온라인 결제. 결제 버튼이 늘 빛났다.' },
        { t: 'care', label: '커피·밥·축의금. 사람에게 쓴 돈.' },
        { t: 'growth', label: '인강·클래스·자격증. 이번엔 다 들을 거였다.' }
      ]
    },
    {
      q: '올해 "이건 잘했다" 싶은 소비 하나만 꼽는다면?',
      options: [
        { t: 'wander', label: '여행 한 번. 사진 4,000장이 남았다.' },
        { t: 'nest', label: '침대·이불·조명 교체. 집이 좋아졌다.' },
        { t: 'saver', label: '적금·청약·비상금. 통장이 두꺼워졌다.' },
        { t: 'heal', label: '병원·상담·운동. 몸과 마음을 고쳤다.' }
      ]
    },
    {
      q: '"이건 좀 아까웠다" 싶은 지출은?',
      options: [
        { t: 'night', label: '뜯지도 않은 택배. 아직 상자째 있다.' },
        { t: 'care', label: '"조만간 보자" 하고 못 만난 사람과의 약속.' },
        { t: 'growth', label: '3강까지 듣고 멈춘 클래스.' },
        { t: 'taste', label: '실패한 신메뉴 도전. 사진만 남았다.' }
      ]
    },
    {
      q: '2026년 새벽, 당신이 가장 많이 한 일은?',
      options: [
        { t: 'nest', label: '아무것도 안 하고 뒹굴었다. 그것도 능력이다.' },
        { t: 'saver', label: '통장 잔고와 가계부를 확인했다.' },
        { t: 'heal', label: '일기·스트레칭·명상. 오늘도 나를 돌봤다.' },
        { t: 'wander', label: '다음 여행지를 검색했다. 안 가고 검색만.' }
      ]
    },
    {
      q: '연말 모임에서 당신은?',
      options: [
        { t: 'care', label: '메뉴 고르고, 2차까지 따라간다.' },
        { t: 'growth', label: '다음 날 계획과 일정 이야기를 꺼낸다.' },
        { t: 'taste', label: '"여기 양 괜찮네" 하며 리뷰를 남긴다.' },
        { t: 'night', label: '집에 가서 택배부터 확인한다.' }
      ]
    },
    {
      q: '2027년 1월 1일 0시, 당신은?',
      options: [
        { t: 'saver', label: '가계부를 결산하고 새해 예산을 짠다.' },
        { t: 'heal', label: '일찍 자고, 새해 첫 산책을 나간다.' },
        { t: 'wander', label: '새해 첫 여행을 검색한다.' },
        { t: 'nest', label: '이불 속에서 영화 한 편. 새해도 집이지.' }
      ]
    },
    {
      q: '올해 당신을 가장 많이 웃게 한 순간은?',
      options: [
        { t: 'growth', label: '처음으로 끝낸 무언가가 있었다.' },
        { t: 'taste', label: '인생 맛집을 찾았다.' },
        { t: 'night', label: '잊고 있던 택배가 도착했다.' },
        { t: 'care', label: '오랜 친구와 두 시간 통화했다.' }
      ]
    },
    {
      q: '2026년 당신의 휴식 방식은?',
      options: [
        { t: 'heal', label: '산책·러닝·수영. 몸을 움직인다.' },
        { t: 'wander', label: '낯선 동네를 걷는다.' },
        { t: 'nest', label: '누워서 아무 생각 안 하기.' },
        { t: 'saver', label: '무지출 데이. 집에서 밥 해 먹는다.' }
      ]
    },
    {
      q: '올해 가장 많이 검색한 단어는?',
      options: [
        { t: 'taste', label: '"야식 추천"' },
        { t: 'night', label: '"무료배송"' },
        { t: 'care', label: '"연락해야 하는데"' },
        { t: 'growth', label: '"자격증 일정"' }
      ]
    },
    {
      q: '2027년, 당신에게 가장 필요한 것은?',
      options: [
        { t: 'nest', label: '더 편안한 집.' },
        { t: 'saver', label: '더 두꺼운 통장.' },
        { t: 'heal', label: '더 단단한 멘탈.' },
        { t: 'wander', label: '더 넓은 세계.' }
      ]
    }
  ];

  /* 유형이 서로를 보완하는 쌍 (1점 보너스) */
  var PAIR = {
    taste: 'night', night: 'taste',
    care: 'growth', growth: 'care',
    wander: 'nest', nest: 'wander',
    saver: 'heal', heal: 'saver'
  };

  /* 영수증 항목 묶음 */
  var GROUPS = [
    { key: 'flavor', label: '취향·경험', types: ['taste', 'wander'] },
    { key: 'impulse', label: '충동·편의', types: ['night'] },
    { key: 'people', label: '사람·관계', types: ['care'] },
    { key: 'learn', label: '배움·성장', types: ['growth'] },
    { key: 'home', label: '집·생활', types: ['nest'] },
    { key: 'safe', label: '저축·비상금', types: ['saver'] },
    { key: 'recover', label: '회복·건강', types: ['heal'] }
  ];

  /* 선택지별 금액: 유형별 기본값 + 순번에 따른 증가 */
  var AMOUNT = {
    taste: { base: 184000, step: 24000 },
    night: { base: 268000, step: 46000 },
    care: { base: 156000, step: 28000 },
    growth: { base: 248000, step: 44000 },
    wander: { base: 640000, step: 120000 },
    nest: { base: 412000, step: 68000 },
    saver: { base: 880000, step: 160000 },
    heal: { base: 168000, step: 24000 }
  };

  // 금액을 각 선택지에 배정 (유형별 등장 순서대로)
  (function assignAmounts() {
    var seen = {};
    QUESTIONS.forEach(function (question) {
      question.options.forEach(function (option) {
        var n = seen[option.t] || 0;
        var spec = AMOUNT[option.t];
        var amount = spec.base + spec.step * n;
        option.amount = Math.round(amount / 1000) * 1000;
        seen[option.t] = n + 1;
      });
    });
  })();

  window.YE26 = {
    SITE: SITE,
    TYPES: TYPES,
    TYPE_ORDER: ['taste', 'night', 'care', 'growth', 'wander', 'nest', 'saver', 'heal'],
    QUESTIONS: QUESTIONS,
    PAIR: PAIR,
    GROUPS: GROUPS
  };
})(window);
