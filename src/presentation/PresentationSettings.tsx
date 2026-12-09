import { Volume2, VolumeX, Zap, ZapOff } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { readPrefs } from './prefs'

export function PresentationSettings() {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const systemReduce = readPrefs().reduceMotion && !settings.reduceMotion

  return (
    <div className="flex gap-1.5 items-center">
      <button
        className="scene-exit-btn touch-target"
        onClick={() => updateSettings({ muted: !settings.muted })}
        aria-pressed={settings.muted}
        aria-label={settings.muted ? '取消静音' : '静音'}
        title={settings.muted ? '取消静音' : '静音'}
      >
        {settings.muted ? <VolumeX className="w-4 h-4" aria-hidden /> : <Volume2 className="w-4 h-4" aria-hidden />}
      </button>
      <button
        className="scene-exit-btn touch-target"
        onClick={() => updateSettings({ reduceMotion: !settings.reduceMotion })}
        aria-pressed={settings.reduceMotion}
        aria-label={settings.reduceMotion ? '恢复动效' : '减少动效'}
        title={
          settings.reduceMotion
            ? '恢复动效'
            : systemReduce
              ? '减少动效（系统偏好已开启）'
              : '减少动效'
        }
      >
        {settings.reduceMotion ? <ZapOff className="w-4 h-4" aria-hidden /> : <Zap className="w-4 h-4" aria-hidden />}
      </button>
    </div>
  )
}