// Generado desde demo/fondos-prueba.html (GLSL propio de Avivo). Los ids no cambian aunque cambie el nombre.
import type { EstItem } from './types';

/** Cuerpo de `vec3 L(vec2 p, vec2 uv, float t)`: p con centro (0,0) y alto 1. */
export const LOOKS: EstItem[] = [
  { id: "brillo-abajo", pt: "Brilho embaixo", es: "Brillo abajo", cat: "brillo", body: `float y=uv.y; float n=.85+.15*sin(p.x*2.5+t*.6)*sin(p.x*1.3-t*.4);
 return vec3(1.,.3,.8)*exp(-y*9.)*n+vec3(1.,.8,.95)*exp(-y*70.)*.8+vec3(.3,.06,.4)*exp(-y*2.5)*.3;` },
  { id: "luz-de-borde", pt: "Luz de borda", es: "Luz de borde", cat: "brillo", body: `float e=min(min(uv.x,1.-uv.x)*AR,min(uv.y,1.-uv.y)); float a=atan(p.y,p.x)/6.2831+t*.03;
 vec3 h=mix(vec3(1.,.45,.85),vec3(.85,1.,.45),.5+.5*sin(a*6.2831)); return h*(exp(-e*110.)*1.3+exp(-e*16.)*.22);` },
  { id: "borde-que-corre", pt: "Borda que corre", es: "Borde que corre", cat: "brillo", body: `float e=min(min(uv.x,1.-uv.x)*AR,min(uv.y,1.-uv.y)); float a=atan(p.y,p.x)/6.2831;
 float d=fract(a-t*.07+.5)-.5; float tail=exp(-abs(d)*9.)+.12; return vec3(1.,.5,.12)*(exp(-e*35.)*1.3+exp(-e*7.)*.35)*tail;` },
  { id: "malla", pt: "Malha", es: "Malla", cat: "brillo", body: `vec3 c=vec3(.01,.01,.03);
 c+=vec3(.2,.6,.85)*B(p,vec2(.45+.2*sin(t*.3),.12+.12*cos(t*.27)),.18);
 c+=vec3(.1,.35,.7)*B(p,vec2(.7,-.3+.1*sin(t*.2)),.25);
 c+=vec3(.55,.2,.6)*B(p,vec2(-.25+.15*cos(t*.23),-.4),.1);
 c+=vec3(.3,.15,.55)*B(p,vec2(-.65,.25+.1*sin(t*.31)),.15);
 c+=vec3(.6,.85,.95)*B(p,vec2(.1+.2*sin(t*.17),.45),.06)*.6; return c;` },
  { id: "polvo-de-oro", pt: "Pó de ouro", es: "Polvo de oro", cat: "brillo", body: `vec3 c=vec3(.07,.01,.06)+vec3(.12,.02,.1)*fbm(p*2.+t*.05);
 c+=vec3(1.,.55,.85)*stars(p*70.,.3,t)*.8+vec3(1.,.8,.95)*stars(p*28.+3.,.08,t*1.3)*1.2; return c;` },
  { id: "deriva", pt: "Deriva", es: "Deriva", cat: "brillo", body: `float x=dot(p,normalize(vec2(1.,.3)))+.15*sin(t*.2);
 vec3 c=mix(vec3(0.,.01,.03),vec3(.95,.55,.25),smoothstep(.05,.75,x)); c+=vec3(.15,.35,.6)*exp(-pow((x-.05)*4.,2.))*.7; return c;` },
  { id: "halo", pt: "Halo", es: "Halo", cat: "brillo", body: `float r=length(p), R=.27; float ins=smoothstep(R,R-.006,r);
 float st=smoothstep(.35,.75,.5+.5*sin((p.y+t*.02)*75.));
 vec3 col=mix(vec3(.45,.6,1.),vec3(1.,.45,.85),smoothstep(-R,R,p.y*.8+p.x*.5));
 return col*st*ins*1.2+col*exp(-max(r-R,0.)*18.)*.3*(1.-ins);` },
  { id: "barras-de-brillo", pt: "Barras de brilho", es: "Barras de brillo", cat: "brillo", body: `vec3 c=vec3(0.);
 for(int i=0;i<16;i++){ float fi=float(i); float x=(fi+.5)/16.*1.9-.95+.015*sin(t*.5+fi); float w=.003+.006*h1(fi);
  float b=.45+.55*(.5+.5*sin(t*.6+fi*1.7)); float d=abs(p.x-x);
  c+=mix(vec3(1.,.28,.08),vec3(1.,.7,.4),h1(fi+3.))*(exp(-d/w)+exp(-d/(w*9.))*.25)*b; }
 return c*(.55+.45*smoothstep(-.6,.5,p.y))*.8;` },
  { id: "larga-exposicion", pt: "Longa exposição", es: "Larga exposición", cat: "brillo", body: `vec2 q=rot(.45)*p; vec3 c=vec3(0.);
 for(int i=0;i<5;i++){ float fi=float(i); float x=-.35+fi*.17+.04*sin(t*.3+fi); float w=.03+.02*h1(fi);
  float len=smoothstep(.55,.1,abs(q.y-.1*sin(fi))); vec3 col=mix(vec3(.25,.4,1.),vec3(.85,.3,.95),fi/4.);
  c+=col*exp(-pow((q.x-x)/w,2.))*len*(.6+.4*noise(vec2(q.y*4.-t*.5,fi))); }
 return c*1.1;` },
  { id: "orbe-de-vidrio", pt: "Orbe de vidro", es: "Orbe de vidrio", cat: "brillo", body: `p*=.72; float r=length(p), R=.2; vec3 c=vec3(.01,.01,.015);
 if(r<R){ float z=sqrt(R*R-r*r)/R; vec3 n=vec3(p/R,z); float dif=max(dot(n,normalize(vec3(-.5,.6,.6))),0.);
  c=vec3(.06,.09,.12)*(.4+dif)+vec3(.35,.6,.65)*pow(1.-z,3.)*.8
   +vec3(.9)*pow(max(dot(reflect(vec3(0.,0.,-1.),n),normalize(vec3(-.4,.5,.7))),0.),30.)*.4;
  c+=vec3(.05,.08,.12)*fbm(p*8.+t*.1)*.6; }
 c+=vec3(.2,.4,.45)*exp(-abs(r-R)*120.)*.4; return c;` },
  { id: "anillo-de-halo", pt: "Anel de halo", es: "Anillo de halo", cat: "brillo", body: `float r=length(p); float d=abs(r-.2);
 vec3 col=mix(vec3(1.,.4,.1),vec3(1.,.8,.4),.5+.5*sin(atan(p.y,p.x)-t*.3)); return col*(exp(-d*90.)*1.2+exp(-d*14.)*.3);` },
  { id: "eclipse", pt: "Eclipse", es: "Eclipse", cat: "brillo", body: `float r=length(p), R=.19; float a=atan(p.y,p.x);
 vec3 col=mix(vec3(.3,.75,1.),vec3(.75,.3,1.),.5+.5*sin(a+t*.2+.8)); float o=smoothstep(R-.003,R+.003,r);
 return (col*exp(-max(r-R,0.)*9.)*1.2+vec3(.9,.95,1.)*exp(-abs(r-R)*250.))*o;` },
  { id: "eco", pt: "Eco", es: "Eco", cat: "brillo", body: `float r=length(p); vec3 c=vec3(0.);
 for(int i=0;i<6;i++){ float fi=float(i); float rr=fract(t*.04+fi/6.)*.75; float f=1.-rr/.75;
  c+=mix(vec3(.2,.8,.7),vec3(.7,.3,.9),fi/5.)*exp(-abs(r-rr)*70.)*f*.6; }
 c+=vec3(1.,.7,1.)*exp(-r*60.)*1.2+vec3(.6,.3,.8)*exp(-r*8.)*.25; return c;` },
  { id: "brillo-ancho", pt: "Brilho largo", es: "Brillo ancho", cat: "brillo", body: `float y=uv.y; float n=noise(vec2(p.x*1.5+t*.1,t*.05));
 vec3 c=mix(vec3(.01,.02,.05),vec3(.04,.12,.22),1.-y);
 c+=vec3(.75,.5,1.)*exp(-y*6.)*(.8+.4*n)+vec3(.4,.95,1.)*exp(-pow((y-.12-.05*n)*7.,2.))*.6; return c;` },
  { id: "barrido-espectral", pt: "Varredura espectral", es: "Barrido espectral", cat: "brillo", body: `vec2 q=rot(-.55)*p; float x=q.x+t*.03; vec3 c=vec3(.02,.01,.05);
 c+=vec3(.25,.3,1.)*exp(-pow((fract(x*.9)-.3)*5.,2.))*.9;
 c+=vec3(.9,.4,1.)*exp(-pow((fract(x*.9+.2)-.5)*6.,2.))*.7;
 c+=vec3(.4,.95,1.)*exp(-pow((fract(x*.9+.45)-.5)*7.,2.))*.8;
 return c*smoothstep(-.7,.2,q.y+.3);` },
  { id: "doble-barrido", pt: "Varredura dupla", es: "Doble barrido", cat: "brillo", body: `vec2 q=rot(-.7)*p; vec3 c=mix(vec3(.25,.1,.55),vec3(.02,.03,.12),uv.y);
 float a=q.x-.05+.08*sin(t*.3), b=q.x-.3+.08*sin(t*.25+1.);
 c+=vec3(.6,.95,1.)*(exp(-abs(a)*60.)+exp(-abs(a)*8.)*.3); c+=vec3(.5,.8,1.)*(exp(-abs(b)*80.)*.7+exp(-abs(b)*10.)*.2); return c;` },
  { id: "destellos", pt: "Cintilar", es: "Destellos", cat: "brillo", body: `return vec3(.01)+vec3(1.)*stars(p*90.,.12,t*2.)+vec3(1.,.95,.85)*stars(p*40.+1.7,.05,t*1.5)*1.3;` },
  { id: "oro-de-medianoche", pt: "Ouro da meia-noite", es: "Oro de medianoche", cat: "brillo", body: `vec2 q=p-vec2(0.,-.6); float a=atan(q.x,q.y), r=length(q);
 float s=stars(vec2(a*60.,r*40.-t*3.),.35,t); float ray=pow(.5+.5*sin(a*60.),20.)*.15;
 return vec3(1.,.6,.75)*(s*1.2+ray)*smoothstep(1.3,.2,r)*smoothstep(-1.,-.2,-abs(a))+vec3(.04,.02,.05);` },
  { id: "oro-rosa", pt: "Ouro rosé", es: "Oro rosa", cat: "brillo", body: `vec3 c=vec3(.04,.005,.012)+vec3(.15,.02,.04)*fbm(p*3.+t*.04);
 c+=vec3(1.,.35,.4)*stars(p*110.,.35,t)*.6+vec3(1.,.7,.6)*stars(p*45.+5.,.06,t)*.9; return c;` },
  { id: "luz-escondida", pt: "Luz escondida", es: "Luz escondida", cat: "luz", body: `float d=rbox(p,vec2(.34,.2),.06); if(d<0.) return vec3(0.);
 return vec3(1.,.42,.05)*(exp(-d*10.)*1.4+exp(-d*45.)*.6);` },
  { id: "barras-doradas", pt: "Barras douradas", es: "Barras doradas", cat: "luz", body: `float env=smoothstep(.12,.55,abs(p.x));
 float b=pow(.5+.5*sin(p.x*38.+sin(p.x*6.+t*.25)*2.5),3.)*(.6+.4*noise(vec2(p.x*20.,t*.2)));
 return vec3(1.,.68,.35)*b*env*(1.-abs(p.y)*.5)*1.1;` },
  { id: "rayos-dorados", pt: "Raios dourados", es: "Rayos dorados", cat: "luz", body: `vec2 q=p-vec2(0.,-.62); float a=atan(q.x,q.y); float r=length(q);
 float n=noise(vec2(a*24.,t*.08))*noise(vec2(a*55.+3.,t*.05)); float ray=pow(n,3.)*6.;
 return vec3(1.,.72,.35)*ray*smoothstep(1.4,.1,r)*smoothstep(1.3,.5,abs(a));` },
  { id: "cortina-de-agua", pt: "Cortina de água", es: "Cortina de agua", cat: "luz", body: `float n=fbm(vec2(p.x*28.,p.y*1.2-t*.25)); float m=noise(vec2(p.x*3.,t*.05));
 return mix(vec3(.3,.3,.85),vec3(.95,.9,1.),m)*pow(n,2.2)*1.7;` },
  { id: "profundidad-caustica", pt: "Profundidade cáustica", es: "Profundidad cáustica", cat: "luz", body: `vec2 q=vec2(p.x+.2*p.y,p.y); float n=fbm(vec2(q.x*14.,q.y*1.5-t*.15)); float m=fbm(vec2(q.x*4.,t*.05));
 return vec3(.35,.5,.65)*pow(n,1.6)*(.5+m)*1.2+vec3(.04,.07,.1);` },
  { id: "cielo-abierto", pt: "Céu aberto", es: "Cielo abierto", cat: "luz", body: `p*=.7; float d=rbox(p,vec2(.15,.15),.045);
 vec3 g=mix(vec3(.95,.55,.45),vec3(.35,.5,.95),smoothstep(.15,-.15,p.y)); if(d<0.) return g;
 return vec3(.45,.45,.82)*exp(-d*14.)*.45+vec3(.02,.015,.03);` },
  { id: "arco-abierto", pt: "Arco aberto", es: "Arco abierto", cat: "luz", body: `p*=.75; vec2 q=p-vec2(0.,.02); float d=arch(q,.1,.27);
 vec3 g=mix(vec3(.95,.45,.55),vec3(.55,.3,.75),smoothstep(-.25,.1,q.y)); if(d<0.) return g;
 return vec3(.6,.25,.5)*exp(-d*12.)*.35+vec3(.02,.01,.02);` },
  { id: "oculo", pt: "Óculo", es: "Óculo", cat: "luz", body: `p*=.75; vec2 q=p-vec2(0.,.05); float r=length(q), R=.21;
 vec3 g=mix(vec3(.35,.4,.95),vec3(1.,.85,.35),smoothstep(-R,R,q.y)); if(r<R) return g*(.9+.1*noise(q*8.+t*.2));
 return vec3(.5,.45,.6)*exp(-(r-R)*12.)*.35+vec3(.015);` },
  { id: "umbral", pt: "Limiar", es: "Umbral", cat: "luz", body: `float w=1.+.2*sin(t*.4);
 vec3 c=vec3(1.,.65,.45)*exp(-abs(p.y)*320.)*exp(-abs(p.x)*1.3*w)*1.3;
 c+=vec3(.7,.3,.2)*exp(-abs(p.y)*14.)*exp(-abs(p.x)*1.2)*.35; c+=vec3(.08,.03,.04)*(1.-uv.y)+vec3(.02,.01,.02); return c;` },
  { id: "campo-de-luz", pt: "Campo de luz", es: "Campo de luz", cat: "luz", body: `float n=fbm(p*1.2+t*.05);
 return mix(vec3(.2,.6,.55),vec3(.45,.35,.75),smoothstep(-.6,.6,p.x-p.y*.6+n*.5))*(.7+.3*n);` },
  { id: "pilar", pt: "Pilar", es: "Pilar", cat: "luz", body: `float sh=.7+.3*noise(vec2(p.y*6.-t*.6,t*.1));
 return vec3(.75,.7,1.)*exp(-abs(p.x)*70.)*1.4*sh+vec3(.35,.3,.95)*exp(-abs(p.x)*9.)*.45+vec3(.15,.1,.4)*exp(-abs(p.x)*2.)*.15;` },
  { id: "horizonte-curvo", pt: "Horizonte curvo", es: "Horizonte curvo", cat: "luz", body: `vec2 C=vec2(0.,-1.45); float d=length(p-C)-1.3;
 vec3 rim=mix(vec3(1.,.55,.35),vec3(1.,.8,.7),.5+.5*sin(p.x*2.+t*.2));
 vec3 c=rim*exp(-abs(d)*110.)*1.3+vec3(.9,.4,.4)*exp(-max(d,0.)*14.)*.25; if(d<0.) c+=vec3(.04,.02,.05)*(1.+d*3.);
 return c+vec3(.01,.01,.025);` },
  { id: "luz-de-seda", pt: "Luz de seda", es: "Luz de seda", cat: "luz", body: `float band=exp(-pow((p.y-.25*sin(p.x*1.8+t*.25)-.05)*2.6,2.));
 float n=sin(p.y*9.+3.*sin(p.x*2.2+t*.3)+1.5*sin(p.x*5.-t*.2)); float s=pow(.5+.5*n,4.);
 return mix(vec3(.6,.2,.45),vec3(1.,.85,.95),s)*band*(.3+s)+vec3(.02,.01,.03);` },
  { id: "horizonte-de-sucesos", pt: "Horizonte de eventos", es: "Horizonte de sucesos", cat: "luz", body: `float r=length(p); float R=.11; vec3 c=vec3(0.);
 vec2 q=rot(.08)*p; float e=abs(length(q*vec2(1.,4.2))-.25); float disk=exp(-e*35.)*smoothstep(.5,.15,abs(q.x));
 c+=vec3(1.,.95,.85)*disk*1.2*(.7+.3*noise(vec2(atan(q.y,q.x)*8.-t,1.)));
 c+=vec3(1.,.9,.8)*exp(-abs(r-R)*140.)*1.2; if(r<R) c=vec3(0.); c+=stars(p*50.,.06,t)*.5; return c;` },
  { id: "estanque", pt: "Lago", es: "Estanque", cat: "luz", body: `vec2 q=(p-vec2(0.,-.15))/vec2(.24,.045); float d=length(q)-1.;
 vec3 c=mix(vec3(.01,.03,.06),vec3(.02,.06,.12),uv.y); c+=vec3(.35,.95,1.)*(smoothstep(.15,-.2,d)*1.1+exp(-max(d,0.)*1.5)*.25); return c;` },
  { id: "piso-de-ondas", pt: "Piso de ondas", es: "Piso de ondas", cat: "luz", body: `float h=-.08; vec3 c=mix(vec3(.02,.02,.06),vec3(.08,.03,.15),smoothstep(.5,h,p.y));
 c+=vec3(.4,.35,1.)*exp(-abs(p.y-h)*120.)*.9;
 if(p.y<h){ float z=.25/(h-p.y); vec2 f=vec2(p.x*z,z); float rr=length(f-vec2(0.,2.5)); float w=.5+.5*sin(rr*6.-t*2.);
  c+=vec3(.25,.3,.9)*pow(w,6.)*exp(-z*.12)*.8+vec3(.1,.5,.8)*exp(-abs(p.x)*3.)*exp(-(h-p.y)*6.)*.3; }
 return c;` },
  { id: "columnas-de-luz", pt: "Colunas de luz", es: "Columnas de luz", cat: "luz", body: `float x=p.x*5.; float i=floor(x+.5); float d=abs(x-i);
 float b=.4+.6*h1(i)*(.7+.3*sin(t*.7+i*2.));
 return vec3(1.,.72,.3)*(exp(-d*40.)*1.2+exp(-d*6.)*.2)*b*(.6+.4*(1.-abs(p.y)));` },
  { id: "rayos-de-volumen", pt: "Raios de volume", es: "Rayos de volumen", cat: "luz", body: `vec2 q=rot(.65)*(p-vec2(-.7,.5));
 float beam=exp(-pow(q.x*2.8,2.))*smoothstep(-.2,.6,-q.y+1.); float st=.7+.3*noise(vec2(q.x*25.,t*.1));
 return vec3(.95,.88,.78)*beam*st*.9+vec3(.03,.025,.02);` },
  { id: "telones", pt: "Véus", es: "Telones", cat: "luz", body: `float n=noise(vec2(p.x*30.,t*.05)); float l=pow(.5+.5*sin(p.x*140.+n*6.),8.)*(.4+.6*n);
 float m=smoothstep(-.2,.85,p.x); return vec3(1.,.75,.3)*l*m*(1.-uv.y*.3)+vec3(1.,.6,.2)*m*m*.08;` },
  { id: "rayos-de-hielo", pt: "Raios de gelo", es: "Rayos de hielo", cat: "luz", body: `vec2 q=p-vec2(0.,-.55); float a=atan(q.x,q.y), r=length(q);
 float n=noise(vec2(a*14.,t*.05)); float ray=pow(n,4.)*5.+pow(noise(vec2(a*40.,3.)),6.)*3.;
 return vec3(.75,.85,1.)*ray*exp(-r*.8)*smoothstep(1.4,.6,abs(a))+vec3(.01,.015,.03);` },
  { id: "campo-profundo", pt: "Campo profundo", es: "Campo profundo", cat: "luz", body: `float n=fbm(p*1.6+vec2(t*.02,0.)); float m=fbm(p*3.-n+t*.03);
 vec3 c=mix(vec3(.15,.2,.6),vec3(.95,.95,1.),smoothstep(.45,.8,m)); c=mix(c,vec3(.75,.65,.5),smoothstep(.5,.75,n)*.5); return c*(.5+.6*n);` },
  { id: "cortina-espectral", pt: "Cortina espectral", es: "Cortina espectral", cat: "vidrio", body: `float row=floor((p.y+.5)*4.); float fy=fract((p.y+.5)*4.);
 vec3 col=row<1.?vec3(.95,.4,.95):row<2.?vec3(.9,.45,.35):row<3.?vec3(.35,.5,1.):vec3(.75,.35,.9);
 float x0=.45*sin(t*.15+row*1.9); float win=smoothstep(.35,.1,abs(p.x-x0)-.12);
 float st=.35+.65*(.5+.5*sin(p.x*260.)); float rm=smoothstep(0.,.06,fy)*smoothstep(1.,.94,fy);
 return col*win*st*rm*1.1;` },
  { id: "muro-de-vidrio", pt: "Parede de vidro", es: "Muro de vidrio", cat: "vidrio", body: `vec2 g=p*5.5; vec2 id=floor(g), f=fract(g)-.5; float h=hash(id); float tw=.5+.5*sin(t*.5+h*20.);
 vec3 col=mix(vec3(.55,.5,.95),vec3(.85,.8,1.),h); col=mix(col,vec3(.45,.65,1.),step(.7,hash(id+5.)));
 float m=smoothstep(.5,.44,max(abs(f.x),abs(f.y))); float bev=smoothstep(.5,.3,max(abs(f.x),abs(f.y)));
 return col*m*(.55+.45*bev)*(.75+.25*tw)+vec3(.15,.2,.35)*(1.-m)*.4;` },
  { id: "cuadros-en-rampa", pt: "Quadros em rampa", es: "Cuadros en rampa", cat: "vidrio", body: `vec2 q=rot(.1*sin(t*.2))*p; float d=max(abs(q.x),abs(q.y));
 float k=fract(d*7.-t*.1); float ring=smoothstep(0.,.15,k)*smoothstep(1.,.55,k);
 float shade=.5+.5*dot(normalize(q+1e-4),normalize(vec2(-1.,1.)));
 vec3 col=mix(vec3(.25,.3,.7),vec3(.95,.97,1.),shade*ring); return col*ring*smoothstep(.36,.3,d)+vec3(.02,.02,.04);` },
  { id: "ondas-de-vidrio", pt: "Ondas de vidro", es: "Ondas de vidrio", cat: "vidrio", body: `float r=length(p); float a=atan(p.y,p.x); float ring=.5+.5*sin(r*45.-t*1.2);
 vec3 col=mix(vec3(.3,.5,1.),vec3(1.,.45,.8),.5+.5*sin(a+r*6.+t*.2)); col=mix(col,vec3(1.),pow(ring,6.)*.7);
 return col*(.35+.65*ring)*smoothstep(.36,.3,r)+vec3(.03,.03,.05);` },
  { id: "paneles-esmerilados", pt: "Painéis foscos", es: "Paneles esmerilados", cat: "vidrio", body: `vec3 c=vec3(.02,.015,.03); float fy=p.y; float refl=1.;
 if(p.y<-.2){ fy=-.4-p.y; refl=.35*smoothstep(-.5,-.2,p.y); }
 for(int i=0;i<8;i++){ float fi=float(i); float x=-.55+fi*.16+.02*sin(t*.3+fi); float hgt=.18+.07*h1(fi*3.);
  float d=rbox(vec2(p.x-x,fy-(hgt-.2)),vec2(.035,hgt),.035); vec3 col=mod(fi,2.)<1.?vec3(.95,.3,.65):vec3(.35,.5,1.);
  float sh=.6+.4*sin((p.x-x)*40.); c+=col*(smoothstep(.003,-.003,d)*.8*sh+exp(-max(d,0.)*40.)*.15)*refl; }
 return c;` },
  { id: "filas-de-arcos", pt: "Fileiras de arcos", es: "Filas de arcos", cat: "vidrio", body: `vec3 c=vec3(.02,.015,.03); float fy=p.y; float refl=1.;
 if(p.y<-.2){ fy=-.4-p.y; refl=.35*smoothstep(-.5,-.2,p.y); }
 for(int i=0;i<7;i++){ float fi=float(i); float x=-.48+fi*.16; float hh=.25+.12*h1(fi*5.);
  float d=arch(vec2(p.x-x,fy-(-.2+hh)),.05,hh); vec3 col=mod(fi,2.)<1.?vec3(.35,.5,1.):vec3(.95,.35,.7);
  float g=.6+.4*(fy+.2)/(hh+.05); c+=col*(smoothstep(.003,-.003,d)*.8*g+exp(-max(d,0.)*35.)*.15)*refl*(.8+.2*sin(t*.5+fi)); }
 return c;` },
  { id: "losa-de-luz", pt: "Placa de luz", es: "Losa de luz", cat: "vidrio", body: `p*=.85; vec2 q=p; float refl=1.; if(p.y<-.25){ q.y=-.5-p.y; refl=.3*smoothstep(-.5,-.25,p.y); }
 float d=rbox(q-vec2(0.,-.02),vec2(.065,.23),.004);
 vec3 c=vec3(1.,.92,.75)*smoothstep(.002,-.002,d)*(.85+.15*(q.y+.25))+vec3(.7,.5,1.)*exp(-max(d,0.)*16.)*.5*(.9+.1*sin(t));
 return c*refl+vec3(.01,.01,.02);` },
  { id: "elipse-flotante", pt: "Elipse flutuante", es: "Elipse flotante", cat: "vidrio", body: `vec2 q=p; float refl=1.; if(p.y<-.12){ q.y=-.24-p.y; refl=.25*smoothstep(-.4,-.12,p.y); }
 vec2 e=(q-vec2(0.,.17+.01*sin(t*.5)))/vec2(.2,.055); float d=length(e)-1.;
 vec3 col=mix(vec3(.35,.85,.95),vec3(1.,.95,.6),smoothstep(-.2,.2,q.x));
 return (col*smoothstep(.05,-.05,d)*1.1+col*exp(-max(d,0.)*3.)*.18)*refl+vec3(.01,.015,.02);` },
  { id: "pila-de-vidrio", pt: "Pilha de vidro", es: "Pila de vidrio", cat: "vidrio", body: `vec3 c=vec3(.01,.01,.03);
 for(int i=0;i<9;i++){ float fi=float(i); float x=-.38+fi*.09+.01*sin(t*.4+fi); float d=rbox(p-vec2(x,0.),vec2(.07,.2),.07);
  vec3 col=mix(vec3(.2,.3,.8),vec3(.9,.45,.75),fi/8.)*(.6+.5*smoothstep(-.2,.2,p.y));
  float m=smoothstep(.003,-.003,d); c=mix(c,col*(.7+.3*smoothstep(0.,-.05,d)),m*.85)+vec3(.8,.85,1.)*exp(-abs(d)*120.)*.35; }
 return c;` },
  { id: "luz-estriada", pt: "Luz canelada", es: "Luz estriada", cat: "vidrio", body: `float f=fract(p.x*22.)-.5; vec2 q=p+vec2(f*.08,0.);
 vec3 c=vec3(1.,.7,.35)*B(q,vec2(-.3+.15*sin(t*.2),0.),.05)*1.3+vec3(.4,.55,1.)*B(q,vec2(.3,.05+.1*cos(t*.25)),.04)*1.2;
 return c*(.75+.35*(1.-abs(f)*2.))+vec3(.04,.04,.06);` },
  { id: "aletas-de-vidrio", pt: "Aletas de vidro", es: "Aletas de vidrio", cat: "vidrio", body: `vec3 c=mix(vec3(.08,.1,.35),vec3(.6,.15,.35),uv.x)*.8;
 for(int i=0;i<9;i++){ float fi=float(i); float x=-.3+fi*.075; float w=.012+.012*fi/8.;
  float d=rbox(p-vec2(x,0.),vec2(w,.2-.005*fi),.002); float g=smoothstep(-w,w,p.x-x);
  vec3 col=mix(vec3(.5,.5,.7),vec3(1.,.95,1.),g)*(.6+.4*sin(t*.4+fi)); c=mix(c,col,smoothstep(.002,-.002,d)*.85); }
 return c;` },
  { id: "toro-de-vidrio", pt: "Toro de vidro", es: "Toro de vidrio", cat: "vidrio", body: `vec2 q=rot(t*.08)*p; q.y*=1.6; float R=.32, w=.05+.09*uK1;
 float r=length(q), a=atan(q.y,q.x), d=r-R, x=clamp(d/w,-1.,1.), h=sqrt(max(0.,1.-x*x));
 vec2 dir=q/max(r,1e-4); vec3 n=normalize(vec3(dir*x,h+.001)); vec3 Ld=normalize(vec3(-.5,.6,.65));
 float diff=max(dot(n,Ld),0.), spec=pow(max(dot(reflect(-Ld,n),vec3(0.,0.,1.)),0.),40.), fres=pow(1.-h,3.);
 float bands=.5+.5*sin(a*(2.+floor(uK2*6.))+x*4.+t*.5);
 vec3 glass=vec3(.22,.32,.55)*(.25+.55*diff)*(.55+.45*bands)+vec3(.8,.9,1.)*fres*1.2+vec3(1.)*spec*1.6;
 vec3 bg=vec3(.015,.02,.045)+vec3(.15,.2,.42)*exp(-r*r*5.)*.45;
 return mix(bg,glass,smoothstep(w,w*.9,abs(d)))+vec3(.4,.5,.9)*exp(-abs(abs(d)-w)*40.)*.18;`, knobs: [{"pt":"Espessura","es":"Grosor"},{"pt":"Faixas","es":"Franjas"}] },
  { id: "seda-pellizcada", pt: "Seda franzida", es: "Seda pellizcada", cat: "fluido", body: `vec2 c=vec2(.55*sin(t*.07),.38); vec2 q=p-c; float r=length(q), a=atan(q.y,q.x);
 float folds=5.+10.*uK1; float w=a*folds+sin(r*3.-t*.3)*1.2*(.4+uW*.6)+fbm(vec2(a*2.,r*1.5-t*.1))*2.;
 float sheen=pow(.5+.5*sin(w),2.)*(.4+.6*smoothstep(1.6,0.,r)); float ridge=pow(.5+.5*cos(w),24.);
 vec3 col=mix(vec3(.07,.06,.11),vec3(.86,.82,.96),sheen)+vec3(1.)*ridge*smoothstep(1.4,.2,r)*(.25+.6*uK2);
 return col*(.55+.45*(.5+.5*sin(w+1.2)))*smoothstep(2.2,.1,r);`, knobs: [{"pt":"Dobras","es":"Pliegues"},{"pt":"Brilho do tecido","es":"Brillo de la tela"}] },
  { id: "ambar-y-azul", pt: "Âmbar e azul", es: "Ámbar y azul", cat: "fluido", body: `vec2 q=rot(-.35)*p; float v=q.y*7.+sin(q.x*2.+t*.4)*.6+t*.15; float f=fract(v);
 vec3 col=f<.33?vec3(1.,.4,.6):f<.66?vec3(.25,.45,1.):vec3(.95,.95,1.); float soft=smoothstep(0.,.15,f)*smoothstep(1.,.85,f);
 return mix(vec3(.02,.03,.12),col,.4+.6*soft)*(.6+.4*noise(q*3.+t*.1));` },
  { id: "barrido-de-degrade", pt: "Varredura de degradê", es: "Barrido de degradé", cat: "fluido", body: `float x=p.x+.3*sin(p.y*1.2+t*.2);
 vec3 c=mix(vec3(.08,.02,.06),vec3(.25,.3,.9),smoothstep(-.3,.4,x)); c=mix(c,vec3(.8,.25,.25),exp(-pow((x+.1)*3.,2.))*.5);
 return c*(1.-.4*uv.y);` },
  { id: "plasma", pt: "Plasma", es: "Plasma", cat: "fluido", body: `vec2 q=p+.3*vec2(fbm(p*1.5+t*.05),fbm(p*1.5-t*.04+3.))*uW; float n=fbm(q*1.8);
 vec3 c=mix(vec3(.15,0.,.12),vec3(.85,.2,.4),smoothstep(.3,.6,n)); c=mix(c,vec3(1.,.6,.2),smoothstep(.55,.8,n));
 return c*(.6+.5*smoothstep(-.6,.4,p.y));` },
  { id: "flujo", pt: "Fluxo", es: "Flujo", cat: "fluido", body: `vec2 q=p+.4*vec2(fbm(p*2.+t*.06),fbm(p*2.-t*.05+5.))*uW; float n=fbm(q*2.2);
 return mix(vec3(.1,.08,.35),vec3(.45,.5,1.),smoothstep(.3,.75,n))*(.5+.7*n);` },
  { id: "onda-de-seda", pt: "Onda de seda", es: "Onda de seda", cat: "fluido", body: `float y=p.y-.15*sin(p.x*2.+t*.3); float b=exp(-pow(y*3.,2.));
 return mix(vec3(.04,.01,.05),vec3(.7,.3,.65),b*(.6+.4*fbm(p*2.+t*.05)));` },
  { id: "banco-de-niebla", pt: "Banco de névoa", es: "Banco de niebla", cat: "fluido", body: `float n=fbm(vec2(p.x*2.+t*.05,p.y*3.)); float m=smoothstep(.2,-.4,p.y);
 return mix(vec3(.01,.02,.03),vec3(.45,.55,.55),n*m*1.2)+vec3(.05,.08,.1)*(1.-uv.y)*.3;` },
  { id: "seda-esmeralda", pt: "Seda esmeralda", es: "Seda esmeralda", cat: "fluido", body: `float v=sin(p.x*9.+sin(p.y*2.5+t*.35)*2.*uW+sin(p.x*3.-t*.2)); float s=pow(.5+.5*v,3.);
 return mix(vec3(0.,.03,.02),vec3(.3,1.,.6),s)*(.4+.6*s);` },
  { id: "saten-perla", pt: "Cetim pérola", es: "Satén perla", cat: "fluido", body: `vec2 q=rot(.4)*p; float v=sin(q.y*6.+sin(q.x*2.+t*.3)*1.8*uW); float s=pow(.5+.5*v,2.);
 return mix(vec3(.08),vec3(.92,.92,.95),s);` },
  { id: "cortina-de-puntos", pt: "Cortina de pontos", es: "Cortina de puntos", cat: "escenario", body: `vec2 g=p*vec2(55.,30.); vec2 f=fract(g)-.5; vec2 id=floor(g);
 float w=.5+.5*sin(id.x*.25+t*.8)*sin(id.y*.15-t*.5); float dd=smoothstep(.35,.15,length(f));
 vec3 col=mix(vec3(.3,.5,1.),vec3(1.,.65,.3),smoothstep(-.3,.3,p.x)); return col*dd*w*(.3+.7*w);` },
  { id: "abanicos", pt: "Leques", es: "Abanicos", cat: "escenario", body: `float a=atan(p.y,p.x), r=length(p); float ray=pow(.5+.5*sin(a*48.),40.);
 float dash=step(.5,fract(r*40.-t*2.+h1(floor(a*7.64))));
 return vec3(1.,.5,.35)*ray*dash*smoothstep(.05,.3,r)*smoothstep(1.,.3,r)+vec3(.02,.01,.01);` },
  { id: "rayos", pt: "Raios", es: "Rayos", cat: "escenario", body: `vec2 q=p-vec2(0.,-.55); float a=atan(q.x,q.y), r=length(q); float n=fbm(vec2(a*5.,r*1.5-t*.4));
 float ray=pow(n,2.)*smoothstep(1.3,.2,r)*smoothstep(1.6,.4,abs(a)); return mix(vec3(.5,.1,0.),vec3(1.,.6,.25),ray)*ray*2.;` },
  { id: "lamas-onduladas", pt: "Lâminas onduladas", es: "Lamas onduladas", cat: "escenario", body: `float y=p.y-.25*sin(p.x*2.5+t*.4)+p.x*.3; float band=exp(-pow(y*3.,2.)); float sl=.5+.5*sin(p.y*140.);
 return mix(vec3(.2,.8,.75),vec3(.65,.35,1.),smoothstep(-.5,.5,p.x))*band*sl;` },
  { id: "haz-de-escaneo", pt: "Feixe de varredura", es: "Haz de escaneo", cat: "escenario", body: `float y1=-.47+.02*sin(t*.5); vec3 c=vec3(.3,.8,1.)*(exp(-abs(p.y-y1)*250.)*1.3+exp(-abs(p.y-y1)*15.)*.3);
 c+=vec3(.2,.4,.8)*exp(-abs(p.y-.48)*300.)*.5; c+=vec3(.03,.05,.12)*(1.-uv.y); return c;` },
  { id: "estelas", pt: "Rastros", es: "Estelas", cat: "escenario", body: `vec2 q=rot(.5)*p; vec2 g=vec2(q.x*40.,q.y*5.+t*.4); vec2 id=floor(g), f=fract(g);
 float s=step(.85,hash(id))*smoothstep(0.,.15,f.y)*smoothstep(1.,.5,f.y)*smoothstep(.5,.1,abs(f.x-.5));
 return vec3(.9,.25,.2)*s*.7+vec3(.03,.01,.012);` },
  { id: "planos-laser", pt: "Planos de laser", es: "Planos láser", cat: "escenario", body: `vec3 c=vec3(0.);
 for(int i=0;i<6;i++){ float fi=float(i); float s=fi<3.?1.:-1.; vec2 o=vec2(.95*s,.35-mod(fi,3.)*.12);
  float ang=(.15+mod(fi,3.)*.08+.05*sin(t*.4+fi))*s; vec2 n=vec2(sin(ang),cos(ang)); float d=abs(dot(p-o,n));
  c+=mix(vec3(.4,.5,1.),vec3(1.,.95,.9),h1(fi))*(exp(-d*90.)+exp(-d*10.)*.2)*exp(-length(p-o)*.8); }
 return c;` },
  { id: "planeta-saliendo", pt: "Planeta nascendo", es: "Planeta saliendo", cat: "escenario", body: `vec2 C=vec2(0.,-1.05+.06*sin(t*.05)); float R=.72+.3*uK1; float r=length(p-C), d=r-R;
 vec2 Sp=C+vec2(.16*sin(t*.03),R+.012); float sd=length(p-Sp);
 vec3 c=vec3(.004,.006,.02)+vec3(1.)*stars(p*60.,.15,t)*.6*smoothstep(0.,.3,d);
 c+=vec3(.3,.5,1.)*exp(-max(d,0.)*9.)*.55*step(0.,d)+vec3(.6,.8,1.)*exp(-abs(d)*60.)*.9;
 float sun=exp(-sd*8.)*(.5+.8*uK2)+exp(-sd*40.)*1.4; float flare=exp(-abs(p.y-Sp.y)*60.)*exp(-abs(p.x-Sp.x)*1.8)*.8*(.4+uK2);
 c+=vec3(1.,.86,.62)*(sun+flare)*step(-.002,d);
 if(d<0.){ vec2 n2=(p-C)/R; float z=sqrt(max(0.,1.-dot(n2,n2))); vec3 nn=vec3(n2,z); vec3 Ld=normalize(vec3(Sp-C,-.35));
  float lit=max(dot(nn,Ld),0.); float cl=fbm(n2*4.+vec2(t*.01,0.));
  c=mix(vec3(.02,.04,.09),vec3(.16,.26,.46),cl)*(.12+1.3*pow(lit,1.5))+vec3(.5,.7,1.)*pow(1.-z,4.)*.6; }
 return c;`, knobs: [{"pt":"Tamanho do planeta","es":"Tamaño del planeta"},{"pt":"Força do sol","es":"Fuerza del sol"}] },
  { id: "muro-de-bloques", pt: "Parede de blocos", es: "Muro de bloques", cat: "escenario", body: `vec2 g=p*vec2(9.,14.); vec2 id=floor(g), f=fract(g)-.5;
 float lvl=.5+.45*sin(id.x*.7+t*.9)*cos(id.x*.3-t*.5); float on=step((id.y+7.)/14.,lvl);
 float m=smoothstep(.5,.38,abs(f.x))*smoothstep(.5,.3,abs(f.y)); vec3 col=mix(vec3(1.,.75,.2),vec3(.9,.2,.1),(id.y+7.)/14.);
 return col*m*(.15+.85*on)*(.8+.2*sin(f.y*6.));` },
  { id: "mosaico-de-paneles", pt: "Mosaico de painéis", es: "Mosaico de paneles", cat: "escenario", body: `vec2 g=p*vec2(10.,8.); vec2 id=floor(g), f=fract(g); float h=hash(id); float b=pow(.5+.5*sin(t*.8+h*30.),2.);
 float m=smoothstep(0.,.08,f.x)*smoothstep(1.,.92,f.x)*smoothstep(0.,.08,f.y)*smoothstep(1.,.92,f.y);
 return mix(vec3(.05,.3,.8),vec3(.4,.9,1.),h)*m*b*(.4+.6*f.y);` },
  { id: "corredor-de-luz", pt: "Corredor de luz", es: "Corredor de luz", cat: "escenario", body: `vec2 q=p; float fy=-.32, refl=1.; if(q.y<fy){ q.y=2.*fy-q.y; refl=.35*smoothstep(-.9,fy,p.y); }
 vec3 tint=mix(vec3(.6,.75,1.),vec3(1.,.75,.45),uK2); vec3 c=vec3(0.); float n=5.+floor(uK1*6.); vec2 vp=vec2(0.,.02);
 for(int i=0;i<11;i++){ float fi=float(i); if(fi>=n) break; float z=fract((fi-t*.25*(.3+uW))/n); float s=1.2/(1.+z*12.);
  float d=abs(rbox(q-vp*(1.-s),vec2(.62,.42)*s,.05*s)); float k=smoothstep(0.,.08,z)*(1.-z);
  c+=tint*exp(-d/(.005*s+.0012))*k*.9+tint*exp(-d*25.)*k*.06; }
 c+=tint*exp(-length(q-vp)*14.)*.6; return c*refl+vec3(.01,.01,.02);`, knobs: [{"pt":"Quantidade de molduras","es":"Cantidad de marcos"},{"pt":"Cor quente","es":"Color cálido"}] },
  { id: "arreglo-de-barras", pt: "Conjunto de barras", es: "Arreglo de barras", cat: "escenario", body: `vec2 q=p; float refl=1.; if(p.y<-.05){ q.y=-.1-p.y; refl=.3; }
 float x=q.x*28.; float i=floor(x+.5); float f=abs(x-i); float h=.08+.3*h1(i)*(.6+.4*sin(t*.8+i));
 float m=smoothstep(.25,.1,f)*step(-.05,q.y)*step(q.y,h-.05);
 return mix(vec3(.4,.5,1.),vec3(1.),h1(i+2.))*m*refl*(.5+.5*(q.y+.05)/h);` },
  { id: "portal", pt: "Portal", es: "Portal", cat: "escenario", body: `p*=.7; float d=rbox(p,vec2(.1,.2),.1); vec3 g=mix(vec3(.75,.55,1.),vec3(.2,.35,.9),smoothstep(-.2,.2,p.y));
 if(d<0.) return g*(.8+.2*noise(p*6.+t*.2)); return g*exp(-d*12.)*.4+vec3(.01,.01,.03);` },
  { id: "anillos", pt: "Anéis", es: "Anillos", cat: "formas", body: `p*=.8; float r=length(p); float k=.5+.5*sin(r*28.-t);
 return mix(vec3(.35,.9,.5),vec3(.6,.3,.9),.5+.5*sin(r*6.-t*.3))*pow(k,3.)*exp(-r*2.5)*1.3;` },
  { id: "arco", pt: "Arco", es: "Arco", cat: "formas", body: `float r=length(p-vec2(0.,-.05)); float d=abs(r-.22); float a=atan(p.y+.05,p.x); float m=smoothstep(.6,-.4,sin(a+.3*sin(t*.3)));
 return vec3(1.,.88,.65)*(exp(-d*120.)*1.2+exp(-d*14.)*.3)*(.15+.85*m);` },
  { id: "ola-de-puntos", pt: "Onda de pontos", es: "Ola de puntos", cat: "formas", body: `vec3 c=vec3(0.);
 for(int i=0;i<10;i++){ float fi=float(i); float z=1.+fi*.25;
  float y=-.05-.18/z+.12*sin(p.x*3.*z+t*.6+fi*.5)*noise(vec2(p.x*2.*z,fi))/z; float d=abs(p.y-y);
  c+=mix(vec3(.2,.9,.6),vec3(.3,.6,1.),fi/9.)*exp(-d*200.*z)*.5/z; }
 return c;` },
  { id: "globo-de-puntos", pt: "Globo de pontos", es: "Globo de puntos", cat: "formas", body: `p*=.62; float r=length(p), R=.24; vec3 c=vec3(0.,.01,.03)+vec3(.2,.4,.9)*exp(-abs(r-R)*30.)*.3;
 if(r<R){ float z=sqrt(R*R-r*r); vec3 n=vec3(p,z)/R; float lat=asin(n.y), lon=atan(n.x,n.z)+t*.2;
  vec2 f=fract(vec2(lon,lat)*12./3.1416)-.5; c+=vec3(.35,.75,1.)*smoothstep(.22,.05,length(f))*(.3+.7*n.z); }
 return c;` },
  { id: "moire", pt: "Moiré", es: "Moiré", cat: "formas", body: `float a=sin(p.y*90.+sin(p.x*3.+t*.3)*4.); float b=sin(p.y*92.+sin(p.x*3.3-t*.25)*4.2);
 return vec3(1.,.72,.35)*pow(.5+.5*a*b,3.)*(.5+.5*sin(p.x*12.))+vec3(.03,.02,.01);` },
  { id: "damero-deformado", pt: "Xadrez deformado", es: "Damero deformado", cat: "formas", body: `vec2 q=p+.08*vec2(sin(p.y*4.+t*.5),sin(p.x*4.-t*.4))*uW; vec2 g=floor(q*12.); float ch=mod(g.x+g.y,2.);
 return mix(vec3(.3,.45,1.),vec3(1.,.35,.75),smoothstep(-.6,.6,q.x+q.y*.5))*(.25+.75*ch);` },
  { id: "piso-cuadriculado", pt: "Piso quadriculado", es: "Piso cuadriculado", cat: "formas", body: `float h=0.; vec3 c=vec3(.03,0.,.06)+vec3(.6,.1,.5)*exp(-abs(p.y-h)*25.)*.4;
 if(p.y<h){ float z=.3/(h-p.y); vec2 g=abs(fract(vec2(p.x*z,z+t*.6))-.5); float l=min(g.x,g.y);
  c+=vec3(1.,.2,.8)*(1.-smoothstep(0.,.04*z,l))*exp(-z*.08)*1.2; }
 return c;` },
  { id: "lineas-de-duna", pt: "Linhas de duna", es: "Líneas de duna", cat: "formas", body: `float i=floor(p.y*12.+.5); float yy=p.y-i/12.-.02*sin(p.x*4.+t*.5+i)-.01*sin(p.x*9.-t*.3);
 return vec3(1.,.55,.2)*exp(-abs(yy)*400.)*(.6+.4*sin(i));` },
  { id: "anillos-de-fase", pt: "Anéis de fase", es: "Anillos de fase", cat: "formas", body: `vec2 q=p-vec2(.25,0.); float r=length(q); float l=exp(-abs(fract(r*14.-t*.2)-.5)*40.);
 return mix(vec3(.3,.6,1.),vec3(.8,.3,.9),.5+.5*sin(atan(q.y,q.x)+t*.2))*l*smoothstep(.75,.1,r);` },
  { id: "rejilla-de-escaneo", pt: "Grade de varredura", es: "Rejilla de escaneo", cat: "formas", body: `vec2 g=abs(fract(p*8.)-.5); float l=min(g.x,g.y); float scan=exp(-abs(fract(uv.y-t*.05)-.5)*12.);
 return vec3(.1,.8,.5)*exp(-l*60.)*.25*(.3+scan)+vec3(0.,.04,.03);` },
  { id: "esfera-de-alambre", pt: "Esfera de arame", es: "Esfera de alambre", cat: "formas", body: `p*=.62; float r=length(p), R=.24; vec3 c=vec3(0.,.01,.03);
 if(r<R){ float z=sqrt(R*R-r*r); vec3 n=vec3(p,z)/R; float lat=asin(n.y); float lon=atan(n.x,n.z)+t*.25; float lon2=atan(n.x,-n.z)+t*.25;
  float a=abs(fract(lat*8./3.1416)-.5), b=abs(fract(lon*8./3.1416)-.5), b2=abs(fract(lon2*8./3.1416)-.5);
  c+=vec3(.3,.6,1.)*exp(-min(a,b)*30.)*(.4+.6*n.z)+vec3(.2,.4,.9)*exp(-min(a,b2)*30.)*.2; }
 c+=vec3(.3,.6,1.)*exp(-abs(r-R)*80.)*.4; return c;` },
  { id: "cubo-de-alambre", pt: "Cubo de arame", es: "Cubo de alambre", cat: "formas", body: `p*=.55; float a=t*.3, b=t*.2;
 mat3 R=mat3(cos(a),0.,sin(a),0.,1.,0.,-sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(b),-sin(b),0.,sin(b),cos(b)); float d=1e5;
 for(int i=0;i<8;i++){ float fi=float(i); vec3 v=vec3(mod(fi,2.),mod(floor(fi/2.),2.),floor(fi/4.))*2.-1.;
  for(int k=0;k<3;k++){ vec3 e=k==0?vec3(1.,0.,0.):k==1?vec3(0.,1.,0.):vec3(0.,0.,1.);
   if(dot(v,e)<0.){ vec3 A=R*v, Bv=R*(v+2.*e); d=min(d,sdSeg(p,A.xy*.17/(1.+A.z*.12),Bv.xy*.17/(1.+Bv.z*.12))); } } }
 return vec3(.3,.95,.5)*(exp(-d*500.)+exp(-d*40.)*.25);` },
  { id: "cuadrados-anidados", pt: "Quadrados aninhados", es: "Cuadrados anidados", cat: "formas", body: `p*=.8; float d=max(abs(p.x),abs(p.y)); float l=exp(-abs(fract(d*5.-t*.12)-.5)*25.);
 return vec3(1.,.45,.12)*l*smoothstep(.6,.05,d)*1.1;` },
  { id: "vidrio-estatico", pt: "Vidro estático", es: "Vidrio estático", cat: "tinta", body: `vec3 c=blobs(p,t); float d=rbox(p,vec2(.25,.12),.01);
 if(d<0.){ c=c*.6+vec3(hash(floor(p*200.)+floor(t*12.)))*.12; c*=.8+.2*sin(p.y*200.); }
 return c+vec3(.5)*exp(-abs(d)*300.)*.3;` },
  { id: "bandas-de-escaneo", pt: "Faixas de varredura", es: "Bandas de escaneo", cat: "tinta", body: `vec3 c=blobs(p,t); c+=vec3(.6,.55,.7)*exp(-abs(fract(p.y*3.6+.2)-.5)*80.)*.25; return c*(.85+.15*sin(p.y*260.));` },
  { id: "panel-de-escaneo", pt: "Painel de varredura", es: "Panel de escaneo", cat: "tinta", body: `vec3 c=blobs(p,t)*1.1; float d=rbox(p,vec2(.35,.12),.02); float d2=rbox(p,vec2(.3,.09),.01);
 c+=vec3(.6,.6,.7)*(exp(-abs(d)*200.)+exp(-abs(d2)*200.)*.6)*.5; if(d2<0.) c*=.55+.1*sin(p.y*300.); return c;` },
  { id: "dos-tintas", pt: "Duas tintas", es: "Dos tintas", cat: "tinta", body: `vec2 q=p+.5*vec2(fbm(p*2.+t*.04),fbm(p*2.+4.-t*.03))*uW; float a=fbm(q*2.5), b=fbm(q*2.5+7.);
 return vec3(.02,.02,.05)+vec3(1.,.55,.15)*pow(a,2.5)*1.4+vec3(.25,.3,.9)*pow(b,2.)*1.3;` },
  { id: "columnas-de-humo", pt: "Colunas de fumaça", es: "Columnas de humo", cat: "tinta", body: `vec3 c=vec3(.02,.02,.04);
 for(int i=0;i<5;i++){ float fi=float(i); float x=-.5+fi*.25; float n=fbm(vec2(p.x*6.+fi,p.y*2.-t*.3)); float d=abs(p.x-x+.03*(n-.5));
  c+=(mod(fi,2.)<1.?vec3(1.,.7,.35):vec3(.5,.55,1.))*(exp(-d*120.)*.9+exp(-d*14.)*.25*n); }
 return c;` },
  { id: "semitono-de-tinta", pt: "Retícula de tinta", es: "Semitono de tinta", cat: "tinta", body: `vec3 g=blobs(p,t); float l=sqrt(luma(g)); vec2 f=fract(p*60.)-.5;
 return g*.5+g*smoothstep(.45*l+.05,.45*l,length(f))*1.2;` },
  { id: "mancha-de-tiza", pt: "Mancha de giz", es: "Mancha de tiza", cat: "tinta", body: `vec2 q=rot(.7)*p; float n=fbm(vec2(q.x*2.,q.y*12.)+t*.03); float s=smoothstep(.45,.8,n)*fbm(q*30.);
 return vec3(.75,.75,.78)*s*1.3+vec3(.06);` },
  { id: "ranuras-impresas", pt: "Fendas impressas", es: "Ranuras impresas", cat: "tinta", body: `float x=p.x*8.; float i=floor(x+.5); float f=x-i; float rough=.06*noise(vec2(p.y*40.,i*3.));
 float m=smoothstep(.2+rough,.15+rough,abs(f))*step(abs(i),3.)*smoothstep(.3,.25,abs(p.y)); float tex=.5+.5*fbm(vec2(p.x*80.,p.y*20.+i));
 return vec3(.75,.72,.62)*m*tex*(.7+.3*sin(t*.3+i));` },
];
