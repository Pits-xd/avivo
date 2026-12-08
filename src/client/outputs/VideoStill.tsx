import { useState } from 'react';

/**
 * Foto de un video para miniaturas y vistas chicas: la imagen que arma el servidor (/media-thumb); si no la hay,
 * el cuadro del segundo 1 sin reproducir. Un <video> reproduciéndose por cada miniatura gastaba mucho.
 */
export function VideoStill({ url, style, className }: { url: string; style?: React.CSSProperties; className?: string }) {
  const [bad, setBad] = useState(false);
  const name = url.startsWith('/media/') ? url.slice(7).split(/[?#]/)[0] : '';
  if (name && !bad) return <img src={`/media-thumb/${name}?r=2`} alt="" loading="lazy" decoding="async" style={style} className={className} onError={() => setBad(true)} />;
  return <video src={`${url}#t=1`} muted preload="metadata" style={style} className={className} />;
}
