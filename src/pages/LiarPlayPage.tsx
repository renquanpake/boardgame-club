import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Badge } from '@/design-system/components'
import { GameShell } from '@/components/GameShell'
import { LiarScene } from '@/games/LiarScene'
import { useGameActions, nameOf, formatCard } from '@/hooks/useGameActions'
import { PlayingCard } from '@/components/PlayingCard'
import { ImpactIcon, RevolverIcon, Trophy, Target, Scale, CardBackIcon, Search } from '@/components/GameIcons'
import { createDirector, type PresentationDirector } from '@/presentation/PresentationDirector'
import { LIAR_CHOREOGRAPHY, LIAR_TRIGGER } from '@/presentation/choreography/liar'
import { createParticleFactory } from '@/presentation/particles'
import { readPrefs } from '@/presentation/prefs'

type Card = Record<string, unknown> & { id: number; rank: string }

const PHASE_LABELS: Record<string, string> = {
  play: '出牌',
  penalty: '处罚',
  reveal: '揭示',
  finished: '结束',
}

const FACE_NAMES: Record<string, string> = {
  A: 'A', K: 'K', Q: 'Q', Joker: 'Joker',
}

export function LiarPlayPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const game = useGameActions()
  const [selected, setSelected] = useState<number[]>([])

  const state = game.state
  const phase = state.phase as string
  const cards = (state.myHand as Card[] | undefined) ?? []
  const targetFace = (state.targetFace as string | undefined) ?? '-'
  const pile = state.pile as Array<{ userId: string; cardCount: number; claim: string; cards?: Card[] }> | undefined
  const lastResult = state.lastResult as {
    challengedUserId: string
    allMatch: boolean
    cards: Card[]
    loserId: string
    eliminatedNow: boolean
    bulletHit: boolean
  } | null
  const myRiskSlots = state.myRiskSlots as number
  const shotCount = (state.shotCount as Record<string, number> | undefined) ?? {}
  const eliminated = (state.eliminated as string[] | undefined) ?? []
  const winners = state.winners as string[] | undefined
  const totalRounds = (state.totalRounds as number | undefined) ?? 0
  const isMyTurn = state.currentPlayer === game.user?.id

  const handleAct = async (action: string, payload: Record<string, unknown> = {}) => {
    await game.act(action, payload)
    setSelected([])
  }

  const playerIds = game.players
  const myShots = shotCount[game.user?.id ?? ''] ?? 0
  const remainingSlots = 6 - myShots

  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null)
  const directorRef = useRef<PresentationDirector | null>(null)
  const triggerSeq = useRef(0)

  const director = useMemo(() => {
    if (!stageEl) return null
    const created = createDirector({
      scene: 'liar',
      root: stageEl,
      cameraRoot: stageEl,
      particleLayer: stageEl.querySelector<HTMLElement>('[data-presentation="particles"]'),
      choreography: LIAR_CHOREOGRAPHY,
    })
    const reduce = readPrefs().reduceMotion
    created.attach()
    directorRef.current = created
    return created
  }, [stageEl])

  useEffect(() => {
    return () => {
      directorRef.current?.dispose()
      directorRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!director) return
    const unlock = () => {
      void director.unlockAudio()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [director])

  const triggerKey = lastResult
    ? `${lastResult.challengedUserId}|${lastResult.loserId}|${String(lastResult.bulletHit)}|${lastResult.cards?.length ?? 0}`
    : ''

  useEffect(() => {
    if (!director || !triggerKey || !lastResult) return
    triggerSeq.current += 1
    void director.dispatch({
      id: `seq:${triggerSeq.current}`,
      name: LIAR_TRIGGER,
      payload: { bulletHit: lastResult.bulletHit === true, cards: lastResult.cards ?? [] },
    })
  }, [director, triggerKey, lastResult])

  return (
    <GameShell
      gameId="liar"
      roomId={roomId}
      phaseLabel={PHASE_LABELS[phase] ?? phase}
      isMyTurn={isMyTurn || phase === 'penalty' || phase === 'reveal'}
      error={game.error}
      noScene
    >
      <LiarScene
        registerStage={setStageEl}
        onStageClick={() => directorRef.current?.skip()}
        playersBar={
          <div className="flex flex-wrap justify-center gap-2">
            {playerIds.map(id => {
              const el = eliminated?.includes(id)
              const isCurrent = state.currentPlayer === id && phase === 'play'
              const playerShots = shotCount[id] ?? 0
              return (
                <div key={id} className={`game-seat liar-seat-leather ${el ? 'eliminated' : ''} ${isCurrent ? 'current-turn' : ''}`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] ${
                    el ? 'bg-club-ink/30 border border-club-stone/10 text-club-stone' :
                    isCurrent ? 'bg-club-brass/20 border border-club-brass/40 text-club-brass' :
                    'bg-club-ink/60 border border-club-brass/20 text-club-parchment-dim'
                  }`}>
                    {nameOf(game.playerNames, id)?.[0] ?? '?'}
                  </div>
                  <div className="text-xs">
                    <span className={el ? 'text-club-stone line-through' : 'text-club-parchment-dim'}>
                      {nameOf(game.playerNames, id)}
                    </span>
                    {!el && playerShots > 0 && (
                      <span className="text-[10px] ml-1 text-red-700">
                        <ImpactIcon size={10} className="inline" />{playerShots}/6
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        }
        revolverDisplay={
          <div className="liar-claim-token">
            <span className="text-xs text-club-parchment-dim mr-1"><RevolverIcon size={14} className="inline" /> 弹巢</span>
            <div className="liar-revolver" role="img" aria-label={`弹巢：已扣${myShots}次，剩余${remainingSlots}槽`}>
              {[1, 2, 3, 4, 5, 6].map(slot => {
                const isSpent = slot <= myShots
                return (
                  <div
                    key={slot}
                    className={`chamber ${isSpent ? 'spent' : 'unknown'}`}
                    title={isSpent ? '已扣扳机' : '未知'}
                  >
                    {slot}
                  </div>
                )
              })}
            </div>
            <span className="text-[10px] text-club-parchment-dim ml-1">剩余 {remainingSlots} 槽</span>
          </div>
        }
        claimArea={
          <div className="liar-claim-token">
            <Target size={14} className="inline text-club-brass" /> 目标牌面：<span className="text-club-brass font-bold">{targetFace}</span>
            <span className="ml-2 text-club-parchment-dim">· 第 {totalRounds + 1} 轮</span>
          </div>
        }
      >
        {/* Phase badge */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Badge variant="brass">{PHASE_LABELS[phase] ?? phase}</Badge>
          {isMyTurn && phase === 'play' && <span className="turn-dot" />}
          {myRiskSlots > 0 && myShots > 0 && (
            <span className="liar-risk-badge">
              风险 {myShots}/6
            </span>
          )}
        </div>

        {/* Pile - claim history with visual structure */}
        {pile && pile.length > 0 && (
          <div className="liar-pile-history">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="relative">
                <div className="card-back-img" style={{ width: 32, height: 45 }} />
                <div className="card-back-img absolute top-0.5 left-0.5" style={{ width: 32, height: 45, zIndex: -1 }} />
              </div>
              <p className="text-[10px] text-club-parchment-dim">出牌记录</p>
            </div>
            <div className="space-y-1">
              {pile.map((p, i) => {
                const isLast = i === pile.length - 1
                const revealed = p.cards?.some(c => c.rank !== '?')
                return (
                  <div
                    key={i}
                    className={`liar-pile-entry ${isLast ? 'latest' : ''} ${revealed ? 'revealed' : ''}`}
                  >
                    <span className="text-club-brass text-xs min-w-[50px]">
                      {nameOf(game.playerNames, p.userId)}
                    </span>
                    <span className="text-club-parchment-dim text-xs">
                      暗出{p.cardCount}张 → 声称{p.claim}
                    </span>
                    {revealed && p.cards && (
                      <div className="flex gap-0.5 flex-wrap mt-0.5">
                        {p.cards.map((c, ci) => (
                          <span
                            key={ci}
                            className={`liar-pile-card ${c.rank === targetFace || c.rank === 'Joker' ? 'truthful' : 'lie'}`}
                          >
                            {formatCard(c)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Penalty phase */}
        {phase === 'penalty' && lastResult && (
          <div className="liar-penalty-area">
            <p className="text-sm text-red-300 font-bold"><Scale size={16} className="inline" /> 处罚</p>
            <p className="text-xs text-club-parchment-dim mt-1">
              {lastResult.allMatch
                ? `${nameOf(game.playerNames, lastResult.challengedUserId)} 的牌全是真的！质疑者受罚！`
                : `${nameOf(game.playerNames, lastResult.challengedUserId)} 说谎了！出牌者受罚！`
              }
            </p>
            <div className="flex flex-wrap justify-center gap-1 mt-2">
              {lastResult.cards.map((c, i) => (
                <span
                  key={i}
                  className={`liar-penalty-card ${c.rank === targetFace || c.rank === 'Joker' ? 'truthful' : 'lie'}`}
                >
                  {formatCard(c)}
                </span>
              ))}
            </div>
            <p className="text-[10px] text-club-parchment-dim mt-2">
              受罚者：{nameOf(game.playerNames, lastResult.loserId)}
            </p>
            <Button
              variant="danger"
              loading={game.busy}
              onClick={() => handleAct('pull-trigger')}
            >
              <ImpactIcon size={16} className="inline" /> 扣动扳机
            </Button>
          </div>
        )}

        {/* Reveal phase */}
        {phase === 'reveal' && lastResult && (
          <div className="text-center space-y-2 p-3">
            <div className={`liar-reveal-result ${lastResult.bulletHit ? 'hit' : 'miss'}`}>
              {lastResult.bulletHit ? (
                <>
                  <ImpactIcon size={28} className="inline-block" />
                  <p className="text-sm text-red-400 font-bold">
                    {nameOf(game.playerNames, lastResult.loserId)} 被淘汰！
                  </p>
                </>
              ) : (
                <>
                  <RevolverIcon size={28} className="inline-block" />
                  <p className="text-sm text-green-400">
                    空弹... {nameOf(game.playerNames, lastResult.loserId)} 幸存
                  </p>
                </>
              )}
            </div>
            <Button variant="brass" loading={game.busy} onClick={() => handleAct('next-round')}>下一轮</Button>
          </div>
        )}

        {/* Hand cards + actions */}
        {phase === 'play' && (
          <>
            <div>
              <p className="text-xs text-club-parchment-dim text-center mb-2">
                手牌（{cards.length}张）
                {cards.length === 0 && <span className="text-red-400 ml-2">无牌可出，必须质疑</span>}
              </p>
              <div className="hand-cards">
                {cards.map((card) => {
                  const active = selected.includes(card.id)
                  const isTarget = card.rank === targetFace || card.rank === 'Joker'
                  return (
                    <button
                      key={card.id}
                      onClick={() => setSelected(active ? selected.filter(x => x !== card.id) : selected.length < 3 ? [...selected, card.id] : selected)}
                      className={`card-btn playing-card-button ${isTarget ? 'playing-card-target' : ''}`}
                      aria-label={`牌 ${card.rank}`}
                      aria-pressed={active}
                    >
                      <PlayingCard card={card} selected={active} small />
                    </button>
                  )
                })}
              </div>
            </div>

            {isMyTurn && (
              <div className="game-actions">
                <Button variant="brass" loading={game.busy} disabled={!selected.length || cards.length === 0} onClick={() => handleAct('play', { cardIds: selected })}>
                  <CardBackIcon size={14} className="inline" /> 暗出 {selected.length} 张
                </Button>
                <Button variant="danger" loading={game.busy} disabled={!pile?.length} onClick={() => handleAct('challenge')}>
                  <Search size={14} className="inline" /> 质疑
                </Button>
              </div>
            )}
          </>
        )}

        {/* Result */}
        {phase === 'finished' && (
          <div className="flex flex-col items-center gap-2 p-4">
            <p className="font-serif text-lg text-club-parchment">
              {winners?.includes(game.user?.id ?? '') ? <><Trophy size={18} className="inline text-club-brass" /> 你是最后的幸存者！</> : '你已被淘汰'}
            </p>
            {winners && winners.length > 0 && (
              <p className="text-sm text-club-parchment-dim">胜者：{winners.map(w => nameOf(game.playerNames, w)).join('、')}</p>
            )}
          </div>
        )}
      </LiarScene>
    </GameShell>
  )
}
