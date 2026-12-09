import crypto from 'crypto'

// ---------- Password hashing (scrypt) ----------

const SCRYPT_KEYLEN = 64
const SCRYPT_SALTLEN = 16
const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(SCRYPT_SALTLEN)
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P,
    maxmem: 128 * SCRYPT_N * SCRYPT_R * 2,
  })
  // Format: scrypt:N:r:p:saltHex:hashHex
  return `scrypt:${SCRYPT_N}:${SCRYPT_R}:${SCRYPT_P}:${salt.toString('hex')}:${derived.toString('hex')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split(':')
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false
    const N = parseInt(parts[1])
    const r = parseInt(parts[2])
    const p = parseInt(parts[3])
    const salt = Buffer.from(parts[4], 'hex')
    const expectedHash = Buffer.from(parts[5], 'hex')
    const derived = crypto.scryptSync(password, salt, expectedHash.length, {
      N, r, p, maxmem: 128 * N * r * 2,
    })
    return crypto.timingSafeEqual(derived, expectedHash)
  } catch {
    return false
  }
}

// ---------- Token generation ----------

export function generateToken(): string {
  return `tk_${crypto.randomBytes(32).toString('hex')}`
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`
}

// ---------- Rate limiter (in-memory, sliding window) ----------

interface RateBucket {
  count: number
  resetAt: number
}

const rateBuckets: Map<string, RateBucket> = new Map()

export function rateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now()
  const bucket = rateBuckets.get(key)
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterMs: 0 }
  }
  if (bucket.count >= maxRequests) {
    return { allowed: false, retryAfterMs: bucket.resetAt - now }
  }
  bucket.count++
  return { allowed: true, retryAfterMs: 0 }
}

// Rate limit configs
export const RATE_LIMITS = {
  login: { max: 30, window: 60_000 },        // 30 per minute
  register: { max: 30, window: 60_000 },      // 30 per minute
  search: { max: 30, window: 60_000 },         // 30 per minute
  joinRoom: { max: 20, window: 60_000 },       // 20 per minute
  invite: { max: 20, window: 60_000 },         // 20 per minute
}

export function checkRateLimit(category: string, identifier: string): { allowed: boolean; retryAfterMs: number } {
  // Skip rate limiting in test mode — allows rapid test setup without weakening production validation
  if (process.env.BGC_TEST_MODE === 'true') return { allowed: true, retryAfterMs: 0 }
  const config = RATE_LIMITS[category as keyof typeof RATE_LIMITS]
  if (!config) return { allowed: true, retryAfterMs: 0 }
  return rateLimit(`${category}:${identifier}`, config.max, config.window)
}

/** Reset all rate limit buckets — intended for test setup only */
export function resetRateLimits(): void {
  rateBuckets.clear()
}

// ---------- Input validation ----------

const ACCOUNT_REGEX = /^[a-zA-Z0-9_]{2,20}$/
const NICKNAME_REGEX = /^[\u4e00-\u9fa5a-zA-Z0-9_]{2,12}$/
const ROOM_CODE_REGEX = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/

export function validateAccount(account: string): boolean {
  return ACCOUNT_REGEX.test(account)
}

export function validateNickname(nickname: string): boolean {
  const trimmed = nickname.trim()
  return NICKNAME_REGEX.test(trimmed)
}

export function validatePassword(password: string): boolean {
  return password.length >= 4 && password.length <= 100
}

export function validateRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code.toUpperCase())
}

// ---------- Session expiry ----------

export const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000 // 7 days

export function isSessionExpired(createdAt: number): boolean {
  return Date.now() - createdAt > SESSION_MAX_AGE
}
