import { useEffect, useMemo, useState } from 'react';
import { stripKw } from '../../shared/theme';
import { useLive } from '../ws';
import { t } from '../i18n';
import { APP_NAME } from '../../shared/brand';
import { resolveEntry } from '../resolve';
import type { Playlist, Song } from '../../shared/types';

const KEY = 'avivo.pin';

export function PinScreen({ onPin, wrong }: { onPin: (p: string) => void; wrong: boolean }) {
  const [v, setV] = useState('');
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="col" style={{ width: '100%', maxWidth: 340, alignItems: 'center', textAlign: 'center' }}>
        <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" style={{ width: 120 }} />
        <h2 style={{ margin: '8px 0 0' }}>{t.remote.pinTitle}</h2>
        <div className="muted">{t.remote.pinHelp}</div>
        <input className="input" inputMode="numeric" maxLength={4} value={v} autoFocus
          onChange={e => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && v.length === 4) onPin(v); }}
          style={{ height: 64, fontSize: 36, textAlign: 'center', letterSpacing: '.4em', marginTop: 12 }} />
        {wrong && <div style={{ color: 'var(--danger)' }}>{t.remote.wrongPin}</div>}
        <button className="btn primary" style={{ height: 52, width: '100%', fontSize: 16 }} disabled={v.length !== 4} onClick={() => onPin(v)}>{t.remote.enter}</button>
      </div>
    </div>
  );
}

/** Control remoto desde el celular (mismo Wi-Fi). */
export function Remote() {
  const [pin, setPin] = useState<string | null>(() => sessionStorage.getItem(KEY));
  const { state, send, connected, rejected } = useLive('remoto', pin);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [maxLines, setMaxLines] = useState(4);

  const pf = useMemo(() => (url: string, init: RequestInit = {}) =>
    fetch(url, { ...init, headers: { ...(init.headers ?? {}), 'x-avivo-pin': pin ?? '' } }), [pin]);

  useEffect(() => {
    if (!pin || !connected) return;
    const today = new Date().toISOString().slice(0, 10);
    pf('/api/playlists').then(r => r.json()).then((l: Playlist[]) => setPlaylist(l.find(p => p.date === today) ?? l[0] ?? null)).catch(() => {});
    pf('/api/songs').then(r => r.json()).then(setSongs).catch(() => {});
    pf('/api/settings').then(r => r.json()).then(s => setMaxLines(s.maxLines ?? 4)).catch(() => {});
  }, [pin, connected, pf]);

  useEffect(() => { if (rejected) { sessionStorage.removeItem(KEY); setPin(null); } }, [rejected]);

  if (!pin) return <PinScreen wrong={rejected} onPin={p => { sessionStorage.setItem(KEY, p); setPin(p); }} />;

  const item = state.item;
  const cur = item?.slides[state.index];
  const labels = item ? [...new Map(item.slides.map((s, i) => [s.label, i])).entries()] : [];
  const big: React.CSSProperties = { height: 92, fontSize: 22, borderRadius: 16 };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', gap: 12, padding: 'max(12px, env(safe-area-inset-top)) 12px 16px', maxWidth: 560, margin: '0 auto' }}>
      <div className="row">
        <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" style={{ height: 28 }} />
        <b className="grow">{APP_NAME}</b>
        <span style={{ width: 10, height: 10, borderRadius: 10, background: connected ? 'var(--green)' : 'var(--danger)' }} />
      </div>
      <div className="box" style={{ minHeight: 120 }}>
        <div className="row"><span className="sect-title grow">{item?.title ?? t.panes.nothingLive}</span>{item && <span className="dim">{state.index + 1}/{item.slides.length}</span>}</div>
        <div style={{ marginTop: 8, fontSize: 17, fontWeight: 600, whiteSpace: 'pre-line' }}>{stripKw(cur?.lines.join('\n') ?? '')}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 10 }}>
        <button className="btn" style={big} onClick={() => send({ t: 'prev' })}>◀</button>
        <button className="btn primary" style={big} onClick={() => send({ t: 'next' })}>▶</button>
      </div>
      {labels.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {labels.map(([label, i]) => <button key={label} className="btn" style={{ height: 40 }} onClick={() => send({ t: 'goto', index: i })}>{label}</button>)}
        </div>
      )}
      <div className="modes" style={{ marginTop: 0 }}>
        {(['black', 'clear', 'logo'] as const).map(m => (
          <button key={m} className={`btn ${state.mode === m ? 'on' : ''}`} style={{ height: 50 }} onClick={() => send({ t: 'mode', mode: state.mode === m ? 'normal' : m })}>{t.modes[m]}</button>
        ))}
        <button className="btn" style={{ height: 50 }} onClick={() => send({ t: 'mode', mode: 'normal' })}>{t.modes.normal}</button>
      </div>
      {playlist && (
        <div className="box">
          <div className="sect-title" style={{ marginBottom: 6 }}>{t.remote.playlist} · {playlist.name}</div>
          <ul className="list" style={{ padding: 0 }}>
            {playlist.items.map((e, i) => (
              <li key={e.id} className={`li ${item?.title === e.title ? 'live' : ''}`} style={{ padding: '12px 10px' }}
                onClick={async () => { const it = await resolveEntry(e, songs, maxLines, pf); if (it) send({ t: 'show', item: it }); }}>
                <span className="dim">{i + 1}</span><span className="t grow">{e.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
