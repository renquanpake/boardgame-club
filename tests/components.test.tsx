import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthPage } from '@/pages/AuthPage'
import { QuickPhraseBar } from '@/components/GameOverlay'
import { useStore } from '@/store/useStore'
import { gameThemes } from '@/design-system/tokens'
import type { GameThemeId } from '@/design-system/tokens'

function renderWithRouter(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('Game naming — no style words in name', () => {
  const expectedNames: Record<GameThemeId, string> = {
    dou: '斗地主',
    uno: 'UNO',
    avalon: '阿瓦隆',
    spy: '谁是卧底',
    liar: '骗子酒馆',
  }

  const forbiddenWords = ['中式', '美式', '中世纪', '现代', '阴暗潮湿', '派对']

  it('every game name is clean', () => {
    for (const id of Object.keys(gameThemes) as GameThemeId[]) {
      const name = gameThemes[id].name
      expect(name).toBe(expectedNames[id])
      for (const word of forbiddenWords) {
        expect(name).not.toContain(word)
      }
    }
  })

  it('every game has a styleLabel separate from name', () => {
    for (const id of Object.keys(gameThemes) as GameThemeId[]) {
      const theme = gameThemes[id]
      expect(theme).toHaveProperty('styleLabel')
      expect(theme.styleLabel.length).toBeGreaterThan(0)
      // styleLabel should not equal name
      expect(theme.styleLabel).not.toBe(theme.name)
    }
  })

  it('no game name starts with a style prefix', () => {
    for (const id of Object.keys(gameThemes) as GameThemeId[]) {
      const name = gameThemes[id].name
      for (const word of forbiddenWords) {
        expect(name.startsWith(word)).toBe(false)
      }
    }
  })
})

describe('AuthPage', () => {
  beforeEach(() => {
    useStore.setState({
      user: null,
      sessionRestored: true,
      sessionLoading: false,
    })
  })

  it('renders login form by default', () => {
    renderWithRouter(<AuthPage />)
    expect(screen.getByText('上车')).toBeInTheDocument()
    expect(screen.getByLabelText('账号')).toBeInTheDocument()
    expect(screen.getByLabelText('密码')).toBeInTheDocument()
  })

  it('switches to register mode', () => {
    renderWithRouter(<AuthPage />)
    fireEvent.click(screen.getByText('注册'))
    expect(screen.getByText('注册并上车')).toBeInTheDocument()
    expect(screen.getByLabelText('昵称')).toBeInTheDocument()
    expect(screen.getByText('确认密码')).toBeInTheDocument()
  })

  it('shows error on empty submit', async () => {
    renderWithRouter(<AuthPage />)
    fireEvent.click(screen.getByText('上车'))
    await waitFor(() => {
      expect(screen.getByText('请填写所有字段')).toBeInTheDocument()
    })
  })

  it('can toggle password visibility', () => {
    renderWithRouter(<AuthPage />)
    const passwordInput = screen.getByLabelText('密码')
    expect(passwordInput).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByLabelText('显示密码'))
    expect(passwordInput).toHaveAttribute('type', 'text')
  })
})

describe('Store - Auth flow', () => {
  beforeEach(() => {
    useStore.setState({
      user: null,
      sessionRestored: true,
      sessionLoading: false,
    })
  })

  it('signs in with demo account', async () => {
    const { signIn } = useStore.getState()
    const res = await signIn('demo', 'demo123')
    expect(res.ok).toBe(true)
    expect(useStore.getState().user).not.toBeNull()
  })

  it('fails with wrong password', async () => {
    const { signIn } = useStore.getState()
    const res = await signIn('alice', 'wrong')
    expect(res.ok).toBe(false)
    expect(res.error).toBe('password-wrong')
  })

  it('fails with non-existent account', async () => {
    const { signIn } = useStore.getState()
    const res = await signIn('nobody', '123456')
    expect(res.ok).toBe(false)
    expect(res.error).toBe('account-not-found')
  })
})

describe('Store - Profile update', () => {
  beforeEach(async () => {
    useStore.setState({
      user: null,
      sessionRestored: true,
      sessionLoading: false,
    })
    const { signIn } = useStore.getState()
    await signIn('demo', 'demo123')
  })

  it('updates nickname and avatarId', async () => {
    const { updateProfile } = useStore.getState()
    const res = await updateProfile('新昵称', 'fox')
    expect(res.ok).toBe(true)
    expect(useStore.getState().user?.nickname).toBe('新昵称')
    expect(useStore.getState().user?.avatarId).toBe('fox')
  })

  it('rejects empty nickname', async () => {
    const { updateProfile } = useStore.getState()
    const res = await updateProfile('  ', 'cat')
    expect(res.ok).toBe(false)
  })

  it('rejects nickname shorter than 2 chars', async () => {
    const { updateProfile } = useStore.getState()
    const res = await updateProfile('一', 'cat')
    expect(res.ok).toBe(false)
  })

  it('rejects nickname longer than 12 chars', async () => {
    const { updateProfile } = useStore.getState()
    const res = await updateProfile('这是一个超过十二个字符的昵称', 'cat')
    expect(res.ok).toBe(false)
  })

  it('persists to localStorage', async () => {
    const { updateProfile } = useStore.getState()
    await updateProfile('持久昵称', 'bear')
    const saved = localStorage.getItem('bgc_profile')
    expect(saved).not.toBeNull()
    const parsed = JSON.parse(saved!)
    expect(parsed.nickname).toBe('持久昵称')
    expect(parsed.avatarId).toBe('bear')
  })
})

describe('Store - Room flow', () => {
  beforeEach(async () => {
    useStore.setState({
      user: null,
      sessionRestored: true,
      sessionLoading: false,
    })
    const { signIn } = useStore.getState()
    await signIn('demo', 'demo123')
  })

  it('creates a room with 6-digit code', async () => {
    const { createRoom } = useStore.getState()
    const room = await createRoom('dou')
    expect(room).not.toBeNull()
    expect(room!.code).toHaveLength(6)
    expect(room!.code).toMatch(/^[A-Z2-9]{6}$/)
    expect(room!.gameId).toBe('dou')
    expect(room!.seats[0].userId).not.toBeNull()
    expect(room!.seats[0].isHost).toBe(true)
  })

  it('joins a room by code', async () => {
    const { createRoom, signOut, signIn, joinRoom } = useStore.getState()
    const room = await createRoom('uno')
    expect(room).not.toBeNull()

    const res = await joinRoom(room!.code)
    expect(res.ok).toBe(true)
    expect(res.room).not.toBeNull()
  })

  it('fails to join with non-existent code', async () => {
    const { joinRoom } = useStore.getState()
    const res = await joinRoom('ABCDE2')
    expect(res.ok).toBe(false)
    expect(res.error).toBe('room-not-found')
  })
})

describe('Store - Social flow', () => {
  beforeEach(async () => {
    useStore.setState({
      user: null,
      sessionRestored: true,
      sessionLoading: false,
    })
    const { signIn } = useStore.getState()
    await signIn('demo', 'demo123')
  })

  it('searches for users', async () => {
    const { refreshSocial, sendFriendRequest } = useStore.getState()
    await refreshSocial()

    const { mockPorts } = await import('@/game-runtime/mockAdapter')
    const results = await mockPorts.social.searchUsers('grace')
    expect(results.length).toBeGreaterThan(0)
    expect(results[0].user.account).toBe('grace')
  })

  it('can accept friend request', async () => {
    const { refreshSocial, acceptFriendRequest, friendRequests } = useStore.getState()
    await refreshSocial()

    const initialCount = useStore.getState().friendRequests.length
    if (initialCount > 0) {
      const reqId = useStore.getState().friendRequests[0].id
      await acceptFriendRequest(reqId)
      expect(useStore.getState().friendRequests.length).toBe(initialCount - 1)
    }
  })
})

describe('Room code generation', () => {
  it('generates valid 6-digit codes', async () => {
    const { generateRoomCode } = await import('@/game-runtime/fixtures')
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode(i * 1000)
      expect(code).toHaveLength(6)
      expect(code).toMatch(/^[A-Z2-9]{6}$/)
      expect(code).not.toMatch(/[0O1IL]/)
    }
  })

  it('generates deterministic codes with same seed', async () => {
    const { generateRoomCode } = await import('@/game-runtime/fixtures')
    const code1 = generateRoomCode(12345)
    const code2 = generateRoomCode(12345)
    expect(code1).toBe(code2)
  })
})

describe('QuickPhraseBar — phrase bubbles follow the newest event', () => {
  beforeEach(() => {
    useStore.setState({
      user: { id: 'me', nickname: '我', avatarId: 'cat', account: 'me' },
      currentRoom: {
        id: 'room1',
        code: 'ABC234',
        gameId: 'dou',
        hostId: 'me',
        seats: [
          { index: 0, userId: 'me', nickname: '我', avatarId: 'cat', isHost: true, isReady: true, isBot: false },
          { index: 1, userId: 'friend', nickname: '好友', avatarId: 'cat', isHost: false, isReady: true, isBot: false },
        ],
        maxPlayers: 3,
        status: 'waiting',
        isPublic: false,
        createdAt: Date.now(),
        settings: {},
      },
      gameEvents: [],
      settings: { quickPhrasesEnabled: true, muted: true, reduceMotion: true },
    } as never)
  })

  it('shows the newest phrase even when an older one is stale', async () => {
    const { container } = renderWithRouter(<QuickPhraseBar />)
    const now = Date.now()
    act(() => {
      useStore.setState({ gameEvents: [phraseEvent('evt-old', '让我想想', now - 6000)] })
    })
    act(() => {
      useStore.setState({
        gameEvents: [
          phraseEvent('evt-old', '让我想想', now - 6000),
          phraseEvent('evt-new', '好牌！', now),
        ],
      })
    })
    const bubbles = container.querySelector('.quick-phrase-bubbles')
    expect(bubbles?.textContent).toContain('好牌！')
    expect(bubbles?.textContent).not.toContain('让我想想')
  })

  it('does not echo my own phrases back as bubbles', async () => {
    const { container } = renderWithRouter(<QuickPhraseBar />)
    act(() => {
      useStore.setState({ gameEvents: [phraseEvent('evt-mine', '厉害', Date.now(), 'me')] })
    })
    await new Promise((r) => setTimeout(r, 60))
    expect(container.querySelector('.quick-phrase-bubbles')?.textContent ?? '').not.toContain('厉害')
  })
})

function phraseEvent(id: string, text: string, timestamp: number, userId = 'friend') {
  return { id, text, type: 'phrase' as const, userId, timestamp }
}
