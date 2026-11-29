import { Platform } from 'react-native'
import { isScenario } from './api/backend'
import type { Scenario } from './api/types'

/**
 * Which backend scenario this run uses.
 *  - native: a launch argument, e.g. Maestro `launchApp: { arguments: { mockScenario: payment-declined } }`
 *  - web:    a query parameter, e.g. Playwright `page.goto('/?mockScenario=payment-declined')`
 *  - else:   EXPO_PUBLIC_SCENARIO, else 'default'
 */
export function readScenario(): Scenario {
  let fromRun: unknown
  if (Platform.OS === 'web') {
    fromRun = new URLSearchParams(globalThis.location?.search ?? '').get('mockScenario')
  } else {
    try {
      // Native module; not linked in Expo Go (use a development or release build).
      const { LaunchArguments } = require('react-native-launch-arguments') as typeof import('react-native-launch-arguments')
      fromRun = LaunchArguments.value<{ mockScenario?: string }>().mockScenario
    } catch {
      fromRun = undefined
    }
  }
  if (isScenario(fromRun)) return fromRun
  const fromEnv = process.env.EXPO_PUBLIC_SCENARIO
  return isScenario(fromEnv) ? fromEnv : 'default'
}
