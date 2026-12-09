import { useState, useCallback, useMemo } from 'react'
import { useStore } from '@/store/useStore'
import type { GameState } from '@/game-runtime/types'
import type { Room } from '@/game-runtime/types'

type Card = Record<string, unknown> & { id?: number; rank?: string; suit?: string; type?: string; color?: string; value?: number }

export function useGameActions() {
  const user = useStore((s) => s.user)
  const room = useStore((s) => s.currentRoom)
  const state = useStore((s) => s.gameState)
  const sessionId = useStore((s) => s.currentSessionId)
  const submit = useStore((s) => s.submitGameAction)
  const startGame = useStore((s) => s.startGame)
  const refreshGameState = useStore((s) => s.refreshGameState)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const act = useCallback(async (action: string, payload: Record<string, unknown> = {}) => {
    if (!sessionId) return
    setBusy(true)
    setError(null)
    const res = await submit(sessionId, action, payload)
    setBusy(false)
    if (!res.ok) {
      setError(res.error || '操作失败')
    }
    return res
  }, [sessionId, submit])

  const startFromHere = useCallback(async (roomId: string) => {
    setBusy(true)
    setError(null)
    const res = await startGame(roomId)
    setBusy(false)
    if (!res.ok) setError(res.reason || '开始失败')
    return res
  }, [startGame])

  const playerNames = useMemo(() => {
    const map = new Map<string, string>()
    room?.seats.forEach((seat) => {
      if (seat.userId) map.set(seat.userId, seat.nickname ?? seat.userId)
    })
    return map
  }, [room])

  const gameState = state ?? {}
  const players = (gameState.players as string[] | undefined) ?? room?.seats.filter((s) => s.userId).map((s) => s.userId!) ?? []
  const isMyTurn = Boolean(
    gameState.currentPlayer === user?.id ||
    gameState.describeIndex === user?.id ||
    gameState.leader === user?.id ||
    gameState.tieBreakDescribeIndex === user?.id
  )

  return {
    user, room, state: gameState, sessionId, players, playerNames,
    isMyTurn, busy, error, act, startFromHere, refreshGameState,
    setError, setBusy,
  }
}

export type GameActionHook = ReturnType<typeof useGameActions>

// Helper functions
export function nameOf(names: Map<string, string>, value: unknown): string {
  if (!value || typeof value !== 'string') return '-'
  return names.get(value) ?? value
}

export function formatCard(card?: Card): string {
  if (!card) return '-'
  if (card.rank && card.suit) return `${card.suit}${card.rank}`
  if (card.rank) return String(card.rank)
  if (card.type === 'number') return `${card.color} ${card.value}`
  return [card.color, card.type].filter(Boolean).join(' ')
}

export function handCount(state: GameState, id: string): string {
  const counts = state.handCounts as Record<string, number> | undefined
  if (counts && id in counts) return `${counts[id]} 张`
  return ''
}

export function isHost(room: Room | null, userId: string | undefined): boolean {
  return room?.hostId === userId
}
