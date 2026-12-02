import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from receipt import Item, Receipt  # noqa: E402

try:
    import pdf_export
except ImportError:  # reportlab 미설치
    pdf_export = None


@unittest.skipIf(pdf_export is None, "reportlab이 설치되어 있지 않습니다")
class PdfTest(unittest.TestCase):
    def test_builds_a_pdf(self):
        r = Receipt(store="한솔 문구", date="2026-11-28", total="23,400", supply="21,273", vat="2,127",
                    items=[Item("볼펜", "2", "7,600")], review=["total"])
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "r.pdf"
            pdf_export.build_pdf(r, None, str(out))
            self.assertTrue(out.read_bytes().startswith(b"%PDF"))


if __name__ == "__main__":
    unittest.main()
