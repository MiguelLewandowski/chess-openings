"""Kit final do logo "Porta-livro" (Casa Philidor): selo redondo de ex-libris com uma torre cuja
porta e um livro aberto. Gera os SVG mestres, o corte pequeno (<= 32 px), os icones de app, a
imagem OG e o modulo de paths do app. Uso: python build_kit.py (depois rode render.sh)."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.normpath(os.path.join(HERE, '..'))
ROOT = os.path.normpath(os.path.join(KIT, '..', '..', '..', '..'))
sys.path.insert(0, HERE)
import glyphs as G  # noqa: E402

INK = '#1C1915'     # tinta de carimbo (papel)
CREAM = '#F3E7D0'   # creme (madeira)
PAPER = '#F6F0E4'   # fundo de papel dos icones e da OG


def f2(v):
    return ('%.2f' % v).rstrip('0').rstrip('.')


def circle(cx, cy, r):
    return f'M{f2(cx - r)} {f2(cy)}A{r} {r} 0 1 1 {f2(cx + r)} {f2(cy)}A{r} {r} 0 1 1 {f2(cx - r)} {f2(cy)}Z'


def rook(cx, top, w_top, mer, y_mer, y_neck, w_body, y_body, y_foot, w_foot, y_step, bottom):
    L, R = cx - w_top / 2, cx + w_top / 2
    bl, br = cx - w_body / 2, cx + w_body / 2
    fl, fr = cx - w_foot / 2, cx + w_foot / 2
    gap = (w_top - 3 * mer) / 2
    return (f'M{f2(L)} {top}H{f2(L + mer)}V{y_mer}H{f2(L + mer + gap)}V{top}H{f2(R - mer - gap)}V{y_mer}'
            f'H{f2(R - mer)}V{top}H{f2(R)}V{y_neck}L{f2(br)} {y_body}V{y_foot}L{f2(fr)} {y_step}V{bottom}'
            f'H{f2(fl)}V{y_step}L{f2(bl)} {y_foot}V{y_body}L{f2(L)} {y_neck}Z')


def book(cx, spine, page, top_out, top_in, bot_out, bot_in):
    """Two pages split by the spine gap. The top edge dips to the spine (gull wing), the bottom
    edge sags to it: the open-book silhouette."""
    li, lo = cx - spine / 2, cx - spine / 2 - page
    ri, ro = cx + spine / 2, cx + spine / 2 + page
    qm = page / 2
    lp = (f'M{f2(lo)} {top_out}Q{f2(lo + qm)} {f2(top_out - 4)} {f2(li)} {top_in}V{bot_in}'
          f'Q{f2(lo + qm)} {f2(bot_out - 4)} {f2(lo)} {bot_out}Z')
    rp = (f'M{f2(ro)} {top_out}Q{f2(ro - qm)} {f2(top_out - 4)} {f2(ri)} {top_in}V{bot_in}'
          f'Q{f2(ro - qm)} {f2(bot_out - 4)} {f2(ro)} {bot_out}Z')
    return f'{lp} {rp}'


# --- simbolo principal (>= 33 px) --------------------------------------------------------------
# Refino sobre o prototipo v1: a torre sobe 7 (o miolo do anel fica igual em cima e embaixo, ~30,
# e o desenho assenta no centro optico); a lombada passa de 5 para 8 (1 px a 32 px); as paginas
# ganham 1 de largura e as paredes da porta ficam com 10.
SYMBOL = ' '.join([
    circle(128, 128, 124),
    rook(128, 51, 108, 26, 71, 103, 76, 115, 171, 116, 185, 201),
    book(128, 8, 24, 135, 142, 171, 178),
])

# --- corte pequeno (favicon, <= 32 px) -----------------------------------------------------------
# Torre maior e mais grossa; ameias e vaos de 34/17; o livro ocupa a porta toda, com paginas de 32
# e lombada de 16 (1 px inteiro a 16 px), para nao virar um arco.
SMALL = ' '.join([
    circle(128, 128, 126),
    rook(128, 42, 136, 36, 66, 100, 112, 112, 184, 136, 198, 212),
    book(128, 16, 32, 128, 140, 190, 198),
])

# --- lockup: simbolo + "Casa Philidor" em EB Garamond SemiBold em curvas --------------------------
# Corpo 150 (o prototipo usava 112): na barra de 32 px o nome sai com ~19 px de corpo, da altura dos
# links do cabecalho; com 112 ficava miudo ao lado deles. Linha de base pela altura das maiusculas.
WORD_SIZE = 150
WORD_X = 296
WD, WW = G.text_path(G.SEMI, 'Casa Philidor', WORD_SIZE, WORD_X, 128 + 0.65 * WORD_SIZE / 2)
LOCK_W = round(WORD_X + WW + 8)


def svg(body, vb='0 0 256 256', size=None):
    wh = f' width="{size[0]}" height="{size[1]}"' if size else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{wh} role="img" aria-label="Casa Philidor">'
            f'<title>Casa Philidor</title>{body}</svg>\n')


def p(d, col):
    return f'<path fill="{col}" fill-rule="evenodd" d="{d}"/>'


def write(rel, content):
    path = os.path.join(KIT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(content)


def themed(d):
    return svg(f'<style>path{{fill:{INK}}}@media (prefers-color-scheme:dark){{path{{fill:{CREAM}}}}}</style>'
               f'<path fill-rule="evenodd" d="{d}"/>')


def tile(d, size, scale, bg=PAPER, fg=INK):
    """Symbol centred on a square tile, at `scale` of the side (maskable safe zone = 80% circle)."""
    s = size * scale / 256
    off = (size - 256 * s) / 2
    return svg(f'<rect width="{size}" height="{size}" fill="{bg}"/>'
               f'<g transform="translate({f2(off)} {f2(off)}) scale({f2(s)})">{p(d, fg)}</g>',
               f'0 0 {size} {size}', (size, size))


variants = {
    'simbolo-papel.svg': svg(p(SYMBOL, INK)),
    'simbolo-madeira.svg': svg(p(SYMBOL, CREAM)),
    'simbolo-preto.svg': svg(p(SYMBOL, '#000000')),
    'simbolo-branco.svg': svg(p(SYMBOL, '#FFFFFF')),
    'simbolo-pequeno-papel.svg': svg(p(SMALL, INK)),
    'simbolo-pequeno-madeira.svg': svg(p(SMALL, CREAM)),
    'favicon.svg': themed(SMALL),
    'lockup-papel.svg': svg(p(SYMBOL, INK) + f'<path fill="{INK}" d="{WD}"/>', f'0 0 {LOCK_W} 256'),
    'lockup-madeira.svg': svg(p(SYMBOL, CREAM) + f'<path fill="{CREAM}" d="{WD}"/>', f'0 0 {LOCK_W} 256'),
    'lockup-preto.svg': svg(p(SYMBOL, '#000000') + f'<path d="{WD}"/>', f'0 0 {LOCK_W} 256'),
    'lockup-branco.svg': svg(p(SYMBOL, '#FFFFFF') + f'<path fill="#FFFFFF" d="{WD}"/>', f'0 0 {LOCK_W} 256'),
    # app: o selo ja e redondo; 80% do lado no apple (o iOS so arredonda o canto), 72% no maskable
    # (cabe no circulo seguro de 80% com folga)
    'icone-apple-180.svg': tile(SYMBOL, 180, 0.80),
    'icone-192.svg': tile(SYMBOL, 192, 0.72),
    'icone-512.svg': tile(SYMBOL, 512, 0.72),
}
for name, content in variants.items():
    write(name, content)

# OG 1200x630: lockup centrado no papel, com fio duplo de ex-libris
og_scale = 0.76
og_w = LOCK_W * og_scale
og = svg(f'<rect width="1200" height="630" fill="{PAPER}"/>'
         f'<rect x="40" y="40" width="1120" height="550" fill="none" stroke="{INK}" stroke-width="3"/>'
         f'<rect x="52" y="52" width="1096" height="526" fill="none" stroke="{INK}" stroke-width="1.5"/>'
         f'<g transform="translate({f2((1200 - og_w) / 2)} {f2((630 - 256 * og_scale) / 2)}) scale({og_scale})">'
         f'{p(SYMBOL, INK)}<path fill="{INK}" d="{WD}"/></g>', '0 0 1200 630', (1200, 630))
write('og-image.svg', og)

# modulos de paths do app (gerados)
GERADO = '// Gerado por docs/estudio/marca/logo-porta-livro/fonte/build_kit.py: nao edite a mao.\n'
paths = GERADO + f'''// The "Porta-livro" mark: a round ex-libris seal with a rook whose door is an open book. One
// evenodd path each (seal, rook hole, book pages). The name is in brand-wordmark.ts.

export const SYMBOL_PATH = '{SYMBOL}'
export const SYMBOL_SMALL_PATH = '{SMALL}'
export const LOCKUP_WIDTH = {LOCK_W}
'''
wordmark = GERADO + f'''// "Casa Philidor" in EB Garamond SemiBold converted to curves, placed for the lockup viewBox. A file
// of its own: it is heavy, and most screens draw only the seal.

export const WORDMARK_PATH = '{G.compact(WD)}'
'''
for name, ts in (('brand-paths.ts', paths), ('brand-wordmark.ts', wordmark)):
    with open(os.path.join(ROOT, 'apps', 'web', 'src', 'components', 'ui', name), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(ts)
print('ok', LOCK_W, len(SYMBOL), len(SMALL))
