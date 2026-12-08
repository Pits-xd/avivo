// Versión web: guardado en el navegador (IndexedDB). Lo usan el service worker y el worker del vivo.
// Un solo almacén clave→valor; las claves llevan el perfil: "p123/song/s456".

const DB = 'avivo-web';
const STORE = 'kv';
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => { opening = null; rej(r.error); };
  }));
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then(db => new Promise<T>((res, rej) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => res(req ? req.result : (undefined as T));
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}

export const kv = {
  get: <T>(key: string) => tx<T | undefined>('readonly', s => s.get(key)),
  set: (key: string, value: unknown) => tx<IDBValidKey>('readwrite', s => s.put(value, key)).then(() => {}),
  del: (key: string) => tx<undefined>('readwrite', s => s.delete(key)).then(() => {}),
  /** Todos los valores cuyas claves empiezan con `prefix`. */
  list: <T>(prefix: string) => tx<T[]>('readonly', s => s.getAll(IDBKeyRange.bound(prefix, prefix + '￿'))),
  keys: (prefix: string) => tx<IDBValidKey[]>('readonly', s => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '￿'))),
};
