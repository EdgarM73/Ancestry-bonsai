const databaseName = 'ancestry-bonsai-mobile'
const databaseVersion = 3

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains('people')) {
        const people = database.createObjectStore('people', { keyPath: 'id' })
        people.createIndex('name', ['lastName', 'firstName'])
        people.createIndex('birthPlace', 'birthPlace')
      }
      if (!database.objectStoreNames.contains('relationships')) {
        database.createObjectStore('relationships', { keyPath: 'id' })
      }
      for (const name of ['sources', 'citations', 'imports']) {
        if (!database.objectStoreNames.contains(name)) database.createObjectStore(name, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => {
      const database = request.result
      // Eine offene Verbindung würde spätere Umstellungen der Datenbank blockieren.
      database.onversionchange = () => database.close()
      resolve(database)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Bitte andere geöffnete Fenster der App schließen und neu laden.'))
  })
}

export async function readStore<T>(storeName: string): Promise<T[]> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

export async function putStore<T>(storeName: string, value: T): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).put(value)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}

export async function deleteStore(storeName: string, id: string): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).delete(id)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}

/** Schreibt in mehrere Bereiche; bei einem Fehler bleibt alles unverändert. */
export async function putAll(entries: Record<string, unknown[]>): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(Object.keys(entries), 'readwrite')
    for (const [storeName, values] of Object.entries(entries)) {
      const store = transaction.objectStore(storeName)
      for (const value of values) store.put(value)
    }
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    // Zum Beispiel bei vollem Speicher bricht der Browser ohne eigenen Fehler je Eintrag ab.
    transaction.onabort = () => reject(transaction.error ?? new Error('Speichern wurde abgebrochen.'))
  })
}
