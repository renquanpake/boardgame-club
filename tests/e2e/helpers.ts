/**
 * E2E test helpers for deterministic user registration and login.
 *
 * These helpers ensure tests don't depend on pre-existing persistent data.
 * Users are registered on-demand before being used.
 */

const API = 'http://localhost:3001'

export async function apiCall(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const resp = await fetch(`${API}${path}`, { ...options, headers })
  const text = await resp.text()
  let data: any = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (!resp.ok) {
    throw new Error(`API ${path} 返回 HTTP ${resp.status}: ${JSON.stringify(data)}`)
  }
  return data
}

/**
 * Generate a QA account name that is unique across runs: a fixed slice of
 * Date.now() repeats every ~47s and collides with earlier runs, where the
 * account may already be alice's friend — which hides the "加好友" button.
 */
export function freshQaAccount(prefix = 'qa'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  const stamp = Date.now().toString(36).slice(-4)
  return (prefix + stamp + rand).slice(0, 20)
}

/**
 * Sign in with existing account, or register if account doesn't exist.
 *
 * @param account - Account name (e.g., 'alice', 'grace')
 * @param password - Password (default: '123456')
 * @returns { token, userId, user, wasRegistered }
 */
export async function signinOrRegister(account: string, password = '123456') {
  // Try to sign in first
  try {
    const res = await apiCall('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ account, password }),
    })
    if (res.ok && res.user && res.user.id) {
      return {
        token: res.token,
        userId: res.user.id,
        user: res.user,
        wasRegistered: false,
      }
    }
  } catch (err: any) {
    // Login failed, likely because account doesn't exist
    // Continue to registration
  }

  // Register the account
  const uniqueId = Math.random().toString(36).substring(2, 8)
  // Server rejects nicknames longer than 12 chars — trim so long account
  // names (e.g. 'charlie' + suffix) stay valid.
  const nickname = (account.charAt(0).toUpperCase() + account.slice(1) + uniqueId).slice(0, 12)
  const res = await apiCall('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      account,
      password,
      nickname,
      avatarId: 'cat',
    }),
  })

  if (!res.ok) {
    throw new Error(`注册失败: ${res.error ?? '未知错误'}`)
  }
  if (!res.user || !res.user.id) {
    throw new Error(`注册返回无 user 对象: ${JSON.stringify(res)}`)
  }

  return {
    token: res.token,
    userId: res.user.id,
    user: res.user,
    wasRegistered: true,
  }
}

/**
 * Sign in with existing account (legacy helper).
 * Throws if account doesn't exist or password is wrong.
 */
export async function signin(account: string, password = '123456') {
  const res = await apiCall('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ account, password }),
  })
  if (!res.ok) {
    throw new Error(`登录失败: ${res.error ?? '未知错误'}`)
  }
  if (!res.user || !res.user.id) {
    throw new Error(`登录返回无 user 对象: ${JSON.stringify(res)}`)
  }
  return { token: res.token, userId: res.user.id, user: res.user }
}

/**
 * Register a new account.
 */
export async function register(account: string, password: string, nickname: string) {
  const res = await apiCall('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ account, password, nickname, avatarId: 'cat' }),
  })
  if (!res.ok) {
    throw new Error(`注册失败: ${res.error ?? '未知错误'}`)
  }
  if (!res.user || !res.user.id) {
    throw new Error(`注册返回无 user 对象: ${JSON.stringify(res)}`)
  }
  return { token: res.token, userId: res.user.id, user: res.user }
}