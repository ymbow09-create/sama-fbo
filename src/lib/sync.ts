import { collection, getDocs } from 'firebase/firestore'
import { auth, db } from './firebase'

type StoredItem = { id: string; [key: string]: unknown }
type SyncMeta = {
  updatedAt?: number
  revision?: number
  deletedAt?: number | null
  deviceId?: string
  conflicts?: Array<{
    capturedAt: number
    reason: string
    data: Record<string, unknown>
  }>
}
type BaselineEntry = {
  hash: string
  updatedAt: number | null
  revision: number
  deletedAt: number | null
}
type Baseline = Record<string, BaselineEntry>

const OWNER_KEY = 'sama-fbo-data-owner'
const BASELINE_PREFIX = 'sama-fbo-sync-baseline-v1'

const collections = [
  { storageKey: 'sama-fbo-products', collectionName: 'products' },
  { storageKey: 'sama-fbo-sales', collectionName: 'sales' },
  { storageKey: 'sama-fbo-expenses', collectionName: 'expenses' },
  { storageKey: 'sama-fbo-invoices', collectionName: 'invoices' },
  { storageKey: 'sama-fbo-stock-movements', collectionName: 'stockMovements' },
  { storageKey: 'sama-fbo-planning', collectionName: 'planning' },
  { storageKey: 'sama-fbo-contacts', collectionName: 'contacts' },
]

function baselineKey(uid: string, storageKey: string): string {
  return `${BASELINE_PREFIX}:${uid}:${storageKey}`
}

function readLocalItems(storageKey: string): StoredItem[] {
  const raw = localStorage.getItem(storageKey)
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(
      `Les données locales de ${storageKey} sont illisibles. Elles n'ont pas été modifiées.`,
    )
  }

  if (!Array.isArray(parsed)) {
    throw new Error(
      `Les données locales de ${storageKey} ne sont pas dans le format attendu. Elles n'ont pas été modifiées.`,
    )
  }

  const valid = parsed.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as StoredItem).id === 'string' &&
      Boolean((item as StoredItem).id),
  )

  if (!valid) {
    throw new Error(
      `Certaines données locales de ${storageKey} sont incomplètes. Elles n'ont pas été modifiées.`,
    )
  }

  return parsed as StoredItem[]
}

function assertSameUser(uid: string): void {
  if (auth.currentUser?.uid !== uid) {
    throw new Error(
      'Le compte a changé pendant la synchronisation. Reconnectez-vous.',
    )
  }
}

function getSyncMeta(item: StoredItem): SyncMeta {
  const value = item._samaSync
  return value && typeof value === 'object' ? (value as SyncMeta) : {}
}

function withoutVolatileSyncFields(item: StoredItem): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...item }
  const meta = getSyncMeta(item)
  const stableMeta: SyncMeta = {
    deletedAt: meta.deletedAt ?? null,
    conflicts: meta.conflicts ?? [],
  }

  if (Object.keys(stableMeta).some((key) => {
    const value = stableMeta[key as keyof SyncMeta]
    return value !== null && value !== undefined &&
      !(Array.isArray(value) && value.length === 0)
  })) {
    copy._samaSync = stableMeta
  } else {
    delete copy._samaSync
  }

  return copy
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    const keys = Object.keys(object).sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

async function hashItem(item: StoredItem): Promise<string> {
  const data = new TextEncoder().encode(stableStringify(withoutVolatileSyncFields(item)))
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function readMetaNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

async function makeBaseline(items: StoredItem[]): Promise<Baseline> {
  const baseline: Baseline = {}
  for (const item of items) {
    const meta = getSyncMeta(item)
    baseline[item.id] = {
      hash: await hashItem(item),
      updatedAt: readMetaNumber(meta.updatedAt),
      revision: readMetaNumber(meta.revision) ?? 0,
      deletedAt: readMetaNumber(meta.deletedAt),
    }
  }
  return baseline
}


function addConflict(
  winner: StoredItem,
  loser: StoredItem,
  reason: string,
): StoredItem {
  const winnerMeta = getSyncMeta(winner)
  const loserData = withoutVolatileSyncFields(loser)
  const existing = Array.isArray(winnerMeta.conflicts) ? winnerMeta.conflicts : []
  const loserHash = stableStringify(loserData)
  const alreadySaved = existing.some(
    (conflict) => stableStringify(conflict.data) === loserHash,
  )
  if (alreadySaved) return winner

  const conflicts = [
    ...existing,
    { capturedAt: Date.now(), reason, data: loserData },
  ].slice(-5)

  return {
    ...winner,
    _samaSync: {
      ...winnerMeta,
      conflicts,
    },
  }
}

function chooseMergedItem(local: StoredItem, cloud: StoredItem): StoredItem | null {
  const localMeta = getSyncMeta(local)
  const cloudMeta = getSyncMeta(cloud)
  const localTime = readMetaNumber(localMeta.updatedAt)
  const cloudTime = readMetaNumber(cloudMeta.updatedAt)
  const localDeleted = readMetaNumber(localMeta.deletedAt)
  const cloudDeleted = readMetaNumber(cloudMeta.deletedAt)

  if (cloudDeleted !== null && (localTime === null || cloudDeleted >= localTime)) {
    return null
  }
  if (localDeleted !== null && (cloudTime === null || localDeleted >= cloudTime)) {
    return null
  }

  const localHash = stableStringify(withoutVolatileSyncFields(local))
  const cloudHash = stableStringify(withoutVolatileSyncFields(cloud))
  if (localHash === cloudHash) {
    return {
      ...cloud,
      ...local,
      _samaSync: {
        ...cloudMeta,
        ...localMeta,
        conflicts: localMeta.conflicts ?? cloudMeta.conflicts ?? [],
      },
    }
  }

  if (localTime !== null && cloudTime !== null && localTime !== cloudTime) {
    return localTime > cloudTime
      ? addConflict(local, cloud, 'Version cloud différente conservée en conflit')
      : addConflict(cloud, local, 'Version locale différente conservée en conflit')
  }

  if (localTime !== null && cloudTime === null) {
    return addConflict(local, cloud, 'Ancienne version cloud sans date conservée en conflit')
  }
  if (cloudTime !== null && localTime === null) {
    return addConflict(cloud, local, 'Ancienne version locale sans date conservée en conflit')
  }

  // Données historiques sans horodatage : conserver le choix local déjà utilisé
  // par SAMA FBO, mais archiver la version cloud dans les métadonnées.
  return addConflict(local, cloud, 'Conflit historique sans date fiable')
}

/**
 * PROTECTION TEMPORAIRE — synchronisation en lecture seule pendant la phase de validation.
 * Elle fusionne les données sans écrire ni supprimer de document Firebase.
 * Un état de référence compact est conservé localement pour préparer
 * la comparaison des créations, modifications et suppressions.
 */
export async function syncUserData(uid: string): Promise<void> {
  if (!uid) throw new Error('Utilisateur non authentifié.')
  assertSameUser(uid)

  const previousOwner = localStorage.getItem(OWNER_KEY)
  const isDifferentAccount = Boolean(previousOwner && previousOwner !== uid)

  const synchronizedData: Array<{
    storageKey: string
    items: StoredItem[]
    baseline: Baseline
  }> = []

  for (const item of collections) {
    assertSameUser(uid)

    const collectionRef = collection(db, 'users', uid, item.collectionName)
    const snapshot = await getDocs(collectionRef)
    assertSameUser(uid)

    const cloudItems: StoredItem[] = snapshot.docs.map((document) => ({
      ...document.data(),
      id: document.id,
    }))
    const localItems = isDifferentAccount ? [] : readLocalItems(item.storageKey)

    const cloudById = new Map(cloudItems.map((stored) => [stored.id, stored]))
    const localById = new Map(localItems.map((stored) => [stored.id, stored]))
    const merged = new Map<string, StoredItem>()

    for (const cloudItem of cloudItems) {
      const cloudMeta = getSyncMeta(cloudItem)
      const cloudIsDeleted = readMetaNumber(cloudMeta.deletedAt) !== null
      const localItem = localById.get(cloudItem.id)

      if (!localItem) {
        if (!cloudIsDeleted) merged.set(cloudItem.id, cloudItem)
        continue
      }

      const selected = chooseMergedItem(localItem, cloudItem)
      if (selected) merged.set(cloudItem.id, selected)
    }

    for (const localItem of localItems) {
      if (cloudById.has(localItem.id)) continue
      const localMeta = getSyncMeta(localItem)
      if (readMetaNumber(localMeta.deletedAt) === null) {
        merged.set(localItem.id, localItem)
      }
    }

    synchronizedData.push({
      storageKey: item.storageKey,
      items: Array.from(merged.values()),
      baseline: await makeBaseline(cloudItems),
    })
  }

  assertSameUser(uid)

  // Toutes les lectures doivent réussir avant de modifier le stockage local.
  for (const entry of synchronizedData) {
    localStorage.setItem(entry.storageKey, JSON.stringify(entry.items))
    localStorage.setItem(
      baselineKey(uid, entry.storageKey),
      JSON.stringify(entry.baseline),
    )
  }

  localStorage.setItem(OWNER_KEY, uid)
}
