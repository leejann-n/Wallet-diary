"""품목 목록(품목명 / 수량 / 금액) 위젯.

검토 표시가 붙은 줄에는 체크박스가 나타난다. 사람이 영수증과 대조한 뒤 체크하면 빨강에서 초록으로 바뀐다.
"""
import wx

import theme
from receipt import to_int

CHECK_W = 24
QTY_W = 44
PRICE_W = 84


class ItemRow(wx.Panel):
    def __init__(self, parent, on_change):
        super().__init__(parent)
        self.SetBackgroundColour(theme.PANEL)
        self.on_change = on_change   # 사용자가 고쳤을 때
        self.flags = set()           # 확실하지 않은 칸
        self.checked = False         # 사람이 확인했다
        self.cells = {}
        self._loading = False

        # 체크박스 자리는 항상 비워 두어 칸 정렬이 흔들리지 않게 한다
        slot = wx.Panel(self, size=(CHECK_W, -1))
        slot.SetBackgroundColour(theme.PANEL)
        self.check = wx.CheckBox(slot, pos=(2, 4))
        self.check.Hide()
        self.check.Bind(wx.EVT_CHECKBOX, self._toggled)

        row = wx.BoxSizer(wx.HORIZONTAL)
        row.Add(slot, 0, wx.EXPAND)
        for key, width, align in (("name", -1, 0), ("qty", QTY_W, wx.TE_RIGHT), ("price", PRICE_W, wx.TE_RIGHT)):
            t = wx.TextCtrl(self, style=wx.BORDER_NONE | align, size=(width, -1))
            t.SetFont(theme.font(11))
            t.SetBackgroundColour(theme.PANEL)
            t.Bind(wx.EVT_TEXT, lambda e: self._edited())
            self.cells[key] = t
            row.Add(t, 1 if key == "name" else 0, wx.EXPAND | wx.LEFT, theme.GAP_S)
        line = wx.Panel(self, size=(-1, 1))
        line.SetBackgroundColour(theme.LINE)
        col = wx.BoxSizer(wx.VERTICAL)
        col.Add(row, 0, wx.EXPAND | wx.TOP | wx.BOTTOM, 4)
        col.Add(line, 0, wx.EXPAND)
        self.SetSizer(col)

    def set_values(self, name, qty, price, flags=(), checked=False):
        self._loading = True
        for k, v in (("name", name), ("qty", qty), ("price", price)):
            self.cells[k].ChangeValue(v)
        self._loading = False
        self.flags = set(flags)
        self.checked = bool(checked) and bool(self.flags)
        self.check.SetValue(self.checked)
        self.check.Show(bool(self.flags))
        self._paint()

    def set_locked(self, locked):
        self.check.Enable(not locked)

    def get(self):
        return tuple(self.cells[k].GetValue().strip() for k in ("name", "qty", "price"))

    def _paint(self):
        for key, t in self.cells.items():
            flagged = key in self.flags
            if not flagged:
                bg, fg = theme.PANEL, theme.INK
            elif self.checked:
                bg, fg = theme.OK_BG, theme.OK
            else:
                bg, fg = theme.REVIEW_BG, theme.REVIEW
            t.SetBackgroundColour(bg)
            t.SetForegroundColour(fg)
            t.Refresh()

    def _toggled(self, _):
        self.checked = self.check.GetValue()
        self._paint()
        self.on_change()

    def _edited(self):
        if not self._loading:
            self.on_change()


class ItemsPanel(wx.Panel):
    """품목 목록. 품목 금액의 합이 최종 금액과 맞는지 아래에서 알려 준다."""

    def __init__(self, parent, on_change):
        super().__init__(parent)
        self.SetBackgroundColour(theme.PANEL)
        self.on_change = on_change
        self.rows = []
        self.total_text = ""
        self.locked = False

        head = wx.BoxSizer(wx.HORIZONTAL)
        head.AddSpacer(CHECK_W)
        for text, width, prop, style in (
            ("품목", -1, 1, 0),
            ("수량", QTY_W, 0, wx.ALIGN_RIGHT),
            ("금액", PRICE_W, 0, wx.ALIGN_RIGHT),
        ):
            st = wx.StaticText(self, label=text, size=(width, -1), style=style)
            st.SetFont(theme.LABEL())
            st.SetForegroundColour(theme.PRINT)
            head.Add(st, prop, wx.LEFT, theme.GAP_S)

        self.scroll = wx.ScrolledWindow(self, style=wx.VSCROLL)
        self.scroll.SetBackgroundColour(theme.PANEL)
        self.scroll.SetScrollRate(0, 10)
        self.list = wx.BoxSizer(wx.VERTICAL)
        self.scroll.SetSizer(self.list)

        self.add_btn = wx.Button(self, label="품목 추가", style=wx.BORDER_NONE)
        self.add_btn.SetFont(theme.HINT())
        self.add_btn.SetBackgroundColour(theme.PANEL)
        self.add_btn.SetForegroundColour(theme.PRINT)
        self.add_btn.Bind(wx.EVT_BUTTON, lambda e: (self.add_row(), self.on_change()))
        self.sum_text = wx.StaticText(self, label="")
        self.sum_text.SetFont(theme.HINT())
        foot = wx.BoxSizer(wx.HORIZONTAL)
        foot.Add(self.add_btn, 0)
        foot.AddStretchSpacer()
        foot.Add(self.sum_text, 0, wx.ALIGN_CENTER_VERTICAL | wx.RIGHT, theme.GAP_S)

        col = wx.BoxSizer(wx.VERTICAL)
        col.Add(head, 0, wx.EXPAND | wx.BOTTOM, 4)
        col.Add(self.scroll, 1, wx.EXPAND)
        col.Add(foot, 0, wx.EXPAND | wx.TOP, 4)
        self.SetSizer(col)

    def add_row(self, name="", qty="", price="", flags=(), checked=False):
        row = ItemRow(self.scroll, self._changed)
        row.set_values(name, qty, price, flags, checked)
        row.set_locked(self.locked)
        self.rows.append(row)
        self.list.Add(row, 0, wx.EXPAND)
        self._relayout()
        self.update_sum()
        return row

    def set_items(self, items):
        """items: [(이름, 수량, 금액, 확실하지 않은 칸 목록, 확인 여부)]"""
        for r in self.rows:
            r.Destroy()
        self.rows = []
        self.list.Clear()
        for name, qty, price, flags, checked in items:
            self.add_row(name, qty, price, flags, checked)

    def get_items(self):
        """빈 줄을 뺀 [(이름, 수량, 금액, 확실하지 않은 칸 목록, 확인 여부)]."""
        out = []
        for r in self.rows:
            name, qty, price = r.get()
            if name or qty or price:
                out.append((name, qty, price, sorted(r.flags), r.checked))
        return out

    def set_locked(self, locked):
        self.locked = locked
        for r in self.rows:
            r.set_locked(locked)

    def has_values(self):
        return any(any(r.get()) for r in self.rows)

    def set_total(self, text):
        self.total_text = text
        self.update_sum()

    def update_sum(self):
        s = sum(to_int(r.get()[2]) for r in self.rows)
        if not self.rows:
            self.sum_text.SetLabel("")
        elif self.total_text and to_int(self.total_text) != s:
            self.sum_text.SetLabel(f"품목 합계 {s:,}원 · 최종 금액과 다릅니다")
            self.sum_text.SetForegroundColour(theme.REVIEW)
        else:
            self.sum_text.SetLabel(f"품목 합계 {s:,}원")
            self.sum_text.SetForegroundColour(theme.PRINT)
        self.Layout()

    def _changed(self):
        self.update_sum()
        self.on_change()

    def _relayout(self):
        self.scroll.FitInside()
        self.scroll.Layout()
        self.Layout()
