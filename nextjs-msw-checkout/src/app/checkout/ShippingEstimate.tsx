'use client'

import { useEffect, useState } from 'react'
import { API_URL } from '@/lib/config'
import { formatMoney } from '@/lib/money'
import type { ShippingOption, ShippingQuote } from '@/lib/types'
import { mswReady } from '@/mocks/browser-ready'

export type SelectedShipping = ShippingOption

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; quote: ShippingQuote }

/**
 * Step 2: a Client Component fetching the upstream API from the BROWSER.
 * Here MSW's service worker answers, with the same handler the Node server uses
 * when the Server Action asks for the same quote.
 */
export function ShippingEstimate({
  postalCode,
  selected,
  onSelect,
}: {
  postalCode: string
  selected: ShippingOption['id']
  onSelect: (option: ShippingOption) => void
}) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const valid = /^\d{3}\s?\d{2}$/.test(postalCode.trim())

  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setState({ kind: 'loading' })
      try {
        await mswReady()
        const response = await fetch(`${API_URL}/shipping/quote?postalCode=${encodeURIComponent(postalCode.trim())}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const quote = (await response.json()) as ShippingQuote
        setState({ kind: 'ready', quote })
        onSelect(quote.options.find((o) => o.id === selected) ?? quote.options[0])
      } catch {
        if (!controller.signal.aborted) setState({ kind: 'error', message: "Couldn't get shipping rates." })
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // onSelect/selected intentionally excluded: only a new postal code triggers a new quote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postalCode, valid])

  return (
    <fieldset className="shipping-options" aria-label="Shipping method" aria-busy={state.kind === 'loading'}>
      <legend>Shipping method</legend>
      {!valid && state.kind !== 'ready' && <p className="muted small">Enter a postal code to see delivery options.</p>}
      {valid && state.kind === 'loading' && (
        <p className="muted small" data-testid="shipping-loading">
          <span className="spinner" aria-hidden="true" /> Getting rates…
        </p>
      )}
      {state.kind === 'error' && <p className="error-text small">{state.message}</p>}
      {state.kind === 'ready' &&
        state.quote.options.map((option) => (
          <label key={option.id} className={`option ${selected === option.id ? 'selected' : ''}`}>
            <input
              type="radio"
              name="shipping-choice"
              value={option.id}
              checked={selected === option.id}
              onChange={() => onSelect(option)}
            />
            <span className="option-label">{option.label}</span>
            <span className="muted small">{option.eta}</span>
            <span className="option-price">{option.price === 0 ? 'Free' : formatMoney(option.price)}</span>
          </label>
        ))}
    </fieldset>
  )
}
