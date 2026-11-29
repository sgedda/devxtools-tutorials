import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import type { Api } from '../api/client'
import { ApiError, type Scenario, type Session } from '../api/types'
import { T } from '../testIDs'
import { s } from '../theme'

export function LoginScreen({ api, scenario, onSignedIn }: { api: Api; scenario: Scenario; onSignedIn: (session: Session) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function signIn() {
    setBusy(true)
    setError(null)
    try {
      onSignedIn(await api.login(email, password))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={s.screen} testID={T.loginScreen}>
      <Text style={s.h1}>Northwind Supply</Text>
      <Text style={s.muted}>Sign in to order for your team.</Text>
      {error ? (
        <View style={s.error} testID={T.loginError}>
          <Text style={s.errorText}>{error}</Text>
        </View>
      ) : null}
      <Text style={s.label}>Email</Text>
      <TextInput
        testID={T.emailInput}
        style={s.input}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        placeholder="you@company.com"
        accessibilityLabel="Email"
      />
      <Text style={s.label}>Password</Text>
      <TextInput
        testID={T.passwordInput}
        style={s.input}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Password"
        accessibilityLabel="Password"
      />
      <Pressable testID={T.signInButton} accessibilityRole="button" style={[s.button, busy && s.buttonDisabled]} onPress={signIn} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Sign in</Text>}
      </Pressable>
      {/* Shows which mock scenario this launch picked up (launch argument or ?mockScenario=). */}
      <Text style={[s.muted, { marginTop: 24, fontSize: 12 }]} testID={T.scenarioLabel}>
        API: {api.mode} · scenario: {scenario}
      </Text>
    </View>
  )
}
