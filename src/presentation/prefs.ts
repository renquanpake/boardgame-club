import { useStore } from '@/store/useStore'
import type { PresentationPrefs } from './types'

const REDUCE_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(REDUCE_MOTION_QUERY).matches
}

export function readPrefs(): PresentationPrefs {
  const { muted, reduceMotion } = useStore.getState().settings
  return { muted, reduceMotion: reduceMotion || systemPrefersReducedMotion() }
}

export function subscribePrefs(onChange: (prefs: PresentationPrefs) => void): () => void {
  const emit = () => onChange(readPrefs())
  const unsubscribe = useStore.subscribe((state, prev) => {
    if (state.settings.muted !== prev.settings.muted || state.settings.reduceMotion !== prev.settings.reduceMotion) {
      emit()
    }
  })

  let media: MediaQueryList | null = null
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    media = window.matchMedia(REDUCE_MOTION_QUERY)
    const onMedia = () => emit()
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onMedia)
    else if (typeof media.addListener === 'function') media.addListener(onMedia)
  }

  return () => {
    unsubscribe()
    if (!media) return
    if (typeof media.removeEventListener === 'function') media.removeEventListener('change', () => undefined)
    else if (typeof media.removeListener === 'function') media.removeListener(() => undefined)
  }
}