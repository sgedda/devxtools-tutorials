import { useState, type FormEvent } from 'react'
import { ApiError, signIn } from '../api/client'
import { navigate } from '../router'

export function SignInPage({ reason, next }: { reason: string | null; next: string | null }) {
  const [email, setEmail] = useState('maya.chen@northwind.example')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await signIn(email, password)
      navigate(next && next !== '/sign-in' ? next : '/orders', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card sign-in">
      <h1>Sign in</h1>
      {reason === 'expired' && (
        <p className="alert warning" role="alert">
          Your session has ended. Sign in again to pick up where you left off.
        </p>
      )}
      <form onSubmit={onSubmit} className="form">
        <label>
          Work email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="alert error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </section>
  )
}
