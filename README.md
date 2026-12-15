# Admin Yosi Studio Controller — web admin

Next.js 15 (App Router) rebuild of the desktop **Admin Yosi Studio Controller** for the browser.
It talks to the Django API through `/api/data/[...path]` (session cookie → token) and keeps the
desktop's dense, mobile-friendly controller layout.

## Screens

| Sidebar group | Item | Route |
| --- | --- | --- |
| Main | Products (tab: Maintain) | `/products` |
| Main | Sales (Browser tab; invoice + payment history dialogs) | `/sales` (`?invoice=<id>`) |
| Main | Cash & Transfers (days, entries, transfers, transfer detail) | `/transfers` (`?transfer=<id>`, `?dialog=transfers`) |
| Reports | Sales Report (General Sales / Product Sales, Excel/PDF/CSV) | `/reports/sales` |
| Reports | Stock (Products Stock / Item Stock / Stock Transaction, Add / Adjustment / Export) | `/stock` (`?tab=transactions`) |
| Reports | Latest changes (events + waiting-to-sync queue, Retry, Sync now) | `/changes` |
| Settings | Change Password | `/change-password` |
| Settings | Preferences (categories + units of measure) | `/preferences` |
| Settings | Users | `/users` |
| Settings | Integrations (+ Business rules dialog) | `/integrations` |
| More | Payments & proofs | `/payments` |

Old web routes redirect to the matching screen: `/daily`, `/cash`, `/categories`, `/stations`,
`/movements`, `/settings`, `/sales/[id]`, `/transfers/[id]`.

Studio-only actions stay disabled with an explanation, matching the desktop manager:
Collect Payment, New transfer (studio only), the studio Sales entry tab, and Print Slip.

## Shell

- **Title bar:** brand, menu (sidebar rail on desktop, drawer on mobile), global search (`Ctrl+K`),
  live pill, notification bell (recent activity from `/api/events`), user menu.
- **Document tabs:** Home pinned, every other screen closable (middle-click, close others/all, reopen).
- **Ribbon:** each workspace renders its own desktop-style ribbon (large icon buttons + inline fields).
- **Status strip:** Server/live status, Studio PC online + last seen + pending, "Manager changes applied",
  and **Sync now**.
- **Mobile:** sidebar drawer, wrapping ribbons, horizontally scrolling grids inside their card only,
  full-screen dialogs, static save bars.

## Icons

All command icons are the desktop's own bitmaps in `public/studio-icons/`, extracted from the
controller's embedded resources (`Remote Admin Controller/Hexa.Form1.resx` /
`Hexa.Properties.Resources.resx` or `Hexa.exe`) with `tools/ResourceProbe` (`dump` / `dumpprops`).
`lib/icons.js` maps logical names → files and `components/StudioIcon.jsx` renders them.
UI chrome (chevrons, close, search, bell, …) is inline SVG in `components/ChromeIcon.jsx`.
Group header icons (Main/Reports/Settings/More) use the inline set.

## Backend requirements

The UI works against the previous API through fallbacks (cash summary from `/transfers/summary` +
`/cash`, sales report from `/sales`, client CSV stock export, `PATCH is_active=false` delete,
staff password fallback). For full functionality deploy the matching backend in `backend/`
(mirrored to `server/`) and run `manage.py migrate` (adds `Product.remark`):

- `GET /api/sales` — `payment` filter, `customer`, `cash_paid`, `bank_paid`, `payment_method`,
  in-range cash/bank fields, and `totals` over all matching rows.
- `GET /api/payments?voucher_code=…`, `GET /api/products` filters + `DELETE /api/products/<code>`,
  `GET /api/stock` / `GET /api/stock/movements` filters.
- `GET /api/cash/summary`, `GET /api/reports/sales`, `GET /api/exports/sales-report`,
  `GET /api/exports/stock`.
- `POST /api/me/password`, `GET /api/search`, `GET /api/integrations/test-sync`,
  `POST /api/integrations/test-payproof`, self/last-admin protection in `PATCH /api/users/<id>`.

## Development

```bash
cd admin
npm install
# .env.local: API_URL=http://127.0.0.1:8000 (production build defaults to the live API)
npm run dev
```

QA helpers (need Chrome and `puppeteer-core`, included in devDependencies):

```bash
node tools/qa.mjs <outDir> desktop            # screenshots + console/HTTP errors for every route
node tools/qa.mjs <outDir> mobile
node tools/qa-flows.mjs <outDir> desktop      # opens dialogs and exercises key flows
```

Environment overrides: `ADMIN_URL`, `ADMIN_USER`, `ADMIN_PASS`, `CHROME_PATH`.

## Deployment

Push `admin` to GitHub (`main`); the frontend deploys automatically. Backend changes need
`migrate` + service restart on the API host.
