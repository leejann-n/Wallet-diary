"""데모용 샘플 영수증 이미지(가상의 가게)를 그린다. 결과는 web/samples/. 실제 영수증이 아니다.
실행: python tools/make_samples.py   (Windows 맑은 고딕 필요. receipt-1.png는 mock_assets/sample_receipt.png를 쓴다.)"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "web" / "samples"
F = "C:/Windows/Fonts/malgun.ttf"
FB = "C:/Windows/Fonts/malgunbd.ttf"
W = 420

SAMPLES = {
    "receipt-2.png": dict(
        title="달빛 로스터리", sub=["서울시 성동구 성수이로 88", "TEL 02-555-0142"], when="2026-11-30 09:12",
        rows=[("아이스 아메리카노", 2, 9000), ("크루아상", 1, 4200), ("바닐라 라떼", 1, 5500)], vat=1700, total=18700, pay="삼성카드 5678-12**-****-3344"),
    "receipt-3.png": dict(
        title="초록마트 합정점", sub=["서울시 마포구 양화로 45", "TEL 02-333-9876"], when="2026-12-01 18:47",
        rows=[("무항생제 계란 30구", 1, 8900), ("국산 두부 300g", 2, 5200), ("방울토마토 500g", 1, 6900), ("우유 1L", 2, 5600), ("봉지 라면 5입", 1, 4480)], vat=2810, total=31080, pay="현금"),
}


def draw(spec):
    f, fb, fl = ImageFont.truetype(F, 17), ImageFont.truetype(FB, 25), ImageFont.truetype(FB, 24)
    h = 1000
    im = Image.new("RGB", (W, h), (252, 251, 246)); d = ImageDraw.Draw(im)
    ink, soft = (45, 55, 66), (90, 100, 110)
    y = 36
    tw = d.textlength(spec["title"], font=fb); d.text(((W - tw) / 2, y), spec["title"], font=fb, fill=ink); y += 46
    for s in spec["sub"]:
        tw = d.textlength(s, font=f); d.text(((W - tw) / 2, y), s, font=f, fill=soft); y += 26
    dash = "-" * 46
    y += 8; d.text((16, y), dash, font=f, fill=soft); y += 28
    d.text((30, y), "일자  " + spec["when"], font=f, fill=ink); y += 30
    d.text((16, y), dash, font=f, fill=soft); y += 34
    for name, qty, price in spec["rows"]:
        d.text((30, y), name, font=f, fill=ink); y += 28
        d.text((250, y), str(qty), font=f, fill=ink)
        p = f"{price:,}"; d.text((390 - d.textlength(p, font=f), y), p, font=f, fill=ink); y += 32
    d.text((16, y), dash, font=f, fill=soft); y += 30
    d.text((30, y), "부가세", font=f, fill=ink); v = f"{spec['vat']:,}"; d.text((390 - d.textlength(v, font=f), y), v, font=f, fill=ink); y += 40
    d.text((30, y), "합계", font=fl, fill=ink); t = f"{spec['total']:,}"; d.text((390 - d.textlength(t, font=fl), y), t, font=fl, fill=ink); y += 44
    d.text((16, y), dash, font=f, fill=soft); y += 30
    d.text((30, y), spec["pay"], font=f, fill=ink); y += 56
    tw = d.textlength("감사합니다", font=f); d.text(((W - tw) / 2, y), "감사합니다", font=f, fill=soft)
    return im.crop((0, 0, W, y + 44))


if __name__ == "__main__":
    for name, spec in SAMPLES.items():
        draw(spec).save(OUT / name); print("saved", name)
