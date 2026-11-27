import type { User } from './types'

export interface Session {
  accessToken: string
  refreshToken: string
  user: User
}

export const SESSION_STORAGE_KEY = 'northwind.session'

export function loadSession(): Session | null {
  const raw = localStorage.getItem(SESSION_STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Session
  } catch {
    return null
  }
}

export function saveSession(session: Session): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  emit({ type: 'signed-in', session })
}

export function clearSession(reason: 'expired' | 'signed-out'): void {
  localStorage.removeItem(SESSION_STORAGE_KEY)
  emit({ type: 'signed-out', reason })
}

export type SessionEvent =
  | { type: 'refreshing' }
  | { type: 'refreshed' }
  | { type: 'signed-in'; session: Session }
  | { type: 'signed-out'; reason: 'expired' | 'signed-out' }

const listeners = new Set<(event: SessionEvent) => void>()

export function onSessionEvent(listener: (event: SessionEvent) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emit(event: SessionEvent): void {
  for (const listener of listeners) listener(event)
}
