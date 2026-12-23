// Where saved designs live: IndexedDB in the browser (room for thumbnails and generated models), or memory when the
// browser refuses storage (private windows) and in tests.
import type { Result } from "@tqr/tri-core";
import type { SavedState } from "./share";

export interface DesignRecord {
  id: string;
  name: string;
  state: SavedState;
  /** small picture of the view when it was saved (data URL), if one could be taken */
  thumb: string | null;
  /** the generated sculpture, kept so loading needs no new solve */
  result: { result: Result; links: string[] } | null;
  created: number;
  updated: number;
}

export interface DesignStore {
  /** false when records only last until the page closes */
  durable: boolean;
  /** why records do not last: storage is refused, or another tab holds an older version of it open */
  reason?: "refused" | "blocked";
  all(): Promise<DesignRecord[]>;
  get(id: string): Promise<DesignRecord | undefined>;
  put(record: DesignRecord): Promise<void>;
  remove(id: string): Promise<void>;
}

export function memoryStore(reason: DesignStore["reason"] = "refused"): DesignStore {
  const rows = new Map<string, DesignRecord>();
  return {
    durable: false,
    reason,
    all: async () => [...rows.values()].map((r) => structuredClone(r)),
    get: async (id) => (rows.has(id) ? structuredClone(rows.get(id)!) : undefined),
    put: async (r) => void rows.set(r.id, structuredClone(r)),
    remove: async (id) => void rows.delete(id),
  };
}

const DB = "tqr", TABLE = "designs";

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** another tab still uses an older version of the database, so this one cannot open until it closes */
export class Blocked extends Error {}

function openDb(): Promise<IDBDatabase> {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(TABLE, { keyPath: "id" });
  let blocked = false;
  return new Promise((resolve, reject) => {
    r.onblocked = () => ((blocked = true), reject(new Blocked()));
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      if (blocked) return r.result.close(); // too late: this visit already uses memory
      r.result.onversionchange = () => r.result.close(); // do not block a newer version in another tab
      resolve(r.result);
    };
  });
}

/** settles with the transaction, not the request: only then is the record on disk, and a full disk shows only here */
function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException("aborted", "AbortError"));
  });
}

export async function indexedDbStore(): Promise<DesignStore> {
  const db = await openDb();
  const read = () => db.transaction(TABLE, "readonly").objectStore(TABLE);
  const write = (work: (table: IDBObjectStore) => void) => {
    const tx = db.transaction(TABLE, "readwrite"), done = committed(tx);
    work(tx.objectStore(TABLE));
    return done;
  };
  return {
    durable: true,
    all: () => request(read().getAll() as IDBRequest<DesignRecord[]>),
    get: (id) => request(read().get(id) as IDBRequest<DesignRecord | undefined>),
    put: async (r) => write((table) => table.put(r)),
    remove: async (id) => write((table) => table.delete(id)),
  };
}

/** the browser's storage, or memory (saying why) when it cannot be used */
export async function openStore(): Promise<DesignStore> {
  if (typeof indexedDB === "undefined") return memoryStore();
  try {
    return await indexedDbStore();
  } catch (e) {
    return memoryStore(e instanceof Blocked ? "blocked" : "refused");
  }
}
