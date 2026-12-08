import { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import './dialogs.css';

/**
 * Ventanas de Avivo para confirmar y para escribir un texto (en vez de las del navegador: en la app de escritorio
 * prompt() no aparece y confirm() sale con el estilo de Windows).
 */
type Req =
  | { kind: 'confirm'; message: string; ok: string; danger: boolean; resolve: (v: boolean) => void }
  | { kind: 'text'; message: string; value: string; ok: string; resolve: (v: string | null) => void }
  | { kind: 'choice'; message: string; options: Choice[]; resolve: (v: string | null) => void };

/** Una opción con nombre. La primera es la que toma Enter (que sea la segura); `danger` la pinta en rojo. */
export interface Choice { id: string; label: string; danger?: boolean }

let push: ((r: Req) => void) | null = null;

/** ¿Seguro? → true/false. `danger` pinta el botón en rojo (borrar, vaciar…). */
export function askConfirm(message: string, opts: { ok?: string; danger?: boolean } = {}): Promise<boolean> {
  const danger = opts.danger ?? /apagar|borrar|remover|eliminar|esvaziar|vaciar|descartar|fechar|cerrar/i.test(message);
  return new Promise(resolve => {
    if (!push) { resolve(window.confirm(message)); return; }
    push({ kind: 'confirm', message, ok: opts.ok ?? (danger ? tr('Sim, continuar', 'Sí, continuar') : tr('Aceitar', 'Aceptar')), danger, resolve });
  });
}

/** Pide un texto (nombre, segundos…). null si se cancela. */
export function askText(message: string, value = '', opts: { ok?: string } = {}): Promise<string | null> {
  return new Promise(resolve => {
    if (!push) { resolve(window.prompt(message, value)); return; }
    push({ kind: 'text', message, value, ok: opts.ok ?? tr('Salvar', 'Guardar'), resolve });
  });
}

/** Varias salidas con nombre (en vez de "Aceptar = X · Cancelar = Y"). Devuelve el id elegido, o null si se cancela. */
export function askChoice(message: string, options: Choice[]): Promise<string | null> {
  return new Promise(resolve => {
    if (!push) { resolve(window.confirm(message) ? options[0].id : null); return; }
    push({ kind: 'choice', message, options, resolve });
  });
}

export function DialogHost() {
  const [queue, setQueue] = useState<Req[]>([]);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { push = r => setQueue(q => [...q, r]); return () => { push = null; }; }, []);
  const cur = queue[0];
  useEffect(() => { if (cur?.kind === 'text') { setText(cur.value); requestAnimationFrame(() => input.current?.select()); } }, [cur]);
  if (!cur) return null;
  const done = (v: boolean) => {
    if (cur.kind === 'confirm') cur.resolve(v);
    else if (cur.kind === 'choice') cur.resolve(v ? cur.options[0].id : null);
    else cur.resolve(v ? text : null);
    setQueue(q => q.slice(1));
  };
  return (
    <div className="modal-bg dlg-bg" onMouseDown={() => done(false)}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(true); } }}>
      <div className="dlg" role="dialog" onMouseDown={e => e.stopPropagation()}>
        <div className="dlg-msg">{cur.message}</div>
        {cur.kind === 'text' && <input ref={input} className="input" autoFocus value={text} onChange={e => setText(e.target.value)} />}
        <div className="dlg-foot">
          <button className="btn" onClick={() => done(false)}>{tr('Cancelar', 'Cancelar')}</button>
          {cur.kind === 'choice'
            // La segura (la primera) va a la derecha, azul y con el foco; las demás a su izquierda.
            ? [...cur.options].reverse().map((o, i, all) => (
              <button key={o.id} className={`btn ${o.danger ? 'danger' : i === all.length - 1 ? 'primary' : ''}`} autoFocus={i === all.length - 1}
                onClick={() => { cur.resolve(o.id); setQueue(q => q.slice(1)); }}>{o.label}</button>
            ))
            : <button className={`btn ${cur.kind === 'confirm' && cur.danger ? 'danger' : 'primary'}`} autoFocus={cur.kind === 'confirm'} onClick={() => done(true)}>{cur.ok}</button>}
        </div>
      </div>
    </div>
  );
}
