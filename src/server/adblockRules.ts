/**
 * Excepciones del bloqueador: las ventanas y los archivos del propio Avivo (operador, proyector, palco, NDI, /media)
 * se cargan desde la misma compu. `$document` apaga ahí todo el bloqueo, también el cosmético.
 */
export const AVIVO_EXCEPTIONS = [
  '@@||localhost^$document',
  '@@||127.0.0.1^$document',
  '@@||localhost^',
  '@@||127.0.0.1^',
];
