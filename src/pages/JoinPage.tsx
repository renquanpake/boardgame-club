import { useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store/useStore'
import { Button, Badge } from '@/design-system/components'
import type { RoomJoinError } from '@/game-runtime/types'

const errorMessages: Record<RoomJoinError, string> = {
  'invalid-code': '房间码格式不正确，请检查后重试',
  'room-not-found': '房间不存在或已关闭',
  'room-full': '房间已满，无法加入',
  'room-playing': '游戏已开始，无法中途加入',
  'room-kicked': '你已被移出该房间',
  'version-mismatch': '版本不匹配，请刷新页面',
}

export function JoinPage() {
  const navigate = useNavigate()
  const joinRoom = useStore((s) => s.joinRoom)

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<RoomJoinError | null>(null)
  const [success, setSuccess] = useState(false)
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  const code = digits.join('')

  const handleChange = useCallback((index: number, value: string) => {
    const v = value.toUpperCase().replace(/[^A-Z2-9]/g, '')
    setError(null)

    if (v.length <= 1) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = v
        return next
      })
      if (v && index < 5) {
        inputRefs.current[index + 1]?.focus()
      }
    } else {
      const chars = v.slice(0, 6).split('')
      setDigits((prev) => {
        const next = [...prev]
        chars.forEach((c, i) => {
          if (index + i < 6) next[index + i] = c
        })
        return next
      })
      const lastIdx = Math.min(index + chars.length - 1, 5)
      inputRefs.current[lastIdx]?.focus()
    }
  }, [])

  const handleKeyDown = useCallback((index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }, [digits])

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault()
    const text = e.clipboardData.getData('text').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6)
    if (text) {
      const chars = text.split('')
      const newDigits = ['', '', '', '', '', '']
      chars.forEach((c, i) => { newDigits[i] = c })
      setDigits(newDigits)
      inputRefs.current[Math.min(text.length, 5)]?.focus()
    }
  }, [])

  const handleJoin = async () => {
    if (code.length !== 6) {
      setError('invalid-code')
      return
    }
    setLoading(true)
    setError(null)
    const res = await joinRoom(code)
    setLoading(false)
    if (res.ok && res.room) {
      const roomId = res.room.id
      setSuccess(true)
      setTimeout(() => navigate(`/room/${roomId}`), 600)
    } else {
      setError(res.error as RoomJoinError)
    }
  }

  const isComplete = code.length === 6

  return (
    <div className="max-w-lg mx-auto space-y-6 animate-page-enter">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 mb-3 rounded-xl bg-club-brass/15 border border-club-brass/25">
          <svg className="w-7 h-7 text-club-brass-bright" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h1 className="font-serif text-2xl text-club-brass-bright mb-2">邀请函验证</h1>
        <p className="text-sm text-club-parchment-dim/60">输入六位房间码，进入赛前房间</p>
      </div>

      <div className="ticket ticket-grid p-6 sm:p-8">
        {/* Ticket header */}
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-dashed border-club-brass/15">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-club-brass" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="text-xs text-club-parchment-dim font-medium tracking-wide">桌游会所 · 入场券</span>
          </div>
          <span className="text-xs text-club-brass-dim font-mono">No. {code || '------'}</span>
        </div>

        {/* Code inputs */}
        <div className="flex items-center justify-center gap-2 sm:gap-3" onPaste={handlePaste}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { inputRefs.current[i] = el }}
              type="text"
              value={d}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onFocus={(e) => e.target.select()}
              maxLength={6}
              aria-label={`房间码第${i + 1}位`}
              inputMode="text"
              autoCapitalize="characters"
              className={`w-11 h-14 sm:w-14 sm:h-16 text-center text-2xl sm:text-3xl font-bold font-mono rounded-xl border-2 transition-all bg-club-ink/70 shadow-[inset_0_2px_10px_rgba(0,0,0,0.3)] ${
                error
                  ? 'border-[#7a2a2a]/60 text-[#e8a0a0] animate-shake-x'
                  : success
                  ? 'border-green-700/60 text-green-400'
                  : d
                  ? 'border-club-brass/50 text-club-brass-bright shadow-[0_0_8px_rgba(184,149,74,0.15)]'
                  : 'border-club-stone/30 text-club-parchment'
              } focus:outline-none focus:border-club-brass focus:shadow-[0_0_0_3px_rgba(184,149,74,0.12)]`}
            />
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 px-4 py-3 rounded-lg bg-red-900/20 border border-red-800/30 animate-slide-up">
            <svg className="w-5 h-5 text-red-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" strokeLinecap="round" /></svg>
            <span className="text-sm text-red-300">{errorMessages[error]}</span>
          </div>
        )}

        {isComplete && !error && !loading && !success && (
          <div className="mt-4 p-4 rounded-xl bg-club-walnut/50 border border-club-brass/15 animate-slide-up">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="brass">房间码有效</Badge>
              <span className="text-xs text-club-parchment-dim/60">点击下方按钮进入</span>
            </div>
            <p className="text-sm text-club-parchment">房间码：{code}</p>
          </div>
        )}

        {success && (
          <div className="mt-4 flex items-center gap-2 px-4 py-3 rounded-lg bg-green-900/20 border border-green-700/30 animate-slide-up">
            <svg className="w-5 h-5 text-green-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="text-sm text-green-300">验证通过，正在进入房间…</span>
          </div>
        )}

        {loading && (
          <div className="mt-4 flex items-center justify-center gap-2 text-club-parchment-dim">
            <div className="w-4 h-4 border-2 border-club-brass/30 border-t-club-brass rounded-full animate-spin" />
            <span className="text-sm">正在验证房间码…</span>
          </div>
        )}

        <div className="mt-6 flex gap-3">
          <Button variant="ghost" onClick={() => navigate('/lobby')} full>
            返回大厅
          </Button>
          <Button variant="brass" onClick={handleJoin} loading={loading} disabled={!isComplete} full>
            进入房间
          </Button>
        </div>

        {/* Ticket footer */}
        <div className="mt-6 pt-4 border-t border-dashed border-club-brass/15 text-center">
          <p className="text-xs text-club-parchment-dim/60">支持粘贴完整房间码，自动分格填入</p>
        </div>
      </div>
    </div>
  )
}
