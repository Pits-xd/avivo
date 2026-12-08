import math
HEAD='''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><title>Avivo</title><defs>
<radialGradient id="bg" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#23262b"/><stop offset="1" stop-color="#0d0e10"/></radialGradient>
<linearGradient id="fire" x1="0" y1="790" x2="0" y2="200" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f06dd2"/><stop offset="0.45" stop-color="#ffa45c"/><stop offset="1" stop-color="#e3ea55"/></linearGradient>
</defs><clipPath id="r"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath><g clip-path="url(#r)"><rect width="1024" height="1024" fill="url(#bg)"/>'''
END='</g></svg>'
C=dict(cyan='#4cb4ea',yel='#e3ea55',pur='#a47bff',ora='#ffa45c',pink='#f06dd2',red='#ff2f3a')

# 1: llama hecha de barras (onda) + cabezal rojo "en vivo"
def flame():
    out=[]
    n=31; x0=512-15*15
    for i in range(n):
        u=(i-(n-1)/2)/((n-1)/2)
        h=200*math.sqrt(max(0,1-u*u))+330*math.exp(-((u+0.04)/0.17)**2)+170*math.exp(-((u+0.5)/0.1)**2)+230*math.exp(-((u-0.4)/0.11)**2)
        bot=700+60*math.sqrt(max(0,1-u*u))
        top=bot-h
        x=x0+i*15
        out.append(f'<rect x="{x-5:.1f}" y="{top:.1f}" width="10" height="{h:.1f}" rx="5" fill="url(#fire)"/>')
    px=x0+19*15+7.5
    out.append(f'<rect x="{px-6}" y="250" width="12" height="560" rx="6" fill="{C["red"]}" stroke="#0d0e10" stroke-width="6"/>')
    out.append(f'<path d="M{px-30} 212 L{px+30} 212 L{px} 262 Z" fill="{C["red"]}" stroke="#0d0e10" stroke-width="6" stroke-linejoin="round"/>')
    return HEAD+''.join(out)+END

# 2: pantalla con letra + tira de slides, la actual con marco rojo
def screen():
    o=[]
    o.append(f'<rect x="196" y="236" width="632" height="356" rx="22" fill="{C["cyan"]}" fill-opacity="0.14"/><rect x="196" y="236" width="632" height="8" rx="4" fill="{C["cyan"]}"/>')
    for y,w in ((350,440),(408,380),(466,300)):
        o.append(f'<rect x="{512-w/2}" y="{y}" width="{w}" height="30" rx="15" fill="#f3f6fb" fill-opacity="0.92"/>')
    cols=[C['yel'],C['pur'],C['ora'],C['pink']]
    for k,c in enumerate(cols):
        x=196+k*162
        o.append(f'<rect x="{x}" y="636" width="146" height="118" rx="14" fill="{c}" fill-opacity="0.16"/><rect x="{x}" y="636" width="146" height="7" rx="3.5" fill="{c}"/>')
        for j,w in enumerate((96,70)):
            o.append(f'<rect x="{x+73-w/2}" y="{676+j*24}" width="{w}" height="10" rx="5" fill="{c}"/>')
    x=196+1*162
    o.append(f'<rect x="{x-7}" y="629" width="160" height="132" rx="19" fill="none" stroke="{C["red"]}" stroke-width="8"/>')
    return HEAD+''.join(o)+END

# 3: la A con llama, en neón sobre la base oscura
def aflame():
    p='M116 24 L140 24 L228 234 L184 234 L128 100 L72 234 L28 234 Z'
    f='M128 128 C137 150 162 166 162 198 C162 220 147 234 128 234 C109 234 94 220 94 198 C94 180 104 170 111 156 C114 168 120 175 128 178 C124 162 122 146 128 128 Z'
    g='<linearGradient id="fire2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f06dd2"/><stop offset="0.5" stop-color="#ffa45c"/><stop offset="1" stop-color="#e3ea55"/></linearGradient><linearGradient id="ab" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4cb4ea"/><stop offset="1" stop-color="#a47bff"/></linearGradient>'
    t='transform="translate(512 520) scale(2.3) translate(-128 -128)"'
    return HEAD.replace('</defs>',g+'</defs>')+f'<g {t}><path d="{p}" fill="url(#ab)"/><path d="{f}" fill="url(#fire2)"/></g>'+END

open('v2-a-llama-barras.svg','w').write(flame())
open('v2-b-pantalla.svg','w').write(screen())
open('v2-c-a-neon.svg','w').write(aflame())
