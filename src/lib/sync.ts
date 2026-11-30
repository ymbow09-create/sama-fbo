import { collection, getDocs } from 'firebase/firestore'
import { db } from './firebase'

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

async function syncCollection(uid: string, storageKey: string, collectionName: string): Promise<void> {
  const collectionRef = collection(db, 'users', uid, collectionName)
  const snapshot = await getDocs(collectionRef)
  const cloudItems: StoredItem[] = snapshot.docs.map((document) => ({ ...document.data(), id: document.id }))
  localStorage.setItem(storageKey, JSON.stringify(cloudItems))
}

export async function syncUserData(uid: string): Promise<void> {
  if (!uid) throw new Error('Utilisateur non authentifié.')
  const previousOwner = localStorage.getItem(OWNER_KEY)
  for (const item of collections) {
    if (localStorage.getItem(OWNER_KEY) !== previousOwner) {
      throw new Error('Le compte a changé pendant la synchronisation.')
    }
    await syncCollection(uid, item.storageKey, item.collectionName)
  }
  localStorage.setItem(OWNER_KEY, uid)
}
