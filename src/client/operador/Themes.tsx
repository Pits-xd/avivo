import { VideoStill } from '../outputs/VideoStill';
import { useEffect, useState } from 'react';
import { useOp } from './ctx';
import { Background } from '../outputs/Background';
import { PanelHandle } from './PanelHandle';
import { openThemeEditor, openNewTheme } from './themeEvents';
import { ThemeEditor } from './lazy';
import { fullTheme, setThemeDefault, tabThemeKind, themeInTab, type Theme } from '../../shared/theme';
import { tr, lang } from '../i18n';
import { PRESETS, addPresets } from '../../shared/themePresets';
import { THEME_DRAG } from './PresentBar';
import { openMenu } from './ContextMenu';
import { themeMenu } from './menus';

export { ThemeEditor, openThemeEditor };

/** Columna 5 (Holyrics "Temas"): fondos en columna; clic = usar en vivo. */
/**
 * El tema elegido queda para lo que sigue: pasa a ser el predeterminado del tipo que está al aire (o del que se está
 * viendo; si no, canciones). Así no se cambia al proyectar la próxima canción. Las canciones con su propio tema guardado lo conservan.
 */
export function keepTheme(op: ReturnType<typeof useOp>, theme: Theme) {
  // Manda la pestaña donde está el operador: en Letras cambia el tema de las letras, en Biblia el de la Biblia.
  // (Antes mandaba lo que estaba al aire: con la Biblia proyectada, elegir un tema en Letras cambiaba la Biblia.)
  const k = tabThemeKind(op.tab);
  let defs = op.settings.themeDefaults ?? {};
  // Con tema general activo: se pasa a predeterminados por tipo (lo demás queda igual) y solo cambia este tipo.
  const general = op.settings.themeGeneral as string | null | undefined;
  if (general) defs = { song: general, bible: general, text: general };
  if (!general && defs[k] === theme.id) return;
  op.saveSettings({ themeDefaults: setThemeDefault(defs, k, theme.id, true), ...(general ? { themeGeneral: null } : {}) });
}

export function ThemesColumn({ embedded = false }: { embedded?: boolean }) {
  const op = useOp();
  const [editing, setEditing] = useState(false);
  const [startNew, setStartNew] = useState(false);
  const [startId, setStartId] = useState<string | undefined>();
  // Arrastrar un tema sobre otro: se reordena la lista (la línea azul muestra dónde cae).
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail ?? {}; setStartNew(!!d.create); setStartId(d.id); setEditing(true); };
    window.addEventListener('avivo:open-themes', h);
    return () => window.removeEventListener('avivo:open-themes', h);
  }, []);
  const saved: Theme[] = ((op.settings.themes ?? []) as Theme[]).map(t => fullTheme(t));
  const liveThemeId = op.live.state.item?.theme?.id;
  const general = saved.find(t => t.id === op.settings.themeGeneral);
  // Temas listos (shared/themePresets.ts): se agregan los que falten, con ids fijos.
  const missingPresets = PRESETS.filter(p => !saved.some(t => t.id === p.id)).length;
  const addReady = () => {
    const r = addPresets((op.settings.themes ?? []) as Theme[], lang === 'es' ? 'es' : 'pt');
    op.saveSettings({ themes: r.themes });
    op.toastMsg(tr(`${r.added} temas prontos adicionados. Destaque uma palavra com *asteriscos* na letra.`, `${r.added} temas listos agregados. Destaca una palabra con *asteriscos* en la letra.`));
  };
  const applyTheme = (theme: Theme) => {
    const st = op.live.state;
    // Solo cambia lo que está al aire si es del mismo tipo que la pestaña (Biblia en la pestaña Biblia; letras en Letras).
    const liveKind = st.item?.kind === 'bible' ? 'bible' : st.item?.kind === 'song' || st.item?.kind === 'text' ? 'song' : null;
    const tabKind = op.tab === 'bible' ? 'bible' : 'song';
    if (st.item && liveKind === tabKind) {
      op.live.send({ t: 'show', item: { ...st.item, theme }, index: st.index });
      if (theme.bg) op.live.send({ t: 'background', bg: theme.bg });
    }
    keepTheme(op, theme);
  };
  return (
    <div className={`col5 ${embedded ? 'embedded' : ''}`}>
      <div className="col5-head" title={tr('Editar fundos', 'Editar fondos')}>
        <span onClick={() => op.setModal('media')}>{tr('Temas', 'Temas')}</span>
        <button className="col5-edit" onClick={() => openThemeEditor()} title={tr('Editor de temas', 'Editor de temas')}>{tr('Editar', 'Editar')}</button>
        {!embedded && <PanelHandle id="themes" />}
      </div>
      {general && (
        <div className="theme-general" title={tr('Este tema vale para tudo o que for projetado (músicas, Bíblia e textos), mesmo as músicas com tema próprio.', 'Este tema vale para todo lo que se proyecte (canciones, Biblia y textos), incluso las canciones con tema propio.')}>
          <span>★ {tr('Geral', 'General')}: <b>{general.name}</b></span>
          <button onClick={() => op.saveSettings({ themeGeneral: null })} title={tr('Desligar o tema geral', 'Apagar el tema general')}>×</button>
        </div>
      )}
      {editing && <ThemeEditor startNew={startNew} startId={startId} onClose={() => { setEditing(false); setStartNew(false); setStartId(undefined); }} />}
      <div className="themes">
        {saved.filter(t => themeInTab(t, op.tab)).map(t => (
          <div key={t.id} className={`theme ${liveThemeId === t.id ? 'on' : ''} ${overId === t.id ? 'drop-before' : ''} ${dragId === t.id ? 'dragging' : ''}`} onClick={() => applyTheme(t)} onContextMenu={e => openMenu(e, themeMenu(op, t, () => applyTheme(t)))} title={`${tr('Aplicar tema', 'Aplicar tema')} ${t.name} · ${tr('arraste para a barra de apresentação', 'arrastra a la barra de presentación')}`}
            draggable onDragStart={e => { e.dataTransfer.setData(THEME_DRAG, t.id); e.dataTransfer.effectAllowed = 'copyMove'; setDragId(t.id); }}
            onDragEnd={() => { setDragId(null); setOverId(null); }}
            onDragOver={e => { if (dragId && dragId !== t.id) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOverId(t.id); } }}
            onDragLeave={() => setOverId(o => (o === t.id ? null : o))}
            onDrop={e => {
              if (!dragId || dragId === t.id) return;
              e.preventDefault();
              const list = ((op.settings.themes ?? []) as Theme[]).filter(x => x.id !== dragId);
              const moved = ((op.settings.themes ?? []) as Theme[]).find(x => x.id === dragId);
              const at = list.findIndex(x => x.id === t.id);
              if (moved && at >= 0) { list.splice(at, 0, moved); op.saveSettings({ themes: list }); }
              setDragId(null); setOverId(null);
            }}>
            <div className="theme-img">
              {t.bg?.type === 'generated' ? <Background bg={t.bg} res={160} />
                : t.bg?.type === 'video' ? <VideoStill url={t.bg.value} />
                  : t.bg?.type === 'image' ? <img src={t.bg.value} alt="" loading="lazy" /> : null}
              <div className="theme-sample" style={{ color: t.text.color, fontFamily: t.text.font, fontWeight: t.text.weight, fontStyle: t.text.italic ? 'italic' : 'normal' }}>Aa Bb Cc<br />1 2 3</div>
            </div>
            <div className="theme-name">{general?.id === t.id && <b className="theme-star">★ </b>}{t.name}</div>
          </div>
        ))}
        {/* Solo los temas propios (como Holyrics). Los fondos generados están dentro del editor: Fondo del tema. */}
        <div className="theme add" onClick={openNewTheme} title={tr('Criar um tema novo e editá-lo', 'Crear un tema nuevo y editarlo')}>
          <div className="theme-name">+ {tr('Novo tema', 'Tema nuevo')}</div>
        </div>
        {missingPresets > 0 && (
          <div className="theme add" onClick={addReady} title={tr('Adoração, Celebração, Palavra por palavra, Santa Ceia, Jovens, Clássico, Manuscrito e Pôster. Destaque uma palavra na letra com *asteriscos*.', 'Adoración, Celebración, Palabra por palabra, Santa Cena, Jóvenes, Clásico, Manuscrito y Póster. Destaca una palabra en la letra con *asteriscos*.')}>
            <div className="theme-name">+ {tr('Temas prontos', 'Temas listos')} ({missingPresets})</div>
          </div>
        )}
      </div>
    </div>
  );
}
