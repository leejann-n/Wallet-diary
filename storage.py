"""저장/불러오기. 영수증 한 장 = JSON 하나 + 복사해 둔 이미지 하나."""
import json
import shutil
import uuid
from datetime import datetime
from pathlib import Path

from receipt import Receipt

DEFAULT_ROOT = Path(__file__).resolve().parent / "data"


class Store:
    def __init__(self, root=None):
        self.root = Path(root) if root else DEFAULT_ROOT
        self.records = self.root / "receipts"
        self.images = self.root / "images"

    def save(self, receipt, source_image=None):
        """저장하고 id를 채운 receipt를 돌려준다. source_image를 주면 이미지를 복사해 둔다."""
        self.records.mkdir(parents=True, exist_ok=True)
        self.images.mkdir(parents=True, exist_ok=True)
        if not receipt.id:
            receipt.id = datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:4]
        if source_image:
            src = Path(source_image)
            name = receipt.id + src.suffix.lower()
            if src.resolve() != (self.images / name).resolve():
                shutil.copyfile(src, self.images / name)
            receipt.image = name
        receipt.saved_at = datetime.now().isoformat(timespec="seconds")
        path = self.records / f"{receipt.id}.json"
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(receipt.to_dict(), ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(path)
        return receipt

    def load(self, receipt_id):
        path = self.records / f"{receipt_id}.json"
        return Receipt.from_dict(json.loads(path.read_text(encoding="utf-8")))

    def list(self):
        """최근에 저장한 순서."""
        out = []
        for p in self.records.glob("*.json") if self.records.exists() else []:
            try:
                out.append(Receipt.from_dict(json.loads(p.read_text(encoding="utf-8"))))
            except (OSError, ValueError, TypeError):
                continue  # 깨진 파일은 목록에서 건너뛴다
        return sorted(out, key=lambda r: r.saved_at, reverse=True)

    def image_path(self, receipt):
        if not receipt.image:
            return None
        p = self.images / receipt.image
        return str(p) if p.exists() else None
