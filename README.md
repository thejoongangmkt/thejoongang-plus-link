# 더중앙플러스(The JoongAng Plus) 인스타그램 프로필 링크 사이트

인스타그램 프로필 링크용 모바일 우선 웹 페이지입니다.  
**매일 별도의 GitHub Actions / 크론 훅을 돌리지 않고도**, 서버리스/온디맨드 API(`/api/feed`)가 5분 캐싱(`Cache-Control: s-maxage=300`)으로 최신 데이터를 자동 반영합니다.

## 주요 기능

1. **이벤트(프로모션) 행 — 자동 노출/숨김**
   - `https://www.joongang.co.kr/plus/guides/event` 데이터 기준, 좌측 상단 `'진행 중'` 상태(마감/종료 제외)인 이벤트만 수집합니다.
   - 진행 중인 이벤트가 0건이면 해당 행 전체가 화면에서 자동으로 숨겨집니다.
   - `?demoEvent=1` 쿼리를 붙이면 진행 중 이벤트 카드 디자인을 미리 볼 수 있습니다.
2. **아티클 행 — 최신 20건 + 더보기 카드**
   - `https://www.joongang.co.kr/plus/contents?group=off` 첫 페이지 기사 20건을 최신 → 과거 순으로 좌우 스와이프 카드 스니펫 형태로 노출합니다.
   - 20번째 카드 바로 뒤에 **'더 많은 콘텐트 보러가기'** 카드가 배치되어 `https://www.joongang.co.kr/plus`로 이동합니다.
3. **알고보면 더 재밌는 더중앙플러스 🧡 행**
   - 바로가기, 카카오톡 채널 친구 추가, 브랜드 스토리 3개 카드를 좌우 스와이프 형태로 제공합니다.
4. **구글 시트 연동 (URL만 붙여넣으면 썸네일/제목 자동 추출)**
   - 구글 시트에 `section, url, title, description, image, badge, active` 컬럼을 만들고(템플릿: `sheet-template.csv`), `파일 > 공유 > 웹에 게시 > CSV` 링크를 `GOOGLE_SHEET_CSV_URL` 환경변수(또는 `config.json`의 `googleSheetCsvUrl`)에 넣으세요.
   - `url`만 입력하고 `title`/`image`를 비워두면 서버가 대상 페이지의 `og:title`, `og:description`, `og:image`를 자동으로 긁어와 카드로 만듭니다.

## 로컬 실행

```bash
npm run local
# http://127.0.0.1:3456 에서 확인
```

## Vercel 배포 (추천 — 무료 & 크론 훅 불필요)

1. 이 폴더를 GitHub에 올리거나 Vercel CLI(`npx vercel`)로 배포합니다.
2. 구글 시트를 쓰실 경우 Vercel 환경변수에 `GOOGLE_SHEET_CSV_URL`을 추가합니다.
3. `link.joongang.co.kr` 등 커스텀 도메인을 연결하면 끝!
