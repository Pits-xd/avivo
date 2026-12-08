import { askConfirm } from './dialogs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import './presentations.css';
import { useOp, sameItem } from './ctx';
import { tr } from '../i18n';
import { IS_WEB } from '../updates';
import { filterPresentations, isWide, presentationItem, thumbUrl, type PresManifest } from '../../shared/presentation';
import { importPresentation, isPresFile, presApi, PresError, PRES_ACCEPT, type Converter, type PresProgress } from './presentations';
import { toPage } from '../perf';

/** Pestaña "Apresentações": PowerPoint y PDF importados como imágenes, listos para proyectar página por página. */
export function PresentationsPanel() {
  const op = useOp();
  const [list, setList] = useState<PresManifest[]>([]);
  const [q, setQ] = useState('');
  const [conv, setConv] = useState<Converter | null>(null);
  const [prog, setProg] = useState<{ name: string; p: PresProgress; left: number } | null>(null);
  const [err, setErr] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; m: PresManifest } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [over, setOver] = useState(false);

  const reload = useCallback(() => presApi.list().then(setList).catch(() => setList([])), []);
  useEffect(() => {
    if (IS_WEB) return;
    reload();
    presApi.converter().then(setConv).catch(() => setConv(null));
  }, [reload]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('blur', close);
    return () => { window.removeEventListener('click', close); window.removeEventListener('blur', close); };
  }, [menu]);

  const shown = useMemo(() => filterPresentations(list, q), [list, q]);

  const importFiles = async (files: File[]) => {
    const ok = files.filter(isPresFile);
    if (!ok.length) { setErr(tr('Formato não suportado. Use PowerPoint (.pptx, .ppt, .odp) ou PDF.', 'Formato no soportado. Usa PowerPoint (.pptx, .ppt, .odp) o PDF.')); return; }
    setErr('');
    let last: PresManifest | null = null;
    for (let i = 0; i < ok.length; i++) {
      const f = ok[i];
      setProg({ name: f.name, p: { stage: /\.pdf$/i.test(f.name) ? 'page' : 'convert', n: 0, total: 0 } as PresProgress, left: ok.length - i - 1 });
      try {
        last = await importPresentation(f, p => setProg({ name: f.name, p, left: ok.length - i - 1 }));
      } catch (e: any) {
        const code = e instanceof PresError ? e.code : 'other';
        setErr(code === 'no-converter'
          ? tr('Não há PowerPoint nem LibreOffice neste computador. Salve a apresentação como PDF no PowerPoint e importe o PDF.', 'No hay PowerPoint ni LibreOffice en este computador. Guarda la presentación como PDF en PowerPoint e importa el PDF.')
          : code === 'busy' ? tr('Já há uma conversão em andamento. Espere terminar.', 'Ya hay una conversión en curso. Espera a que termine.')
            : `${f.name}: ${e?.message ?? e}`);
      }
    }
    setProg(null);
    await reload();
    if (last) op.toastMsg(`${tr('Apresentação importada', 'Presentación importada')}: ${last.name} (${last.pages})`);
  };

  const select = (m: PresManifest) => op.setPreview({ item: presentationItem(m), index: 0 });
  const present = (m: PresManifest) => { const item = presentationItem(m); op.setPreview({ item, index: 0 }); op.goLive(item, 0); };
  const addToCulto = (m: PresManifest) => op.addToPlaylist({ kind: 'presentation', title: m.name, refId: m.id });
  const remove = async (m: PresManifest) => {
    if (!await askConfirm(tr(`Apagar "${m.name}" (${m.pages} páginas)? Não dá para desfazer.`, `¿Borrar "${m.name}" (${m.pages} páginas)? No se puede deshacer.`))) return;
    await presApi.remove(m.id).catch(() => {});
    if (sameItem(op.preview.item, presentationItem(m))) op.setPreview({ item: null, index: 0 });
    reload();
  };
  const commitRename = async () => {
    const r = renaming;
    setRenaming(null);
    if (r && r.name.trim()) { await presApi.rename(r.id, r.name).catch(() => {}); reload(); }
  };

  if (IS_WEB) {
    return <div className="empty">{tr('Apresentações (PowerPoint/PDF) só funcionam no aplicativo de computador ou no servidor do Avivo, não na versão web.', 'Las presentaciones (PowerPoint/PDF) solo funcionan en la app de escritorio o en el servidor de Avivo, no en la versión web.')}</div>;
  }

  return (
    <div className={over ? 'pres-drop' : ''} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={e => { setOver(false); const fs = [...e.dataTransfer.files]; if (fs.length) { e.preventDefault(); void importFiles(fs); } }}>
      <div className="search-row row" style={{ gap: 4 }}>
        <input className="input xs" placeholder={tr('Buscar apresentação…', 'Buscar presentación…')} value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {prog && (
        <div className="pres-prog">
          <div>{prog.p.stage === 'convert' ? tr('Convertendo apresentação…', 'Convirtiendo presentación…')
            : prog.p.stage === 'save' ? tr('Salvando…', 'Guardando…')
              : prog.p.stage === 'page' && prog.p.total ? tr(`Convertendo página ${prog.p.n} de ${prog.p.total}`, `Convirtiendo página ${prog.p.n} de ${prog.p.total}`)
                : tr('Preparando…', 'Preparando…')}
          {prog.left > 0 ? ` · +${prog.left}` : ''}</div>
          <div className="dim" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{prog.name}</div>
          {prog.p.stage === 'page' && prog.p.total > 0 && <div className="bar"><i style={{ width: `${(prog.p.n / prog.p.total) * 100}%` }} /></div>}
        </div>
      )}
      {err && <div className="pres-err" onClick={() => setErr('')} title={tr('Clique para fechar', 'Clic para cerrar')}>{err}</div>}
      <div className="pres-list">
        {!shown.length && !prog && (
          <div className="empty">{list.length
            ? tr('Nada encontrado.', 'Nada encontrado.')
            : tr('Sem apresentações. Arraste um PowerPoint ou PDF aqui, ou use o botão abaixo.', 'Sin presentaciones. Arrastra un PowerPoint o PDF aquí, o usa el botón de abajo.')}</div>
        )}
        {shown.map(m => {
          const item = presentationItem(m);
          return (
            <div key={m.id} className={`pres-row ${sameItem(op.preview.item, item) ? 'sel' : ''} ${sameItem(op.live.state.item, item) ? 'live' : ''}`}
              onClick={() => select(m)} onDoubleClick={() => present(m)}
              onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setMenu({ x: toPage(e.clientX), y: toPage(e.clientY), m }); }}
              title={tr('Clique: ver · Duplo clique: apresentar · Botão direito: mais opções', 'Clic: ver · Doble clic: presentar · Clic derecho: más opciones')}>
              <img src={thumbUrl(m.id, 1)} alt="" loading="lazy" />
              <div className="nm">
                {renaming?.id === m.id
                  ? <input className="input xs" autoFocus value={renaming.name} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
                    onChange={e => setRenaming({ id: m.id, name: e.target.value })} onBlur={commitRename}
                    onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setRenaming(null); }} />
                  : <b>{m.name}</b>}
                <span>{m.pages} {m.pages === 1 ? tr('página', 'página') : tr('páginas', 'páginas')}{!isWide(m) ? ` · ${tr('barras pretas', 'barras negras')}` : ''}</span>
              </div>
              <span className="row-x" title={tr('Adicionar ao culto', 'Agregar al culto')} onClick={e => { e.stopPropagation(); addToCulto(m); }} onDoubleClick={e => e.stopPropagation()}>＋</span>
              <span className="row-x" title={tr('Apagar', 'Borrar')} onClick={e => { e.stopPropagation(); void remove(m); }} onDoubleClick={e => e.stopPropagation()}>✕</span>
            </div>
          );
        })}
      </div>
      <div className="pres-help">{tr('Animações e transições do PowerPoint não são mantidas: cada slide vira uma imagem.', 'Las animaciones y transiciones de PowerPoint no se conservan: cada diapositiva pasa a ser una imagen.')}
        {conv && !conv.available ? ` ${tr('PDF funciona sempre; para PowerPoint falta instalar PowerPoint ou LibreOffice.', 'PDF funciona siempre; para PowerPoint falta instalar PowerPoint o LibreOffice.')}` : ''}</div>
      <div className="lib-foot">
        <label className="btn xs" title={tr('PowerPoint (.pptx .ppt .odp) ou PDF', 'PowerPoint (.pptx .ppt .odp) o PDF')}>+ {tr('Importar PowerPoint / PDF', 'Importar PowerPoint / PDF')}
          <input type="file" multiple hidden accept={PRES_ACCEPT} disabled={!!prog} onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) void importFiles(fs); }} />
        </label>
        <span className="grow" /><span className="dim">{list.length}</span>
      </div>
      {menu && (
        <div className="pres-menu" style={{ left: menu.x, top: menu.y }} onClick={e => e.stopPropagation()}>
          <div onClick={() => { present(menu.m); setMenu(null); }}>{tr('Apresentar', 'Presentar')}</div>
          <div onClick={() => { addToCulto(menu.m); setMenu(null); }}>{tr('Adicionar ao culto', 'Agregar al culto')}</div>
          <div onClick={() => { setRenaming({ id: menu.m.id, name: menu.m.name }); setMenu(null); }}>{tr('Renomear', 'Renombrar')}</div>
          <div onClick={() => { const m = menu.m; setMenu(null); void remove(m); }}>{tr('Apagar…', 'Borrar…')}</div>
        </div>
      )}
    </div>
  );
}
