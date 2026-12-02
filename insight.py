"""이달의 소비 해설. 거래 원문이 아니라 요약 통계만 받아 gpt-4o-mini로 한 줄 칭호 + 해설 + 조언을 만든다.

OCR과 같은 호출 방식(openai SDK, json_schema strict, 모델은 ocr.MODEL)을 그대로 쓰고, 오류 문구도 ocr._explain을 재사용한다.
"""
import json

import ocr

TONES = {
    "basic": "친근하고 담백한 말투. 과장 없이 사실 위주로.",
    "sillok": "조선왕조실록 사관의 문체. '~하니 ~더라', '왕'(사용자)이 주어. 연호는 payload의 yearLabel, 달은 monthLabel을 그대로 쓰고 지어내지 마세요.",
    "sports": "흥분한 스포츠 중계 캐스터 말투. 소비 패턴을 경기 상황처럼 중계하세요.",
    "coach": "독설을 던지는 냉정한 코치. 말은 매섭지만 사람을 모욕하지 않고, 마지막 조언은 실행 가능하게.",
}

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["title", "body", "advice"],
    "properties": {
        "title": {"type": "string"},   # 한 줄 칭호
        "body": {"type": "string"},    # 2~3문장 해설
        "advice": {"type": "string"},  # 다음 달 조언 한 줄
    },
}

PROMPT = """당신은 가계부 요약 통계를 보고 이번 달 소비를 해설하는 사람입니다. 아래 말투로 쓰세요.
말투: {tone}

규칙:
- title: 이번 달을 한 줄로 요약한 칭호(25자 이내). 예) "퇴근길 편의점 탐험가"
- body: 2~3문장. 통계에서 눈에 띄는 패턴(요일/시간대 쏠림, 지난달 대비 증감, 후회 지출, 자주 간 곳)을 짚으세요.
- advice: 다음 달에 해볼 구체적인 행동 한 문장.
- fixedExpense(월세·구독 등 고정지출)는 소비 습관이 아니므로 '많이 썼다'고 탓하지 말고, 요일/시간대/기분/사용처 통계에서 패턴을 찾으세요.
- 아래 통계에 있는 숫자만 쓰고, 없는 사실은 지어내지 마세요. 금액은 원 단위로 쉽게 읽히게 쓰세요.

통계(JSON):
{stats}"""

MAX_STATS_BYTES = 20_000


def make_insight(stats, tone, api_key, client=None):
    if tone not in TONES:
        raise ocr.OcrError("알 수 없는 해설 말투입니다.")
    raw = json.dumps(stats, ensure_ascii=False)
    if len(raw.encode("utf-8")) > MAX_STATS_BYTES:
        raise ocr.OcrError("통계가 너무 큽니다. 요약 통계만 보내 주세요.")
    if client is None:
        if not api_key:
            raise ocr.OcrError("OpenAI 키가 없습니다. 키를 먼저 설정해 주세요.")
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
    try:
        resp = client.chat.completions.create(
            model=ocr.MODEL,
            temperature=0.8,
            response_format={"type": "json_schema", "json_schema": {"name": "insight", "strict": True, "schema": SCHEMA}},
            messages=[{"role": "user", "content": PROMPT.format(tone=TONES[tone], stats=raw)}],
        )
        data = json.loads(resp.choices[0].message.content)
    except json.JSONDecodeError:
        raise ocr.OcrError("결과를 해석하지 못했습니다. 다시 시도해 주세요.")
    except Exception as e:
        raise ocr.OcrError(ocr._explain(e))
    return {k: str(data.get(k, "")).strip() for k in ("title", "body", "advice")}
