import type { AppState } from './types'

const DAY = 24 * 60 * 60 * 1000

export function sampleVault(now = Date.now()): AppState {
  const stripe = 'hook-stripe'
  const github = 'hook-github'
  const shop = 'hook-shop'

  return {
    pingEnabled: false,
    hooks: [
      {
        id: stripe,
        name: 'Stripe invoice.paid',
        url: 'https://hooks.example.invalid/stripe/invoice-paid',
        expectedOutcome: 'row in orders table',
        idempotencyNote: 'Stripe event id / invoice id — retry must not insert a second order',
        createdAt: now - 12 * DAY,
      },
      {
        id: github,
        name: 'GitHub push',
        url: 'https://hooks.example.invalid/github/push',
        expectedOutcome: 'CI run started for the pushed SHA',
        idempotencyNote: 'Commit SHA is the key — same SHA should not re-fire side effects',
        createdAt: now - 8 * DAY,
      },
      {
        id: shop,
        name: 'Shop /fx',
        url: 'https://hooks.example.invalid/shop/fx',
        expectedOutcome: 'new quote in fx_quotes and cart total recomputed',
        idempotencyNote: 'Pair request id + quote timestamp so a retry does not double-apply',
        createdAt: now - 3 * DAY,
      },
    ],
    checks: [
      {
        id: 'chk-stripe-200',
        hookId: stripe,
        result: 'delivered-200',
        at: now - 2 * DAY - 15 * 60 * 1000,
        note: 'Receiver logged 200. Delivery is not the same as the row.',
      },
      {
        id: 'chk-stripe-yes',
        hookId: stripe,
        result: 'outcome-yes',
        at: now - 2 * DAY,
        note: 'orders row 1042 appeared for invoice in_1042',
      },
      {
        id: 'chk-github-200',
        hookId: github,
        result: 'delivered-200',
        at: now - DAY,
        note: 'Endpoint accepted the push event',
      },
      {
        id: 'chk-shop-200',
        hookId: shop,
        result: 'delivered-200',
        at: now - 2 * 60 * 60 * 1000,
        note: 'Receiver logged 200 OK',
      },
      {
        id: 'chk-shop-no',
        hookId: shop,
        result: 'outcome-no',
        at: now - 90 * 60 * 1000,
        note: 'No new row in fx_quotes; cart still showed the stale rate',
      },
    ],
  }
}
