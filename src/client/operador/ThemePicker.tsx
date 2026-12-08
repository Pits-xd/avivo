import { VideoStill } from '../outputs/VideoStill';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOp } from './ctx';
import { Background } from '../outputs/Background';
import { openThemeEditor } from './themeEvents';
import { fullTheme, type Theme } from '../../shared/theme';
import { tr } from '../i18n';
import './theme-picker.css';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Miniatura de un tema: su fondo + "Aa Bb Cc" con la letra del tema (igual que la columna de Temas). */
export function ThemeThumb({ theme, big }: { theme: Theme; big?: boolean }) {
  const t = theme;
  return (
    <div className={`tp-img ${big ? 'big' : ''}`}>
      {t.bg?.type === 'generated' ? <Background bg={t.bg} res={big ? 320 : 160} />
        : t.bg?.type === 'video' ? <VideoStill url={t.bg.value} />
          : t.bg?.type === 'image' ? <img src={t.bg.value} alt="" loading="lazy" />
            : t.bg?.type === 'color' ? <div style={{ position: 'absolute', inset: 0, background: t.bg.value }} /> : null}
      <div className="tp-sample" style={{ color: t.text.color, fontFamily: `"${t.text.font}", Montserrat, sans-serif`, fontWeight: t.text.weight, fontStyle: t.text.italic ? 'italic' : 'normal', textTransform: t.text.uppercase ? 'uppercase' : 'none' }}>
        Aa Bb Cc<br />1 2 3
      </div>
    </div>
  );
}

/**
 * Ventana para elegir un tema con miniaturas y buscador (como la de Holyrics al tocar el tema en la Biblia
 * o abajo del en vivo). Doble clic o "Ok" elige; "Criar / Editar" abre el editor de temas.
 */
export function ThemePicker({ title, value, onPick, onClose, allowNone }: {
  title: string; value?: string; onPick: (theme: Theme | null) => void; onClose: () => void; allowNone?: boolean;
}) {
  const op = useOp();
  const themes = useMemo(() => ((op.settings.themes ?? []) as Theme[]).map(t => fullTheme(t)), [op.settings.themes]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(value ?? null);
  const box = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => { const n = norm(q.trim()); return n ? themes.filter(t => norm(t.name).includes(n)) : themes; }, [themes, q]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  useEffect(() => { box.current?.querySelector('.tp-item.on')?.scrollIntoView({ block: 'nearest' }); }, []);

  const choose = (id: string | null) => {
    if (id === null) { onPick(null); onClose(); return; }
    const t = themes.find(x => x.id === id);
    if (t) { onPick(t); onClose(); }
  };

  return (
    <div className="tp-bg" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tp" role="dialog" aria-label={title}>
        <div className="tp-head">
          <b>{title}</b>
          <button className="btn xs" onClick={() => { onClose(); openThemeEditor(); }}>{tr('Criar / editar temas', 'Crear / editar temas')}</button>
          <input autoFocus className="input xs grow" placeholder={tr('Buscar tema…', 'Buscar tema…')} value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && shown.length === 1) choose(shown[0].id); }} />
        </div>
        <div className="tp-grid" ref={box}>
          {allowNone && (
            <div className={`tp-item ${sel === '' ? 'on' : ''}`} onClick={() => setSel('')} onDoubleClick={() => choose(null)}>
              <div className="tp-img none">{tr('Padrão', 'Predeterminado')}</div>
              <div className="tp-name">{tr('Usar o padrão', 'Usar el predeterminado')}</div>
            </div>
          )}
          {shown.map(t => (
            <div key={t.id} className={`tp-item ${sel === t.id ? 'on' : ''}`} onClick={() => setSel(t.id)} onDoubleClick={() => choose(t.id)} title={t.name}>
              <ThemeThumb theme={t} />
              <div className="tp-name">{t.name}</div>
            </div>
          ))}
          {!themes.length && <div className="tp-empty">{tr('Ainda não há temas. Crie um no editor de temas.', 'Todavía no hay temas. Crea uno en el editor de temas.')}</div>}
          {!!themes.length && !shown.length && <div className="tp-empty">{tr('Nenhum tema com esse nome', 'Ningún tema con ese nombre')}</div>}
        </div>
        <div className="tp-foot">
          <button className="btn" disabled={sel === null} onClick={() => choose(sel === '' ? null : sel)}>Ok</button>
          <button className="btn" onClick={onClose}>{tr('Cancelar', 'Cancelar')}</button>
        </div>
      </div>
    </div>
  );
}
