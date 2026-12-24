# 지갑 컨셉 가계부

원목 책상 위 반지갑에서 카드를 꺼내 쓰는 **로컬 가계부**. 영수증 사진을 올리면 OpenAI(`gpt-4o-mini`)가 읽고, 사용자가 확인·수정한 뒤에만 가계부에 등록한다. 데이터는 내 브라우저(localStorage)에만 저장된다.

**🔗 데모: https://leejann-n.github.io/Wallet-diary/** — 설치 없이 바로 써 볼 수 있다(샘플 데이터가 채워져 있다). 홈 화면에 앱으로 설치도 된다.

![지갑이 열리고 카드가 부채꼴로 펼쳐지는 모습](docs/media/open-wallet.gif)

*화면은 모두 가상 샘플 데이터다.*

## 화면과 기능

지갑을 열면 카드 6장이 부채꼴로 나오고, 카드를 누르면 기능이 펼쳐진다. 모든 그림은 장식이 아니라 실제 데이터를 보여주거나 기능으로 연결된다.

| 닫힌 지갑 | 열린 지갑 속 |
|---|---|
| ![닫힌 지갑](docs/screenshots/closed.png) | ![열린 지갑 속](docs/screenshots/open.png) |

| 기능 | 하는 일 | 스크린샷 |
|---|---|---|
| 가계부 달력 | 수입·지출을 달력으로 보고 직접 입력, 고정지출 자동 반영 | <img src="docs/screenshots/calendar.png" width="360" alt="가계부 달력"> |
| 영수증 스캔 | 사진 → OCR → 일자·사용처·금액 확인(애매한 항목은 대조 체크) → 등록. 읽고 등록하지 않은 영수증은 보관 | <img src="docs/screenshots/scan.png" width="360" alt="영수증 스캔"> |
| 이달의 리포트 | 카테고리·요일·시간대·기분별 통계와 AI 한 줄 분석(톤 선택) | <img src="docs/screenshots/report.png" width="360" alt="이달의 리포트"> |
| 무지출 챌린지 | 안 쓴 날을 도장으로 모으기 | <img src="docs/screenshots/challenge.png" width="360" alt="무지출 챌린지"> |
| 저축 목표 | 목표별 달성률, 월 예산에서 남은 돈 자동 적립 | <img src="docs/screenshots/saving.png" width="360" alt="저축 목표"> |
| 구독 탐정 | 반복 결제를 찾아 새는 구독료 점검 | <img src="docs/screenshots/subs.png" width="360" alt="구독 탐정"> |
| 설정·백업 | JSON 백업/복원(미리보기 후 덮어쓰기), CSV 내보내기, 저장 용량 확인 | <img src="docs/screenshots/backup.png" width="360" alt="설정·백업"> |

- **지갑 속(열었을 때):** 지폐(현금 잔액), 삐져나온 영수증(최근 거래), 사진창(저축 목표), 회원증, 무지출 쿠폰, 동전 지퍼(이번 달 아낀 돈)
- **책상 소품(눌러서 해당 기능으로 이동):** 커피잔(카페 지출 비율), 탁상 달력(오늘 지출), 동전 더미(오늘 쓸 수 있는 돈), 돼지저금통(저축률), 스마트폰(7일 안 고정지출), 영수증 꽂이(등록 안 한 영수증), 화분(예산 대비 지출), 창문 빛(시간대)
- **메모장:** "살 것" 체크리스트(체크하면 지출 등록 제안), "이번 달 다짐"(월별 메모, 지난 달은 보관함)
- 좁은 화면(≤640px)에서는 소품과 지갑 속 내용물이 가로 줄로 바뀐다.

## 로컬 실행 (OCR 서버 포함)

필요: Python 3.10 이상, OpenAI API 키(영수증 스캔과 AI 분석에만 필요. 나머지 기능은 키 없이 동작).

```bash
pip install -r requirements.txt      # 또는 1_install.bat
cp .env.example .env                 # 열어서 OPENAI_API_KEY=sk-... 입력
python server.py                     # 또는 4_run_wallet.bat
```

브라우저에서 http://127.0.0.1:8765/ 를 연다. 포트는 환경변수 `PORT`로 바꾼다.
처음 화면이 비어 있으면 오른쪽 아래 "샘플 데이터 불러오기"로 둘러볼 수 있고, "초기화"로 모두 지운다.
`requirements.txt`의 `wxPython`은 기존 데스크톱 앱(`app.py`)용이며, 웹앱만 쓴다면 없어도 된다.
주소에 `?hour=21`을 붙이면 책상 조명을 그 시각으로 미리 볼 수 있다.

## 데모 모드(GitHub Pages)와 로컬 실행의 차이

서버가 없으면 앱이 알아서 **정적 데모 모드**로 바뀐다(`api/status`에 응답이 없으면 데모).

| | 로컬 실행(서버 모드) | 정적 데모(GitHub Pages) |
|---|---|---|
| 첫 화면 | 빈 지갑 (오른쪽 아래 "샘플 데이터 불러오기") | 처음 방문 때 샘플 데이터가 자동으로 채워짐(한 번만) |
| 영수증 스캔 | OpenAI `gpt-4o-mini`로 읽고 두 번 검산 | 샘플 영수증 3장(미리 준비한 인식 결과), 직접 올린 사진은 브라우저의 Tesseract.js(한국어)로 읽음 — **정확도 낮음**, 항상 확인/수정 화면을 거침 |
| AI 소비 해설 | OpenAI가 칭호·해설·조언 작성 | 통계로 미리 써둔 문구에서 골라 보여줌(톤 선택은 그대로) |
| 데이터 저장 | 내 브라우저 localStorage | 내 브라우저 localStorage (방문자마다 따로) |
| 백업·CSV·설치·오프라인 | 가능 | 가능 |
| 필요한 것 | Python, OpenAI 키 | 없음 (직접 올린 사진 OCR은 첫 사용 때 인터넷에서 엔진과 한국어 데이터를 내려받음) |

서버 호출이 실패해도(연결 끊김 등) 화면이 멈추지 않고 데모 방식으로 이어서 진행한다.
데모 모드를 내 PC에서 확인하려면 서버 없이 정적 서버로 `web/`만 연다: `python -m http.server 8800 --directory web` → http://127.0.0.1:8800/

## 오래 쓰기: 백업과 앱 설치

- **백업:** 오른쪽 아래 파란 쪽지 "설정·백업"에서 JSON으로 내보내고, 가져올 때는 미리보기(거래 수·기간·지금 데이터와의 차이)를 보여준 뒤 동의 체크를 해야 덮어쓴다. 형식이 틀린 파일은 거절하고, 깨진 거래는 빼고 몇 건인지 알려 준다. CSV는 엑셀에서 보는 용도다(복원은 JSON으로).
- **백업 쪽지:** 마지막 백업(없으면 처음 쓴 날) 후 30일이 지나면 지갑 위에 쪽지가 나타난다. "나중에"를 누르면 7일 뒤에 다시 나온다. 샘플 데이터나 빈 지갑에서는 나오지 않는다.
- **저장 용량:** 브라우저 localStorage 한도(약 5MB)를 넘어 저장이 실패하면 알림 창이 뜨고 백업을 권한다. 영수증 사진 썸네일이 용량을 가장 많이 쓴다.
- **PWA(홈 화면 설치·오프라인):** `web/manifest.json`, 아이콘(`web/icons/`), 서비스 워커(`web/sw.js`)가 있다. https 또는 localhost에서 처음 열면 파일 전체(글꼴 포함, 약 11MB)를 캐시해 두어 인터넷 없이도 열린다. 온라인일 때는 항상 최신 파일을 받는다. 브라우저 메뉴의 "앱 설치"/"홈 화면에 추가"로 설치한다. 오프라인에서는 샘플 영수증과 통계 해설은 되지만 브라우저 OCR(엔진을 인터넷에서 내려받음)과 AI 분석은 안 된다.
- 서비스 워커 없이 열려면 주소 뒤에 `?nosw`를 붙인다.

## GitHub Pages 배포

`.github/workflows/pages.yml`이 `master`(또는 `main`)에 `web/` 변경이 push될 때마다 `web/` 폴더만 배포한다. 배포 직전에 `tools/make_precache.py`가 오프라인 캐시 목록(`precache.json`)과 서비스 워커 버전을 갱신한다.
`web/.nojekyll`이 있어 Jekyll 처리 없이 파일이 그대로 올라간다. 저장소 설정(Settings → Pages → Source를 GitHub Actions로)은 처음 한 번만 하면 된다.
모든 경로는 상대 경로라 `https://계정.github.io/저장소이름/` 아래에서도 그대로 동작한다.
샘플 영수증 이미지는 `python tools/make_samples.py`, 아이콘은 `python tools/make_icons.py`로 다시 만들 수 있다(가상의 가게, 실제 영수증 아님).

## 프로젝트 구조

```
server.py            Starlette 서버: web/ 정적 파일 + API
ocr.py, receipt.py   영수증 OCR(gpt-4o-mini)·검산 로직 (한 곳에만 둔다)
insight.py           리포트의 AI 분석
pdf_export.py        PDF 내보내기
app.py 외            기존 wxPython 데스크톱 앱 (보존)
tests/               파이썬 단위 테스트
tools/fetch_fonts.py 글꼴 내려받기
web/
  index.html
  css/               화면별 스타일 (type.css가 글꼴, props/inside/notes가 소품·내용물·메모)
  js/store.js        localStorage 저장소(키 wallet.v1)
  js/wallet.js       지갑 열림/닫힘, 카드 부채꼴
  js/cards/          카드별 기능 6종
  js/props.js, inside.js, notes.js, tip.js   책상 소품, 지갑 속, 메모장, 말풍선
  js/env.js, demo.js 실행 환경 감지(서버/데모), 샘플 영수증·브라우저 OCR
  js/backup.js, dialog.js  설정·백업(JSON/CSV, 백업 쪽지), 공용 대화창
  sw.js, manifest.json, icons/  PWA(오프라인·설치)
  samples/           데모용 가상 영수증 이미지 3장
  fonts/             오프라인 글꼴
```

## API

| 경로 | 설명 |
|---|---|
| `GET /api/status` | 서버 키 설정 여부 (이 응답으로 서버/데모 모드를 구분) |
| `POST /api/scan` | 영수증 이미지(15MB 이하) → 읽은 결과 JSON |
| `POST /api/insight` | 리포트용 AI 분석 |

OpenAI 키는 서버(`.env`)에서만 쓰며 브라우저로 내려가지 않는다. `.env`는 git에 올라가지 않는다.

## 테스트

```bash
python -m unittest tests/test_receipt.py tests/test_ocr.py tests/test_storage.py tests/test_pdf.py tests/test_insight.py
```

## 개인정보와 데이터

- 거래·메모·목표 사진은 브라우저 localStorage에만 있다. 서버로 보내는 것은 스캔할 영수증 이미지와 분석 요청뿐이다.
- 브라우저 데이터를 지우면 가계부도 사라진다. 설정의 JSON 백업으로 미리 저장해 두자.

## 글꼴 (오프라인 동작)

글꼴 파일은 `web/fonts/`에 들어 있고 `web/fonts/fonts.css`의 `@font-face`로 불러온다. 인터넷 연결이 없어도 같은 모습으로 보인다.
모두 **SIL Open Font License 1.1(OFL)** 이라 무료로 사용·재배포할 수 있다. 각 폴더의 `LICENSE.txt`에 원문이 있다.

| 쓰임 | 글꼴 | 라이선스 | 출처 |
|---|---|---|---|
| 제목, 카드 이름 | Noto Serif KR (명조) | OFL 1.1 | Google Fonts / fontsource `@fontsource-variable/noto-serif-kr` 5.3.1 |
| 금액, 숫자 (lining + tabular) | Cormorant Garamond | OFL 1.1 | Cormorant Project Authors / `@fontsource-variable/cormorant-garamond` 5.3.0 |
| 본문, 표 | Pretendard Variable | OFL 1.1 | Kil Hyung-jin, https://github.com/orioncactus/pretendard (npm `pretendard` 1.3.9) |
| 메모, 손글씨 | 나눔손글씨 펜 (Nanum Pen Script) | OFL 1.1 | NHN Corporation / Sandoll, `@fontsource/nanum-pen-script` 5.3.0 |

- 숫자 글꼴은 Playfair Display와 비교해 Cormorant Garamond로 정했다. 내려받은 Playfair 조각에는 `tnum`(고정폭 숫자)이 없어 자리 정렬이 되지 않았고, Cormorant는 `lnum`+`tnum`이 모두 동작했다.
- 고운바탕은 쓰지 않는다. 메모 글꼴은 나눔손글씨 펜 하나로 정했다.
- 파일을 다시 받으려면 `python tools/fetch_fonts.py` (버전은 스크립트에 고정). 한글 글꼴은 unicode-range로 조각나 있어서 파일이 많다(약 11MB).
- 글꼴 지정은 `web/css/type.css` 한 곳에서 한다(토큰: `--f-body`, `--f-serif`, `--f-num`, `--f-hand`).
