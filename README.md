# Hospito — Mumbai emergency routing & hospital readiness

An emergency-response network that matches an ambulance to a hospital that can
**actually treat the patient right now**, routes it there, and pre-alerts the
receiving team before arrival.

The product principle is narrow and non-negotiable: **a hospital is not
recommended because it is nearby. It is recommended because it can receive and
treat this particular emergency, based on the best available verified
information.**

---

## What is real, what is simulated

This matters more than any feature, so it is stated first and shown on every screen.

| Data | Provenance | Source |
|---|---|---|
| Hospital names, coordinates, OSM ids | **REAL** | OpenStreetMap (ODbL), snapshot 2026-12-11 |
| BMC ward boundaries (24 wards) | **REAL** | OpenStreetMap / Nominatim polygons |
| Named localities (224) | **REAL** | OpenStreetMap |
| Arterial corridors (WEH, EEH, LBS, JVLR, Sion-Panvel, SCLR, Andheri-Kurla) | **REAL** | OpenStreetMap |
| Road routing and ETAs | **REAL** | OSRM public server; Valhalla public server as keyless fallback (road network, **not** traffic-aware) |
| Ambulance scene ETAs | **REAL when configured** | One matrix call from available ambulances to the incident: TomTom/Mapbox live traffic, else OSRM/Valhalla road network + stated peak/weather allowance |
| Address search | **REAL** | TomTom Geocoding + Places when configured, Nominatim fallback |
| Basemap tiles | **REAL** | OpenFreeMap (OpenStreetMap data) |
| Hospital capacity, beds, specialists, equipment | **SIMULATED** | Deterministic seed, labelled `simulated` |
| Ambulance positions and crews | **SIMULATED** | Seeded at real Mumbai landmarks |
| Historical case records | **SIMULATED** | Seeded for analytics |
| Live traffic | **REAL when configured** | TomTom Routing/Matrix (live traffic) or Mapbox `driving-traffic` (free keys); otherwise OSRM/Valhalla road network + peak/weather estimate |
| Live traffic incidents | **REAL when configured** | TomTom Traffic API, Mumbai bounding box |
| Traffic-flow overlay | **REAL when configured** | TomTom traffic-flow tiles, server-proxied |
| 15-minute reachable area | **REAL** | TomTom Reachable Range (live traffic) when configured; Valhalla isochrone (road network, not traffic-aware) otherwise |
| SMS / email delivery | **NOT CONFIGURED** | In-app notifications only |

No real hospital's capacity is asserted anywhere. Every capacity row carries
`provenance = simulated` and the UI badges it.

---

## Stack

- **Next.js 16** (App Router, Cache Components, Turbopack) · React 19 · TypeScript
- **Tailwind CSS 4** with a token system derived from the design reference
- **Convex**: reactive database, typed queries/mutations, password auth
- **MapLibre GL JS** + OpenFreeMap tiles
- **OSRM** + **Valhalla** (keyless) for road routing and matrices, **TomTom** or **Mapbox** (free keys) for live-traffic ETAs, **Nominatim** fallback for geocoding
- **Recharts** for analytics, **MapLibre** for maps
- **three.js / React Three Fiber / drei** for the landing scene
- **Zustand / TanStack Query** available; server components carry most state
- **Vitest + Playwright** configured for tests

---

## Getting started

```bash
npm install
npx convex dev --once        # link + deploy to the dev deployment
cp .env.example .env.local   # or keep the values `convex dev` wrote
npm run dev                  # http://localhost:3000
```

### Environment

```bash
CONVEX_DEPLOYMENT=dev:precise-grasshopper-785
NEXT_PUBLIC_CONVEX_URL=https://precise-grasshopper-785.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://precise-grasshopper-785.convex.site

# Optional: demo password prefill on /login (never commit a real secret)
NEXT_PUBLIC_DEMO_PASSWORD=
# Optional: override the keyless routing providers (road network only)
OSRM_BASE_URL=https://router.project-osrm.org
VALHALLA_BASE_URL=https://valhalla1.openstreetmap.de
# Optional: free live-traffic keys (server-side only; pick one or both)
TOMTOM_API_KEY=<your-key>            # https://developer.tomtom.com/
MAPBOX_ACCESS_TOKEN=<your-token>     # https://account.mapbox.com/
```

With `TOMTOM_API_KEY` (free tier, 2,500 requests/day) set, the key stays
server-side and enables:

- **Matrix Routing v2** — one live-traffic matrix call per hospital match and
  per ambulance scene-ETA calculation
- **Routing API** — traffic-aware route geometry and fallback ETAs
- **Traffic incidents** — real incidents merged into Routes & hazards
- **Traffic flow** — congestion tiles proxied through `/api/traffic/flow`
- **Reachable Range** — 15-minute drive area drawn on the case map
- **Search + Places + Reverse Geocoding** — address search, landmark/POI search
  (e.g. "Hindmata Cinema"), and addresses for dropped pins (Nominatim fallback)

With `MAPBOX_ACCESS_TOKEN` (free tier, 100k requests/month) set instead (or as
fallback), the **Mapbox driving-traffic Directions and Matrix APIs** provide
traffic-aware route geometry and ETAs.

Without either key, matching and ambulance scene ETAs use keyless OSRM
(route + `/table` matrix) with the Valhalla public server as fallback, plus the
stated peak-hour and Open-Meteo rainfall allowance. The 15-minute reachable area
falls back to a keyless Valhalla isochrone. All of it is labelled as not
traffic-aware.

Never put a service-role key in `NEXT_PUBLIC_*` or in client code. The app only
ever uses the publishable key; all authorisation is enforced in the database.

### Database

Convex is the backend. `convex/schema.ts` defines the tables and indexes;
`convex/*.ts` holds typed queries and mutations. Authorization is enforced inside
every function (`convex/lib/authz.ts`), never in the client.

- `convex/auth.ts` — Convex Auth (username + password; the "username" is the
  demo email address)
- `convex/lifecycle.ts` — case creation, transitions, destination approval,
  ambulance assignment, pre-alerts, handoff, family links
- `convex/lib/readiness.ts` — readiness engine (unknown is never available)
- `convex/matching.ts` — candidate discovery and hard eligibility
- `convex/seed.ts` — reference geography, capacity, fleet, demo users, history

Seed data comes from the OSM extracts and the generated SQL under
`supabase/seed/` (kept as source material). One command seeds the deployment:

```bash
npx convex run seed:run '{"demoPassword":"<at-least-8-chars>"}'
```

It is idempotent: reference data, capacity, fleet and demo accounts are skipped
when already present. The demo emails are `admin@`, `dispatcher@`,
`hospital.admin@`, `hospital.team@` and `crew@goldenhour.demo`.

### Demo accounts

Five accounts are seeded. **Passwords are not stored in the repository.** Pass one
when seeding:

```bash
npx convex run seed:run '{"demoPassword":"a-strong-password"}'
```

To prefill the demo sign-in on `/login` — including the admin and hospital forms —
set the same password in the app environment:

```bash
NEXT_PUBLIC_DEMO_PASSWORD="a-strong-password"
```

This value is delivered to the browser, so use it only in demonstration builds.
Without it, the demo buttons fill the email and ask for the password that was issued.

| Account | Role | Lands on |
|---|---|---|
| `dispatcher@goldenhour.demo` | Dispatcher | Command Center |
| `hospital.team@goldenhour.demo` | Hospital emergency team | Pre-alerts |
| `hospital.admin@goldenhour.demo` | Hospital admin | Hospital readiness |
| `crew@goldenhour.demo` | Ambulance crew | My assignment |
| `admin@goldenhour.demo` | Super admin | Administration |

Roles are read from `userRoles` by the Convex functions. A user can never choose
their own role, and no role is trusted from the client.

---

## The matching engine

`hospitalReadiness()` and `matching.candidates()` in Convex, plus
`src/lib/matching.ts` for routing and ranking.

**Hard eligibility** (decided server-side, per requirement):

- Each requirement is `essential` or `desirable`.
- A hospital fails if an essential requirement is `not_met`.
- `unknown` and `stale` are **never** treated as available. They downgrade the
  hospital to `requires_confirmation`, which is excluded from ranking.
- Receiving status `diverting` / `closed` is an automatic fail.
- Freshness is enforced per hospital (`freshness_threshold_minutes`).

**Ranking** (only among eligible candidates, fully explainable):

```
score = ETA (minutes)
      + 3   if capacity data is simulated
      + 2   if a desirable capability is limited
      + 8   per unconfirmed essential item
      + 15  if no route estimate was available
      + 1   if the hospital record is unverified
```

Every point is shown in the UI as a "Why" line. No learned model is involved.

See `docs/evidence/matching-proof.md` for a live example where the nearest
hospital (1.4 km) is correctly excluded and a farther one (2.2 km) is recommended.

---

## Emergency lifecycle

```
NEW → TRIAGED → MATCHING → HOSPITAL_SELECTED → AMBULANCE_ASSIGNED
    → EN_ROUTE_TO_SCENE → PATIENT_ONBOARD → EN_ROUTE_TO_HOSPITAL
    → ARRIVED → HANDOFF_COMPLETED → CLOSED
```

Exceptional: `CANCELLED`, `BLOCKED`, `REROUTING`, `REQUIRES_REVIEW`.

Transitions are validated against `case_status_transitions` (from-state, to-state,
allowed roles) inside `transition_case()`. Illegal transitions raise. Every change
writes an `emergency_case_events` row with the actor and timestamp.

---

## Security model

- **Authorization lives inside Convex functions.** Every query and mutation
  re-reads the signed-in user, their roles and hospital/ambulance links from the
  database (`convex/lib/authz.ts`). The client cannot assert a role.
- **Patient identity is separated** into `emergencyPatientIdentity`, visible only
  to dispatch, the assigned crew, and the receiving hospital *after* it accepts.
- **Family access** uses a bearer token whose SHA-256 hash is stored; the
  `familyView` mutation validates expiry and revocation and returns only
  journey status — no clinical detail, no identity.
- **Mutating functions call `requireDispatch()` / `requireStaff()` and their own
  hospital-or-crew checks**, so a forged call is rejected server-side.
- **Audit log** records actor, action, entity, before/after for administrative and
  clinical changes.

This is not claimed to be legally compliant or clinically certified. It is built
towards DPDP Act 2023 principles: minimum necessary data, purpose limitation,
auditable access.

---

## Honest limitations

- **No live hospital integration.** Capacity is simulated. A real deployment needs
  per-hospital feeds or a manual confirmation workflow (the manual path exists).
- **Live traffic is optional.** With `TOMTOM_API_KEY` or `MAPBOX_ACCESS_TOKEN`,
  hospital and ambulance scene ETAs are traffic-aware. Without either, ETAs are
  OSRM/Valhalla road-network estimates plus the stated peak/weather allowance.
  The UI never invents congestion values either way.
- **Ambulance positions are simulated.** Scene ETAs are real road ETAs from the
  stored (seeded) vehicle coordinates; they are only as fresh as those positions.
- **No SMS/email.** Notifications are in-app; delivery logs record `not_configured`
  for external channels.
- **Requirement templates are unvalidated.** They are marked
  `default_unvalidated` and must be reviewed by medical stakeholders.
- **No autonomous clinical decisions.** The system supports a dispatcher; it does
  not diagnose or dispatch without human approval.
- **No mortality or lives-saved claims.** Analytics are operational timing metrics
  on simulated records.

---

## Project layout

```
src/
  app/
    (public)/            landing + login
    (application)/       authenticated workspace (8 modules + admin)
    api/                 geocode + locate proxies
    track/[token]/       family tracking
  components/
    ui/                  design-system primitives
    layout/              app shell
    landing/             3D city scene + scroll story
    dashboard/           command center
    emergency/           intake wizard, case workspace
    hospitals/           network + profile
    ambulances/          fleet board
    routing/             hazards workspace
    prealerts/           hospital inbox
    tracking/            case table
    analytics/           analytics workspace
    admin/               administration
    crew/                mobile crew console
    maps/                MapLibre wrapper
  lib/
    convex/server.ts      server-side query/mutation helpers
    data/                 server-side data access per module
    matching.ts          routing + ranking
    ambulance-eta.ts     ambulance → scene ETAs from one matrix call
    routing.ts           routing providers (TomTom, Mapbox, OSRM, Valhalla)
    matrix.ts            matrix providers (TomTom, Mapbox, OSRM, Valhalla)
    providers.ts         configured live-traffic provider check
    valhalla.ts          keyless Valhalla client + isochrone parser
    domain.ts            enums, labels, colours
    auth.ts              session + role helpers
convex/
  schema.ts              tables + indexes
  auth.ts                Convex Auth (username + password)
  lifecycle.ts           case lifecycle, pre-alerts, handoff, family links
  lib/                   authorization, readiness, geo, audit
  seed.ts                reference, capacity, fleet, demo users, history
  seed/reference.json    generated OSM reference data
supabase/
  migrations/            original SQL source (reference only)
  seed/                  generated SQL source (reference only)
docs/
  design-reference.md    extracted design system
  evidence/              verification artifacts
scripts/                 seed generation, demo password rotation
```

---

## Deployment

### Render (Blueprint)

`render.yaml` at the repo root defines a Node web service (`hospito2`, free plan,
Singapore region) that builds with `npm ci --include=dev && npm run build` and
starts with `next start -H 0.0.0.0 -p $PORT`. `.node-version` pins Node 24.22.1.

1. In Render: **New → Blueprint**, pick this repository and apply `render.yaml`.
2. Or create a **Web Service** manually with the same build/start commands and
   the environment variables below.
3. Optionally set `SITE_URL` on the Convex deployment to the Render URL:

```bash
npx convex env set SITE_URL https://<your-service>.onrender.com --prod
```

Render environment variables (already declared in `render.yaml`; public values,
not secrets):

```bash
NEXT_PUBLIC_CONVEX_URL=https://precise-grasshopper-785.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://precise-grasshopper-785.convex.site
NEXT_PUBLIC_DEMO_PASSWORD=HospitoDemo2026   # optional demo sign-in prefill
TOMTOM_API_KEY=                             # optional live traffic (free key)
MAPBOX_ACCESS_TOKEN=                        # optional live traffic (free token)
GROQ_API_KEY=                               # secret: paste in Render dashboard, not in git
```

`GROQ_API_KEY` powers the patient assistant (`/patient`). Without it, the
assistant still works but uses its built-in rule-based replies. If you deploy
on Vercel, add the same variable in the Vercel project's Environment Variables
settings.

### Vercel / GitHub Actions

- **CI** (`.github/workflows/ci.yml`) runs on pushes and pull requests: build,
  typecheck, lint and unit tests.
- **Auto-deploy** (`.github/workflows/deploy.yml`) runs on every push to `main`:
  the `convex` job runs `npx convex deploy`, pushing schema, indexes, functions
  and components to the linked deployment (`precise-grasshopper-785`). The
  `vercel` job deploys the Next.js app when the Vercel secrets below are set;
  unset secrets are skipped with a notice.

| GitHub secret | Used for |
|---|---|
| `CONVEX_DEPLOY_KEY` | `npx convex deploy` (a `dev:` key deploys the dev deployment; a `prod:` key deploys a production deployment) |
| `VERCEL_TOKEN` | Vercel CLI authentication |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Target Vercel project |

Vercel project environment variables:

```bash
NEXT_PUBLIC_CONVEX_URL=https://precise-grasshopper-785.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://precise-grasshopper-785.convex.site
# optional
TOMTOM_API_KEY=
NEXT_PUBLIC_DEMO_PASSWORD=
```

Also set `SITE_URL` on the Convex production deployment to the deployed origin:

```bash
npx convex env set SITE_URL https://your-app.vercel.app --prod
```

The product is named **Hospito**. The seeded demo emails (`@goldenhour.demo`)
keep their original identifiers so existing logins continue to work. The app is
currently linked to the Convex dev deployment `precise-grasshopper-785`
(`https://precise-grasshopper-785.convex.cloud`,
`https://precise-grasshopper-785.convex.site`); demo accounts are seeded with
the `NEXT_PUBLIC_DEMO_PASSWORD` value (`HospitoDemo2026`).

Secrets never live in the repository: `.env.local` is gitignored and only
`.env.example` (placeholders) is committed.

---

## Verification

```bash
npx convex dev --once   # deploy functions to the linked dev deployment
npx tsc --noEmit        # clean
npm run lint            # clean (generated Convex files excluded)
npm run build           # production build passes
```

End-to-end verification was run against the Convex dev deployment: dispatcher,
hospital and crew sign-in; emergency creation; destination approval; ambulance
assignment and crew acceptance; pre-alert acknowledgement; capacity edits; and
the public family tracking link.
