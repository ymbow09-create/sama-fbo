
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import {
  updateProfile,
  type User,
} from 'firebase/auth'
import { db } from './firebase'

export async function ensureUserProfile(
  user: User,
  requestedName?: string,
): Promise<string> {
  const cleanName = requestedName?.trim()

  const displayName =
    cleanName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Utilisateur'

  if (user.displayName !== displayName) {
    await updateProfile(user, { displayName })
  }

  const profileRef = doc(
    db,
    'users',
    user.uid,
    'profile',
    'main',
  )

  const existingProfile = await getDoc(profileRef)

  const profileData: Record<string, unknown> = {
    uid: user.uid,
    displayName,
    email: user.email || '',
    updatedAt: serverTimestamp(),
  }

  if (!existingProfile.exists()) {
    profileData.createdAt = serverTimestamp()
  }

  await setDoc(profileRef, profileData, { merge: true })

  return displayName
}
