import { WhoopError } from './whoop'
import { freshAccessToken } from './whoopSync'

/**
 * Vollständige Kopie aller Whoop Daten, unverändert wie von der Schnittstelle geliefert.
 * Liegt in IndexedDB, weil localStorage für mehrere Jahre zu klein ist.
 */
type Row = Record<string, unknown> & { start?: string; created_at?: string }
const PATHS = { cycles: '/cycle', recoveries: '/recovery', sleeps: '/activity/sleep', workouts: '/activity/workout' } as const
type Kind = keyof typeof PATHS
const KINDS = Object.keys(PATHS) as Kind[]

export interface WhoopArchiveData { savedAt: string; cycles: Row[]; recoveries: Row[]; sleeps: Row[]; workouts: Row[] }

const PAGE       = 25
const MAX_PAGES  = 400                 // rund 10.000 Einträge je Art, schützt vor Endlosschleifen
const MAX_WAITS  = 8
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ── Speicher ──────────────────────────────────────────────────────────────
function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('kalorilo-archiv', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('whoop')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx  = open.result.transaction('whoop', mode)
      const req = run(tx.objectStore('whoop'))
      tx.oncomplete = () => { open.result.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error) }
    }
  })
}
export const loadArchive = () => withStore<WhoopArchiveData | undefined>('readonly', (s) => s.get('alles'))
const saveArchive = (a: WhoopArchiveData) => withStore('readwrite', (s) => s.put(a, 'alles'))

// ── Laden ─────────────────────────────────────────────────────────────────
async function fetchAll(kind: Kind, onCount: (n: number) => void): Promise<Row[]> {
  const rows: Row[] = []
  let next = '', waits = 0, retried = false
  for (let page = 0; page < MAX_PAGES; page++) {
    const qs  = new URLSearchParams({ path: PATHS[kind], limit: String(PAGE), ...(next && { nextToken: next }) })
    const res = await fetch(`/api/whoop-data?${qs}`, { headers: { Authorization: `Bearer ${await freshAccessToken()}` } })
    if (res.status === 429 && waits++ < MAX_WAITS) { await wait(15_000); page--; continue }
    if (res.status === 401 && !retried) { retried = true; await freshAccessToken(true); page--; continue }
    if (!res.ok) throw new WhoopError(res.status, `HTTP ${res.status}`)
    const data = await res.json()
    rows.push(...(data.records ?? []))
    onCount(data.records?.length ?? 0)
    if (!data.next_token || data.next_token === next) return rows
    next = data.next_token
  }
  throw new Error('Es sind mehr Daten da, als die App auf einmal laden kann.')
}

const keyOf = (kind: Kind, r: Row) => String(kind === 'recoveries' ? r.cycle_id : r.id)

/** Neues ergänzt und ersetzt Altes, gelöscht wird nie: nach dem Aboende könnte Whoop weniger liefern. */
export function mergeRows(kind: Kind, old: Row[], fresh: Row[]): Row[] {
  const all = new Map(old.map((r) => [keyOf(kind, r), r]))
  fresh.forEach((r) => all.set(keyOf(kind, r), r))
  const time = (r: Row) => String(r.start ?? r.created_at ?? '')
  return [...all.values()].sort((a, b) => time(a).localeCompare(time(b)))
}

export async function backUpWhoop(onProgress: (total: number) => void): Promise<WhoopArchiveData> {
  let total = 0
  const archive = { savedAt: new Date().toISOString() } as WhoopArchiveData
  const fresh   = {} as Record<Kind, Row[]>
  for (const kind of KINDS) fresh[kind] = await fetchAll(kind, (n) => { total += n; onProgress(total) })
  if (!total) throw new Error('Whoop hat keine Daten geliefert.')
  const old = await loadArchive()
  for (const kind of KINDS) archive[kind] = mergeRows(kind, old?.[kind] ?? [], fresh[kind])
  await saveArchive(archive)
  return archive
}

export const archiveFile = (a: WhoopArchiveData) =>
  new File([JSON.stringify(a)], 'Whoop Archiv.json', { type: 'application/json' })
