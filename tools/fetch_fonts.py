"""web/fonts 로 폰트를 내려받는다(한 번만 실행). 출처·라이선스는 README.md 참고."""
import re, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "web" / "fonts"
CDN = "https://cdn.jsdelivr.net/npm/"
PKGS = [  # (폴더, 패키지, css 파일)
    ("noto-serif-kr", "@fontsource-variable/noto-serif-kr@5.3.1", "wght.css"),
    ("nanum-pen", "@fontsource/nanum-pen-script@5.3.0", "400.css"),
    ("cormorant", "@fontsource-variable/cormorant-garamond@5.3.0", "wght.css"),
]

def get(url): return urllib.request.urlopen(url, timeout=60).read()

css_out = ["/* 자동 생성: tools/fetch_fonts.py (fontsource 패키지의 @font-face를 로컬 경로로 바꾼 것) */"]
for folder, pkg, css in PKGS:
    d = ROOT / folder; d.mkdir(parents=True, exist_ok=True)
    text = get(CDN + pkg + "/" + css).decode()
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    names = set(re.findall(r"url\(\./files/([^)]+?\.woff2)\)", text))
    for n in sorted(names):
        f = d / n
        if not f.exists(): f.write_bytes(get(CDN + pkg + "/files/" + n))
    try: (d / "LICENSE.txt").write_bytes(get(CDN + pkg + "/LICENSE"))
    except Exception as e: print("license?", pkg, e)
    # woff 폴백 제거, woff2만 사용
    text = re.sub(r",\s*url\(\./files/[^)]+?\.woff\)\s*format\(['\"]woff['\"]\)", "", text)
    text = re.sub(r"url\(\./files/([^)]+?)\)", rf"url(./{folder}/\1)", text)
    if folder == 'nanum-pen': text = text.replace('font-display: swap;', 'font-display: swap; size-adjust: 122%;')
    css_out.append(text.strip())
    print(folder, len(names), "files")

p = ROOT / "pretendard"; p.mkdir(exist_ok=True)
f = p / "PretendardVariable.woff2"
if not f.exists(): f.write_bytes(get(CDN + "pretendard@1.3.9/dist/web/variable/woff2/PretendardVariable.woff2"))
(p / "LICENSE.txt").write_bytes(get(CDN + "pretendard@1.3.9/dist/LICENSE.txt"))
css_out.append("@font-face{font-family:'Pretendard Variable';font-weight:45 920;font-style:normal;font-display:swap;src:url(./pretendard/PretendardVariable.woff2) format('woff2-variations')}")
(ROOT / "fonts.css").write_text("\n".join(css_out) + "\n", encoding="utf-8")
print("done")
