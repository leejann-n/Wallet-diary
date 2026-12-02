"""디자인 토큰: 색, 글꼴, 간격. 화면 코드는 값을 직접 쓰지 않고 여기서 가져온다."""
import wx

# 색
DESK = wx.Colour(0xDC, 0xE2, 0xE8)      # 영수증이 놓이는 바탕
PANEL = wx.Colour(0xF6, 0xF8, 0xF9)     # 입력 영역
INK = wx.Colour(0x1C, 0x26, 0x30)       # 본문, 값
PRINT = wx.Colour(0x5E, 0x6E, 0x7C)     # 라벨, 보조 문구 (감열지 인쇄색)
LINE = wx.Colour(0xC4, 0xCD, 0xD5)      # 구분선, 입력 밑줄
ACCENT = wx.Colour(0x1E, 0x7A, 0x6A)    # 저장, 확인 완료에만 사용
ACCENT_TEXT = wx.Colour(0xFF, 0xFF, 0xFF)
REVIEW = wx.Colour(0xB3, 0x26, 0x1E)    # 검토가 필요한 값 (빨강)
REVIEW_BG = wx.Colour(0xF9, 0xDE, 0xDC)
OK = wx.Colour(0x1B, 0x7A, 0x3D)        # 사람이 확인을 마친 값 (초록)
OK_BG = wx.Colour(0xD9, 0xEF, 0xDF)

# 간격 (px)
GAP_S = 6
GAP_M = 12
GAP_L = 24

_FACES = ("Noto Sans KR", "Malgun Gothic", "Segoe UI")


def _face():
    available = set(wx.FontEnumerator().GetFacenames())
    for name in _FACES:
        if name in available:
            return name
    return ""


FACE = None


def font(size=10, weight=wx.FONTWEIGHT_NORMAL):
    """글꼴 하나만 쓰고, 위계는 크기와 굵기로 만든다."""
    global FACE
    if FACE is None:
        FACE = _face()
    f = wx.Font(size, wx.FONTFAMILY_DEFAULT, wx.FONTSTYLE_NORMAL, weight)
    if FACE:
        f.SetFaceName(FACE)
    return f


LABEL = lambda: font(10)
VALUE = lambda: font(14, wx.FONTWEIGHT_MEDIUM)
VALUE_BIG = lambda: font(20, wx.FONTWEIGHT_MEDIUM)
HINT = lambda: font(9)
