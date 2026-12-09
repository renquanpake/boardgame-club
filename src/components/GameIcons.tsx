import {
  Crown,
  Bomb,
  Trophy,
  Swords,
  Shield,
  Target,
  Search,
  Scale,
  Palette,
  type LucideIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'

// Re-export Lucide icons for direct use
export {
  Crown,
  Bomb,
  Trophy,
  Swords,
  Shield,
  Target,
  Search,
  Scale,
  Palette,
}

// Icon size presets
export const iconSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 28,
} as const

// Inline icon wrapper — keeps spacing consistent when replacing Emoji
export function Icon({
  icon: IconComp,
  size = iconSizes.md,
  className,
  style,
  'aria-label': ariaLabel,
}: {
  icon: LucideIcon
  size?: number
  className?: string
  style?: CSSProperties
  'aria-label'?: string
}) {
  return (
    <IconComp
      size={size}
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={style}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    />
  )
}

// ─── Original SVG icons (no Lucide equivalent) ───

// Revolver / pistol silhouette — original, not copied from any commercial source.
// Used for liar's bar "扣动扳机" and penalty cues. Stylized mechanical shape.
export function RevolverIcon({ size = iconSizes.md, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={style}
      aria-hidden
    >
      {/* Barrel */}
      <path d="M3 10h12a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-1" />
      {/* Cylinder */}
      <circle cx="16" cy="13" r="3.2" />
      <circle cx="16" cy="13" r="1" fill="currentColor" stroke="none" />
      {/* Grip */}
      <path d="M6 13l-2 5h4l1.5-4" />
      {/* Hammer */}
      <path d="M20 9l1.5-1.5M20 9l-1.5-1" />
    </svg>
  )
}

// Impact / burst — original SVG for "explosion" / hit feedback.
// Radial spike burst, no fire/blood, just mechanical impact ring.
export function ImpactIcon({ size = iconSizes.md, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={style}
      aria-hidden
    >
      {/* Central burst */}
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.5 4.5l2.8 2.8M16.7 16.7l2.8 2.8M19.5 4.5l-2.8 2.8M7.3 16.7l-2.8 2.8" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" opacity="0.6" />
    </svg>
  )
}

// Joker card emblem — original SVG for "王炸" rocket type label.
// A star+sparkle composition representing a wild card.
export function JokerIcon({ size = iconSizes.md, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={style}
      aria-hidden
    >
      <path d="M12 3l2.2 5.5L20 9l-4.5 3.8L17 19l-5-3.2L7 19l1.5-6.2L4 9l5.8-.5z" />
      <circle cx="12" cy="11" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

// Blank card back — for "暗出" (face-down play) in liar's bar.
export function CardBackIcon({ size = iconSizes.md, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={style}
      aria-hidden
    >
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 11h8M8 15h8" opacity="0.5" />
    </svg>
  )
}

// Dagger — for mission member marker in Avalon.
export function DaggerIcon({ size = iconSizes.md, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={style}
      aria-hidden
    >
      <path d="M12 2l2 3-2 4-2-4z" />
      <path d="M12 9v9" />
      <path d="M9 18h6" />
      <path d="M10 21h4" />
    </svg>
  )
}
