import { useEffect, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { Stage1080 } from '../outputs/Stage1080';
import { LowerThirdView, LT_STYLES } from '../outputs/LowerThird';
import { askConfirm } from './dialogs';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import type { LowerThird, LtPreset } from '../../shared/types';
import { api } from '../api';
import { FloatWindow, setFloatOpen, useFloatOpen } from './FloatWindow';
import { BUILTIN_LOGOS } from '../outputs/useSettings';
import { LtTextEditor, dragMove } from './LtTextEditor';
import { ObsLyricsEditor } from './ObsLyricsEditor';
import { LtLookEditor, PresetBar, newPresetId } from './LtLookEditor';

type Saved = LowerThird & { id: string; name?: string };
type LtTab = 'rotulos' | 'letras';
let pendingTab: LtTab | null = null;
const TAB_EVENT = 'avivo:rotulos-tab';
/** Abre la ventana de rótulos en una pestaña (Rótulos o Letras no OBS). */
export function openRotulosWindow(tab: LtTab = 'rotulos') {
  pendingTab = tab;
  setFloatOpen('rotulos', true);
  window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: tab }));
}
const newId = () => Math.random().toString(36).slice(2, 10);
const BLANK: Saved = { id: '', line1: '', line2: '', style: 'inj', place: '' };

/**
 * Rótulos para la transmisión (OBS, NDI, /livestream): se guardan varios (predicador, cantor, culto…), se elige el
 * estilo viendo cómo queda y se muestran con un clic. No salen en el proyector de la iglesia.
 */
/** Rótulos como ventana suelta: se mueve a cualquier lugar y se sigue trabajando con ella abierta. */
export function LowerThirdsFloat() {
  const op = useOp();
  const open = useFloatOpen('rotulos');
  // Si se pide la ventana de Rótulos estando suelta, se usa la suelta.
  useEffect(() => { if (open && op.modal === 'lowerthirds') op.setModal(null); }, [open, op.modal]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  return (
    <FloatWindow id="rotulos" title={tr('Rótulos para a transmissão', 'Rótulos para la transmisión')} def={{ x: 100, y: 70, w: 1120, h: 660 }}
      onClose={() => setFloatOpen('rotulos', false)}
      actions={<button className="btn ghost xs" title={tr('Voltar a abrir como janela normal', 'Volver a abrir como ventana normal')} onClick={() => { setFloatOpen('rotulos', false); op.setModal('lowerthirds'); }}>⧉ {tr('Encaixar', 'Acoplar')}</button>}>
      <LowerThirdsPanel />
    </FloatWindow>
  );
}

export function LowerThirdsPanel() {
  const op = useOp();
  const list: Saved[] = op.settings.lowerThirds ?? [];
  const [ed, setEd] = useState<Saved>(() => list[0] ?? { ...BLANK, id: newId() });
  const [secs, setSecs] = useState<number>(op.settings.lowerThirdSecs ?? 0);
  const live = op.live.state.lowerThird;
  const isLive = !!live && live.line1 === ed.line1 && live.line2 === ed.line2 && live.style === ed.style;
  const patch = (p: Partial<Saved>) => setEd(e => ({ ...e, ...p }));
  const save = (next: Saved = ed) => {
    const exists = list.some(x => x.id === next.id);
    op.saveSettings({ lowerThirds: exists ? list.map(x => (x.id === next.id ? next : x)) : [...list, next] });
  };
  const show = (x: Saved = ed) => {
    if (!x.line1.trim() && !x.line2?.trim()) return;
    save(x);
    const { id: _i, name: _n, ...lt } = x;
    op.sendRaw({ t: 'lowerThird', lt, durationMs: secs > 0 ? secs * 1000 : undefined });
  };
  const hide = () => op.sendRaw({ t: 'lowerThird', lt: null });
  /** Cambios de texto, colores o estilo: si este rótulo está al aire, se actualiza en vivo (sin volver a entrar). */
  const edit = (p: Partial<Saved>) => {
    const next = { ...ed, ...p };
    setEd(next);
    if (live && live.line1 === ed.line1 && (live.line2 ?? '') === (ed.line2 ?? '') && live.style === ed.style) {
      const { id: _i, name: _n, ...lt } = next;
      op.sendRaw({ t: 'lowerThird', lt, durationMs: live.until ? Math.max(1000, live.until - Date.now()) : undefined });
    }
  };
  const [tab, setTab] = useState<LtTab>(() => { const t = pendingTab ?? 'rotulos'; pendingTab = null; return t; });
  useEffect(() => {
    const h = (e: Event) => { setTab((e as CustomEvent).detail as LtTab); pendingTab = null; };
    window.addEventListener(TAB_EVENT, h);
    return () => window.removeEventListener(TAB_EVENT, h);
  }, []);
  const remove = async (x: Saved) => {
    if (!(await askConfirm(tr(`Apagar o rótulo "${x.line2 || x.line1}"?`, `¿Borrar el rótulo "${x.line2 || x.line1}"?`)))) return;
    const rest = list.filter(y => y.id !== x.id);
    op.saveSettings({ lowerThirds: rest });
    if (ed.id === x.id) setEd(rest[0] ?? { ...BLANK, id: newId() });
  };
  const dup = (x: Saved) => {
    const c: Saved = { ...x, id: newId(), name: x.name ? `${x.name} ${tr('(cópia)', '(copia)')}` : x.name };
    const i = list.findIndex(y => y.id === x.id);
    op.saveSettings({ lowerThirds: [...list.slice(0, i + 1), c, ...list.slice(i + 1)] });
    setEd(c);
  };
  // Clic derecho en un rótulo de la lista.
  const menuFor = (e: React.MouseEvent, x: Saved) => {
    const on = !!live && live.line1 === x.line1 && (live.line2 ?? '') === (x.line2 ?? '') && live.style === x.style;
    const by = (s: number) => { setEd(x); const { id: _i, name: _n, ...lt } = x; op.sendRaw({ t: 'lowerThird', lt, durationMs: s * 1000 }); };
    openMenu(e, [
      { title: x.line2 || x.line1 || tr('(sem texto)', '(sin texto)') },
      { label: on ? tr('Tirar do ar', 'Quitar del aire') : tr('Mostrar no ar', 'Mostrar al aire'), run: () => (on ? hide() : (setEd(x), show(x))) },
      { label: tr('Mostrar por', 'Mostrar por'), sub: [5, 10, 20, 30].map(s => ({ label: `${s} s`, run: () => by(s) })) },
      'sep',
      { label: tr('Editar', 'Editar'), run: () => setEd(x) },
      { label: tr('Duplicar', 'Duplicar'), run: () => dup(x) },
      { label: tr('Apagar', 'Borrar'), danger: true, run: () => void remove(x) },
      ...moreItems(op),
    ]);
  };
  // Link para OBS: en el mismo PC (localhost) y desde otro PC de la red (IP).
  const [net, setNet] = useState<{ ip: string; port: number } | null>(null);
  useEffect(() => {
    // Para otro PC: el nombre fijo (avivo.local) si está; si no, el IP (que puede cambiar).
    api.info().then(i => setNet({ ip: i.host || i.ips?.[0] || new URL(i.lanUrl || location.origin).hostname, port: i.port ?? Number(location.port || 80) })).catch(() => {});
  }, []);
  const port = net?.port ?? Number(location.port || 80);
  // Cuatro links: solo el rótulo, solo las letras, los dos en la franja de abajo, o toda la transmisión.
  const [linkPath, setLinkPath] = useState<'/rotulo' | '/letras' | '/obs' | '/livestream'>('/rotulo');
  const urlLocal = `http://localhost:${port}${linkPath}`;
  const urlLan = net?.ip && net.ip !== 'localhost' ? `http://${net.ip}:${port}${linkPath}` : '';
  const copy = (u: string) => { navigator.clipboard?.writeText(u); op.toastMsg(`${tr('Copiado', 'Copiado')}: ${u}`); };
  const [replay, setReplay] = useState(0);
  const [sub, setSub] = useState<'estilos' | 'texto' | 'aspecto' | 'logos'>('estilos');
  const bug: { on?: boolean; pos?: string; size?: string } = op.settings.ltBug ?? {};
  const presets: LtPreset[] = op.settings.ltPresets ?? [];
  const presetOf = (x: Saved) => presets.find(p => p.style === x.style && JSON.stringify([p.c1, p.c2, p.tx, p.lk]) === JSON.stringify([x.c1, x.c2, x.tx, x.lk]))?.id;
  const liveKey = live ? `${live.line1}|${live.line2}|${live.style}` : '';
  const upload = async (f: File, k: 'logoR' | 'logoL') => {
    try { const r = await api.upload(f) as { url: string }; patch({ [k]: r.url }); } catch (e: any) { op.toastMsg(String(e?.message ?? e)); }
  };

  return (
    <div className="body lt-panel">
      <div className="lt-tabs">
        <button className={tab === 'rotulos' ? 'on' : ''} onClick={() => setTab('rotulos')}>{tr('Rótulos', 'Rótulos')}</button>
        <button className={tab === 'letras' ? 'on' : ''} onClick={() => setTab('letras')}>{tr('Letras no OBS', 'Letras en OBS')}</button>
      </div>
      {tab === 'letras' ? <ObsLyricsEditor /> : (
      <div className="lt-cols">
        <div className="lt-list">
          {list.map(x => (
            <div key={x.id} className={`lt-row ${x.id === ed.id ? 'on' : ''} ${liveKey === `${x.line1}|${x.line2}|${x.style}` ? 'live' : ''}`} onClick={() => setEd(x)} onDoubleClick={() => show(x)} onContextMenu={e => menuFor(e, x)}>
              <b>{x.line2 || x.line1 || tr('(sem texto)', '(sin texto)')}</b>
              <span>{x.line2 ? x.line1 : ''}</span>
              <i className="lt-go" title={tr('Mostrar agora', 'Mostrar ahora')} onClick={e => { e.stopPropagation(); setEd(x); show(x); }}>▶</i>
              <i className="lt-x" title={tr('Apagar', 'Borrar')} onClick={e => { e.stopPropagation(); void remove(x); }}>×</i>
            </div>
          ))}
          <button className="btn sm" onClick={() => setEd({ ...BLANK, id: newId(), style: ed.style, place: ed.place, logoR: ed.logoR, logoL: ed.logoL })}>+ {tr('Novo rótulo', 'Nuevo rótulo')}</button>
        </div>
        <div className="lt-edit two">
          <div className="lt-colA">
          <div className="lt-obs">
            <b>{tr('Link para o OBS', 'Link para OBS')}</b>
            <div className="lt-links">
              {([['/rotulo', tr('Rótulo', 'Rótulo'), tr('Só o rótulo', 'Solo el rótulo')],
                ['/letras', tr('Letras', 'Letras'), tr('Só as letras e a Bíblia, sem rótulo', 'Solo las letras y la Biblia, sin rótulo')],
                ['/obs', tr('Rótulo + letras', 'Rótulo + letras'), tr('Os dois na faixa de baixo: o rótulo de um lado e a letra do outro (não sobe)', 'Los dos en la franja de abajo: el rótulo a un lado y la letra al otro (no sube)')],
                ['/livestream', tr('Transmissão', 'Transmisión'), tr('Tudo: letras, rótulo, fotos e vídeos', 'Todo: letras, rótulo, fotos y videos')]] as const).map(([p, label, tip]) => (
                <button key={p} className={linkPath === p ? 'on' : ''} title={tip} onClick={() => setLinkPath(p)}>{label}</button>
              ))}
            </div>
            <span className="dim">{tr('Fonte de navegador · 1920×1080 · fundo transparente', 'Fuente de navegador · 1920×1080 · fondo transparente')}</span>
            <div className="lt-url"><span>{tr('Neste PC', 'En este PC')}</span><code>{urlLocal}</code><button className="btn xs" onClick={() => copy(urlLocal)}>{tr('Copiar', 'Copiar')}</button><a className="btn xs ghost" href={urlLocal} target="_blank" rel="noreferrer">{tr('Abrir', 'Abrir')}</a></div>
            {urlLan && <div className="lt-url"><span>{tr('Outro PC', 'Otro PC')}</span><code>{urlLan}</code><button className="btn xs" onClick={() => copy(urlLan)}>{tr('Copiar', 'Copiar')}</button></div>}
          </div>
          <div className="lt-prev-wrap">
            <div className="lt-move" title={tr('Arraste para mover o rótulo', 'Arrastra para mover el rótulo')} onPointerDown={e => dragMove(e, ed.tx, tx => edit({ tx }))}>
              <Stage1080 className="lt-prev"><LowerThirdView key={replay} lt={{ ...ed, line1: ed.line1 || 'Escola Dominical', line2: ed.line2 || 'Pr. João Silva' }} /></Stage1080>
              <i className="lt-guide h" /><i className="lt-guide v" />
            </div>
            <button className="btn xs lt-replay" onClick={() => setReplay(r => r + 1)} title={tr('Ver a animação de novo', 'Ver la animación otra vez')}>↻ {tr('Animação', 'Animación')}</button>
          </div>
          <label>{tr('Linha de cima', 'Línea de arriba')}<input className="input" value={ed.line1} placeholder={tr('Ex.: Escola Dominical | Buscai a minha face', 'Ej.: Escuela Dominical | Buscad mi rostro')} onChange={e => patch({ line1: e.target.value })} /></label>
          <label>{tr('Nome (em destaque)', 'Nombre (destacado)')}<input className="input" value={ed.line2 ?? ''} placeholder={tr('Ex.: Pr. João Silva', 'Ej.: Pr. Juan Pérez')} onChange={e => patch({ line2: e.target.value })} /></label>
          <label>{tr('Local (faixa preta, opcional)', 'Lugar (tira negra, opcional)')}<input className="input" value={ed.place ?? ''} placeholder="INJ VILA RAMOS, SP" onChange={e => patch({ place: e.target.value })} /></label>
          </div>
          <div className="lt-colB">
          <div className="lk-tabs">
            {([['estilos', tr('Estilos', 'Estilos')], ['texto', tr('Texto', 'Texto')], ['aspecto', tr('Aparência', 'Apariencia')], ['logos', tr('Logos', 'Logos')]] as const).map(([id, t]) => (
              <button key={id} className={sub === id ? 'on' : ''} onClick={() => setSub(id)}>{t}</button>
            ))}
          </div>
          {sub === 'estilos' && <>
          <PresetBar list={presets} current={presetOf(ed)}
            onApply={p => edit({ style: p.style, c1: p.c1, c2: p.c2, tx: p.tx, lk: p.lk })}
            onSave={name => op.saveSettings({ ltPresets: [...presets, { id: newPresetId(), name, style: ed.style, c1: ed.c1, c2: ed.c2, tx: ed.tx, lk: ed.lk }] })}
            onRemove={p => op.saveSettings({ ltPresets: presets.filter(x => x.id !== p.id) })} />
          <div className="lt-styles">
            {LT_STYLES.map(s => (
              <button key={s.id} className={`lt-style ${ed.style === s.id ? 'on' : ''}`} onClick={() => edit({ style: s.id })}>
                <div className="lt-mini crop"><Stage1080 style={{ position: 'absolute', left: '-3%', width: '150%', bottom: '-5%', aspectRatio: '16 / 9' }}><LowerThirdView lt={{ ...ed, style: s.id, line1: ed.line1 || 'Escola Dominical', line2: ed.line2 || 'Pr. João Silva' }} /></Stage1080></div>
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          </>}
          {sub === 'texto' && <LtTextEditor value={ed.tx} onChange={tx => edit({ tx })} />}
          {sub === 'aspecto' && <LtLookEditor lt={ed} onChange={edit} />}
          {sub === 'logos' && <>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <label className="btn sm">{tr('Logo da direita…', 'Logo de la derecha…')}<input type="file" hidden accept="image/*" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f, 'logoR'); }} /></label>
            {ed.logoR && <button className="btn sm ghost" onClick={() => patch({ logoR: undefined })}>{tr('Tirar logo da direita', 'Quitar logo derecho')}</button>}
            <label className="btn sm">{tr('Logo da esquerda…', 'Logo de la izquierda…')}<input type="file" hidden accept="image/*" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f, 'logoL'); }} /></label>
          </div>
          <div className="lt-bug">
            <label className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={!!bug.on} onChange={e => op.saveSettings({ ltBug: { ...bug, on: e.target.checked } })} />
              <img src={BUILTIN_LOGOS.igreja.replace('logo-inj.png', 'logo-inj-blanco.png')} alt="" />
              <span>{tr('Logo branco no canto quando não há rótulo (some quando o rótulo entra e volta suave quando sai)', 'Logo blanco en la esquina cuando no hay rótulo (se va cuando entra el rótulo y vuelve suave cuando sale)')}</span>
            </label>
            {bug.on && (
              <div className="row" style={{ gap: 6 }}>
                <select className="select xs" value={bug.pos ?? 'tr'} onChange={e => op.saveSettings({ ltBug: { ...bug, pos: e.target.value } })}>
                  <option value="tr">{tr('Em cima, à direita', 'Arriba, a la derecha')}</option>
                  <option value="tl">{tr('Em cima, à esquerda', 'Arriba, a la izquierda')}</option>
                  <option value="br">{tr('Embaixo, à direita', 'Abajo, a la derecha')}</option>
                </select>
                <select className="select xs" value={bug.size ?? 'm'} onChange={e => op.saveSettings({ ltBug: { ...bug, size: e.target.value } })}>
                  <option value="s">{tr('Pequeno', 'Pequeño')}</option>
                  <option value="m">{tr('Médio', 'Mediano')}</option>
                  <option value="l">{tr('Grande', 'Grande')}</option>
                </select>
              </div>
            )}
          </div>
          </>}
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="dim" style={{ fontSize: 12 }}>{tr('Some sozinho depois de', 'Se quita solo después de')}</span>
            <select className="select xs" value={secs} onChange={e => { const v = +e.target.value; setSecs(v); op.saveSettings({ lowerThirdSecs: v }); }}>
              {[0, 5, 8, 10, 15, 20, 30].map(n => <option key={n} value={n}>{n ? `${n} s` : tr('nunca', 'nunca')}</option>)}
            </select>
            <span className="grow" />
            <button className="btn" onClick={() => save()}>{tr('Salvar', 'Guardar')}</button>
            {live ? <button className="btn danger" onClick={hide}>{tr('Tirar rótulo', 'Quitar rótulo')}</button> : null}
            <button className="btn primary" onClick={() => show()} disabled={isLive}>{isLive ? tr('No ar', 'Al aire') : tr('Mostrar', 'Mostrar')}</button>
          </div>
          <div className="dim" style={{ fontSize: 11.5 }}>{tr('Sai só na transmissão: o link do rótulo, OBS (/obs) e /livestream. No NDI e no telão da igreja não aparece. Duplo clique na lista mostra na hora.', 'Sale solo en la transmisión: el link del rótulo, OBS (/obs) y /livestream. En el NDI y en el proyector de la iglesia no aparece. Doble clic en la lista lo muestra al instante.')}</div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
