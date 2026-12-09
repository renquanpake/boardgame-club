import React, { useState, useEffect, useRef } from 'react'
import { useStore } from '@/store/useStore'
import type { AvatarId } from '@/game-runtime/types'

// ---- Avatar (Identity mask style — no emoji as primary visual) ----
const avatarMeta: Record<AvatarId, { color: string; ring: string; symbol: string; label: string }> = {
  cat:     { color: '#d4af5f', ring: '#8a7038', symbol: '猫', label: '灵猫' },
  fox:     { color: '#c4663a', ring: '#8a4520', symbol: '狐', label: '赤狐' },
  owl:     { color: '#7a6a5a', ring: '#4a4035', symbol: '枭', label: '夜枭' },
  bear:    { color: '#8a6a4a', ring: '#5a4530', symbol: '熊', label: '棕熊' },
  rabbit:  { color: '#c4a49a', ring: '#8a7268', symbol: '兔', label: '白兔' },
  panda:   { color: '#5a5a5a', ring: '#3a3a3a', symbol: '猫', label: '熊猫' },
  tiger:   { color: '#c4933a', ring: '#8a6526', symbol: '虎', label: '虎纹' },
  penguin: { color: '#4a6a7a', ring: '#2a4a5a', symbol: '鹅', label: '企鹅' },
}

export function Avatar({ id, size = 40, ring }: { id: string; size?: number; ring?: boolean }) {
  const meta = avatarMeta[id as AvatarId] || avatarMeta.cat
  const fontSize = size * 0.42
  const borderWidth = Math.max(1, size * 0.04)
  return (
    <div
      className={`identity-avatar relative inline-flex items-center justify-center shrink-0 ${ring ? 'ring-2 ring-club-brass/40' : ''}`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 35% 30%, ${meta.color}50, ${meta.color}20 60%, ${meta.color}10)`,
        border: `${borderWidth}px solid ${meta.ring}`,
        boxShadow: `inset 0 1px 0 ${meta.color}60, inset 0 -8px 14px rgba(0,0,0,0.24), 0 4px 12px rgba(0,0,0,0.36)`,
      }}
      role="img"
      aria-label={`头像 ${meta.label}`}
    >
      {/* Inner enamel layer */}
      <div
        className="absolute inset-[18%]"
        style={{
          clipPath: 'inherit',
          background: `radial-gradient(circle at 40% 35%, ${meta.color}30, transparent 70%)`,
        }}
      />
      <span
        className="relative font-serif font-bold"
        style={{
          fontSize,
          color: meta.color,
          textShadow: `0 1px 2px rgba(0,0,0,0.4)`,
        }}
      >
        {meta.symbol}
      </span>
    </div>
  )
}

export const avatarOptions: AvatarId[] = ['cat', 'fox', 'owl', 'bear', 'rabbit', 'panda', 'tiger', 'penguin']

// ---- Button ----
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'brass'
type ButtonSize = 'sm' | 'md'

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  onClick,
  type = 'button',
  className = '',
  full = false,
  ariaLabel,
}: {
  children: React.ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  disabled?: boolean
  onClick?: () => void
  type?: 'button' | 'submit'
  className?: string
  full?: boolean
  ariaLabel?: string
}) {
  const base =
    'surface-shine inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-brass'
  const sizes: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-xs min-h-[36px]',
    md: 'touch-target px-4 py-2.5 text-sm',
  }
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-club-brass text-club-ink hover:bg-club-brass-bright active:translate-y-px shadow-[0_8px_22px_rgba(184,149,74,0.18)]',
    secondary: 'bg-club-walnut/70 text-club-parchment border border-club-brass/20 hover:bg-club-walnut-light hover:border-club-brass/40 active:translate-y-px shadow-[inset_0_1px_0_rgba(245,230,200,0.04)]',
    ghost: 'text-club-parchment-dim hover:text-club-parchment hover:bg-club-walnut/45',
    danger: 'bg-[#5a1a1a]/70 text-[#e8a0a0] border border-[#7a2a2a]/50 hover:bg-[#7a2a2a]/70 active:translate-y-px',
    brass: 'bg-gradient-to-b from-club-brass-bright via-club-brass to-club-brass-dim text-club-ink hover:from-[#f0cd75] hover:to-club-brass active:translate-y-px shadow-[0_10px_28px_rgba(184,149,74,0.22),inset_0_1px_0_rgba(255,255,255,0.25)]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      className={`${base} ${sizes[size]} ${variants[variant]} ${full ? 'w-full' : ''} ${className}`}
    >
      {loading && (
        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
          <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      {children}
    </button>
  )
}

// ---- Input ----
export function Input({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  error,
  icon,
  rightSlot,
  autoComplete,
  maxLength,
  id,
  ariaLabel,
}: {
  label?: string
  type?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  error?: string
  icon?: React.ReactNode
  rightSlot?: React.ReactNode
  autoComplete?: string
  maxLength?: number
  id?: string
  ariaLabel?: string
}) {
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className="block text-sm text-club-parchment-dim mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        {icon && <div className="absolute left-3 top-1/2 -translate-y-1/2 text-club-brass-dim pointer-events-none">{icon}</div>}
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={maxLength}
          aria-label={ariaLabel || label}
          aria-invalid={!!error}
          className={`w-full touch-target px-4 ${icon ? 'pl-10' : ''} ${rightSlot ? 'pr-12' : ''} bg-club-ink/70 border rounded-xl text-club-parchment placeholder:text-club-stone/60 transition-all shadow-[inset_0_1px_8px_rgba(0,0,0,0.22)] focus:outline-none focus:border-club-brass/70 focus:shadow-[0_0_0_3px_rgba(184,149,74,0.13),inset_0_1px_8px_rgba(0,0,0,0.18)] ${
            error ? 'border-[#7a2a2a]/60 animate-shake-x' : 'border-club-stone/30'
          }`}
        />
        {rightSlot && <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightSlot}</div>}
      </div>
      {error && <p className="mt-1 text-xs text-[#e8a0a0] animate-slide-up">{error}</p>}
    </div>
  )
}

// ---- Badge ----
export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'brass' | 'green' | 'red' | 'blue' }) {
  const variants = {
    default: 'bg-club-stone/40 text-club-parchment-dim',
    brass: 'bg-club-brass/20 text-club-brass-bright border border-club-brass/20',
    green: 'bg-green-900/30 text-green-400 border border-green-800/20',
    red: 'bg-red-900/30 text-red-400 border border-red-800/20',
    blue: 'bg-blue-900/30 text-blue-400 border border-blue-800/20',
  }
  return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${variants[variant]}`}>{children}</span>
}

// ---- Modal ----
export function Modal({
  open,
  onClose,
  children,
  title,
}: {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  title?: string
}) {
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in p-4"
      onClick={onClose}
    >
      <div
        className="card-club lux-panel p-0 max-w-md w-full max-h-[90vh] overflow-y-auto animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {title && (
          <div className="sticky top-0 flex items-center justify-between px-6 py-4 bg-club-walnut/95 backdrop-blur-sm border-b border-club-brass/10 z-10">
            <h3 className="font-serif text-lg text-club-parchment">{title}</h3>
            <button
              onClick={onClose}
              className="touch-target flex items-center justify-center text-club-parchment-dim hover:text-club-parchment transition-colors rounded-lg"
              aria-label="关闭"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

// ---- ConfirmDialog ----
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '确认',
  cancelLabel = '取消',
  variant = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in p-4" onClick={onCancel}>
      <div className="card-club lux-panel p-6 max-w-sm w-full mx-4 animate-modal-enter" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-serif text-lg text-club-parchment mb-2">{title}</h3>
        <p className="text-sm text-club-parchment-dim mb-6">{message}</p>
        <div className="flex gap-3 justify-end">
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ---- CopyButton ----
export function CopyButton({ text, onCopied, children }: { text: string; onCopied?: () => void; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const el = document.createElement('textarea')
      el.value = text
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
    }
    setCopied(true)
    onCopied?.()
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      onClick={handleCopy}
      className="surface-shine touch-target inline-flex items-center gap-2 px-4 py-2 rounded-xl transition-all active:translate-y-px bg-club-brass/20 text-club-brass-bright hover:bg-club-brass/30 border border-club-brass/30 shadow-[inset_0_1px_0_rgba(245,230,200,0.06)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-brass"
      aria-label="复制"
    >
      {copied ? (
        <>
          <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 1 1 1.4-1.4l3.1 3.1 6.8-6.8a1 1 0 0 1 1.4 0z" /></svg>
          已复制
        </>
      ) : (
        <>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
          {children || '复制'}
        </>
      )}
    </button>
  )
}

// ---- ProfileEditor Modal ----
export function ProfileEditor({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved?: () => void
}) {
  const user = useStore((s) => s.user)
  const updateProfile = useStore((s) => s.updateProfile)

  const [nickname, setNickname] = useState('')
  const [avatarId, setAvatarId] = useState<AvatarId>('cat')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const nicknameRef = useRef<HTMLInputElement>(null)

  // Sync from user when opening
  useEffect(() => {
    if (open && user) {
      setNickname(user.nickname)
      setAvatarId(user.avatarId)
      setError(null)
      setSaved(false)
      setTimeout(() => nicknameRef.current?.focus(), 100)
    }
  }, [open, user])

  const dirty = nickname !== user?.nickname || avatarId !== user?.avatarId

  const handleSave = async () => {
    const trimmed = nickname.trim()
    if (!trimmed) {
      setError('昵称不能为空')
      return
    }
    if (trimmed.length < 2 || trimmed.length > 12) {
      setError('昵称长度需要 2–12 个字符')
      return
    }
    setSaving(true)
    setError(null)
    const res = await updateProfile(trimmed, avatarId)
    setSaving(false)
    if (res.ok) {
      setSaved(true)
      onSaved?.()
      setTimeout(() => {
        onClose()
        setSaved(false)
      }, 1200)
    } else {
      setError('保存失败，请重试')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="编辑身份牌">
      <div className="space-y-6">
        {/* Avatar preview */}
        <div className="identity-card rounded-2xl p-5 flex flex-col items-center gap-2">
          <p className="text-[11px] uppercase tracking-[0.28em] text-club-brass-dim">Member Identity</p>
          <div className={`relative transition-all duration-300 ${saved ? 'animate-badge-pulse' : ''}`}>
            <Avatar id={avatarId} size={80} ring />
          </div>
          <p className="font-serif text-base text-club-parchment">{nickname || user?.nickname || '未命名玩家'}</p>
          <p className="text-xs text-club-parchment-dim/60">{avatarMeta[avatarId]?.label}面具</p>
        </div>

        {/* Nickname */}
        <div>
          <label className="block text-sm text-club-parchment-dim mb-1.5">展示昵称</label>
          <input
            ref={nicknameRef}
            value={nickname}
            onChange={(e) => { setNickname(e.target.value); setError(null); setSaved(false) }}
            maxLength={12}
            placeholder="输入新昵称"
            aria-label="昵称"
            className={`w-full touch-target px-4 bg-club-ink/70 border rounded-xl text-club-parchment placeholder:text-club-stone/60 transition-all shadow-[inset_0_1px_8px_rgba(0,0,0,0.22)] focus:outline-none focus:border-club-brass/70 focus:shadow-[0_0_0_3px_rgba(184,149,74,0.13),inset_0_1px_8px_rgba(0,0,0,0.18)] ${
              error ? 'border-[#7a2a2a]/60 animate-shake-x' : 'border-club-stone/30'
            }`}
          />
          <div className="flex items-center justify-between mt-1">
            {error ? (
              <p className="text-xs text-[#e8a0a0] animate-slide-up">{error}</p>
            ) : (
              <p className="text-xs text-club-parchment-dim/40">2–12 个字符</p>
            )}
            <span className="text-xs text-club-parchment-dim/40">{nickname.length}/12</span>
          </div>
        </div>

        {/* Avatar picker */}
        <div>
          <label className="block text-sm text-club-parchment-dim mb-2">选择身份面具</label>
          <div className="grid grid-cols-4 gap-3">
            {avatarOptions.map((id) => {
              const meta = avatarMeta[id]
              const selected = avatarId === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setAvatarId(id); setError(null); setSaved(false) }}
                  className={`relative p-2 rounded-xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-brass ${
                    selected
                      ? 'identity-card ring-2 ring-club-brass/60 scale-105'
                      : 'bg-club-ink/45 hover:bg-club-walnut/70 ring-1 ring-club-stone/20 hover:ring-club-brass/25'
                  }`}
                  aria-label={`选择 ${meta.label} 面具`}
                  aria-pressed={selected}
                >
                  <div className="flex justify-center">
                    <Avatar id={id} size={40} />
                  </div>
                  <p className={`text-[10px] text-center mt-1 transition-colors ${selected ? 'text-club-brass-bright' : 'text-club-parchment-dim/40'}`}>
                    {meta.label}
                  </p>
                  {selected && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center rounded-full bg-club-brass text-club-ink animate-badge-pop">
                      <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor"><path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 1 1 1.4-1.4l3.1 3.1 6.8-6.8a1 1 0 0 1 1.4 0z" /></svg>
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <Button variant="ghost" onClick={onClose} full>
            取消
          </Button>
          <Button
            variant="brass"
            onClick={handleSave}
            loading={saving}
            disabled={!dirty || saved}
            full
          >
            {saved ? '已保存' : '保存'}
          </Button>
        </div>

        {/* Saved feedback */}
        {saved && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-900/20 border border-green-700/30 animate-slide-up">
            <svg className="w-4 h-4 text-green-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="text-sm text-green-300">资料已更新</span>
          </div>
        )}
      </div>
    </Modal>
  )
}
