import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import './context-menu.css';
import { toPage, pageW, pageH } from '../perf';

/**
 * Menú de clic derecho para toda la pantalla del operador.
 * - Cada panel llama a openMenu(e, items) en su onContextMenu (filas de canciones, culto, slides, versículos, temas…).
 * - Donde nadie arma un menú: en un campo de texto sale Cortar/Copiar/Pegar; en el resto, el menú general
 *   (negro, limpiar, logo, terminar, fondos…) que registra el operador con setFallbackMenu.
 */
export type MenuItem =
  | 'sep'
  | { title: string }
  | { label: string; run?: () => void; kbd?: string; danger?: boolean; disabled?: boolean; checked?: boolean; sub?: MenuItem[] };

interface Open { x: number; y: number; items: MenuItem[] }
let show: ((o: Open | null) => void) | null = null;
let fallback: (() => MenuItem[]) | null = null;

/** Abre el menú donde se hizo clic derecho. Corta el menú del navegador y los menús de los paneles de afuera. */
export function openMenu(e: React.MouseEvent | MouseEvent, items: MenuItem[]) {
  e.preventDefault();
  e.stopPropagation();
  const list = items.filter(Boolean);
  if (list.length) show?.({ x: toPage(e.clientX), y: toPage(e.clientY), items: list });
}

/** El menú general (donde no hay uno propio). */
export function setFallbackMenu(f: (() => MenuItem[]) | null) { fallback = f; }

const isAction = (m: MenuItem): m is Extract<MenuItem, { label: string }> => typeof m === 'object' && 'label' in m;

/** Copiar texto al portapapeles (también en http dentro de la red, donde no hay navigator.clipboard). */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* sin permiso: a la antigua */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
}

function editMenu(el: HTMLInputElement | HTMLTextAreaElement | HTMLElement): MenuItem[] {
  const field = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null;
  const ro = field ? field.readOnly || field.disabled : !el.isContentEditable;
  const hasSel = field ? (field.selectionStart ?? 0) !== (field.selectionEnd ?? 0) : !!getSelection()?.toString();
  const focus = () => el.focus();
  return [
    { label: tr('Recortar', 'Cortar'), kbd: 'Ctrl+X', disabled: ro || !hasSel, run: () => { focus(); document.execCommand('cut'); } },
    { label: tr('Copiar', 'Copiar'), kbd: 'Ctrl+C', disabled: !hasSel, run: () => { focus(); document.execCommand('copy'); } },
    {
      label: tr('Colar', 'Pegar'), kbd: 'Ctrl+V', disabled: ro, run: async () => {
        focus();
        try { const t = await navigator.clipboard.readText(); document.execCommand('insertText', false, t); }
        catch { document.execCommand('paste'); }
      },
    },
    'sep',
    { label: tr('Selecionar tudo', 'Seleccionar todo'), kbd: 'Ctrl+A', run: () => { focus(); field ? field.select() : document.execCommand('selectAll'); } },
    ...(field && !ro && field.value ? ['sep' as const, { label: tr('Limpar', 'Borrar todo'), run: () => { focus(); field.select(); document.execCommand('delete'); } }] : []),
  ];
}

export function ContextMenuHost() {
  const [open, setOpen] = useState<Open | null>(null);
  const [hi, setHi] = useState(-1);
  const [subAt, setSubAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  useEffect(() => {
    show = o => { setOpen(o); setHi(-1); setSubAt(-1); };
    const onCtx = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      // Las ventanas de salida (proyector) y lo que ya abrió un menú no pasan por aquí.
      if (el.closest('input, textarea, [contenteditable="true"]')) {
        const f = el.closest('input, textarea, [contenteditable="true"]') as HTMLElement;
        if (f instanceof HTMLInputElement && /^(checkbox|radio|range|color|button|submit|file)$/.test(f.type)) { e.preventDefault(); return; }
        openMenu(e, editMenu(f));
        return;
      }
      const sel = getSelection()?.toString();
      const base = fallback?.() ?? [];
      openMenu(e, sel ? [{ label: tr('Copiar', 'Copiar'), kbd: 'Ctrl+C', run: () => copyText(sel) }, 'sep', ...base] : base);
      e.preventDefault();
    };
    document.addEventListener('contextmenu', onCtx);
    return () => { document.removeEventListener('contextmenu', onCtx); show = null; };
  }, []);

  // Cerrar al hacer clic afuera, al girar la rueda, al cambiar el tamaño o al perder el foco.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    addEventListener('mousedown', down, true);
    addEventListener('wheel', close, { passive: true });
    addEventListener('resize', close);
    addEventListener('blur', close);
    return () => { removeEventListener('mousedown', down, true); removeEventListener('wheel', close); removeEventListener('resize', close); removeEventListener('blur', close); };
  }, [open]);

  // Que no se salga de la pantalla.
  useLayoutEffect(() => {
    if (!open || !box.current) return;
    const r = box.current.getBoundingClientRect();
    setPos({ left: Math.max(4, Math.min(open.x, pageW() - toPage(r.width) - 4)), top: Math.max(4, Math.min(open.y, pageH() - toPage(r.height) - 4)) });
  }, [open]);

  const items = open?.items ?? [];
  const actions = items.map((m, i) => (isAction(m) && !m.disabled ? i : -1)).filter(i => i >= 0);
  const run = (m: MenuItem) => { if (!isAction(m) || m.disabled || m.sub) return; setOpen(null); m.run?.(); };

  // Teclado: ↑↓ elegir, → submenú, Enter ejecutar, Esc cerrar.
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(null); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        const k = actions.indexOf(hi);
        const n = e.key === 'ArrowDown' ? actions[(k + 1) % actions.length] : actions[(k - 1 + actions.length) % actions.length];
        setHi(n ?? -1); setSubAt(-1);
      } else if (e.key === 'ArrowRight' && hi >= 0 && isAction(items[hi]) && (items[hi] as any).sub) { e.preventDefault(); setSubAt(hi); }
      else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); e.stopPropagation(); run(items[hi]); }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  });

  if (!open) return null;
  return (
    <div ref={box} className={`rcm ${pos.left > pageW() - 460 ? 'flip' : ''}`} style={pos} onContextMenu={e => e.preventDefault()}>
      <MenuList items={items} hi={hi} setHi={setHi} subAt={subAt} setSubAt={setSubAt} run={run} />
    </div>
  );
}

function MenuList({ items, hi, setHi, subAt, setSubAt, run }: { items: MenuItem[]; hi: number; setHi: (i: number) => void; subAt: number; setSubAt: (i: number) => void; run: (m: MenuItem) => void }) {
  return (
    <>
      {items.map((m, i) => {
        if (m === 'sep') return i > 0 && i < items.length - 1 && items[i - 1] !== 'sep' ? <div key={i} className="rcm-sep" /> : null;
        if (!isAction(m)) return <div key={i} className="rcm-title">{m.title}</div>;
        return (
          <div key={i} className={`rcm-item ${m.danger ? 'danger' : ''} ${m.disabled ? 'off' : ''} ${hi === i ? 'hi' : ''} ${m.sub ? 'has-sub' : ''}`}
            onMouseEnter={() => { setHi(i); setSubAt(m.sub ? i : -1); }} onClick={() => (m.sub ? setSubAt(i) : run(m))}>
            <span className="rcm-check">{m.checked ? '✓' : ''}</span>
            <span className="rcm-label">{m.label}</span>
            {m.kbd && <kbd>{m.kbd}</kbd>}
            {m.sub && <span className="rcm-arrow">›</span>}
            {m.sub && subAt === i && (
              <div className="rcm rcm-sub" onClick={e => e.stopPropagation()}>
                <SubList items={m.sub} run={run} />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function SubList({ items, run }: { items: MenuItem[]; run: (m: MenuItem) => void }) {
  // Submenús dentro de submenús ("Mais ▸ Colunas ▸"): cada nivel recuerda cuál tiene abierto.
  const [hi, setHi] = useState(-1);
  const [subAt, setSubAt] = useState(-1);
  return <MenuList items={items} hi={hi} setHi={setHi} subAt={subAt} setSubAt={setSubAt} run={run} />;
}
