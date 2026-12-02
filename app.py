"""영수증 정리 - 메인 화면.

흐름: 영수증 열기 -> 읽기 시작(OCR) -> 검토 표시가 붙은 항목을 영수증과 대조해 체크 -> 확인 완료 -> 저장 / PDF.
왼쪽 목록에서 저장한 영수증을 다시 열 수 있다. 검수 필요는 빨강, 검수 완료는 초록.
"""
import re
import threading

import wx

import ocr
import settings
import theme
from items_panel import ItemsPanel
from receipt import Item, Receipt
from storage import Store

LABELS = {
    "store": "사용처",
    "date": "일자",
    "total": "최종 금액",
    "supply": "공급가액",
    "vat": "부가세",
    "payment": "결제수단",
    "memo": "메모",
}


class ReceiptView(wx.Panel):
    """영수증 이미지를 회색 바탕 위에 맞춰 그린다. 비어 있을 때는 할 일을 안내한다."""

    def __init__(self, parent, on_file):
        super().__init__(parent)
        self.SetBackgroundStyle(wx.BG_STYLE_PAINT)
        self.image = None
        self.Bind(wx.EVT_PAINT, self._paint)
        self.Bind(wx.EVT_SIZE, lambda e: (self.Refresh(), e.Skip()))
        self.SetDropTarget(_Drop(on_file))

    def load(self, path):
        img = wx.Image(path)
        if not img.IsOk():
            return False
        self.image = img
        self.Refresh()
        return True

    def _paint(self, _):
        dc = wx.AutoBufferedPaintDC(self)
        w, h = self.GetClientSize()
        dc.SetBackground(wx.Brush(theme.DESK))
        dc.Clear()
        if self.image is None:
            self._paint_empty(dc, w, h)
            return
        pad = theme.GAP_L
        iw, ih = self.image.GetSize()
        scale = min((w - pad * 2) / iw, (h - pad * 2) / ih, 1.0)
        sw, sh = max(1, int(iw * scale)), max(1, int(ih * scale))
        bmp = wx.Bitmap(self.image.Scale(sw, sh, wx.IMAGE_QUALITY_HIGH))
        x, y = (w - sw) // 2, (h - sh) // 2
        dc.SetPen(wx.TRANSPARENT_PEN)
        dc.SetBrush(wx.Brush(theme.LINE))
        dc.DrawRectangle(x + 2, y + 3, sw, sh)
        dc.DrawBitmap(bmp, x, y)

    def _paint_empty(self, dc, w, h):
        dc.SetFont(theme.font(13, wx.FONTWEIGHT_MEDIUM))
        dc.SetTextForeground(theme.INK)
        title = "영수증 이미지를 여기로 끌어 놓으세요"
        tw, th = dc.GetTextExtent(title)
        dc.DrawText(title, (w - tw) // 2, h // 2 - th)
        dc.SetFont(theme.HINT())
        dc.SetTextForeground(theme.PRINT)
        hint = "또는 위의 '영수증 열기'를 누르세요. JPG, PNG를 읽을 수 있습니다."
        hw, _ = dc.GetTextExtent(hint)
        dc.DrawText(hint, (w - hw) // 2, h // 2 + th // 2)


class _Drop(wx.FileDropTarget):
    def __init__(self, on_file):
        super().__init__()
        self.on_file = on_file

    def OnDropFiles(self, x, y, names):
        if names:
            self.on_file(names[0])
        return True


class ReceiptList(wx.Panel):
    """왼쪽 목록. 검수 필요는 빨간 배경, 검수 완료는 초록 배경. 누르면 그 영수증을 연다."""

    STATUS = {
        "review": ("검수 필요", theme.REVIEW, theme.REVIEW_BG),
        "verified": ("검수 완료", theme.OK, theme.OK_BG),
        "clean": ("", theme.PRINT, theme.PANEL),
    }

    def __init__(self, parent, on_select):
        super().__init__(parent)
        self.SetBackgroundColour(theme.PANEL)
        self.on_select = on_select
        title = wx.StaticText(self, label="저장된 영수증")
        title.SetFont(theme.font(10, wx.FONTWEIGHT_MEDIUM))
        title.SetForegroundColour(theme.PRINT)
        self.empty = wx.StaticText(self, label="아직 저장한 영수증이\n없습니다.")
        self.empty.SetFont(theme.HINT())
        self.empty.SetForegroundColour(theme.PRINT)
        self.scroll = wx.ScrolledWindow(self, style=wx.VSCROLL)
        self.scroll.SetBackgroundColour(theme.PANEL)
        self.scroll.SetScrollRate(0, 10)
        self.box = wx.BoxSizer(wx.VERTICAL)
        self.scroll.SetSizer(self.box)
        col = wx.BoxSizer(wx.VERTICAL)
        col.Add(title, 0, wx.ALL, theme.GAP_M)
        col.Add(self.empty, 0, wx.LEFT | wx.RIGHT, theme.GAP_M)
        col.Add(self.scroll, 1, wx.EXPAND)
        self.SetSizer(col)

    def set_receipts(self, receipts, selected_id=None):
        self.box.Clear(delete_windows=True)
        self.empty.Show(not receipts)
        for r in receipts:
            self.box.Add(self._entry(r, r.id == selected_id), 0, wx.EXPAND | wx.BOTTOM, 1)
        self.scroll.FitInside()
        self.Layout()

    def _entry(self, r, selected):
        label, color, bg = self.STATUS[r.status()]
        p = wx.Panel(self.scroll)
        p.SetBackgroundColour(bg)
        strip = wx.Panel(p, size=(4, -1))
        strip.SetBackgroundColour(theme.INK if selected else bg)
        store = wx.StaticText(p, label=r.store or "(사용처 없음)")
        store.SetFont(theme.font(11, wx.FONTWEIGHT_MEDIUM))
        store.SetForegroundColour(theme.INK)
        state = wx.StaticText(p, label=label)
        state.SetFont(theme.font(9, wx.FONTWEIGHT_MEDIUM))
        state.SetForegroundColour(color)
        date = wx.StaticText(p, label=r.date or "-")
        total = wx.StaticText(p, label=(r.total + "원") if r.total else "-")
        for t in (date, total):
            t.SetFont(theme.HINT())
            t.SetForegroundColour(theme.PRINT)
        top = wx.BoxSizer(wx.HORIZONTAL)
        top.Add(store, 1, wx.EXPAND)
        top.Add(state, 0, wx.LEFT, theme.GAP_S)
        bottom = wx.BoxSizer(wx.HORIZONTAL)
        bottom.Add(date, 1)
        bottom.Add(total, 0)
        inner = wx.BoxSizer(wx.VERTICAL)
        inner.Add(top, 0, wx.EXPAND)
        inner.Add(bottom, 0, wx.EXPAND | wx.TOP, 2)
        row = wx.BoxSizer(wx.HORIZONTAL)
        row.Add(strip, 0, wx.EXPAND)
        row.Add(inner, 1, wx.EXPAND | wx.ALL, theme.GAP_M)
        p.SetSizer(row)
        for w in (p, store, state, date, total):
            w.Bind(wx.EVT_LEFT_DOWN, lambda e, r=r: self.on_select(r))
            w.SetCursor(wx.Cursor(wx.CURSOR_HAND))
        return p


class FieldRow(wx.Panel):
    """라벨 + 값 입력. 검토 표시가 붙으면 체크박스가 나타난다.

    빨강 = 검토 필요, 체크하면 초록 = 확인함. 값을 고쳐도 표시는 저절로 사라지지 않는다(체크로만 확인).
    """

    def __init__(self, parent, label, big=False, on_change=None):
        super().__init__(parent)
        self.SetBackgroundColour(theme.PANEL)
        self.review = False
        self.checked = False
        self.locked = False
        self.on_change = on_change or (lambda: None)
        self._loading = False

        self.bar = wx.Panel(self, size=(3, -1))
        self.bar.SetBackgroundColour(theme.PANEL)
        self.label = wx.StaticText(self, label=label)
        self.label.SetFont(theme.LABEL())
        self.label.SetForegroundColour(theme.PRINT)
        self.check = wx.CheckBox(self, label="확인")
        self.check.SetFont(theme.HINT())
        self.check.Hide()
        self.text = wx.TextCtrl(self, style=wx.BORDER_NONE)
        self.text.SetFont(theme.VALUE_BIG() if big else theme.VALUE())
        self.text.SetForegroundColour(theme.INK)
        self.text.SetBackgroundColour(theme.PANEL)
        self.note = wx.StaticText(self, label="")
        self.note.SetFont(theme.HINT())
        self.underline = wx.Panel(self, size=(-1, 1))
        self.underline.SetBackgroundColour(theme.LINE)

        head = wx.BoxSizer(wx.HORIZONTAL)
        head.Add(self.label, 1, wx.ALIGN_CENTER_VERTICAL)
        head.Add(self.check, 0, wx.ALIGN_CENTER_VERTICAL)
        col = wx.BoxSizer(wx.VERTICAL)
        col.Add(head, 0, wx.EXPAND | wx.BOTTOM, 2)
        col.Add(self.text, 0, wx.EXPAND)
        col.Add(self.underline, 0, wx.EXPAND | wx.TOP, 3)
        col.Add(self.note, 0, wx.TOP, 3)
        row = wx.BoxSizer(wx.HORIZONTAL)
        row.Add(self.bar, 0, wx.EXPAND | wx.RIGHT, theme.GAP_S)
        row.Add(col, 1, wx.EXPAND)
        self.SetSizer(row)
        self.text.Bind(wx.EVT_TEXT, self._edited)
        self.check.Bind(wx.EVT_CHECKBOX, self._toggled)

    def set_value(self, value, review=False, checked=False):
        self._loading = True
        self.text.ChangeValue(value)
        self._loading = False
        self.review = review
        self.checked = review and checked and bool(value.strip())
        self.check.SetValue(self.checked)
        self._paint()

    def set_locked(self, locked):
        self.locked = locked
        self._sync_check()

    def value(self):
        return self.text.GetValue().strip()

    def _edited(self, _):
        if not self._loading:
            if self.checked and not self.value():
                self.checked = False   # 비워 놓은 값은 확인한 것으로 칠 수 없다
                self.check.SetValue(False)
            self._paint()
            self.on_change()

    def _toggled(self, _):
        self.checked = self.check.GetValue()
        self._paint()
        self.on_change()

    def _sync_check(self):
        self.check.Enable(bool(self.value()) and not self.locked)

    def _paint(self):
        if not self.review:
            color, note, note_color = theme.PANEL, "", theme.PRINT
            line = theme.LINE
        elif self.checked:
            color = line = theme.OK
            note, note_color = "확인함", theme.OK
        else:
            color = line = theme.REVIEW
            note, note_color = ("비어 있습니다" if not self.value() else "영수증과 대조해 주세요"), theme.REVIEW
        self.bar.SetBackgroundColour(color)
        self.underline.SetBackgroundColour(line)
        self.note.SetLabel(note)
        self.note.SetForegroundColour(note_color)
        self.check.Show(self.review)
        self._sync_check()
        self.bar.Refresh()
        self.underline.Refresh()
        self.Layout()


class SettingsDialog(wx.Dialog):
    """OpenAI API 키 입력 (CLAUDE.md: 키는 GUI에서 넣을 수 있어야 한다)."""

    def __init__(self, parent, key=""):
        super().__init__(parent, title="OpenAI 키", size=(480, 220))
        self.SetBackgroundColour(theme.PANEL)
        lab = wx.StaticText(self, label="OpenAI API 키")
        lab.SetFont(theme.LABEL())
        lab.SetForegroundColour(theme.PRINT)
        self.key = wx.TextCtrl(self, value=key, style=wx.TE_PASSWORD)
        self.key.SetFont(theme.VALUE())
        hint = wx.StaticText(
            self,
            label="키는 이 컴퓨터의 사용자 설정 폴더에 저장되고,\n영수증을 읽을 때만 OpenAI로 전송됩니다.",
        )
        hint.SetFont(theme.HINT())
        hint.SetForegroundColour(theme.PRINT)
        save = wx.Button(self, wx.ID_OK, "저장")
        cancel = wx.Button(self, wx.ID_CANCEL, "취소")
        save.SetDefault()

        btns = wx.BoxSizer(wx.HORIZONTAL)
        btns.AddStretchSpacer()
        btns.Add(cancel, 0, wx.RIGHT, theme.GAP_S)
        btns.Add(save)
        s = wx.BoxSizer(wx.VERTICAL)
        s.Add(lab, 0, wx.LEFT | wx.TOP | wx.RIGHT, theme.GAP_L)
        s.Add(self.key, 0, wx.EXPAND | wx.ALL, theme.GAP_M)
        s.Add(hint, 0, wx.LEFT | wx.RIGHT, theme.GAP_L)
        s.AddStretchSpacer()
        s.Add(btns, 0, wx.EXPAND | wx.ALL, theme.GAP_L)
        self.SetSizer(s)

    def get_key(self):
        return self.key.GetValue().strip()


class MainFrame(wx.Frame):
    def __init__(self, reader=None, store=None, api_key=None):
        super().__init__(None, title="영수증 정리", size=(1300, 780))
        self.SetMinSize((1040, 640))
        self.reader = reader or ocr.read_receipt   # (이미지 경로, 키) -> Receipt. 목업에서 바꿔 끼운다.
        self.store = store or Store()
        self.api_key = settings.load_api_key() if api_key is None else api_key
        self.path = None        # 지금 보고 있는 이미지 파일
        self.current = None     # 저장된 영수증이면 그 Receipt (id 유지용)
        self.busy = False
        self.dirty = False      # 저장하지 않은 변경이 있다
        self.verified = False
        self.verified_at = ""

        root = wx.Panel(self)
        root.SetBackgroundColour(theme.PANEL)

        # 상단: 왼쪽은 영수증 작업, 오른쪽은 내보내기와 키
        top = wx.Panel(root)
        top.SetBackgroundColour(theme.PANEL)
        self.open_btn = wx.Button(top, label="영수증 열기")
        self.read_btn = wx.Button(top, label="읽기 시작")
        self.pdf_btn = wx.Button(top, label="PDF로 내보내기")
        self.key_btn = wx.Button(top, label="OpenAI 키 입력", style=wx.BORDER_NONE)
        self.key_btn.SetBackgroundColour(theme.PANEL)
        for b in (self.open_btn, self.read_btn, self.pdf_btn, self.key_btn):
            b.SetFont(theme.LABEL())
        tbox = wx.BoxSizer(wx.HORIZONTAL)
        tbox.Add(self.open_btn, 0, wx.ALL, theme.GAP_M)
        tbox.Add(self.read_btn, 0, wx.TOP | wx.BOTTOM, theme.GAP_M)
        tbox.AddStretchSpacer()
        tbox.Add(self.pdf_btn, 0, wx.ALIGN_CENTER_VERTICAL | wx.RIGHT, theme.GAP_M)
        tbox.Add(self.key_btn, 0, wx.ALIGN_CENTER_VERTICAL | wx.RIGHT, theme.GAP_M)
        top.SetSizer(tbox)

        self.listing = ReceiptList(root, self.open_saved)
        self.listing.SetMinSize((240, -1))
        self.view = ReceiptView(root, self.open_path)

        # 오른쪽: 추출된 값. 사용처/일자 → 품목 → 최종 금액 → 세부 금액 → 부가 정보 → 확인 → 저장
        side = wx.Panel(root)
        side.SetBackgroundColour(theme.PANEL)
        self.side = side
        self.rows = {}
        sbox = wx.BoxSizer(wx.VERTICAL)

        def line(*keys):
            h = wx.BoxSizer(wx.HORIZONTAL)
            for i, k in enumerate(keys):
                row = FieldRow(side, LABELS[k], big=(k == "total"), on_change=lambda k=k: self._on_field(k))
                self.rows[k] = row
                h.Add(row, 1, wx.EXPAND | (wx.LEFT if i else 0), theme.GAP_L)
            sbox.Add(h, 0, wx.EXPAND | wx.LEFT | wx.RIGHT | wx.TOP, theme.GAP_L)

        line("store", "date")
        self.items_panel = ItemsPanel(side, self._on_edit)
        sbox.Add(self.items_panel, 1, wx.EXPAND | wx.LEFT | wx.RIGHT | wx.TOP, theme.GAP_L)
        line("total")
        line("supply", "vat")
        line("payment", "memo")

        # 확인 영역: 검토 표시가 있을 때만 보인다
        self.verify_bar = wx.Panel(side)
        self.verify_text = wx.StaticText(self.verify_bar, label="")
        self.verify_text.SetFont(theme.font(10, wx.FONTWEIGHT_MEDIUM))
        self.verify_btn = wx.Button(self.verify_bar, label="확인 완료")
        self.verify_btn.SetFont(theme.font(10, wx.FONTWEIGHT_MEDIUM))
        vbox = wx.BoxSizer(wx.HORIZONTAL)
        vbox.Add(self.verify_text, 1, wx.ALIGN_CENTER_VERTICAL | wx.ALL, theme.GAP_M)
        vbox.Add(self.verify_btn, 0, wx.ALIGN_CENTER_VERTICAL | wx.RIGHT, theme.GAP_M)
        self.verify_bar.SetSizer(vbox)
        sbox.Add(self.verify_bar, 0, wx.EXPAND | wx.LEFT | wx.RIGHT | wx.TOP, theme.GAP_L)

        self.save_btn = wx.Button(side, label="저장")
        self.save_btn.SetFont(theme.font(11, wx.FONTWEIGHT_MEDIUM))
        self.save_btn.SetBackgroundColour(theme.ACCENT)
        self.save_btn.SetForegroundColour(theme.ACCENT_TEXT)
        self.save_btn.SetMinSize((-1, 40))
        sbox.Add(self.save_btn, 0, wx.EXPAND | wx.ALL, theme.GAP_L)
        side.SetSizer(sbox)

        body = wx.BoxSizer(wx.HORIZONTAL)
        body.Add(self.listing, 0, wx.EXPAND)
        body.Add(self.view, 3, wx.EXPAND)
        body.Add(side, 2, wx.EXPAND)
        col = wx.BoxSizer(wx.VERTICAL)
        col.Add(top, 0, wx.EXPAND)
        col.Add(body, 1, wx.EXPAND)
        root.SetSizer(col)

        self.CreateStatusBar()
        self.open_btn.Bind(wx.EVT_BUTTON, self.on_open)
        self.read_btn.Bind(wx.EVT_BUTTON, self.on_read)
        self.pdf_btn.Bind(wx.EVT_BUTTON, self.on_pdf)
        self.key_btn.Bind(wx.EVT_BUTTON, self.on_key)
        self.save_btn.Bind(wx.EVT_BUTTON, self.on_save)
        self.verify_btn.Bind(wx.EVT_BUTTON, self.on_verify)
        self._reload_list()
        self._refresh_state()
        self.SetStatusText("영수증을 열면 여기에 진행 상황이 표시됩니다.")

    # ---- 상태 ----
    def _on_field(self, key):
        if key == "total":
            self.items_panel.set_total(self.rows["total"].value())
        self._on_edit()

    def _on_edit(self):
        """사용자가 값을 고치거나 체크했다. 이미 확인 완료였다면 다시 확인받아야 한다."""
        self.dirty = True
        if self.verified:
            self._set_verified(False, "")
        self._refresh_state()

    def _set_verified(self, verified, at):
        self.verified, self.verified_at = verified, at
        for row in self.rows.values():
            row.set_locked(verified)
        self.items_panel.set_locked(verified)

    def _has_data(self):
        return any(r.value() for r in self.rows.values()) or self.items_panel.has_values()

    def _refresh_state(self):
        idle = not self.busy
        self.open_btn.Enable(idle)
        self.read_btn.Enable(idle and bool(self.path) and bool(self.api_key))
        self.save_btn.Enable(idle and self._has_data())
        self.pdf_btn.Enable(idle and self._has_data())
        self.key_btn.SetLabel("OpenAI 키 연결됨" if self.api_key else "OpenAI 키 입력")
        self.key_btn.SetForegroundColour(theme.OK if self.api_key else theme.REVIEW)
        self._refresh_verify(idle)

    def _refresh_verify(self, idle=True):
        r = self.collect()
        flagged, pending = r.flagged_count(), r.pending_count()
        bar = self.verify_bar
        if flagged == 0:
            show = False
        elif self.verified:
            show = True
            bar.SetBackgroundColour(theme.OK_BG)
            self.verify_text.SetForegroundColour(theme.OK)
            self.verify_text.SetLabel("확인 완료 (" + self.verified_at.replace("T", " ")[:16] + ")")
            self.verify_btn.SetLabel("다시 검토")
            self.verify_btn.Enable(idle)
        else:
            show = True
            bar.SetBackgroundColour(theme.REVIEW_BG)
            self.verify_text.SetForegroundColour(theme.REVIEW)
            self.verify_text.SetLabel(f"검토 필요 {flagged}개 중 {flagged - pending}개 확인함")
            self.verify_btn.SetLabel("확인 완료")
            self.verify_btn.Enable(idle and pending == 0)
        bar.Show(show)
        bar.Refresh()
        self.side.Layout()

    def _set_busy(self, busy, message=None):
        self.busy = busy
        if message:
            self.SetStatusText(message)
        self._refresh_state()

    def _reload_list(self):
        self.listing.set_receipts(self.store.list(), self.current.id if self.current else None)

    def _confirm_discard(self):
        if not (self.dirty and self._has_data()):
            return True
        ask = wx.MessageDialog(
            self, "저장하지 않은 내용이 있습니다. 버리고 계속할까요?", "영수증 정리",
            wx.YES_NO | wx.NO_DEFAULT | wx.ICON_QUESTION,
        )
        ask.SetYesNoLabels("버리고 계속", "돌아가기")
        return ask.ShowModal() == wx.ID_YES

    # ---- 값 <-> 화면 ----
    def fill(self, r):
        for k, row in self.rows.items():
            row.set_value(getattr(r, k), k in r.review, k in r.checked)
        self.items_panel.set_items([(i.name, i.qty, i.price, i.review, i.checked) for i in r.items])
        self.items_panel.set_total(r.total)
        self._set_verified(r.verified, r.verified_at)
        self.dirty = False
        self._refresh_state()

    def collect(self):
        r = Receipt(
            **{k: row.value() for k, row in self.rows.items()},
            review=[k for k, row in self.rows.items() if row.review],
            checked=[k for k, row in self.rows.items() if row.review and row.checked],
            items=[Item(n, q, p, list(f), c) for n, q, p, f, c in self.items_panel.get_items()],
            verified=self.verified,
            verified_at=self.verified_at,
        )
        if self.current:
            r.id, r.image = self.current.id, self.current.image
        return r

    # ---- 동작 ----
    def on_open(self, _):
        if not self._confirm_discard():
            return
        with wx.FileDialog(
            self, "영수증 이미지 선택", wildcard="이미지|*.jpg;*.jpeg;*.png",
            style=wx.FD_OPEN | wx.FD_FILE_MUST_EXIST,
        ) as dlg:
            if dlg.ShowModal() == wx.ID_OK:
                self._open_image(dlg.GetPath())

    def open_path(self, path):
        """끌어 놓기로 들어온 파일."""
        if not self.busy and self._confirm_discard():
            self._open_image(path)

    def _open_image(self, path):
        if self.view.load(path):
            self.path = path
            self.current = None
            self.fill(Receipt())
            self._reload_list()
            self.SetStatusText(path)
        else:
            self.SetStatusText("이미지를 열 수 없습니다. JPG 또는 PNG 파일인지 확인해 주세요.")
        self._refresh_state()

    def open_saved(self, r):
        """왼쪽 목록에서 고른 영수증을 연다."""
        if self.busy or (self.current and r.id == self.current.id and not self.dirty):
            return
        if not self._confirm_discard():
            return
        img = self.store.image_path(r)
        if img:
            self.view.load(img)
        self.path, self.current = img, r
        self.fill(r)
        self._reload_list()
        self.SetStatusText(f"{r.date} {r.store} 영수증을 열었습니다.".strip())

    def on_key(self, _):
        with SettingsDialog(self, self.api_key) as dlg:
            if dlg.ShowModal() == wx.ID_OK:
                self.api_key = dlg.get_key()
                settings.save_api_key(self.api_key)
                self._refresh_state()

    def on_read(self, _):
        path, key = self.path, self.api_key
        self._set_busy(True, "영수증을 읽는 중입니다. 잠시만 기다려 주세요.")

        def work():
            try:
                result, error = self.reader(path, key), None
            except Exception as e:  # OcrError 외의 예외도 화면에 알려야 한다
                result, error = None, str(e)
            wx.CallAfter(self._read_done, result, error)

        threading.Thread(target=work, daemon=True).start()

    def _read_done(self, result, error):
        if not self:  # 읽는 사이에 창이 닫혔다
            return
        self._set_busy(False)
        if error:
            self.SetStatusText("읽지 못했습니다.")
            wx.MessageBox(error, "읽기 실패", wx.OK | wx.ICON_WARNING, self)
            return
        self.fill(result)
        self.dirty = True
        n = result.flagged_count()
        self.SetStatusText(
            f"읽기를 마쳤습니다. 검토가 필요한 항목이 {n}개 있습니다. 영수증과 대조해 체크해 주세요." if n
            else "읽기를 마쳤습니다. 영수증과 한 번 더 비교해 주세요."
        )

    def _persist(self):
        """지금 화면의 내용을 저장하고 목록을 갱신한다. 실패하면 알리고 False."""
        try:
            self.current = self.store.save(self.collect(), source_image=self.path)
        except OSError as e:
            wx.MessageBox(f"저장하지 못했습니다: {e}", "저장 실패", wx.OK | wx.ICON_WARNING, self)
            return False
        self.path = self.store.image_path(self.current) or self.path
        self.dirty = False
        self._reload_list()
        return True

    def on_save(self, _):
        if self._persist():
            r = self.collect()
            self.SetStatusText("저장했습니다." + (" 검토가 남은 항목은 왼쪽 목록에서 다시 열어 이어서 확인할 수 있습니다." if r.needs_review() else ""))

    def on_verify(self, _):
        if self.verified:   # 다시 검토
            self._set_verified(False, "")
            if self._persist():
                self.SetStatusText("다시 검토할 수 있습니다. 항목을 확인한 뒤 '확인 완료'를 눌러 주세요.")
            self._refresh_state()
            return
        r = self.collect()
        try:
            r.verify()
        except ValueError:
            self.SetStatusText("체크하지 않은 항목이 있습니다. 모두 영수증과 대조해 체크해 주세요.")
            return
        self._set_verified(True, r.verified_at)
        if self._persist():
            self.SetStatusText("확인 완료했습니다. 저장된 영수증 목록에 초록색으로 표시됩니다.")
        self._refresh_state()

    def on_pdf(self, _):
        r = self.collect()
        if r.needs_review():
            ask = wx.MessageDialog(
                self, "아직 확인하지 않은 검토 항목이 남아 있습니다. 그대로 내보낼까요?", "PDF로 내보내기",
                wx.YES_NO | wx.NO_DEFAULT | wx.ICON_QUESTION,
            )
            ask.SetYesNoLabels("그대로 내보내기", "돌아가서 확인")
            if ask.ShowModal() != wx.ID_YES:
                return
        name = re.sub(r'[\\/:*?"<>|]', "", f"영수증_{r.date}_{r.store}".strip("_ ")) + ".pdf"
        with wx.FileDialog(self, "PDF 저장 위치", defaultFile=name, wildcard="PDF|*.pdf",
                           style=wx.FD_SAVE | wx.FD_OVERWRITE_PROMPT) as dlg:
            if dlg.ShowModal() != wx.ID_OK:
                return
            out = dlg.GetPath()
        try:
            import pdf_export  # reportlab이 없어도 나머지 기능은 쓸 수 있게 필요할 때 불러온다
            pdf_export.build_pdf(r, self.path, out)
        except Exception as e:
            wx.MessageBox(f"PDF를 만들지 못했습니다: {e}", "내보내기 실패", wx.OK | wx.ICON_WARNING, self)
            return
        self.SetStatusText(f"PDF로 저장했습니다: {out}")


def main():
    app = wx.App()
    MainFrame().Show()
    app.MainLoop()


if __name__ == "__main__":
    main()
