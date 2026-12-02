import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PIL import Image  # noqa: E402

import ocr  # noqa: E402


class FakeClient:
    def __init__(self, content=None, error=None):
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))
        self._content, self._error = content, error

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        if self._error:
            raise self._error
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self._content))])


class OcrTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.img = str(Path(self.dir.name) / "r.png")
        Image.new("RGB", (50, 80), "white").save(self.img)

    def tearDown(self):
        self.dir.cleanup()

    def test_model_is_gpt_4o_mini(self):
        self.assertEqual(ocr.MODEL, "gpt-4o-mini")
        client = FakeClient(json.dumps({
            "store": "A", "date": "2026-01-02", "supply": None, "vat": None, "total": 1000,
            "payment": None, "items": [], "uncertain": [],
        }))
        r = ocr.read_receipt(self.img, "key", client=client)
        self.assertEqual(client.calls[0]["model"], "gpt-4o-mini")
        self.assertEqual(r.total, "1,000")
        image_part = client.calls[0]["messages"][0]["content"][1]
        self.assertTrue(image_part["image_url"]["url"].startswith("data:image/jpeg;base64,"))

    def test_missing_key_gives_actionable_message(self):
        with self.assertRaises(ocr.OcrError) as cm:
            ocr.read_receipt(self.img, "")
        self.assertIn("OpenAI 키", str(cm.exception))

    def test_unreadable_image(self):
        bad = Path(self.dir.name) / "x.png"
        bad.write_text("not an image")
        with self.assertRaises(ocr.OcrError):
            ocr.read_receipt(str(bad), "key", client=FakeClient("{}"))

    def test_invalid_json_from_model(self):
        with self.assertRaises(ocr.OcrError):
            ocr.read_receipt(self.img, "key", client=FakeClient("not json"))

    def test_api_error_is_explained(self):
        class AuthenticationError(Exception):
            pass

        with self.assertRaises(ocr.OcrError) as cm:
            ocr.read_receipt(self.img, "key", client=FakeClient(error=AuthenticationError("401")))
        self.assertIn("키", str(cm.exception))

    def test_schema_is_strict_compatible(self):
        def check(node):
            if node.get("type") == "object":
                self.assertFalse(node["additionalProperties"])
                self.assertEqual(set(node["required"]), set(node["properties"]))
                for v in node["properties"].values():
                    check(v)
            if node.get("type") == "array":
                check(node["items"])

        check(ocr.SCHEMA)


class VerifyTest(unittest.TestCase):
    A = {"store": "한솔", "date": "2026-11-28", "supply": None, "vat": None, "total": 23400, "payment": None,
         "items": [{"name": "볼펜", "qty": 2, "price": 7600}], "uncertain": []}

    def test_cross_check_flags_only_disagreements(self):
        b = {**self.A, "transcript": "x", "total": 23500, "items": [{"name": "볼펜", "qty": 3, "price": 7600}]}
        out = ocr.cross_check(self.A, b)
        self.assertEqual(sorted(out["uncertain"]), ["items.0.qty", "total"])
        self.assertEqual(out["total"], 23500)  # 두 번째(옮겨 적은 뒤 뽑은) 결과를 기준으로 삼는다

    def test_cross_check_agreement_adds_nothing(self):
        self.assertEqual(ocr.cross_check(self.A, {**self.A, "transcript": "x"})["uncertain"], [])

    def test_verify_makes_two_calls_and_marks_review(self):
        class Seq(FakeClient):
            def __init__(self, outs):
                super().__init__()
                self.outs = list(outs)

            def _create(self, **kw):
                self.calls.append(kw)
                return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(self.outs.pop(0))))])

        d = tempfile.TemporaryDirectory()
        img = str(Path(d.name) / "r.png")
        Image.new("RGB", (50, 80), "white").save(img)
        client = Seq([self.A, {**self.A, "transcript": "t", "total": 99999}])
        r = ocr.read_receipt(img, "k", client=client, verify=True)
        d.cleanup()
        self.assertEqual(len(client.calls), 2)
        self.assertIn("total", r.review)
        self.assertEqual(r.total, "99,999")


if __name__ == "__main__":
    unittest.main()
