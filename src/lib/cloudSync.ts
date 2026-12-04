import {
  collection,
  getDocs,
} from 'firebase/firestore'
import { auth, db } from './firebase'

type CloudItem = { id: string; [key: string]: unknown }
type BaselineEntry = {
  hash: string
  updatedAt: number | null
  revision: number
  deletedAt: number | null
}
type Baseline = Record<string, BaselineEntry>

const BASELINE_PREFIX = 'sama-fbo-sync-baseline-v1'
const DEBOUNCE_MS = 900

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

function baselineKey(uid: string, storageKey: string): string {
  return `${BASELINE_PREFIX}:${uid}:${storageKey}`
}

function getMeta(item: CloudItem): Record<string, unknown> {
  const value = item._samaSync
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {}
}

function stableValue(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableValue).join(',')}]`
  }
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    const keys = Object.keys(object).sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableValue(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

function stableItem(item: CloudItem): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...item }
  const meta = getMeta(item)
  const stableMeta = {
    deletedAt: meta.deletedAt ?? null,
    conflicts: Array.isArray(meta.conflicts) ? meta.conflicts : [],
  }
  if (
    stableMeta.deletedAt !== null ||
    stableMeta.conflicts.length > 0
  ) {
    copy._samaSync = stableMeta
  } else {
    delete copy._samaSync
  }
  return copy
}

async function hashItem(item: CloudItem): Promise<string> {
  const bytes = new TextEncoder().encode(stableValue(stableItem(item)))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function readBaseline(uid: string, storageKey: string): Baseline {
  const raw = localStorage.getItem(baselineKey(uid, storageKey))
  if (!raw) {
    throw new Error(
      'État de référence absent. La synchronisation reste bloquée pour éviter toute suppression accidentelle.',
    )
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Format incorrect')
    }
    return parsed as Baseline
  } catch {
    throw new Error(
      'État de référence illisible. Aucune écriture Firebase n’a été effectuée.',
    )
  }
}

function enqueue(key: string, operation: () => Promise<void>): Promise<void> {
  const previous = queues.get(key) ?? Promise.resolve()
  const current = previous.catch(() => undefined).then(operation)
  queues.set(key, current)
  void current.finally(() => {
    if (queues.get(key) === current) queues.delete(key)
  }).catch(() => undefined)
  return current
}

/**
 * PROTECTION TEMPORAIRE — MODE DE VALIDATION SANS ÉCRITURE :
 * calcule les changements à envoyer à Firebase, mais n'écrit et ne supprime
 * aucun document. Ce mode permet de vérifier les écarts avant activation.
 */
export async function saveCollectionToCloud(
  storageKey: string,
  items: CloudItem[],
  expectedUid?: string,
): Promise<void> {
  const user = auth.currentUser
  const collectionName = collections[storageKey]
  if (!user || !collectionName) return
  if (expectedUid && user.uid !== expectedUid) return

  const uid = user.uid
  const baseline = readBaseline(uid, storageKey)
  const currentItems = new Map(items.map((item) => [item.id, item]))

  const remoteSnapshot = await getDocs(
    collection(db, 'users', uid, collectionName),
  )
  if (auth.currentUser?.uid !== uid) {
    throw new Error('Le compte a changé. Analyse annulée.')
  }

  const remoteItems = new Map<string, CloudItem>()
  remoteSnapshot.docs.forEach((document) => {
    remoteItems.set(document.id, { ...document.data(), id: document.id })
  })

  let created = 0
  let modified = 0
  let deleted = 0
  let conflicts = 0

  for (const [id, item] of currentItems) {
    const hash = await hashItem(item)
    const base = baseline[id]
    const remote = remoteItems.get(id)
    const remoteHash = remote ? await hashItem(remote) : null

    if (!base) {
      if (remote) conflicts += 1
      else created += 1
      continue
    }

    if (hash !== base.hash) {
      if (remoteHash !== base.hash && remoteHash !== hash) conflicts += 1
      else modified += 1
    }
  }

  for (const id of Object.keys(baseline)) {
    if (!currentItems.has(id)) {
      const remote = remoteItems.get(id)
      const meta = remote ? getMeta(remote) : {}
      if (remote && !meta.deletedAt) deleted += 1
    }
  }

  console.info(
    `[SAMA FBO — simulation sync] ${storageKey}: ` +
    `${created} création(s), ${modified} modification(s), ` +
    `${deleted} suppression(s) à tracer, ${conflicts} conflit(s). ` +
    `Aucune écriture Firebase effectuée.`,
  )
}

export function scheduleCloudSave(
  storageKey: string,
  items: CloudItem[],
): void {
  const user = auth.currentUser
  if (!user || !collections[storageKey]) return

  const uid = user.uid
  const key = `${uid}:${storageKey}`
  const snapshot = items.map((item) => ({ ...item }))

  const previous = pending.get(key)
  if (previous) window.clearTimeout(previous)

  const timer = window.setTimeout(() => {
    pending.delete(key)
    void enqueue(key, () => saveCollectionToCloud(storageKey, snapshot, uid))
      .catch((error) => {
        console.error('[SAMA FBO — simulation sync]', error)
      })
  }, DEBOUNCE_MS)

  pending.set(key, timer)
}

/**
 * La remise à zéro reste désactivée pendant la validation.
 */
export async function resetUserWorkspaceInCloud(_uid: string): Promise<void> {
  throw new Error(
    'La remise à zéro est temporairement désactivée pendant la protection des données. Aucune donnée Firebase n’a été supprimée.',
  )
}
