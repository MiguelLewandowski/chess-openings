"""Texto em curvas (EB Garamond das imagens de compartilhamento do app), sem depender de fonte."""
import os
import re
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONT_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                         '..', '..', '..', '..', '..', 'apps', 'web', 'public', 'fonts', 'og'))
SEMI = 'eb-garamond-latin-600-normal.woff'
_fonts = {}


def _font(name):
    if name not in _fonts:
        _fonts[name] = TTFont(os.path.join(FONT_DIR, name))
    return _fonts[name]


def text_path(fontname, text, size, x, y):
    """Text as one path d (baseline origin x, y); returns (d, width)."""
    f = _font(fontname)
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    s = size / f['head'].unitsPerEm
    d, cx = [], x
    for ch in text:
        g = cmap[ord(ch)]
        if ch != ' ':
            pen = SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.'))
            gs[g].draw(TransformPen(pen, (s, 0, 0, -s, cx, y)))
            d.append(pen.getCommands())
        cx += f['hmtx'][g][0] * s
    return ' '.join(d), cx - x


def compact(d):
    """The same path in relative commands and tenths of a unit, for the app: every public page carries
    the name twice. The rounding follows the pen, so the errors never add up along the outline."""
    out, last = [], ''
    pen, start = (0, 0), (0, 0)
    for cmd, body in re.findall(r'([MLHVQZ])([^MLHVQZ]*)', d):
        v = [round(float(n) * 10) for n in re.findall(r'-?[\d.]+', body)]
        if cmd == 'Z':
            out.append('z')
            pen, last = start, 'z'
            continue
        if cmd == 'H':
            v = [v[0], pen[1]]
        elif cmd == 'V':
            v = [pen[0], v[0]]
        delta = [n - pen[i % 2] for i, n in enumerate(v)]
        letter = cmd.lower()
        if letter == 'h':
            delta = delta[:1]
        elif letter == 'v':
            delta = delta[1:]
        text = '' if letter == last else letter
        for n in delta:
            number = ('%.1f' % (n / 10)).removesuffix('.0').replace('0.', '.', 1) if abs(n) < 10 else ('%.1f' % (n / 10)).removesuffix('.0')
            text += (' ' if text and text[-1].isdigit() and number[0] != '-' else '') + number
        # A command that repeats leaves its letter out; the number still needs its separator.
        if letter == last and text[0] != '-':
            text = ' ' + text
        out.append(text)
        pen, last = (v[-2], v[-1]), letter
        if cmd == 'M':
            start, last = pen, 'm'
    return ''.join(out)
