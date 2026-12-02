import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from receipt import Item, Receipt, from_model_output, fmt_won, to_int  # noqa: E402

GOOD = {
    "store": "한솔 문구", "date": "2026-11-28", "supply": 21273, "vat": 2127, "total": 23400,
    "payment": "신용카드",
    "items": [{"name": "복사용지", "qty": 1, "price": 9900}, {"name": "볼펜", "qty": 2, "price": 13500}],
    "uncertain": [],
}


class ReceiptTest(unittest.TestCase):
    def test_money_helpers(self):
        self.assertEqual(to_int("23,400원"), 23400)
        self.assertEqual(fmt_won(23400), "23,400")
        self.assertEqual(fmt_won(None), "")

    def test_clean_result_has_no_review(self):
        r = from_model_output(GOOD)
        self.assertEqual(r.total, "23,400")
        self.assertEqual(r.review, [])
        self.assertFalse(r.needs_review())

    def test_missing_required_fields_are_flagged(self):
        r = from_model_output({**GOOD, "store": None, "date": None, "total": None})
        self.assertEqual(set(r.review), {"store", "date", "total"})

    def test_supply_plus_vat_must_equal_total(self):
        r = from_model_output({**GOOD, "vat": 3000})
        self.assertTrue({"supply", "vat", "total"} <= set(r.review))

    def test_items_sum_mismatch_flags_total(self):
        bad = {**GOOD, "items": [{"name": "복사용지", "qty": 1, "price": 9900}]}
        self.assertIn("total", from_model_output(bad).review)

    def test_items_sum_equal_to_supply_is_ok(self):
        ok = {**GOOD, "items": [{"name": "a", "qty": 1, "price": 21273}]}
        self.assertNotIn("total", from_model_output(ok).review)

    def test_bad_date_format_is_flagged(self):
        self.assertIn("date", from_model_output({**GOOD, "date": "11/28"}).review)

    def test_model_uncertain_marks_fields_and_item_cells(self):
        r = from_model_output({**GOOD, "uncertain": ["payment", "items.1.qty", "items.9.qty", "bogus"]})
        self.assertEqual(r.review, ["payment"])
        self.assertEqual(r.items[1].review, ["qty"])
        self.assertTrue(r.needs_review())

    def test_roundtrip_dict(self):
        r = from_model_output({**GOOD, "uncertain": ["items.0.name"]})
        self.assertEqual(Receipt.from_dict(r.to_dict()), r)

    def test_verify_requires_every_flagged_item_to_be_checked(self):
        r = from_model_output({**GOOD, "uncertain": ["payment", "items.1.qty"]})
        self.assertEqual((r.flagged_count(), r.pending_count(), r.status()), (2, 2, "review"))
        with self.assertRaises(ValueError):
            r.verify()
        self.assertFalse(r.verified)
        r.checked.append("payment")
        self.assertEqual(r.pending_count(), 1)
        r.items[1].checked = True
        self.assertEqual(r.pending_count(), 0)
        r.verify()
        self.assertTrue(r.verified and r.verified_at)
        self.assertEqual(r.status(), "verified")
        self.assertFalse(r.needs_review())

    def test_clean_receipt_status(self):
        self.assertEqual(from_model_output(GOOD).status(), "clean")

    def test_old_records_without_check_fields_still_load(self):
        old = {"store": "A", "items": [{"name": "x", "qty": "1", "price": "100", "review": ["qty"]}], "review": ["store"]}
        r = Receipt.from_dict(old)
        self.assertEqual((r.status(), r.pending_count()), ("review", 2))
        self.assertIsInstance(r.items[0], Item)


if __name__ == "__main__":
    unittest.main()
