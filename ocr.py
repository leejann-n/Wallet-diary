"""OpenAI(gpt-4o-mini)로 영수증 이미지를 읽어 Receipt로 돌려준다."""
import base64
import io
import json

from PIL import Image

from receipt import from_model_output

MODEL = "gpt-4o-mini"  # 요구사항: 반드시 gpt-4o-mini
MAX_SIDE = 2000

_NULL_STR = {"type": ["string", "null"]}
_NULL_INT = {"type": ["integer", "null"]}

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["store", "date", "supply", "vat", "total", "payment", "items", "uncertain"],
    "properties": {
        "store": _NULL_STR,
        "date": _NULL_STR,
        "supply": _NULL_INT,
        "vat": _NULL_INT,
        "total": _NULL_INT,
        "payment": _NULL_STR,
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["name", "qty", "price"],
                "properties": {"name": _NULL_STR, "qty": _NULL_INT, "price": _NULL_INT},
            },
        },
        "uncertain": {"type": "array", "items": {"type": "string"}},
    },
}

PROMPT = """영수증 사진을 읽고 JSON으로만 답하세요.
- store: 사용처(상호명). date: 사용 일자를 YYYY-MM-DD로. 연도가 보이지 않으면 null.
- total: 손님이 실제로 낸 최종 결제 금액(받을 금액/결제 금액). 소계, 할인 전 금액, 받은 돈, 거스름돈과 구분하세요.
- supply: 공급가액(세전 금액). vat: 부가세. 영수증에 없으면 null.
- items: 품목별 name, qty(수량), price(그 품목의 금액 합계, 단가 아님).
- 보이는 글자를 그대로 옮기고, 읽을 수 없거나 확실하지 않은 값은 추측하지 말고 null로 두세요. 확실하지 않은 값(null 포함)은 uncertain에 적으세요.
  uncertain 형식: "store" "date" "supply" "vat" "total" "payment" 또는 "items.0.qty"처럼 "items.순번.칸"(순번은 0부터, 칸은 name/qty/price).
- 금액은 쉼표 없는 정수(원)."""


class OcrError(Exception):
    """사용자에게 그대로 보여 줄 수 있는 문구를 담는다."""


def encode_image(path):
    with Image.open(path) as im:
        im = im.convert("RGB")
        im.thumbnail((MAX_SIDE, MAX_SIDE))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


SCHEMA_B = {
    **SCHEMA,
    "required": ["transcript", *SCHEMA["required"]],
    "properties": {"transcript": {"type": "string"}, **SCHEMA["properties"]},
}
PROMPT_B = (
    "먼저 영수증에 인쇄된 글자를 위에서 아래로 한 줄도 빼지 말고 그대로 transcript에 옮겨 적으세요"
    "(숫자 자릿수와 쉼표 위치를 특히 정확히). 그다음 아래 규칙으로 transcript에서만 값을 뽑으세요.\n" + PROMPT
)


def _norm(v):
    return "".join(str(v if v is not None else "").split())


def cross_check(a, b):
    """두 번 읽은 결과를 대조한다. 서로 다른 값은 uncertain에 올려 '검토 필요'가 되게 한다. b를 기준으로 삼는다."""
    unsure = list(b.get("uncertain") or [])

    def add(k):
        if k not in unsure:
            unsure.append(k)

    for k in ("store", "date", "supply", "vat", "total", "payment"):
        if _norm(a.get(k)) != _norm(b.get(k)):
            add(k)
    a_items, b_items = a.get("items") or [], b.get("items") or []
    for idx, item in enumerate(b_items):
        other = a_items[idx] if idx < len(a_items) else None
        for col in ("name", "qty", "price"):
            if other is None or _norm(other.get(col)) != _norm(item.get(col)):
                add(f"items.{idx}.{col}")
    if len(a_items) != len(b_items):
        add("total")
    return {**b, "uncertain": unsure}


def _ask(client, url, prompt, schema):
    resp = client.chat.completions.create(
        model=MODEL,
        temperature=0,
        response_format={"type": "json_schema", "json_schema": {"name": "receipt", "strict": True, "schema": schema}},
        messages=[{
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": url, "detail": "high"}},
            ],
        }],
    )
    return json.loads(resp.choices[0].message.content)


def read_receipt(image_path, api_key, client=None, verify=False):
    """verify=True면 두 가지 방식으로 두 번 읽어 서로 다른 값을 '검토 필요'로 돌린다(호출 2번)."""
    if client is None:
        if not api_key:
            raise OcrError("OpenAI 키가 없습니다. 키를 먼저 설정해 주세요.")
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
    try:
        url = encode_image(image_path)
    except Exception:
        raise OcrError("이미지를 열 수 없습니다. JPG 또는 PNG 파일인지 확인해 주세요.")
    try:
        data = _ask(client, url, PROMPT, SCHEMA)
        if verify:
            data = cross_check(data, _ask(client, url, PROMPT_B, SCHEMA_B))
    except json.JSONDecodeError:
        raise OcrError("결과를 해석하지 못했습니다. 다시 읽어 주세요.")
    except Exception as e:
        raise OcrError(_explain(e))
    return from_model_output(data)


def _explain(e):
    name = type(e).__name__
    if name == "AuthenticationError":
        return "OpenAI 키가 올바르지 않습니다. 키를 다시 확인해 주세요."
    if name == "RateLimitError":
        return "요청이 너무 많거나 사용 한도를 넘었습니다. 잠시 뒤 다시 시도해 주세요."
    if name in ("APIConnectionError", "APITimeoutError"):
        return "OpenAI에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요."
    return f"영수증을 읽지 못했습니다: {e}"
