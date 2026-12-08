import math
CY, YE, PU, OR, PK, RED = '#4cb4ea', '#e3ea55', '#a47bff', '#ffa45c', '#f06dd2', '#ff2f3a'


def base(extra_defs='', inner=''):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><title>Avivo</title><defs>
<radialGradient id="bg" cx="512" cy="400" r="640" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#262a31"/><stop offset="1" stop-color="#0b0c0e"/></radialGradient>
<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="b12" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter>
<filter id="b28" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="28"/></filter>
<filter id="b60" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="60"/></filter>
<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="24" stdDeviation="28" flood-color="#000" flood-opacity=".55"/></filter>
<clipPath id="r"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath>
{extra_defs}</defs><g clip-path="url(#r)"><rect width="1024" height="1024" fill="url(#bg)"/>{inner}</g>
<rect x="101" y="101" width="822" height="822" rx="184" fill="none" stroke="url(#rim)" stroke-width="3"/></svg>'''


def spark(sx, sy, s, k=5):
    return (f'<path d="M{sx} {sy-s} Q{sx+k} {sy-k} {sx+s} {sy} Q{sx+k} {sy+k} {sx} {sy+s} '
            f'Q{sx-k} {sy+k} {sx-s} {sy} Q{sx-k} {sy-k} {sx} {sy-s} Z" fill="#fff"/>')


def brasa():
    """Dirección 3: las barras de onda de VS se calientan y forman la llama."""
    hs = [70, 105, 160, 235, 330, 430, 500, 430, 330, 235, 160, 105, 70]
    w, g = 34, 18
    n = len(hs)
    x0 = 512 - (n * w + (n - 1) * g) / 2
    basey = 742
    defs = bars = glow = ''
    for i, h in enumerate(hs):
        t = h / 500
        if t < 0.3: c0, c1 = PU, PK
        elif t < 0.55: c0, c1 = PK, OR
        elif t < 0.9: c0, c1 = OR, YE
        else: c0, c1 = OR, '#fff6c8'
        defs += f'<linearGradient id="g{i}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{c0}"/><stop offset="1" stop-color="{c1}"/></linearGradient>'
        x = x0 + i * (w + g)
        y = basey - h
        r = f'<rect x="{x:.1f}" y="{y:.1f}" width="{w}" height="{h}" rx="{w/2}" fill="url(#g{i})"/>'
        glow += r.replace('/>', ' opacity=".55"/>')
        bars += r + f'<rect x="{x+w/2-5:.1f}" y="{y+6:.1f}" width="10" height="{min(60, h*0.35):.1f}" rx="5" fill="#fff" opacity=".55"/>'
    inner = f'<circle cx="512" cy="560" r="270" fill="{OR}" opacity=".30" filter="url(#b60)"/>'
    inner += f'<g filter="url(#b12)">{glow}</g>{bars}'
    inner += f'<rect x="200" y="{basey+18}" width="624" height="3" rx="1.5" fill="#fff" opacity=".18"/>'
    inner += f'<circle cx="512" cy="190" r="60" fill="{YE}" opacity=".5" filter="url(#b28)"/>' + spark(512, 190, 30)
    inner += (f'<circle cx="512" cy="{basey+50}" r="26" fill="{RED}" opacity=".6" filter="url(#b12)"/>'
              f'<path d="M490 {basey+38} L534 {basey+38} L512 {basey+70} Z" fill="{RED}" stroke="#0d0e10" stroke-width="4" stroke-linejoin="round"/>')
    return base(defs, inner)


def slide():
    """Dirección 4: una diapositiva de vidrio flota sobre los carriles de VS; la luz se vuelve letra."""
    cols = [CY, YE, PU, OR, PK]
    lanes = ''
    for i, c in enumerate(cols):
        y = 180 + i * 136
        lanes += f'<rect x="100" y="{y}" width="824" height="118" fill="{c}" opacity=".10"/><rect x="100" y="{y}" width="824" height="4" fill="{c}" opacity=".7"/>'
        for k in range(40):
            hh = 10 + 38 * abs(math.sin(k * 0.7 + i)) * abs(math.sin(k * 0.23 + i * 2))
            lanes += f'<rect x="{140+k*19}" y="{y+59-hh/2:.1f}" width="6" height="{hh:.1f}" rx="3" fill="{c}" opacity=".35"/>'
    defs = '<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".20"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>'
    defs += ('<linearGradient id="neo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4cb4ea"/><stop offset=".25" stop-color="#e3ea55"/>'
             '<stop offset=".5" stop-color="#a47bff"/><stop offset=".75" stop-color="#ffa45c"/><stop offset="1" stop-color="#f06dd2"/></linearGradient>')
    defs += '<clipPath id="card"><rect x="192" y="312" width="640" height="400" rx="48" transform="rotate(-6 512 512)"/></clipPath>'
    inner = lanes
    inner += f'<g clip-path="url(#card)"><g filter="url(#b12)">{lanes}</g></g>'
    inner += '<g transform="rotate(-6 512 512)"><rect x="192" y="312" width="640" height="400" rx="48" fill="#14161b" opacity=".55" filter="url(#sh)"/>'
    inner += '<rect x="192" y="312" width="640" height="400" rx="48" fill="url(#glass)" stroke="#fff" stroke-opacity=".38" stroke-width="2.5"/>'
    for j, (w, yy) in enumerate(((400, 430), (320, 490), (220, 550))):
        fill = 'url(#neo)' if j == 0 else '#ffffff'
        inner += f'<rect x="{512-w/2}" y="{yy}" width="{w}" height="28" rx="14" fill="{fill}" opacity=".9" filter="url(#b12)"/>'
        inner += f'<rect x="{512-w/2}" y="{yy}" width="{w}" height="28" rx="14" fill="{fill}"/>'
    inner += (f'<circle cx="772" cy="362" r="26" fill="{RED}" opacity=".7" filter="url(#b12)"/><circle cx="772" cy="362" r="15" fill="{RED}"/>'
              '<circle cx="768" cy="357" r="5" fill="#fff" opacity=".7"/></g>')
    return base(defs, inner)


def chispa():
    """Dirección 5: una A trazada con una sola línea de luz en los cinco neones; el travesaño es una línea de letra."""
    defs = ('<linearGradient id="aline" x1="300" y1="780" x2="724" y2="780" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffa45c"/>'
            '<stop offset=".3" stop-color="#e3ea55"/><stop offset=".5" stop-color="#4cb4ea"/><stop offset=".72" stop-color="#a47bff"/><stop offset="1" stop-color="#f06dd2"/></linearGradient>')
    defs += ('<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
             '<mask id="m"><rect x="0" y="790" width="1024" height="200" fill="url(#fade)"/></mask>')
    p = 'M300 770 L512 240 L724 770'
    a = f'<path d="{p}" fill="none" stroke="url(#aline)" stroke-width="56" stroke-linecap="round" stroke-linejoin="round"'
    inner = '<circle cx="512" cy="520" r="300" fill="#a47bff" opacity=".16" filter="url(#b60)"/>'
    inner += a + ' opacity=".7" filter="url(#b28)"/>' + a + '/>'
    inner += f'<path d="{p}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>'
    inner += f'<rect x="386" y="575" width="252" height="28" rx="14" fill="{CY}" opacity=".8" filter="url(#b12)"/><rect x="386" y="575" width="252" height="28" rx="14" fill="#fff"/>'
    inner += '<circle cx="512" cy="236" r="110" fill="#fff6c8" opacity=".55" filter="url(#b28)"/>' + spark(512, 236, 54, 8)
    inner += f'<g mask="url(#m)"><g transform="translate(0 1560) scale(1 -1)">{a}/></g></g>'
    inner += f'<path d="M490 742 L534 742 L512 776 Z" fill="{RED}" stroke="#0d0e10" stroke-width="4" stroke-linejoin="round"/>'
    return base(defs, inner)


open('v4-brasa.svg', 'w').write(brasa())
open('v4-slide-vivo.svg', 'w').write(slide())
open('v4-chispa-a.svg', 'w').write(chispa())
