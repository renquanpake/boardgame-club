import fs from 'fs'
import path from 'path'

/**
 * Global setup: clear E2E test data directory before tests.
 * This ensures a clean state with seed data.
 */
export default function globalSetup() {
  const dataDir = path.join(process.cwd(), 'data-e2e')
  if (fs.existsSync(dataDir)) {
    // Remove all files in the data directory
    for (const file of fs.readdirSync(dataDir)) {
      fs.unlinkSync(path.join(dataDir, file))
    }
  } else {
    fs.mkdirSync(dataDir, { recursive: true })
  }
  // Write empty state — server will seed on first start
  fs.writeFileSync(path.join(dataDir, 'state.json'), JSON.stringify({
    users: [], friendships: [], friendRequests: [], rooms: [], gameSessions: []
  }, null, 2))
}
