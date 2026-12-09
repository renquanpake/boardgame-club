import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Badge } from '@/design-system/components'
import { Check, X, Star } from 'lucide-react'
import { GameShell } from '@/components/GameShell'
import { AvalonScene } from '@/games/AvalonScene'
import { PrivateReveal } from '@/components/PrivateReveal'
import { useGameActions, nameOf } from '@/hooks/useGameActions'
import { Crown, Swords, Shield, DaggerIcon } from '@/components/GameIcons'

const ROLE_NAMES: Record<string, string> = {
  merlin: '梅林',
  assassin: '刺客',
  'loyal-servant': '忠臣',
  minion: '爪牙',
  percival: '派西维尔',
  morgana: '莫甘娜',
  mordred: '莫德雷德',
  oberon: '奥伯伦',
}

const PHASE_LABELS: Record<string, string> = {
  night: '夜晚',
  proposal: '提名',
  vote: '投票',
  mission: '任务',
  assassin: '刺杀',
  finished: '结束',
}

export function AvalonPlayPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const game = useGameActions()
  const [selected, setSelected] = useState<string[]>([])
  const [target, setTarget] = useState('')

  const state = game.state
  const phase = state.phase as string
  const myRole = state.myRole as string
  const leader = state.leader as string
  const mission = state.mission as number
  const missionSizes = state.missionSizes as number[]
  const proposal = state.proposal as { team: string[]; voteCount: number; totalPlayers: number; votes?: Record<string, boolean> } | null
  const missionResults = state.missionResults as Array<{ mission: number; team: string[]; fails: number; success: boolean }> | undefined
  const consecutiveRejections = state.consecutiveRejections as number
  const nightInfo = state.nightInfo as Record<string, unknown> | undefined
  const allRoles = state.allRoles as Record<string, string> | null
  const winners = state.winners as string[] | undefined
  const evilWins = state.evilWins as boolean | null
  const isLeader = leader === game.user?.id
  const teamSize = missionSizes?.[mission] ?? 2
  const isEvil = ['assassin', 'minion', 'morgana', 'mordred', 'oberon'].includes(myRole)

  const handleAct = async (action: string, payload: Record<string, unknown> = {}) => {
    await game.act(action, payload)
    setSelected([])
    setTarget('')
  }

  const playerIds = game.players

  // Build mission tracking board
  const missionBoard = [0, 1, 2, 3, 4].map(i => {
    const result = missionResults?.find(r => r.mission === i)
    const isCurrent = i === mission && phase !== 'finished' && phase !== 'assassin'
    const requiresTwoFails = (playerIds.length >= 7 && i === 3)
    return { index: i, result, isCurrent, requiresTwoFails, size: missionSizes?.[i] ?? 0 }
  })

  return (
    <GameShell
      gameId="avalon"
      roomId={roomId}
      phaseLabel={PHASE_LABELS[phase] ?? phase}
      isMyTurn={game.isMyTurn}
      error={game.error}
      noScene
    >
      <AvalonScene
        leaderBadge={
          <div className="avalon-throne">
            <Crown size={14} className="inline" /> 队长：{nameOf(game.playerNames, leader)}
          </div>
        }
        playersAround={
          <div className="flex flex-wrap justify-center gap-2">
            {playerIds.map(id => {
              const eliminated = (state.eliminated as string[] | undefined)?.includes(id)
              const inProposal = proposal?.team.includes(id)
              const inMission = phase === 'mission' && proposal?.team.includes(id)
              return (
                <div
                  key={id}
                  className={`game-seat ${leader === id ? 'current-turn' : ''} ${eliminated ? 'eliminated' : ''}`}
                >
                  <div className="flex items-center gap-1.5">
                    {leader === id && <Crown size={12} className="inline text-club-brass" />}
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] ${
                      leader === id ? 'bg-club-brass/20 border border-club-brass/30 text-club-brass' : 'bg-club-ink/60 border border-club-stone/20 text-club-parchment-dim'
                    }`}>
                      {nameOf(game.playerNames, id)?.[0] ?? '?'}
                    </div>
                    <span className={`text-xs ${eliminated ? 'text-club-stone' : 'text-club-parchment-dim'}`}>
                      {nameOf(game.playerNames, id)}
                      {inProposal && <Star size={11} className='inline align-[-1px]' aria-hidden />}
                      {inMission && <DaggerIcon size={11} className="inline ml-0.5 text-red-400" />}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        }
      >
        {/* Phase status */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Badge variant="brass">{PHASE_LABELS[phase] ?? phase}</Badge>
          <Badge>第 {mission + 1} 轮</Badge>
          {consecutiveRejections > 0 && (
            <span className="avalon-reject-counter">
              否决 {consecutiveRejections}/5
            </span>
          )}
        </div>

        {/* Mission tracking board */}
        <div className="avalon-mission-board">
          {missionBoard.map(m => (
            <div
              key={m.index}
              className={`avalon-mission-slot ${
                m.result ? (m.result.success ? 'success' : 'fail') : ''
              } ${m.isCurrent ? 'current' : ''}`}
              title={m.requiresTwoFails ? '需要2张反对才失败' : undefined}
            >
              <span className="text-[10px]">
                {m.requiresTwoFails ? '★★' : ''}
              </span>
              <span className="text-xs font-bold">
                {m.result ? (m.result.success ? '✓' : '✗') : m.index + 1}
              </span>
              {m.size > 0 && (
                <span className="text-[8px] opacity-60">{m.size}人</span>
              )}
              {m.result && (
                <span className="text-[8px] opacity-60">
                  {m.result.fails}反对
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Identity - hold to reveal */}
        {myRole && phase !== 'finished' && (
          <PrivateReveal label="你的身份">
            <div className="space-y-2">
              <p className="text-sm text-club-parchment">
                身份：<span className="text-club-brass font-bold">{ROLE_NAMES[myRole] ?? myRole}</span>
              </p>
              <p className="text-xs text-club-parchment-dim">阵营：{isEvil ? <><Swords size={12} className="inline" /> 邪恶</> : <><Shield size={12} className="inline" /> 正义</>}</p>
              {Boolean(nightInfo?.evilPlayers) && (
                <div>
                  <p className="text-xs text-club-parchment-dim mb-1">邪恶玩家：</p>
                  <div className="flex flex-wrap gap-1">
                    {(nightInfo?.evilPlayers as string[] | undefined)?.map(id => (
                      <Badge key={id} variant="red">{nameOf(game.playerNames, id)}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {Boolean(nightInfo?.percivalSees) && (
                <div>
                  <p className="text-xs text-club-parchment-dim mb-1">你看到的（梅林/莫甘娜）：</p>
                  <div className="flex flex-wrap gap-1">
                    {(nightInfo?.percivalSees as string[] | undefined)?.map(id => (
                      <Badge key={id} variant="brass">{nameOf(game.playerNames, id)}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </PrivateReveal>
        )}

        {/* Proposal team + vote results */}
        {proposal && (phase === 'vote' || phase === 'mission') && (
          <div className="text-center">
            <p className="text-xs text-club-parchment-dim mb-1">
              {nameOf(game.playerNames, leader)} 的队伍
            </p>
            <div className="flex flex-wrap justify-center gap-1">
              {proposal.team.map(id => (
                <Badge key={id} variant="brass">{nameOf(game.playerNames, id)}</Badge>
              ))}
            </div>
            {phase === 'vote' && (
              <p className="text-[10px] text-club-parchment-dim mt-1">
                已投票：{proposal.voteCount}/{proposal.totalPlayers}
              </p>
            )}
            {/* Show vote results after voting */}
            {phase === 'mission' && proposal.votes && (
              <div className="mt-2 flex justify-center gap-3 text-[10px]">
                <span className="inline-flex items-center gap-1 text-[#7FC38B]">
                  <Check size={12} strokeWidth={2.4} aria-hidden />
                  {[...Object.values(proposal.votes)].filter(v => v).length} 赞成
                </span>
                <span className="inline-flex items-center gap-1 text-[#E88B7A]">
                  <X size={12} strokeWidth={2.4} aria-hidden />
                  {[...Object.values(proposal.votes)].filter(v => !v).length} 反对
                </span>
              </div>
            )}
          </div>
        )}

        {/* Night phase */}
        {phase === 'night' && (
          <div className="text-center space-y-2">
            <p className="text-sm text-club-parchment-dim">查看身份后开始提名</p>
            <Button variant="brass" loading={game.busy} onClick={() => handleAct('start')}>进入提名</Button>
          </div>
        )}

        {/* Proposal - leader selects team */}
        {phase === 'proposal' && isLeader && (
          <div className="space-y-2">
            <p className="text-xs text-club-parchment-dim text-center">选择 {teamSize} 名玩家</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {playerIds.map(id => {
                const active = selected.includes(id)
                return (
                  <button
                    key={id}
                    onClick={() => setSelected(active ? selected.filter(x => x !== id) : [...selected, id])}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition touch-target ${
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
              <Button variant="brass" loading={game.busy} disabled={selected.length !== teamSize} onClick={() => handleAct('propose', { team: selected })}>
                提名队伍 ({selected.length}/{teamSize})
              </Button>
            </div>
          </div>
        )}

        {/* Vote phase — physical vote tokens */}
        {phase === 'vote' && (
          <div className="flex items-center justify-center gap-6">
            <button
              className="avalon-vote-token avalon-vote-token-approve touch-target"
              disabled={game.busy}
              onClick={() => handleAct('vote', { approve: true })}
              aria-label="投赞成票"
            >
              <Check size={14} strokeWidth={2.4} aria-hidden />
              <span className="text-[9px]">赞成</span>
            </button>
            <button
              className="avalon-vote-token avalon-vote-token-reject touch-target"
              disabled={game.busy}
              onClick={() => handleAct('vote', { approve: false })}
              aria-label="投反对票"
            >
              <X size={14} strokeWidth={2.4} aria-hidden />
              <span className="text-[9px]">反对</span>
            </button>
          </div>
        )}

        {/* Mission phase */}
        {phase === 'mission' && proposal?.team.includes(game.user?.id ?? '') && (
          <div className="space-y-2">
            <p className="text-xs text-club-parchment-dim text-center">选择任务结果</p>
            <div className="game-actions">
              <Button variant="brass" loading={game.busy} onClick={() => handleAct('mission', { success: true })}>成功 ✓</Button>
              {isEvil && <Button variant="danger" loading={game.busy} onClick={() => handleAct('mission', { success: false })}>失败 ✗</Button>}
            </div>
          </div>
        )}

        {/* Assassin phase */}
        {phase === 'assassin' && myRole === 'assassin' && (
          <div className="space-y-2">
            <p className="text-xs text-red-300 text-center"><Swords size={14} className="inline" /> 选择刺杀目标（猜梅林）</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {playerIds.filter(id => id !== game.user?.id).map(id => {
                const active = target === id
                return (
                  <button
                    key={id}
                    onClick={() => setTarget(id)}
                    className={`px-3 py-2 rounded-lg text-xs border transition touch-target ${
                      active ? 'border-red-600 bg-red-900/30 text-red-300' : 'border-club-stone/30 bg-club-ink/40 text-club-parchment-dim hover:border-red-600/30'
                    }`}
                    aria-pressed={active}
                  >
                    {nameOf(game.playerNames, id)}
                  </button>
                )
              })}
            </div>
            <div className="flex justify-center">
              <Button variant="danger" loading={game.busy} disabled={!target} onClick={() => handleAct('assassinate', { targetId: target })}><Swords size={14} className="inline" /> 确认刺杀</Button>
            </div>
          </div>
        )}

        {/* Assassin phase - non-assassin waiting */}
        {phase === 'assassin' && myRole !== 'assassin' && (
          <div className="text-center">
            <p className="text-sm text-club-parchment-dim">刺客正在选择刺杀目标…</p>
          </div>
        )}

        {/* Result */}
        {phase === 'finished' && (
          <div className="flex flex-col items-center gap-2 p-4">
            <p className="font-serif text-lg" style={{ color: evilWins ? '#c0392b' : '#5b7bb8' }}>
              {evilWins ? <><Swords size={18} className="inline" /> 邪恶阵营胜利</> : <><Shield size={18} className="inline" /> 正义阵营胜利</>}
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
      </AvalonScene>
    </GameShell>
  )
}
