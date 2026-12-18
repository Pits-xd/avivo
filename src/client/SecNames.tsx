import { useEffect, useMemo, useRef, useState } from 'react';
import { initials, orderPessoas, type SecMarks, type SecPessoa } from '../shared/secretaria';
import { tr } from './i18n';
import './att.css';

/** Cómo habla la lista con Avivo: el operador por /api/sec, el celular por /contagem-api/sec (con el código). */
export interface SecApi {
  list(): Promise<{ off?: true; culto: { tipo: string }; people: SecPessoa[]; marks: SecMarks }>;
  marks(): Promise<{ marks: SecMarks }>;
  mark(pessoa: string, sim: boolean): Promise<{ marks: SecMarks & { ja?: boolean } }>;
  foto(id: string): string;
}

/**
 * Lista de nombres de la Secretaría debajo de los grupos: tocar un nombre lo marca en el culto de hoy (y suma al
 * total). Los visitantes que llenaron hoy la tarjeta (NOVO) van primero. Cada 4 s se ven las marcas de los porteros.
 * Sin clave configurada no muestra nada. `welcome` (solo el operador) proyecta la bienvenida de un visitante nuevo.
 */
export function SecNames({ api, big, welcome, onChange, onPickCulto }: {
  api: SecApi; big?: boolean;
  /** Solo el operador: cambiar el culto del día en la Secretaría (lo busca o lo crea con el título). */
  onPickCulto?: () => void;
  welcome?: { one: (p: SecPessoa) => void; all: (list: SecPessoa[]) => void };
  /** Avisa cuando cambian las marcas (para refrescar el total). */
  onChange?: (n: number) => void;
}) {
  const [people, setPeople] = useState<SecPessoa[] | null>(null);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [tipo, setTipo] = useState('');
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [off, setOff] = useState(false);
  const [noFoto, setNoFoto] = useState<Set<string>>(new Set());
  const pending = useRef(new Map<string, boolean>());
  const changeRef = useRef(onChange); changeRef.current = onChange;

  /** Marcas del servidor, sin pisar los toques que todavía están en camino. */
  const take = (m: SecMarks) => {
    const s = new Set(m.nomes);
    for (const [id, on] of pending.current) { if (on) s.add(id); else s.delete(id); }
    setMarked(s);
    changeRef.current?.(m.nomes.length);
  };

  useEffect(() => {
    let alive = true;
    api.list().then(r => {
      if (!alive) return;
      if (r.off) { setOff(true); return; }
      setPeople(r.people); setTipo(r.culto.tipo); take(r.marks); setErr('');
    }).catch(e => { if (alive) setErr(String((e as Error).message ?? e)); });
    const t = setInterval(() => {
      if (pending.current.size) return;
      api.marks().then(r => { if (alive) { take(r.marks); setErr(''); } }).catch(() => { /* sin internet: se reintenta */ });
    }, 4000);
    return () => { alive = false; clearInterval(t); };
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => (people ? orderPessoas(people, q) : []), [people, q]);
  const novos = useMemo(() => (people ?? []).filter(p => p.novo), [people]);

  if (off) return null;
  if (!people) return err ? <div className="sec-err">{tr('Lista da Secretaria', 'Lista de la Secretaría')}: {err}</div> : null;

  const toggle = (p: SecPessoa) => {
    const on = !marked.has(p.id);
    pending.current.set(p.id, on);
    setMarked(s => { const n = new Set(s); if (on) n.add(p.id); else n.delete(p.id); return n; });
    api.mark(p.id, on)
      .then(r => { pending.current.delete(p.id); take(r.marks); setErr(''); })
      .catch(e => {
        pending.current.delete(p.id);
        setMarked(s => { const n = new Set(s); if (on) n.delete(p.id); else n.add(p.id); return n; });
        setErr(String((e as Error).message ?? e));
      });
  };

  return (
    <div className={`sec-names${big ? ' big' : ''}`}>
      <div className="sec-head">
        <b>{tr('Lista da Secretaria', 'Lista de la Secretaría')}</b>
        <span className="dim">{tipo} · {marked.size} {tr('marcados', 'marcados')}</span>
        {onPickCulto && <button type="button" className="sec-wel" title={tr('Usar o título como culto de hoje na Secretaria', 'Usar el título como culto de hoy en la Secretaría')} onClick={onPickCulto}>{tr('Trocar culto', 'Cambiar culto')}</button>}
        {welcome && novos.length > 1 && (
          <button type="button" className="sec-wel" onClick={() => welcome.all(novos)}>{tr('Boas-vindas a todos os novos', 'Bienvenida a todos los nuevos')}</button>
        )}
      </div>
      <input className="sec-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={tr('Buscar nome', 'Buscar nombre')} aria-label={tr('Buscar nome', 'Buscar nombre')} />
      {err && <div className="sec-err">{err}</div>}
      <div className="sec-list" role="list">
        {shown.map(p => {
          const on = marked.has(p.id);
          return (
            <div key={p.id} role="listitem" className={`sec-row${on ? ' on' : ''}`}>
              <button type="button" className="sec-pick" aria-pressed={on} onClick={() => toggle(p)}>
                {p.foto && !noFoto.has(p.id)
                  ? <img className="sec-av" src={api.foto(p.id)} alt="" loading="lazy" onError={() => setNoFoto(s => new Set(s).add(p.id))} />
                  : <span className="sec-av">{initials(p.nome)}</span>}
                <span className="sec-nome">{p.nome}</span>
                {p.novo && <span className="sec-novo">NOVO</span>}
                <span className="sec-tick" aria-hidden>{on ? '✓' : ''}</span>
              </button>
              {welcome && p.novo && (
                <button type="button" className="sec-wel" title={tr('Projetar boas-vindas no telão', 'Proyectar bienvenida en la pantalla')} onClick={() => welcome.one(p)}>
                  {tr('Boas-vindas', 'Bienvenida')}
                </button>
              )}
            </div>
          );
        })}
        {!shown.length && <div className="dim" style={{ padding: 8 }}>{q ? tr('Ninguém com esse nome.', 'Nadie con ese nombre.') : tr('A lista está vazia.', 'La lista está vacía.')}</div>}
      </div>
    </div>
  );
}

/** Primer nombre para la bienvenida (nada de apellidos, teléfono ni dirección). */
export const firstName = (nome: string) => nome.trim().split(/\s+/)[0] ?? '';
