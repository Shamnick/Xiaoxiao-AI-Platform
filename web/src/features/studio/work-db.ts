import type { Work } from './work-store'

// Results live in the viewer's own browser: the gateway keeps no gallery and
// provider links expire. Every call degrades to "nothing stored" when the
// browser has no IndexedDB, such as in a private window.
const DATABASE = 'xx-studio'
const WORKS = 'works'
const FILES = 'files'

let opening: Promise<IDBDatabase | null> | undefined

function openDatabase(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DATABASE, 1)
      request.onupgradeneeded = () => {
        const works = request.result.createObjectStore(WORKS, { keyPath: 'id' })
        works.createIndex('userId', 'userId')
        request.result.createObjectStore(FILES)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return opening
}

async function run<T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => IDBRequest<T> | undefined
): Promise<T | undefined> {
  const database = await openDatabase()
  if (!database) return undefined
  return new Promise((resolve) => {
    try {
      const transaction = database.transaction(stores, mode)
      const request = work(transaction)
      transaction.oncomplete = () => resolve(request?.result)
      transaction.onerror = () => resolve(undefined)
      transaction.onabort = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
}

export async function readWorks(userId: number): Promise<Work[]> {
  const works = await run<Work[]>([WORKS], 'readonly', (transaction) =>
    transaction.objectStore(WORKS).index('userId').getAll(userId)
  )
  return works ?? []
}

export async function writeWorks(works: Work[]): Promise<void> {
  await run([WORKS], 'readwrite', (transaction) => {
    const store = transaction.objectStore(WORKS)
    for (const work of works) store.put(work)
    return undefined
  })
}

export async function deleteWorks(ids: string[]): Promise<void> {
  await run([WORKS, FILES], 'readwrite', (transaction) => {
    for (const id of ids) {
      transaction.objectStore(WORKS).delete(id)
      transaction.objectStore(FILES).delete(id)
    }
    return undefined
  })
}

/** Stores a result file and reports whether the browser really kept it. */
export async function writeFile(id: string, file: Blob): Promise<boolean> {
  const key = await run<IDBValidKey>([FILES], 'readwrite', (transaction) =>
    transaction.objectStore(FILES).put(file, id)
  )
  return key === id
}

export async function readFile(id: string): Promise<Blob | undefined> {
  return run<Blob>([FILES], 'readonly', (transaction) =>
    transaction.objectStore(FILES).get(id)
  )
}
