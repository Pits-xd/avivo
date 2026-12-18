import { useEffect, useMemo, useRef, useState } from 'react';
import { SecNames, type SecApi } from '../SecNames';
import { attSet, attTotal, showDate, type AttCount } from '../../shared/attendance';
import { AttCounter } from '../AttCounter';
import { cardLogo, downloadPdf, downloadPng } from '../attCard';
import { tr } from '../i18n';

/**
 * Página de quien cuenta la asistencia (/contagem). Entra con su nombre y el código del día que le da el operador.
 * No ve nada más de Avivo. Cada cambio se guarda en el servidor; "Terminei" avisa al operador.
 */
const KEY = 'avivo.contagem';
type Step = 'join' | 'count' | 'done';

export function Contagem() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })();
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('c') ?? '';
  // Link por internet (avivo.igrejadonomedejesus.com/contagem?s=<sala>): habla con la sala en la nube, no con el PC.
  const room = /^[A-Za-z0-9_-]{22,64}$/.test(params.get('s') ?? '') ? params.get('s')! : '';
  const base = room ? `/att/v1/${room}` : '/contagem-api';
  const [name, setName] = useState<string>(saved.name ?? '');
  const [code, setCode] = useState<string>(fromUrl || saved.code || '');
  const [step, setStep] = useState<Step>('join');
  const [count, setCount] = useState<AttCount | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const [logo, setLogo] = useState(cardLogo(null));
  const timer = useRef(0);

  useEffect(() => {
    if (!room) fetch('/api/settings').then(r => r.json()).then(s => setLogo(cardLogo(s?.projLogo))).catch(() => {});
  }, []);

  const call = async (path: string, method: string, body: object) => {
    const r = await fetch(`${base}/${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, name, ...body }) });
    if (r.status === 403) throw new Error(tr('Código errado. Peça o código de hoje ao operador.', 'Código equivocado. Pide el código de hoy al operador.'));
    if (r.status === 429) throw new Error(tr('Muitas tentativas. Espere 1 minuto.', 'Demasiados intentos. Espera 1 minuto.'));
    if (r.status === 404 && room) throw new Error(tr('Este link já não vale. Peça o link de hoje ao operador.', 'Este link ya no sirve. Pide el link de hoy al operador.'));
    if (!r.ok) throw new Error(room ? tr('Sem conexão. Confira a internet do celular.', 'Sin conexión. Revisa el internet del celular.') : tr('Não deu para falar com o Avivo. Confira o Wi-Fi.', 'No se pudo hablar con Avivo. Revisa el Wi-Fi.'));
    return r.json();
  };

  // Lista de nombres de la Secretaría (solo por la red local; el servidor de Avivo habla con el portal).
  const secApi = useMemo<SecApi>(() => ({
    list: () => call('sec/list', 'POST', {}),
    marks: () => call('sec/marks', 'POST', {}),
    mark: (pessoa, sim) => call('sec/mark', 'POST', { pessoa, sim }),
    foto: id => `/contagem-api/sec/foto/${encodeURIComponent(id)}?c=${encodeURIComponent(code)}`,
  }), [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const join = async () => {
    setBusy(true); setErr('');
    try {
      const j = await call('join', 'POST', {});
      localStorage.setItem(KEY, JSON.stringify({ name, code }));
      setCount(j.count);
      setStep(j.count.done ? 'done' : 'count');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  // Solo se manda lo que tocó esta persona (no pisa el título ni las correcciones del operador).
  const touched = useRef(new Set<string>());
  const titleTouched = useRef(false);
  const seq = useRef(0);
  const body = (c: AttCount) => ({
    ...(titleTouched.current ? { title: c.title } : {}),
    groups: c.groups.filter(g => touched.current.has(g.id)).map(g => ({ id: g.id, n: g.n })),
  });
  /** Respuesta del servidor: se adopta si no hay cambios nuevos esperando (grupos nuevos, nombres, correcciones). */
  const adopt = (n: number, c: AttCount) => {
    if (n !== seq.current || timer.current) return;
    touched.current.clear(); titleTouched.current = false;
    setCount(prev => (prev && prev.done && !c.done ? { ...c, done: true } : c));
  };
  // Guarda medio segundo después del último toque (no un pedido por cada +).
  const push = (c: AttCount) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      const n = ++seq.current;
      call('count', 'PUT', body(c))
        .then(j => { setSavedAt(Date.now()); setErr(''); adopt(n, j.count); })
        .catch(e => setErr((e as Error).message));
    }, 500);
  };
  const set = (c: AttCount) => { setCount(c); push(c); };
  // Cada 15 s, sin cambios pendientes: se pone al día con el servidor.
  useEffect(() => {
    if (step === 'join') return;
    const t = setInterval(() => {
      if (timer.current || touched.current.size || titleTouched.current) return;
      const n = ++seq.current;
      call('state', 'POST', {}).then(j => adopt(n, j.count)).catch(() => {});
    }, 15_000);
    return () => clearInterval(t);
  });

  const finish = async () => {
    if (!count) return;
    setBusy(true); setErr('');
    clearTimeout(timer.current); timer.current = 0;
    try {
      await call('count', 'PUT', body(count));
      touched.current.clear(); titleTouched.current = false;
      const j = await call('done', 'POST', {});
      setCount(j.count);
      setStep('done');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className="cont">
      <header><b>{tr('Contagem', 'Conteo')}</b>{count && <span>{showDate(count.date)}</span>}{step !== 'join' && name && <span style={{ marginLeft: 'auto' }}>{name}</span>}</header>
      <main>
        {step === 'join' && (
          <form onSubmit={e => { e.preventDefault(); void join(); }}>
            <label htmlFor="cn">{tr('Seu nome', 'Tu nombre')}</label>
            <input id="cn" className="field" value={name} onChange={e => setName(e.target.value)} autoComplete="name" required />
            <label htmlFor="cc">{tr('Código de hoje (o operador te passa)', 'Código de hoy (te lo da el operador)')}</label>
            <input id="cc" className="field code" value={code} inputMode="numeric" maxLength={4} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} required />
            <button className="primary" disabled={busy || !name.trim() || code.length !== 4}>{tr('Começar a contar', 'Empezar a contar')}</button>
            {err && <div className="err">{err}</div>}
          </form>
        )}

        {step !== 'join' && count && (
          <>
            {step === 'done' && <div className="ok">{tr('Pronto! O operador já recebeu a contagem. Ainda dá para corrigir.', '¡Listo! El operador ya recibió el conteo. Todavía se puede corregir.')}</div>}
            <label htmlFor="ct">{tr('Título (sai na imagem e no telão)', 'Título (sale en la imagen y en la pantalla)')}</label>
            <input id="ct" className="field" value={count.title} placeholder={tr('Culto dominical', 'Culto dominical')} maxLength={80}
              onChange={e => { titleTouched.current = true; set({ ...count, title: e.target.value }); }} />
            <div style={{ marginTop: 14 }}>
              <AttCounter big count={count} onSet={(id, n) => { touched.current.add(id); set(attSet(count, id, n)); }} />
            </div>
            {!room && <SecNames big api={secApi} onChange={n => setCount(c => (c && (c.named ?? 0) !== n ? { ...c, named: n } : c))} />}
            {savedAt > 0 &&<div className="saved">{tr('Salvo', 'Guardado')} {new Date(savedAt).toLocaleTimeString().slice(0, 5)}</div>}
            {err && <div className="err">{err}</div>}
            {step === 'done' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button className="second" onClick={() => void downloadPng(count, logo)}>{tr('Baixar imagem', 'Bajar imagen')}</button>
                <button className="second" onClick={() => void downloadPdf(count, logo)}>{tr('Baixar PDF', 'Bajar PDF')}</button>
              </div>
            )}
          </>
        )}
      </main>
      {step === 'count' && count && (
        <div className="bar"><div className="in">
          <button className="primary" disabled={busy || attTotal(count) === 0} onClick={() => void finish()}>{tr('Terminei', 'Terminé')} · {attTotal(count)}</button>
        </div></div>
      )}
    </div>
  );
}
