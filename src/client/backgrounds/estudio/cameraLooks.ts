// Visuales "Câmera" del Estudio (GLSL propio de Avivo). Usan CAM/CAMB de glsl.ts. Ajustes propios en uK1/uK2;
// el zoom va de 0,5x a 2x con 1x en el medio del deslizador: z = 2^(k*2-1).
import type { EstItem } from './types';

const Z = (k: string) => `float z=pow(2.,${k}*2.-1.);`;

export const CAMERA_LOOKS: EstItem[] = [
  { id: 'camara', pt: 'Câmera', es: 'Cámara', cat: 'camara', cam: true, knobs: [{ pt: 'Zoom', es: 'Zoom' }, { pt: 'Contraste', es: 'Contraste' }],
    body: `${Z('uK1')} vec3 c=CAM(uv,z); return clamp((c-.5)*(.6+uK2*.8)+.5,0.,1.);` },
  { id: 'camara-suave', pt: 'Câmera suave', es: 'Cámara suave', cat: 'camara', cam: true, knobs: [{ pt: 'Zoom', es: 'Zoom' }, { pt: 'Desfoque', es: 'Desenfoque' }],
    body: `${Z('uK1')} return CAMB(uv,z,.003+uK2*.035)*.7;` },
  { id: 'camara-luces', pt: 'Câmera com luzes', es: 'Cámara con luces', cat: 'camara', cam: true, knobs: [{ pt: 'Zoom', es: 'Zoom' }, { pt: 'Luz', es: 'Luz' }],
    body: `${Z('uK1')} vec3 c=CAMB(uv,z,.006)*.75; vec3 l=blobs(p*1.2,t)-vec3(.04,.03,.07); return c+l*uK2*1.6+c*l*uK2;` },
  { id: 'camara-estrellas', pt: 'Câmera com estrelas', es: 'Cámara con estrellas', cat: 'camara', cam: true, knobs: [{ pt: 'Zoom', es: 'Zoom' }, { pt: 'Estrelas', es: 'Estrellas' }],
    body: `${Z('uK1')} vec3 c=CAM(uv,z)*.75; float s=stars(p*18.+vec2(t*.05,0.),.03+uK2*.12,t)+stars(p*31.-vec2(0.,t*.03),.02+uK2*.08,t*1.3)*.6; return c+vec3(1.,.95,.85)*s;` },
  { id: 'camara-niebla', pt: 'Câmera com névoa', es: 'Cámara con niebla', cat: 'camara', cam: true, knobs: [{ pt: 'Zoom', es: 'Zoom' }, { pt: 'Névoa', es: 'Niebla' }],
    body: `${Z('uK1')} vec3 c=CAM(uv,z); float f=smoothstep(.35,.85,fbm(p*2.2+vec2(t*.08,t*.03))); return mix(c*.8,vec3(.45,.48,.54)+c*.3,clamp(f*uK2*1.2,0.,1.));` },
  { id: 'camara-byn', pt: 'Câmera P&B com brilho', es: 'Cámara B/N con brillo', cat: 'camara', cam: true, knobs: [{ pt: 'Zoom', es: 'Zoom' }, { pt: 'Brilho', es: 'Brillo' }],
    body: `${Z('uK1')} float y=smoothstep(.08,.92,luma(CAM(uv,z))); float g=luma(CAMB(uv,z,.02)); return vec3(y*.85+g*g*uK2*1.4);` },
  { id: 'camara-lado', pt: 'Câmera de lado', es: 'Cámara de lado', cat: 'camara', cam: true, knobs: [{ pt: 'Posição', es: 'Posición' }, { pt: 'Zoom', es: 'Zoom' }],
    body: `${Z('uK2')} float cx=.5+(uK1-.5)*.7; vec3 c=CAM(vec2(uv.x-cx+.5,uv.y),z); float m=1.-smoothstep(.12,.5,abs(uv.x-cx)*AR*.6); return mix(vec3(.02,.025,.04),c,m);` },
];
