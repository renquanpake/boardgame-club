/**
 * 包厢道具 · 木刻线稿 SVG
 * 取代原来外挂的位图道具（斗地主牌匾、皇冠、信封、票箱、色环、弹巢），
 * 全部代码绘制：墨线 + 排线 + 线内套色。
 */

import type { CSSProperties } from 'react'

const INK = '#0A1219'

export function LandlordPlaque({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 160 58" className={className ?? 'prop-svg'} style={style} role="img" aria-label="地主牌匾">
      {/* 匾额框 */}
      <rect x="4" y="8" width="152" height="42" rx="4" fill="#8A2A20" stroke={INK} strokeWidth="3" />
      <rect x="10" y="14" width="140" height="30" rx="2" fill="none" stroke="#FFE9B8" strokeWidth="1.4" opacity=".7" />
      {/* 牌匾文字 */}
      <text x="80" y="37" textAnchor="middle" fill="#FFE9B8" style={{ font: '400 22px "ZCOOL XiaoWei", "Songti SC", serif', letterSpacing: '.22em' }}>地主</text>
      {/* 挂绳 */}
      <path d="M40 8 L40 2 M120 8 L120 2" stroke="#D8A944" strokeWidth="2" />
      <circle cx="40" cy="2" r="2.4" fill="#D8A944" />
      <circle cx="120" cy="2" r="2.4" fill="#D8A944" />
    </svg>
  )
}

export function AvalonCrown({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 64 64" className={className ?? 'prop-svg'} style={style} role="img" aria-label="王冠">
      <path d="M12 44 L8 16 L22 28 L32 10 L42 28 L56 16 L52 44 Z" fill="#D8A944" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M12 44 L52 44" stroke={INK} strokeWidth="2.6" />
      <circle cx="32" cy="20" r="3.2" fill="#B4372B" stroke={INK} strokeWidth="1.6" />
      <circle cx="18" cy="34" r="2.4" fill="#B4372B" stroke={INK} strokeWidth="1.4" />
      <circle cx="46" cy="34" r="2.4" fill="#B4372B" stroke={INK} strokeWidth="1.4" />
    </svg>
  )
}

export function AvalonEnvelope({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 84" className={className ?? 'prop-svg'} style={style} role="img" aria-label="封蜡任务函">
      <rect x="6" y="10" width="108" height="66" rx="3" fill="#E8DCC8" stroke={INK} strokeWidth="2.6" />
      <path d="M6 10 L60 48 L114 10" fill="none" stroke={INK} strokeWidth="2.6" />
      <path d="M6 76 L46 44 M114 76 L74 44" stroke={INK} strokeWidth="1.6" opacity=".5" />
      {/* 封蜡 */}
      <circle cx="60" cy="48" r="10" fill="#B4372B" stroke={INK} strokeWidth="2.2" />
      <text x="60" y="53" textAnchor="middle" fill="#FFE9B8" style={{ font: '400 11px "ZCOOL XiaoWei", serif' }}>密</text>
    </svg>
  )
}

export function SpyBallotBox({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 96 96" className={className ?? 'prop-svg'} style={style} role="img" aria-label="投票箱">
      <rect x="18" y="26" width="60" height="58" rx="4" fill="#22303E" stroke={INK} strokeWidth="3" />
      <rect x="18" y="26" width="60" height="10" fill="#3A4E63" stroke={INK} strokeWidth="2.4" />
      <path d="M40 26 v-8 h16 v8" fill="none" stroke={INK} strokeWidth="2.6" />
      {/* 投入的票 */}
      <path d="M38 12 l4 10 M58 12 l-4 10" stroke="#E8DCC8" strokeWidth="2.4" />
      <text x="48" y="62" textAnchor="middle" fill="#FFE9B8" style={{ font: '400 20px "ZCOOL XiaoWei", serif', letterSpacing: '.1em' }}>票</text>
    </svg>
  )
}

export function UnoColorRing({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 160 104" className={className ?? 'prop-svg'} style={style} role="img" aria-label="色环">
      <circle cx="80" cy="52" r="34" fill="none" stroke="#D8A944" strokeWidth="3" />
      <circle cx="80" cy="52" r="24" fill="none" stroke="#B4372B" strokeWidth="2.4" strokeDasharray="5 4" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <circle
          key={deg}
          cx={80 + 40 * Math.cos((deg * Math.PI) / 180)}
          cy={52 + 40 * Math.sin((deg * Math.PI) / 180)}
          r="6"
          fill={['#B4372B', '#FFD23F', '#2E4A3D', '#1D7AB8', '#D8A944', '#B4372B'][deg / 60]}
          stroke={INK}
          strokeWidth="1.8"
        />
      ))}
    </svg>
  )
}

export function LiarCylinder({ className, style, ...rest }: { className?: string; style?: CSSProperties; 'data-presentation'?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className ?? 'prop-svg'} style={style} role="img" aria-label="弹巢" {...rest}>
      <circle cx="48" cy="48" r="38" fill="#22303E" stroke={INK} strokeWidth="3" />
      <circle cx="48" cy="48" r="30" fill="none" stroke="#D8A944" strokeWidth="1.6" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
        <circle
          key={deg}
          cx={48 + 24 * Math.cos((deg * Math.PI) / 180)}
          cy={48 + 24 * Math.sin((deg * Math.PI) / 180)}
          r="5"
          fill={i % 3 === 0 ? '#B4372B' : '#3A4E63'}
          stroke={INK}
          strokeWidth="1.6"
        />
      ))}
      <circle cx="48" cy="48" r="6" fill="#D8A944" stroke={INK} strokeWidth="2" />
    </svg>
  )
}

export const props = {
  plaque: LandlordPlaque,
  crown: AvalonCrown,
  envelope: AvalonEnvelope,
  ballot: SpyBallotBox,
  ring: UnoColorRing,
  cylinder: LiarCylinder,
}