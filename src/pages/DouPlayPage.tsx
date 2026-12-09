import { useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Badge, Modal } from '@/design-system/components'
import { GameShell } from '@/components/GameShell'
import { DouScene } from '@/games/DouScene'
import { useGameActions, nameOf, formatCard } from '@/hooks/useGameActions'
import { gameThemes } from '@/design-system/tokens'
import { PlayingCard } from '@/components/PlayingCard'
import { Bomb, Crown } from '@/components/GameIcons'

type Card = Record<string, unknown> & { id: number; rank: string; suit: string }

interface PlayHistoryEntry {
  userId: string
  type: string
  cards: Card[]
  isPass: boolean
  order: number
}

const TYPE_LABELS: Record<string, string> = {
  single: '单张',
  pair: '对子',
  triple: '三张',
  'triple-single': '三带一',
  'triple-pair': '三带二',
  straight: '顺子',
  'consecutive-pairs': '连对',
  airplane: '飞机',
  'airplane-single': '飞机带单',
  'airplane-pair': '飞机带对',
  'four-two': '四带二',
  'four-two-pairs': '四带两对',
  bomb: '炸弹',
  rocket: '王炸',
  pass: '过牌',
}

function isBombType(type: string): boolean {
  return type === 'bomb' || type === 'rocket'
}

export function DouPlayPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const game = useGameActions()
  const [selected, setSelected] = useState<number[]>([])
  const [showHistory, setShowHistory] = useState(false)

  const state = game.state
  const phase = state.phase as string
  const cards = (state.myHand as Card[] | undefined) ?? []
  const lastPlay = state.lastPlay as { userId: string; cards: Card[]; type: string } | null
  const playHistory = (state.playHistory as PlayHistoryEntry[] | undefined) ?? []
  const bidActions = state.bidActions as Array<{ userId: string; action: string; score?: number }> | undefined
  const score = state.score as { landlordWin: boolean; baseScore: number; multiplier: number; finalScore: number; spring: boolean; antiSpring: boolean } | null
  const winners = state.winners as string[] | undefined
  const isLandlord = state.landlord === game.user?.id
  const landlordName = state.landlord ? nameOf(game.playerNames, state.landlord) : undefined
  const bombCount = state.bombCount as number | undefined
  const bottomCards = state.bottomCards as Card[] | undefined
  const passCount = state.passCount as number | undefined

  const theme = gameThemes.dou
  const isLastPlayBomb = lastPlay ? isBombType(lastPlay.type) : false

  const phaseLabel = phase === 'bidding' ? '叫牌阶段' : phase === 'playing' ? '出牌阶段' : phase === 'finished' ? '已结束' : phase

  const handleAct = async (action: string, payload: Record<string, unknown> = {}) => {
    await game.act(action, payload)
    setSelected([])
  }

  const playerIds = game.players
  const myId = game.user?.id ?? ''
  const others = playerIds.filter(id => id !== myId)
  const leftPlayer = others[0]
  const rightPlayer = others[1]

  // Group play history by "rounds" — a round ends when passCount resets or a new leader emerges
  const historyRounds = useMemo(() => {
    const rounds: Array<Array<PlayHistoryEntry>> = []
    let currentRound: PlayHistoryEntry[] = []
    for (const entry of playHistory) {
      if (entry.isPass) {
        currentRound.push(entry)
        // Two consecutive passes = end of round
        const passesInRound = currentRound.filter(e => e.isPass).length
        if (passesInRound >= 2) {
          rounds.push(currentRound)
          currentRound = []
        }
      } else {
        // If previous entries were all passes and this is a new play, start new round
        if (currentRound.length > 0 && currentRound.every(e => e.isPass)) {
          rounds.push(currentRound)
          currentRound = []
        }
        currentRound.push(entry)
      }
    }
    if (currentRound.length > 0) rounds.push(currentRound)
    return rounds
  }, [playHistory])

  return (
    <GameShell
      gameId="dou"
      roomId={roomId}
      phaseLabel={phaseLabel}
      isMyTurn={game.isMyTurn}
      error={game.error}
      noScene
    >
      <DouScene
        leftName={leftPlayer ? nameOf(game.playerNames, leftPlayer) : undefined}
        rightName={rightPlayer ? nameOf(game.playerNames, rightPlayer) : undefined}
        leftCount={leftPlayer ? (state.handCounts as Record<string, number>)?.[leftPlayer] : undefined}
        rightCount={rightPlayer ? (state.handCounts as Record<string, number>)?.[rightPlayer] : undefined}
        isLandlord={!!state.landlord}
        landlordName={landlordName}
        showBottomCards={phase === 'playing'}
      >
        {/* Phase indicator + bomb counter */}
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Badge variant="brass">{phaseLabel}</Badge>
          {game.isMyTurn && <span className="turn-dot" />}
          {bombCount !== undefined && bombCount > 0 && (
            <span className="dou-bomb-counter">
              <Bomb size={12} className="inline" /> ×{bombCount}
            </span>
          )}
          {playHistory.length > 0 && (
            <button
              className="text-xs text-club-brass-dim underline hover:text-club-brass touch-target"
              onClick={() => setShowHistory(true)}
            >
              出牌记录 ({playHistory.length})
            </button>
          )}
        </div>

        {/* Bottom cards visualization */}
        {phase === 'playing' && bottomCards && bottomCards.length > 0 && (
          <div className="dou-bottom-cards-display">
            <span className="text-[10px] text-club-brass-dim">底牌</span>
            <div className="flex gap-1.5 justify-center">
              {bottomCards.map((c, i) => (
                <div key={i} className={`dou-bottom-card ${isLandlord ? 'revealed' : 'hidden'}`}>
                  {isLandlord ? (
                    <PlayingCard card={c} small />
                  ) : (
                    <div className="card-back" />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Last play display with bomb emphasis — key triggers fly-in animation */}
        {lastPlay && phase === 'playing' && (
          <div
            key={`play-${lastPlay.userId}-${lastPlay.cards.length}-${playHistory.length}`}
            className={`dou-play-area flex flex-col items-center justify-center p-3 ${isLastPlayBomb ? 'dou-bomb-flash' : ''}`}
          >
            {isLastPlayBomb && <div className="bomb-impact-ring" aria-hidden />}
            <p className="text-xs text-club-parchment-dim mb-1">
              {nameOf(game.playerNames, lastPlay.userId)}
              {lastPlay.userId === state.landlord && <Crown size={12} className="inline ml-1 text-club-brass" />}
            </p>
            <div className="flex gap-0.5 flex-wrap justify-center">
              {lastPlay.cards.map((c, i) => <PlayingCard key={`${c.id}-${i}`} card={c} small />)}
            </div>
            <span className={`text-[10px] mt-1 ${isLastPlayBomb ? 'text-red-400 font-bold' : 'text-club-parchment-dim/50'}`}>
              {TYPE_LABELS[lastPlay.type] ?? lastPlay.type}
            </span>
          </div>
        )}

        {/* Pass indicator */}
        {passCount !== undefined && passCount > 0 && phase === 'playing' && (
          <div className="text-center">
            <span className="text-[10px] text-club-parchment-dim/60">连续过牌 {passCount}/2</span>
          </div>
        )}

        {/* Bid history */}
        {phase === 'bidding' && bidActions && bidActions.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {bidActions.map((a, i) => (
              <span key={i} className="text-xs text-club-parchment-dim px-2 py-1 rounded bg-club-ink/30">
                {nameOf(game.playerNames, a.userId)}：{a.action === 'call' ? `叫${a.score}分` : '不叫'}
              </span>
            ))}
          </div>
        )}

        {/* My hand */}
        {(phase === 'bidding' || phase === 'playing') && cards.length > 0 && (
          <div className="dou-hand-zone">
            <p className="text-xs text-club-parchment-dim text-center mb-2">
              手牌 ({cards.length}张)
              {isLandlord && <span className="text-club-brass ml-1">· 地主</span>}
            </p>
            <div className="hand-fan">
              {cards.map((card, index) => {
                const active = selected.includes(card.id)
                const rotation = (index - (cards.length - 1) / 2) * 2.5
                const margin = cards.length > 15 ? -6 : cards.length > 10 ? -4 : -2
                return (
                  <div
                    key={card.id}
                    className={`card-slot ${active ? 'selected' : ''}`}
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      marginLeft: index === 0 ? 0 : margin,
                      zIndex: active ? 20 : index,
                    }}
                    onClick={() => {
                      if (game.isMyTurn && !game.busy) {
                        setSelected(active ? selected.filter(x => x !== card.id) : [...selected, card.id])
                      }
                    }}
                  >
                    <PlayingCard card={card} selected={active} />
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Bid chips — wooden plaques for scoring */}
        {phase === 'bidding' && game.isMyTurn && (
          <div className="space-y-2">
            <p className="text-xs text-club-parchment-dim text-center">选择叫分</p>
            <div className="dou-bid-chips">
              <button
                className="dou-bid-chip touch-target"
                disabled={game.busy}
                onClick={() => handleAct('bid', { score: 3 })}
                aria-label="叫地主3分"
              >
                3分
              </button>
              <button
                className="dou-bid-chip touch-target"
                disabled={game.busy}
                onClick={() => handleAct('bid', { score: 2 })}
                aria-label="叫2分"
              >
                2分
              </button>
              <button
                className="dou-bid-chip touch-target"
                disabled={game.busy}
                onClick={() => handleAct('bid', { score: 1 })}
                aria-label="叫1分"
              >
                1分
              </button>
              <button
                className="dou-bid-chip touch-target"
                disabled={game.busy}
                onClick={() => handleAct('pass')}
                aria-label="不叫"
                style={{ background: 'linear-gradient(135deg, #4a3a2a 0%, #3a2a1a 40%, #2a1a10 60%, #4a3a2a 100%)', borderColor: '#6a5a3a' }}
              >
                不叫
              </button>
            </div>
          </div>
        )}

        {/* Play buttons */}
        {phase === 'playing' && game.isMyTurn && (
          <div className="game-actions dou-action-zone">
            <Button variant="brass" loading={game.busy} disabled={!selected.length} onClick={() => handleAct('play', { cards: selected })}>
              出牌 ({selected.length})
            </Button>
            <Button variant="secondary" loading={game.busy} disabled={!lastPlay || lastPlay.userId === game.user?.id} onClick={() => handleAct('pass')}>
              过牌
            </Button>
          </div>
        )}
      </DouScene>

      {/* Play history modal — structured by rounds */}
      <Modal open={showHistory} onClose={() => setShowHistory(false)} title="斗地主 · 出牌记录">
        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {historyRounds.length === 0 ? (
            <p className="text-sm text-club-parchment-dim text-center">还没有出牌记录</p>
          ) : (
            historyRounds.map((round, ri) => (
              <div key={ri} className="rounded-lg border border-club-stone/20 bg-club-ink/20 p-2.5">
                <p className="text-[10px] text-club-brass-dim mb-1.5">第 {ri + 1} 轮</p>
                <div className="space-y-1.5">
                  {round.map((entry, ei) => (
                    <div
                      key={ei}
                      className={`flex items-center gap-2 text-xs ${
                        entry.isPass ? 'opacity-60' : ''
                      } ${isBombType(entry.type) ? 'dou-history-bomb' : ''}`}
                    >
                      <span className="text-club-brass min-w-[60px] truncate">
                        {nameOf(game.playerNames, entry.userId)}
                        {entry.userId === state.landlord && <Crown size={11} className="inline ml-1" />}
                      </span>
                      {!entry.isPass && entry.cards.length > 0 && (
                        <div className="flex gap-0.5 flex-wrap">
                          {entry.cards.map((c, ci) => (
                            <span key={ci} className="text-[10px] px-1 py-0.5 rounded bg-club-ink/40 text-club-parchment">
                              {formatCard(c)}
                            </span>
                          ))}
                        </div>
                      )}
                      <span className={`ml-auto ${isBombType(entry.type) ? 'text-red-400 font-bold' : 'text-club-parchment-dim'}`}>
                        {TYPE_LABELS[entry.type] ?? entry.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </GameShell>
  )
}
