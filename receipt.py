"""영수증 데이터 모델과 '검토 필요' 판정. 화면/네트워크와 무관한 순수 로직."""
import re
from dataclasses import asdict, dataclass, field
from datetime import datetime

FIELD_KEYS = ("store", "date", "supply", "vat", "total", "payment", "memo")
REQUIRED = ("store", "date", "total")
ITEM_KEYS = ("name", "qty", "price")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def to_int(text):
    digits = "".join(c for c in str(text or "") if c.isdigit())
    return int(digits) if digits else 0


def fmt_won(value):
    """정수/숫자 문자열 -> '23,400'. 값이 없으면 빈 문자열."""
    if value is None or value == "":
        return ""
    return f"{to_int(value):,}"


@dataclass
class Item:
    name: str = ""
    qty: str = ""
    price: str = ""
    review: list = field(default_factory=list)  # 확실하지 않은 칸: "name" | "qty" | "price"
    checked: bool = False                       # 사람이 이 품목을 눈으로 확인했다


@dataclass
class Receipt:
    store: str = ""      # 사용처
    date: str = ""       # 일자 YYYY-MM-DD
    supply: str = ""     # 공급가액 (세전)
    vat: str = ""        # 부가세
    total: str = ""      # 최종 결제 금액
    payment: str = ""
    memo: str = ""
    items: list = field(default_factory=list)
    review: list = field(default_factory=list)  # 검토가 필요한 항목 키
    checked: list = field(default_factory=list)  # 그중 사람이 확인(체크)한 항목 키
    verified: bool = False   # '확인 완료'를 눌렀다
    verified_at: str = ""
    image: str = ""      # 저장된 이미지 파일명
    id: str = ""
    saved_at: str = ""

    def to_dict(self):
        return asdict(self)

    @classmethod
    def from_dict(cls, d):
        items = [Item(**i) for i in d.get("items", [])]
        data = {k: v for k, v in d.items() if k != "items" and k in cls.__dataclass_fields__}
        return cls(items=items, **data)

    def items_sum(self):
        return sum(to_int(i.price) for i in self.items)

    def flagged_count(self):
        """검토 표시가 붙은 항목 수. 품목은 한 줄을 하나로 센다."""
        return len(self.review) + sum(1 for i in self.items if i.review)

    def pending_count(self):
        """검토 표시가 붙었지만 아직 체크하지 않은 항목 수."""
        return (
            len([k for k in self.review if k not in self.checked])
            + sum(1 for i in self.items if i.review and not i.checked)
        )

    def needs_review(self):
        return self.flagged_count() > 0 and not self.verified

    def status(self):
        """'verified'(검수 완료) | 'review'(검수 필요) | 'clean'(검토 표시 없음)"""
        if self.verified:
            return "verified"
        return "review" if self.flagged_count() else "clean"

    def verify(self, now=None):
        """모든 표시 항목을 체크했을 때만 '확인 완료'로 만든다."""
        if self.pending_count():
            raise ValueError("체크하지 않은 항목이 남아 있습니다.")
        self.verified = True
        self.verified_at = (now or datetime.now()).isoformat(timespec="seconds")


def _add(flags, key):
    if key not in flags:
        flags.append(key)


def apply_checks(r):
    """비어 있거나 서로 맞지 않는 값에 '검토 필요'를 붙인다. 모델이 이미 붙인 표시는 유지한다."""
    for key in REQUIRED:
        if not getattr(r, key).strip():
            _add(r.review, key)
    if r.date and not DATE_RE.match(r.date):
        _add(r.review, "date")
    if r.supply and r.vat and r.total:
        if to_int(r.supply) + to_int(r.vat) != to_int(r.total):
            for key in ("supply", "vat", "total"):
                _add(r.review, key)
    if r.total and any(i.price for i in r.items):
        s, t = r.items_sum(), to_int(r.total)
        if s != t and not (r.supply and s == to_int(r.supply)):
            _add(r.review, "total")
    return r


def from_model_output(data):
    """OCR 모델의 JSON 결과 -> Receipt. data['uncertain']은 '필드' 또는 'items.N.칸' 목록."""
    def s(v):
        return "" if v is None else str(v).strip()

    items = [
        Item(name=s(i.get("name")), qty=s(i.get("qty")), price=fmt_won(i.get("price")))
        for i in data.get("items") or []
    ]
    r = Receipt(
        store=s(data.get("store")),
        date=s(data.get("date")),
        supply=fmt_won(data.get("supply")),
        vat=fmt_won(data.get("vat")),
        total=fmt_won(data.get("total")),
        payment=s(data.get("payment")),
        items=items,
    )
    for key in data.get("uncertain") or []:
        parts = str(key).split(".")
        if len(parts) == 1 and parts[0] in FIELD_KEYS:
            _add(r.review, parts[0])
        elif len(parts) == 3 and parts[0] == "items" and parts[2] in ITEM_KEYS and parts[1].isdigit():
            idx = int(parts[1])
            if idx < len(items):
                _add(items[idx].review, parts[2])
    return apply_checks(r)
