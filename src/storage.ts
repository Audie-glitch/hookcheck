import { emptyState, type AppState, type Check, type CheckResult, type Hook } from './types'

export const STORAGE_KEY = 'hookcheck-v1'

const RESULTS: CheckResult[] = ['delivered-200', 'outcome-yes', 'outcome-no', 'skipped']

function isString(v: unknown): v is string {
  return typeof v === 'string'
}

function isResult(v: unknown): v is CheckResult {
  return isString(v) && (RESULTS as string[]).includes(v)
}

function asHook(value: unknown): Hook | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<Hook>
  if (!isString(row.id) || !isString(row.name)) return null
  return {
    id: row.id,
    name: row.name,
    url: isString(row.url) ? row.url : '',
    expectedOutcome: isString(row.expectedOutcome) ? row.expectedOutcome : '',
    idempotencyNote: isString(row.idempotencyNote) ? row.idempotencyNote : '',
    createdAt: typeof row.createdAt === 'number' ? row.createdAt : Date.now(),
  }
}

function asCheck(value: unknown): Check | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<Check>
  if (!isString(row.id) || !isString(row.hookId) || !isResult(row.result)) return null
  return {
    id: row.id,
    hookId: row.hookId,
    result: row.result,
    at: typeof row.at === 'number' ? row.at : Date.now(),
    note: isString(row.note) ? row.note : '',
  }
}

export function loadState(fallback: AppState): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<AppState>
    const hooks = Array.isArray(parsed.hooks)
      ? parsed.hooks.map(asHook).filter((h): h is Hook => h !== null)
      : []
    const checks = Array.isArray(parsed.checks)
      ? parsed.checks.map(asCheck).filter((c): c is Check => c !== null)
      : []
    return {
      hooks,
      checks,
      pingEnabled: parsed.pingEnabled === true,
    }
  } catch {
    return emptyState()
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      hooks: state.hooks,
      checks: state.checks,
      pingEnabled: state.pingEnabled === true,
    }),
  )
}
