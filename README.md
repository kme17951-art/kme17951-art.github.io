# 번제로 (번거로움 ZERO) — 귀찮은 건 다 대신! 사주까지!

> **저작권 보호 고지** — © 2026 번제로 (번거로움 ZERO) · 미니멀페이퍼. All Rights Reserved. 본 사이트의 디자인·소스코드·콘텐츠·문구의 무단 복제, 재배포, 미러링 및 상업적 도용을 금지합니다. ([COPYRIGHT.txt](COPYRIGHT.txt)) 

로그인·설치 없이 브라우저에서 바로 쓰는 한국형 생활 도구 10종. 모든 계산·생성은 이용자 브라우저 안에서만 처리되고 서버로 전송되지 않습니다.

**사이트:** https://kme17951-art.github.io/  
**브랜드:** 번제로 (번거로움 ZERO) — 귀찮은 건 다 대신! 사주까지! (짧은 표기: 번제로)
**광고·제휴·오류 문의:** nixt04@naver.com

## 도구

| 도구 | 주소 | 설명 |
| --- | --- | --- |
| 정미 사주 — 2027 신년운세 | https://kme17951-art.github.io/saju-2027/ | 생년월일시로 만세력을 계산해 사주팔자·오행·십성과 2027 정미년 신년운세를 무료로 풀이 |
| 한국인 돈 계산기 | https://kme17951-art.github.io/money-calc/ | 주휴수당·퇴직금·실업급여·연차수당·최저임금 계산기 5종, 법령 근거와 계산식 공개 |
| 2026 인생 연말정산 | https://kme17951-art.github.io/year-end-2026/ | 소득·공제·환급액을 미리 계산해 보는 2026 연말정산 시뮬레이터 |
| 1분 사무실 | https://kme17951-art.github.io/biz-tools/ | 소상공인·1인 사업자용 견적서 PDF 작성과 고객 리뷰 답글 문장 생성 |
| 눈치 보이는 카톡·문자 3초 생성기 | https://kme17951-art.github.io/talk-helper/ | 상황 11가지 × 말투 3단계로 카톡·문자 완성본 3가지를 만들고 원클릭 복사 |
| 2027 연차 뽑뽑이 — 황금연휴 조합기 | https://kme17951-art.github.io/holiday-2027/ | 2027 공휴일·대체공휴일 기준 연차별 황금연휴 추천, 직접 계산·이미지 저장·링크 복사 |
| 📊 엑셀 수식·함수 3초 해결기 | https://kme17951-art.github.io/excel-helper/ | VLOOKUP·SUMIFS·IF·IFERROR·DATEDIF·RANK.EQ·필수 단축키 등 12가지 상황별 완성 엑셀 수식 생성과 원클릭 복사 |
| 🏥 실손보험 청구 도우미 | https://kme17951-art.github.io/silson/ | 2026년 기준 1~5세대 실손보험 예상 환급액 계산(급여·비급여·통원/약국/입원, 공제금액·0원 여부·계산 이유)과 준비 서류 체크리스트·실손24·소멸시효 3년 안내 |
| 🧾 진짜 연말정산 환급 계산기 | https://kme17951-art.github.io/tax-refund/ | 2026년 귀속 총급여·부양가족·카드·월세·연금저축·IRP·의료비로 예상 환급액(추가 납부액) 계산, 간이세액표 자동 추정, 카드 황금비율 팁, 놓친 공제 12종 체크리스트 |
| 💐 경조사비·봉투·문자 키트 | https://kme17951-art.github.io/gyeongjosa/ | 결혼식·장례식·돌잔치·집들이·개업 경조사비 30초 추천(3단 비교·4·9만 원 자동 회피), 상황별 한자 봉투 문구 앞·뒷면 미리보기·고해상도 PNG 저장, 축하·위로·답례 문자 원클릭 복사 |

## 특징

- 회원가입·로그인 없음, 설치 없음
- 입력값을 서버로 보내지 않고 브라우저 안에서만 계산
- 한국어 사용자를 위한 법령·고시 기준 계산식과 출처 표기
- 광고·제휴 링크에는 대가성 표시(#광고)

## 기술

정적 HTML/CSS/JavaScript. GitHub Pages로 배포하며 빌드 과정이 없습니다.
`robots.txt`·`sitemap.xml`·구조화 데이터(JSON-LD)를 포함합니다.

## PWA (홈 화면 앱 설치)

포털(`/`)과 각 도구(`/saju-2027/`, `/money-calc/`, `/year-end-2026/`, `/biz-tools/`, `/talk-helper/`, `/holiday-2027/`, `/excel-helper/`, `/silson/`, `/tax-refund/`, `/gyeongjosa/`)는 PWA로 설치할 수 있습니다. 앱스토어 결제나 별도 빌드는 필요 없습니다.

- 매니페스트: 루트 `/manifest.webmanifest`, 각 도구 폴더의 `manifest.webmanifest`(앱별 이름·아이콘·`start_url`)
- 서비스 워커: 루트 `/sw.js` (네트워크 우선 + 오프라인 캐시 폴백, 버전 변경 시 이전 캐시 자동 삭제)
- 아이콘: 각 폴더 `assets/pwa/` (192·512·maskable 512·apple-touch 180)
- 공용 등록 스크립트: `/assets/pwa/register-sw.js`
- 통합 개인정보처리방침: `/privacy.html` (원스토어 등록 시 개인정보 처리방침 URL로 사용)

## 문의

광고·제휴·오류 신고: **nixt04@naver.com** (또는 저장소 Issues)

---

## 저작권

© 2026 번제로 (번거로움 ZERO) · 미니멀페이퍼. All Rights Reserved. 본 사이트의 디자인·소스코드·콘텐츠·문구의 무단 복제, 재배포, 미러링 및 상업적 도용을 금지합니다.

이 저장소는 오픈소스 프로젝트가 아니며 어떤 오픈소스 라이선스도 적용되지 않습니다. 자세한 내용은 [COPYRIGHT.txt](COPYRIGHT.txt)를 참고하세요.

문의: nixt04@naver.com
