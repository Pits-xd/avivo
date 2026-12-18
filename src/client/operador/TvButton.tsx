import { useEffect, useRef, useState } from 'react';
import { sendTv, useTvs } from '../ws';
import { tvScreenLabel, type TvCmd, type TvInfo } from '../../shared/tv';
import { linksOf, type OutputLink } from '../../shared/links';
import { useOp } from './ctx';
import { askText } from './dialogs';
import { tr } from '../i18n';

/**
 * Televisores de la iglesia con INJ TV (proyecto aparte `inj-tv`): en la barra de arriba, con un punto verde si
 * alguno está conectado. Al abrirlo, cada televisor con lo que muestra y sus botones: un link de Avivo (Palco,
 * Projeção, Texto…), HDMI, Início y volumen. El televisor lo cumple en menos de 2 s.
 * Solo aparece si algún televisor con INJ TV ya preguntó (o tiene nombre guardado).
 */
export function TvButton() {
  const tvs = useTvs();
  const op = useOp();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  if (!tvs.length) return null;
  const online = tvs.filter(t => t.online);
  const links = linksOf(op.settings).filter(l => !l.off && !l.stream);
  const one = tvs.length === 1 ? tvs[0] : null;
  const now = one?.online ? showing(one, links) : online.length > 1 ? `${online.length}` : '';

  return (
    <div ref={box} className="stagenote tvbtn">
      <button className="tbtn tvbtn-btn" onClick={() => setOpen(!open)}
        title={online.length ? tr('Televisores: escolher o que mostram', 'Televisores: elegir qué muestran') : tr('Televisor desconectado', 'Televisor desconectado')}>
        <span className="tvbtn-dot" style={{ background: online.length ? 'var(--green)' : 'var(--danger)' }} />
        TV{now ? <span className="tvbtn-now">{now}</span> : null}
      </button>
      {open && (
        <div className="menu-pop stagenote-pop tvbtn-pop" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); e.stopPropagation(); }}>
          {tvs.map(t => <TvRow key={t.id} tv={t} links={links} />)}
        </div>
      )}
    </div>
  );
}

/** "Palco", "Projeção", "HDMI"… lo que el televisor tiene en pantalla. */
function showing(t: TvInfo, links: OutputLink[]): string {
  if (t.screen === 'palco' && t.link) return links.find(l => l.slug === t.link)?.name ?? t.link;
  return tvScreenLabel(t.screen, tr);
}

function TvRow({ tv, links }: { tv: TvInfo; links: OutputLink[] }) {
  const stage = links.find(l => l.kind === 'stage')?.slug ?? 'palco';
  const [link, setLink] = useState(tv.screen === 'palco' && tv.link ? tv.link : stage);
  const [sent, setSent] = useState('');
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(''), 2500); return () => clearTimeout(t); }, [sent]);
  const go = (c: TvCmd, key: string) => { if (sendTv('tv.cmd', tv.id, c)) setSent(key); };
  const rename = async () => {
    const n = await askText(tr('Nome deste televisor (ex.: Entrada, Salão, Crianças)', 'Nombre de este televisor (ej.: Entrada, Salón, Niños)'), tv.name);
    if (n !== null) sendTv('tv.rename', tv.id, { name: n.trim() });
  };
  const off = !tv.online;
  const mark = (k: string) => (sent === k ? '…' : '');

  return (
    <div className="tvrow">
      <div className="row tvrow-head">
        <span className="tvbtn-dot" style={{ background: tv.online ? 'var(--green)' : 'var(--danger)' }} />
        <b className="grow tvrow-name" title={tv.id}>{tv.name}</b>
        <span className="dim">{tv.online ? showing(tv, links) || '—' : tr('desligado', 'apagado')}{tv.version ? ` · ${tv.version}` : ''}</span>
        <button className="tbtn xs" title={tr('Mudar o nome', 'Cambiar el nombre')} onClick={rename}>✎</button>
        {off && <button className="tbtn xs" title={tr('Tirar da lista', 'Quitar de la lista')} onClick={() => sendTv('tv.forget', tv.id)}>✕</button>}
      </div>
      <div className="row" style={{ gap: 4 }}>
        <select className="select xs grow" disabled={off} value={link} onChange={e => setLink(e.target.value)}
          title={tr('Link do Avivo que o televisor abre', 'Link de Avivo que abre el televisor')}>
          {links.map(l => <option key={l.slug} value={l.slug}>{l.name}</option>)}
        </select>
        <button className={`btn sm ${tv.screen === 'palco' && tv.link === link ? 'primary' : ''}`} disabled={off} onClick={() => go({ screen: 'palco', link }, 'palco')}>
          {mark('palco')}{tr('Mostrar', 'Mostrar')}
        </button>
        <button className={`btn sm ${tv.screen === 'hdmi' ? 'primary' : ''}`} disabled={off} onClick={() => go({ screen: 'hdmi' }, 'hdmi')}>{mark('hdmi')}HDMI</button>
        <button className={`btn sm ${tv.screen === 'inicio' ? 'primary' : ''}`} disabled={off} onClick={() => go({ screen: 'inicio' }, 'inicio')}>{mark('inicio')}{tr('Início', 'Inicio')}</button>
      </div>
      {tv.vol !== undefined && (
        <div className="row tvrow-vol">
          <span className="dim">{tr('Volume', 'Volumen')}</span>
          <button className="btn sm" disabled={off} onClick={() => go({ vol: 'down' }, 'down')}>−</button>
          <span className="tvrow-level">{tv.muted ? tr('mudo', 'silencio') : `${tv.vol}%`}</span>
          <button className="btn sm" disabled={off} onClick={() => go({ vol: 'up' }, 'up')}>+</button>
          <button className={`btn sm ${tv.muted ? 'primary' : ''}`} disabled={off} onClick={() => go({ vol: 'mute' }, 'mute')}>
            {tv.muted ? tr('Ligar som', 'Activar sonido') : tr('Mudo', 'Silencio')}
          </button>
        </div>
      )}
    </div>
  );
}
