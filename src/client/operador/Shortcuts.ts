import { useEffect } from 'react';
import type { OperatorCtx } from './ctx';
import { hasTitleSlide } from '../../shared/slides';
import { focusSongSearch } from './songSearchUi';
import { stepUiScale } from '../perf';
import { tr } from '../i18n';

export type MacroRunner = (key: string) => boolean;

let digits = '', digitsAt = 0;
let escCount = 0, escAt = 0;
/** Esc seguidos (menos de 1,2 s entre uno y otro). Al 5.º se limpia toda la proyección. */
export function escPress(now: number): number {
  escCount = now - escAt < 1200 ? escCount + 1 : 1;
  escAt = now;
  return escCount;
}
/** Número de slide escrito con el teclado: dígitos seguidos (menos de 0,8 s entre uno y otro) forman 12, 23… */
export function typedSlideNumber(d: string, now: number, total: number): number | null {
  const joined = now - digitsAt < 800 ? digits + d : d;
  digitsAt = now;
  // Si el número junto no existe (p. ej. 15 con 12 slides), empieza de nuevo con este dígito.
  digits = +joined >= 1 && +joined <= total ? joined : d;
  const n = +digits;
  // 0 = el título (si la canción lo tiene).
  return n <= total ? n : null;
}

/** Atajos del operador (tabla del diseño §6). Se ignoran mientras se escribe en un campo, salvo Esc y F1–F12. */
export function useShortcuts(op: OperatorCtx, runMacroKey?: MacroRunner) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      const send = op.live.send;
      if (/^F([1-9]|1[0-2])$/.test(e.key) && runMacroKey?.(e.key)) { e.preventDefault(); return; }
      // Reproductor (como en Holyrics): F3 tocar/pausar, F4 parar, Ctrl+M silenciar. Solo si hay un video en vivo.
      const videoLive = op.live.state.item?.kind === 'video';
      if (videoLive && e.key === 'F3') { e.preventDefault(); send({ t: 'media', m: { a: 'toggle' } }); return; }
      if (videoLive && e.key === 'F4') { e.preventDefault(); send({ t: 'media', m: { a: 'stop' } }); return; }
      if (videoLive && mod && e.key.toLowerCase() === 'm') { e.preventDefault(); send({ t: 'media', m: { a: 'mute' } }); return; }
      // Tamaño de la interfaz: Ctrl + / Ctrl − / Ctrl 0 (automático). Funciona aunque se esté escribiendo.
      if (mod && !e.altKey && (e.key === '+' || e.key === '=' )) { e.preventDefault(); stepUiScale(1); return; }
      if (mod && !e.altKey && (e.key === '-' || e.key === '_')) { e.preventDefault(); stepUiScale(-1); return; }
      if (mod && !e.altKey && e.key === '0') { e.preventDefault(); stepUiScale(0); return; }
      // Ctrl+Shift+A = anuncios, Ctrl+Shift+R = cuenta regresiva (como Holyrics).
      if (mod && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); op.setModal('announce'); return; }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'r') { e.preventDefault(); op.setModal(op.modal === 'countdown' ? null : 'countdown'); return; } // con la cuenta al aire también abre: se edita encima sin cortarla
      // F5 = presentar desde el comienzo (título), como Holyrics.
      if (e.key === 'F5') { e.preventDefault(); if (op.preview.item) op.goLive(op.preview.item, 0); return; }
      if (e.key === 'F7') { e.preventDefault(); op.setTab(op.tab === 'bible' ? 'letras' : 'bible'); return; }
      // Ctrl+F desde cualquier lado: va a Letras y deja el buscador enfocado con el texto seleccionado.
      if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); op.setTab('letras'); focusSongSearch(); return; }
      if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); op.setTab('bible'); setTimeout(() => document.getElementById('bible-search')?.focus(), 30); return; }
      // Esc: si hay un diálogo abierto lo cierra; si no, termina la presentación (como Holyrics) y el foco vuelve a la búsqueda.
      if (e.key === 'Escape') {
        if (op.modal) { e.preventDefault(); op.setModal(null); return; }
        // Editores y asistentes tienen su propio Esc.
        if (op.editing || op.editingText || document.querySelector('.modal-bg')) return;
        const st = op.live.state;
        const presenting = !!st.item;
        // 5 × Esc seguidos = limpiar TODO: la letra, el video (también el loop de base), la cuenta regresiva,
        // los avisos, el mensaje, el rótulo, la presentación automática y el modo (logo, negro). Para cuando algo se traba.
        const n = escPress(Date.now());
        if (n >= 5) {
          e.preventDefault();
          send({ t: 'end', all: true });
          send({ t: 'media', m: { a: 'stop' } });
          if (st.timer.onScreen) { send({ t: 'timerScreen', on: false }); send({ t: 'timer', action: 'reset' }); }
          if (st.announcements.running) send({ t: 'announcements', action: 'stop' });
          if (st.auto.running) send({ t: 'auto', action: 'stop' });
          if (st.message) send({ t: 'message', text: null });
          if (st.lowerThird) op.sendRaw({ t: 'lowerThird', lt: null });
          if (st.mode !== 'normal') send({ t: 'mode', mode: 'normal' });
          escPress(0); // vuelve a contar desde cero
          op.toastMsg(tr('Esc ×5: toda a projeção foi limpa', 'Esc ×5: se limpió toda la proyección'));
          return;
        }
        if (n >= 3) op.toastMsg(tr(`Esc ×${n}: mais ${5 - n} para limpar toda a projeção`, `Esc ×${n}: ${5 - n} más para limpiar toda la proyección`));
        if (typing && !presenting) { el.blur(); return; }
        // Shift+Esc termina todo, también el video base; Esc solo vuelve a la base (si hay).
        send(e.shiftKey ? { t: 'end', all: true } : { t: 'end' });
        if (op.tab === 'letras') focusSongSearch();
        return;
      }
      const fmode = e.key === 'F8' ? 'logo' : e.key === 'F9' ? 'clear' : e.key === 'F10' ? 'black' : null;
      if (fmode) { e.preventDefault(); send({ t: 'mode', mode: op.live.state.mode === fmode ? 'normal' : fmode }); return; }
      if (typing || mod || e.altKey || op.editing || op.modal) return;
      // En la Biblia las letras sirven para buscar (BibleView maneja sus teclas); aquí solo quedan B/L/G vía botones.
      if (op.tab === 'bible') return;
      const k = e.key;
      // Letras: con solo teclear ya busca la canción (el buscador toma el foco y la tecla cae ahí; lo anterior se reemplaza).
      // Presentando, las teclas de atajo (C, B, L, G, M, T y los números) siguen siendo atajos; cualquier otra letra busca.
      if (op.tab === 'letras' && k.length === 1 && /[\p{L}\p{N}]/u.test(k)) {
        const reserved = /^[cblgmt0-9]$/i.test(k);
        if (!op.live.state.item || !reserved) {
          const box = document.getElementById('song-search') as HTMLInputElement | null;
          if (box) { box.focus(); box.select(); return; } // sin preventDefault: la letra entra al buscador
        }
      }
      const toggle = (m: 'black' | 'clear' | 'logo') => send({ t: 'mode', mode: op.live.state.mode === m ? 'normal' : m });
      switch (true) {
        case k === 'ArrowRight' || k === ' ' || k === 'PageDown': send({ t: 'next' }); break;
        case k === 'ArrowLeft' || k === 'PageUp': send({ t: 'prev' }); break;
        case k === 'ArrowDown': op.selectEntry(Math.min(op.plIndex + 1, op.playlist.items.length - 1)); break;
        case k === 'ArrowUp': op.selectEntry(Math.max(op.plIndex - 1, 0)); break;
        // Enter: presentando = siguiente (igual que →); si no, proyecta lo seleccionado.
        case k === 'Enter': if (op.live.state.item) send({ t: 'next' }); else op.goLive(op.preview.item, Math.max(0, op.preview.index)); break;
        // Inicio/Fin mueven solo la selección (azul), no lo que está al aire.
        case k === 'Home' || k === 'End': { const it = op.preview.item; if (!it) return; op.setPreview({ item: it, index: k === 'Home' ? 0 : it.slides.length - 1 }); break; }
        // El número de slide coincide con la lista numerada: con título, 0 = título y 1 = primer verso.
        // Después del 9: se escriben los dos números seguidos (1 y 2 rápido = slide 12). El 1 ya salta y el 2 corrige.
        case /^[0-9]$/.test(k): {
          const it = op.live.state.item;
          const n = typedSlideNumber(k, Date.now(), it ? it.slides.length - (hasTitleSlide(it) ? 1 : 0) : 0);
          if (n == null) return;
          send({ t: 'goto', index: Math.max(0, n - 1 + (hasTitleSlide(it) ? 1 : 0)) });
          break;
        }
        case k.toLowerCase() === 'c': send({ t: 'gotoLabel', label: 'Coro' }); break;
        case k.toLowerCase() === 'b': toggle('black'); break;
        case k.toLowerCase() === 'l': toggle('clear'); break;
        case k.toLowerCase() === 'g': toggle('logo'); break;
        case k.toLowerCase() === 'm': document.getElementById('quick-msg')?.focus(); break;
        case k.toLowerCase() === 't': send({ t: 'timer', action: op.live.state.timer.startedAt == null ? 'start' : 'pause' }); break;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [op, runMacroKey]);
}
