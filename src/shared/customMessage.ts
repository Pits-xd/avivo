/**
 * Mensajes personalizados con variables (como "Mensagem personalizada" de Holyrics):
 * "Atención propietario del vehículo {modelo} {color}, placa {placa}".
 * Cada {variable} se llena en un formulario; puede tener una lista de opciones predefinidas.
 */
export interface MsgTemplate {
  id: string;
  name: string;
  text: string;
  /** Opciones predefinidas por variable (lista desplegable al presentar). */
  options?: Record<string, string[]>;
}

const VAR = /\{([^{}\s]+)\}/g;

/** Variables del texto, sin repetir y en orden de aparición. */
export function extractVars(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(VAR)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** Nombre de variable válido: sin espacios ni llaves. */
export function cleanVarName(name: string): string {
  return name.normalize('NFC').trim().replace(/[\s{}]+/g, '_').replace(/^_+|_+$/g, '');
}

/** Llena el texto. Variable vacía: `blank` (vista previa) o se deja como {variable} si blank es undefined. */
export function fillTemplate(text: string, values: Record<string, string>, blank?: string): string {
  return text.replace(VAR, (whole, name: string) => {
    const v = (values[name] ?? '').trim();
    return v ? v : blank ?? whole;
  });
}

/** Variables sin llenar. */
export function missingVars(text: string, values: Record<string, string>): string[] {
  return extractVars(text).filter(v => !(values[v] ?? '').trim());
}

/** Parte el texto en trozos de texto y de variable (para dibujar la vista previa con las variables resaltadas). */
export function splitTemplate(text: string, values: Record<string, string>): { text: string; variable?: string; filled?: boolean }[] {
  const parts: { text: string; variable?: string; filled?: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(VAR)) {
    if (m.index! > last) parts.push({ text: text.slice(last, m.index) });
    const v = (values[m[1]] ?? '').trim();
    parts.push({ text: v || m[0], variable: m[1], filled: !!v });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Lista de opciones desde un texto (una por línea o separadas por coma/punto y coma). */
export function parseOptions(raw: string): string[] {
  return [...new Set(raw.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean))];
}

/** Plantillas de ejemplo (las que se ven hasta que el operador guarda las suyas). */
export function defaultTemplates(lang: 'pt' | 'es'): MsgTemplate[] {
  return lang === 'pt'
    ? [
      { id: 'def-carro', name: 'Carro', text: 'Atenção proprietário do veículo {modelo} {cor}, placa {placa}: {motivo}', options: { motivo: ['Faróis acesos', 'Está bloqueando a saída', 'Alarme disparado', 'Favor comparecer à entrada'] } },
      { id: 'def-kids', name: 'Chamado kids', text: 'Chamado kids: pais de {nome}, favor comparecer à sala {sala}', options: { sala: ['Kids 1', 'Kids 2', 'Berçário'] } },
    ]
    : [
      { id: 'def-carro', name: 'Carro', text: 'Atención propietario del vehículo {modelo} {color}, placa {placa}: {motivo}', options: { motivo: ['Luces encendidas', 'Está obstruyendo la salida', 'Alarma sonando', 'Favor acercarse a la entrada'] } },
      { id: 'def-kids', name: 'Llamado kids', text: 'Llamado kids: padres de {nombre}, favor acercarse al salón {salon}', options: { salon: ['Kids 1', 'Kids 2', 'Bebés'] } },
    ];
}
