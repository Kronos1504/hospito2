# Hospito prototype changes

## Behaviour

- Matching checks active stored hazard circles against routed geometry. Impassable intersections are excluded. Missing geometry cannot clear an impassable hazard. Moderate and high delays remain prototype allowances.
- A route must be available before a hospital is ranked. The dispatcher can request manual verification when no clear route is available. These checks cover known stored hazards only.
- Hospital workspace updates flag affected active cases for human reassessment. A five-minute scheduled check also detects stale readiness. The system does not automatically redirect patients.
- The crew screen reflects browser connectivity. Existing queued status updates retry on reconnection. Recovery still needs a real device and connectivity test.
- Analytics counts the latest matching result per case, including cases with no recommendation and cases without a run.
- Pre-alert records and hospital acknowledgements are shown separately. A SENT record does not establish external delivery.
- Open pre-alerts show a five-minute prototype ETA review reminder on the case and hospital inbox screens. Changes are entered by staff and propagate to the pre-alert record. The reminder does not send an external notification.
- A no-capacity report after arrival keeps the current destination and requests clinical review before a transfer. Dispatch can review alternative hospitals. ETA entry includes an explicit date in IST.
- Weather and peak-hour allowances are unvalidated prototype estimates. Open-Meteo rainfall does not identify flooded roads.

## Verification

After installing the repository dependencies and generating Next.js route types, run:

```
npx next typegen
npm run typecheck
npx vitest run src/lib/__tests__/matching-workflow.test.ts src/lib/__tests__/route-hazards.test.ts src/lib/__tests__/reassessment.test.ts src/lib/__tests__/routing.test.ts src/lib/__tests__/matrix.test.ts src/lib/__tests__/traffic.test.ts
```

The new tests use synthetic inputs and mocked service boundaries. They do not establish live OSRM, deployed Convex, hospital receipt, or device recovery. A deployed end-to-end exercise remains necessary.

## Remaining integration work

Hospital capacity, rosters and fleet positions require verified partner feeds. External alert delivery and acknowledgement need a receiving integration and a recorded receipt. Validate ETA adjustments against observed journeys before using them operationally. Test offline recovery on devices and exercise the full workflow in a staging deployment before release.

## PS-01 scope

The problem statement accepts public and simulated data and does not require a working prototype for this round. Partner feeds, actual hospital delivery, operational validation and device recovery remain unverified. The five-minute review interval is a prototype proposal.

## Transfer and connectivity follow-through

After an arrival capacity review, a dispatcher can approve another destination. Matching uses the previous hospital as the transfer origin, and the crew gets a separate transfer-start action. Handoff records remain associated with their respective hospitals.

The crew queue advances from its last pending status, retries every 30 seconds while online, and displays sync failures. Device storage may be unavailable, in which case the queue is held only in memory. An already loaded page is required for offline use. Real device recovery remains unverified.

When a configured TomTom incident feed is available, reported full road closures are included as approximate buffered route exclusions. Rainfall alone never marks a road impassable. The app indicates when the closure feed is unavailable. Provider availability and geometry still require deployment verification.
