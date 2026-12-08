import { askText } from './dialogs';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { pinFetch } from '../api';
import { useEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { api } from '../api';
import { t, tr } from '../i18n';
import { findGenerator } from '../backgrounds/generators';
import '../backgrounds/generators.css';
import { acquireAudioDemand, getAudioLevel } from '../backgrounds/audioLevel';
import type { Background as Bg } from '../../shared/types';
import { EstudioFondos } from './lazy';
import { EstudioButton, GenParams } from './GenPicker';

type Media = { name: string; url: string; type: 'image' | 'video' };
interface Preset { name: string; bg: Bg }

const thumb: React.CSSProperties = { position: 'relative', aspectRatio: '16/9', borderRadius: 8, overflow: 'hidden', cursor: 'pointer', border: '2px solid var(--line)', background: '#000' };

/** Medidor del nivel de audio. Mientras se ve, esta ventana mide (si suena audio aquí) y recibe el nivel de las demás. */
export function LevelMeter() {
  const [lv, setLv] = useState(0);
  useEffect(() => {
    const release = acquireAudioDemand();
    const i = window.setInterval(() => setLv(getAudioLevel()), 80);
    return () => { window.clearInterval(i); release(); };
  }, []);
  return <div className="gen-meter" title={tr('Nível do som do programa', 'Nivel del sonido del programa')}><i style={{ width: `${Math.round(lv * 100)}%` }} /></div>;
}

export function MediaPanel() {
  const op = useOp();
  const live = op.live.state.background;
  const [files, setFiles] = useState<Media[]>([]);
  const [busy, setBusy] = useState('');
  const [est, setEst] = useState(false);
  const liveItem = op.live.state.item;
  const liveSong = liveItem?.kind === 'song' ? op.songs.find(x => x.id === liveItem.refId) : undefined;
  const upRef = useRef<HTMLInputElement>(null);
  const hbacRef = useRef<HTMLInputElement>(null);
  const presets: Preset[] = op.settings.bgPresets ?? [];

  const reload = () => api.media().then(l => setFiles(l.filter(f => f.type !== 'audio') as Media[]));
  useEffect(() => { reload(); }, []);

  const setBg = (bg: Bg) => op.live.send({ t: 'background', bg });
  const isLive = (bg: Bg) => live.type === bg.type && live.value === bg.value;

  async function upload(list: File[]) {
    setBusy(`${tr('Enviando', 'Subiendo')} ${list.length}…`);
    for (const f of list) await api.upload(f).catch(() => {});
    setBusy(''); reload();
  }
  async function importHbac(f?: File) {
    setBusy(tr('Importando fundos do Holyrics… (pode demorar)', 'Importando fondos de Holyrics… (puede tardar)'));
    try {
      let r: { images: number; videos: number; audios?: number; skipped?: number };
      if (window.avivo && !f) {
        const path = await window.avivo.pickHbac();
        if (!path) { setBusy(''); return; }
        r = await pinFetch('/api/import/hbac', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path }) }).then(x => x.json());
      } else r = await api.importHbac(f!);
      op.toastMsg(t.media.hbacDone(r.images, r.videos));
    } catch (e: any) { op.toastMsg(String(e.message ?? e)); }
    setBusy(''); reload();
  }
  /** Guarda el fondo animado que está al aire como preset. */
  async function savePreset() {
    if (live.type !== 'generated') return;
    const name = await askText(tr('Nome do preset', 'Nombre del preset'), findGenerator(live.value).name);
    if (!name) return;
    op.saveSettings({ bgPresets: [...presets, { name, bg: live }] });
  }
  return (
    <>
      <div className="pane-head" style={{ flexWrap: 'wrap' }}>
        <button className="btn sm primary" onClick={() => upRef.current?.click()}>+ {t.media.upload}</button>
        {import.meta.env.MODE !== 'web' && <button className="btn sm" onClick={() => (window.avivo ? importHbac() : hbacRef.current?.click())}>{t.media.hbac}</button>}
        <input ref={upRef} type="file" multiple hidden accept="image/*,video/*" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) upload(f); }} />
        <input ref={hbacRef} type="file" hidden accept=".hbac" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importHbac(f); }} />
        {busy && <div className="muted" style={{ width: '100%', fontSize: 12 }}>{busy}</div>}
      </div>
      <div className="pane-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row">
          <button className={`btn sm ${live.type === 'none' ? 'on' : ''}`} onClick={() => setBg({ type: 'none', value: '' })}>{t.media.none}</button>
          <label className="btn sm" style={{ position: 'relative' }}>{t.media.color}
            <input type="color" defaultValue="#00529c" style={{ position: 'absolute', opacity: 0, inset: 0 }} onChange={e => setBg({ type: 'color', value: e.target.value })} />
          </label>
        </div>

        <EstudioButton onClick={() => setEst(true)} />
        {est && <EstudioFondos value={live} applyLabel={tr('Pôr no ar', 'Poner al aire')} onApply={setBg} onClose={() => setEst(false)} remember={liveSong ? { label: tr('Pôr no ar e lembrar nesta música', 'Poner al aire y recordar en esta canción'), run: async bg => { setBg(bg); await api.saveSong({ ...liveSong, bg }); op.reloadSongs(); op.toastMsg(tr(`Fundo salvo para "${liveSong.title}"`, `Fondo guardado para "${liveSong.title}"`)); } } : undefined} />}
        {live.type === 'generated' && (
          <div className="box col">
            <div className="row"><b className="grow">{tr('No ar', 'Al aire')}: {findGenerator(live.value).name}</b><button className="btn sm" onClick={savePreset}>{t.media.savePreset}</button></div>
            <GenParams value={live} onChange={setBg} />
          </div>
        )}
        {presets.length > 0 && (
          <>
            <div className="sect-title">{t.media.presets}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {presets.map((p, i) => <button key={i} className={`btn sm ${isLive(p.bg) ? 'on' : ''}`} onClick={() => setBg(p.bg)}>{p.name}</button>)}
            </div>
          </>
        )}

        <div className="sect-title">{t.media.files} ({files.length})</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {files.map(f => {
            const bg: Bg = { type: f.type, value: f.url };
            return (
              <div key={f.name} title={`${f.name}\n${tr('Clique: usar de fundo · Duplo clique: projetar sozinha', 'Clic: usar de fondo · Doble clic: proyectar sola')}`} style={{ ...thumb, borderColor: isLive(bg) ? 'var(--live)' : 'var(--line)' }}
                onClick={() => setBg(bg)}
                onDoubleClick={() => op.goLive({ kind: f.type, title: f.name, slides: [{ label: f.name, lines: [] }], mediaUrl: f.url, refId: f.url })}
                onContextMenu={e => openMenu(e, [
                  { title: f.name },
                  { label: tr('Usar de fundo', 'Usar de fondo'), kbd: tr('Clique', 'Clic'), run: () => setBg(bg) },
                  { label: tr('Projetar sozinha', 'Proyectar sola'), kbd: tr('Duplo clique', 'Doble clic'), run: () => op.goLive({ kind: f.type, title: f.name, slides: [{ label: f.name, lines: [] }], mediaUrl: f.url, refId: f.url }) },
                  { label: t.songs.addToPlaylist, run: () => op.addToPlaylist({ kind: f.type, title: f.name, data: { url: f.url } }) },
                  ...moreItems(op),
                ])}>
                {f.type === 'video'
                  ? <video src={`${f.url}#t=1`} muted preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <img src={f.url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                {f.type === 'video' && <span className="badge video" style={{ position: 'absolute', top: 4, right: 4 }}>{tr('vídeo', 'video')}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
