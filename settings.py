"""OpenAI 키 보관. 사용자 설정 폴더(%APPDATA%\\receipt-ocr\\settings.json)에 평문으로 저장한다."""
import json
import os
from pathlib import Path


def _path():
    base = os.environ.get("APPDATA") or str(Path.home())
    return Path(base) / "receipt-ocr" / "settings.json"


def load_api_key():
    try:
        key = json.loads(_path().read_text(encoding="utf-8")).get("openai_api_key", "")
    except (OSError, ValueError):
        key = ""
    return key or os.environ.get("OPENAI_API_KEY", "")


def save_api_key(key):
    p = _path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps({"openai_api_key": key}), encoding="utf-8")
