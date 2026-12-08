import { pinFetch } from '../api';
import { LogoBox } from './LogoBox';
import { useState } from 'react';
import { useOp } from './ctx';
import { useObs } from '../ws';
import { t, tr, lang, LANGS, setLang, type Lang } from '../i18n';
import { midiLabel, type Macro, type MacroStep, type MidiTrigger } from '../../shared/macros';
import { GENERATORS } from '../backgrounds/generators';
import type { Command, LiveItem } from '../../shared/types';
import { useMacroBus } from './macroBus';
import { MicSelect } from './MicSelect';
import { openSetup } from './SetupWizard';
import { BackupBox } from './Backup';
import { BankBox } from './BankBox';
import { UpdateBox } from './UpdateBox';
import { ObsAutoSettings } from './ObsAutoSettings';
import { versionLine } from '../version';
import { resolveAlert, type AlertStyle } from '../../shared/alert';
import { CAM_ACTIONS, type CamAction } from '../../shared/ptzMidi';

const uid = () => Math.random().toString(36).slice(2, 10);

/** Nombre de cada acción de cámara por MIDI (Avivo Connect). */
function camLabel(a: CamAction): string {
  if (a.startsWith('pos')) return `${tr('Posição', 'Posición')} ${a.slice(3)}`;
  return {
    camUp: tr('Câmera ↑', 'Cámara ↑'), camDown: tr('Câmera ↓', 'Cámara ↓'), camLeft: tr('Câmera ←', 'Cámara ←'), camRight: tr('Câmera →', 'Cámara →'),
    zoomIn: tr('Zoom +', 'Zoom +'), zoomOut: tr('Zoom −', 'Zoom −'), focusNear: tr('Foco perto', 'Foco cerca'), focusFar: tr('Foco longe', 'Foco lejos'),
    focusAuto: tr('Foco automático', 'Foco automático'), focusManual: tr('Foco manual', 'Foco manual'),
    camPrev: tr('Câmera anterior', 'Cámara anterior'), camNext: tr('Próxima câmera', 'Cámara siguiente'), precision: tr('Modo precisão', 'Modo precisión'),
  }[a as Exclude<CamAction, `pos${number}`>];
}

function Section({ title, children, open: o = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(o);
  return (
    <div className="box" style={{ padding: 0 }}>
      <div className="row" style={{ padding: '10px 12px', cursor: 'pointer' }} onClick={() => setOpen(!open)}>
        <span className="sect-title grow">{title}</span><span className="dim">{open ? '▾' : '▸'}</span>
      </div>
      {open && <div className="col" style={{ padding: '0 12px 12px' }}>{children}</div>}
    </div>
  );
}

/** Acciones que se pueden poner en una macro (texto legible para el operador). */
const ACTIONS: { label: string; make: () => MacroStep }[] = [
  { label: tr('Tela preta', 'Pantalla negra'), make: () => ({ t: 'cmd', cmd: { t: 'mode', mode: 'black' } }) },
  { label: tr('Mostrar logo', 'Mostrar logo'), make: () => ({ t: 'cmd', cmd: { t: 'mode', mode: 'logo' } }) },
  { label: tr('Tela normal', 'Pantalla normal'), make: () => ({ t: 'cmd', cmd: { t: 'mode', mode: 'normal' } }) },
  { label: tr('Item do culto…', 'Ítem del culto…'), make: () => ({ t: 'playlist', index: 0 }) },
  { label: tr('Fundo gerado…', 'Fondo generado…'), make: () => ({ t: 'cmd', cmd: { t: 'background', bg: { type: 'generated', value: GENERATORS[0].id } } }) },
  { label: tr('Iniciar temporizador', 'Iniciar temporizador'), make: () => ({ t: 'cmd', cmd: { t: 'timer', action: 'start' } }) },
  { label: tr('Temporizador 5 min', 'Temporizador 5 min'), make: () => ({ t: 'cmd', cmd: { t: 'timer', action: 'set', mode: 'down', durationMs: 300000 } }) },
  { label: tr('Mensagem…', 'Mensaje…'), make: () => ({ t: 'cmd', cmd: { t: 'message', text: tr('Bem-vindos', 'Bienvenidos'), durationMs: 10000 } }) },
  { label: tr('Iniciar avisos', 'Iniciar anuncios'), make: () => ({ t: 'cmd', cmd: { t: 'announcements', action: 'start' } }) },
  { label: tr('Parar avisos', 'Detener anuncios'), make: () => ({ t: 'cmd', cmd: { t: 'announcements', action: 'stop' } }) },
  { label: tr('Próximo slide', 'Siguiente diapositiva'), make: () => ({ t: 'cmd', cmd: { t: 'next' } }) },
  { label: tr('Esperar…', 'Esperar…'), make: () => ({ t: 'wait', ms: 3000 }) },
];

function describe(s: MacroStep, plTitles: string[]): string {
  if (s.t === 'wait') return `${tr('Esperar', 'Esperar')} ${s.ms / 1000} s`;
  if (s.t === 'playlist') return `${tr('Culto', 'Culto')} #${s.index + 1}: ${plTitles[s.index] ?? '—'}`;
  const c = s.cmd as Command;
  switch (c.t) {
    case 'mode': return c.mode === 'black' ? tr('Tela preta', 'Pantalla negra') : c.mode === 'logo' ? tr('Mostrar logo', 'Mostrar logo') : c.mode === 'clear' ? tr('Tela limpa', 'Pantalla limpia') : tr('Tela normal', 'Pantalla normal');
    case 'background': return `${tr('Fundo', 'Fondo')}: ${GENERATORS.find(g => g.id === c.bg.value)?.name ?? c.bg.value}`;
    case 'timer': return c.action === 'set' ? `${tr('Temporizador', 'Temporizador')} ${Math.round((c.durationMs ?? 0) / 60000)} min` : tr('Iniciar temporizador', 'Iniciar temporizador');
    case 'message': return `${tr('Mensagem', 'Mensaje')}: "${c.text}"`;
    case 'announcements': return c.action === 'start' ? tr('Iniciar avisos', 'Iniciar anuncios') : tr('Parar avisos', 'Detener anuncios');
    default: return c.t;
  }
}

function StepEditor({ step, onChange, plTitles }: { step: MacroStep; onChange: (s: MacroStep) => void; plTitles: string[] }) {
  if (step.t === 'wait') return <input className="input" type="number" style={{ width: 90, height: 26 }} value={step.ms / 1000} onChange={e => onChange({ t: 'wait', ms: +e.target.value * 1000 })} />;
  if (step.t === 'playlist') return (
    <select className="select" style={{ height: 26 }} value={step.index} onChange={e => onChange({ t: 'playlist', index: +e.target.value })}>
      {plTitles.map((x, i) => <option key={i} value={i}>{i + 1}. {x}</option>)}
    </select>
  );
  const c = step.cmd;
  if (c.t === 'background') return (
    <select className="select" style={{ height: 26 }} value={c.bg.value} onChange={e => onChange({ t: 'cmd', cmd: { t: 'background', bg: { type: 'generated', value: e.target.value } } })}>
      {GENERATORS.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  );
  if (c.t === 'message') return <input className="input" style={{ height: 26 }} value={c.text ?? ''} onChange={e => onChange({ t: 'cmd', cmd: { ...c, text: e.target.value } })} />;
  if (c.t === 'timer' && c.action === 'set') return <input className="input" type="number" style={{ width: 70, height: 26 }} value={(c.durationMs ?? 0) / 60000} onChange={e => onChange({ t: 'cmd', cmd: { ...c, durationMs: +e.target.value * 60000 } })} />;
  return null;
}

export function ToolsPanel() {
  const op = useOp();
  const bus = useMacroBus();
  const s = op.live.state;
  const macros: Macro[] = op.settings.macros ?? [];
  const saved: string[] = op.settings.savedMessages ?? [];
  const anns: LiveItem[] = op.settings.announcements ?? [];
  const alertStyle = resolveAlert(op.settings.alertStyle);
  const setAlert = (p: Partial<AlertStyle>) => op.saveSettings({ alertStyle: { ...alertStyle, ...p } });
  const [msg, setMsg] = useState('');
  const [secs, setSecs] = useState(0);
  const [annText, setAnnText] = useState('');
  const [interval, setIntervalS] = useState(Math.round(s.announcements.intervalMs / 1000));
  const [editing, setEditing] = useState<string | null>(null);
  const plTitles = op.playlist.items.map(e => e.title);

  const saveMacros = (m: Macro[]) => op.saveSettings({ macros: m });
  const upd = (id: string, patch: Partial<Macro>) => saveMacros(macros.map(m => (m.id === id ? { ...m, ...patch } : m)));

  function showMsg(text: string) { op.live.send({ t: 'message', text, durationMs: secs ? secs * 1000 : undefined }); }
  function addAnnouncement(mediaUrl?: string) {
    const text = annText.trim();
    if (!text && !mediaUrl) return;
    const item: LiveItem = { kind: 'announcement', title: text.split('\n')[0] || tr('Aviso', 'Anuncio'), slides: [{ label: tr('Aviso', 'Anuncio'), lines: text ? text.split('\n') : [] }], ...(mediaUrl ? { mediaUrl } : {}) };
    op.saveSettings({ announcements: [...anns, item] });
    setAnnText('');
  }

  return (
    <div className="pane-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Section title={tr('Atualizações', 'Actualizaciones')}><UpdateBox /></Section>
      <Section title={t.message.title} open>
        <textarea className="input" rows={2} placeholder={t.message.placeholder} value={msg} onChange={e => setMsg(e.target.value)} />
        <div className="row">
          <input className="input" type="number" min={0} style={{ width: 70 }} value={secs} onChange={e => setSecs(+e.target.value)} />
          <span className="muted" style={{ fontSize: 11 }}>{t.message.seconds}</span>
        </div>
        <div className="row">
          <button className="btn primary grow" disabled={!msg.trim()} onClick={() => showMsg(msg.trim())}>{t.message.show}</button>
          <button className="btn" disabled={!s.message} onClick={() => op.live.send({ t: 'message', text: null })}>{t.message.hide}</button>
          <button className="btn" disabled={!msg.trim() || saved.includes(msg.trim())} onClick={() => op.saveSettings({ savedMessages: [...saved, msg.trim()] })}>★</button>
        </div>
        {saved.length > 0 && <div className="sect-title">{t.message.saved}</div>}
        {saved.map((m, i) => (
          <div key={i} className="row">
            <button className="btn sm grow" style={{ justifyContent: 'flex-start', overflow: 'hidden' }} onClick={() => showMsg(m)}>{m}</button>
            <button className="btn sm ghost" onClick={() => op.saveSettings({ savedMessages: saved.filter((_, k) => k !== i) })}>✕</button>
          </div>
        ))}
      </Section>

      <Section title={tr('Alerta (barra no telão)', 'Alerta (barra en pantalla)')}>
        <div className="row">
          <button className="btn sm grow" onClick={() => op.setModal('custommsg')}>{tr('Mensagem personalizada…', 'Mensaje personalizado…')}</button>
        </div>
        <div className="dim" style={{ fontSize: 11 }}>{tr('Texto de uma linha: se for longo, corre sem tapar a letra.', 'Texto de una línea: si es largo, corre sin tapar la letra.')}</div>
        <div className="row" style={{ fontSize: 12 }}>
          <span className="grow">{tr('Cor do fundo / do texto', 'Color de fondo / del texto')}</span>
          <input type="color" value={alertStyle.bg} onChange={e => setAlert({ bg: e.target.value })} />
          <input type="color" value={alertStyle.color} onChange={e => setAlert({ color: e.target.value })} />
        </div>
        <label className="row" style={{ fontSize: 12 }}><span className="grow">{tr('Tamanho da letra', 'Tamaño de la letra')}</span>
          <input className="input xs" type="number" min={20} max={140} style={{ width: 70 }} value={alertStyle.size} onChange={e => setAlert({ size: +e.target.value })} /></label>
        <label className="row" style={{ fontSize: 12 }}><span className="grow">{tr('Velocidade (px/s) se for longo', 'Velocidad (px/s) si es largo')}</span>
          <input className="input xs" type="number" min={40} max={600} step={10} style={{ width: 70 }} value={alertStyle.speed} onChange={e => setAlert({ speed: +e.target.value })} /></label>
        <label className="row" style={{ fontSize: 12 }}><span className="grow">{tr('Posição', 'Posición')}</span>
          <select className="select xs" style={{ width: 110 }} value={alertStyle.position} onChange={e => setAlert({ position: e.target.value as 'top' | 'bottom' })}>
            <option value="bottom">{tr('Embaixo', 'Abajo')}</option><option value="top">{tr('Em cima', 'Arriba')}</option></select></label>
        <label className="row" style={{ fontSize: 12 }}><input type="checkbox" checked={alertStyle.onVideo} onChange={e => setAlert({ onVideo: e.target.checked })} /><span>{tr('Mostrar também sobre o vídeo', 'Mostrar también sobre el video')}</span></label>
        <div className="row" style={{ fontSize: 12, gap: 12 }}>
          <span className="muted">{tr('Saídas', 'Salidas')}:</span>
          <label className="row"><input type="checkbox" checked={alertStyle.outputs.projector} onChange={e => setAlert({ outputs: { ...alertStyle.outputs, projector: e.target.checked } })} />{tr('Projetor', 'Proyector')}</label>
          <label className="row"><input type="checkbox" checked={alertStyle.outputs.stage} onChange={e => setAlert({ outputs: { ...alertStyle.outputs, stage: e.target.checked } })} />{tr('Palco', 'Escenario')}</label>
          <label className="row"><input type="checkbox" checked={alertStyle.outputs.obs} onChange={e => setAlert({ outputs: { ...alertStyle.outputs, obs: e.target.checked } })} />OBS</label>
        </div>
      </Section>

      <Section title={t.announcements.title}>
        <button className="btn sm" disabled={!anns.length} onClick={() => op.setModal('announce')}>{tr('Apresentar avisos… (Ctrl+Shift+A)', 'Presentar anuncios… (Ctrl+Shift+A)')}</button>
        <textarea className="input" rows={3} placeholder={t.announcements.textPh} value={annText} onChange={e => setAnnText(e.target.value)} />
        <div className="row">
          <button className="btn sm" disabled={!annText.trim()} onClick={() => addAnnouncement()}>+ {t.announcements.add}</button>
          <label className="btn sm">+ {tr('Imagem', 'Imagen')}
            <input type="file" accept="image/*,video/*" hidden onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              const fd = new FormData(); fd.append('file', f);
              const r = await pinFetch('/api/media', { method: 'POST', body: fd }).then(x => x.json());
              addAnnouncement(r.url);
            }} />
          </label>
        </div>
        {!anns.length && <div className="muted" style={{ fontSize: 12 }}>{t.announcements.empty}</div>}
        {anns.map((a, i) => (
          <div key={i} className="row" style={{ fontSize: 12 }}>
            {a.mediaUrl && <img src={a.mediaUrl} alt="" style={{ width: 48, height: 27, objectFit: 'cover', borderRadius: 4 }} />}
            <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.title}</span>
            <button className="btn sm ghost" onClick={() => op.addToPlaylist({ kind: 'announcement', title: a.title, data: a })}>+ {tr('culto', 'culto')}</button>
            <button className="btn sm ghost" onClick={() => op.saveSettings({ announcements: anns.filter((_, k) => k !== i) })}>✕</button>
          </div>
        ))}
        <div className="row">
          <input className="input" type="number" min={2} style={{ width: 70 }} value={interval} onChange={e => setIntervalS(+e.target.value)} />
          <span className="muted grow" style={{ fontSize: 11 }}>{t.announcements.interval}</span>
          {s.announcements.running
            ? <button className="btn on" onClick={() => op.live.send({ t: 'announcements', action: 'stop' })}>{t.announcements.stop}</button>
            : <button className="btn primary" disabled={!anns.length} onClick={() => op.live.send({ t: 'announcements', action: 'start', items: anns, intervalMs: interval * 1000 })}>{t.announcements.start}</button>}
        </div>
      </Section>

      <Section title={t.macros.title}>
        {macros.map(m => (
          <div key={m.id} className="box col" style={{ background: 'var(--panel)' }}>
            <div className="row">
              <button className="btn gold sm" onClick={() => bus.run(m)}>▶</button>
              {editing === m.id
                ? <input className="input grow" style={{ height: 26 }} value={m.name} onChange={e => upd(m.id, { name: e.target.value })} />
                : <b className="grow" onClick={() => setEditing(m.id)} style={{ cursor: 'pointer' }}>{m.name}</b>}
              {m.hotkey && <span className="kbd">{m.hotkey}</span>}
              <button className="btn sm ghost" onClick={() => setEditing(editing === m.id ? null : m.id)}>{editing === m.id ? 'OK' : '✎'}</button>
            </div>
            {editing === m.id && (
              <>
                {m.steps.map((st, i) => (
                  <div key={i} className="row" style={{ fontSize: 12 }}>
                    <span className="dim">{i + 1}.</span>
                    <span className="grow">{describe(st, plTitles)}</span>
                    <StepEditor step={st} plTitles={plTitles} onChange={ns => upd(m.id, { steps: m.steps.map((x, k) => (k === i ? ns : x)) })} />
                    <button className="btn sm ghost" onClick={() => upd(m.id, { steps: m.steps.filter((_, k) => k !== i) })}>✕</button>
                  </div>
                ))}
                <select className="select" value="" onChange={e => { const a = ACTIONS[+e.target.value]; if (a) upd(m.id, { steps: [...m.steps, a.make()] }); }}>
                  <option value="">+ {t.macros.addStep}…</option>
                  {ACTIONS.map((a, i) => <option key={i} value={i}>{a.label}</option>)}
                </select>
                <div className="row" style={{ fontSize: 12 }}>
                  <span className="muted">{t.macros.hotkey}</span>
                  <select className="select" style={{ width: 80, height: 26 }} value={m.hotkey ?? ''} onChange={e => upd(m.id, { hotkey: e.target.value || undefined })}>
                    <option value="">—</option>
                    {Array.from({ length: 12 }, (_, i) => `F${i + 1}`).map(k => <option key={k} value={k} disabled={macros.some(x => x.id !== m.id && x.hotkey === k)}>{k}</option>)}
                  </select>
                  <span className="muted">{t.macros.midi}</span>
                  <span className="grow">{bus.learning === m.id ? t.macros.learning : midiLabel(m.midi)}</span>
                  <button className="btn sm" onClick={() => bus.learn(m.id, (trig: MidiTrigger) => upd(m.id, { midi: trig }))}>{t.macros.learn}</button>
                </div>
                <button className="btn sm danger" onClick={() => saveMacros(macros.filter(x => x.id !== m.id))}>{t.macros.delete}</button>
              </>
            )}
          </div>
        ))}
        <button className="btn sm" onClick={() => { const id = uid(); saveMacros([...macros, { id, name: `${tr('Macro', 'Macro')} ${macros.length + 1}`, steps: [] }]); setEditing(id); }}>+ {t.macros.new}</button>
      </Section>

      <Section title={t.midi.title}>
        <div style={{ fontSize: 12 }} className="muted">
          {bus.midi.status === 'unsupported' ? t.midi.unsupported : bus.midi.devices.length ? `${t.midi.devices}: ${bus.midi.devices.join(', ')}` : t.midi.none}
        </div>
        <div className="sect-title">{t.midi.actions}</div>
        {(['next', 'prev', 'black', 'logo', 'clear'] as const).map(a => (
          <div key={a} className="row" style={{ fontSize: 12 }}>
            <span style={{ width: 90 }}>{{ next: t.stage.next, prev: tr('Anterior', 'Anterior'), black: t.modes.black, logo: t.modes.logo, clear: t.modes.clear }[a]}</span>
            <span className="grow muted">{bus.learning === `direct:${a}` ? t.macros.learning : midiLabel(op.settings.midiActions?.[a])}</span>
            <button className="btn sm" onClick={() => bus.learn(`direct:${a}`, trig => op.saveSettings({ midiActions: { ...(op.settings.midiActions ?? {}), [a]: trig } }))}>{t.macros.learn}</button>
          </div>
        ))}
        <div className="sect-title">{tr('Câmera (Avivo Connect)', 'Cámara (Avivo Connect)')}</div>
        <NeedPtz2 />
        {CAM_ACTIONS.map(a => (
          <div key={a} className="row" style={{ fontSize: 12 }}>
            <span style={{ width: 110 }}>{camLabel(a)}</span>
            <span className="grow muted">{bus.learning === `cam:${a}` ? t.macros.learning : midiLabel(op.settings.midiActions?.[`cam.${a}`])}</span>
            <button className="btn sm" onClick={() => bus.learn(`cam:${a}`, trig => op.saveSettings({ midiActions: { ...(op.settings.midiActions ?? {}), [`cam.${a}`]: trig } }))}>{t.macros.learn}</button>
          </div>
        ))}
      </Section>

      <Section title={tr('OBS (cenas automáticas)', 'OBS (escenas automáticas)')}><ObsAutoSettings /></Section>
      <Section title={tr('Logo da tela (F8)', 'Logo de la pantalla (F8)')}><LogoBox /></Section>
      <Section title={tr('Banco de letras', 'Banco de letras')} open><BankBox /></Section>
      <Section title={tr('Cópia de segurança', 'Copia de seguridad')} open><BackupBox /></Section>
      <Section title={tr('Microfone (voz)', 'Micrófono (voz)')}>
        <MicSelect meter />
        <div className="dim" style={{ fontSize: 11 }}>{tr('Usado pela voz do painel da Bíblia. Se você trocar enquanto ouve, reinicia sozinho.', 'Lo usa la voz del panel de la Biblia. Si lo cambias mientras escucha, se reinicia solo.')}</div>
        <button className="btn sm" onClick={openSetup}>{tr('Configuração inicial…', 'Configuración inicial…')}</button>
      </Section>

      <Section title={t.settings.title}>
        <label className="row"><span className="grow">{t.settings.maxLines}</span>
          <input className="input" type="number" min={1} max={12} style={{ width: 70 }} value={op.settings.maxLines} onChange={e => op.saveSettings({ maxLines: Math.max(1, +e.target.value) })} /></label>
        <label className="row"><input type="checkbox" checked={op.settings.clickLive === true} onChange={e => op.saveSettings({ clickLive: e.target.checked })} /><span>{t.settings.clickToLive}</span></label>
        <label className="row"><input type="checkbox" checked={!!op.settings.uppercase} onChange={e => op.saveSettings({ uppercase: e.target.checked })} /><span>{t.settings.uppercase}</span></label>
        <label className="row"><span className="grow">{t.settings.font}</span>
          <select className="select" style={{ width: 160 }} value={op.settings.fontFamily} onChange={e => op.saveSettings({ fontFamily: e.target.value })}>
            {['Montserrat', 'Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Helvetica Neue'].map(f => <option key={f}>{f}</option>)}
          </select></label>
        <label className="row"><span className="grow">{tr('Idioma da plataforma', 'Idioma de la plataforma')}</span>
          <select className="select" style={{ width: 160 }} value={lang} onChange={async e => { const l = e.target.value as Lang; try { await op.saveSettings({ uiLang: l }); } catch { /* igual troca */ } setLang(l); }}>
            {LANGS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select></label>
        <div className="dim" style={{ fontSize: 11 }}>OBS: {location.origin}/obs · {location.origin}/obs?bg=green · {location.origin}/obs?layout=center</div>
      </Section>
      <div className="dim" style={{ fontSize: 11, textAlign: 'center', cursor: 'pointer' }} title={tr('Novidades e versão', 'Novedades y versión')} onClick={() => op.setModal('version')}>{versionLine()}</div>
    </div>
  );
}

/** Aviso si el plugin de OBS no trae PTZ avanzado (lee OBS aparte: no redibuja el panel entero). */
function NeedPtz2() {
  const obs = useObs();
  if (obs.caps.includes('ptz2')) return null;
  return <div className="dim" style={{ fontSize: 11 }}>{tr('Precisa do Avivo Connect com PTZ avançado.', 'Necesita Avivo Connect con PTZ avanzado.')}</div>;
}