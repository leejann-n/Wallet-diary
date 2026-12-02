# Project : 지갑 컨셉 가계부 (영수증 OCR 포함)

## Overview
영수증 OCR 프로그램을 "지갑 컨셉 가계부"로 발전시키는 중인 로컬 프로그램.
화면 가운데의 지갑에서 카드(메뉴) 6장이 나오고, 카드를 누르면 해당 기능이 펼쳐진다.
카드: 가계부 달력, 영수증 스캔, 이달의 리포트, 무지출 챌린지, 저축 목표, 구독 탐정.
영수증 스캔은 openai로 텍스트를 읽고(ocr) 일자, 사용처, 금액 등을 추출해 사용자가 검토/수정한 뒤 가계부에 등록한다.

## Tech Stack
- 웹앱 (화면): HTML / CSS / JavaScript (프레임워크 없음, ES modules), 데이터는 localStorage
- 로컬 서버: Python + Starlette (uvicorn) - 정적 파일(web/)과 OCR API(`/api/scan`)를 한 서버로 제공
- OCR: `ocr.py`, `receipt.py` (모델은 반드시 gpt-4o-mini). 서버가 import해서 그대로 쓴다. 복사 금지.
- 기존 wxPython 데스크톱 앱(`app.py` 등)은 그대로 보존한다.

## Run Commands
- `python server.py` (또는 `4_run_wallet.bat`) - 서버 시작, 브라우저가 열림 (http://127.0.0.1:8765/)
- `python -m unittest tests/test_receipt.py tests/test_ocr.py tests/test_storage.py tests/test_pdf.py` - 파이썬 테스트
- `python app.py` - (기존) wxPython 영수증 OCR 앱

## Rules
- OpenAI 키는 서버에서만 쓴다. 브라우저로 내려보내지 않는다. 키는 `.env`의 `OPENAI_API_KEY`로 관리한다(.gitignore에 포함).
- OCR 로직(프롬프트, 스키마, 검산)은 `ocr.py`/`receipt.py` 한 곳에만 둔다.
- 각 구현 단계가 끝나면 동작 확인 후 git 커밋한다.

## UI Design
- frontend-design 스킬의 원칙(팔레트, 타이포 위계, 카피, 절제)을 적용한다. 아이콘/그림은 SVG로 직접 그린다.
- 메인 화면은 원목 책상 위의 반지갑 장면이다(커버가 펼쳐지고 카드가 부채꼴로 나온다). 카드 앞면의 요약 문구는 `web/js/summary.js`가 기존 계산 함수를 읽기만 해서 만든다.
- 지갑 왼쪽 책상에 메모장 2개가 있다(`web/js/notes.js`, `web/css/notes.css`): '살 것' 체크리스트(체크하면 가계부 지출로 등록할지 묻는다)와 '이번 달 다짐'(월별 자유 메모, 지난 달은 보관함). 데이터는 store의 `shop`, `pledges`.
- 글꼴 지정은 `web/css/type.css` 한 곳에서 한다(제목 명조 / 숫자 Cormorant / 본문 Pretendard / 메모 나눔손글씨). 글꼴 파일은 `web/fonts/`, 출처는 README.md.
- 열린 지갑 속 내용물은 `web/js/inside.js`, `web/css/inside.css`가 실제 데이터로 그린다: 지폐(현금 결제수단 잔액), 삐져나온 영수증(최근 거래 3건), 투명 사진창(저축 목표, 사진은 목표 `photo`), 회원증(`profile` 이름·시작일 + 리포트가 캐시한 AI 칭호), 도장 쿠폰(무지출), 동전 지퍼(`monthPool`=이번 달 아낀 돈).
- 책상 위 소품은 `web/js/props.js`, `web/css/props.css`(말풍선은 `web/js/tip.js`): 커피잔=카페 지출 비율, 탁상 달력=오늘 지출, 동전 더미=오늘 쓸 수 있는 돈, 돼지저금통=저축 목표, 스마트폰=7일 안 고정지출, 영수증 꽂이=읽었지만 등록 안 한 영수증(store `scanDrafts`), 화분=예산 대비 지출, 창문 빛=시각(`?hour=21`로 미리보기). 눌러서 해당 카드로 연결된다.
- 정적 데모(GitHub Pages) 지원: `web/js/env.js`가 `api/status` 응답으로 서버/데모 모드를 구분한다. 데모에서는 `web/js/demo.js`의 샘플 영수증 3장·브라우저 OCR(Tesseract.js)·통계 기반 해설 문구를 쓴다. 서버 호출 경로는 항상 상대 경로(`api/...`)로 쓴다. 배포는 `.github/workflows/pages.yml`(web/ 폴더만).
- 백업·PWA: `web/js/backup.js`(JSON/CSV, 30일 백업 쪽지, 가져오기 검증), `web/sw.js`·`manifest.json`·`icons/`. `precache.json`과 sw.js의 VERSION은 `tools/make_precache.py`가 만든다(배포 워크플로가 실행). 파일을 추가/삭제하면 이 스크립트를 다시 실행해 커밋한다.
