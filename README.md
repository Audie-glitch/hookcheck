# HookCheck

200 is not the same as it worked.

A local checklist and log for webhook outcomes. Receivers often report 200 OK while a downstream side-effect never happens. After a real event, you mark delivery, outcome yes, outcome no, or skipped, plus a time and an optional note. URLs and notes stay in this browser.

v1 is a local log, not a sender. It does not fire events for you and does not post a body to anyone.

## Port

Vite is bound to 127.0.0.1 port 5185 (strict).

## How to try
Needs Node.js 20+.

Open the app on port 5185. First visit loads the sample vault.

Sample hooks: Stripe invoice.paid, GitHub push, Shop /fx. Shop /fx ends on Outcome no.

Filter recent checks by hook. Log a new mark, reload, data stays under hookcheck-v1.

Delete is two clicks. GET ping is off unless you enable it; it only does a bare GET to the stored URL.

## Scope

Local-only Vite + React + TypeScript. Client-side. No login, no remotes, no deploy, no shop worker. Optional ping is GET only.

package.json scripts: dev, build, preview (all on 127.0.0.1:5185).
