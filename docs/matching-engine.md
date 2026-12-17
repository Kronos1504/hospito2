# Matching engine

The central intelligence layer. It answers one question:

> Given this patient, which hospitals can receive and treat them **right now**,
> and which of those can we reach soonest with the best information?

It is deliberately not a nearest-hospital search, and deliberately not a learned
model.

## Pipeline

```
requirements ──► candidate discovery (haversine radius)
                        │
                        ▼
              hard eligibility (Convex, per requirement)
                        │
        ┌───────────────┴───────────────┐
        ▼                               ▼
   eligible                        not eligible
        │                               │
        ▼                               └──► returned with a reason,
   routed ETA (OSRM)                        never ranked
        │
        ▼
   transparent score ──► rank ──► dispatcher approval
```

## Step 1 — Requirements

Each case has `emergency_requirements` rows, copied from the category template at
intake and editable by the dispatcher:

```
{ key: 'icu_bed', level: 'essential', min: 1 }
{ key: 'cardiologist', level: 'essential', min: 1 }
{ key: 'cath_lab', level: 'desirable', min: 1 }
```

Templates are marked `default_unvalidated`. They are a starting point for a
clinician, not a clinical protocol.

## Step 2 — Candidate discovery

`st_dwithin(hospital.location, case.incident_location, radius)` with a GiST index,
default radius 12 km, ordered by distance, capped at 12 candidates.

## Step 3 — Hard eligibility (`hospitalReadiness`)

For each requirement, the engine reads the hospital's current value and classifies:

| Verdict | Meaning |
|---|---|
| `met` | Reported and sufficient |
| `not_met` | Reported and insufficient |
| `unknown` | Not reported |
| `stale` | Reported, but older than the freshness threshold |

Then:

- `not_met` on an **essential** requirement → `unavailable`
- `unknown` or `stale` on an **essential** requirement → `unknown` / `stale`
  (never `ready`)
- `not_met` on a **desirable** requirement only → `limited`
- Receiving status `diverting` / `closed` → `unavailable`
- Receiving status not fresh → treated as unknown

Only `ready` and `limited` are eligible. `unknown` and `stale` surface as
`requires_confirmation` and are excluded from ranking — a dispatcher may override,
and the override is recorded with a reason.

## Step 4 — Routing

`route()` calls OSRM for each candidate and takes the fastest alternative. If OSRM
is unreachable, the candidate keeps a straight-line estimate flagged
`route_available: false`, which adds a penalty and is labelled in the UI.

## Step 5 — Ranking

```
score = ETA minutes
      + 3   simulated capacity data
      + 2   limited on a desirable capability
      + 8   per unconfirmed essential item
      + 15  no route estimate
      + 1   hospital record unverified
```

Lower is better. The UI renders the exact terms, e.g.:

> Why: ETA 3 min · +3 simulated capacity data · +1 hospital record unverified

This is intentionally boring. A dispatcher can argue with it, which is the point.

## Worked example (live)

Case `GH-261211-0004`, cardiac, Andheri:

| Hospital | Distance | ETA | Readiness | Outcome |
|---|---:|---:|---|---|
| Criticare, Andheri | 1.4 km | 2 min | Unavailable (0 ICU, no cardiologist) | **ineligible** |
| Dr. R.N. Cooper | 2.2 km | 3 min | Ready | **rank 1** |
| Kokilaben | 3.0 km | 4 min | Ready | rank 2 |
| Holy Spirit | 4.2 km | 7 min | Stale (nothing reported) | **requires_confirmation** |

The closest hospital loses. That is the product.

## Confidence labels

The engine returns a data-quality label, not a probability:

| Label | Meaning |
|---|---|
| `verified` | Hospital record verified and data fresh |
| `reported` | Reported by the hospital, not independently verified |
| `simulated` | Simulated feed |
| `partial` | Some essential items unconfirmed |
| `unknown` | Nothing usable reported |

No calibrated probability is claimed, because no calibration evidence exists.

## What the engine never does

- Recommend a hospital with unreported essential capacity.
- Treat `stale` as `ready`.
- Rank an ineligible hospital.
- Override a hospital's own decision.
- Dispatch without human approval.
