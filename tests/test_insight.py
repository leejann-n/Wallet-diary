import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import insight  # noqa: E402
import ocr  # noqa: E402


class Fake:
    def __init__(self, content=None, error=None):
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))
        self._c, self._e = content, error

    def _create(self, **kw):
        self.calls.append(kw)
        if self._e:
            raise self._e
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self._c))])


OK = json.dumps({"title": "편의점 탐험가", "body": "화요일에 많이 썼어요.", "advice": "화요일엔 걸어서 퇴근해 보세요."})


class InsightTest(unittest.TestCase):
    def test_uses_same_model_and_returns_three_fields(self):
        c = Fake(OK)
        out = insight.make_insight({"totalExpense": 1000}, "basic", "k", client=c)
        self.assertEqual(c.calls[0]["model"], ocr.MODEL)
        self.assertEqual(set(out), {"title", "body", "advice"})

    def test_tone_text_and_stats_reach_the_prompt_but_nothing_else(self):
        c = Fake(OK)
        insight.make_insight({"month": "2026-11"}, "sillok", "k", client=c)
        text = c.calls[0]["messages"][0]["content"]
        self.assertIn("조선왕조실록", text)
        self.assertIn("2026-11", text)

    def test_bad_tone_and_oversized_stats_are_rejected(self):
        with self.assertRaises(ocr.OcrError):
            insight.make_insight({}, "nope", "k", client=Fake(OK))
        with self.assertRaises(ocr.OcrError):
            insight.make_insight({"x": "가" * 30000}, "basic", "k", client=Fake(OK))

    def test_missing_key_and_api_errors_become_messages(self):
        with self.assertRaises(ocr.OcrError):
            insight.make_insight({}, "basic", "")
        class AuthenticationError(Exception):
            pass
        with self.assertRaises(ocr.OcrError) as cm:
            insight.make_insight({}, "basic", "k", client=Fake(error=AuthenticationError("x")))
        self.assertIn("키", str(cm.exception))


if __name__ == "__main__":
    unittest.main()
