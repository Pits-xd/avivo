import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useOp } from './ctx';
import { tr, lang } from '../i18n';
import { cleanVarName, defaultTemplates, extractVars, fillTemplate, missingVars, parseOptions, splitTemplate, type MsgTemplate } from '../../shared/customMessage';
import type { MessageMode, MessageTarget } from '../../shared/types';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { askConfirm } from './dialogs';
import './announce.css';

const uid = () => Math.random().toString(36).slice(2, 10);
const SUGGEST = ['modelo', 'cor', 'placa', 'nome', 'sala', 'motivo'];

interface ChipApi { insert: (name: string) => void }

/** Editor de una línea donde cada {variable} es una ficha (chip): se inserta con un botón y se borra de una vez. */
function ChipEditor({ value, onChange, apiRef }: { value: string; onChange: (s: string) => void; apiRef: MutableRefObject<ChipApi | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const chip = (name: string) => {
    const s = document.createElement('span');
    s.className = 'var-chip'; s.contentEditable = 'false'; s.dataset.var = name; s.textContent = name;
    return s;
  };
  const serialize = () => {
    let out = '';
    box.current?.childNodes.forEach(n => {
      if (n.nodeType === 3) out += (n.nodeValue ?? '').replace(/ /g, ' ');
      else if ((n as HTMLElement).dataset?.var) out += `{${(n as HTMLElement).dataset.var}}`;
      else out += (n.textContent ?? '').replace(/ /g, ' ');
    });
    return out;
  };

  // Se arma una sola vez por plantilla (el padre cambia `key`): después manda lo que se escribe.
  useEffect(() => {
    const el = box.current; if (!el) return;
    el.textContent = '';
    for (const p of splitTemplate(value, {})) el.append(p.variable ? chip(p.variable) : document.createTextNode(p.text));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  apiRef.current = {
    insert: (raw: string) => {
      const name = cleanVarName(raw); const el = box.current;
      if (!name || !el) return;
      el.focus();
      const sel = window.getSelection();
      let r = sel && sel.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0) : null;
      if (!r) { r = document.createRange(); r.selectNodeContents(el); r.collapse(false); }
      r.deleteContents();
      const c = chip(name); const sp = document.createTextNode(' ');
      r.insertNode(sp); r.insertNode(c);
      r.setStartAfter(sp); r.collapse(true);
      sel?.removeAllRanges(); sel?.addRange(r);
      onChange(serialize());
    },
  };

  return (
    <div ref={box} className="chip-ed" contentEditable suppressContentEditableWarning role="textbox" aria-label={tr('Texto da mensagem', 'Texto del mensaje')}
      onInput={() => onChange(serialize())}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
      onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); }} />
  );
}

/** Vista previa: lo escrito en blanco y lo de las variables resaltado (vacías = {variable} apagada). */
function Preview({ text, values }: { text: string; values: Record<string, string> }) {
  return (
    <div className="cm-preview">
      {splitTemplate(text, values).map((p, i) => (p.variable ? <mark key={i} className={p.filled ? '' : 'blank'}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </div>
  );
}

type View = 'list' | 'edit' | 'present';
interface MsgPrefs { mode: MessageMode; projector: boolean; stage: boolean; auto: boolean; secs: number }
const DEFAULT_PREFS: MsgPrefs = { mode: 'alert', projector: true, stage: false, auto: true, secs: 30 };

/** "Mensagem personalizada": biblioteca de modelos con variables; al presentar se abre un formulario con vista previa en vivo. */
export function CustomMessageDialog() {
  const op = useOp();
  const stored: MsgTemplate[] | undefined = op.settings.msgTemplates;
  const list = stored ?? defaultTemplates(lang);
  const [view, setView] = useState<View>('list');
  const [selId, setSelId] = useState<string | null>(list[0]?.id ?? null);
  const sel = list.find(t => t.id === selId) ?? null;
  const [draft, setDraft] = useState<MsgTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [prefs, setPrefs] = useState<MsgPrefs>({ ...DEFAULT_PREFS, ...(op.settings.msgPrefs ?? {}) });
  const chipApi = useRef<ChipApi | null>(null);
  const [newVar, setNewVar] = useState('');

  const save = (next: MsgTemplate[]) => op.saveSettings({ msgTemplates: next });
  const openPresent = (t: MsgTemplate) => { setSelId(t.id); setValues({}); setView('present'); };
  const openEdit = (t: MsgTemplate) => { setSelId(t.id); setDraft({ ...t, options: { ...(t.options ?? {}) } }); setView('edit'); };
  const dup = (t: MsgTemplate) => {
    const c: MsgTemplate = { ...t, id: uid(), name: `${t.name} ${tr('(cópia)', '(copia)')}`, options: { ...(t.options ?? {}) } };
    const i = list.findIndex(x => x.id === t.id);
    save([...list.slice(0, i + 1), c, ...list.slice(i + 1)]); setSelId(c.id);
  };
  const del = async (t: MsgTemplate) => {
    if (!(await askConfirm(tr(`Excluir o modelo "${t.name}"?`, `¿Eliminar el modelo "${t.name}"?`)))) return;
    const next = list.filter(x => x.id !== t.id); save(next); if (selId === t.id) setSelId(next[0]?.id ?? null);
  };
  // Clic derecho en un modelo de la lista.
  const menuFor = (e: React.MouseEvent, t: MsgTemplate) => {
    setSelId(t.id);
    openMenu(e, [
      { title: t.name },
      { label: tr('Apresentar…', 'Presentar…'), run: () => openPresent(t) },
      { label: tr('Editar', 'Editar'), run: () => openEdit(t) },
      { label: tr('Duplicar', 'Duplicar'), run: () => dup(t) },
      ...(op.live.state.message ? ['sep' as const, { label: tr('Tirar mensagem da tela', 'Quitar mensaje de la pantalla'), run: () => op.live.send({ t: 'message', text: null }) }] : []),
      'sep',
      { label: tr('Excluir', 'Eliminar'), danger: true, run: () => void del(t) },
      ...moreItems(op),
    ]);
  };
  const create = () => { const t: MsgTemplate = { id: uid(), name: tr('Novo modelo', 'Nuevo modelo'), text: '' }; setDraft(t); setSelId(t.id); setView('edit'); };

  function commitDraft() {
    if (!draft) return;
    const vars = extractVars(draft.text);
    const options = Object.fromEntries(Object.entries(draft.options ?? {}).filter(([k, v]) => vars.includes(k) && v.length));
    const t: MsgTemplate = { ...draft, name: draft.name.trim() || tr('Sem nome', 'Sin nombre'), options };
    save(list.some(x => x.id === t.id) ? list.map(x => (x.id === t.id ? t : x)) : [...list, t]);
    setView('list');
  }

  function show(t: MsgTemplate) {
    const targets: MessageTarget[] = [...(prefs.projector ? ['projector' as const] : []), ...(prefs.stage ? ['stage' as const] : [])];
    if (!targets.length) return;
    op.saveSettings({ msgPrefs: prefs });
    op.live.send({ t: 'message', text: fillTemplate(t.text, values, ''), durationMs: prefs.auto && prefs.secs > 0 ? prefs.secs * 1000 : undefined, mode: prefs.mode, targets });
    op.setModal(null);
  }

  const pset = (p: Partial<MsgPrefs>) => setPrefs(x => ({ ...x, ...p }));
  const seg = <T extends string>(val: T, cur: T, on: (v: T) => void, label: string) => <button type="button" className={val === cur ? 'on' : ''} onClick={() => on(val)}>{label}</button>;

  // --- Formulario de presentar ---
  if (view === 'present' && sel) {
    const vars = extractVars(sel.text);
    const missing = missingVars(sel.text, values);
    const noTarget = !prefs.projector && !prefs.stage;
    return (
      <div className="body cm-main">
        <div className="sect-title">{sel.name}</div>
        <Preview text={sel.text} values={values} />
        {vars.map((v, i) => (
          <label key={v} className="cm-field">
            <span title={v}>{v.replace(/_/g, ' ')}</span>
            <span>
              <input className="input" style={{ width: '100%' }} autoFocus={i === 0} list={sel.options?.[v]?.length ? `cm-opt-${v}` : undefined} value={values[v] ?? ''}
                onChange={e => setValues(x => ({ ...x, [v]: e.target.value }))}
                onKeyDown={e => { if (e.key === 'Enter' && !missing.length && !noTarget) show(sel); }} />
              {sel.options?.[v]?.length ? <datalist id={`cm-opt-${v}`}>{sel.options[v].map(o => <option key={o} value={o} />)}</datalist> : null}
            </span>
          </label>
        ))}
        {!vars.length && <div className="muted" style={{ fontSize: 12 }}>{tr('Este modelo não tem variáveis.', 'Este modelo no tiene variables.')}</div>}
        <div className="cm-field"><span>{tr('Exibir como', 'Mostrar como')}</span>
          <span className="cm-seg">{seg('full', prefs.mode, m => pset({ mode: m }), tr('Tela cheia', 'Pantalla completa'))}{seg('alert', prefs.mode, m => pset({ mode: m }), tr('Alerta', 'Alerta'))}</span></div>
        <div className="cm-field"><span>{tr('Destino', 'Destino')}</span>
          <span className="row" style={{ gap: 14 }}>
            <label className="row"><input type="checkbox" checked={prefs.projector} onChange={e => pset({ projector: e.target.checked })} />{tr('Projetor', 'Proyector')}</label>
            <label className="row"><input type="checkbox" checked={prefs.stage} onChange={e => pset({ stage: e.target.checked })} />{tr('Palco', 'Escenario')}</label>
          </span></div>
        <div className="cm-field"><span>{tr('Encerrar', 'Cerrar')}</span>
          <span className="row">
            <input type="checkbox" checked={prefs.auto} onChange={e => pset({ auto: e.target.checked })} />
            <span>{tr('automaticamente em', 'automáticamente a los')}</span>
            <input className="input xs" type="number" min={1} style={{ width: 64 }} disabled={!prefs.auto} value={prefs.secs} onChange={e => pset({ secs: Math.max(1, +e.target.value || 30) })} />
            <span className="muted">{tr('segundos', 'segundos')}</span>
          </span></div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          {missing.length > 0 && <span className="dim grow" style={{ fontSize: 11 }}>{tr('Falta', 'Falta')}: {missing.join(', ')}</span>}
          <button className="btn" onClick={() => setView('list')}>{tr('Voltar', 'Volver')}</button>
          <button className="btn primary" disabled={missing.length > 0 || noTarget} onClick={() => show(sel)}>{tr('Exibir', 'Mostrar')}</button>
        </div>
      </div>
    );
  }

  // --- Editor del modelo ---
  if (view === 'edit' && draft) {
    const vars = extractVars(draft.text);
    return (
      <div className="body cm-main">
        <label className="col" style={{ gap: 4 }}>
          <span className="muted">{tr('Nome do modelo', 'Nombre del modelo')}</span>
          <input className="input" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <div className="col" style={{ gap: 4 }}>
          <span className="muted">{tr('Texto (as variáveis entram como fichas)', 'Texto (las variables entran como fichas)')}</span>
          <ChipEditor key={draft.id} value={draft.text} onChange={text => setDraft(d => (d ? { ...d, text } : d))} apiRef={chipApi} />
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="muted" style={{ fontSize: 12 }}>{tr('Inserir variável', 'Insertar variable')}:</span>
          {SUGGEST.map(s => <button key={s} type="button" className="btn xs" onMouseDown={e => e.preventDefault()} onClick={() => chipApi.current?.insert(s)}>+ {s}</button>)}
          <input className="input xs" style={{ width: 120 }} placeholder={tr('outra…', 'otra…')} value={newVar} onChange={e => setNewVar(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && newVar.trim()) { chipApi.current?.insert(newVar); setNewVar(''); } }} />
          <button type="button" className="btn xs" disabled={!newVar.trim()} onMouseDown={e => e.preventDefault()} onClick={() => { chipApi.current?.insert(newVar); setNewVar(''); }}>+</button>
        </div>
        {vars.length > 0 && <div className="sect-title">{tr('Listas de opções (opcional)', 'Listas de opciones (opcional)')}</div>}
        {vars.map(v => (
          <label key={`${draft.id}-${v}`} className="cm-field">
            <span title={v}>{v.replace(/_/g, ' ')}</span>
            <input className="input xs" placeholder={tr('opção 1, opção 2, …', 'opción 1, opción 2, …')} defaultValue={(draft.options?.[v] ?? []).join(', ')}
              onChange={e => { const o = parseOptions(e.target.value); setDraft(d => (d ? { ...d, options: { ...(d.options ?? {}), [v]: o } } : d)); }} />
          </label>
        ))}
        <Preview text={draft.text || '…'} values={{}} />
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn" onClick={() => setView('list')}>{tr('Cancelar', 'Cancelar')}</button>
          <button className="btn primary" disabled={!draft.text.trim()} onClick={commitDraft}>{tr('Salvar', 'Guardar')}</button>
        </div>
      </div>
    );
  }

  // --- Biblioteca ---
  return (
    <div className="body">
      <div className="cm">
        <div className="col" style={{ gap: 6, minHeight: 0 }}>
          <div className="cm-list">
            {!list.length && <div className="muted" style={{ padding: 10, fontSize: 12 }}>{tr('Nenhum modelo.', 'Ningún modelo.')}</div>}
            {list.map(t => (
              <div key={t.id} className={`cm-item ${t.id === selId ? 'sel' : ''}`} onClick={() => setSelId(t.id)} onDoubleClick={() => openPresent(t)} onContextMenu={e => menuFor(e, t)}>
                <b>{t.name}</b><small>{t.text}</small>
              </div>
            ))}
          </div>
          <button className="btn sm" onClick={create}>+ {tr('Novo modelo', 'Nuevo modelo')}</button>
        </div>
        <div className="cm-main">
          {sel ? (
            <>
              <div className="sect-title">{sel.name}</div>
              <Preview text={sel.text} values={{}} />
              <div className="dim" style={{ fontSize: 11 }}>{extractVars(sel.text).length
                ? `${tr('Variáveis', 'Variables')}: ${extractVars(sel.text).join(', ')}`
                : tr('Sem variáveis.', 'Sin variables.')} · {tr('Duplo clique na lista para apresentar.', 'Doble clic en la lista para presentar.')}</div>
              <div className="row" style={{ gap: 8, marginTop: 'auto' }}>
                <button className="btn primary" onClick={() => openPresent(sel)}>{tr('Apresentar…', 'Presentar…')}</button>
                <button className="btn" onClick={() => openEdit(sel)}>{tr('Editar', 'Editar')}</button>
                <button className="btn danger" onClick={() => { const next = list.filter(x => x.id !== sel.id); save(next); setSelId(next[0]?.id ?? null); }}>{tr('Excluir', 'Eliminar')}</button>
                <span className="grow" />
                {op.live.state.message && <button className="btn" onClick={() => op.live.send({ t: 'message', text: null })}>{tr('Ocultar mensagem', 'Ocultar mensaje')}</button>}
              </div>
            </>
          ) : <div className="muted">{tr('Crie um modelo, por exemplo: "Atenção proprietário do veículo {modelo}, placa {placa}".', 'Crea un modelo, por ejemplo: "Atención propietario del vehículo {modelo}, placa {placa}".')}</div>}
        </div>
      </div>
    </div>
  );
}
