# 무료 도구함 (Free Toolbox)

로그인·설치 없이 브라우저에서 바로 쓰는 한국형 생활 도구 4종. 모든 계산·생성은 이용자 브라우저 안에서만 처리되고 서버로 전송되지 않습니다.

**사이트:** https://kme17951-art.github.io/
**광고·제휴·오류 문의:** nixt04@naver.com

## 도구

| 도구 | 주소 | 설명 |
| --- | --- | --- |
| 정미 사주 — 2027 신년운세 | https://kme17951-art.github.io/saju-2027/ | 생년월일시로 만세력을 계산해 사주팔자·오행·십성과 2027 정미년 신년운세를 무료로 풀이 |
| 한국인 돈 계산기 | https://kme17951-art.github.io/money-calc/ | 주휴수당·퇴직금·실업급여·연차수당·최저임금 계산기 5종, 법령 근거와 계산식 공개 |
| 2026 인생 연말정산 | https://kme17951-art.github.io/year-end-2026/ | 소득·공제·환급액을 미리 계산해 보는 2026 연말정산 시뮬레이터 |
| 1분 사무실 | https://kme17951-art.github.io/biz-tools/ | 소상공인·1인 사업자용 견적서 PDF 작성과 고객 리뷰 답글 문장 생성 |

## 특징

- 회원가입·로그인 없음, 설치 없음
- 입력값을 서버로 보내지 않고 브라우저 안에서만 계산
- 한국어 사용자를 위한 법령·고시 기준 계산식과 출처 표기
- 광고·제휴 링크에는 대가성 표시(#광고)

## 기술

정적 HTML/CSS/JavaScript. GitHub Pages로 배포하며 빌드 과정이 없습니다.
`robots.txt`·`sitemap.xml`·구조화 데이터(JSON-LD)를 포함합니다.

## PWA (홈 화면 앱 설치)

포털(`/`)과 각 도구(`/saju-2027/`, `/money-calc/`, `/year-end-2026/`, `/biz-tools/`)는 PWA로 설치할 수 있습니다. 앱스토어 결제나 별도 빌드는 필요 없습니다.

- 매니페스트: 루트 `/manifest.webmanifest`, 각 도구 폴더의 `manifest.webmanifest`(앱별 이름·아이콘·`start_url`)
- 서비스 워커: 루트 `/sw.js` (네트워크 우선 + 오프라인 캐시 폴백, 버전 변경 시 이전 캐시 자동 삭제)
- 아이콘: 각 폴더 `assets/pwa/` (192·512·maskable 512·apple-touch 180)
- 공용 등록 스크립트: `/assets/pwa/register-sw.js`
- 통합 개인정보처리방침: `/privacy.html` (원스토어 등록 시 개인정보 처리방침 URL로 사용)

## 문의

광고·제휴·오류 신고: **nixt04@naver.com** (또는 저장소 Issues)
