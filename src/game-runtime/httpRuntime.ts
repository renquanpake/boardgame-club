// Shared, dependency-free runtime helpers used by both the HTTP adapter and the
// realtime WebSocket client. Kept in their own module so `realtime.ts` does not
// statically pull the full `httpAdapter` (and its apiCall + port objects) into
// the mock-mode bundle.

// Backend URL — empty string = same origin (production single-server mode)
const getApiBase = () => {
  const envUrl = (import.meta as any).env?.VITE_API_URL ?? ''
  if (envUrl && !envUrl.includes('localhost')) return envUrl
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    // Remote/tunnel mode: frontend and backend share same origin, no extra port
    return `${window.location.protocol}//${window.location.host}`
  }
  return envUrl || 'http://localhost:3001'
}
export const API_BASE = getApiBase()

const configuredWs = (import.meta as any).env?.VITE_WS_URL ?? ''
export const WS_BASE = typeof window !== 'undefined' && window.location.hostname !== 'localhost'
  ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`
  : (configuredWs || 'ws://localhost:3001/ws')

const TOKEN_KEY = 'bgc_http_token'

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}
export function setToken(t: string | null): void {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { /* ignore */ }
}
