"""정리 결과를 A4 PDF 한 장으로 내보낸다 (reportlab)."""
import os

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

FONT_DIRS = (r"C:\Windows\Fonts", "/usr/share/fonts", "/Library/Fonts", "/System/Library/Fonts")
REGULAR = ("malgun.ttf", "NanumGothic.ttf", "AppleGothic.ttf")
BOLD = ("malgunbd.ttf", "NanumGothicBold.ttf")

INK = colors.HexColor("#1C2630")
PRINT = colors.HexColor("#5E6E7C")
LINE = colors.HexColor("#C4CDD5")
REVIEW = colors.HexColor("#B3261E")
OK = colors.HexColor("#1B7A3D")


class PdfError(Exception):
    pass


def _find(names):
    for d in FONT_DIRS:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return p
    return None


def _register_fonts():
    reg, bold = _find(REGULAR), _find(BOLD)
    if not reg:
        raise PdfError("한글 글꼴(맑은 고딕)을 찾지 못했습니다.")
    pdfmetrics.registerFont(TTFont("R-Regular", reg))
    pdfmetrics.registerFont(TTFont("R-Bold", bold or reg))


def _won(v):
    return f"{v}원" if v else "-"


def build_pdf(receipt, image_path, out_path):
    _register_fonts()
    base = ParagraphStyle("base", fontName="R-Regular", fontSize=10, leading=15, textColor=INK)
    small = ParagraphStyle("small", parent=base, fontSize=8.5, textColor=PRINT)
    h1 = ParagraphStyle("h1", parent=base, fontName="R-Bold", fontSize=18, leading=24)
    big = ParagraphStyle("big", parent=base, fontName="R-Bold", fontSize=16, leading=22)
    right = ParagraphStyle("right", parent=base, alignment=2)

    doc = SimpleDocTemplate(
        out_path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm,
        bottomMargin=16 * mm, title=f"영수증 {receipt.date} {receipt.store}".strip(),
    )
    story = [Paragraph("영수증 정리 결과", h1), Spacer(1, 6 * mm)]

    # 핵심 3가지: 일자, 사용처, 금액
    rows = [
        ["일자", receipt.date or "-"],
        ["사용처", receipt.store or "-"],
        ["최종 결제 금액", _won(receipt.total)],
        ["공급가액", _won(receipt.supply)],
        ["부가세", _won(receipt.vat)],
        ["결제수단", receipt.payment or "-"],
    ]
    if receipt.memo:
        rows.append(["메모", receipt.memo])
    data = [
        [Paragraph(k, small), Paragraph(v, big if k == "최종 결제 금액" else base)] for k, v in rows
    ]
    t = Table(data, colWidths=[34 * mm, None])
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story += [t, Spacer(1, 8 * mm)]

    if receipt.items:
        head = [Paragraph(x, small) for x in ("품목", "수량", "금액")]
        body = [
            [Paragraph(i.name or "-", base), Paragraph(i.qty or "-", right), Paragraph(i.price or "-", right)]
            for i in receipt.items
        ]
        it = Table([head] + body, colWidths=[None, 22 * mm, 34 * mm], repeatRows=1)
        it.setStyle(TableStyle([
            ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        story += [it, Spacer(1, 8 * mm)]

    if receipt.needs_review():
        warn = ParagraphStyle("warn", parent=base, textColor=REVIEW)
        story += [Paragraph("검토가 끝나지 않은 항목이 있습니다. 제출 전에 확인해 주세요.", warn), Spacer(1, 6 * mm)]
    elif receipt.verified:
        ok = ParagraphStyle("ok", parent=base, textColor=OK)
        when = receipt.verified_at.replace("T", " ")[:16]
        story += [Paragraph(f"사람이 영수증과 대조해 확인했습니다. ({when})", ok), Spacer(1, 6 * mm)]

    if image_path and os.path.exists(image_path):
        img = Image(image_path)
        max_w, max_h = 90 * mm, 110 * mm
        scale = min(max_w / img.imageWidth, max_h / img.imageHeight, 1)
        img.drawWidth, img.drawHeight = img.imageWidth * scale, img.imageHeight * scale
        img.hAlign = "LEFT"
        story += [Paragraph("원본 영수증", small), Spacer(1, 2 * mm), img]

    doc.build(story)
    return out_path
