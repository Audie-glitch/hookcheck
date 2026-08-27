export type CheckResult = 'delivered-200' | 'outcome-yes' | 'outcome-no' | 'skipped'

export interface Hook {
  id: string
  name: string
  url: string
  expectedOutcome: string
  idempotencyNote: string
  createdAt: number
}

export interface Check {
  id: string
  hookId: string
  result: CheckResult
  at: number
  note: string
}

export interface AppState {
  hooks: Hook[]
  checks: Check[]
  pingEnabled: boolean
}

export const RESULT_LABEL: Record<CheckResult, string> = {
  'delivered-200': 'Delivered 200',
  'outcome-yes': 'Outcome yes',
  'outcome-no': 'Outcome no',
  skipped: 'Skipped',
}

export function emptyState(): AppState {
  return { hooks: [], checks: [], pingEnabled: false }
}

export function newId(): string {
  return crypto.randomUUID()
}
