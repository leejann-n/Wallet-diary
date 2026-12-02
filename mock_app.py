"""레이아웃 확인용 목업. OCR/API 없이 샘플 영수증과 샘플 결과로 화면을 띄운다.

실행: python mock_app.py
- 시작하면 샘플 영수증이 열려 있다. '읽기 시작'을 누르면 샘플 결과가 채워진다(1초 뒤).
- 최종 금액과 젤 볼펜 줄에 '검토 필요'(빨강)가 붙고 체크박스가 나타난다. 영수증과 대조해 모두 체크하면
  '확인 완료'가 켜지고, 누르면 초록으로 바뀌며 왼쪽 목록에도 반영된다.
- 왼쪽 목록에는 예시로 검수 필요/검수 완료/표시 없음 영수증이 하나씩 들어 있다.
- 저장/다시 열기/PDF 내보내기는 실제로 동작한다 (저장 위치: mock_data 폴더).
"""
import os
import time

import wx
from PIL import Image, ImageDraw, ImageFont

from app import MainFrame
from receipt import Item, Receipt, from_model_output
from storage import Store

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLE = os.path.join(HERE, "mock_assets", "sample_receipt.png")
FONTS = (r"C:\Windows\Fonts\malgun.ttf", r"C:\Windows\Fonts\NotoSansKR-VF.ttf")
FONTS_BOLD = (r"C:\Windows\Fonts\malgunbd.ttf",) + FONTS

ROWS = [
    ("A4 복사용지 500매", "1", "9,900"),
    ("젤 볼펜 0.5 (3입)", "2", "7,600"),
    ("포스트잇 3x3", "1", "3,800"),
    ("스테이플러 심", "1", "2,100"),
]

# 실제 OCR 결과(ocr.read_receipt가 돌려주는 JSON)와 같은 모양
FAKE_MODEL_OUTPUT = {
    "store": "한솔 문구",
    "date": "2026-11-28",
    "supply": 21273,
    "vat": 2127,   # 공급가액 + 부가세 = 23,400
    "total": 23400,
    "payment": "신용카드",
    "items": [
        {"name": "A4 복사용지 500매", "qty": 1, "price": 9900},
        {"name": "젤 볼펜 0.5 (3입)", "qty": 2, "price": 7600},
        {"name": "포스트잇 3x3", "qty": 1, "price": 3800},
        {"name": "스테이플러 심", "qty": 1, "price": 2100},
    ],
    "uncertain": ["total", "items.1.qty"],
}


def fake_reader(path, api_key):
    time.sleep(1)
    return from_model_output(FAKE_MODEL_OUTPUT)


def seed(store, image):
    """목록 색을 한눈에 보도록 예시 영수증을 한 번만 넣어 둔다."""
    if store.list():
        return
    base = dict(supply="", vat="", payment="신용카드", items=[Item("예시 품목", "1", "5,000")])
    store.save(Receipt(store="청춘 분식", date="2026-11-30", total="5,000", review=["total"], **base), image)
    store.save(Receipt(store="새벽 커피", date="2026-11-29", total="5,000", review=["date"], checked=["date"],
                       verified=True, verified_at="2026-12-01T10:20:00", **base), image)
    store.save(Receipt(store="한빛 주유소", date="2026-11-27", total="5,000", **base), image)


def _font(paths, size):
    for p in paths:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def make_sample():
    """감열지 느낌의 샘플 영수증을 그린다 (이미 있으면 그대로 쓴다)."""
    if os.path.exists(SAMPLE):
        return SAMPLE
    os.makedirs(os.path.dirname(SAMPLE), exist_ok=True)
    w, h = 420, 700
    img = Image.new("RGB", (w, h), (252, 252, 250))
    d = ImageDraw.Draw(img)
    ink = (60, 68, 76)
    body, big = _font(FONTS, 17), _font(FONTS_BOLD, 24)

    def center(text, y, f):
        d.text(((w - d.textlength(text, font=f)) / 2, y), text, font=f, fill=ink)

    def line(y):
        for x in range(30, w - 30, 8):
            d.line((x, y, x + 4, y), fill=ink, width=1)

    center("한솔 문구", 36, big)
    center("서울시 마포구 월드컵북로 21", 76, body)
    center("TEL 02-123-4567", 100, body)
    line(140)
    d.text((30, 156), "일자  2026-11-28 14:32", font=body, fill=ink)
    line(194)
    y = 210
    for name, qty, price in ROWS:
        d.text((30, y), name, font=body, fill=ink)
        y += 26
        d.text((250, y), qty, font=body, fill=ink)
        d.text((w - 30 - d.textlength(price, font=body), y), price, font=body, fill=ink)
        y += 36
    line(y + 4)
    y += 22
    for label, val in (("부가세", "2,127"), ("합계", "23,400")):
        f = big if label == "합계" else body
        d.text((30, y), label, font=f, fill=ink)
        d.text((w - 30 - d.textlength(val, font=f), y), val, font=f, fill=ink)
        y += 40
    line(y + 4)
    d.text((30, y + 20), "신용카드  1234-56**-****-7890", font=body, fill=ink)
    center("감사합니다", h - 50, body)
    img.save(SAMPLE)
    return SAMPLE


if __name__ == "__main__":
    sample = make_sample()
    app = wx.App()
    store = Store(os.path.join(HERE, "mock_data"))
    seed(store, sample)
    frame = MainFrame(reader=fake_reader, store=store, api_key="mock")
    frame.open_path(sample)
    frame.SetStatusText("목업입니다. '읽기 시작'을 누르면 샘플 결과가 채워집니다.")
    frame.Show()
    app.MainLoop()
