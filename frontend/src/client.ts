import { UserManager, WebStorageStateStore } from 'oidc-client-ts'

const env = import.meta.env
const issuer = env.VITE_COGNITO_ISSUER?.replace(/\/$/, '')
const domain = env.VITE_COGNITO_DOMAIN?.replace(/\/$/, '')
const clientId = env.VITE_COGNITO_CLIENT_ID
const base = env.VITE_API_URL?.replace(/\/$/, '')
export const demo = env.DEV && !base && !issuer && !domain && !clientId
export const configured = Boolean(issuer && domain && clientId && base)

export const auth = configured ? new UserManager({
  authority: issuer, client_id: clientId, redirect_uri: location.origin + '/',
  response_type: 'code', scope: 'openid email profile',
  userStore: new WebStorageStateStore({ store: sessionStorage }),
  automaticSilentRenew: true, loadUserInfo: false,
}) : undefined

export async function initialToken() {
  if (demo) return sessionStorage.getItem('studyflow-demo') ?? ''
  if (!auth) return ''
  if (new URLSearchParams(location.search).has('state')) {
    try { return (await auth.signinRedirectCallback()).access_token }
    finally { history.replaceState(null, '', location.pathname) }
  }
  const user = await auth.getUser()
  return user && !user.expired ? user.access_token : ''
}

export async function signOut() {
  sessionStorage.removeItem('studyflow-demo')
  if (auth) {
    await auth.removeUser()
    location.assign(domain + '/logout?' + new URLSearchParams({ client_id: clientId, logout_uri: location.origin + '/' }))
  }
}

export function api(token: string) {
  return async <T,>(url: string, method = 'GET', body?: object): Promise<T> => {
    const response = await fetch((demo ? '/demo-api' : base) + url, {
      method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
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
