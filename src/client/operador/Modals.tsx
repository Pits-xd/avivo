import { MultiviewPanel, StreamDeckPanel, LowerThirdsPanel, LinksPanel, NdiPanel, ToolsPanel, MediaPanel, VersionPanel, SalaPanel, EscalarPanel, AnnounceDialog, CustomMessageDialog, CountdownDialog } from './lazy';
import { setFloatOpen } from './FloatWindow';
import { AssistenciaPanel } from './Assistencia';
import { useEffect, useState } from 'react';
import { useOp } from './ctx';
import { api } from '../api';
import { t, tr, lang } from '../i18n';
import { useSala } from '../sala/host';

const SHORTCUTS: [string, string][] = [
  [tr('→ / Espaço / PageDown', '→ / Espacio / PageDown'), tr('Próximo slide', 'Siguiente diapositiva')], ['← / PageUp', tr('Anterior', 'Anterior')], ['↓ / ↑', tr('Próximo / anterior do culto', 'Siguiente / anterior del culto')],
  ['F5', tr('Apresentar desde o início', 'Presentar desde el inicio')], ['Enter', tr('Enviar ao vivo (apresentando: próximo)', 'Mandar al vivo (presentando: siguiente)')], ['Home / End', tr('Mover só a seleção', 'Mover solo la selección')], ['1–9', tr('Ir para o slide N', 'Ir a la diapositiva N')], ['C', 'Coro'], ['B / L / G', tr('Preta / Limpa / Logo', 'Negro / Limpia / Logo')],
  ['F8 / F9 / F10', tr('Logo / Sem letra / Tela preta', 'Logo / Sin letra / Pantalla negra')], ['Esc', tr('Fechar janela ou encerrar a apresentação', 'Cerrar ventana o terminar la presentación')], ['Ctrl/Cmd+F', tr('Buscar música', 'Buscar canción')], ['Ctrl/Cmd+B', tr('Bíblia', 'Biblia')], ['M', tr('Mensagem', 'Mensaje')],
  ['T', tr('Temporizador', 'Temporizador')], ['Ctrl+Shift+A', tr('Apresentar avisos', 'Presentar anuncios')], ['Ctrl+Shift+R', tr('Contagem regressiva', 'Cuenta regresiva')], ['F7', tr('Ir para a Bíblia', 'Ir a la Biblia')], ['F1–F12', 'Macros'],
  ['Alt+Enter', tr('Na busca: adicionar ao culto', 'En la búsqueda: agregar al culto')], [tr('Duplo clique', 'Doble clic'), tr('Apresentar a música ou o item', 'Presentar la canción o el ítem')],
  ['Shift+Esc', tr('Encerrar tudo, também o vídeo de base', 'Terminar todo, también el video de base')], ['Esc ×5', tr('Limpar toda a projeção (letra, vídeo, contagem, mensagem)', 'Limpiar toda la proyección (letra, video, cuenta, mensaje)')],
  ['F3 / F4', tr('Vídeo no ar: pausar-tocar / parar', 'Video al aire: pausa-play / detener')], ['Del', tr('Na lista do culto: tirar o item (com Desfazer)', 'En la lista del culto: quitar el ítem (con Deshacer)')], ['Ctrl + / − / 0', tr('Tamanho da interface (0 = automático)', 'Tamaño de la interfaz (0 = automático)')],
];

function Plays() {
  const [days, setDays] = useState(30);
  const [list, setList] = useState<Awaited<ReturnType<typeof api.plays>>>([]);
  useEffect(() => { api.plays().then(setList); }, []);
  const since = Date.now() - days * 86400000;
  const shown = list.filter(p => p.at >= since);
  const counts = [...shown.reduce((m, p) => m.set(p.title, (m.get(p.title) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return (
    <div className="col">
      <div className="row"><span>{tr('Últimos', 'Últimos')}</span>
        <select className="select xs" style={{ width: 120 }} value={days} onChange={e => setDays(+e.target.value)}>
          {[7, 30, 90, 365, 3650].map(d => <option key={d} value={d}>{d === 3650 ? tr('tudo', 'todo') : `${d} ${tr('dias', 'días')}`}</option>)}
        </select>
        <span className="dim grow" style={{ textAlign: 'right' }}>{shown.length} {tr('vezes', 'veces')} · {counts.length} {tr('músicas', 'canciones')}</span>
      </div>
      <div className="sect-title">{tr('Mais cantadas', 'Más cantadas')}</div>
      {counts.slice(0, 15).map(([title, n]) => <div key={title} className="row"><span className="grow">{title}</span><b>{n}×</b></div>)}
      <div className="sect-title" style={{ marginTop: 8 }}>{tr('Registro', 'Registro')}</div>
      {shown.slice(0, 200).map((p, i) => (
        <div key={i} className="row" style={{ fontSize: 12 }}>
          <span className="dim" style={{ width: 130 }}>{new Date(p.at).toLocaleString(lang === 'es' ? 'es' : 'pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
          <span className="grow">{p.title}</span>
        </div>
      ))}
      {!shown.length && <div className="muted">{tr('Ainda não há músicas projetadas neste período.', 'Todavía no hay canciones proyectadas en este período.')}</div>}
    </div>
  );
}

function Remote() {
  const sala = useSala();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof api.info>> | null>(null);
  useEffect(() => { api.info().then(setInfo).catch(() => {}); }, []);
  if (!info) return null;
  // Versión web: el celular no puede hablar con este navegador (no hay servidor en la red).
  if ((info as { web?: boolean }).web) return <div className="muted" style={{ textAlign: 'center' }}>{tr('O controle pelo celular só funciona com o app de desktop instalado.', 'El control desde el celular solo funciona con la app de escritorio instalada.')}</div>;
  return (
    <div className="col" style={{ alignItems: 'center', textAlign: 'center' }}>
      {info.qr && <img src={info.qr} alt="QR" style={{ width: 240, borderRadius: 8, background: '#fff' }} />}
      <b style={{ wordBreak: 'break-all' }}>{info.remoteUrl}</b>
      <div>{t.top.pin}: <b style={{ fontSize: 26, letterSpacing: '.2em', color: 'var(--gold)' }}>{info.pin}</b></div>
      <div className="muted">{tr('Escaneie o QR com a câmera do celular (mesmo Wi-Fi): entra direto, sem digitar o PIN. Dá para buscar músicas, Bíblia, fotos, vídeos e fundos.', 'Escanea el QR con la cámara del celular (mismo Wi-Fi): entra directo, sin escribir el PIN. Se pueden buscar canciones, Biblia, fotos, videos y fondos.')}</div>
      <div className="dim">{sala.lanRemotes ? `${sala.lanRemotes} ${sala.lanRemotes === 1 ? tr('celular conectado', 'celular conectado') : tr('celulares conectados', 'celulares conectados')}` : tr('Nenhum celular conectado', 'Ningún celular conectado')}</div>
      {(info as { chatPin?: string }).chatPin && (
        <div className="row" style={{ gap: 10, alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: 8, marginTop: 4, textAlign: 'left' }}>
          <img src={(info as { chatQr?: string }).chatQr} alt="QR" style={{ width: 96, borderRadius: 6, background: '#fff' }} />
          <div className="col" style={{ gap: 2 }}>
            <div>{tr('PIN só chat', 'PIN solo chat')}: <b style={{ fontSize: 20, letterSpacing: '.15em' }}>{(info as { chatPin?: string }).chatPin}</b></div>
            <div className="muted" style={{ fontSize: 12 }}>{tr('Para quem só precisa falar com o operador (pastor, louvor): entra no mesmo link, vê só o chat e não mexe na projeção.', 'Para quien solo necesita hablar con el operador (pastor, alabanza): entra al mismo link, ve solo el chat y no toca la proyección.')}</div>
          </div>
        </div>
      )}
      <div className="dim" style={{ fontSize: 11 }}>OBS: {info.lanUrl}/obs</div>
    </div>
  );
}

export function Modals() {
  const op = useOp();
  if (!op.modal) return null;
  const title = { attendance: tr('Assistência', 'Asistencia'), multiview: 'Multiview', streamdeck: tr('Stream Deck / Companion (API)', 'Stream Deck / Companion (API)'), lowerthirds: tr('Rótulos para a transmissão', 'Rótulos para la transmisión'), tools: tr('Ferramentas e configurações', 'Herramientas y configuración'), media: tr('Fundos e gerador', 'Fondos y generador'), shortcuts: tr('Atalhos de teclado', 'Atajos de teclado'), remote: t.top.remote, plays: tr('Músicas tocadas', 'Canciones tocadas'), ndi: tr('Saídas NDI', 'Salidas NDI'), version: tr('Novidades e versão', 'Novedades y versión'), sala: tr('Controle pela internet', 'Control por internet'), escalar: tr('Escalar — cultos do organizador', 'Escalar — cultos del organizador'), announce: tr('Apresentar avisos', 'Presentar anuncios'), custommsg: tr('Mensagem personalizada', 'Mensaje personalizado'), countdown: tr('Contagem regressiva', 'Cuenta regresiva'), links: tr('Links na rede (projeção, palco, texto, imagens, vídeos)', 'Links en la red (proyección, escenario, texto, imágenes, videos)') }[op.modal];
  const wide = op.modal === 'tools' || op.modal === 'media' || op.modal === 'plays' || op.modal === 'attendance' || op.modal === 'ndi' || op.modal === 'links' || op.modal === 'lowerthirds';
  return (
    <div className="modal-bg" onMouseDown={() => op.setModal(null)}>
      <div className="modal" style={{ width: op.modal === 'lowerthirds' || op.modal === 'countdown' || op.modal === 'streamdeck' || op.modal === 'multiview' ? 'min(900px, 96vw)' : op.modal === 'ndi' ? 'min(1040px, 96vw)' : wide || op.modal === 'sala' || op.modal === 'escalar' || op.modal === 'announce' ? 'min(560px, 94vw)' : op.modal === 'custommsg' ? 'min(640px, 94vw)' : 420, height: wide ? '86vh' : undefined, display: 'flex', flexDirection: 'column' }} onMouseDown={e => e.stopPropagation()}>
        <header>{title}{op.modal === 'lowerthirds' && <button className="btn ghost xs" style={{ marginLeft: 'auto' }} title={tr('Abrir como janela solta, que você move para onde quiser', 'Abrir como ventana suelta, que mueves a donde quieras')} onClick={() => { op.setModal(null); setFloatOpen('rotulos', true); }}>⧉ {tr('Janela solta', 'Ventana suelta')}</button>}<button className="btn ghost icon" onClick={() => op.setModal(null)}>✕</button></header>
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
          {op.modal === 'tools' && <ToolsPanel />}
          {op.modal === 'media' && <MediaPanel />}
          {op.modal === 'remote' && <div className="body"><Remote /></div>}
          {op.modal === 'plays' && <div className="body"><Plays /></div>}
          {op.modal === 'attendance' && <AssistenciaPanel />}
          {op.modal === 'ndi' && <NdiPanel />}
          {op.modal === 'links' && <LinksPanel />}
          {op.modal === 'lowerthirds' && <LowerThirdsPanel />}
          {op.modal === 'streamdeck' && <StreamDeckPanel />}
          {op.modal === 'multiview' && <MultiviewPanel />}
          {op.modal === 'version' && <VersionPanel />}
          {op.modal === 'sala' && <SalaPanel />}
          {op.modal === 'escalar' && <EscalarPanel />}
          {op.modal === 'announce' && <AnnounceDialog />}
          {op.modal === 'custommsg' && <CustomMessageDialog />}
          {op.modal === 'countdown' && <CountdownDialog />}
          {op.modal === 'shortcuts' && (
            <div className="body">
              {SHORTCUTS.map(([k, d]) => <div key={k} className="row"><span className="kbd" style={{ minWidth: 150, textAlign: 'center' }}>{k}</span><span>{d}</span></div>)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
