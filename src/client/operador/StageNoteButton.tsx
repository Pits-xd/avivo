import { useEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';

/**
 * Aviso solo para el palco, siempre a mano en la barra de arriba (también desde la Biblia).
 * Sale como franja amarilla grande en la pantalla del palco; el telão no lo ve.
 * Con un aviso puesto, el botón queda amarillo con el texto y una ✕ para quitarlo.
 */
export function StageNoteButton() {
  const op = useOp();
  const note = op.live.state.stageNote ?? '';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setText(note);
    setTimeout(() => input.current?.select(), 0);
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (v: string) => { op.live.send({ t: 'stageNote', text: v.trim() }); setOpen(false); };
  const quick = [tr('Repete o refrão', 'Repite el coro'), tr('Mais uma vez', 'Una vez más'), tr('Encerrar', 'Terminar'), tr('Faltam 5 min', 'Faltan 5 min')];

  return (
    <div ref={box} className="stagenote">
      <button className={`tbtn stagenote-btn ${note ? 'on' : ''}`} onClick={() => setOpen(!open)}
        title={tr('Aviso só para o palco (o telão não vê)', 'Aviso solo para el escenario (la pantalla no lo ve)')}>
        ♪ {note ? <span className="stagenote-txt">{note}</span> : tr('Aviso ao palco', 'Aviso al escenario')}
      </button>
      {note && <button className="tbtn stagenote-x" title={tr('Tirar o aviso do palco', 'Quitar el aviso del escenario')} onClick={() => send('')}>✕</button>}
      {open && (
        <div className="menu-pop stagenote-pop" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); e.stopPropagation(); }}>
          <div className="dim" style={{ fontSize: 11, marginBottom: 4 }}>{tr('Só o palco vê, em faixa amarela.', 'Solo el escenario lo ve, en franja amarilla.')}</div>
          <div className="row">
            <input ref={input} className="input grow" value={text} placeholder={tr('Mensagem para músicos / pregador', 'Mensaje para músicos / predicador')}
              onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && text.trim()) send(text); }} />
            <button className="btn primary sm" disabled={!text.trim()} onClick={() => send(text)}>{tr('Mostrar', 'Mostrar')}</button>
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
            {quick.map(q => <button key={q} className="btn sm" onClick={() => send(q)}>{q}</button>)}
          </div>
          {note && <button className="btn sm" style={{ marginTop: 6, width: '100%' }} onClick={() => send('')}>{tr('Tirar aviso', 'Quitar aviso')}</button>}
        </div>
      )}
    </div>
  );
}
