# Ronda 5: logotipo "avivo" con letras geométricas propias (trazo único, puntas redondas).
# La "i" no lleva punto: lleva una chispa encendida. Ícono = esa chispa sobre la "i" o el par "av".
import math

W = 34          # grosor del trazo
X = 120         # altura de las minúsculas
BASE = 300      # línea base
R = X / 2

def a(x):  # a de un piso: círculo + asta derecha
    cx = x + R
    return (f'<circle cx="{cx}" cy="{BASE-R}" r="{R-W/2}" />'
            f'<path d="M{x+2*R-W/2} {BASE-X} L{x+2*R-W/2} {BASE}" />'), 2 * R

def v(x):
    return f'<path d="M{x+W/2} {BASE-X} L{x+R+6} {BASE-W/2+4} L{x+2*R+12-W/2} {BASE-X}" stroke-linejoin="round"/>', 2 * R + 12

def i(x, spark=True):
    return f'<path d="M{x+W/2} {BASE-X} L{x+W/2} {BASE}" />', W

def o(x):
    return f'<circle cx="{x+R}" cy="{BASE-R}" r="{R-W/2}" />', 2 * R

def sparkpath(cx, cy, s, k):
    return (f'M{cx} {cy-s} Q{cx+k} {cy-k} {cx+s} {cy} Q{cx+k} {cy+k} {cx} {cy+s} '
            f'Q{cx-k} {cy+k} {cx-s} {cy} Q{cx-k} {cy-k} {cx} {cy-s} Z')

def wordmark(ink, spark_fill, glow=None, gap=18, bg=None, w=900, h=420, defs=''):
    x = 60
    parts = []
    for fn in (a, v, i, v, o):
        svg, adv = fn(x)
        if fn is i: ix = x + W / 2
        parts.append(svg)
        x += adv + gap
    total = x - gap
    sx, sy = ix, BASE - X - 58
    sp = sparkpath(sx, sy, 40, 7)
    g = ''
    if glow:
        g = f'<circle cx="{sx}" cy="{sy}" r="70" fill="{glow}" opacity=".55" filter="url(#bl)"/>'
    back = f'<rect width="{w}" height="{h}" rx="0" fill="{bg}"/>' if bg else ''
    off = (w - (total - 60)) / 2 - 60
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"><title>avivo</title><defs>'
            f'<filter id="bl" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="22"/></filter>{defs}</defs>{back}'
            f'<g transform="translate({off} 40)">{g}'
            f'<g fill="none" stroke="{ink}" stroke-width="{W}" stroke-linecap="round">{"".join(parts)}</g>'
            f'<path d="{sp}" fill="{spark_fill}"/></g></svg>')

GRAD = ('<linearGradient id="sun" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff5a3c"/>'
        '<stop offset=".55" stop-color="#ffab2e"/><stop offset="1" stop-color="#ffe9a8"/></linearGradient>')

# 1) Claro: tinta azul noche, chispa en degradé de amanecer.
open('v5-wordmark-claro.svg', 'w').write(wordmark('#0e1630', 'url(#sun)', defs=GRAD, bg='#ffffff'))
# 2) Oscuro: tinta blanca, chispa con brillo.
open('v5-wordmark-oscuro.svg', 'w').write(wordmark('#ffffff', 'url(#sun)', glow='#ffab2e', defs=GRAD, bg='#0e1630'))

# Ícono de app: la "i" con su chispa, sola, en una baldosa azul noche con amanecer abajo.
def icon():
    defs = (GRAD + '<radialGradient id="tile" cx="50%" cy="100%" r="90%"><stop offset="0" stop-color="#3a1f4a"/>'
            '<stop offset=".55" stop-color="#141c3a"/><stop offset="1" stop-color="#0b1026"/></radialGradient>'
            '<radialGradient id="dawn" cx="50%" cy="100%" r="60%"><stop offset="0" stop-color="#ff7a3c" stop-opacity=".55"/>'
            '<stop offset="1" stop-color="#ff7a3c" stop-opacity="0"/></radialGradient>'
            '<filter id="bl" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="40"/></filter>'
            '<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/></linearGradient>')
    stem = '<path d="M512 520 L512 800" stroke="#ffffff" stroke-width="120" stroke-linecap="round"/>'
    sp = sparkpath(512, 330, 120, 20)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><title>Avivo</title><defs>{defs}</defs>'
            '<clipPath id="r"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath><g clip-path="url(#r)">'
            '<rect width="1024" height="1024" fill="url(#tile)"/><ellipse cx="512" cy="960" rx="520" ry="360" fill="url(#dawn)"/>'
            f'<circle cx="512" cy="330" r="150" fill="#ffab2e" opacity=".55" filter="url(#bl)"/>{stem}<path d="{sp}" fill="url(#sun)"/></g>'
            '<rect x="101" y="101" width="822" height="822" rx="184" fill="none" stroke="url(#rim)" stroke-width="3"/></svg>')

open('v5-icono.svg', 'w').write(icon())
