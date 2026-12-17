# Architecture

## Shape

A single Next.js 16 application (App Router) over a Convex deployment. Convex
owns the database, authentication, and all mutation rules. Server Components read
through a thin data-access layer; Client Components call Convex mutations through
typed hooks.

```
Browser ──► Next.js (RSC + client components)
              │
              ├─ lib/data/*        server-side reads via Convex
              ├─ lib/matching.ts   routing + ranking (server)
              │
              └─ Convex client ──► Convex functions (queries/mutations/actions)
                                    │
                                    ├─ reactive queries (live updates)
                                    ├─ Convex Auth (username + password)
                                    └─ server-side authorization
```

## Why the backend owns the rules

Three reasons, in order of importance:

1. **Medical safety.** "Unknown capacity is not available" must hold no matter
   which client calls. A frontend guard can be bypassed; a server-side readiness
   function cannot.
2. **Multiple roles, one record.** Dispatch, hospital staff and crews read the same
   case through different lenses. `canViewCase` expresses that once.
3. **Auditability.** State transitions and readiness changes are validated and
   logged in the same transaction that changes them.

## Layers

### Convex (authoritative)

| Concern | Where |
|---|---|
| Identity & roles | `users`, `profiles`, `userRoles`, `convex/lib/authz.ts` |
| Reference geography | `wards`, `localities`, `roadCorridors` (GeoJSON in documents) |
| Hospital intelligence | `hospitals`, `hospitalCapabilities/resources/specialists/equipment`, `convex/lib/readiness.ts` |
| Matching | `convex/matching.ts` |
| Case lifecycle | `emergencyCases`, `emergencyCaseEvents`, `convex/lifecycle.ts` |
| Coordination | `preAlerts`, `hospitalAcknowledgements`, `clinicalHandoffs` |
| Access control | function-level checks + `canViewCase` / `canViewPatientIdentity` |
| Audit | `auditLogs`, `hospitalUpdateLog`, `emergencyCaseEvents` |

### Server data access (`src/lib/data/*`)

One module per product area. Each function calls `serverQuery()` with the signed-in
user's access token, so Convex can apply the same authorization checks.

### Intelligence (`src/lib/matching.ts`, `src/lib/routing.ts`)

- `routing.ts` is a provider abstraction over OSRM. It returns `trafficAware:
  false` and a `degraded` flag rather than pretending.
- `matching.ts` calls `matching.candidates` for hard eligibility, then adds routed
  ETAs and the transparent score. It never overrides the server's eligibility
  decision.

### Presentation (`src/components/*`)

Design-system primitives in `components/ui`, one folder per module. The landing
scene is isolated in `components/landing` and dynamically imported so it never
enters the authenticated bundle.

## Data flow: creating an emergency

1. Wizard collects category, location, patient report, requirements.
2. `POST /api/locate` resolves the BMC ward and nearest locality from Convex.
3. `createEmergency(payload)` inserts the case, copies the category template
   requirements, writes the first event, and records an audit row.
4. The case page calls `matching.candidates` then `route()` per candidate.
5. Dispatcher approves → `approveDestination` writes the assignment, sets the
   destination, creates the incoming-case row, and transitions the case.
6. Ambulance assignment → `assignAmbulance`; crew accepts → `respondAssignment`.
7. `createPreAlert` → hospital sees it in the inbox → `ackPreAlert`.
8. `recordHandoff` → `transitionCase('HANDOFF_COMPLETED')` → `CLOSED`.

Every step is a separate transaction with its own audit row, so a failure never
leaves a half-applied state.

## Caching and rendering

- Cache Components is enabled. Authenticated screens opt out with
  `export const instant = false` because they are per-request and blocking is
  correct for them.
- The public landing page is static; only the 3D scene is client-side.
- Time formatting is arithmetic (IST) rather than locale-based so server and
  client render identical strings.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| OSRM unreachable | `route()` returns `degraded: true`; matching falls back to a straight-line estimate labelled as an estimate |
| Basemap tiles fail | Map shows a banner; markers and routes still render |
| Hospital capacity stale | Readiness returns `stale`; hospital is excluded from ranking |
| Hospital declines | Case → `REROUTING`, destination cleared, re-match offered |
| Crew offline | Status changes queue client-side and are labelled as queued |
| Unauthorized call | Convex throws; the UI surfaces the message |

## Deliberate non-goals

- No autonomous diagnosis or dispatch.
- No machine-learned ranking (unexplainable medical decisions).
- No claim of live hospital or traffic integration where none exists.
