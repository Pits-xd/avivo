import { useEffect, useMemo, useRef, useState } from 'react';
import { useOp } from './ctx';
import { api } from '../api';
import { Screen } from '../outputs/Screen';
import { Stage1080 } from '../outputs/Stage1080';
import { initialState } from '../../shared/live';
import { addStarterThemes, judgeMicPeak, shouldAutoShowSetup, starterThemes } from '../../shared/setup';
import { UI_THEMES, applyUiTheme, currentUiTheme } from '../uiTheme';
import type { LiveItem, LiveState } from '../../shared/types';
import { MicSelect } from './MicSelect';
import { useMicMeter } from '../voice/devices';
import { lang, tr, LANGS, setLang, type Lang } from '../i18n';
import './setup-wizard.css';

/** Abre la configuración inicial (Ayuda → "Configuración inicial…"). */
export const openSetup = () => window.dispatchEvent(new Event('avivo:open-setup'));

const RESUME_KEY = 'avivo.setup.resume';
const STEPS = [tr('Idioma', 'Idioma'), tr('Boas-vindas', 'Bienvenida'), tr('Bíblias', 'Biblias'), tr('Texto', 'Texto'), tr('Telas', 'Pantallas'), tr('Microfone', 'Micrófono'), tr('Músicas', 'Canciones'), tr('Quebra de linha', 'Salto de línea'), tr('Maiúsculas', 'Mayúsculas'), tr('Cor', 'Color'), tr('Pronto', 'Listo')];

/** Muestra para comparar el salto de línea y las mayúsculas (líneas largas, como en una letra real). */
const WRAP_SAMPLE: LiveItem = { kind: 'song', title: '', slides: [{ label: 'Coro', lines: ['Canta minh\'alma, canta ao Senhor', 'Rende-lhe sempre ardente louvor'] }] };
const SAMPLE: LiveItem = {
  kind: 'song', title: 'Muestra',
  slides: [{ label: 'Estrofe 1', lines: ['Grandes coisas fez o Senhor', 'por nós, por nós,', 'e por isso estamos alegres'], footer: 'Grandes coisas · INJ' }],
};
type Displays = Awaited<ReturnType<NonNullable<Window['avivo']>['displays']>>;

/** Primera vez: asistente corto para dejar el perfil listo. Se puede reabrir desde Ayuda. */
export function SetupWizard() {
  const op = useOp();
  // Depois de trocar o idioma a página recarrega: reabre o assistente no passo 2.
  const [resume] = useState(() => { try { return sessionStorage.getItem(RESUME_KEY) === '1'; } catch { return false; } });
  const [open, setOpen] = useState(resume);

  // Solo se abre solo en un perfil nuevo (sin marca de hecha, sin canciones ni temas).
  const check = () => {
    Promise.all([api.settings(), api.songs()])
      .then(([s, songs]) => { if (shouldAutoShowSetup(s, songs.length)) setOpen(true); })
      .catch(() => {});
  };
  useEffect(() => {
    check();
    const show = () => setOpen(true);
    window.addEventListener('avivo:open-setup', show);
    window.addEventListener('avivo:profile-activated', check);
    return () => { window.removeEventListener('avivo:open-setup', show); window.removeEventListener('avivo:profile-activated', check); };
  }, []);

  if (!open) return null;
  return <Wizard startStep={resume ? 1 : 0} onClose={() => { op.saveSettings({ setupDone: true }); setOpen(false); }} />;
}

function Wizard({ onClose, startStep }: { onClose: () => void; startStep: number }) {
  const op = useOp();
  const [step, setStep] = useState(startStep);
  useEffect(() => { try { sessionStorage.removeItem(RESUME_KEY); } catch { /* sem armazenamento */ } }, []);
  const [pickLang, setPickLang] = useState<Lang>(lang);
  async function chooseLang(l: Lang) {
    setPickLang(l);
    try { await op.saveSettings({ uiLang: l }); } catch { /* o idioma local basta */ }
    if (l === lang) return;
    try { sessionStorage.setItem(RESUME_KEY, '1'); } catch { /* sem armazenamento */ }
    setLang(l, false);
    location.reload();
  }
  const [busy, setBusy] = useState(false);

  // 1 · nombre
  const [profile, setProfile] = useState<{ id: string; name: string } | null>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    api.profiles().then(p => { const a = p.list.find(x => x.id === p.active); if (a) { setProfile(a); setName(a.name); } });
  }, []);

  // 2 · Biblias
  const [bibles, setBibles] = useState<Awaited<ReturnType<typeof api.bibles>>>([]);
  const [v1, setV1] = useState<string>(op.settings.bibleVersion || '');
  const [v2, setV2] = useState<string>(op.settings.bibleVersion2 || '');
  useEffect(() => {
    api.bibles().then(list => {
      setBibles(list);
      setV1(cur => (list.some(b => b.id === cur) ? cur : list.find(b => b.lang === 'pt')?.id ?? list[0]?.id ?? ''));
    }).catch(() => {});
  }, []);

  // 3 · estilo
  const starters = useMemo(starterThemes, []);
  const [pick, setPick] = useState<number | null>(null);
  const wrapState: LiveState = useMemo(() => ({ ...initialState(), item: WRAP_SAMPLE, index: 0, background: { type: 'generated', value: 'degradado' } }), []);
  const [uiTheme, setUiTheme] = useState(currentUiTheme);
  const chooseUi = (id: string) => { setUiTheme(id); applyUiTheme(id); op.saveSettings({ uiTheme: id }); };
  const previewState: LiveState = useMemo(() => ({ ...initialState(), item: SAMPLE, index: 0, background: { type: 'generated', value: 'degradado' } }), []);

  // 4 · pantallas
  const [displays, setDisplays] = useState<Displays>([]);
  const [display, setDisplay] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    window.avivo?.displays().then(d => { setDisplays(d); setDisplay((d.find(x => !x.primary) ?? d[0])?.id ?? null); }).catch(() => {});
  }, []);
  async function openProjector() {
    if (!window.avivo) window.open(`${import.meta.env.BASE_URL}proyector`, 'avivo-proyector', 'popup,width=960,height=540');
    else await window.avivo.openOutput('proyector', display);
    setOpened(true);
  }

  // 5 · micrófono
  const [dev, setDev] = useState<string | undefined>();
  const [test, setTest] = useState<{ left: number; verdict?: ReturnType<typeof judgeMicPeak> } | null>(null);
  const meter = useMicMeter(step === 5, dev);
  useEffect(() => {
    if (!test || test.verdict) return;
    const t = window.setTimeout(() => {
      if (test.left <= 1) setTest({ left: 0, verdict: judgeMicPeak(meter.peak.current) });
      else setTest({ left: test.left - 1 });
    }, 1000);
    return () => clearTimeout(t);
  }, [test]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setTest(null); }, [dev]);

  /** Guarda lo de la pantalla actual al pasar a la siguiente. */
  async function apply(i: number) {
    if (i === 1 && profile && name.trim() && name.trim() !== profile.name) {
      await api.renameProfile(profile.id, name.trim());
      setProfile({ ...profile, name: name.trim() });
      window.dispatchEvent(new Event('avivo:profiles-changed'));
    }
    if (i === 2 && v1) await op.saveSettings({ bibleVersion: v1, bibleVersion2: v2 && v2 !== v1 ? v2 : null });
    // Texto: todos los temas iniciales quedan en la lista (varios para elegir); el elegido, como predeterminado.
    if (i === 3) await op.saveSettings(addStarterThemes(op.settings.themes, starters, pick));
  }
  async function go(delta: 1 | -1) {
    setBusy(true);
    try { if (delta === 1) await apply(step); } catch (e: any) { op.toastMsg(`${tr('Não foi possível salvar', 'No se pudo guardar')}: ${e?.message ?? e}`); }
    setBusy(false);
    if (delta === 1 && step === STEPS.length - 1) return onClose();
    setStep(s => Math.max(0, Math.min(STEPS.length - 1, s + delta)));
  }

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const bibleName = (id: string) => bibles.find(b => b.id === id)?.abbr ?? '';
  const last = step === STEPS.length - 1;

  return (
    <div className="modal-bg sw-bg">
      <div className="sw" role="dialog" aria-label={tr('Configuração inicial', 'Configuración inicial')}>
        <header className="sw-head">
          <b>{tr('Configuração inicial', 'Configuración inicial')}</b>
          <div className="sw-dots" aria-label={`${tr('Passo', 'Paso')} ${step + 1} ${tr('de', 'de')} ${STEPS.length}`}>
            {STEPS.map((s, i) => <button key={s} className={i === step ? 'on' : i < step ? 'done' : ''} title={s} onClick={() => setStep(i)} />)}
          </div>
          <span className="sw-step">{step + 1}/{STEPS.length} · {STEPS[step]}</span>
        </header>

        <div className="sw-body">
          {step === 0 && <>
            <div className="sw-col wide">
              <h3>{tr('Idioma da plataforma', 'Idioma de la plataforma')}</h3>
              <p>{tr('Vale para os menus, os avisos e também para a voz que reconhece as citações.', 'Vale para los menús, los avisos y también para la voz que reconoce las citas.')}</p>
              <div className="sw-themes">
                {LANGS.map(l => (
                  <button key={l.id} className={`sw-theme ${pickLang === l.id ? 'on' : ''}`} style={{ fontSize: 24, fontWeight: 700, padding: '30px 16px', minWidth: 190, whiteSpace: 'nowrap' }} onClick={() => chooseLang(l.id)}>{l.label}</button>
                ))}
              </div>
            </div>
          </>}

          {step === 1 && <>
            <div className="sw-col">
              <h3>{tr('Qual é o nome desta congregação?', '¿Cómo se llama esta congregación?')}</h3>
              <p>{tr('É o nome do perfil: guarda suas músicas, temas e ajustes. Você pode ter vários e trocar pela barra de cima.', 'Es el nombre del perfil: guarda tus canciones, temas y ajustes. Puedes tener varios y cambiar desde la barra de arriba.')}</p>
              <input className="input" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder={tr('Ex.: INJ Central', 'Ej.: INJ Central')} onKeyDown={e => { if (e.key === 'Enter') go(1); }} />
            </div>
            <ul className="sw-side">
              <li>{tr('11 passos curtos, todos podem ser pulados.', '11 pasos cortos, todos se pueden saltar.')}</li>
              <li>{tr('Tudo pode ser mudado depois pelos menus.', 'Todo se cambia después desde los menús.')}</li>
              <li>{tr('Para voltar aqui: Ajuda → Configuração inicial.', 'Para volver aquí: Ayuda → Configuración inicial.')}</li>
            </ul>
          </>}

          {step === 2 && <>
            <div className="sw-col">
              <h3>{tr('Bíblia principal', 'Biblia principal')}</h3>
              <p>{tr('A que é projetada e a que a voz usa para entender as citações.', 'La que se proyecta y la que usa la voz para entender las citas.')}</p>
              <select className="select" value={v1} onChange={e => setV1(e.target.value)}>
                {bibles.map(b => <option key={b.id} value={b.id}>{b.name} ({b.abbr})</option>)}
              </select>
              <h3>{tr('Segunda versão', 'Segunda versión')} <span className="dim">({tr('opcional', 'opcional')})</span></h3>
              <p>{tr('Aparece junto com a primeira, por exemplo português e espanhol.', 'Se muestra junto a la primera, por ejemplo portugués y español.')}</p>
              <select className="select" value={v2 === v1 ? '' : v2} onChange={e => setV2(e.target.value)}>
                <option value="">{tr('Nenhuma', 'Ninguna')}</option>
                {bibles.filter(b => b.id !== v1).map(b => <option key={b.id} value={b.id}>{b.name} ({b.abbr})</option>)}
              </select>
            </div>
            <ul className="sw-side sw-bibles">
              {bibles.map(b => (
                <li key={b.id} className={b.id === v1 ? 'on' : b.id === v2 ? 'on2' : ''} title={tr('Clique: principal · Botão 2: segunda versão', 'Clic: principal · Botón 2: segunda versión')} onClick={() => { setV1(b.id); if (v2 === b.id) setV2(''); }}>
                  <b>{b.abbr}</b> {b.name.replace(/\s*\(internet\)/i, '')} <span className="dim">{b.lang}</span>
                  {b.id !== v1 && <button className="sw-two" onClick={e => { e.stopPropagation(); setV2(v2 === b.id ? '' : b.id); }}>{v2 === b.id ? '✓2' : '2'}</button>}
                </li>
              ))}
              {!bibles.length && <li className="dim">{tr('Carregando versões…', 'Cargando versiones…')}</li>}
              <li className="dim">{tr('Mais versões: Arquivo → Importar Bíblia.', 'Más versiones: Archivo → Importar Biblia.')}</li>
            </ul>
          </>}

          {step === 3 && <>
            <div className="sw-col wide">
              <h3>{tr('Como fica o texto no telão?', '¿Cómo se ve el texto en el telão?')}</h3>
              <div className="sw-themes">
                {starters.map((th, i) => (
                  <button key={th.id} className={`sw-theme ${pick === i ? 'on' : ''}`} onClick={() => setPick(pick === i ? null : i)}>
                    <Stage1080 className="sw-thumb"><Screen state={previewState} opts={{ theme: th, bgRes: 160, showMessage: false }} /></Stage1080>
                    <span>{th.name}</span>
                  </button>
                ))}
              </div>
              <p className="dim">{pick === null ? tr('Sem escolher: fica como está.', 'Sin elegir: se deja como está.') : `«${starters[pick].name}» ${tr('será usado em músicas, Bíblia e textos.', 'se usará en canciones, Biblia y textos.')}`} {tr('Ajuste fino em Tema → Editor de temas.', 'Ajuste fino en Tema → Editor de temas.')}</p>
            </div>
          </>}

          {step === 4 && <>
            <div className="sw-col">
              <h3>{tr('Tela do projetor', 'Pantalla del proyector')}</h3>
              {window.avivo ? <>
                <p>{tr('Escolha a tela do telão e abra-a. Você pode mudar depois em Janelas.', 'Elige la pantalla del telão y ábrela. Puedes cambiarla luego en Ventanas.')}</p>
                <div className="sw-list">
                  {displays.map(d => (
                    <label key={d.id} className={display === d.id ? 'on' : ''}>
                      <input type="radio" name="disp" checked={display === d.id} onChange={() => { setDisplay(d.id); setOpened(false); }} />
                      <span>{d.label}</span><span className="dim">{d.width}×{d.height}{d.primary ? tr(' · principal', ' · principal') : ''}</span>
                    </label>
                  ))}
                  {!displays.length && <div className="dim">{tr('Nenhuma tela encontrada.', 'No se encontraron pantallas.')}</div>}
                </div>
                {displays.length === 1 && <p className="dim">{tr('Só há uma tela: o projetor abrirá por cima. Conecte o projetor e abra este assistente de novo para escolhê-lo.', 'Solo hay una pantalla: el proyector se abrirá encima. Conecta el proyector y vuelve a abrir este asistente para elegirlo.')}</p>}
              </> : <>
                <p>{tr('No navegador não dá para escolher a tela sozinho. Janelas → Projetor abre uma janela: arraste-a para o telão e aperte F11 para tela cheia.', 'En el navegador no se puede elegir pantalla sola. Ventanas → Proyector abre una ventana: arrástrala al telão y pulsa F11 para pantalla completa.')}</p>
              </>}
              <div className="row"><button className="btn primary" onClick={openProjector} disabled={!!window.avivo && display === null}>{opened ? tr('Abrir de novo', 'Abrir de nuevo') : tr('Abrir projetor', 'Abrir proyector')}</button>{opened && <span className="sw-ok">{tr('Aberto', 'Abierto')}</span>}</div>
            </div>
            <ul className="sw-side">
              <li>{tr('Palco (letra para a equipe) e OBS abrem do mesmo jeito em Janelas.', 'Escenario (letra para el equipo) y OBS se abren igual desde Ventanas.')}</li>
              <li>{tr('NDI para vídeo: Janelas → Saídas NDI.', 'NDI para video: Ventanas → Salidas NDI.')}</li>
            </ul>
          </>}

          {step === 5 && <>
            <div className="sw-col">
              <h3>{tr('Microfone para a voz', 'Micrófono para la voz')}</h3>
              <p>{tr('A voz detecta as citações que o pregador diz e passa os versículos ao lê-los. Funciona sem internet.', 'La voz detecta las citas que dice el predicador y pasa los versículos al leerlos. Funciona sin internet.')}</p>
              <MicSelect onChange={setDev} />
              <div className="sw-test">
                <span className="mic-meter big"><i style={{ width: `${Math.round(meter.level * 100)}%` }} /></span>
                <button className="btn sm" disabled={!!test && !test.verdict} onClick={() => { meter.resetPeak(); setTest({ left: 3 }); }}>
                  {test && !test.verdict ? `${tr('Fale…', 'Habla…')} ${test.left}` : tr('Testar 3 segundos', 'Probar 3 segundos')}
                </button>
              </div>
              {meter.error && <div className="mic-note err">{meter.error}</div>}
              {test?.verdict && <div className={`sw-verdict ${test.verdict.ok ? 'ok' : 'bad'}`}>{test.verdict.text}</div>}
            </div>
            <ul className="sw-side">
              <li>{tr('Fale normal, como o pregador, enquanto o teste roda.', 'Habla normal, como el predicador, mientras corre la prueba.')}</li>
              <li>{tr('O navegador pede permissão na primeira vez.', 'Se pide permiso al navegador la primera vez.')}</li>
              <li>{tr('Se desconectarem, usa-se o padrão e você é avisado.', 'Si lo desconectan, se usa el predeterminado y se avisa.')}</li>
            </ul>
          </>}

          {step === 6 && <>
            <div className="sw-col">
              <h3>{tr('Músicas', 'Canciones')}</h3>
              <p>{tr('Importe letras que você já tenha (.txt, .xml, .json, ProPresenter) ou comece com a biblioteca vazia e crie em Novo → Música.', 'Importa letras que ya tengas (.txt, .xml, .json, ProPresenter) o empieza con la biblioteca vacía y crea desde Nuevo → Canción.')}</p>
              <div className="row">
                <button className="btn primary" onClick={() => window.dispatchEvent(new Event('avivo:import-songs'))}>{tr('Importar músicas…', 'Importar canciones…')}</button>
                <button className="btn" onClick={() => setStep(7)}>{tr('Começar vazio', 'Empezar vacío')}</button>
              </div>
              <p className="sw-count"><b>{op.songs.length}</b> {op.songs.length === 1 ? tr('música', 'canción') : tr('músicas', 'canciones')} {tr('neste perfil', 'en este perfil')}</p>
            </div>
            <ul className="sw-side">
              <li>{tr('Duplicadas: pergunta se deve substituir ou copiar.', 'Duplicadas: te pregunta si reemplazar o copiar.')}</li>
              <li>{tr('Backup do Holyrics (.hbac): Arquivo → Importar fundos.', 'Backup de Holyrics (.hbac): Archivo → Importar fondos.')}</li>
            </ul>
          </>}

          {step === 10 && <>
            <div className="sw-col">
              <h3>{tr('Tudo pronto', 'Todo listo')}</h3>
              <dl className="sw-sum">
                <dt>{tr('Congregação', 'Congregación')}</dt><dd>{name.trim() || profile?.name || '—'}</dd>
                <dt>{tr('Bíblia', 'Biblia')}</dt><dd>{bibleName(v1) || '—'}{v2 && v2 !== v1 ? ` + ${bibleName(v2)}` : ''}</dd>
                <dt>{tr('Texto', 'Texto')}</dt><dd>{pick !== null ? starters[pick].name : tr('sem mudanças', 'sin cambios')}</dd>
                <dt>{tr('Projetor', 'Proyector')}</dt><dd>{opened ? tr('aberto', 'abierto') : tr('não aberto', 'sin abrir')}</dd>
                <dt>{tr('Microfone', 'Micrófono')}</dt><dd>{op.settings.voiceDevice?.label || tr('padrão', 'predeterminado')}</dd>
                <dt>{tr('Músicas', 'Canciones')}</dt><dd>{op.songs.length}</dd>
                <dt>{tr('Letra', 'Letra')}</dt><dd>{op.settings.lineWrap === false ? tr('sem quebra de linha', 'sin salto de línea') : tr('com quebra de linha', 'con salto de línea')} · {op.settings.uppercase ? tr('MAIÚSCULAS', 'MAYÚSCULAS') : tr('normal', 'normal')}</dd>
                <dt>{tr('Cor', 'Color')}</dt><dd>{UI_THEMES.find(t => t.id === uiTheme)?.name}</dd>
              </dl>
            </div>
            <ul className="sw-side tips">
              <li>{tr('Na Bíblia digite', 'En la Biblia escribe')} <kbd>jo 3 16</kbd> {tr('e aperte', 'y pulsa')} <kbd>Enter</kbd>.</li>
              <li><kbd>Ctrl</kbd>+<kbd>B</kbd> {tr('abre a Bíblia.', 'abre la Biblia.')}</li>
              <li>{tr('Botão de microfone na Bíblia para a voz.', 'Botón de micrófono en la Biblia para la voz.')}</li>
              <li>{tr('Ajuda → Atalhos de teclado para o resto.', 'Ayuda → Atajos de teclado para el resto.')}</li>
            </ul>
          </>}
          {step === 7 && <>
            <div className="sw-col wide">
              <h3>{tr('Quebra de linha automática', 'Salto de línea automático')}</h3>
              <p>{tr('Linha comprida: passa para a de baixo, ou fica inteira e a letra diminui?', 'Línea larga: ¿pasa a la de abajo, o queda entera y la letra se achica?')}</p>
              <div className="sw-themes two">
                {([true, false] as const).map(wrap => (
                  <button key={String(wrap)} className={`sw-theme ${(op.settings.lineWrap !== false) === wrap ? 'on' : ''}`} onClick={() => op.saveSettings({ lineWrap: wrap })}>
                    <Stage1080 className="sw-thumb"><Screen state={wrapState} opts={{ bgRes: 160, showMessage: false, textStyle: { noWrap: !wrap, uppercase: op.settings.uppercase } }} /></Stage1080>
                    <span>{wrap ? tr('Com quebra', 'Con salto') : tr('Sem quebra', 'Sin salto')}</span>
                  </button>
                ))}
              </div>
            </div>
          </>}

          {step === 8 && <>
            <div className="sw-col wide">
              <h3>{tr('Exibir a letra em maiúsculas?', '¿Mostrar la letra en mayúsculas?')}</h3>
              <div className="sw-themes two">
                {([false, true] as const).map(up => (
                  <button key={String(up)} className={`sw-theme ${!!op.settings.uppercase === up ? 'on' : ''}`} onClick={() => op.saveSettings({ uppercase: up })}>
                    <Stage1080 className="sw-thumb"><Screen state={wrapState} opts={{ bgRes: 160, showMessage: false, textStyle: { uppercase: up, noWrap: op.settings.lineWrap === false } }} /></Stage1080>
                    <span>{up ? tr('MAIÚSCULAS', 'MAYÚSCULAS') : tr('Normal', 'Normal')}</span>
                  </button>
                ))}
              </div>
            </div>
          </>}

          {step === 9 && <>
            <div className="sw-col wide">
              <h3>{tr('Cor do Avivo', 'Color de Avivo')}</h3>
              <p>{tr('Escolha a sua. Dá para trocar depois em Ferramentas → Cor da interface.', 'Elige la tuya. Se cambia después en Herramientas → Color de la interfaz.')}</p>
              <div className="sw-themes">
                {UI_THEMES.map(th => (
                  <button key={th.id} className={`sw-theme ${uiTheme === th.id ? 'on' : ''}`} onClick={() => chooseUi(th.id)}>
                    <span className="sw-ui" style={{ background: th.swatch[0] }}>
                      <i style={{ background: th.swatch[1] }} /><i style={{ background: th.swatch[1], opacity: 0.7 }} /><b style={{ background: th.swatch[2] }} />
                    </span>
                    <span>{th.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </>}
        </div>

        <footer className="sw-foot">
          <button className="sw-skip" onClick={onClose}>{tr('Pular configuração', 'Omitir configuración')}</button>
          <span className="grow" />
          <button className="btn" onClick={() => go(-1)} disabled={step === 0 || busy}>{tr('Voltar', 'Atrás')}</button>
          <button className={`btn ${last ? 'gold' : 'primary'}`} onClick={() => go(1)} disabled={busy}>{last ? tr('Concluir', 'Terminar') : tr('Próximo', 'Siguiente')}</button>
        </footer>
      </div>
    </div>
  );
}
