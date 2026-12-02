import {
  collection,
  doc,
  getDocs,
  writeBatch,
} from 'firebase/firestore'
import { auth, db } from './firebase'

type CloudItem = { id: string; [key: string]: unknown }

const collections: Record<string, string> = {
  'sama-fbo-products': 'products',
  'sama-fbo-sales': 'sales',
  'sama-fbo-expenses': 'expenses',
  'sama-fbo-invoices': 'invoices',
  'sama-fbo-stock-movements': 'stockMovements',
  'sama-fbo-planning': 'planning',
  'sama-fbo-contacts': 'contacts',
}

const pending = new Map<string, number>()
const queues = new Map<string, Promise<void>>()
const resettingUsers = new Set<string>()

function assertSameUser(uid: string): void {
  if (auth.currentUser?.uid !== uid) {
    throw new Error('La session a changé. Reconnectez-vous.')
  }
}

function enqueueOperation(
  key: string,
  operation: () => Promise<void>,
): Promise<void> {
  const previous = queues.get(key) ?? Promise.resolve()

  const current = previous
    .catch(() => undefined)
    .then(operation)

  queues.set(key, current)

  void current.finally(() => {
    if (queues.get(key) === current) {
      queues.delete(key)
    }
  }).catch(() => undefined)

  return current
}

async function performSave(
  storageKey: string,
  items: CloudItem[],
  uid: string,
): Promise<void> {
  assertSameUser(uid)

  if (resettingUsers.has(uid)) return

  const collectionName = collections[storageKey]
  if (!collectionName) return

  const cloudCollection = collection(db, 'users', uid, collectionName)
  const snapshot = await getDocs(cloudCollection)

  assertSameUser(uid)
  if (resettingUsers.has(uid)) return

  const validItems = items.filter(
    (item) => item && typeof item.id === 'string' && item.id.length > 0,
  )

  const idsToKeep = new Set(validItems.map((item) => item.id))
  const docsToDelete = snapshot.docs.filter(
    (document) => !idsToKeep.has(document.id),
  )

  // Supprime les éléments retirés, par lots sécurisés.
  for (let start = 0; start < docsToDelete.length; start += 450) {
    assertSameUser(uid)
    if (resettingUsers.has(uid)) return

    const batch = writeBatch(db)

    docsToDelete.slice(start, start + 450).forEach((document) => {
      batch.delete(document.ref)
    })

    await batch.commit()
  }

  // Enregistre les éléments actuels.
  for (let start = 0; start < validItems.length; start += 450) {
    assertSameUser(uid)
    if (resettingUsers.has(uid)) return

    const batch = writeBatch(db)

    validItems.slice(start, start + 450).forEach((item) => {
      batch.set(doc(cloudCollection, item.id), item)
    })

    await batch.commit()
  }
}

export async function saveCollectionToCloud(
  storageKey: string,
  items: CloudItem[],
  expectedUid?: string,
): Promise<void> {
  const user = auth.currentUser
  if (!user || !collections[storageKey]) return

  const uid = user.uid
  if (expectedUid && uid !== expectedUid) return
  if (resettingUsers.has(uid)) return

  const itemsToSave = items.map((item) => ({ ...item }))
  const key = `${uid}:${storageKey}`

  return enqueueOperation(key, async () => {
    if (auth.currentUser?.uid !== uid) return
    if (resettingUsers.has(uid)) return

    await performSave(storageKey, itemsToSave, uid)
  })
}

export function scheduleCloudSave(
  storageKey: string,
  items: CloudItem[],
): void {
  const user = auth.currentUser
  if (!user || !collections[storageKey]) return
  if (resettingUsers.has(user.uid)) return

  const uid = user.uid
  const key = `${uid}:${storageKey}`
  const version = (pending.get(key) || 0) + 1
  pending.set(key, version)

  const itemsToSave = items.map((item) => ({ ...item }))

  window.setTimeout(async () => {
    if (pending.get(key) !== version) return
    if (auth.currentUser?.uid !== uid) return
    if (resettingUsers.has(uid)) return

    try {
      await saveCollectionToCloud(storageKey, itemsToSave, uid)
    } catch (error) {
      console.error(`Erreur de sauvegarde ${storageKey} :`, error)
    }
  }, 700)
}

/**
 * Supprime les données métier du compte connecté dans Firestore.
 * Le compte Firebase et les informations de profil/facturation sont conservés.
 */
export async function resetUserWorkspaceInCloud(uid: string): Promise<void> {
  assertSameUser(uid)

  if (resettingUsers.has(uid)) {
    throw new Error('Une réinitialisation est déjà en cours.')
  }

  resettingUsers.add(uid)

  try {
    // Invalide les sauvegardes différées.
    for (const storageKey of Object.keys(collections)) {
      const key = `${uid}:${storageKey}`
      pending.set(key, (pending.get(key) || 0) + 1)
    }

    // Attend la fin des sauvegardes déjà lancées.
    await Promise.all(
      Array.from(queues.entries())
        .filter(([key]) => key.startsWith(`${uid}:`))
        .map(([, operation]) => operation.catch(() => undefined)),
    )

    assertSameUser(uid)

    // Supprime uniquement les sept collections métier.
    for (const collectionName of Object.values(collections)) {
      assertSameUser(uid)

      const collectionRef = collection(db, 'users', uid, collectionName)
      const snapshot = await getDocs(collectionRef)

      for (let start = 0; start < snapshot.docs.length; start += 450) {
        assertSameUser(uid)

        const batch = writeBatch(db)

        snapshot.docs.slice(start, start + 450).forEach((document) => {
          batch.delete(document.ref)
        })

        await batch.commit()
      }
    }
  } finally {
    resettingUsers.delete(uid)
  }
}
