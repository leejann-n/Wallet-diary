"""지갑 가계부 로컬 서버: web/ 정적 파일 + 영수증 OCR API. 명령 하나로 실행: python server.py

OpenAI 키는 이 서버 안에서만 쓴다. 브라우저로는 '키가 있는지(true/false)'만 내려보낸다.
OCR 로직은 ocr.py / receipt.py를 import해서 그대로 쓴다.
"""
import os
import sys
import tempfile
import threading
import webbrowser
from pathlib import Path

from dotenv import load_dotenv
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env")

import insight  # noqa: E402
import ocr  # noqa: E402
import settings  # noqa: E402

HOST, PORT = "127.0.0.1", int(os.environ.get("PORT", "8765"))
MAX_UPLOAD = 15 * 1024 * 1024


def api_key():
    """.env의 OPENAI_API_KEY를 우선 쓰고, 없으면 기존 데스크톱 앱에 저장해 둔 키를 쓴다."""
    return os.environ.get("OPENAI_API_KEY", "").strip() or settings.load_api_key()


async def status(request):
    return JSONResponse({"key_set": bool(api_key()), "model": ocr.MODEL})


async def scan(request):
    form = await request.form()
    up = form.get("image")
    if up is None or not hasattr(up, "read"):
        return JSONResponse({"error": "이미지 파일을 보내 주세요."}, status_code=400)
    data = await up.read()
    if not data:
        return JSONResponse({"error": "빈 파일입니다."}, status_code=400)
    if len(data) > MAX_UPLOAD:
        return JSONResponse({"error": "파일이 너무 큽니다. 15MB 이하 이미지를 사용해 주세요."}, status_code=413)
    key = api_key()
    if not key:
        return JSONResponse({"error": "서버에 OpenAI 키가 없습니다. .env 파일에 OPENAI_API_KEY=... 를 넣고 서버를 다시 실행해 주세요."},
                            status_code=503)
    fd, tmp = tempfile.mkstemp(suffix=".img")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        from starlette.concurrency import run_in_threadpool
        r = await run_in_threadpool(ocr.read_receipt, tmp, key, None, True)
    except ocr.OcrError as e:
        return JSONResponse({"error": str(e)}, status_code=502)
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass
    return JSONResponse({"receipt": r.to_dict()})


async def explain(request):
    """요약 통계 -> 한 줄 칭호 + 해설 + 조언. 거래 원문은 받지 않는다."""
    try:
        body = await request.json()
    except ValueError:
        return JSONResponse({"error": "요청 형식이 올바르지 않습니다."}, status_code=400)
    key = api_key()
    if not key:
        return JSONResponse({"error": "서버에 OpenAI 키가 없습니다. .env 파일에 OPENAI_API_KEY=... 를 넣어 주세요."}, status_code=503)
    from starlette.concurrency import run_in_threadpool
    try:
        out = await run_in_threadpool(insight.make_insight, body.get("stats") or {}, body.get("tone", "basic"), key)
    except ocr.OcrError as e:
        return JSONResponse({"error": str(e)}, status_code=502)
    return JSONResponse(out)


class NoCache(StaticFiles):
    """화면 파일은 항상 최신본을 받도록 한다(고친 뒤에 예전 화면이 남는 것을 막는다)."""
    def file_response(self, *args, **kwargs):
        r = super().file_response(*args, **kwargs)
        r.headers["Cache-Control"] = "no-cache"
        return r


app = Starlette(routes=[
    Route("/api/status", status),
    Route("/api/scan", scan, methods=["POST"]),
    Route("/api/insight", explain, methods=["POST"]),
    Mount("/", NoCache(directory=ROOT / "web", html=True), name="web"),
])


if __name__ == "__main__":
    import uvicorn
    url = f"http://{HOST}:{PORT}/"
    print(f"지갑 가계부: {url}   (끄려면 Ctrl+C)")
    if not api_key():
        print("알림: OpenAI 키가 없어 영수증 스캔은 동작하지 않습니다. .env에 OPENAI_API_KEY를 넣어 주세요.")
    if "--no-browser" not in sys.argv:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
