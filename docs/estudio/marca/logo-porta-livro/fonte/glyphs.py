"""Texto em curvas (EB Garamond das imagens de compartilhamento do app), sem depender de fonte."""
import os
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
