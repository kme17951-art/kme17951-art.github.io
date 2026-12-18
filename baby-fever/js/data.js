/* ==========================================================================
   💊 아기 해열제 교차복용·용량 계산기 — 기준 데이터 (번제로)
   출처: 식품의약품안전처 의약품안전나라 허가사항(어린이타이레놀현탁액·
   챔프시럽·어린이부루펜시럽·챔프이부펜시럽·맥시부펜시럽), 식약처 보도참고자료
   (2025. 12. 26.), 질병관리청 국가건강정보포털 「소아 발열 대처법」.
   기준 확인일: 2026-12-18
   ========================================================================== */
(function (global) {
  'use strict';

  var DRUGS = {
    acet: {
      id: 'acet',
      order: 1,
      name: '아세트아미노펜',
      alias: '타이레놀 · 챔프 빨강',
      cls: '해열·진통',
      group: 'acet',
      minMgKg: 10,
      maxMgKg: 15,
      maxSingleMg: 640,       // 어린이타이레놀현탁액 허가 표 최대 1회(만 12세·43kg 이상)
      intervalMinH: 4,
      intervalMaxH: 6,
      maxPerDay: 5,           // 1일 최대 5회
      maxMgKgDay: 75,         // 1일 75mg/kg 이하
      minAgeMonths: 4,        // 허가사항·식약처 안내: 생후 4개월부터
      ageLabel: '생후 4개월부터',
      intervalLabel: '4~6시간',
      dailyLabel: '5회 · 75mg/kg',
      products: [
        { id: 'tylenol', name: '어린이 타이레놀 현탁액 (32mg/mL)', conc: 32 },
        { id: 'champ', name: '챔프 시럽 (32mg/mL)', conc: 32 },
        { id: 'custom', name: '직접 입력 (라벨의 mg/mL 확인)', conc: null }
      ],
      defaultConc: 32
    },
    ibu: {
      id: 'ibu',
      order: 2,
      name: '이부프로펜',
      alias: '부루펜 · 챔프 파랑',
      cls: '해열·진통·소염',
      group: 'nsaid',
      minMgKg: 5,
      maxMgKg: 10,
      maxSingleMg: 250,       // 어린이부루펜시럽 허가 표 최대 1회(11~14세)
      intervalMinH: 6,
      intervalMaxH: 8,
      maxPerDay: 4,           // 1일 최대 4회
      maxMgKgDay: 40,         // 1일 최대 40mg/kg
      minAgeMonths: 6,        // 생후 6개월부터
      ageLabel: '생후 6개월부터',
      intervalLabel: '6~8시간',
      dailyLabel: '4회 · 40mg/kg',
      products: [
        { id: 'bruphen', name: '어린이 부루펜 시럽 (20mg/mL)', conc: 20 },
        { id: 'champibu', name: '챔프이부펜 시럽 (20mg/mL)', conc: 20 },
        { id: 'high', name: '이부프로펜 40mg/mL (고농도·학령기)', conc: 40 },
        { id: 'custom', name: '직접 입력 (라벨의 mg/mL 확인)', conc: null }
      ],
      defaultConc: 20
    },
    dexi: {
      id: 'dexi',
      order: 3,
      name: '덱시부프로펜',
      alias: '맥시부펜 · 맥시펜',
      cls: '해열·소염',
      group: 'nsaid',
      minMgKg: 5,
      maxMgKg: 7,
      maxSingleMg: 300,       // 맥시부펜시럽 허가 최대 1회(300mg)
      intervalMinH: 6,        // 식약처 안내 6~8시간(허가사항에는 4~6시간도 기재) — 안전하게 6시간 이상
      intervalMaxH: 8,
      maxPerDay: 4,           // 1일 최대 4회
      maxMgKgDay: 28,         // 1일 최대 28mg/kg (체중 30kg 이하 25mL·300mg)
      minAgeMonths: 6,        // 생후 6개월부터
      ageLabel: '생후 6개월부터',
      intervalLabel: '6~8시간',
      dailyLabel: '4회 · 28mg/kg',
      products: [
        { id: 'maxiphen', name: '맥시부펜 시럽 (12mg/mL)', conc: 12 },
        { id: 'maxifen', name: '맥시펜 시럽 (12mg/mL)', conc: 12 },
        { id: 'custom', name: '직접 입력 (라벨의 mg/mL 확인)', conc: null }
      ],
      defaultConc: 12
    }
  };

  var DRUG_IDS = ['acet', 'ibu', 'dexi'];

  /* 교차복용(다른 계열) 가능 시간: 식약처 안내 2시간(2~3시간) */
  var CROSS_MIN_H = 2;

  /* 같은 계열(교차복용 금지) 묶음 */
  var GROUPS = {
    acet: { label: '아세트아미노펜', otherIds: ['ibu', 'dexi'] },
    nsaid: { label: 'NSAIDs(이부프로펜·덱시부프로펜)', otherIds: ['acet'] }
  };

  global.BabyFeverData = {
    DRUGS: DRUGS,
    DRUG_IDS: DRUG_IDS,
    CROSS_MIN_H: CROSS_MIN_H,
    GROUPS: GROUPS,
    VERIFIED_AT: '2026-12-18'
  };
})(typeof window !== 'undefined' ? window : globalThis);
