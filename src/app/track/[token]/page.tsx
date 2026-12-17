import Link from "next/link";
import { Clock, Hospital, MapPin, Siren } from "lucide-react";
import { api } from "@convex/_generated/api";
import { publicQuery } from "@/lib/convex/server";
import { CASE_STATUS_LABEL, categoryMeta, type CaseStatus } from "@/lib/domain";
import { clockTime, fullDateTime } from "@/lib/utils";
import { Card } from "@/components/ui";
import { TrackLive } from "@/components/tracking/track-live";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Emergency tracking" };


/**
 * Family tracking. The token is a bearer credential presented in the URL;
 * familyStatus validates its hash, expiry and revocation and returns only
 * minimum-necessary fields — no clinical detail, no identity. TrackLive
 * refreshes the page every few seconds so journey status stays current.
 */
export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await publicQuery(api.lifecycle.familyStatus, { token });

  const view = data as
    | {
        ok: boolean;
        error?: string;
        case_number?: string;
        category?: string;
        status?: string;
        status_label?: string;
        hospital?: { name: string; address: string | null; locality: string | null } | null;
        ambulance?: string | null;
        eta_at?: string | null;
        eta_updated_at?: string | null;
        created_at?: string;
        en_route_at?: string | null;
        onboard_at?: string | null;
        en_route_hospital_at?: string | null;
        arrived_at?: string | null;
        handoff_at?: string | null;
        is_closed?: boolean;
        expires_at?: string;
      }
    | null;

  if (!view || !view.ok) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--color-canvas)] px-5">
        <Card className="max-w-md p-7 text-center">
          <div className="mx-auto grid size-11 place-items-center rounded-xl bg-[var(--color-unavailable-soft)] text-[var(--color-unavailable)]">
            <Siren className="size-5" />
          </div>
          <h1 className="mt-3 text-h3 text-[var(--color-plum)]">This link is not available</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--color-plum-600)]">
            {view?.error ?? "The tracking link is invalid, has expired, or was revoked by the emergency desk."}
          </p>
          <p className="mt-3 text-[11.5px] text-[var(--color-plum-400)]">
            Contact the emergency desk for an update. Do not travel based on an expired link.
          </p>
        </Card>
      </main>
    );
  }

  const cat = categoryMeta(view.category ?? "general_critical");
  const steps = [
    { key: "created", label: "Emergency received", at: view.created_at },
    { key: "enroute", label: "Ambulance on the way", at: view.en_route_at },
    { key: "onboard", label: "Patient onboard", at: view.onboard_at },
    { key: "tohospital", label: "Heading to hospital", at: view.en_route_hospital_at },
    { key: "arrived", label: "Arrived at hospital", at: view.arrived_at },
    { key: "handoff", label: "Handed to the clinical team", at: view.handoff_at },
  ];

  return (
    <main className="min-h-screen bg-[var(--color-canvas)] px-5 py-10">
      <TrackLive />
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-xl bg-[var(--color-plum)] text-white">
            <Siren className="size-4.5" strokeWidth={2.2} />
          </div>
          <div>
            <p className="text-[14px] font-semibold leading-tight text-[var(--color-plum)]">Hospito</p>
            <p className="text-[11px] text-[var(--color-plum-400)]">Emergency tracking</p>
          </div>
        </div>

        <Card className="p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--color-plum-400)]">
            Emergency reference
          </p>
          <p className="font-mono text-[18px] font-semibold text-[var(--color-plum)]">{view.case_number}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-lavender-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--color-plum)]">
              <span className="size-2 rounded-full" style={{ background: cat.color }} />
              {cat.label}
            </span>
            <span className="rounded-full bg-[var(--color-tile)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--color-plum-800)]">
              {CASE_STATUS_LABEL[(view.status ?? "") as CaseStatus] ?? view.status_label}
            </span>
          </div>
        </Card>

        <Card className="p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--color-plum-400)]">
            <Hospital className="size-3.5" /> Destination hospital
          </p>
          {view.hospital ? (
            <>
              <p className="mt-1 text-[15px] font-semibold text-[var(--color-plum)]">{view.hospital.name}</p>
              <p className="text-[12px] text-[var(--color-plum-600)]">
                {view.hospital.address ?? view.hospital.locality ?? "Mumbai"}
              </p>
            </>
          ) : (
            <p className="mt-1 text-[13px] text-[var(--color-plum-600)]">
              A destination hospital has not been confirmed yet.
            </p>
          )}

          <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-tile)] bg-[var(--color-canvas)] px-3 py-2">
            <Clock className="size-4 text-[var(--color-plum-400)]" />
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
                Estimated arrival
              </p>
              <p className="text-[14px] font-semibold tnum text-[var(--color-plum)]">
                {view.eta_at ? clockTime(view.eta_at) : "Not yet available"}
              </p>
            </div>
            {view.eta_updated_at && (
              <span className="ml-auto text-[10.5px] text-[var(--color-plum-400)]">updated {clockTime(view.eta_updated_at)}</span>
            )}
          </div>
          {view.ambulance && (
            <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[var(--color-plum-600)]">
              <MapPin className="size-3.5" /> Ambulance {view.ambulance}
            </p>
          )}
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--color-plum-400)]">Journey</p>
          <ol className="mt-2 space-y-2">
            {steps.map((s) => (
              <li key={s.key} className="flex items-start gap-2.5">
                <span
                  className={
                    s.at
                      ? "mt-1 size-2.5 shrink-0 rounded-full bg-[var(--color-ready)]"
                      : "mt-1 size-2.5 shrink-0 rounded-full border-2 border-[var(--color-hairline-strong)] bg-[var(--color-card-primary)]"
                  }
                />
                <div>
                  <p className={s.at ? "text-[12.5px] font-medium text-[var(--color-plum)]" : "text-[12.5px] text-[var(--color-plum-400)]"}>
                    {s.label}
                  </p>
                  {s.at && <p className="text-[10.5px] tnum text-[var(--color-plum-400)]">{fullDateTime(s.at)} IST</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] leading-relaxed text-[var(--color-plum-600)]">
            This page shows journey status only. Clinical information is shared with the family by the treating team,
            not through this link. The link expires automatically and can be revoked by the emergency desk.
          </p>
          {view.expires_at && (
            <p className="mt-1.5 text-[10.5px] text-[var(--color-plum-400)]">
              Link valid until {fullDateTime(view.expires_at)} IST.
            </p>
          )}
        </Card>

        <p className="text-center text-[10.5px] text-[var(--color-plum-400)]">
          <Link href="/" className="underline underline-offset-2">About Hospito</Link>
        </p>
      </div>
    </main>
  );
}
