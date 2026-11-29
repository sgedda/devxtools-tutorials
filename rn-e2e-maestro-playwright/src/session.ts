import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Session } from './api/types'

/**
 * The signed-in session survives app restarts, like most real apps. This is the state
 * Maestro's `clearState: true` wipes (app data); on web each Playwright test gets a fresh
 * browser context, so localStorage starts empty there.
 */
const KEY = 'northwind.session'

export async function loadSession(): Promise<Session | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export const saveSession = (session: Session) => AsyncStorage.setItem(KEY, JSON.stringify(session))
export const clearSession = () => AsyncStorage.removeItem(KEY)
