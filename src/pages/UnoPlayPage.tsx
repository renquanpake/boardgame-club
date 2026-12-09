import { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Badge, Modal } from '@/design-system/components'
import { GameShell } from '@/components/GameShell'
import { UnoScene } from '@/games/UnoScene'
import { useGameActions, nameOf } from '@/hooks/useGameActions'
import { Ban, Palette, Plus, RotateCw } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type Card = Record<string, unknown> & { id: number; type: string; color: string; value?: number }

interface DiscardHistoryEntry {
  userId: string
  card: Card
  order: number
  effect?: string
}

const COLORS = [
  { id: 'red', label: '红色', bg: '#e63946' },
  { id: 'yellow', label: '黄色', bg: '#ffd23f' },
  { id: 'green', label: '绿色', bg: '#2a9d4a' },
  { id: 'blue', label: '蓝色', bg: '#1d7ab8' },
]

const CARD_GLYPHS: Record<string, string> = {
  number: '', skip: '⊘', reverse: '↻', draw2: '+2', wild: '★', wild4: '+4',
}

const COLOR_NAMES: Record<string, string> = {
  red: '红', yellow: '黄', green: '绿', blue: '蓝',
}

const SPECIAL_EFFECTS: Record<string, { label: string; icon: LucideIcon; color: string }> = {
  skip: { label: '跳过下家', icon: Ban, color: '#e63946' },
  reverse: { label: '反转方向', icon: RotateCw, color: '#2a9d4a' },
  draw2: { label: '下家摸2', icon: Plus, color: '#ffd23f' },
  wild: { label: '换色', icon: Palette, color: '#9b59b6' },
  wild4: { label: '下家摸4', icon: Plus, color: '#e63946' },
}

function UnoCardView({ card, small = false, className = '' }: { card: Card; small?: boolean; className?: string }) {
  const label = card.type === 'number' ? String(card.value ?? '') : CARD_GLYPHS[card.type]
  const color = cardBgColorFor(card.color)
  return (
    <span
      className={`uno-real-card uno-card-type-${card.type} ${small ? 'uno-real-card-small' : ''} ${className}`}
      style={{ background: color }}
      aria-label={`${COLOR_NAMES[card.color] ?? '万能'} ${label}`}
    >
      <span className="uno-card-corner uno-card-corner-top">{label}</span>
      <span className="uno-card-oval"><span>{label}</span></span>
      <span className="uno-card-corner uno-card-corner-bottom">{label}</span>
    </span>
  )
}

function cardBgColorFor(color: string): string {
  if (color === 'wild') return 'linear-gradient(135deg,#e63946 0 25%,#ffd23f 25% 50%,#2a9d4a 50% 75%,#1d7ab8 75%)'
  return color === 'red' ? '#e63946' : color === 'yellow' ? '#d4a017' : color === 'green' ? '#2a9d4a' : '#1d7ab8'
}

function UnoOpponentCards({ count, isCurrent }: { count: number; isCurrent: boolean }) {
  // ponytail: three readable cards convey a hand better than five tiny cards;
  // the adjacent badge preserves the exact count without leaking card faces.
  const visible = Math.min(count, 3)
  const overflow = count > 3 ? count - 3 : 0
  return (
    <div
      className={`uno-opp-cards ${isCurrent ? 'is-active' : ''}`}
      role="img"
      aria-label={`对手持有${count}张牌`}
    >
      {Array.from({ length: visible }, (_, i) => (
        <div key={i} className="uno-opp-card" aria-hidden />
      ))}
      {overflow > 0 && <span className="uno-opp-overflow">+{overflow}</span>}
    </div>
  )
}

export function UnoPlayPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const game = useGameActions()
  const [selectedColor, setSelectedColor] = useState('red')
  const [showDiscard, setShowDiscard] = useState(false)
  const [specialFlash, setSpecialFlash] = useState<string | null>(null)
  const prevTopCardId = useRef<number | null>(null)

  const state = game.state
  const phase = state.phase as string
  const cards = (state.myHand as Card[] | undefined) ?? []
  const topCard = state.topCard as Card | undefined
  const discardPile = (state.discardPile as Card[] | undefined) ?? (topCard ? [topCard] : [])
  const discardHistory = (state.discardHistory as DiscardHistoryEntry[] | undefined) ?? []
  const lastSpecialEffect = state.lastSpecialEffect as DiscardHistoryEntry | null
  const currentColor = state.currentColor as string
  const canPlayDrawnCard = state.canPlayDrawnCard as boolean
  const drawnCardId = state.drawnCardId as number | null
  const winners = state.winners as string[] | undefined
  const unoDeclared = state.unoDeclared as string[] | undefined
  const direction = state.direction as number
  const drawPileCount = state.drawPileCount as number
  const canChallenge = state.canChallenge as boolean
  const lastWild4Player = state.lastWild4Player as string | null

  const phaseLabel = phase === 'playing' ? '游戏中' : phase === 'finished' ? '已结束' : phase
  const currentColorBg = currentColor === 'red' ? '#e63946' : currentColor === 'yellow' ? '#ffd23f' : currentColor === 'green' ? '#2a9d4a' : currentColor === 'blue' ? '#1d7ab8' : '#888'
  const directionLabel = direction === 1 ? 'clockwise' : 'counter-clockwise'

  // Detect special card played for flash effect
  useEffect(() => {
    if (!topCard) return
    if (prevTopCardId.current !== null && prevTopCardId.current !== topCard.id) {
      if (topCard.type !== 'number') {
        setSpecialFlash(topCard.type)
        const timer = setTimeout(() => setSpecialFlash(null), 1500)
        return () => clearTimeout(timer)
      }
    }
    prevTopCardId.current = topCard.id
  }, [topCard])

  const handlePlay = async (cardId: number) => {
    const card = cards.find(c => c.id === cardId)
    if (!card) return
    const payload: Record<string, unknown> = { cardId }
    if (card.type === 'wild' || card.type === 'wild4') {
      payload.color = selectedColor
    }
    if (cards.length === 2) {
      payload.declareUno = true
    }
    await game.act('play', payload)
  }

  const playerIds = game.players
  const myId = game.user?.id ?? ''
  const otherPlayers = playerIds.filter(id => id !== myId)

  return (
    <GameShell
      gameId="uno"
      roomId={roomId}
      phaseLabel={phaseLabel}
      isMyTurn={game.isMyTurn}
      error={game.error}
      noScene
    >
      <UnoScene
        colorRingColor={currentColorBg}
        direction={directionLabel}
        topLeft={
          otherPlayers.length > 0 && (
            <div className="uno-opponent flex flex-col items-center gap-1">
              <div className={`w-8 h-8 rounded-full bg-club-ink/60 border flex items-center justify-center text-xs ${state.currentPlayer === otherPlayers[0] ? 'border-club-brass/50 text-club-brass' : 'border-club-brass/20 text-club-parchment-dim'}`}>
                {nameOf(game.playerNames, otherPlayers[0])?.[0] ?? '?'}
              </div>
              <span className="text-[10px] text-club-parchment-dim">{nameOf(game.playerNames, otherPlayers[0])}</span>
              <span className="text-[10px] text-club-brass-dim">
                {(state.handCounts as Record<string, number>)?.[otherPlayers[0]] ?? '?'}张
              </span>
              {(unoDeclared as string[] | undefined)?.includes(otherPlayers[0]) && (
                <span className="text-[9px] text-yellow-400 font-bold">UNO!</span>
              )}
              <UnoOpponentCards count={(state.handCounts as Record<string, number>)?.[otherPlayers[0]] ?? 0} isCurrent={state.currentPlayer === otherPlayers[0]} />
            </div>
          )
        }
        topRight={
          otherPlayers.length > 1 && (
            <div className="uno-opponent flex flex-col items-center gap-1">
              <div className={`w-8 h-8 rounded-full bg-club-ink/60 border flex items-center justify-center text-xs ${state.currentPlayer === otherPlayers[1] ? 'border-club-brass/50 text-club-brass' : 'border-club-brass/20 text-club-parchment-dim'}`}>
                {nameOf(game.playerNames, otherPlayers[1])?.[0] ?? '?'}
              </div>
              <span className="text-[10px] text-club-parchment-dim">{nameOf(game.playerNames, otherPlayers[1])}</span>
              <span className="text-[10px] text-club-brass-dim">
                {(state.handCounts as Record<string, number>)?.[otherPlayers[1]] ?? '?'}张
              </span>
              {(unoDeclared as string[] | undefined)?.includes(otherPlayers[1]) && (
                <span className="text-[9px] text-yellow-400 font-bold">UNO!</span>
              )}
              <UnoOpponentCards count={(state.handCounts as Record<string, number>)?.[otherPlayers[1]] ?? 0} isCurrent={state.currentPlayer === otherPlayers[1]} />
            </div>
          )
        }
        leftPlayers={
          otherPlayers.length > 2 && otherPlayers.slice(2, 4).map(id => (
            <div key={id} className="uno-opponent flex flex-col items-center gap-1">
              <div className="flex items-center gap-1">
                <div className={`w-6 h-6 rounded-full bg-club-ink/60 border flex items-center justify-center text-[9px] ${state.currentPlayer === id ? 'border-club-brass/50 text-club-brass' : 'border-club-brass/20 text-club-parchment-dim'}`}>
                  {nameOf(game.playerNames, id)?.[0] ?? '?'}
                </div>
                <span className="text-[10px] text-club-parchment-dim">{nameOf(game.playerNames, id)}</span>
                <span className="text-[9px] text-club-brass-dim">
                  {(state.handCounts as Record<string, number>)?.[id] ?? '?'}张
                </span>
              </div>
              <UnoOpponentCards count={(state.handCounts as Record<string, number>)?.[id] ?? 0} isCurrent={state.currentPlayer === id} />
            </div>
          ))
        }
        rightPlayers={
          otherPlayers.length > 4 && otherPlayers.slice(4).map(id => (
            <div key={id} className="uno-opponent flex flex-col items-center gap-1">
              <div className="flex items-center gap-1 flex-row-reverse">
                <div className={`w-6 h-6 rounded-full bg-club-ink/60 border flex items-center justify-center text-[9px] ${state.currentPlayer === id ? 'border-club-brass/50 text-club-brass' : 'border-club-brass/20 text-club-parchment-dim'}`}>
                  {nameOf(game.playerNames, id)?.[0] ?? '?'}
                </div>
                <span className="text-[10px] text-club-parchment-dim">{nameOf(game.playerNames, id)}</span>
                <span className="text-[9px] text-club-brass-dim">
                  {(state.handCounts as Record<string, number>)?.[id] ?? '?'}张
                </span>
              </div>
              <UnoOpponentCards count={(state.handCounts as Record<string, number>)?.[id] ?? 0} isCurrent={state.currentPlayer === id} />
            </div>
          ))
        }
      >
        {/* Special card flash effect */}
        {specialFlash && SPECIAL_EFFECTS[specialFlash] && (
          <div className={`uno-special-flash uno-special-${specialFlash}`} key={specialFlash}>
            {(() => { const SpecialIcon = SPECIAL_EFFECTS[specialFlash].icon; return <SpecialIcon size={28} aria-hidden /> })()}
            <span className="text-sm font-bold">{SPECIAL_EFFECTS[specialFlash].label}</span>
          </div>
        )}

        <div className="uno-center-piles flex items-center justify-center gap-5">
          <button className="uno-card-back" disabled={!game.isMyTurn || game.busy} onClick={() => game.act('draw')} aria-label="从牌库摸牌">
            <span className="sr-only">摸牌</span>
          </button>
          {topCard && (
            <div className="text-center">
              <span className="text-[10px] text-club-parchment-dim">弃牌堆顶</span>
              <button className="uno-discard-stack uno-discard-stack-button mt-1" aria-label="查看全部弃牌记录" onClick={() => setShowDiscard(true)}>
                {discardPile.slice(-8).map((card, i) => <UnoCardView key={`${card.id}-${i}`} card={card} />)}
              </button>
            </div>
          )}
        </div>
        <div className="text-center flex items-center justify-center gap-3">
          <span className="text-[10px] text-club-parchment-dim">牌库 · {drawPileCount ?? 0}张</span>
          {discardHistory.length > 0 && (
            <button
              className="text-[10px] text-club-brass-dim underline hover:text-club-brass"
              onClick={() => setShowDiscard(true)}
            >
              弃牌记录 ({discardHistory.length})
            </button>
          )}
        </div>

        {/* Challenge prompt for Wild Draw 4 */}
        {canChallenge && lastWild4Player && (
          <div className="uno-challenge-prompt">
            <p className="text-xs text-yellow-300 text-center mb-1">
              {nameOf(game.playerNames, lastWild4Player)} 打出了 +4，是否质疑？
            </p>
            <div className="game-actions">
              <Button variant="danger" size="sm" loading={game.busy} onClick={() => game.act('challenge', { targetPlayer: lastWild4Player })}>
                质疑
              </Button>
              <Button variant="secondary" size="sm" loading={game.busy} onClick={() => game.act('draw')}>
                接受摸4
              </Button>
            </div>
          </div>
        )}

        {/* Can play drawn card */}
        {canPlayDrawnCard && drawnCardId !== null && !canChallenge && (
          <div className="text-center">
            <p className="text-xs text-yellow-300 mb-1">摸到了可出的牌！</p>
            <div className="game-actions">
              <Button variant="brass" loading={game.busy} onClick={() => handlePlay(drawnCardId)}>出摸到的牌</Button>
              <Button variant="secondary" loading={game.busy} onClick={() => game.act('pass')}>跳过</Button>
            </div>
          </div>
        )}
      </UnoScene>

      {/* Discard history modal — structured with player info */}
      <Modal open={showDiscard} onClose={() => setShowDiscard(false)} title="UNO · 弃牌记录">
        <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
          {discardHistory.length === 0 ? (
            <p className="text-sm text-club-parchment-dim text-center">还没有弃牌记录</p>
          ) : (
            [...discardHistory].reverse().map((entry, i) => {
              const card = entry.card
              const isSpecial = card.type !== 'number'
              return (
                <div
                  key={i}
                  className={`flex items-center gap-2 text-xs px-2 py-1.5 rounded ${isSpecial ? 'uno-history-special' : 'bg-club-ink/20'}`}
                >
                  <span className="text-club-brass min-w-[50px] truncate">
                    {nameOf(game.playerNames, entry.userId)}
                  </span>
                  <UnoCardView card={card} small />
                  <span className="text-club-parchment-dim">
                    {card.type === 'number' ? `${COLOR_NAMES[card.color] ?? ''} ${card.value}` : (SPECIAL_EFFECTS[card.type]?.label ?? card.type)}
                  </span>
                  {entry.effect && (
                    <span className="ml-auto text-[10px] text-club-brass-dim">
                      → {entry.effect}
                    </span>
                  )}
                </div>
              )
            })
          )}
        </div>
      </Modal>

      {/* Color picker — below the table scene */}
      <div className="flex flex-wrap gap-2 justify-center px-2">
        {COLORS.map(c => (
          <button
            key={c.id}
            onClick={() => setSelectedColor(c.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all touch-target ${
              selectedColor === c.id
                ? 'bg-club-brass/20 text-club-brass border border-club-brass/30'
                : 'bg-club-ink/40 text-club-parchment-dim border border-club-stone/20 hover:border-club-brass/20'
            }`}
            aria-label={`选择${c.label}`}
            aria-pressed={selectedColor === c.id}
          >
            <span className="uno-color-dot" style={{ background: c.bg }} />
            {c.label}
          </button>
        ))}
      </div>

      {/* My hand cards */}
      {phase === 'playing' && (
        <div className="px-2">
          <p className="text-xs text-club-parchment-dim text-center mb-2">
            你的手牌（{cards.length}张）
            {cards.length === 1 && !unoDeclared?.includes(game.user?.id ?? '') && (
              <span className="text-red-400 ml-2">记得喊UNO！</span>
            )}
          </p>
          <div className="hand-cards">
            {cards.map((card) => {
              const isPlayable = game.isMyTurn && !canChallenge
              return (
                <button
                  key={card.id}
                  onClick={() => isPlayable && handlePlay(card.id)}
                  disabled={!isPlayable || game.busy || canPlayDrawnCard}
                  className={`card-btn uno-real-card-button ${card.type !== 'number' ? 'uno-card-special' : ''}`}
                  style={{ opacity: !isPlayable ? 0.6 : 1 }}
                  aria-label={`${COLOR_NAMES[card.color] ?? '万能'} ${card.type === 'number' ? card.value : CARD_GLYPHS[card.type]}`}
                >
                  <UnoCardView card={card} small />
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {phase === 'playing' && game.isMyTurn && !canPlayDrawnCard && !canChallenge && (
        <div className="game-actions px-2">
          <Button variant="secondary" loading={game.busy} onClick={() => game.act('draw')}>摸牌</Button>
          {cards.length === 1 && (
            <Button variant="brass" loading={game.busy} onClick={() => game.act('declare-uno')}>喊 UNO！</Button>
          )}
          {game.players.filter(id => id !== game.user?.id).map(id => {
            const playerCards = (state.handCounts as Record<string, number> | undefined)?.[id]
            return playerCards === 1 && !unoDeclared?.includes(id) ? (
              <Button key={id} variant="danger" size="sm" loading={game.busy} onClick={() => game.act('catch-uno', { targetId: id })}>
                抓 {nameOf(game.playerNames, id)} 没喊UNO
              </Button>
            ) : null
          })}
        </div>
      )}
    </GameShell>
  )
}
