/** 웹 체험판용 저장소. 막혀 있으면 조용히 메모리만 쓴다. */
let dbp: Promise<IDBDatabase> | null = null
const open = () => (dbp ??= new Promise((res, rej) => {
  try {
    const r = indexedDB.open('selah', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('blob') }
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  } catch (e) { rej(e) }
}))
const run = async <T,>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open()
  return new Promise((res, rej) => { const q = fn(db.transaction(store, mode).objectStore(store)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error) })
}
export const idbGetBlob = (k: string) => run<Blob>('blob', 'readonly', (s) => s.get(k))
export const idbPutBlob = (k: string, b: Blob) => run('blob', 'readwrite', (s) => s.put(b, k))
export async function idbLoadAll(): Promise<Record<string, string>> {
  const db = await open()
  return new Promise((res, rej) => {
    const out: Record<string, string> = {}
    const q = db.transaction('kv').objectStore('kv').openCursor()
    q.onsuccess = () => { const c = q.result; if (!c) return res(out); out[String(c.key)] = c.value; c.continue() }
    q.onerror = () => rej(q.error)
  })
}
export async function idbPutMany(entries: Record<string, string | null>) {
  const db = await open()
  return new Promise<void>((res, rej) => {
    const tx = db.transaction('kv', 'readwrite'); const s = tx.objectStore('kv')
    for (const [k, v] of Object.entries(entries)) v == null ? s.delete(k) : s.put(v, k)
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
  })
}
