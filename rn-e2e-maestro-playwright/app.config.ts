import type { ConfigContext, ExpoConfig } from 'expo/config'

/**
 * app.json holds the static config. The one dynamic bit: an HTTP-mode build
 * (EXPO_PUBLIC_API_MODE=http) talks plain http:// to the mock server on the host,
 * and Android release builds block cleartext traffic by default
 * ("Could not reach http://10.0.2.2:4010."). Allow it for that build only.
 * Run `expo prebuild --clean` after switching modes; this changes AndroidManifest.xml.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const httpMode = process.env.EXPO_PUBLIC_API_MODE === 'http'
  return {
    ...config,
    name: config.name ?? 'Northwind Supply',
    slug: config.slug ?? 'rn-e2e-maestro-playwright',
    plugins: [...(config.plugins ?? []), ['expo-build-properties', { android: { usesCleartextTraffic: httpMode } }]],
  }
}
