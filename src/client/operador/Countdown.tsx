import { useEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { useNow, fmtMs } from '../ws';
import { toPage } from '../perf';
import { timerDisplayMs } from '../../shared/live';
import type { CountdownDesign, CountdownThen, LiveItem, LiveState } from '../../shared/types';
import { Stage1080 } from '../outputs/Stage1080';
import { CountdownView, CD_STYLES } from '../outputs/CountdownView';
import { msUntil, preServiceStep, type PreService } from '../../shared/preService';
import './announce.css';

const toVal = (t?: CountdownThen) => (t?.kind === 'item' ? `item:${t.index ?? 0}` : t?.kind ?? 'none');
const fromVal = (v: string): CountdownThen => (v.startsWith('item:') ? { kind: 'item', index: +v.slice(5) } : v === 'logo' ? { kind: 'logo' } : { kind: 'none' });

/** Qué se muestra al llegar a cero: nada, el logo o un ítem de la lista del culto. */
function ThenSelect({ value, onChange, style }: { value: CountdownThen | undefined; onChange: (t: CountdownThen) => void; style?: React.CSSProperties }) {
  const op = useOp();
  return (
    <select className="select xs" style={style} value={toVal(value)} onChange={e => onChange(fromVal(e.target.value))}>
      <option value="none">{tr('Nada (tirar o contador)', 'Nada (quitar el contador)')}</option>
      <option value="logo">{tr('Logo', 'Logo')}</option>
      {op.playlist.items.map((e, i) => <option key={e.id} value={`item:${i}`}>{i + 1}. {e.title}</option>)}
    </select>
  );
}

const PS_DEFAULT: PreService = { enabled: false, days: [0], time: '19:30', annMin: 20, cdMin: 5 };

/** Estado de mentira para la vista previa: la cuenta pausada a un tercio. */
function previewState(base: LiveState, durMs: number, label: string, design: CountdownDesign): LiveState {
  return { ...base, timer: { mode: 'down', durationMs: durMs, startedAt: null, accumulatedMs: Math.round(durMs * 0.35), onScreen: true, label, design } };
}

const DAY_NAMES = () => [tr('Dom', 'Dom'), tr('Seg', 'Lun'), tr('Ter', 'Mar'), tr('Qua', 'Mié'), tr('Qui', 'Jue'), tr('Sex', 'Vie'), tr('Sáb', 'Sáb')];

/** Diálogo "Contagem regressiva" (Ctrl+Shift+R): duración u hora, diseño (estilo + colores), texto, qué sigue y el automático antes del culto. */
export function CountdownDialog() {
  const op = useOp();
  // Con la cuenta al aire, el diálogo arranca con lo que está proyectándose para editarlo encima.
  const live = op.live.state.timer;
  const onAir = !!live.onScreen;
  const saved = op.settings.cdPrefs ?? {};
  const prefs = onAir ? { ...saved, label: live.label ?? saved.label, then: live.then ?? saved.then, design: live.design ?? saved.design } : saved;
  const [min, setMin] = useState<number>(prefs.min ?? 5);
  const [sec, setSec] = useState<number>(prefs.sec ?? 0);
  const [byTime, setByTime] = useState<boolean>(!!prefs.byTime);
  const [at, setAt] = useState<string>(prefs.at ?? '19:30');
  const [label, setLabel] = useState<string>(prefs.label ?? tr('O culto começa em', 'El culto comienza en'));
  const [then, setThen] = useState<CountdownThen>(prefs.then ?? { kind: 'none' });
  const [design, setDesign] = useState<CountdownDesign>(prefs.design ?? { style: 'grande' });
  const [ps, setPs] = useState<PreService>({ ...PS_DEFAULT, ...(op.settings.preService ?? {}) });
  const now = useNow(1000);
  const total = byTime ? Math.round(msUntil(at, now) / 1000) : Math.max(0, min) * 60 + Math.max(0, Math.min(59, sec));
  const dz = (p: Partial<CountdownDesign>) => setDesign(d => ({ ...d, ...p }));
  const setP = (p: Partial<PreService>) => { const n = { ...ps, ...p }; setPs(n); op.saveSettings({ preService: n }); };
  const anns: LiveItem[] = op.settings.announcements ?? [];
  const prevMs = (total || 300) * 1000;

  function present() {
    if (total <= 0) return;
    op.saveSettings({ cdPrefs: { min, sec, label, then, design, byTime, at } });
    op.live.send({ t: 'timer', action: 'set', mode: 'down', durationMs: total * 1000 });
    op.live.send({ t: 'timer', action: 'start' });
    op.live.send({ t: 'timerScreen', on: true, label, then, design });
    op.setModal(null);
  }
  /** Cambia texto, diseño y "al llegar a cero" de la cuenta al aire sin reiniciar el tiempo. */
  function applyLive() {
    op.saveSettings({ cdPrefs: { min, sec, label, then, design, byTime, at } });
    op.live.send({ t: 'timerScreen', on: true, label, then, design });
    op.setModal(null);
    op.toastMsg(tr('Contagem atualizada no ar', 'Cuenta actualizada al aire'));
  }
  const saveOnly = () => { op.saveSettings({ cdPrefs: { min, sec, label, then, design, byTime, at } }); op.toastMsg(tr('Salvo', 'Guardado')); };

  return (
    <div className="body cd-dlg">
      <div className="cd-cols">
        <div className="cd-left">
          <Stage1080 className="cd-prev"><CountdownView state={previewState(op.live.state, prevMs, label, design)} /></Stage1080>
          <div className="cd-styles">
            {CD_STYLES.map(s => (
              <button key={s.id} className={`cd-style ${design.style === s.id ? 'on' : ''}`} onClick={() => dz({ style: s.id })}>
                <Stage1080 className="cd-mini"><CountdownView state={previewState(op.live.state, prevMs, label, { ...design, style: s.id, themeId: undefined })} /></Stage1080>
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 10 }}>
            <label className="lt-color">{tr('Números', 'Números')}<input type="color" value={design.color || '#ffffff'} onChange={e => dz({ color: e.target.value })} /></label>
            <label className="lt-color">{tr('Destaque', 'Acento')}<input type="color" value={design.accent || '#fdb913'} onChange={e => dz({ accent: e.target.value })} /></label>
          </div>
          <label className="cd-theme">{tr('Tema da contagem', 'Tema de la cuenta')}
            <select className="select xs" value={design.themeId ?? ''} onChange={e => dz({ themeId: e.target.value || undefined })}>
              <option value="">{tr('Nenhum: usa o fundo/vídeo que estiver no telão', 'Ninguno: usa el fondo/video que esté en pantalla')}</option>
              {((op.settings.themes ?? []) as { id: string; name: string; bg?: unknown }[]).filter(t => t.bg).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <span className="dim" style={{ fontSize: 11 }}>{design.themeId
            ? tr('Com tema, a contagem tem fundo próprio: não pega o fundo nem o vídeo que você colocar. Com letra ou Bíblia no ar, vai para o canto.', 'Con tema, la cuenta tiene fondo propio: no toma el fondo ni el video que pongas. Con letra o Biblia al aire, va a la esquina.')
            : tr('Sem tema, o fundo é o que estiver no telão.', 'Sin tema, el fondo es el que esté en pantalla.')}</span>
        </div>
        <div className="cd-right">
          <div className="seg">
            <button className={!byTime ? 'on' : ''} onClick={() => setByTime(false)}>{tr('Duração', 'Duración')}</button>
            <button className={byTime ? 'on' : ''} onClick={() => setByTime(true)}>{tr('Até a hora', 'Hasta la hora')}</button>
          </div>
          {!byTime ? (
            <div className="row">
              <input className="input" type="number" min={0} max={999} style={{ width: 70 }} autoFocus value={min} onChange={e => setMin(+e.target.value)} onKeyDown={e => { if (e.key === 'Enter') present(); }} />
              <span className="muted">min</span>
              <input className="input" type="number" min={0} max={59} style={{ width: 70 }} value={sec} onChange={e => setSec(+e.target.value)} onKeyDown={e => { if (e.key === 'Enter') present(); }} />
              <span className="muted">s</span>
            </div>
          ) : (
            <div className="row">
              <input className="input" type="time" style={{ width: 110 }} value={at} onChange={e => setAt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') present(); }} />
              <span className="muted">{tr('faltam', 'faltan')} {fmtMs(total * 1000)}</span>
            </div>
          )}
          <label className="col" style={{ gap: 4 }}>
            <span className="muted">{tr('Texto acima do relógio (opcional)', 'Texto arriba del reloj (opcional)')}</span>
            <input className="input" value={label} onChange={e => setLabel(e.target.value)} />
          </label>
          <label className="col" style={{ gap: 4 }}>
            <span className="muted">{tr('Ao chegar a zero', 'Al llegar a cero')}</span>
            <ThenSelect value={then} onChange={setThen} style={{ height: 30 }} />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            {!onAir && <button className="btn" onClick={saveOnly}>{tr('Salvar design', 'Guardar diseño')}</button>}
            {onAir && <button className="btn" disabled={total <= 0} onClick={present} title={tr('Começa de novo com o tempo escolhido', 'Empieza de nuevo con el tiempo elegido')}>{tr('Reiniciar com', 'Reiniciar con')} {fmtMs(total * 1000)}</button>}
            {onAir
              ? <button className="btn primary" onClick={applyLive} title={tr('Muda texto e design sem parar o relógio', 'Cambia texto y diseño sin parar el reloj')}>{tr('Atualizar no ar', 'Actualizar al aire')}</button>
              : <button className="btn primary" disabled={total <= 0} onClick={present}>{tr('Apresentar', 'Presentar')}</button>}
          </div>

          <div className="cd-auto">
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={ps.enabled} onChange={e => setP({ enabled: e.target.checked })} />
              <b>{tr('Automático antes do culto', 'Automático antes del culto')}</b>
            </label>
            <div className="cd-days">
              {DAY_NAMES().map((n, i) => (
                <button key={i} className={ps.days.includes(i) ? 'on' : ''} onClick={() => setP({ days: ps.days.includes(i) ? ps.days.filter(d => d !== i) : [...ps.days, i].sort() })}>{n}</button>
              ))}
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="muted">{tr('Culto às', 'Culto a las')}</span>
              <input className="input" type="time" style={{ width: 100 }} value={ps.time} onChange={e => setP({ time: e.target.value })} />
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="muted">{tr('Avisos em loop', 'Avisos en bucle')}</span>
              <input className="input" type="number" min={0} max={180} style={{ width: 60 }} value={ps.annMin} onChange={e => setP({ annMin: Math.max(0, +e.target.value) })} />
              <span className="muted">{tr('min antes', 'min antes')}</span>
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="muted">{tr('Contagem nos últimos', 'Cuenta en los últimos')}</span>
              <input className="input" type="number" min={0} max={120} style={{ width: 60 }} value={ps.cdMin} onChange={e => setP({ cdMin: Math.max(0, +e.target.value) })} />
              <span className="muted">min</span>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span className="muted">{tr('Na hora', 'A la hora')}</span>
              <ThenSelect value={ps.then ?? then} onChange={t => setP({ then: t })} style={{ height: 28, flex: 1 }} />
            </div>
            <div className="dim" style={{ fontSize: 11 }}>
              {anns.length ? '' : tr('Ainda não há avisos: crie em Ferramentas → Avisos. ', 'Todavía no hay avisos: créalos en Herramientas → Avisos. ')}
              {tr('Usa o design e o texto acima. Não interrompe se já houver algo no ar (canção, Bíblia, vídeo). O Avivo precisa estar aberto.', 'Usa el diseño y el texto de arriba. No interrumpe si ya hay algo al aire (canción, Biblia, video). Avivo tiene que estar abierto.')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const FIRED_KEY = 'avivo.preService.fired';
const readFired = (): string[] => { try { return JSON.parse(localStorage.getItem(FIRED_KEY) || '[]'); } catch { return []; } };
const markFired = (k: string) => { try { localStorage.setItem(FIRED_KEY, JSON.stringify([...readFired().slice(-10), k])); } catch { /* sin almacenamiento */ } };

/** Corre en el operador: a los N minutos antes del culto arranca los avisos en bucle, después la cuenta hasta la hora. */
export function PreServiceAuto() {
  const op = useOp();
  const now = useNow(5000);
  const ps = op.settings.preService as PreService | undefined;
  useEffect(() => {
    const step = preServiceStep(ps, now);
    if (!step || readFired().includes(step.key)) return;
    const s = op.live.state;
    const anns: LiveItem[] = op.settings.announcements ?? [];
    markFired(step.key);
    if (step.phase === 'ann') {
      if (s.item || s.announcements.running || s.timer.onScreen || !anns.length) return;
      const ap = { secs: 7, repeat: true, random: false, auto: true, ...(op.settings.annPrefs ?? {}) };
      op.live.send({ t: 'announcements', action: 'start', items: anns, intervalMs: Math.max(2, ap.secs) * 1000, repeat: true, random: ap.random, auto: true });
      op.toastMsg(tr('Avisos antes do culto: começaram sozinhos', 'Avisos antes del culto: arrancaron solos'));
      return;
    }
    if (s.item || s.timer.onScreen) return; // ya hay algo al aire: no se interrumpe
    const cp = op.settings.cdPrefs ?? {};
    if (s.announcements.running) op.live.send({ t: 'announcements', action: 'stop' });
    op.live.send({ t: 'timer', action: 'set', mode: 'down', durationMs: Math.max(1000, step.target - now) });
    op.live.send({ t: 'timer', action: 'start' });
    op.live.send({ t: 'timerScreen', on: true, label: cp.label ?? tr('O culto começa em', 'El culto comienza en'), then: ps?.then ?? cp.then ?? { kind: 'logo' }, design: cp.design });
    op.toastMsg(tr('Contagem regressiva do culto: começou sozinha', 'Cuenta regresiva del culto: arrancó sola'));
    // Solo cuando cambia el reloj; op cambia a cada rato.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  return null;
}

function readPref<T>(k: string, def: T): T { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v) as T; } catch { return def; } }
function writePref(k: string, v: unknown) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: no se recuerda */ } }

/** Ventanita flotante mientras corre la cuenta regresiva: Parar y "Próxima apresentação" (cambiable en vivo). Al llegar a cero ejecuta lo elegido. */
export function CountdownFloat() {
  const op = useOp();
  const s = op.live.state;
  const t = s.timer;
  const now = useNow(250);
  const on = !!t.onScreen;
  const ms = timerDisplayMs(s, now);
  const zero = on && t.mode === 'down' && t.startedAt != null && ms <= 0;
  const fired = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => readPref<{ x: number; y: number } | null>('avivo.cdFloat.pos', null));
  const [mini, setMini] = useState<boolean>(() => readPref('avivo.cdFloat.mini', false));
  const savePos = (p: { x: number; y: number } | null) => { setPos(p); writePref('avivo.cdFloat.pos', p); };
  const saveMini = (m: boolean) => { setMini(m); writePref('avivo.cdFloat.mini', m); };
  // Si la ventana del programa se achicó, la ventanita no queda afuera.
  useEffect(() => {
    if (!pos || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const maxX = toPage(window.innerWidth) - toPage(r.width), maxY = toPage(window.innerHeight) - toPage(r.height);
    if (pos.x > maxX || pos.y > maxY) savePos({ x: Math.max(0, Math.min(pos.x, maxX)), y: Math.max(0, Math.min(pos.y, maxY)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, mini]);
  const drag = (e: React.PointerEvent) => {
    if (e.button !== 0 || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const ox = toPage(e.clientX) - toPage(r.left), oy = toPage(e.clientY) - toPage(r.top);
    const w = toPage(r.width), h = toPage(r.height);
    let last = { x: toPage(r.left), y: toPage(r.top) };
    const move = (ev: PointerEvent) => {
      last = {
        x: Math.max(0, Math.min(toPage(ev.clientX) - ox, toPage(window.innerWidth) - w)),
        y: Math.max(0, Math.min(toPage(ev.clientY) - oy, toPage(window.innerHeight) - h)),
      };
      setPos(last);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); writePref('avivo.cdFloat.pos', last); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  };

  useEffect(() => {
    if (!zero || fired.current === t.startedAt) return;
    fired.current = t.startedAt;
    const then = t.then;
    if (!then) return; // sin elección (estado viejo): se queda en 00:00 como antes
    op.live.send({ t: 'timerScreen', on: false });
    op.live.send({ t: 'timer', action: 'reset' });
    // Si mientras contaba se puso una letra, la Biblia o un texto, no se pisa: solo se va la cuenta.
    const k = s.item?.kind;
    if (k === 'song' || k === 'bible' || k === 'text') return;
    if (then.kind === 'logo') op.live.send({ t: 'mode', mode: 'logo' });
    else if (then.kind === 'item') op.presentEntry(then.index ?? 0);
    // Solo al llegar a cero; op cambia a cada rato.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zero, t.startedAt]);

  if (!on) return null;
  const stop = () => { op.live.send({ t: 'timerScreen', on: false }); op.live.send({ t: 'timer', action: 'reset' }); };
  const timeColor = ms <= 0 ? 'var(--danger, #e5484d)' : undefined;
  return (
    <div ref={box} className={`cd-float${mini ? ' mini' : ''}`} role="dialog" aria-label={tr('Contagem regressiva', 'Cuenta regresiva')}
      style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
      onContextMenu={e => openMenu(e, [
        { title: tr('Contagem regressiva', 'Cuenta regresiva') },
        { label: tr('Parar', 'Detener'), danger: true, run: stop },
        { label: tr('Reiniciar', 'Reiniciar'), run: () => op.live.send({ t: 'timer', action: 'set', mode: 'down', durationMs: Math.max(1000, t.durationMs) }) },
        { label: tr('Editar contagem…', 'Editar cuenta…'), run: () => op.setModal('countdown') },
        ...moreItems(op),
      ])}>
      <div className="cd-head" onPointerDown={drag} title={tr('Arraste para mover · duplo clique volta ao canto', 'Arrastra para mover · doble clic vuelve a la esquina')}
        onDoubleClick={() => savePos(null)}>
        <span className="cd-grip">⠿</span>
        {mini ? <b className="cd-time grow" style={{ color: timeColor }}>{fmtMs(Math.max(ms, 0))}</b> : <span className="grow">{tr('Contagem regressiva', 'Cuenta regresiva')}</span>}
        {mini && <button className="cd-x danger" onPointerDown={e => e.stopPropagation()} onClick={stop} title={tr('Parar', 'Detener')}>■</button>}
        <button className="cd-x" onPointerDown={e => e.stopPropagation()} onClick={() => saveMini(!mini)}
          title={mini ? tr('Mostrar opções', 'Mostrar opciones') : tr('Minimizar', 'Minimizar')}>{mini ? '▢' : '–'}</button>
      </div>
      {!mini && <>
      <div className="cd-time" style={{ color: timeColor }}>{fmtMs(Math.max(ms, 0))}</div>
      {t.label && <div className="dim" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.label}</div>}
      <div className="dim" style={{ fontSize: 10.5, lineHeight: 1.3 }}>{tr('Independente: pode projetar fundos, vídeos ou letras; a contagem continua até Parar.', 'Independiente: puedes proyectar fondos, videos o letras; la cuenta sigue hasta Detener.')}</div>
      <div className="row">
        <span className="muted" style={{ fontSize: 11 }}>{tr('Próxima apresentação', 'Próxima presentación')}</span>
      </div>
      <ThenSelect value={t.then} onChange={then => op.live.send({ t: 'timerScreen', on: true, then })} />
      <select className="select xs" value={t.design?.themeId ?? ''} title={tr('Tema da contagem', 'Tema de la cuenta')} onChange={e => op.live.send({ t: 'timerScreen', on: true, design: { ...(t.design ?? { style: 'grande' }), themeId: e.target.value || undefined } })}>
        <option value="">{tr('Tema: fundo do telão', 'Tema: fondo de pantalla')}</option>
        {((op.settings.themes ?? []) as { id: string; name: string; bg?: unknown }[]).filter(x => x.bg).map(x => <option key={x.id} value={x.id}>{tr('Tema', 'Tema')}: {x.name}</option>)}
      </select>
      <button className="btn sm danger" onClick={stop}>{tr('Parar', 'Detener')}</button>
      </>}
    </div>
  );
}
