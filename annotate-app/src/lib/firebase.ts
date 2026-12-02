import { initializeApp } from 'firebase/app'
import { getAuth, signInAnonymously } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore/lite'

const app = initializeApp({
  apiKey: 'AIzaSyC_nGZYVxu6g9aIRW5lPu9hKM5lI_tEtWk',
  authDomain: 'human-ai-exercise.firebaseapp.com',
  projectId: 'human-ai-exercise',
  storageBucket: 'human-ai-exercise.firebasestorage.app',
  messagingSenderId: '71214183055',
  appId: '1:71214183055:web:2a78960ad2b94d054df6fa',
})

export const db = getFirestore(app)
export const auth = getAuth(app)
export async function deviceUser() {
  await auth.authStateReady()
  return auth.currentUser ?? (await signInAnonymously(auth)).user
}
