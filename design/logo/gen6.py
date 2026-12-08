# Ronda 6: dos bandas planas que suben y se cruzan arriba formando una "A" (avivar = levantarse).
# Mismo lenguaje sencillo de bandas planas que gustó, pero propio: sube en vez de avanzar.

def mark(left, right, bg=None, size=512):
    # Bandas como paralelogramos; esquinas suavizadas con un trazo del mismo color.
    L = '32,474 156,474 318,52 194,52'
    R = '480,474 356,474 194,52 318,52'
    back = f'<rect width="{size}" height="{size}" rx="112" fill="{bg}"/>' if bg else ''
    tf = '' if not bg else ' transform="translate(76 76) scale(0.703)"'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}"><title>Avivo</title>{back}<g{tf}>'
            f'<polygon points="{L}" fill="{left}" stroke="{left}" stroke-width="22" stroke-linejoin="round"/>'
            f'<polygon points="{R}" fill="{right}" stroke="{right}" stroke-width="22" stroke-linejoin="round"/></g></svg>')

VARIANTS = {
    'fuego': ('#ff8a3d', '#e2492b'),
    'inj': ('#2f7fe0', '#00338d'),
    'amanecer': ('#ffb627', '#ff5d3a'),
}
for k, (a, b) in VARIANTS.items():
    open(f'v6-{k}.svg', 'w').write(mark(a, b))
    open(f'v6-{k}-app.svg', 'w').write(mark(a, b, bg='#101421'))
