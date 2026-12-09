import { useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Badge } from '@/design-system/components'
import { GameShell } from '@/components/GameShell'
import { SpyScene } from '@/games/SpyScene'
import { PrivateReveal } from '@/components/PrivateReveal'
import { useGameActions, nameOf } from '@/hooks/useGameActions'
import { Trophy } from '@/components/GameIcons'
import { Mic, HelpCircle } from 'lucide-react'

const PHASE_LABELS: Record<string, string> = {
  describe: '发言',
  vote: '投票',
  reveal: '揭示',
  'tie-break': '平票加赛',
  'whiteboard-guess': '白板猜词',
  finished: '结束',
}

const ROLE_NAMES: Record<string, string> = {
  civilian: '平民',
  undercover: '卧底',
  whiteboard: '白板',
}

export function SpyPlayPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const game = useGameActions()
  const [text, setText] = useState('')
  const [target, setTarget] = useState('')
  const [guessWord, setGuessWord] = useState('')
  const [suspects, setSuspects] = useState<Set<string>>(new Set())

  const state = game.state
  const phase = state.phase as string
  const myWord = state.myWord as string | null
  const myRole = state.myRole as string
  const currentRound = state.currentRound as number
  const descriptions = state.descriptions as Array<{ round: number; userId: string; text: string }> | undefined
  const alivePlayers = state.alivePlayers as string[] | undefined
  const eliminated = state.eliminated as string[] | undefined
  const voteResult = state.voteResult as { targetId: string; count: number; tied: boolean; tiedPlayers?: string[] } | null
  const tieBreakCandidates = state.tieBreakCandidates as string[] | undefined
  const tieBreakDescriptions = state.tieBreakDescriptions as Array<{ userId: string; text: string }> | undefined
  const tieBreakDescribeIndex = state.tieBreakDescribeIndex as string | null
  const whiteboardGuess = state.whiteboardGuess as string | null
  const whiteboardGuessCorrect = state.whiteboardGuessCorrect as boolean | null
  const winners = state.winners as string[] | undefined
  const allRoles = state.allRoles as Record<string, string> | null
  const isMyTurn = state.describeIndex === game.user?.id || tieBreakDescribeIndex === game.user?.id

  const handleAct = async (action: string, payload: Record<string, unknown> = {}) => {
    await game.act(action, payload)
    setText('')
    setTarget('')
    setGuessWord('')
  }

  // Group descriptions by round
  const descriptionsByRound = useMemo(() => {
    const rounds: Array<Array<{ round: number; userId: string; text: string }>> = []
    if (!descriptions) return rounds
    const maxRound = Math.max(...descriptions.map(d => d.round), currentRound)
    for (let r = 0; r <= maxRound; r++) {
      const roundDescs = descriptions.filter(d => d.round === r)
      if (roundDescs.length > 0) rounds.push(roundDescs)
    }
    return rounds
  }, [descriptions, currentRound])

  const currentDescriptions = descriptions?.filter(d => d.round === currentRound) ?? []
  const speakerId = state.describeIndex as string | undefined

  return (
    <GameShell
      gameId="spy"
      roomId={roomId}
      phaseLabel={PHASE_LABELS[phase] ?? phase}
      isMyTurn={isMyTurn}
      error={game.error}
      noScene
    >
      <SpyScene
        speakerBadge={
          speakerId ? (
            <div className="avalon-throne">
              <Mic size={14} className="inline" /> 当前发言：{nameOf(game.playerNames, speakerId)}
            </div>
          ) : undefined
        }
        playersList={
          <div className="flex flex-wrap justify-center gap-2">
            {game.players.map(id => {
              const alive = alivePlayers?.includes(id) ?? true
              const el = eliminated?.includes(id)
              const isSpeaker = speakerId === id
              const suspecting = suspects.has(id)
              return (
                <div
                  key={id}
                  className={`game-seat spy-spotlight ${isSpeaker ? 'active' : ''} ${el ? 'eliminated' : ''}`}
                >
                  <div className="flex items-center gap-1.5">
                    {isSpeaker && <span className="turn-dot" />}
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] ${
                      isSpeaker ? 'bg-club-brass/20 border border-club-brass/40 text-club-brass' : 'bg-club-ink/60 border border-club-stone/20 text-club-parchment-dim'
                    }`}>
                      {nameOf(game.playerNames, id)?.[0] ?? '?'}
                    </div>
                    <div>
                      <span className={`text-xs ${el ? 'text-club-stone line-through' : 'text-club-parchment-dim'}`}>
                        {nameOf(game.playerNames, id)}
                      </span>
                      {/* Suspicion markers - local only */}
                      {alive && !el && (
                        <div className="flex gap-0.5 mt-0.5">
                          <button
                            onClick={() => setSuspects(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })}
                            className={`spy-marker ${suspecting ? 'active opacity-100' : 'opacity-30'}`}
                            title={suspecting ? '取消怀疑' : '标记为可疑'}
                            aria-label={suspecting ? `取消怀疑${nameOf(game.playerNames, id)}` : `标记${nameOf(game.playerNames, id)}为可疑`}
                          >
                            <HelpCircle size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        }
      >
        {/* Phase info */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Badge variant="brass">{PHASE_LABELS[phase] ?? phase}</Badge>
          <Badge>第 {currentRound + 1} 轮</Badge>
          <Badge>存活 {alivePlayers?.length ?? game.players.length} 人</Badge>
          {suspects.size > 0 && (
            <span className="text-[10px] text-yellow-400">可疑标记 {suspects.size}</span>
          )}
        </div>

        {/* Identity - hold to reveal */}
        {myRole && phase !== 'finished' && (
          <PrivateReveal label="你的身份和词">
            <div className="space-y-2">
              <p className="text-sm text-club-parchment">
                身份：<span className="text-club-brass font-bold">{ROLE_NAMES[myRole] ?? myRole}</span>
              </p>
              {myWord ? (
                <p className="text-sm text-club-parchment">
                  词：<span className="text-club-brass font-bold">{myWord}</span>
                </p>
              ) : (
                <p className="text-sm text-yellow-400">你是白板，靠描述猜词！</p>
              )}
              <p className="text-[10px] text-club-parchment-dim/60">按住查看 · 松手隐藏</p>
            </div>
          </PrivateReveal>
        )}

        {/* Description history by round */}
        {descriptionsByRound.length > 0 && (
          <div className="spy-description-history">
            {descriptionsByRound.map((roundDescs, ri) => {
              const roundNum = roundDescs[0]?.round ?? ri
              const isCurrentRound = roundNum === currentRound && phase === 'describe'
              return (
                <div key={ri} className={`spy-round-group ${isCurrentRound ? 'current' : ''}`}>
                  <span className="spy-round-label">第{roundNum + 1}轮</span>
                  <div className="flex flex-wrap gap-1.5">
                    {roundDescs.map((d, i) => (
                      <span key={i} className="spy-desc-bubble">
                        <span className="text-club-brass">{nameOf(game.playerNames, d.userId)}：</span>
                        <span className="text-club-parchment-dim">{d.text}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Tie-break descriptions */}
        {phase === 'tie-break' && tieBreakDescriptions && tieBreakDescriptions.length > 0 && (
          <div className="text-center">
            <p className="text-[10px] text-club-parchment-dim mb-1">加赛发言</p>
            {tieBreakDescriptions.map((d, i) => (
              <p key={i} className="text-xs text-club-parchment-dim">
                <span className="text-club-brass">{nameOf(game.playerNames, d.userId)}：</span>
                {d.text}
              </p>
            ))}
          </div>
        )}

        {/* Vote result */}
        {phase === 'reveal' && voteResult && (
          <div className="spy-vote-result">
            <div className={`spy-vote-badge ${voteResult.tied ? 'tied' : 'eliminated'}`}>
              {voteResult.tied ? (
                <>
                  <span className="text-sm font-bold">平票！</span>
                  <span className="text-[10px]">进入加赛</span>
                </>
              ) : (
                <>
                  <span className="text-sm font-bold">{nameOf(game.playerNames, voteResult.targetId)}</span>
                  <span className="text-[10px]">被淘汰 · {voteResult.count}票</span>
                </>
              )}
            </div>
            {allRoles && !voteResult.tied && (
              <p className="text-xs text-club-parchment-dim mt-1">
                身份：{ROLE_NAMES[allRoles[voteResult.targetId]] ?? '?'}
              </p>
            )}
          </div>
        )}

        {/* Whiteboard guess result */}
        {phase === 'whiteboard-guess' && whiteboardGuess !== null && (
          <Badge variant={whiteboardGuessCorrect ? 'green' : 'red'}>
            白板猜「{whiteboardGuess}」→ {whiteboardGuessCorrect ? '猜对了！' : '猜错了'}
          </Badge>
        )}

        {/* Describe input */}
        {(phase === 'describe' || phase === 'tie-break') && isMyTurn && (
          <div className="space-y-2">
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              className="w-full max-w-[300px] mx-auto block min-h-16 rounded-lg border border-club-stone/30 bg-club-ink/50 p-2.5 text-sm text-club-parchment placeholder:text-club-stone/50"
              placeholder="描述你的词..."
              maxLength={100}
              aria-label="描述你的词"
            />
            <div className="flex justify-center">
              <Button variant="brass" loading={game.busy} disabled={!text.trim()} onClick={() => handleAct('describe', { text })}>提交描述</Button>
            </div>
          </div>
        )}

        {/* Vote */}
        {(phase === 'vote' || (phase === 'tie-break' && tieBreakDescriptions?.length === tieBreakCandidates?.length)) && (
          <div className="space-y-2">
            <p className="text-xs text-club-parchment-dim text-center">
              {phase === 'tie-break' ? '为平票候选人投票' : '选择卧底'}
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {(phase === 'tie-break' ? tieBreakCandidates : alivePlayers)?.filter(id => id !== game.user?.id).map(id => {
                const active = target === id
                return (
                  <button
                    key={id}
                    onClick={() => setTarget(id)}
                    className={`px-3 py-2 rounded-lg text-xs border transition touch-target ${
                      active ? 'border-club-brass bg-club-brass/20 text-club-brass' : 'border-club-stone/30 bg-club-ink/40 text-club-parchment-dim hover:border-club-brass/20'
                    }`}
                    aria-pressed={active}
                  >
                    {nameOf(game.playerNames, id)}
                  </button>
                )
              })}
            </div>
            <div className="flex justify-center">
              <Button variant="brass" loading={game.busy} disabled={!target} onClick={() => handleAct('vote', { targetId: target })}>投票</Button>
            </div>
          </div>
        )}

        {/* Whiteboard guess */}
        {phase === 'whiteboard-guess' && (
          <div className="space-y-2">
            <p className="text-xs text-yellow-300 text-center">猜平民的词，猜对你单独获胜！</p>
            <input
              value={guessWord}
              onChange={e => setGuessWord(e.target.value)}
              className="w-full max-w-[200px] mx-auto block rounded-lg border border-club-stone/30 bg-club-ink/50 p-2 text-sm text-club-parchment"
              placeholder="猜词..."
              aria-label="猜词"
            />
            <div className="flex justify-center">
              <Button variant="brass" loading={game.busy} disabled={!guessWord.trim()} onClick={() => handleAct('guess-word', { word: guessWord })}>猜词</Button>
            </div>
          </div>
        )}

        {/* Next round */}
        {phase === 'reveal' && (
          <div className="flex justify-center">
            <Button variant="secondary" loading={game.busy} onClick={() => handleAct('next-round')}>下一轮</Button>
          </div>
        )}

        {/* Result */}
        {phase === 'finished' && (
          <div className="flex flex-col items-center gap-2 p-4">
            <p className="font-serif text-lg text-club-parchment">
              {winners?.includes(game.user?.id ?? '') ? <><Trophy size={18} className="inline text-club-brass" /> 胜利！</> : '失败'}
            </p>
            {allRoles && (
              <div className="text-xs text-club-parchment-dim text-center space-y-0.5">
                {Object.entries(allRoles).map(([id, role]) => (
                  <p key={id}>{nameOf(game.playerNames, id)}：{ROLE_NAMES[role] ?? role}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </SpyScene>
    </GameShell>
  )
}
