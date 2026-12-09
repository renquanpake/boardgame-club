interface VibrateCapable {
  vibrate?: (pattern: number | number[]) => boolean
}

function vibrateFn(): ((pattern: number | number[]) => boolean) | null {
  if (typeof navigator === 'undefined') return null
  const holder = navigator as unknown as VibrateCapable
  return typeof holder.vibrate === 'function' ? holder.vibrate.bind(navigator) : null
}

export function hapticsSupported(): boolean {
  return vibrateFn() !== null
}

export function vibrate(pattern: number | number[], enabled: boolean): boolean {
  if (!enabled) return false
  const vib = vibrateFn()
  if (!vib) return false
  try {
    return vib(pattern)
  } catch {
    return false
  }
}