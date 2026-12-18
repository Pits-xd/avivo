import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ATT_REF, attSet, attSlide, attTotal, localDate, newCount, showDate, type AttCount, type AttGroup } from '../../shared/attendance';
import { pinFetch } from '../api';
import { AttCounter } from '../AttCounter';
import { cardLogo, downloadPdf, downloadPng } from '../attCard';
import { tr } from '../i18n';
import { useOp } from './ctx';
import { SecNames, firstName, type SecApi } from '../SecNames';
import type { SecInfo, SecPessoa } from '../../shared/secretaria';

/** Lo que se guarda del registro de hoy: grupos, título y quién dirige / predica. */
const countBody = (c: AttCount) => ({ title: c.title, lead: c.lead ?? '', preach: c.preach ?? '', groups: c.groups.map(g => ({ id: g.id, n: g.n })) });

interface AttStatus { code: string; url: string; net?: 'internet' | 'wifi'; qr: string; groups: AttGroup[]; today: AttCount | null; history: AttCount[] }

const call = async <T = AttStatus>(path: string, method = 'GET', body?: unknown): Promise<T> => {
  const r = await pinFetch(`/api/${path}`, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { method });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
  return r.json();
};

/**
 * Ferramentas → Assistência: link + código para quien cuenta, el avance en vivo, la misma cuenta para el operador
 * (si no hay quien cuente), editar grupos, mostrar en el telão, imagen/PDF e historial.
 */
export function AssistenciaPanel() {
  const op = useOp();
  const [s, setS] = useState<AttStatus | null>(null);
  const [count, setCount] = useState<AttCount | null>(null);
  const [tab, setTab] = useState<'hoje' | 'grupos' | 'historico' | 'secretaria'>('hoje');
  const [err, setErr] = useState('');
  const dirty = useRef(false);
  const timer = useRef(0);
  const logo = cardLogo(op.settings.projLogo as string | undefined);

  const apply = useCallback((st: AttStatus, force = false) => {
    setS(st);
    if (force || !dirty.current) setCount(st.today ?? newCount(localDate(), st.groups));
  }, []);
  const reload = useCallback(() => call('att').then(st => apply(st)).catch(e => setErr(String(e.message ?? e))), [apply]);

  useEffect(() => { void reload(); }, [reload]);
  // Avance de quien cuenta (aviso por WebSocket desde el servidor).
  useEffect(() => {
    const on = () => { void reload(); };
    window.addEventListener('avivo-att', on);
    return () => window.removeEventListener('avivo-att', on);
  }, [reload]);

  // El operador también cuenta: guarda medio segundo después del último cambio.
  // Solo la respuesta del último guardado, sin cambios nuevos esperando, reemplaza lo que hay en pantalla
  // (si no, una respuesta vieja borraba lo que el operador siguió escribiendo).
  const seq = useRef(0);
  const last = useRef<AttCount | null>(null);
  const set = (c: AttCount) => {
    setCount(c);
    last.current = c;
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      const n = ++seq.current;
      call('att/count', 'PUT', countBody(c))
        .then(st => { if (n !== seq.current || timer.current) { setS(st); return; } dirty.current = false; apply(st); setErr(''); })
        .catch(e => { if (n === seq.current && !timer.current) dirty.current = false; setErr(String(e.message ?? e)); });
    }, 500);
  };
  // Al cerrar la ventana con un cambio sin guardar, se guarda ya.
  useEffect(() => () => {
    if (!timer.current || !last.current) return;
    clearTimeout(timer.current);
    const c = last.current;
    void call('att/count', 'PUT', countBody(c)).catch(() => {});
  }, []);

  const show = () => {
    if (!count) return;
    op.goLive({ kind: 'text', refId: ATT_REF, title: tr('Assistência', 'Asistencia'), slides: [{ label: tr('Assistência', 'Asistencia'), lines: attSlide(count) }] });
  };

  // Secretaría del portal: sin clave, nada cambia.
  const [sec, setSec] = useState<SecInfo | null>(null);
  const [secGen, setSecGen] = useState(0);
  useEffect(() => { call<SecInfo>('sec').then(setSec).catch(() => {}); }, []);
  const secApi = useMemo<SecApi>(() => ({
    list: () => call('sec/list'),
    marks: () => call('sec/marks'),
    mark: (pessoa, sim) => call('sec/mark', 'POST', { pessoa, sim }),
    foto: id => `/api/sec/foto/${encodeURIComponent(id)}`,
  }), []);
  // Bienvenida en el telão (opcional, solo cuando el operador la toca). Solo el primer nombre: nunca contacto.
  const welcomeOn = (op.settings as { secWelcome?: boolean }).secWelcome !== false;
  const welcome = welcomeOn ? {
    one: (p: SecPessoa) => op.goLive({ kind: 'text', title: tr('Boas-vindas', 'Bienvenida'),
      slides: [{ label: firstName(p.nome), lines: [tr(`Bem-vindo(a), ${firstName(p.nome)}!`, `¡Bienvenido(a), ${firstName(p.nome)}!`)] }] }),
    all: (list: SecPessoa[]) => op.goLive({ kind: 'text', title: tr('Boas-vindas', 'Bienvenida'),
      slides: [{ label: tr('Visitantes', 'Visitantes'), lines: [tr('Sejam bem-vindos!', '¡Bienvenidos!'), list.map(p => firstName(p.nome)).join(' · ')] }] }),
  } : undefined;

  if (!s || !count) return <div className="body">{err || tr('Carregando…', 'Cargando…')}</div>;
  const who = s.today?.by;

  return (
    <div className="body att-panel" style={{ display: 'grid', gridTemplateColumns: '230px 1fr', gap: 16, alignItems: 'start' }}>
      <aside style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="dim" style={{ fontSize: 12 }}>{s.net === 'internet'
          ? tr('Quem conta abre no celular (qualquer internet):', 'Quien cuenta lo abre en el celular (cualquier internet):')
          : tr('Quem conta abre no celular (mesmo Wi-Fi; sem internet agora):', 'Quien cuenta lo abre en el celular (mismo Wi-Fi; sin internet ahora):')}</div>
        <img src={s.qr} alt={tr('QR da contagem', 'QR del conteo')} style={{ width: 180, height: 180, background: '#fff', borderRadius: 6 }} />
        <div style={{ fontSize: 12, wordBreak: 'break-all' }}>{s.url}</div>
        <div>{tr('Código de hoje', 'Código de hoy')}: <b style={{ fontSize: 22, letterSpacing: '.15em' }}>{s.code}</b></div>
        <div className="dim" style={{ fontSize: 12 }}>
          {s.today?.done
            ? `✓ ${who || tr('Operador', 'Operador')} ${tr('terminou', 'terminó')} · ${attTotal(s.today)}`
            : who ? `● ${who} ${tr('está contando', 'está contando')} · ${attTotal(s.today!)}` : tr('Ninguém contando ainda.', 'Nadie contando todavía.')}
        </div>
      </aside>

      <section style={{ minWidth: 0 }}>
        <div className="tabs" style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
          {([['hoje', tr('Hoje', 'Hoy')], ['grupos', tr('Grupos', 'Grupos')], ['historico', tr('Histórico', 'Historial')], ['secretaria', tr('Secretaria', 'Secretaría')]] as const).map(([k, l]) => (
            <button key={k} className={`btn xs${tab === k ? '' : ' ghost'}`} onClick={() => setTab(k)}>{l}</button>
          ))}
          <span className="dim" style={{ marginLeft: 'auto', fontSize: 12, alignSelf: 'center' }}>{showDate(count.date)}</span>
        </div>

        {tab === 'hoje' && (
          <>
            <label className="dim" style={{ fontSize: 12 }}>{tr('Título (imagem e telão)', 'Título (imagen y pantalla)')}</label>
            <input className="input" style={{ width: '100%', marginBottom: 8 }} value={count.title} maxLength={80} placeholder={tr('Culto dominical', 'Culto dominical')}
              onChange={e => set({ ...count, title: e.target.value })} />
            {sec?.connected && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input className="input" style={{ flex: 1 }} value={count.lead ?? ''} maxLength={80} placeholder={tr('Quem dirige', 'Quién dirige')} aria-label={tr('Quem dirige', 'Quién dirige')}
                  onChange={e => set({ ...count, lead: e.target.value })} />
                <input className="input" style={{ flex: 1 }} value={count.preach ?? ''} maxLength={80} placeholder={tr('Quem prega', 'Quién predica')} aria-label={tr('Quem prega', 'Quién predica')}
                  onChange={e => set({ ...count, preach: e.target.value })} />
              </div>
            )}
            <AttCounter count={count} onSet={(id, n) => set(attSet(count, id, n))} />
            <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn" onClick={show} disabled={attTotal(count) === 0}>{tr('Mostrar no telão', 'Mostrar en la pantalla')}</button>
              <button className="btn ghost" onClick={() => void downloadPng(count, logo)}>{tr('Baixar imagem', 'Bajar imagen')}</button>
              <button className="btn ghost" onClick={() => void downloadPdf(count, logo)}>{tr('Baixar PDF', 'Bajar PDF')}</button>
            </div>
            {sec?.connected && <SecNames key={secGen} api={secApi} welcome={welcome}
              onChange={n => { if ((count.named ?? 0) !== n) setCount(c => (c ? { ...c, named: n } : c)); }}
              onPickCulto={() => {
                const tipo = window.prompt(tr('Nome do culto de hoje na Secretaria:', 'Nombre del culto de hoy en la Secretaría:'), count.title.trim() || sec.culto?.tipo || 'Culto');
                if (!tipo?.trim()) return;
                call<{ culto: SecInfo['culto'] }>('sec/culto', 'POST', { tipo: tipo.trim() })
                  .then(r => { setSec(x => (x ? { ...x, culto: r.culto } : x)); setSecGen(g => g + 1); })
                  .catch(e => setErr(String(e.message ?? e)));
              }} />}
          </>
        )}

        {tab === 'secretaria' && <SecSettings info={sec} onInfo={setSec} welcomeOn={welcomeOn} onWelcome={v => void op.saveSettings({ secWelcome: v } as never)} />}

        {tab === 'grupos' && <GroupsEditor groups={s.groups} onSave={g => call('att/groups', 'PUT', { groups: g }).then(st => apply(st, true)).catch(e => setErr(String(e.message ?? e)))} />}

        {tab === 'historico' && <History list={s.history} onDelete={d => call(`att/count/${d}`, 'DELETE').then(st => apply(st, true)).catch(e => setErr(String(e.message ?? e)))} logo={logo} />}
        {err && <div style={{ color: 'var(--danger, #d33)', fontSize: 12, marginTop: 8 }}>{err}</div>}
      </section>
    </div>
  );
}

/**
 * Secretaria da igreja: pegar la clave del portal (Secretaria › Agenda › Conectar Avivo). Queda solo en este PC;
 * Avivo la prueba con el portal antes de guardarla y muestra la congregación. Desconectar la borra.
 */
function SecSettings({ info, onInfo, welcomeOn, onWelcome }: { info: SecInfo | null; onInfo: (i: SecInfo) => void; welcomeOn: boolean; onWelcome: (v: boolean) => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const test = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await pinFetch('/api/sec', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: key.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(j.error ?? r.statusText); if (j.info) onInfo(j.info); return; }
      onInfo(j); setKey('');
      setMsg(`✓ ${tr('Conectado', 'Conectado')}: ${j.cong?.nome ?? ''}`);
    } catch (e) { setMsg(String((e as Error).message ?? e)); } finally { setBusy(false); }
  };
  const off = async () => { const r = await pinFetch('/api/sec', { method: 'DELETE' }); if (r.ok) { onInfo(await r.json()); setMsg(''); } };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
      <div className="dim" style={{ fontSize: 12 }}>{tr(
        'Liga a contagem com a Secretaria do portal: lista de nomes para marcar presença e os totais vão sozinhos. A chave fica só neste computador. Gere a chave em Secretaria › Agenda › Conectar Avivo.',
        'Une el conteo con la Secretaría del portal: lista de nombres para marcar presencia y los totales van solos. La clave queda solo en este computador. Genera la clave en Secretaría › Agenda › Conectar Avivo.')}</div>
      <div>{info?.connected
        ? <><b>✓ {info.cong?.nome || tr('Conectado', 'Conectado')}</b>{info.culto && <span className="dim"> · {tr('culto de hoje', 'culto de hoy')}: {info.culto.tipo}</span>}</>
        : <span className="dim">{tr('Não conectado (a contagem funciona igual).', 'No conectado (el conteo funciona igual).')}</span>}</div>
      {info?.error && <div style={{ color: 'var(--danger, #d33)', fontSize: 12 }}>{info.error}</div>}
      <div style={{ display: 'flex', gap: 6 }}>
        <input className="input" style={{ flex: 1 }} type="password" autoComplete="off" spellCheck={false} value={key} placeholder="avv_…"
          aria-label={tr('Chave da Secretaria', 'Clave de la Secretaría')} onChange={e => setKey(e.target.value)} />
        <button className="btn" disabled={busy || !key.trim()} onClick={() => void test()}>{busy ? tr('Testando…', 'Probando…') : tr('Testar e salvar', 'Probar y guardar')}</button>
      </div>
      {info?.connected && <button className="btn ghost xs" style={{ alignSelf: 'start' }} onClick={() => void off()}>{tr('Desconectar', 'Desconectar')}</button>}
      {msg && <div style={{ fontSize: 12 }}>{msg}</div>}
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
        <input type="checkbox" checked={welcomeOn} onChange={e => onWelcome(e.target.checked)} />
        {tr('Botão de boas-vindas no telão para visitantes novos (só o primeiro nome)', 'Botón de bienvenida en la pantalla para visitantes nuevos (solo el primer nombre)')}
      </label>
    </div>
  );
}

function GroupsEditor({ groups, onSave }: { groups: AttGroup[]; onSave: (g: AttGroup[]) => void }) {
  const [list, setList] = useState(groups);
  useEffect(() => setList(groups), [groups]);
  const upd = (i: number, name: string) => setList(l => l.map((g, j) => (j === i ? { ...g, name } : g)));
  const move = (i: number, d: number) => setList(l => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {list.map((g, i) => (
        <div key={g.id} style={{ display: 'flex', gap: 4 }}>
          <input className="input" style={{ flex: 1 }} value={g.name} maxLength={60} onChange={e => upd(i, e.target.value)} />
          <button className="btn ghost xs" title={tr('Subir', 'Subir')} onClick={() => move(i, -1)}>▲</button>
          <button className="btn ghost xs" title={tr('Descer', 'Bajar')} onClick={() => move(i, 1)}>▼</button>
          <button className="btn ghost xs" title={tr('Tirar', 'Quitar')} disabled={list.length <= 1} onClick={() => setList(l => l.filter((_, j) => j !== i))}>✗</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <button className="btn ghost xs" onClick={() => setList(l => [...l, { id: `g${Date.now().toString(36)}`, name: tr('Novo grupo', 'Grupo nuevo') }])}>+ {tr('Grupo', 'Grupo')}</button>
        <button className="btn xs" style={{ marginLeft: 'auto' }} disabled={list.some(g => !g.name.trim())} onClick={() => onSave(list.map(g => ({ ...g, name: g.name.trim() })))}>{tr('Salvar grupos', 'Guardar grupos')}</button>
      </div>
    </div>
  );
}

function History({ list, onDelete, logo }: { list: AttCount[]; onDelete: (date: string) => void; logo: string }) {
  if (!list.length) return <div className="dim">{tr('Nenhuma contagem salva.', 'Ningún conteo guardado.')}</div>;
  const last = [...list].slice(0, 12).reverse();
  const max = Math.max(1, ...last.map(attTotal));
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 90, marginBottom: 10 }} aria-label={tr('Últimas contagens', 'Últimos conteos')}>
        {last.map(c => (
          <div key={c.date} title={`${showDate(c.date)}: ${attTotal(c)}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, fontSize: 10 }}>
            <span>{attTotal(c)}</span>
            <div style={{ width: '100%', height: `${(attTotal(c) / max) * 64}px`, minHeight: 2, background: 'var(--accent, #2f6fb0)', borderRadius: 2 }} />
            <span className="dim">{c.date.slice(8)}/{c.date.slice(5, 7)}</span>
          </div>
        ))}
      </div>
      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
        <tbody>
          {list.map(c => (
            <tr key={c.date} style={{ borderTop: '1px solid var(--line, rgba(127,127,127,.2))' }}>
              <td style={{ padding: '3px 4px' }}>{showDate(c.date)}</td>
              <td>{c.title}</td>
              <td className="dim">{c.by}</td>
              <td style={{ textAlign: 'right', fontWeight: 700 }}>{attTotal(c)}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <button className="btn ghost xs" title={tr('Baixar imagem', 'Bajar imagen')} onClick={() => void downloadPng(c, logo)}>PNG</button>
                <button className="btn ghost xs" title={tr('Baixar PDF', 'Bajar PDF')} onClick={() => void downloadPdf(c, logo)}>PDF</button>
                <button className="btn ghost xs" title={tr('Apagar', 'Borrar')} onClick={() => { if (confirm(tr('Apagar esta contagem?', '¿Borrar este conteo?'))) onDelete(c.date); }}>✗</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
