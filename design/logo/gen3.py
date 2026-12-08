import math, random
HEAD='''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><title>Avivo</title><defs>
<radialGradient id="bg" cx="50%" cy="40%" r="72%"><stop offset="0" stop-color="#262a31"/><stop offset="1" stop-color="#0d0e10"/></radialGradient>
<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#4cb4ea" stop-opacity=".35"/><stop offset="1" stop-color="#4cb4ea" stop-opacity="0"/></radialGradient>
<radialGradient id="fglow" cx="50%" cy="62%" r="50%"><stop offset="0" stop-color="#ffa45c" stop-opacity=".38"/><stop offset="1" stop-color="#ffa45c" stop-opacity="0"/></radialGradient>
<linearGradient id="scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3a52"/><stop offset="1" stop-color="#14202c"/></linearGradient>
<linearGradient id="fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f06dd2"/><stop offset=".5" stop-color="#ffa45c"/><stop offset="1" stop-color="#e3ea55"/></linearGradient>
</defs><clipPath id="r"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath><g clip-path="url(#r)"><rect width="1024" height="1024" fill="url(#bg)"/>'''
END='</g></svg>'
CY,YE,PU,OR,PK,RED='#4cb4ea','#e3ea55','#a47bff','#ffa45c','#f06dd2','#ff2f3a'

def pantalla():
    o=['<ellipse cx="512" cy="420" rx="420" ry="300" fill="url(#glow)"/>']
    # pantalla
    o.append('<rect x="190" y="250" width="644" height="362" rx="26" fill="url(#scr)"/>')
    o.append(f'<rect x="190" y="250" width="644" height="9" rx="4.5" fill="{CY}"/>')
    o.append(f'<rect x="222" y="284" width="92" height="22" rx="11" fill="{YE}" fill-opacity=".9"/>')  # etiqueta CORO
    for y,w in ((360,452),(418,396),(476,324),(534,212)):
        o.append(f'<rect x="{512-w/2:.0f}" y="{y}" width="{w}" height="32" rx="16" fill="#f3f6fb"/>')
    # tira de slides estilo carriles VS
    cols=[CY,YE,PU,OR,PK]; x=190; wds=[118,118,140,118,118]; gap=(644-sum(wds))/4
    xs=[]
    for c,w in zip(cols,wds):
        o.append(f'<rect x="{x:.1f}" y="652" width="{w}" height="128" rx="14" fill="{c}" fill-opacity=".18"/><rect x="{x:.1f}" y="652" width="{w}" height="7" rx="3.5" fill="{c}"/>')
        for j,f in enumerate((.74,.56,.66)):
            ww=w*f; o.append(f'<rect x="{x+w/2-ww/2:.1f}" y="{684+j*26}" width="{ww:.1f}" height="11" rx="5.5" fill="{c}"/>')
        xs.append((x,w)); x+=w+gap
    lx,lw=xs[2]
    o.append(f'<rect x="{lx-8:.1f}" y="644" width="{lw+16}" height="144" rx="20" fill="none" stroke="{RED}" stroke-width="8"/>')
    px=lx+lw/2
    o.append(f'<path d="M{px-28:.1f} 604 L{px+28:.1f} 604 L{px:.1f} 640 Z" fill="{RED}" stroke="#0d0e10" stroke-width="5" stroke-linejoin="round"/>')
    return HEAD+''.join(o)+END

def llama():
    # Letras (líneas de texto) apiladas que forman una llama: la letra se enciende.
    o=['<ellipse cx="512" cy="600" rx="380" ry="360" fill="url(#fglow)"/>']
    rows=16; top=230; bot=790; h=(bot-top)/rows
    def width(t):  # t=0 arriba, 1 abajo
        if t>0.7: body=440*math.sqrt(max(0,1-((t-0.7)/0.32)**2))
        else: body=440*(t/0.7)**1.1
        return max(36, body)
    def shift(t): return 70*(1-t)**2.2-18
    for i in range(rows):
        t=(i+0.5)/rows
        w=width(t); cx=512+shift(t)
        # dos o tres "palabras" por línea, como texto
        y=top+i*h+h*0.18; bh=h*0.6
        parts=[1.0] if w<120 else ([0.55,0.45] if w<260 else [0.38,0.27,0.35])
        gapw=14; tot=w-gapw*(len(parts)-1); x=cx-w/2
        for p in parts:
            pw=tot*p
            o.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{pw:.1f}" height="{bh:.1f}" rx="{bh/2:.1f}" fill="url(#fireU)"/>')
            x+=pw+gapw
    s=HEAD.replace('</defs>','<linearGradient id="fireU" gradientUnits="userSpaceOnUse" x1="0" y1="800" x2="0" y2="220"><stop offset="0" stop-color="#f06dd2"/><stop offset=".5" stop-color="#ffa45c"/><stop offset="1" stop-color="#e3ea55"/></linearGradient></defs>')
    # cabezal rojo en vivo a la derecha
    o.append(f'<rect x="610" y="250" width="12" height="560" rx="6" fill="{RED}" stroke="#0d0e10" stroke-width="5"/><path d="M588 214 L644 214 L616 256 Z" fill="{RED}" stroke="#0d0e10" stroke-width="5" stroke-linejoin="round"/>')
    return s+''.join(o)+END

open('v3-pantalla.svg','w').write(pantalla())
open('v3-llama-letras.svg','w').write(llama())
