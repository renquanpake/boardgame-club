import type { AppPorts } from './ports'
import { mockPorts } from './mockAdapter'
import { httpPorts } from './httpAdapter'

// Unified port entry — pages and store import `ports` from here.
// Uses httpPorts when VITE_USE_HTTP=true, otherwise falls back to mockPorts.
// This keeps page components untouched; only store and this file need to know the switch.

const useHttp = (import.meta as any).env?.VITE_USE_HTTP === 'true'

export const ports: AppPorts = useHttp ? httpPorts : mockPorts

