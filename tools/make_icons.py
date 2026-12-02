"""PWA 아이콘을 그린다(가죽 반지갑). 결과: web/icons/. 실행: python tools/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "web" / "icons"
S = 4  # 슈퍼샘플링


def draw(size, safe):
    """safe: 내용이 차지할 비율(0~1). 마스커블 아이콘은 가장자리가 잘려도 되도록 0.62 정도로 줄인다."""
    n = size * S
    im = Image.new("RGB", (n, n), (78, 36, 32))
    g = ImageDraw.Draw(im)
    for y in range(n):   # 바탕: 위가 약간 밝은 가죽색
        t = y / n; g.line([(0, y), (n, y)], fill=(int(96 - 30 * t), int(48 - 16 * t), int(40 - 12 * t)))
    c = n / 2; w = n * safe * 0.86; h = w * 0.68
    x0, y0, x1, y1 = c - w / 2, c - h / 2 + n * 0.02, c + w / 2, c + h / 2 + n * 0.02
    r = w * 0.08
    g.rounded_rectangle((x0 + n * .012, y0 + n * .02, x1 + n * .012, y1 + n * .02), r, fill=(34, 16, 12))      # 그림자
    g.rounded_rectangle((x0, y0, x1, y1), r, fill=(122, 58, 48))                                               # 몸통
    g.rounded_rectangle((x0, y0, x1, y0 + h * .46), r, fill=(140, 70, 58))                                     # 덮개
    m = w * 0.045
    g.rounded_rectangle((x0 + m, y0 + m, x1 - m, y1 - m), r * .6, outline=(226, 184, 92), width=max(2, int(n * .006)))   # 금박 박음질
    dash = w * 0.028
    xx = x0 + m * 2
    while xx < x1 - m * 2:   # 덮개 아래 박음질 점선
        g.line([(xx, y0 + h * .46), (min(xx + dash, x1 - m * 2), y0 + h * .46)], fill=(226, 184, 92), width=max(2, int(n * .005))); xx += dash * 2
    cx, cy = x1 - w * .02, y0 + h * .46                                                                          # 금색 잠금쇠
    g.rounded_rectangle((cx - w * .07, cy - h * .09, cx + w * .02, cy + h * .09), w * .018, fill=(224, 176, 70), outline=(150, 108, 30), width=max(1, int(n * .003)))
    # 카드 한 장이 삐져나온 모습
    cw = w * .34; g.rounded_rectangle((x0 + w * .12, y0 - h * .13, x0 + w * .12 + cw, y0 + h * .12), w * .02, fill=(46, 125, 91))
    g.rectangle((x0 + w * .15, y0 - h * .08, x0 + w * .15 + cw * .26, y0 - h * .08 + h * .09), fill=(226, 184, 92))
    g.rounded_rectangle((x0, y0 + h * .12, x1, y1), r, fill=None)
    return im.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    draw(192, .96).save(OUT / "icon-192.png")
    draw(512, .96).save(OUT / "icon-512.png")
    draw(512, .62).save(OUT / "icon-maskable-512.png")
    draw(180, .8).save(OUT / "apple-touch-icon.png")
    print("saved icons")
