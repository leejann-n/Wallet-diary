# 지갑 컨셉 가계부

영수증 OCR 가계부. `python server.py`(또는 `4_run_wallet.bat`)로 서버를 켜고 http://127.0.0.1:8765/ 를 연다.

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
