import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Privacy notice · Hospito",
  description:
    "How Hospito handles personal and health data, aligned with the Digital Personal Data Protection Act, 2023 (DPDP Act).",
};

const SECTIONS: Array<{ title: string; body: React.ReactNode }> = [
  {
    title: "1. What this notice covers",
    body: (
      <>
        Hospito is an emergency ambulance routing and hospital pre-alert platform. This notice explains what
        personal data the platform handles, why it handles it, who can see it and what rights you have. It follows
        the principles of the Digital Personal Data Protection Act, 2023 (DPDP Act).
      </>
    ),
  },
  {
    title: "2. Data we process",
    body: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Patient data:</strong> clinical details (emergency category, requirements, vitals) and patient
          identity (name, age, sex, contact). Patient identity is stored separately from the case and is visible
          only to authorised clinical staff when needed.
        </li>
        <li>
          <strong>Location data:</strong> emergency location, hospital locations, ambulance positions and route
          geometry.
        </li>
        <li>
          <strong>Family tracking:</strong> a one-time tracking link with a hashed token. The family view shows
          journey status only. It never shows patient identity, clinical notes or other patients&apos; data.
        </li>
        <li>
          <strong>Staff accounts and activity:</strong> name, email, role and an audit log of every action
          (who changed what, when and why).
        </li>
        <li>
          <strong>Hospital capacity data:</strong> bed, specialist, equipment and receiving status. In this
          demonstration deployment, capacity data is simulated and labelled as such.
        </li>
      </ul>
    ),
  },
  {
    title: "3. Why we process it",
    body: (
      <>
        We process data to coordinate emergency response: match a patient to a hospital that can treat them,
        route an ambulance, send a pre-alert to the receiving hospital and let the family follow the journey. We
        also keep an audit trail for safety, accountability and incident review. We do not sell personal data
        and we do not use it for advertising.
      </>
    ),
  },
  {
    title: "4. Who can see it",
    body: (
      <>
        Access is enforced on the server for every request, by role: dispatch staff, ambulance crews, receiving
        hospital teams and platform administrators see only what their role needs. Family members see only the
        journey page for their own tracking link. The public network view contains no patient identity, clinical
        notes, case numbers or tokens.
      </>
    ),
  },
  {
    title: "5. Sharing with other parties",
    body: (
      <>
        Routing uses public map and routing services (OpenStreetMap, OSRM and Valhalla, plus TomTom or Mapbox
        when a traffic key is configured). Weather data comes from Open-Meteo. These services receive coordinates, not patient
        identity. Partner agencies (108 service, private operators, BMC and police) are coordinated through
        manual requests recorded in the platform. No data is shared with them automatically, because no
        partner API is connected.
      </>
    ),
  },
  {
    title: "6. How long we keep data",
    body: (
      <>
        Family tracking links expire after 72 hours by default and can be revoked at any time. Audit logs are
        retained for accountability. Case and clinical records are kept only as long as needed for care
        handover, review and legal obligations of the operating organisation. Expired tracking tokens are
        removed by a scheduled job.
      </>
    ),
  },
  {
    title: "7. Security",
    body: (
      <>
        Access tokens for family tracking are stored as hashes only. Roles are checked on the server, not in the
        browser. Security-relevant actions and data changes are written to an append-only audit log. Secret
        values (API keys, passwords) are kept out of the platform settings and the code repository.
      </>
    ),
  },
  {
    title: "8. Your rights",
    body: (
      <>
        Under the DPDP Act you can ask for a summary of your personal data, correction of inaccurate data,
        erasure when it is no longer needed, and withdrawal of consent. You can also name a person to act for
        you in case of death or incapacity. To make a request, contact the platform administrator or the
        grievance officer of the organisation that operates this deployment. You can also complain to the Data
        Protection Board of India.
      </>
    ),
  },
  {
    title: "9. This demonstration deployment",
    body: (
      <>
        This site is a working prototype. Hospital capacity data is simulated, and external integrations
        (traffic, SMS, email, hospital systems and partner agencies) are shown as not configured. Do not enter
        real patient data. In a real emergency, call 108.
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-hairline)] bg-[var(--color-card-primary)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--color-plum-600)] hover:text-[var(--color-plum)]"
          >
            <ArrowLeft className="size-3.5" /> Back to Hospito
          </Link>
          <Link
            href="/login"
            className="inline-flex h-9 items-center rounded-full bg-[var(--color-plum)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--color-plum-800)]"
          >
            Staff sign-in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10 md:py-14">
        <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--color-orange)]">
          <ShieldCheck className="size-4" /> Privacy &amp; data protection
        </div>
        <h1 className="text-h1 text-[var(--color-plum)]">Privacy notice</h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
          How Hospito handles personal and health data, in line with the Digital Personal Data Protection Act,
          2023 (DPDP Act) and the emergency-response purpose it serves.
        </p>
        <p className="mt-2 text-[11.5px] text-[var(--color-plum-400)]">
          Version 1.0 · Applies to this website and the staff applications
        </p>
        <div className="mt-8 space-y-6">
          {SECTIONS.map((s) => (
            <section
              key={s.title}
              className="rounded-[var(--radius-card)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] p-5"
            >
              <h2 className="text-[15px] font-semibold text-[var(--color-plum)]">{s.title}</h2>
              <div className="mt-2 text-[13px] leading-relaxed text-[var(--color-plum-600)]">{s.body}</div>
            </section>
          ))}
        </div>
        <p className="mt-8 text-[11.5px] leading-relaxed text-[var(--color-plum-400)]">
          Questions about this notice: contact the platform administrator or the grievance officer of the
          organisation that operates this deployment. In an emergency, call 108.
        </p>
      </main>
    </div>
  );
}
