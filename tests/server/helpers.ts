import http from 'http'
import net from 'net'
import fs from 'fs'
import path from 'path'
import { spawn, execSync } from 'child_process'

let serverProcess: ReturnType<typeof spawn> | null = null
let serverPort = 3999

export interface TestContext {
  baseUrl: string
  port: number
  dataDir: string
}

/** Find a free TCP port */
function findFreePort(start: number = 3990): Promise<number> {
  return new Promise((resolve) => {
    const tryPort = (port: number) => {
      const tester = net.createServer()
      tester.once('error', () => {
        tryPort(port + 1)
      })
      tester.once('listening', () => {
        tester.close(() => resolve(port))
      })
      tester.listen(port, '127.0.0.1')
    }
    tryPort(start)
  })
}

/**
 * Start a fresh server instance with isolated data directory.
 * The server process is started as a child process with BGC_DATA_DIR and PORT env vars.
 * If `existingDataDir` is provided, that directory is reused (for persistence tests).
 */
export async function startTestServer(port: number = 0, existingDataDir?: string): Promise<TestContext> {
  // Use dynamic port if not specified
  if (port === 0) {
    port = await findFreePort(3990)
  }
  const dataDir = existingDataDir ?? path.join(__dirname, '..', '..', 'data-test', `server-${port}`)

  if (!existingDataDir) {
    // Clean up any previous test data
    if (fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true })
    }
    fs.mkdirSync(dataDir, { recursive: true })

    // Write empty state
    fs.writeFileSync(path.join(dataDir, 'state.json'), JSON.stringify({
      users: [], friendships: [], friendRequests: [], rooms: [], gameSessions: []
    }, null, 2))
  }

  serverPort = port

  return new Promise((resolve, reject) => {
    const serverCwd = path.join(__dirname, '..', '..', 'server')
    const isWin = process.platform === 'win32'
    // Use the direct tsx binary from node_modules/.bin for faster startup on all platforms
    const tsxBin = path.join(serverCwd, 'node_modules', '.bin', isWin ? 'tsx.cmd' : 'tsx')
    const cmd = tsxBin
    const args = ['src/main.ts']
    serverProcess = spawn(cmd, args, {
      cwd: serverCwd,
      env: {
        ...process.env,
        PORT: String(port),
        BGC_DATA_DIR: dataDir,
        BGC_TEST_MODE: 'true',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: isWin,
    })

    let started = false
    const timeout = setTimeout(() => {
      if (!started) {
        reject(new Error('Server failed to start within 15s'))
        stopTestServer()
      }
    }, 15000)

    serverProcess.stdout?.on('data', (data: Buffer) => {
      const text = data.toString()
      if (text.includes('运行在') && !started) {
        started = true
        clearTimeout(timeout)
        // Give it a small grace period
        setTimeout(() => resolve({
          baseUrl: `http://localhost:${port}`,
          port,
          dataDir,
        }), 200)
      }
    })

    serverProcess.stderr?.on('data', (data: Buffer) => {
      const text = data.toString()
      console.error('[test-server stderr]', text)
      if (text.includes('运行在') && !started) {
        started = true
        clearTimeout(timeout)
        setTimeout(() => resolve({
          baseUrl: `http://localhost:${port}`,
          port,
          dataDir,
        }), 200)
      }
    })

    serverProcess.on('error', (err) => {
      clearTimeout(timeout)
      if (!started) reject(new Error(`Server spawn error: ${err.message}`))
    })

    serverProcess.on('exit', (code) => {
      clearTimeout(timeout)
      if (!started) reject(new Error(`Server exited with code ${code} before starting`))
    })
  })
}

export function stopTestServer() {
  if (serverProcess) {
    const proc = serverProcess
    serverProcess = null
    try {
      // Try graceful shutdown first (allows server to flush pending writes)
      proc.kill('SIGTERM')
      // Force kill after 3 seconds if still alive (enough time for debounce + flush)
      setTimeout(() => {
        try {
          if (process.platform === 'win32') {
            execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' })
          } else {
            proc.kill('SIGKILL')
          }
        } catch { /* process already exited */ }
      }, 3000)
    } catch { /* ignore */ }
  }
}

/** HTTP request helper */
export async function apiCall(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; data: unknown }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`

  // Parse port from baseUrl to ensure correct port after server restart
  const url = new URL(baseUrl)
  const port = parseInt(url.port) || serverPort

  const options: http.RequestOptions = {
    hostname: 'localhost',
    port,
    path,
    method,
    headers,
  }

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode ?? 0, data: JSON.parse(data) })
        } catch {
          resolve({ status: res.statusCode ?? 0, data })
        }
      })
    })
    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

/** Register a user and return token + user */
export async function registerUser(
  baseUrl: string,
  account: string,
  password: string = '123456',
  nickname?: string,
  avatarId: string = 'cat',
): Promise<{ token: string; user: { id: string; account: string; nickname: string } }> {
  const res = await apiCall(baseUrl, 'POST', '/api/auth/signup', {
    account,
    password,
    nickname: nickname ?? account,
    avatarId,
  })
  if (res.status !== 200) {
    throw new Error(`注册失败: HTTP ${res.status} — ${JSON.stringify(res.data)}`)
  }
  const data = res.data as { ok: boolean; user: { id: string; account: string; nickname: string }; token: string; error?: string }
  if (!data.ok) {
    throw new Error(`注册失败: ${data.error}`)
  }
  if (!data.user || !data.user.id) {
    throw new Error(`注册返回无 user 对象: ${JSON.stringify(data)}`)
  }
  return { token: data.token, user: data.user }
}

/** Login a user and return token + user */
export async function loginUser(
  baseUrl: string,
  account: string,
  password: string = '123456',
): Promise<{ token: string; user: { id: string; account: string; nickname: string } }> {
  const res = await apiCall(baseUrl, 'POST', '/api/auth/signin', {
    account,
    password,
  })
  if (res.status !== 200) {
    throw new Error(`登录失败: HTTP ${res.status} — ${JSON.stringify(res.data)}`)
  }
  const data = res.data as { ok: boolean; user: { id: string; account: string; nickname: string }; token: string; error?: string }
  if (!data.ok) {
    throw new Error(`登录失败: ${data.error}`)
  }
  if (!data.user || !data.user.id) {
    throw new Error(`登录返回无 user 对象: ${JSON.stringify(data)}`)
  }
  return { token: data.token, user: data.user }
}

/** Wait for a condition to be true, polling every 100ms */
export async function waitFor(
  fn: () => Promise<boolean>,
  timeoutMs: number = 5000,
  intervalMs: number = 100,
): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return
    await new Promise(r => setTimeout(r, intervalMs))
  }
  throw new Error(`等待条件超时 (${timeoutMs}ms)`)
}
