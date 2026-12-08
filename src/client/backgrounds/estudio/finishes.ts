// Generado desde demo/fondos-prueba.html (GLSL propio de Avivo). Los ids no cambian aunque cambie el nombre.
import type { EstItem } from './types';

/** Cuerpo de `vec3 F(vec2 uv)`: lee el look con S(uv). */
export const FINISHES: EstItem[] = [
  { id: "limpio", pt: "Limpo", es: "Limpio", cat: "basico", body: `return S(uv);` },
  { id: "estriado", pt: "Canelado", es: "Estriado", cat: "vidrio", body: `float f=fract(gl_FragCoord.x/16.)-.5; return S(uv+vec2(f*.035,0.))*(.82+.35*(.5-abs(f)))+vec3(.06)*pow(1.-abs(f)*2.,8.);` },
  { id: "vidrio-esmerilado", pt: "Vidro fosco", es: "Vidrio esmerilado", cat: "vidrio", body: `vec3 c=vec3(0.); for(int i=0;i<10;i++){ float fi=float(i); vec2 o=vec2(hash(uv*40.+fi),hash(uv*37.-fi))-.5; c+=S(uv+o*.03); } return c/10.*1.05;` },
  { id: "bloque-de-vidrio", pt: "Bloco de vidro", es: "Bloque de vidrio", cat: "vidrio", body: `vec2 g=uv*vec2(AR,1.)*7.; vec2 f=fract(g)-.5; vec3 c=S(uv-f*.05/vec2(AR,1.)); float e=max(abs(f.x),abs(f.y));
 return c*(1.-.35*smoothstep(.38,.5,e))+vec3(.12)*smoothstep(.46,.5,e)*step(f.x+f.y,0.);` },
  { id: "vidrio-ondulado", pt: "Vidro ondulado", es: "Vidrio ondulado", cat: "vidrio", body: `return S(uv+vec2(sin(uv.y*60.+uTime*.5)*.006,sin(uv.x*45.)*.004));` },
  { id: "cana-de-vidrio", pt: "Cana de vidro", es: "Caña de vidrio", cat: "vidrio", body: `float f=fract(gl_FragCoord.x/40.)-.5; return S(uv+vec2(-f*.08,0.))*(.7+.5*(.5-abs(f)))+vec3(.1)*pow(1.-abs(f*2.),12.);` },
  { id: "vitral", pt: "Vitral", es: "Vitral", cat: "vidrio", body: `vec2 sc=vec2(AR,1.)*9.; vec2 g=uv*sc; vec2 i=floor(g), f=fract(g); float d1=9., d2=9.; vec2 best=vec2(0.);
 for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 n=vec2(float(x),float(y)); vec2 o=vec2(hash(i+n),hash(i+n+3.)); float d=length(n+o-f);
  if(d<d1){ d2=d1; d1=d; best=i+n+o; } else if(d<d2) d2=d; }
 return S(best/sc)*1.25*smoothstep(.04,.08,d2-d1)*(.85+.15*noise(g*3.));` },
  { id: "vidrio-fractal", pt: "Vidro fractal", es: "Vidrio fractal", cat: "vidrio", body: `float n=14.; float i=floor(uv.x*n); return S(vec2(uv.x+(hash(vec2(i,1.))-.5)*.08,uv.y))*(.8+.3*fract(uv.x*n));` },
  { id: "barras-de-prisma", pt: "Barras de prisma", es: "Barras de prisma", cat: "vidrio", body: `float n=12.; float i=floor(uv.x*n); vec3 c=S(vec2(uv.x+(hash(vec2(i,2.))-.5)*.05,uv.y));
 return c*(.75+.25*cos(6.2831*(i/n+vec3(0.,.33,.67))))*(.85+.25*fract(uv.x*n));` },
  { id: "paneles-de-escarcha", pt: "Painéis de geada", es: "Paneles de escarcha", cat: "vidrio", body: `vec2 q=(uv-.5)*vec2(AR,1.); float d=9.; for(int i=0;i<3;i++){ d=min(d,rbox(q-vec2((float(i)-1.)*.28,0.),vec2(.12,.42),.05)); }
 vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; b+=S(uv+vec2(cos(a),sin(a))*.015); }
 return mix(S(uv)*.08,b/8.*1.2+vec3(.04),smoothstep(.003,-.003,d))+vec3(.4)*exp(-abs(d)*300.)*.3;` },
  { id: "semitono", pt: "Retícula", es: "Semitono", cat: "textura", body: `vec2 g=gl_FragCoord.xy/9.; vec3 col=S((floor(g)+.5)*9./uRes); float r=.62*sqrt(luma(col)); return col*1.5*smoothstep(r,r-.12,length(fract(g)-.5));` },
  { id: "mosaicos", pt: "Mosaicos", es: "Mosaicos", cat: "textura", body: `vec2 g=gl_FragCoord.xy/14.; vec3 col=S((floor(g)+.5)*14./uRes); vec2 f=abs(fract(g)-.5); return col*smoothstep(.5,.42,max(f.x,f.y))*(1.05-.2*length(fract(g)-.5));` },
  { id: "lineas-de-barrido", pt: "Linhas de varredura", es: "Líneas de barrido", cat: "textura", body: `return S(uv)*(.6+.4*sin(gl_FragCoord.y*1.3));` },
  { id: "grabado", pt: "Gravura", es: "Grabado", cat: "textura", body: `float l=luma(S(uv)); float s=.5+.5*sin((gl_FragCoord.x+gl_FragCoord.y)*.9); float s2=.5+.5*sin((gl_FragCoord.x-gl_FragCoord.y)*.9);
 return S(uv)*min(step(s,l*1.3)*.7+step(s2,l*1.3-.4)*.5,1.)*1.3;` },
  { id: "lienzo", pt: "Tela", es: "Lienzo", cat: "textura", body: `float w=.5+.25*sin(gl_FragCoord.x*1.4)+.25*sin(gl_FragCoord.y*1.4); return S(uv)*(.85+.25*w)*(.95+.1*noise(gl_FragCoord.xy*.3));` },
  { id: "pasos-de-pixel", pt: "Degraus de pixel", es: "Pasos de píxel", cat: "textura", body: `float s=6.+floor((1.-uv.x)*4.)*6.; vec2 g=floor(gl_FragCoord.xy/s)*s+s*.5; return S(g/uRes);` },
  { id: "arena-brillante", pt: "Areia brilhante", es: "Arena brillante", cat: "textura", body: `vec3 c=S(uv); float h=hash(floor(gl_FragCoord.xy)+floor(uTime*8.)); return c+vec3(1.)*step(.985,h)*luma(c)*2.+(h-.5)*.06;` },
  { id: "trama-de-lineas", pt: "Trama de linhas", es: "Trama de líneas", cat: "textura", body: `float l=luma(S(uv)); float y=fract(gl_FragCoord.y/5.); return S(uv)*1.4*step(abs(y-.5),l*.5+.02);` },
  { id: "estatica-suave", pt: "Estática suave", es: "Estática suave", cat: "textura", body: `return S(uv)+(hash(gl_FragCoord.xy+floor(uTime*20.))-.5)*.15;` },
  { id: "espejo", pt: "Espelho", es: "Espejo", cat: "movimiento", body: `return S(vec2(uv.x>.5?1.-uv.x:uv.x,uv.y));` },
  { id: "reflejo", pt: "Reflexo", es: "Reflejo", cat: "movimiento", body: `if(uv.y<.28){ vec3 r=S(vec2(uv.x,.56-uv.y+.01*sin(uv.y*200.+uTime)))*.4*smoothstep(0.,.28,uv.y); return S(uv)*.3+r; } return S(uv);` },
  { id: "derretir", pt: "Derreter", es: "Derretir", cat: "movimiento", body: `return S(uv+vec2(0.,noise(vec2(uv.x*25.,uTime*.2))*.06*(1.-uv.y)));` },
  { id: "barrido-de-movimiento", pt: "Rastro de movimento", es: "Barrido de movimiento", cat: "movimiento", body: `vec3 c=vec3(0.); for(int i=0;i<12;i++) c+=S(uv-vec2(float(i)*.006,0.)); return c/12.;` },
  { id: "eco-temporal", pt: "Eco temporal", es: "Eco temporal", cat: "movimiento", body: `vec3 c=S(uv); for(int i=1;i<5;i++){ float fi=float(i); c=max(c,S((uv-.5)*(1.+fi*.04)+.5)*(1.-fi*.2)); } return c;` },
  { id: "tunel-de-espejo", pt: "Túnel de espelho", es: "Túnel de espejo", cat: "movimiento", body: `vec3 c=vec3(0.); for(int i=0;i<5;i++){ float s=pow(.75,float(i)); vec2 u=(uv-.5)/s+.5; vec2 q=abs(u-.5); if(max(q.x,q.y)<.5) c=S(u)*(1.-float(i)*.12); } return c;` },
  { id: "metal-cepillado", pt: "Metal escovado", es: "Metal cepillado", cat: "luzcolor", body: `vec3 c=vec3(0.); for(int i=0;i<10;i++) c+=S(uv+vec2((float(i)-4.5)*.006,0.)); return c/10.*(.85+.3*hash(vec2(0.,floor(gl_FragCoord.y))));` },
  { id: "fuga-de-luz", pt: "Vazamento de luz", es: "Fuga de luz", cat: "luzcolor", body: `vec2 o=vec2(.15+.1*sin(uTime*.2),.8); return S(uv)+vec3(1.,.5,.2)*exp(-length((uv-o)*vec2(1.,1.5))*3.)*.6;` },
  { id: "separacion-espectral", pt: "Separação espectral", es: "Separación espectral", cat: "luzcolor", body: `vec2 o=(uv-.5)*.012; return vec3(S(uv+o).r,S(uv).g,S(uv-o).b);` },
  { id: "campo-de-bruma", pt: "Campo de bruma", es: "Campo de bruma", cat: "luzcolor", body: `vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; b+=S(uv+vec2(cos(a),sin(a))*.04); } return S(uv)*.7+b/8.*.7+vec3(.03);` },
  { id: "lavado-de-color", pt: "Lavagem de cor", es: "Lavado de color", cat: "luzcolor", body: `vec3 tint=.5+.5*cos(6.2831*(uTime*.03+vec3(0.,.33,.67))); return S(uv)*(.6+.6*tint);` },
  { id: "cuadricula-de-plano", pt: "Grade de planta", es: "Cuadrícula de plano", cat: "luzcolor", body: `vec2 g=abs(fract(uv*vec2(AR,1.)*12.)-.5); return S(uv)+vec3(.3,.5,.8)*smoothstep(.03,0.,min(g.x,g.y))*.25;` },
  { id: "deriva-rgb", pt: "Deriva RGB", es: "Deriva RGB", cat: "luzcolor", body: `vec2 o=vec2(sin(uTime*.7),cos(uTime*.5))*.008; return vec3(S(uv+o).r,S(uv).g,S(uv-o).b);` },
  { id: "barrido-de-borde", pt: "Varredura de borda", es: "Barrido de borde", cat: "luzcolor", body: `float x=uv.x+uv.y*.5-fract(uTime*.08)*2.; return S(uv)+vec3(.8,.9,1.)*exp(-abs(x-.2)*40.)*.35;` },
  { id: "interferencia", pt: "Interferência", es: "Interferencia", cat: "luzcolor", body: `float l=.5+.5*sin((uv.x*1.2+uv.y)*uRes.y*.8+sin(uv.y*20.+uTime)*3.); return S(uv)*(.5+.7*l);` },
  { id: "iris", pt: "Íris", es: "Iris", cat: "marco", body: `vec2 q=(uv-.5)*vec2(AR,1.); return S(uv)*smoothstep(.36,.26,length(q));` },
  { id: "fundido-para-letra", pt: "Fundo para letra", es: "Fundido para letra", cat: "marco", body: `return S(uv)*(1.-.65*exp(-pow((uv.y-.5)*3.5,2.)));` },
  { id: "tilt-shift", pt: "Tilt shift", es: "Tilt shift", cat: "marco", body: `float b=smoothstep(.15,.45,abs(uv.y-.5))*.02; vec3 c=vec3(0.);
 for(int i=0;i<9;i++){ float fi=float(i); c+=S(uv+vec2(cos(fi*2.4),sin(fi*2.4))*b*sqrt(fi/9.)); } return c/9.;` },
  { id: "fundido-de-alas", pt: "Esmaecer laterais", es: "Fundido de alas", cat: "marco", body: `return S(uv)*smoothstep(0.,.3,uv.x)*smoothstep(1.,.7,uv.x);` },
  { id: "foco", pt: "Foco", es: "Foco", cat: "marco", body: `vec2 c=vec2(.5+.3*sin(uTime*.3),.5+.15*cos(uTime*.23)); vec2 q=(uv-c)*vec2(AR,1.); return S(uv)*(.15+1.1*exp(-dot(q,q)*8.));` },
  { id: "ventana-de-arco", pt: "Janela em arco", es: "Ventana de arco", cat: "marco", body: `vec2 q=(uv-vec2(.5,.45))*vec2(AR,1.); float d=arch(q,.11,.2);
 return S(uv)*(smoothstep(.003,-.003,d)+exp(-abs(d)*60.)*.3)+vec3(.4,.6,1.)*exp(-abs(d)*150.)*.3;` },
  { id: "ventana-de-losa", pt: "Janela de placa", es: "Ventana de losa", cat: "marco", body: `vec2 q=(uv-.5)*vec2(AR,1.); float d=rbox(q,vec2(.07,.2),0.);
 return S(uv)*(smoothstep(.003,-.003,d)+exp(-abs(d)*60.)*.3)+vec3(.4,.6,1.)*exp(-abs(d)*150.)*.3;` },
  { id: "ordenar-pixeles", pt: "Ordenar pixels", es: "Ordenar píxeles", cat: "digital", body: `vec3 c=S(uv); vec3 m=c; for(int i=1;i<12;i++){ vec3 s=S(uv+vec2(0.,float(i)*.012)); if(luma(s)>luma(m)) m=s; } return mix(c,m,step(.3,luma(m)));` },
  { id: "falla-de-bloques", pt: "Falha de blocos", es: "Falla de bloques", cat: "digital", body: `vec2 b=floor(uv*vec2(8.,14.)); float h=hash(b+floor(uTime*4.)); return S(uv+step(.85,h)*vec2((hash(b+1.)-.5)*.1,0.));` },
  { id: "fosforo-crt", pt: "Fósforo CRT", es: "Fósforo CRT", cat: "digital", body: `vec2 q=uv*2.-1.; q*=1.+.05*vec2(q.y*q.y,q.x*q.x); vec2 u=q*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return vec3(0.);
 float m=mod(gl_FragCoord.x,3.); vec3 mask=m<1.?vec3(1.,.4,.4):m<2.?vec3(.4,1.,.4):vec3(.4,.4,1.); return S(u)*mask*1.5*(.75+.25*sin(gl_FragCoord.y*2.));` },
  { id: "muro-led", pt: "Parede de LED", es: "Muro LED", cat: "digital", body: `vec2 g=gl_FragCoord.xy/7.; return S((floor(g)+.5)*7./uRes)*1.6*smoothstep(.45,.25,length(fract(g)-.5));` },
  { id: "lamas-led", pt: "Lâminas de LED", es: "Lamas LED", cat: "digital", body: `float y=gl_FragCoord.y/6.; return S(vec2(uv.x,(floor(y)+.5)*6./uRes.y))*1.3*smoothstep(.5,.3,abs(fract(y)-.5));` },
  { id: "estirar-pixeles", pt: "Esticar pixels", es: "Estirar píxeles", cat: "digital", body: `float cut=.62+.05*sin(uTime*.3); return uv.x>cut?S(vec2(cut,uv.y))*(.9+.1*hash(vec2(0.,floor(gl_FragCoord.y/3.)))):S(uv);` },
  { id: "etalonaje-de-escena", pt: "Correção de palco", es: "Etalonaje de escena", cat: "digital", body: `vec3 c=pow(S(uv),vec3(1.15)); float l=luma(c); return mix(vec3(l),c,.8)*vec3(.95,1.,1.1)*1.15;` },
];
