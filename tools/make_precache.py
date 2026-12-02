"""web/precache.json(오프라인용 파일 목록)을 만들고 sw.js의 VERSION을 내용 해시로 바꾼다.
배포 워크플로가 매번 실행한다. 로컬에서 직접 실행해도 된다: python tools/make_precache.py"""
import hashlib
import json
import re
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
SKIP = {"sw.js", "precache.json", ".nojekyll"}


def main():
    files = sorted(p.relative_to(WEB).as_posix() for p in WEB.rglob("*")
                   if p.is_file() and p.name not in SKIP and not p.name.endswith(".txt"))
    h = hashlib.sha1()
    for f in files:
        h.update(f.encode()); h.update((WEB / f).read_bytes().replace(b"\r\n", b"\n"))
    version = h.hexdigest()[:10]
    (WEB / "precache.json").write_text(json.dumps({"version": version, "files": files}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    sw = WEB / "sw.js"; text = sw.read_text(encoding="utf-8")
    sw.write_text(re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{version}';", text, count=1), encoding="utf-8")
    print(f"precache {len(files)} files, version {version}")


if __name__ == "__main__":
    main()
