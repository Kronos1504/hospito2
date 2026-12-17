# Security and privacy

Patient data is sensitive. This document states what is enforced, where, and what
is explicitly **not** claimed.

## What is enforced

### 1. Authorization inside every Convex function

The client never asserts a role. Every query and mutation re-reads the caller's
identity, roles and hospital/ambulance links from the database before doing work.

| Helper (convex/lib/authz.ts) | Purpose |
|---|---|
| `currentUser(ctx)` | Identity, profile, roles, hospital and ambulance links |
| `requireUser` | Rejects unauthenticated callers |
| `requireDispatch` | `super_admin` or `dispatcher` |
| `requireStaff` | Any non-family role, active profile |
| `canViewCase` | Dispatch, the receiving hospital, or the assigned crew |
| `canViewPatientIdentity` | Narrower: dispatch, assigned crew, hospital **after** acceptance |
| `isHospitalUserOf` | Hospital-scoped edits |

### 2. Patient identity is separated

`emergencyPatientIdentity` holds name, caller and phone. It is a different table
from the operational case and is returned only to callers who pass
`canViewPatientIdentity`. A hospital user can see the case (category, location,
requirements, ETA) without seeing who the patient is until they accept.

### 3. Mutating functions authorise themselves

Every lifecycle mutation calls `requireDispatch`, `requireStaff`, or
`requireUser` at the top, then adds the hospital- or crew-scoped check where the
action is scoped (destination approval, pre-alert acknowledgement, handoff).

Verified: calling `approveDestination` without a session throws
`Only dispatch staff can perform this action`.

### 4. State transitions are validated server-side

`transitionCase` in `convex/lifecycle.ts` uses an explicit
(from, to) → allowed roles map. An illegal transition is rejected, and the
caller's roles are checked against the map. This is why the missing
`NEW → HOSPITAL_SELECTED` rule surfaced as a real bug rather than being silently
allowed.

### 5. Family access is tokenised and revocable

- A 24-byte random token is generated in an action.
- Only its SHA-256 hash is stored (`familyAccessTokens.tokenHash`).
- `familyView(token)` validates hash, expiry and revocation, increments a view
  counter, and returns **journey status only**: case number, category, status,
  destination hospital, ETA, milestone times.
- No clinical detail, no patient identity, no crew identity.
- Dispatch can revoke at any time; links expire (default 72 h).

### 6. Roles are never chosen by the user

Roles live in `userRoles`. The login form has no role selector. `getSessionUser()`
reads them from the database. There is no profile-update mutation exposed to the
client, so a user cannot change their own role, active flag or organisation.

### 7. Audit trail

| Table | Records |
|---|---|
| `emergencyCaseEvents` | Every case action, with actor label and timestamp |
| `hospitalUpdateLog` | Every capacity/specialist change: old value, new value, actor, reason |
| `auditLogs` | Administrative and clinical actions with before/after |
| `ambulanceStatusHistory` | Vehicle status changes |
| `preAlertEvents` | Pre-alert state machine transitions |

### 8. Secrets

- The browser only receives the public Convex URL.
- The Convex deploy key is used by the CLI, never by the app bundle.
- Demo passwords are supplied when seeding and are not stored in the repository.
- `.env*` is gitignored; `.env.example` documents the variables.

### 9. Input validation

- Convex validators check argument shapes; lifecycle functions additionally
  validate coordinates, categories, reasons and quantities.
- Coordinates are bounded by the map's `maxBounds`.
- Status values are validated against schema unions.
- Hazard radius is constrained in the form; the server applies a default.

## What is NOT claimed

- **Not certified compliant** with the DPDP Act 2023. The design follows its
  principles (minimum necessary data, purpose limitation, auditability), but
  compliance requires legal review, a DPIA, a grievance officer, and retention
  policy enforcement.
- **Not clinically certified.** No regulatory clearance as a medical device.
- **No rate limiting implemented** at the application layer. Nominatim requests are
  proxied and cached, but there is no per-user throttle. A production deployment
  should add one at the edge.
- **No encryption at rest beyond the platform default.** Convex encrypts at rest;
  no field-level encryption is implemented.
- **No retention automation.** `platformSettings` has a slot for retention
  configuration, but no scheduled purge job runs.
- **Session handling** is Convex Auth's default: an httpOnly refresh cookie and a
  short-lived access token. There is no explicit idle timeout beyond token expiry.

## Threat notes

| Scenario | Mitigation |
|---|---|
| Family link leaked | Expiry + revocation + minimum-necessary payload |
| Crew account stolen | Scoped to its own vehicle's assignments by server-side checks |
| Hospital user reads another hospital's cases | `canViewCase` requires membership in that hospital |
| Dispatcher account compromised | Full operational access by design; mitigated by audit log |
| Prompt injection via document content | Documents are data; the app never executes instructions from them |
| Forged client role | Every function re-reads roles from the database |

## Reporting

This is a prototype. Do not deploy it with real patient data without: a security
review, a DPIA, retention enforcement, rate limiting, and clinical sign-off on the
requirement templates.
