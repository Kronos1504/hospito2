# End-to-end workflow — verified against the live system

Both required acceptance scenarios were executed against the hosted database
through the application's own RPCs and session, not simulated in the UI.

## Scenario A — Cardiac emergency, Andheri (happy path)

Case `GH-261211-0004` · cardiac · Andheri Station Road (E) · Ward K/W

| Step | Action | Verified state |
|---:|---|---|
| 1 | Dispatcher signs in | session cookie, role `dispatcher` |
| 2 | Creates case via intake wizard | `NEW`, case number issued, ward resolved from real BMC geometry |
| 3 | Matching runs | 10 candidates, Criticare (1.4 km) ineligible, Cooper (2.2 km) ranked 1 |
| 4 | Approves Dr. R.N. Cooper | `HOSPITAL_SELECTED`, destination + ETA 3 min recorded |
| 5 | Assigns MH-01-AMB-02 (cardiac ALS) | `AMBULANCE_ASSIGNED`, assignment `pending_acceptance` |
| 6 | Crew accepts | assignment `accepted` |
| 7 | Pre-alert sent | pre-alert `SENT`, delivered, ETA set |
| 8 | ETA changes | `previous_eta_at` preserved, hospital notified |
| 9 | En route → onboard → transporting → arrived | each transition recorded with actor + timestamp |
| 10 | Hospital accepts pre-alert | pre-alert `ACCEPTED`, hospital assignment `confirmed` |
| 11 | Handoff recorded | `HANDOFF_COMPLETED`, clinician + notes stored |
| 12 | Case closed | `CLOSED`, vehicle released to `available` |

Final state: `status=CLOSED`, destination = Dr. R.N. Cooper, ambulance = MH-01-AMB-02,
`ambulance_assigned_at`, `arrived_hospital_at`, `handoff_completed_at` and `closed_at` all set.

## Scenario B — Hospital rejection and re-routing

Case `GH-261211-0005` · stroke · Sion Circle · Ward F/N

| Step | Action | Verified state |
|---:|---|---|
| 1 | Case created | `NEW` |
| 2 | Nearest hospital approved | `HOSPITAL_SELECTED` |
| 3 | Pre-alert sent | `SENT` |
| 4 | Hospital declines: "CT scanner down, cannot take a stroke patient" | case → `REROUTING` |
| 5 | Destination cleared | `destination_hospital_id = null` |
| 6 | Rejection preserved | assignment `rejected` + pre-alert `REJECTED`, reason stored on both |
| 7 | Re-matching | new eligible candidates returned (Hinduja, Guru Nanak, Asian Heart, Surana Sethia) |

The original hospital's decision and full event history are retained; nothing is
overwritten.

## Authorisation behaviour confirmed

- Calling `approve_destination` without a session returns `42501 Only dispatch staff can perform this action`.
- `ack_pre_alert` and `reject_hospital` check hospital membership, not just role.
- Patient identity is gated separately from the operational case record.

## Bugs found and fixed during this verification

1. **Missing state transitions.** `NEW → HOSPITAL_SELECTED` and `NEW → AMBULANCE_ASSIGNED`
   were absent, so approving a destination straight from intake failed with
   `Illegal transition NEW to HOSPITAL_SELECTED`. Added the transitions the product
   actually performs, plus the closing paths.
2. **PostGIS schema cast.** `create_emergency` and `match_hospitals` cast to `::geometry`
   without the `extensions` schema, so ward lookup raised `type "geometry" does not exist`.
   Fixed to `::extensions.geometry`.
3. **Fragile JSON casts.** `approve_destination` cast `p_snapshot->>'rank'` directly,
   which raises when the key is absent. Now reads defensively with `nullif(...)`.
4. **Incoherent seed fleet.** Historical seed cases left month-old assignments open,
   so every vehicle was blocked by the one-active-assignment constraint. Seed cleanup
   closes stale cases coherently and frees idle vehicles.
5. **Hydration/prerender clock reads.** `Date.now()` and locale time formatting during
   render caused hydration mismatches and prerender failures. Time formatting is now
   arithmetic (IST), relative times take a server-supplied reference clock, and
   request-time work is marked with `connection()`.
6. **MapLibre worker + SSR.** The map now mounts client-only and MapLibre gets an
   explicit worker URL, so tiles and markers render without console errors.

## Scenario B, continued — re-match and hospital acceptance

After the rejection, the case was re-routed to Kokilaben and a fresh pre-alert was
sent. The hospital emergency team (signed in as `hospital.team@goldenhour.demo`)
accepted it. Final state on the same case:

| Hospital | Assignment | Pre-alert |
|---|---|---|
| Lokmanya Tilak (Sion) | `rejected` | `REJECTED` — "CT scanner down, cannot take a stroke patient" |
| Kokilaben Dhirubhai Ambani | `confirmed` | `ACCEPTED` |

Both decisions coexist on one case record. The original hospital's rejection is
never overwritten, which is what makes the audit trail trustworthy.

## Role-scoped UI verified

Signed in as the hospital emergency team, the sidebar exposes only
**Readiness**, **Pre-alerts** and **Case tracking** — the dispatch modules
(Command Center, Intake, Fleet, Routing, Analytics, Administration) are absent,
and direct navigation to them redirects. The pre-alert inbox shows the clinical
summary, required facilities and specialists, the ETA, and the acknowledgement
timeline, with accept / prepare / ready / clarification / decline actions.

## PostgREST schema cache note

After adding functions via migration, PostgREST needed an explicit
`notify pgrst, 'reload schema'` in its own transaction before the new RPCs
resolved. This is an operational step worth documenting for deployment: run the
reload after applying migrations, or restart the API.
