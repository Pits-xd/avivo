import { useEffect } from 'react';
import { stripKw } from '../../shared/theme';
import { useLive, useNow, fmtMs } from '../ws';
import { timerDisplayMs } from '../../shared/live';
import { idleMedia, mediaEndMs, mediaPosMs } from '../../shared/media';
import { FitBox } from './FitBox';
import { AlertBar, FullMessage, useAlertStyle } from './AlertBar';
import { messageVisible } from '../../shared/alert';
import { t, tr, lang } from '../i18n';
import type { LiveState, Slide } from '../../shared/types';
import { sectionOf, type Section } from './stageSections';
import { MediaVideo } from './MediaVideo';
import { useSharedSettings } from './useSettings';

/** "[G]Santo [D]es" → segmentos con el acorde encima de la sílaba (sirve con letra proporcional). */
function ChordLine({ line }: { line: string }) {
  const parts = line.split(/(\[[^\]]+\])/).filter(Boolean);
  const segs: { chord?: string; text: string }[] = [];
  for (const p of parts) {
    const m = p.match(/^\[([^\]]+)\]$/);
    if (m) segs.push({ chord: m[1], text: '' });
    else if (segs.length && segs[segs.length - 1].text === '' && segs[segs.length - 1].chord) segs[segs.length - 1].text = p;
    else segs.push({ text: p });
  }
  const hasChord = segs.some(s => s.chord);
  // Sin acordes (Biblia, textos, canciones sin cifra): línea normal, que se parte si es larga.
  if (!hasChord) return <div style={{ lineHeight: 1.18, marginBottom: '0.12em' }}>{line}</div>;
  return (
    <div style={{ lineHeight: 1.05, marginBottom: '0.15em', whiteSpace: 'nowrap' }}>
      {segs.map((s, i) => (
        <span key={i} style={{ position: 'relative', display: 'inline-block', paddingTop: '0.95em', whiteSpace: 'pre' }}>
          {s.chord && <span style={{ position: 'absolute', top: 0, left: 0, fontSize: '0.62em', color: '#fdb913', fontWeight: 800 }}>{s.chord}</span>}
          {s.text || (s.chord ? ' ' : '')}
        </span>
      ))}
    </div>
  );
}

function SlideBlock({ slide, chords, maxH = '55vh' }: { slide: Slide; chords: boolean; maxH?: string }) {
  // Página de apresentação: se ve la miniatura en vez del texto.
  if (slide.img) return <img src={slide.thumb ?? slide.img} alt="" style={{ display: 'block', width: '100%', maxHeight: maxH, objectFit: 'contain' }} />;
  const lines = chords && slide.chordLines?.length ? slide.chordLines : slide.lines;
  return <>{lines.map((l, i) => (chords ? <ChordLine key={i} line={l} /> : <div key={i} style={{ lineHeight: 1.18 }}>{stripKw(l)}</div>))}</>;
}

/** Etiqueta de sección con su color (Estrofa azul, Coro dorado, Puente verde…). */
function Badge({ sec, label, big }: { sec: Section; label: string; big?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5em', padding: big ? '0.35vh 1.1vw' : '0.2vh 0.7vw', borderRadius: 999,
      background: `${sec.color}26`, border: `0.25vh solid ${sec.color}`, color: sec.color, fontWeight: 800, fontSize: big ? '2.6vh' : '1.9vh',
      letterSpacing: '.06em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
      <i style={{ width: '1vh', height: '1vh', borderRadius: '50%', background: sec.color, display: 'inline-block' }} />{label}
    </span>
  );
}

/** Mapa del ítem: un bloque por slide, con el color de su sección; el actual resaltado y los ya pasados más apagados. */
function SlideMap({ slides, index }: { slides: Slide[]; index: number }) {
  const shown = slides.map((s, i) => ({ s, i })).filter(x => x.s.role !== 'blank' && x.s.role !== 'title');
  if (shown.length < 2) return null;
  return (
    <div style={{ display: 'flex', gap: '0.35vw', padding: '0.9vh 2vw', borderBottom: '1px solid #15181f', overflow: 'hidden' }}>
      {shown.map(({ s, i }) => {
        const sec = sectionOf(s.label);
        const cur = i === index, past = i < index;
        return (
          <div key={i} title={s.label} style={{ flex: '1 1 0', minWidth: 0, height: cur ? '3.4vh' : '2.6vh', alignSelf: 'center', borderRadius: '0.6vh',
            background: cur ? sec.color : past ? `${sec.color}40` : `${sec.color}8c`, boxShadow: cur ? `0 0 1.6vh ${sec.color}` : 'none',
            display: 'grid', placeItems: 'center', color: cur ? '#000' : '#0008', fontSize: '1.6vh', fontWeight: 900, overflow: 'hidden', whiteSpace: 'nowrap', transition: 'all .25s' }}>
            {sec.short(s.label)}
          </div>
        );
      })}
    </div>
  );
}

/** Estado grande arriba: pantalla negra, sin letra o logo (para que el que canta sepa que no se ve). */
function ModePill({ mode }: { mode: LiveState['mode'] }) {
  if (mode === 'normal') return null;
  const txt = mode === 'black' ? tr('TELA PRETA', 'PANTALLA NEGRA') : mode === 'clear' ? tr('SEM LETRA', 'SIN LETRA') : 'LOGO';
  return <span style={{ background: '#e5484d', color: '#fff', fontWeight: 900, fontSize: '2.4vh', padding: '0.4vh 1.2vw', borderRadius: 999, letterSpacing: '.08em', animation: 'stg-blink 1.6s ease-in-out infinite' }}>● {txt}</span>;
}

/**
 * Palco (pantalla de escenario, monitor de confianza): negro con colores.
 * Arriba: reloj, qué está al aire con la sección en color, cronómetro/cuenta. Debajo: mapa del ítem por secciones.
 * Al centro: el slide actual grande, con la barra del color de su sección. Abajo: el siguiente, en el color de su sección.
 */
export function StageView() {
  const { state, connected } = useLive('escenario');
  const now = useNow(250);
  const settings = useSharedSettings();
  const clockMode: '24' | '12' | 'off' = settings?.stageClock === '12' || settings?.stageClock === 'off' ? settings.stageClock : '24';
  const showChords = new URLSearchParams(location.search).get('acordes') !== '0';
  useEffect(() => { document.body.style.background = '#000'; }, []);
  const item = state.item;
  const cur = item?.slides[state.index] ?? null;
  const next = item?.slides[state.index + 1] ?? null;
  const tms = timerDisplayMs(state, now);
  const running = state.timer.startedAt != null || state.timer.accumulatedMs > 0;
  const alertStyle = useAlertStyle(state.message?.text ?? '');
  const showMsg = messageVisible(state.message, alertStyle, 'stage', state.item?.kind === 'video');
  const curSec = sectionOf(cur?.label ?? '');
  const nextSec = sectionOf(next?.label ?? '');
  const isVideo = item?.kind === 'video' && state.media;
  const vEnd = isVideo ? mediaEndMs(state.media!) : null;
  const vLeft = isVideo && vEnd != null ? vEnd - mediaPosMs(state.media!, now) : null;
  const d = new Date(now);
  const mm = String(d.getMinutes()).padStart(2, '0');
  const clock = clockMode === '12' ? `${d.getHours() % 12 || 12}:${mm}` : `${String(d.getHours()).padStart(2, '0')}:${mm}`;
  const ampm = clockMode === '12' ? (d.getHours() < 12 ? 'AM' : 'PM') : '';
  // Videos e imágenes también se ven en el palco (sin sonido), para saber qué está pasando en la pantalla grande.
  const mediaUrl = item && (item.kind === 'video' || item.kind === 'image') ? item.mediaUrl : undefined;
  const showNext = next && next.role !== 'blank';

  // Video para presentar (no loop): ocupa todo el palco, con el reloj y lo que falta encima, chiquitos.
  if (mediaUrl && item!.kind === 'video' && state.media?.onEnd !== 'loop') {
    return (
      <div style={{ position: 'fixed', inset: 0, background: '#000', fontFamily: 'Montserrat, sans-serif', color: '#fff' }}>
        <MediaVideo url={mediaUrl} media={state.media ?? idleMedia()} sound={false} />
        <div style={{ position: 'absolute', left: '1.5vw', top: '1.5vh', display: 'flex', gap: '1vw', alignItems: 'center' }}>
          {clockMode !== 'off' && <span style={{ background: 'rgba(0,0,0,.6)', padding: '0.4vh 1vw', borderRadius: '1vh', fontSize: '3.6vh', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{clock}{ampm && <small style={{ fontSize: '0.5em', marginLeft: '0.3em', color: '#9aa3b8' }}>{ampm}</small>}</span>}
          <ModePill mode={state.mode} />
        </div>
        {vLeft != null && (
          <div style={{ position: 'absolute', right: '1.5vw', top: '1.5vh', background: 'rgba(0,0,0,.6)', padding: '0.4vh 1vw', borderRadius: '1vh', textAlign: 'right' }}>
            <span style={{ display: 'block', fontSize: '1.4vh', color: '#6ee7f9', fontWeight: 800, letterSpacing: '.1em' }}>{tr('VÍDEO · FALTA', 'VIDEO · FALTA')}</span>
            <span style={{ fontSize: '4vh', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: vLeft < 10_000 ? '#e5484d' : '#6ee7f9' }}>{fmtMs(Math.max(0, vLeft))}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', overflow: 'hidden', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'auto auto minmax(0, 1fr) auto auto', color: '#fff', fontFamily: 'Montserrat, sans-serif', background: 'radial-gradient(120% 80% at 50% 0%, #0d1220 0%, #04060a 60%, #000 100%)' }}>
      <style>{'@keyframes stg-blink { 0%,100% { opacity: 1 } 50% { opacity: .55 } }'}</style>
      {/* Barra de arriba */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.5vw', padding: '1vh 2vw', borderBottom: '1px solid #15181f' }}>
        {clockMode !== 'off' && <span style={{ fontSize: '5.6vh', fontWeight: 800, fontVariantNumeric: 'tabular-nums', letterSpacing: '-.02em', whiteSpace: 'nowrap' }}>{clock}{ampm && <small style={{ fontSize: '0.45em', marginLeft: '0.3em', color: '#9aa3b8' }}>{ampm}</small>}</span>}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1vw' }}>
          <ModePill mode={state.mode} />
          {item && <span style={{ fontSize: '2.6vh', color: '#9aa3b8', fontWeight: 700, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{item.title}{item.key ? <b style={{ color: '#fdb913', marginLeft: '0.8vw' }}>{tr('TOM', 'TONO')} {item.key}</b> : null}</span>}
          {cur && !mediaUrl && cur.role !== 'title' && cur.role !== 'blank' && <Badge sec={curSec} label={cur.label} big />}
        </span>
        {vLeft != null
          ? <span style={{ textAlign: 'right' }}>
            <span style={{ display: 'block', fontSize: '1.6vh', color: '#6ee7f9', fontWeight: 800, letterSpacing: '.1em' }}>{tr('VÍDEO · FALTA', 'VIDEO · FALTA')}</span>
            <span style={{ fontSize: '5vh', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: vLeft < 10_000 ? '#e5484d' : '#6ee7f9' }}>{fmtMs(Math.max(0, vLeft))}</span>
          </span>
          : <span style={{ textAlign: 'right' }}>
            <span style={{ display: 'block', fontSize: '1.6vh', color: '#6b7280', fontWeight: 800, letterSpacing: '.1em' }}>{state.timer.mode === 'down' ? tr('CONTAGEM', 'CUENTA') : tr('CRONÔMETRO', 'CRONÓMETRO')}</span>
            <span style={{ fontSize: '5vh', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: tms < 0 ? '#e5484d' : running ? '#fdb913' : '#3b4252' }}>{fmtMs(tms)}</span>
          </span>}
        {!connected && <span style={{ color: '#e5484d', fontSize: '2.2vh', fontWeight: 800 }}>● {tr('sem conexão', 'sin conexión')}</span>}
      </div>

      {/* Mapa de la canción por secciones */}
      {item && item.kind === 'song' ? <SlideMap slides={item.slides} index={state.index} /> : <div />}

      {/* Slide actual */}
      <div style={{ padding: '2.2vh 3vw 2vh 2vw', minHeight: 0, display: 'flex', gap: '1.6vw' }}>
        {cur && !mediaUrl && <div style={{ width: '0.8vh', borderRadius: 999, background: curSec.color, boxShadow: `0 0 2vh ${curSec.color}80`, flex: 'none' }} />}
        {mediaUrl ? (
          <div style={{ flex: 1, position: 'relative', borderRadius: '1vh', overflow: 'hidden', background: '#000', border: `0.3vh solid ${curSec.color}55` }}>
            {item!.kind === 'video'
              ? <MediaVideo url={mediaUrl} media={state.media ?? idleMedia()} sound={false} />
              : <img src={mediaUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />}
            <span style={{ position: 'absolute', left: '1vw', top: '1vh', background: 'rgba(0,0,0,.6)', color: '#6ee7f9', fontWeight: 800, fontSize: '2vh', padding: '0.3vh 0.8vw', borderRadius: 999, letterSpacing: '.08em' }}>{item!.kind === 'video' ? tr('VÍDEO', 'VIDEO') : tr('IMAGEM', 'IMAGEN')}</span>
          </div>
        ) : (
        <FitBox deps={[cur, showChords]} max={115} min={18} style={{ flex: 1, fontWeight: 800 }}>
          {cur
            ? <SlideBlock slide={cur} chords={showChords} />
            : <div style={{ color: '#2a3140', fontSize: '1em' }}>{state.announcements.running ? tr('Avisos no telão', 'Avisos en pantalla') : state.timer.onScreen ? tr('Contagem no telão', 'Cuenta en pantalla') : '—'}</div>}
        </FitBox>
        )}
      </div>

      {/* Siguiente */}
      <div style={{ borderTop: `0.4vh solid ${showNext ? nextSec.color : '#15181f'}`, background: showNext ? `linear-gradient(180deg, ${nextSec.color}14, transparent 70%)` : 'transparent', padding: '1.2vh 3vw 1.4vh 2vw', height: mediaUrl ? '17vh' : '33vh', display: 'flex', flexDirection: 'column', gap: '0.6vh' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1vw' }}>
          <span style={{ fontSize: '2vh', fontWeight: 900, letterSpacing: '.14em', color: '#6b7280' }}>{t.stage.next.toUpperCase()}</span>
          {showNext && <Badge sec={nextSec} label={next!.label} />}
        </div>
        <FitBox deps={[next]} max={92} min={14} style={{ flex: 1, fontWeight: 700, color: showNext ? nextSec.text : '#4b5563' }}>
          {showNext ? <SlideBlock slide={next!} chords={false} maxH="16vh" /> : <span>{item ? t.stage.end : ''}</span>}
        </FitBox>
      </div>

      {state.stageNote && <StageNote key={state.stageNote} text={state.stageNote} />}
      {state.stageNote
        ? <div />
        : showMsg && state.message!.mode !== 'full' ? <AlertBar text={state.message!.text} style={alertStyle} fontSize="4vh" padX="2vw" /> : <div />}
      {!state.stageNote && showMsg && state.message!.mode === 'full' && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 5 }}><FullMessage text={state.message!.text} style={alertStyle} scale={0.8} /></div>
      )}
    </div>
  );
}

/**
 * Aviso solo para el palco: franja amarilla grande que tapa la parte de "Siguiente" (lo menos urgente), con la
 * etiqueta AVISO. Al llegar destella tres veces para que el músico lo note sin estar mirando; después queda fijo.
 */
function StageNote({ text }: { text: string }) {
  return (
    <div className="stg-note" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 6, minHeight: '30vh', display: 'flex', alignItems: 'center', gap: '2.5vw', padding: '2vh 3vw', background: '#fdb913', color: '#111', boxShadow: '0 -1.2vh 4vh rgba(0,0,0,.6)', borderTop: '1vh solid #111' }}>
      <style>{`@keyframes stgNoteIn{0%{transform:translateY(100%)}100%{transform:none}}@keyframes stgNoteFlash{0%,100%{background:#fdb913}50%{background:#fff}}.stg-note{animation:stgNoteIn .25s ease-out,stgNoteFlash .45s ease-in-out .25s 3}`}</style>
      <span style={{ flexShrink: 0, background: '#111', color: '#fdb913', fontWeight: 900, fontSize: '3.6vh', letterSpacing: '.12em', padding: '1vh 1.6vw', borderRadius: '1vh' }}>AVISO</span>
      <FitBox deps={[text]} max={140} min={24} style={{ flex: 1, height: '26vh', fontWeight: 900, lineHeight: 1.05, textTransform: 'uppercase' }}>
        <span>{text}</span>
      </FitBox>
    </div>
  );
}
