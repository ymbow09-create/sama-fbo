import { collection, doc, getDocs, writeBatch } from 'firebase/firestore'
import { auth, db } from './firebase'

type StoredItem = { id: string; [key: string]: unknown }

const OWNER_KEY = 'sama-fbo-data-owner'

const collections = [
  { storageKey: 'sama-fbo-products', collectionName: 'products' },
  { storageKey: 'sama-fbo-sales', collectionName: 'sales' },
  { storageKey: 'sama-fbo-expenses', collectionName: 'expenses' },
  { storageKey: 'sama-fbo-invoices', collectionName: 'invoices' },
  { storageKey: 'sama-fbo-stock-movements', collectionName: 'stockMovements' },
  { storageKey: 'sama-fbo-planning', collectionName: 'planning' },
  { storageKey: 'sama-fbo-contacts', collectionName: 'contacts' },
]

function readLocalItems(storageKey: string): StoredItem[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed.filter(
      (item): item is StoredItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as StoredItem).id === 'string' &&
        Boolean((item as StoredItem).id),
    )
  } catch {
    throw new Error(
      `Les données locales de ${storageKey} sont illisibles. Elles n'ont pas été modifiées.`,
    )
  }
}

function assertSameUser(uid: string): void {
  if (auth.currentUser?.uid !== uid) {
    throw new Error(
      'Le compte a changé pendant la synchronisation. Reconnectez-vous.',
    )
  }
}

async function writeMergedCollection(
  uid: string,
  collectionName: string,
  cloudDocs: { id: string; ref: ReturnType<typeof doc> }[],
  items: StoredItem[],
): Promise<void> {
  const collectionRef = collection(db, 'users', uid, collectionName)
  const idsToKeep = new Set(items.map((item) => item.id))
  const docsToDelete = cloudDocs.filter((item) => !idsToKeep.has(item.id))

  for (let start = 0; start < docsToDelete.length; start += 450) {
    assertSameUser(uid)
    const batch = writeBatch(db)

    docsToDelete.slice(start, start + 450).forEach((item) => {
      batch.delete(item.ref)
    })

    await batch.commit()
  }

  for (let start = 0; start < items.length; start += 450) {
    assertSameUser(uid)
    const batch = writeBatch(db)

    items.slice(start, start + 450).forEach((item) => {
      batch.set(doc(collectionRef, item.id), item)
    })

    await batch.commit()
  }
}

export async function syncUserData(uid: string): Promise<void> {
  if (!uid) {
    throw new Error('Utilisateur non authentifié.')
  }

  assertSameUser(uid)

  const previousOwner = localStorage.getItem(OWNER_KEY)
  const isDifferentAccount = Boolean(previousOwner && previousOwner !== uid)

  // Verrouille immédiatement les données locales sur ce compte.
  // En cas d'interruption, un autre compte ne pourra pas les importer.
  if (!isDifferentAccount) {
    localStorage.setItem(OWNER_KEY, uid)
  }

  const synchronizedData: { storageKey: string; items: StoredItem[] }[] = []

  for (const item of collections) {
    assertSameUser(uid)

    const collectionRef = collection(db, 'users', uid, item.collectionName)
    const snapshot = await getDocs(collectionRef)

    const cloudItems: StoredItem[] = snapshot.docs.map((document) => ({
      ...document.data(),
      id: document.id,
    }))

    // Les données d'un ancien compte ne sont jamais transférées.
    const localItems = isDifferentAccount
      ? []
      : readLocalItems(item.storageKey)

    // Firebase est conservé ; en cas de doublon, le local est prioritaire.
    const merged = new Map<string, StoredItem>()

    cloudItems.forEach((storedItem) => merged.set(storedItem.id, storedItem))
    localItems.forEach((storedItem) => merged.set(storedItem.id, storedItem))

    const mergedItems = Array.from(merged.values())

    await writeMergedCollection(
      uid,
      item.collectionName,
      snapshot.docs.map((document) => ({
        id: document.id,
        ref: document.ref,
      })),
      mergedItems,
    )

    synchronizedData.push({
      storageKey: item.storageKey,
      items: mergedItems,
    })
  }

  assertSameUser(uid)

  // Le stockage local est actualisé après la synchronisation complète.
  synchronizedData.forEach(({ storageKey, items }) => {
    localStorage.setItem(storageKey, JSON.stringify(items))
  })

  localStorage.setItem(OWNER_KEY, uid)
}
