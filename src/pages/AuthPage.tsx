import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store/useStore'
import { Button, Input, Avatar, avatarOptions } from '@/design-system/components'
import type { AvatarId, AuthError } from '@/game-runtime/types'

const errorMessages: Record<AuthError, string> = {
  'empty-fields': '请填写所有字段',
  'account-not-found': '账号不存在，请先注册',
  'password-wrong': '密码错误，请重试',
  'account-taken': '该账号已被注册',
  'network-delay': '网络延迟，请稍后重试',
  'password-mismatch': '两次输入的密码不一致',
  'invalid-account': '账号至少需要 2 个字符',
  'weak-password': '密码至少需要 4 位',
  'invalid-nickname': '昵称长度需要 2–12 个字符',
}

export function AuthPage() {
  const navigate = useNavigate()
  const signIn = useStore((s) => s.signIn)
  const signUp = useStore((s) => s.signUp)
  const user = useStore((s) => s.user)

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [avatarId, setAvatarId] = useState<AvatarId>('cat')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [agree, setAgree] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [forgotMsg, setForgotMsg] = useState<string | null>(null)

  useEffect(() => {
    if (user) {
      navigate('/lobby', { replace: true })
    }
  }, [user, navigate])

  // ponytail: the success timer must die with the page — AuthPage unmounts the
  // moment user is set, and a surviving setTimeout would navigate('/lobby')
  // from a dead page and yank users back out of a room they just created.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (mode === 'login') {
      if (!account.trim() || !password.trim()) {
        setError(errorMessages['empty-fields'])
        return
      }
      setLoading(true)
      const res = await signIn(account, password)
      setLoading(false)
      // Navigation is owned by the user effect above — a delayed timer here
      // once outlived the page and yanked users out of rooms they just created.
      if (!res.ok) {
        setError(errorMessages[res.error as AuthError] || '登录失败')
      }
    } else {
      if (!account.trim() || !nickname.trim() || !password.trim()) {
        setError(errorMessages['empty-fields'])
        return
      }
      if (password !== confirmPassword) {
        setError(errorMessages['password-mismatch'])
        return
      }
      if (!agree) {
        setError('请阅读并同意用户协议')
        return
      }
      setLoading(true)
      const res = await signUp(account, nickname, password, avatarId)
      setLoading(false)
      // Navigation is owned by the user effect above — see the login branch.
      if (!res.ok) {
        setError(errorMessages[res.error as AuthError] || '注册失败')
      }
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-club-hall p-4 py-8">
      {/* Background decorative layers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full bg-club-brass/5 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-club-walnut-light/10 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md animate-page-enter">
        {/* 车票票头：夜行列车 */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-14 h-14 mb-3 rounded-full border border-club-brass/40 bg-club-ink/80 shadow-[0_0_24px_rgba(216,169,68,.25)]">
            <svg className="w-7 h-7 text-club-brass-bright" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 17h16M6 17V9l6-3 6 3v8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9 17v-4h6v4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="8.5" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="15.5" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <h1 className="font-display text-4xl text-club-brass-bright tracking-[.12em]">桌游收藏馆</h1>
          <p className="text-sm text-club-parchment-dim/70 mt-2 tracking-[.28em]">夜行列车 · 每晚发车</p>
        </div>

        <div className="invite-card p-6 sm:p-8">
          {/* 票号 */}
          <div className="ticket-stub">
            <span>车票</span>
            <span className="ticket-stub-no">NIGHT LINE · NO. 0731</span>
          </div>

          <div className="relative z-10">
          {/* Mode toggle */}
          <div className="flex gap-1 p-1 mb-6 rounded-lg bg-club-ink/40">
            <button
              onClick={() => { setMode('login'); setError(null) }}
              className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all duration-[220ms] ${
                mode === 'login' ? 'bg-club-brass text-club-ink shadow-sm' : 'text-club-parchment-dim hover:text-club-parchment'
              }`}
            >
              登录
            </button>
            <button
              onClick={() => { setMode('register'); setError(null) }}
              className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all duration-[220ms] ${
                mode === 'register' ? 'bg-club-brass text-club-ink shadow-sm' : 'text-club-parchment-dim hover:text-club-parchment'
              }`}
            >
              注册
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="animate-fade-in">
                <label className="block text-sm text-club-parchment-dim mb-2">选一张面具</label>
                <div className="grid grid-cols-4 gap-2">
                  {avatarOptions.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAvatarId(id)}
                      className={`p-1.5 rounded-xl transition-all duration-200 ${
                        avatarId === id ? 'identity-card ring-2 ring-club-brass/60 scale-105' : 'opacity-70 hover:opacity-100 hover:bg-club-walnut/50'
                      }`}
                      aria-label={`选择徽章 ${id}`}
                      aria-pressed={avatarId === id}
                    >
                      <div className="flex justify-center">
                        <Avatar id={id} size={36} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Input
              label="账号"
              value={account}
              onChange={setAccount}
              placeholder="输入账号"
              autoComplete="username"
              ariaLabel="账号"
              icon={<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            />

            {mode === 'register' && (
              <Input
                label="昵称"
                value={nickname}
                onChange={setNickname}
                placeholder="你的显示名称"
                ariaLabel="昵称"
                maxLength={12}
                icon={<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              />
            )}

            <Input
              label="密码"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={setPassword}
              placeholder="输入密码"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              ariaLabel="密码"
              icon={<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-club-parchment-dim hover:text-club-parchment transition-colors"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                  )}
                </button>
              }
            />

            {mode === 'register' && (
              <Input
                label="确认密码"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="再次输入密码"
                autoComplete="new-password"
                ariaLabel="确认密码"
                icon={<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>}
              />
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 rounded border-club-stone accent-club-brass"
                  />
                  <span className="text-club-parchment-dim">记住登录</span>
                </label>
                <button
                  type="button"
                  onClick={() => setForgotMsg('演示模式下暂不支持密码找回，可使用测试账号 alice / 123456 登录')}
                  className="text-club-brass-dim hover:text-club-brass transition-colors"
                >
                  忘记密码？
                </button>
              </div>
            )}

            {mode === 'register' && (
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-club-stone accent-club-brass"
                />
                <span className="text-xs text-club-parchment-dim">
                  我已阅读并同意《用户协议》和《隐私政策》
                </span>
              </label>
            )}

            {forgotMsg && (
              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-club-walnut/40 border border-club-brass/15 animate-slide-up">
                <svg className="w-4 h-4 text-club-brass shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" strokeLinecap="round" /></svg>
                <span className="text-xs text-club-parchment-dim">{forgotMsg}</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-900/20 border border-red-800/30 animate-slide-up">
                <svg className="w-4 h-4 text-red-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" strokeLinecap="round" /></svg>
                <span className="text-sm text-red-300">{error}</span>
              </div>
            )}

            <Button type="submit" variant="brass" full loading={loading}>
              {mode === 'login' ? '上车' : '注册并上车'}
            </Button>
          </form>

          {mode === 'login' && (
            <div className="mt-6 pt-4 border-t border-club-brass/10">
              <p className="text-xs text-club-parchment-dim/60 text-center">
                快速体验 · 账号 <span className="text-club-brass-dim font-mono">alice</span> / 密码 <span className="text-club-brass-dim font-mono">123456</span>
              </p>
            </div>
          )}

          {/* 检票口 */}
          <div className="flex items-center justify-center gap-3 mt-5">
            <span className="h-px w-12 bg-club-brass/15" />
            <span className="ticket-gate">3号检票口</span>
            <span className="h-px w-12 bg-club-brass/15" />
          </div>
          </div>
        </div>
      </div>
    </div>
  )
}
