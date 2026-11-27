import { initializeApp } from 'firebase/app'
import { getAuth, onIdTokenChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut as firebaseSignOut } from 'firebase/auth'

const env = import.meta.env
const base = env.VITE_API_URL?.replace(/\/$/, '')
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}
export const demo = env.DEV && !base && !firebaseConfig.apiKey
export const configured = Boolean(base && firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId)
export const auth = configured ? getAuth(initializeApp(firebaseConfig)) : undefined

export function observeToken(callback: (token: string) => void, onError: (error: Error) => void) {
  if (demo) { callback(sessionStorage.getItem('studyflow-demo') ?? ''); return () => {} }
  if (!auth) { callback(''); return () => {} }
  return onIdTokenChanged(auth, async user => {
    try { callback(user ? await user.getIdToken() : '') } catch (error) { onError(error as Error) }
  }, onError)
}
export async function signIn(email: string, password: string) {
  if (!auth) throw new Error('Thiếu cấu hình Firebase.')
  await signInWithEmailAndPassword(auth, email, password)
}
export async function signUp(email: string, password: string, fullName: string) {
  if (!auth) throw new Error('Thiếu cấu hình Firebase.')
  const trimmed = fullName.trim()
  if (!trimmed) throw new Error('Vui lòng nhập họ và tên.')
  const credential = await createUserWithEmailAndPassword(auth, email, password)
  await updateProfile(credential.user, { displayName: trimmed })
  const token = await credential.user.getIdToken()
  await api(token)('/register', 'POST', { fullName: trimmed, email: email.trim().toLowerCase() })
}
export async function signOut() {
  sessionStorage.removeItem('studyflow-demo')
  if (auth) await firebaseSignOut(auth)
}
export function api(token: string) {
  return async <T,>(url: string, method = 'GET', body?: object): Promise<T> => {
    // Refresh Firebase ID token on every request to avoid using an expired React state token.
    const fresh = auth?.currentUser ? await auth.currentUser.getIdToken() : token
    const response = await fetch((demo ? '/demo-api' : base) + url, {
      method, headers: { Authorization: 'Bearer ' + fresh, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.message ?? (response.status === 401 ? 'Phiên đăng nhập đã hết hạn.' : 'Không kết nối được với API.'))
    return data as T
  }
}
export async function allPages<T>(read: ReturnType<typeof api>, path: string) {
  const items: T[] = []
  let cursor: string | null = null
  do {
    const page: { items: T[]; nextCursor: string | null } = await read(path + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''))
    items.push(...page.items)
    cursor = page.nextCursor
  } while (cursor)
  return items
}
