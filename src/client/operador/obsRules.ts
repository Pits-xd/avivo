import { tr } from '../i18n';
import { DEFAULT_OBS_AUTO, type ObsAutoSettings, type ObsInfo, type OnAirKind } from '../../shared/obsBridge';

/** Orden fijo de las filas de escenas automáticas. */
export const OBS_KINDS: OnAirKind[] = ['song', 'bible', 'text', 'media', 'logo', 'black', 'none', 'countdown'];

export function kindLabel(k: OnAirKind): string {
  switch (k) {
    case 'song': return tr('Música', 'Canción');
    case 'bible': return tr('Bíblia', 'Biblia');
    case 'text': return tr('Texto e avisos', 'Texto y anuncios');
    case 'media': return tr('Vídeo e imagem', 'Video e imagen');
    case 'logo': return tr('Logo', 'Logo');
    case 'black': return tr('Tela preta', 'Pantalla negra');
    case 'none': return tr('Tela limpa', 'Pantalla limpia');
    case 'countdown': return tr('Contagem regressiva', 'Cuenta regresiva');
  }
}

/** Una fila por tipo de contenido; `missing` si la escena guardada ya no existe en OBS. */
export function rulesRows(scenes: string[], cfg: ObsAutoSettings): { kind: OnAirKind; label: string; scene: string; missing: boolean }[] {
  return OBS_KINDS.map(kind => {
    const scene = cfg.rules[kind]?.scene ?? '';
    return { kind, label: kindLabel(kind), scene, missing: !!scene && !scenes.includes(scene) };
  });
}

/** Con más de un OBS conectado: cuántos hay y cuál recibe las órdenes. '' si hay uno solo. */
export function obsManyText(o: ObsInfo): string {
  if (!o.connected || (o.count ?? 1) < 2) return '';
  return o.local
    ? tr(`${o.count} OBS conectados · os comandos vão para o deste PC`, `${o.count} OBS conectados · las órdenes van al de esta PC`)
    : tr(`${o.count} OBS conectados · os comandos vão para um de outro PC`, `${o.count} OBS conectados · las órdenes van a uno de otra PC`);
}

/** Ajustes de escenas automáticas con el interruptor en vivo (obs.autoOn): settings.obsAuto.on se carga una vez y puede estar viejo. */
export function liveObsAuto(saved: Partial<ObsAutoSettings> | undefined, autoOn: boolean): ObsAutoSettings {
  return { ...DEFAULT_OBS_AUTO, ...(saved ?? {}), on: autoOn };
}
