/**
 * Banco de letras de Avivo — Google Apps Script (gratis, sin servidor propio).
 *
 * Deja que el administrador publique, cambie o quite letras del banco desde Avivo,
 * actualizando SIEMPRE el mismo archivo de Drive (el enlace no cambia).
 *
 * INSTALACIÓN (detalle paso a paso en docs/banco-letras.md):
 *  1. script.google.com → Nuevo proyecto → pega este archivo completo.
 *  2. Configuración del proyecto → Propiedades de la secuencia de comandos:
 *       FILE_ID   = id del archivo del banco en Drive (lo que va entre /d/ y /view en su enlace)
 *       ADMIN_KEY = una clave larga que tú inventas (solo la sabrán los administradores)
 *  3. Implementar → Nueva implementación → Aplicación web:
 *       Ejecutar como: Yo · Quién tiene acceso: Cualquier persona
 *  4. Copia la URL que termina en /exec y ponla en Avivo (Banco de letras → Administrador).
 */

/** Responde siempre JSON. */
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Lee el archivo del banco desde Drive. */
function leerBanco_(file) {
  return JSON.parse(file.getBlob().getDataAsString('UTF-8'));
}

/** Ver si el script está vivo y qué trae el banco (sin las canciones). Sirve para "Probar conexión". */
function doGet(e) {
  try {
    var id = PropertiesService.getScriptProperties().getProperty('FILE_ID');
    if (!id) return json_({ ok: false, error: 'falta FILE_ID' });
    var b = leerBanco_(DriveApp.getFileById(id));
    return json_({ ok: true, name: b.name, version: b.version, count: (b.songs || []).length, updatedAt: b.updatedAt });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** Una letra válida: id simple, título y secciones. */
function esCancion_(s) {
  return !!s && typeof s.id === 'string' && /^[\w-]{1,64}$/.test(s.id) && typeof s.title === 'string' && Array.isArray(s.sections);
}

/** Copia de applyBankOps en src/shared/bank.ts (si cambias una, cambia la otra). */
function aplicarOps_(bank, ops, now, name) {
  var songs = (bank.songs || []).slice();
  var applied = 0, skipped = 0;
  for (var k = 0; k < ops.length; k++) {
    var o = ops[k];
    if (o && o.op === 'upsert' && esCancion_(o.song)) {
      // Se quitan los datos propios de cada iglesia antes de guardar.
      var s = {};
      for (var key in o.song) {
        if (['fromBank', 'bank', 'favorite', 'bg', 'themeId'].indexOf(key) < 0) s[key] = o.song[key];
      }
      s.order = Array.isArray(o.song.order) ? o.song.order : [];
      var i = -1;
      for (var j = 0; j < songs.length; j++) if (songs[j].id === s.id) { i = j; break; }
      if (i >= 0) songs[i] = s; else songs.push(s);
      applied++;
    } else if (o && o.op === 'delete' && typeof o.id === 'string' && /^[\w-]{1,64}$/.test(o.id)) {
      songs = songs.filter(function (x) { return x.id !== o.id; });
      applied++;
    } else skipped++;
  }
  songs.sort(function (a, b) { return a.title.localeCompare(b.title, 'pt', { numeric: true }); });
  bank.songs = songs;
  bank.name = name || bank.name;
  bank.version = (Number(bank.version) || 0) + 1;
  bank.updatedAt = now;
  return { bank: bank, applied: applied, skipped: skipped };
}

/**
 * Recibe {key, ops:[{op:'upsert', song} | {op:'delete', id}], name?} como texto plano
 * (text/plain evita la consulta previa de CORS) y actualiza el archivo del banco.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var props = PropertiesService.getScriptProperties();
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var admin = props.getProperty('ADMIN_KEY');
    if (!admin || body.key !== admin) return json_({ ok: false, error: 'clave' });
    var id = props.getProperty('FILE_ID');
    if (!id) return json_({ ok: false, error: 'falta FILE_ID' });
    if (!Array.isArray(body.ops)) return json_({ ok: false, error: 'faltan ops' });

    // Sin operaciones: solo se comprueba la clave (botón "Probar" de Avivo). No se escribe nada.
    if (body.ops.length === 0) {
      var actual = leerBanco_(DriveApp.getFileById(id));
      return json_({ ok: true, check: true, version: actual.version, count: (actual.songs || []).length });
    }

    // Un administrador a la vez: evita que dos publicaciones se pisen.
    lock.waitLock(30000);
    var file = DriveApp.getFileById(id);
    var r = aplicarOps_(leerBanco_(file), body.ops, Date.now(), body.name);
    file.setContent(JSON.stringify(r.bank));
    return json_({ ok: true, version: r.bank.version, count: r.bank.songs.length, applied: r.applied, skipped: r.skipped });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) { /* no se llegó a tomar el candado */ }
  }
}
