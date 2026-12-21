# Vending

A public home page plus an invite-only dashboard, analytics and alerts for the Lux Life smart vending machines on
**Haha Vending**, served at **https://vending.ridwankhondoker.dev**. It is a web version of the Haha merchant app (machines, shelves and
stock, orders, products, restocks) plus what the app doesn't do: cross-machine analytics, restock pick lists, shelf
recounts, and alerts by email or Slack.

The home page (`/`) tells buildings and businesses what Lux Life does, shows a live, anonymised look inside the app and
takes inquiries (see [Home page](#home-page)). The dashboard is at `/dashboard`: one **Vending** screen with tabs (Today, Machines, Sales, Stock & restocks, Alerts) and a page per
machine, with the Lux Life cooler drawn from a photo whose door swings open onto the live shelves. It is the same page
the Happy To Deliver backend shows under Analytics › Vending, ported from its clone kit: same layout, wording, colours
(the Homebase theme) and rules. The CSS is carried over verbatim in `src/app/vending.css`; the page is
`src/app/(app)/dashboard/page.tsx` with its tabs in `src/components/vending/`. Every tab and filter is in the URL, and
old links (`/?tab=…`, `/machines/…`) redirect to the same view under `/dashboard`.

> **This folder lives in a public repository.** It contains code only. Haha credentials, the webhook secret and all
> sales data live in Railway variables and the database, never in git. Don't commit `.env` files or CSV exports.

## How it works

```
Haha Open Platform (thor-openapi.hahavending.com, read-only)
   │  every 2 min: machines + online state, today's sales
   │  every 10 min: + product catalogue, shelf layouts (slot stock), restock log
   │  every 6 h: + 30 days of sales (first run backfills everything)
   ▼
Postgres (synced copy + our own data: alerts, restock visits, par levels, settings)
   │  after every sync: alert rules → open / update / resolve alerts → email / Slack
   ▼
Next.js pages (server-rendered per request, invite-only, optional 2FA)
```

The scheduler runs inside the web server (`src/instrumentation.ts`); a lease row in the database stops two runs from
overlapping. Haha webhooks are supported but optional (see below): polling already covers everything, and Haha sends
most data events in batches about every two hours anyway.

| Area | Where |
|---|---|
| Haha API client (token cache, paging, retries) and record normalisers | `src/lib/haha/` |
| Sync engine and schedule | `src/lib/server/sync.ts`, `src/instrumentation.ts`, `scripts/sync.ts` |
| Alert rules, daily summary, notifications | `src/lib/server/alerts.ts`, `src/lib/server/notify.ts` |
| Stock, pick lists, uptime, analytics queries | `src/lib/server/stock.ts`, `uptime.ts`, `analytics.ts`, `orders.ts` |
| Webhook receiver (HMAC-verified) | `src/app/api/webhooks/haha/route.ts` |
| Pages | `src/app/(site)/` (home page), `src/app/(app)/` (dashboard and admin pages), `src/app/(public)/` (login, invite, reset) |
| Home page, its live data and the contact form | `src/components/landing/`, `src/app/landing.css`, `src/lib/server/landing.ts`, `src/lib/server/leads.ts` |
| Host businesses (who sees which machines) | `src/lib/server/access.ts`, `src/app/(app)/businesses/` |
| Request guard, accounts, 2FA, audit log (shared with Automated Finance) | `src/proxy.ts`, `src/lib/security/`, `src/lib/server/accounts.ts` |

Stack: Next.js 16, TypeScript, Tailwind 4, Prisma 6 + PostgreSQL, Chart.js, GSAP + ScrollTrigger (home page only).

## What the Haha data looks like (and how the app copes)

- **Stock counts go negative.** The machines count every sale against stock, but restocks are rarely recorded in the
  Haha app, so most counts are below zero (Snickers at Modera Lofts was −108 when this was built). The app shows those
  as “Count off”, keeps them out of low-stock alerts, and raises a low-priority “recount needed” notice instead.
  **Restock through the Haha app** (or adjust counts there) and the stock views become exact.
- **Shelf recounts fix the counts.** On Stock & restocks, **Recount this machine** opens the door with a number box on
  each product (and a “New count” column in the stock sheet). Saving records a restock visit by the signed-in person;
  each count then replaces Haha's until Haha records a newer stock operation for that machine, as the count minus the
  paid units sold since (`StockCount`, `src/lib/server/recount.ts` and `stock.ts`). A purple dot marks those counts.
- **Pick lists come from sales.** “Bring on the next visit” lists everything sold since the last restock (a recount here
  or a Haha restock), which is reliable because it comes from payments.
- **Slot capacity is not set** in Haha (always 0), so “low” means at or below a par level: a default in Settings
  (2), overridable per product on the Products page.
- **Some product costs are wrong in Haha** (e.g. a $95 cost on a $2.50 item). Costs above the selling price are left
  out of margin figures and flagged “Check in Haha” on the Products page.
- The API token lasts about a day (the docs say 15). It's cached encrypted in the database and renewed an hour early.
- Replenishment tasks (`/replenishments`) return “not enabled for this merchant”; the app doesn't need them.

## Roles

| Role | Can |
|---|---|
| Public (signed out) | The home page, and the Vending page read-only: machines as “Machine 1…5” (no building names, addresses, sticker numbers or notes), no people, no money; order counts, units sold and charts of them, stock, the cooler and alerts |
| Host business (a Viewer in a business) | Only that business's machines, with real names: orders, items, stock, the cooler and their alerts. No money, no other machines, no staff pages |
| Viewer | Every machine with real names |
| Editor | + shelf recounts (restockers), Sync now |
| Admin | + money everywhere (prices, costs, revenue, totals, margins), CSV export, Products (par levels), Settings, Users, Businesses and Leads |

Money is removed on the server for everyone but admins, not hidden: every price, cost, revenue, total and margin field is
stripped before rendering (`src/lib/server/strip.ts`), so no dollar amount reaches their browser, and best sellers rank
by units. The public view is anonymised on the server too (`src/lib/server/anonymize.ts`): machines are numbered by
Haha id and addressed as M1…, people, notes and alert details are dropped, and machine names are replaced inside any
text such as alert titles. It is cached for a minute per address. Pages and responses stay `noindex`.

### Host businesses

A **business** is a building or company hosting machines. On **Businesses** (admins), add one and set each machine's
“Placed with”; then on **Users**, invite its people with that business chosen. They are always Viewers and see only
its machines (the server filters every view by `visibleMachines`), never money, global alerts or staff pages, and they
can't record recounts. A machine belongs to at most one business; unassigned machines are seen by staff only. Someone
can be moved into or out of a business from Users.

The app never changes anything in Haha (no prices, no device commands): it only reads. Shelf recounts are stored here.

## Home page

`/` is public and built for sharing (Open Graph card: `public/images/vending/og-card.png`). Motion is GSAP with
ScrollTrigger: one load sequence, then on desktop the hero is pinned and scrubbed by scroll (the cooler door opens, the
shelves fill with real product photos, the three steps of a purchase replace the headline); further down, the host
cards rise once, the live numbers count up once and the dashboard preview tilts into place. With reduced motion
nothing moves or pins and everything is shown as it ends up; on phones nothing is pinned.

Its numbers come from the same views as the dashboard, through the same filters (no money, machines anonymised), at
most once a minute (`src/lib/server/landing.ts`). The preview shows the best-stocked machine's real cooler.

The contact form saves every inquiry to **Leads** (admins), then emails it (reply-to: the sender) to the list set on
that page, or to every admin, once `RESEND_API_KEY` and `MAIL_FROM` are set. A hidden field catches bots, and each
address may send 5 inquiries per 15 minutes (60 an hour in total).

## Happy To Deliver backend API

The HTD admin and manager panels show this dashboard read-only through `/api/htd/*` (`src/app/api/htd/`,
`src/lib/server/htd.ts`). Each call needs `Authorization: Bearer $HTD_API_TOKEN` (same value as `VENDING_API_TOKEN`
on the HTD backend); a signed-in session doesn't count, only GET is accepted (and POST for recounts), and without the
variable the API is off. The page and the API read the same view functions (`src/lib/server/views.ts`), so both
dashboards always agree; their shapes follow the clone kit's contract.
HTD decides who sees which machines (machines are linked to HTD buildings there) and passes them as `?machines=ID,ID`;
an empty list returns nothing. `/api/htd/catalog` lists every machine, for linking them.

| Route | What |
|---|---|
| `catalog` | Every machine (id, name, location, online, removed) |
| `overview` | Today vs yesterday, month vs last month, machines, 14-day trend, best sellers, open alerts, latest orders |
| `machines`, `machines/{id}` | Machine list with sales and stock health; one machine in full (uptime, stock, pick list, history) |
| `sales` | Analytics over `?range=` or `?from=&to=` |
| `orders` | Orders, 50 a page (`range`, `status`, `q`, `machine`, `page`) |
| `stock` | Stock per machine, pick lists, restock log |
| `alerts` | Open and recently resolved alerts (`?global=1` adds the ones not about a machine) |
| `POST restocks` | A shelf recount: `{ machineId, by, counts: [{ productId, count }] }`, 201 `{ ok, visitId, at, counted }` or 400/404 `{ error }` |

If `IP_ALLOWLIST` is set, add the HTD backend's outbound IP to it.

## Alerts

Evaluated every minute. One alert per problem; it closes itself when the problem clears.

| Alert | Severity | Rule (Settings → Alert rules) |
|---|---|---|
| Machine offline | Critical | Offline for 15+ minutes. A message also goes out when it's back online. |
| Haha sync failing | Critical | Three failed syncs in a row. |
| Low or empty stock | Warning | Per machine: products at or below par (counts below zero excluded). |
| Restock due | Warning | 7+ days since the machine's last recorded restock. |
| No sales | Warning | Online, but no paid order for 24+ hours **and** 4× its usual gap between orders. |
| Payment problem | Info | Unpaid order or failed payment in the last 3 days. |
| Recount needed | Info | Haha counts below zero on a machine. |

Notifications (Settings → Notifications): email through Resend and/or a Slack incoming webhook. By default critical
and warning alerts are sent, plus a **daily summary at 7 AM** (yesterday's sales per machine, open alerts, restock list).
Without a channel, alerts still show in the app (badge in the header, Alerts page, dashboard).

## Local setup

Requirements: Node 22+, PostgreSQL 14+.

```bash
cd vending
cp .env.example .env          # DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL, HAHA_APP_KEY, HAHA_APP_SECRET; APP_URL=http://localhost:3000
npm install
npx prisma migrate deploy
npm run sync                  # first full sync (about a minute: backfills every order)
npm run seed:admin            # prints a one-time invite link for ADMIN_EMAIL
npm run dev
```

`npm run sync -- live|stock|full|alerts` runs one sync (or only the alert rules) by hand.

### Tests

```bash
npm test                      # logic + server-action role tests (+ HTTP security tests if a build exists); needs TEST_DATABASE_URL or a local vending_test DB
npm run test:security         # builds, starts the production server and runs the access-control tests
npm run typecheck
```

## Deploying on Railway

Railway project **vending** (workspace "Ridwan's Projects"), same shape as Automated Finance:

- **Postgres** (Railway template).
- **web**: built from `Ridwan-Khondoker/portfolio` with **root directory** `/vending` and **watch paths** `/vending/**`.
  Build `npm run build`; start `npm start` (runs migrations, creates the first-admin invite if there's no admin, starts
  the server and the scheduler). Healthcheck `/login`.

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `APP_URL` | `https://vending.ridwankhondoker.dev` |
| `HTD_API_TOKEN` | 32+ random characters, shared with the HTD backend (optional) |
| `SESSION_SECRET` | 48+ random characters (`openssl rand -base64 48`); it encrypts 2FA secrets, the Haha token and the Slack URL |
| `ADMIN_EMAIL` | the first admin's email |
| `PORT` | `8080` |
| `HAHA_APP_KEY`, `HAHA_APP_SECRET` | from Haha support (merchant Lux Life) |
| `HAHA_WEBHOOK_SECRET` | optional, see below |
| `RESEND_API_KEY`, `MAIL_FROM` | optional, for email alerts, invite emails and new-inquiry emails from the home page |
| `IP_ALLOWLIST` | optional |
| `STARTUP_INVITES` | optional: `email:ROLE,email:ROLE` invites issued at start (see below) |
| `STARTUP_PASSWORD_RESET` | optional, emergency only: `email:<argon2id hash>` sets that password once at start (see `scripts/seed-admin.ts`); remove it afterwards |

### First start

1. In the **web** deploy logs, find `Admin invite for …` and open the link (valid 72 hours, single use). Missed it?
   `railway ssh -- npm run seed:admin -- --force`.
2. The first sync starts about 20 seconds after boot and backfills every order (about a minute). Refresh the dashboard.
3. Invite the team from **Users**. To invite someone before anyone can sign in, set `STARTUP_INVITES`
   (e.g. `someone@example.com:EDITOR`) and redeploy: the link appears in the deploy log as `Invite for …`. People who
   already have an account or an open invite are skipped, so the variable is safe to leave; remove it once they've joined.
   Then invite the rest of the team from **Users** (restockers as Editors so they can mark restocks), and set up notifications in
   **Settings**.

### Connecting the domain

The custom domain `vending.ridwankhondoker.dev` is attached to the **web** service. At the DNS provider for
`ridwankhondoker.dev`, add exactly the records Railway shows (Service → Settings → Networking): a `CNAME` for
`vending` to the `*.up.railway.app` target, and the `_railway-verify.vending` TXT record. HTTPS is issued
automatically once they resolve. On Cloudflare, set the CNAME to **DNS only** (grey cloud) until the certificate is issued.

### Haha webhooks (optional)

Polling every 2 minutes is the source of truth; webhooks only make updates arrive a little sooner. To turn them on,
set `HAHA_WEBHOOK_SECRET` (`openssl rand -hex 32`) and send Haha support (service@hahavending.com) the callback URL
`https://vending.ridwankhondoker.dev/api/webhooks/haha`, the secret, `api_version` v2 and the events
(`market.online.sync`, `order.sync`, `order.refund.sync`, `inventory.sync`, `restock.sync`, `product.sync`). Each call
is signature-checked, stored once, and triggers a quick sync. Without the secret the endpoint answers 404.
