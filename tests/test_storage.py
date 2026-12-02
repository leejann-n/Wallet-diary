import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from receipt import Item, Receipt  # noqa: E402
from storage import Store  # noqa: E402


class StorageTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.dir.name) / "data")
        self.img = Path(self.dir.name) / "src.png"
        self.img.write_bytes(b"png")

    def tearDown(self):
        self.dir.cleanup()

    def test_save_and_reopen_keeps_review_flags(self):
        r = Receipt(store="한솔", date="2026-11-28", total="23,400", review=["total"],
                    items=[Item("볼펜", "2", "7,600", ["qty"])])
        saved = self.store.save(r, source_image=str(self.img))
        self.assertTrue(saved.id)
        loaded = self.store.load(saved.id)
        self.assertEqual(loaded.review, ["total"])
        self.assertEqual(loaded.items[0].review, ["qty"])
        self.assertTrue(Path(self.store.image_path(loaded)).exists())

    def test_verified_state_survives_reopen(self):
        r = Receipt(store="A", review=["store"], checked=["store"], items=[Item("x", "1", "1", ["qty"], True)])
        r.verify()
        loaded = self.store.load(self.store.save(r).id)
        self.assertTrue(loaded.verified and loaded.verified_at)
        self.assertEqual(loaded.checked, ["store"])
        self.assertTrue(loaded.items[0].checked)
        self.assertEqual(loaded.status(), "verified")

    def test_resave_keeps_id_and_updates(self):
        saved = self.store.save(Receipt(store="A"), source_image=str(self.img))
        saved.store = "B"
        again = self.store.save(saved, source_image=self.store.image_path(saved))
        self.assertEqual(again.id, saved.id)
        self.assertEqual(len(self.store.list()), 1)
        self.assertEqual(self.store.load(saved.id).store, "B")

    def test_list_skips_broken_files_and_empty_dir(self):
        self.assertEqual(self.store.list(), [])
        self.store.save(Receipt(store="A"))
        (self.store.records / "broken.json").write_text("{oops")
        self.assertEqual([r.store for r in self.store.list()], ["A"])


if __name__ == "__main__":
    unittest.main()
