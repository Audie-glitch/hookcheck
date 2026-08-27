import { useEffect, useMemo, useState } from 'react'
import { sampleVault } from './sample'
import { loadState, saveState } from './storage'
import {
  RESULT_LABEL,
  emptyState,
  newId,
  type CheckResult,
  type Hook,
} from './types'
import './App.css'

const RESULTS: CheckResult[] = ['delivered-200', 'outcome-yes', 'outcome-no', 'skipped']

type Pending =
  | { kind: 'none' }
  | { kind: 'delete-hook'; id: string }
  | { kind: 'delete-check'; id: string }
  | { kind: 'sample' }
  | { kind: 'clear' }

type PingView = { status?: number; error?: string; at: number }

function formatWhen(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

function toLocalInput(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function lastCheckFor(hookId: string, checks: { hookId: string; at: number; result: CheckResult }[]) {
  return checks
    .filter((c) => c.hookId === hookId)
    .sort((a, b) => b.at - a.at)[0]
}

function canPing(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'Only http(s) URLs'
    }
    return null
  } catch {
    return 'Not a valid URL'
  }
}

async function getPing(url: string): Promise<PingView> {
  const at = Date.now()
  const bad = canPing(url)
  if (bad) return { error: bad, at }
  try {
    const res = await fetch(url, { method: 'GET', cache: 'no-store' })
    return { status: res.status, at }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error'
    return { error: `${message} (browser GET; CORS often blocks this)`, at }
  }
}

function emptyHookForm() {
  return { name: '', url: '', expectedOutcome: '', idempotencyNote: '' }
}

export default function App() {
  const [state, setState] = useState(() => loadState(sampleVault()))
  const [pending, setPending] = useState<Pending>({ kind: 'none' })
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(emptyHookForm)
  const [selectedHookId, setSelectedHookId] = useState<string>('all')
  const [logHookId, setLogHookId] = useState('')
  const [logResult, setLogResult] = useState<CheckResult>('delivered-200')
  const [logAt, setLogAt] = useState(() => toLocalInput(Date.now()))
  const [logNote, setLogNote] = useState('')
  const [pings, setPings] = useState<Record<string, PingView>>({})
  const [pingingId, setPingingId] = useState<string | null>(null)

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    if (logHookId && state.hooks.some((h) => h.id === logHookId)) return
    if (state.hooks[0]) setLogHookId(state.hooks[0].id)
  }, [state.hooks, logHookId])

  const dirty = state.hooks.length > 0 || state.checks.length > 0

  const filteredChecks = useMemo(() => {
    const rows = selectedHookId === 'all'
      ? state.checks
      : state.checks.filter((c) => c.hookId === selectedHookId)
    return [...rows].sort((a, b) => b.at - a.at)
  }, [state.checks, selectedHookId])

  const hookName = useMemo(() => {
    const map = new Map(state.hooks.map((h) => [h.id, h.name]))
    return (id: string) => map.get(id) ?? 'Removed hook'
  }, [state.hooks])

  function resetPending() {
    setPending({ kind: 'none' })
  }

  function addHook() {
    const name = form.name.trim()
    const expectedOutcome = form.expectedOutcome.trim()
    if (!name || !expectedOutcome) return
    const hook: Hook = {
      id: newId(),
      name,
      url: form.url.trim(),
      expectedOutcome,
      idempotencyNote: form.idempotencyNote.trim(),
      createdAt: Date.now(),
    }
    setState((prev) => ({ ...prev, hooks: [hook, ...prev.hooks] }))
    setLogHookId(hook.id)
    setSelectedHookId(hook.id)
    setForm(emptyHookForm())
    setShowAdd(false)
    resetPending()
  }

  function logCheck() {
    if (!logHookId) return
    const parsed = Date.parse(logAt)
    const at = Number.isFinite(parsed) ? parsed : Date.now()
    setState((prev) => ({
      ...prev,
      checks: [
        {
          id: newId(),
          hookId: logHookId,
          result: logResult,
          at,
          note: logNote.trim(),
        },
        ...prev.checks,
      ],
    }))
    setLogNote('')
    setLogAt(toLocalInput(Date.now()))
    resetPending()
  }

  function askDeleteHook(id: string) {
    if (pending.kind === 'delete-hook' && pending.id === id) {
      setState((prev) => ({
        ...prev,
        hooks: prev.hooks.filter((h) => h.id !== id),
        checks: prev.checks.filter((c) => c.hookId !== id),
      }))
      if (selectedHookId === id) setSelectedHookId('all')
      if (logHookId === id) setLogHookId('')
      resetPending()
      return
    }
    setPending({ kind: 'delete-hook', id })
  }

  function askDeleteCheck(id: string) {
    if (pending.kind === 'delete-check' && pending.id === id) {
      setState((prev) => ({
        ...prev,
        checks: prev.checks.filter((c) => c.id !== id),
      }))
      resetPending()
      return
    }
    setPending({ kind: 'delete-check', id })
  }

  function loadSample() {
    if (dirty && pending.kind !== 'sample') {
      setPending({ kind: 'sample' })
      return
    }
    const next = sampleVault()
    setState(next)
    setSelectedHookId('all')
    setLogHookId(next.hooks[0]?.id ?? '')
    setShowAdd(false)
    resetPending()
  }

  function clearVault() {
    if (pending.kind !== 'clear') {
      setPending({ kind: 'clear' })
      return
    }
    setState(emptyState())
    setSelectedHookId('all')
    setLogHookId('')
    setPings({})
    resetPending()
  }

  async function pingHook(hook: Hook) {
    if (!state.pingEnabled) return
    setPingingId(hook.id)
    const view = await getPing(hook.url)
    setPings((prev) => ({ ...prev, [hook.id]: view }))
    setPingingId(null)
  }

  return (
    <div className="app">
      <header className="masthead">
        <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#1b1a17" />
          <path d="M11.2 6.8v12.1c0 3.7 3.1 6.6 6.9 6.6 3.7 0 6.7-2.9 6.7-6.5" stroke="#d4893a" strokeWidth="2.35" fill="none" strokeLinecap="round" />
          <path d="M22.4 15.4l2.6-3.1" stroke="#d4893a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M8.6 16.8l3.6 3.6 8.1-8.4" stroke="#6fbf8a" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h1 className="wordmark">Hook<em>Check</em></h1>
        <div className="pills">
          <span className="pill">local checklist</span>
          <span className="pill">{state.pingEnabled ? 'GET ping on' : 'GET ping off'}</span>
        </div>
      </header>
      <p className="tagline">200 is not the same as it worked.</p>
      <p className="blurb">
        After a real event, mark whether the receiver answered 200 and whether the
        downstream outcome actually happened. Nothing is posted automatically.
        Optional ping is a bare GET you turn on — no body, no crafted request.
      </p>

      <div className="layout">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Hooks</h2>
            <div className="toolbar">
              <button type="button" className="btn" onClick={() => { setShowAdd((v) => !v); resetPending() }}>
                {showAdd ? 'Close' : 'Add hook'}
              </button>
              <button type="button" className={pending.kind === 'sample' ? 'btn btn-warn' : 'btn'} onClick={loadSample}>
                {pending.kind === 'sample' ? 'Replace with sample?' : 'Load sample vault'}
              </button>
              <button type="button" className={pending.kind === 'clear' ? 'btn btn-warn' : 'btn btn-ghost'} onClick={clearVault}>
                {pending.kind === 'clear' ? 'Confirm clear' : 'Clear'}
              </button>
            </div>
          </div>

          <label className="switch">
            <input
              type="checkbox"
              checked={state.pingEnabled}
              onChange={(e) => {
                setState((prev) => ({ ...prev, pingEnabled: e.target.checked }))
                resetPending()
              }}
            />
            Enable GET health ping (off by default; never sends a body)
          </label>
          {state.pingEnabled && (
            <p className="hint">
              Only for a URL you typed and own. Shows the status code. CORS may
              hide the response even when the host is up.
            </p>
          )}

          {showAdd && (
            <div style={{ marginTop: '0.9rem' }}>
              <div className="row2">
                <div className="field">
                  <label htmlFor="hook-name">Name</label>
                  <input id="hook-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Stripe invoice.paid" />
                </div>
                <div className="field">
                  <label htmlFor="hook-url">URL (stored locally)</label>
                  <input id="hook-url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://your-host.example/hook" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="hook-out">Expected outcome</label>
                <input id="hook-out" value={form.expectedOutcome} onChange={(e) => setForm({ ...form, expectedOutcome: e.target.value })} placeholder="row in orders table" />
              </div>
              <div className="field">
                <label htmlFor="hook-idemp">Idempotency key note (optional)</label>
                <input id="hook-idemp" value={form.idempotencyNote} onChange={(e) => setForm({ ...form, idempotencyNote: e.target.value })} placeholder="Reuse invoice id so a retry does not double-insert" />
              </div>
              <button type="button" className="btn btn-primary" onClick={addHook} disabled={!form.name.trim() || !form.expectedOutcome.trim()}>
                Save hook
              </button>
            </div>
          )}

          {state.hooks.length === 0 ? (
            <p className="empty">No hooks yet. Add one, or load the sample vault.</p>
          ) : (
            <ul className="hook-list" style={{ marginTop: '0.85rem' }}>
              {state.hooks.map((hook) => {
                const last = lastCheckFor(hook.id, state.checks)
                const selected = selectedHookId === hook.id
                const ping = pings[hook.id]
                return (
                  <li key={hook.id}>
                    <div
                      className={`hook-card${selected ? ' selected' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedHookId(hook.id)
                        setLogHookId(hook.id)
                        resetPending()
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedHookId(hook.id)
                          setLogHookId(hook.id)
                          resetPending()
                        }
                      }}
                    >
                      <div className="hook-top">
                        <h3 className="hook-name">{hook.name}</h3>
                        {last ? (
                          <span className={`badge ${last.result}`}>{RESULT_LABEL[last.result]}</span>
                        ) : (
                          <span className="badge skipped">No checks</span>
                        )}
                      </div>
                      <p className="hook-expect">Expect: {hook.expectedOutcome}</p>
                      {hook.idempotencyNote && <p className="hook-idemp">Idempotency: {hook.idempotencyNote}</p>}
                      {hook.url && <p className="hook-url">{hook.url}</p>}
                      <div className="hook-actions">
                        {state.pingEnabled && hook.url && (
                          <button
                            type="button"
                            className="btn"
                            disabled={pingingId === hook.id || !!canPing(hook.url)}
                            onClick={(e) => {
                              e.stopPropagation()
                              void pingHook(hook)
                            }}
                          >
                            {pingingId === hook.id ? 'Pinging…' : 'Ping URL'}
                          </button>
                        )}
                        <button
                          type="button"
                          className={pending.kind === 'delete-hook' && pending.id === hook.id ? 'btn btn-warn' : 'btn btn-ghost'}
                          onClick={(e) => {
                            e.stopPropagation()
                            askDeleteHook(hook.id)
                          }}
                        >
                          {pending.kind === 'delete-hook' && pending.id === hook.id ? 'Confirm delete' : 'Delete'}
                        </button>
                      </div>
                      {ping && (
                        <p className="ping-box">
                          {ping.status !== undefined
                            ? `GET status ${ping.status} · ${formatWhen(ping.at)}`
                            : `GET failed: ${ping.error}`}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div>
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Log a check</h2>
            </div>
            <p className="hint">Human mark after a real event. You decide if the side-effect happened.</p>
            <div className="field">
              <label htmlFor="log-hook">Hook</label>
              <select
                id="log-hook"
                value={logHookId}
                onChange={(e) => {
                  setLogHookId(e.target.value)
                  setSelectedHookId(e.target.value)
                  resetPending()
                }}
              >
                {state.hooks.length === 0 && <option value="">No hooks</option>}
                {state.hooks.map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
            </div>
            <div className="results" role="group" aria-label="Result">
              {RESULTS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`result${logResult === r ? ` on-${r}` : ''}`}
                  onClick={() => { setLogResult(r); resetPending() }}
                >
                  {RESULT_LABEL[r]}
                </button>
              ))}
            </div>
            <div className="row2">
              <div className="field">
                <label htmlFor="log-at">When</label>
                <input id="log-at" type="datetime-local" value={logAt} onChange={(e) => setLogAt(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="log-note">Note (optional)</label>
                <input id="log-note" value={logNote} onChange={(e) => setLogNote(e.target.value)} placeholder="orders row 1042 appeared" />
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={logCheck} disabled={!logHookId}>
              Save check
            </button>
          </section>

          <section className="panel" style={{ marginTop: '1.15rem' }}>
            <div className="panel-head">
              <h2 className="panel-title">Recent checks</h2>
              <div className="toolbar">
                <label className="switch">
                  Filter
                  <select
                    value={selectedHookId}
                    onChange={(e) => {
                      setSelectedHookId(e.target.value)
                      if (e.target.value !== 'all') setLogHookId(e.target.value)
                      resetPending()
                    }}
                  >
                    <option value="all">All hooks</option>
                    {state.hooks.map((h) => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            {filteredChecks.length === 0 ? (
              <p className="empty">No checks in this filter.</p>
            ) : (
              <ul className="check-list">
                {filteredChecks.map((check) => (
                  <li key={check.id} className="check-card" style={{ cursor: 'default' }}>
                    <div className="check-top">
                      <strong>{hookName(check.hookId)}</strong>
                      <span className={`badge ${check.result}`}>{RESULT_LABEL[check.result]}</span>
                      <span className="check-when">{formatWhen(check.at)}</span>
                    </div>
                    {check.note && <p className="check-note">{check.note}</p>}
                    <div className="check-actions">
                      <button
                        type="button"
                        className={pending.kind === 'delete-check' && pending.id === check.id ? 'btn btn-warn' : 'btn btn-ghost'}
                        onClick={() => askDeleteCheck(check.id)}
                      >
                        {pending.kind === 'delete-check' && pending.id === check.id ? 'Confirm delete' : 'Delete'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
