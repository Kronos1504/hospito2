# Matching engine — verified against live data

Case `GH-261211-0004` · cardiac · Andheri Station Road (E) · created 2026-12-11 16:16 IST
Ward resolved to K/W from real BMC boundaries.

Candidates returned by `match_hospitals()` and ranked in `src/lib/matching.ts`,
with ETAs from the public OSRM road network:

| Rank | Hospital | Road distance | ETA | Readiness | Eligibility |
|---:|---|---:|---:|---|---|
| 1 | Dr. R.N. Cooper Municipal General Hospital | 2.2 km | 3 min | Ready | eligible |
| 2 | Kokilaben Dhirubhai Ambani Hospital | 3.0 km | 4 min | Ready | eligible |
| 3 | Hindu Hruday Samrat Balasaheb Thackeray Trauma Care | 3.8 km | 5 min | Ready | eligible |
| 4 | Nanavati Max Super Speciality Hospital | 2.9 km | 3 min | Limited | eligible |
| 5 | Goel Hospital | 4.0 km | 6 min | Limited | eligible |
| 6 | Siddharth Municipal General Hospital, Goregaon | 5.4 km | 6 min | Limited | eligible |
| 7 | SevenHills Reliance Foundation Hospital | 5.6 km | 8 min | Limited | eligible |
| 8 | Aseem Orthopaedic Hospital | 7.0 km | 8 min | Limited | eligible |
| — | **Criticare Multispeciality Hospital, Andheri** | **1.4 km** | **2 min** | **Unavailable** | **ineligible** |
| — | **Holy Spirit Hospital** | 4.2 km | 7 min | **Stale** | **requires_confirmation** |

## Why this matters

Criticare is the **closest** hospital (1.4 km, 2 min) and is excluded: its reported
ICU availability is 0 and no cardiologist is on duty, both essential for a cardiac case.
Holy Spirit is excluded from ranking because its essential capacity was never reported —
UNKNOWN is not treated as available.

The nearest hospital is not the answer. The nearest *capable* hospital is.

## Rank explanation (as shown in the UI)

Rank 1: `ETA 3 min · +3 simulated capacity data · +1 hospital record unverified`

Every point in the score is traceable to a rule in `scoreCandidate()`:
ETA is the primary cost; simulated data, limited capability, unconfirmed essentials,
missing route estimates and unverified hospital records each add a stated penalty.
No learned model is involved.
