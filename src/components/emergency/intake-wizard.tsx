"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, Check, ChevronLeft, ChevronRight, Crosshair, Loader2, MapPin, Search, Siren, X,
} from "lucide-react";
import { Badge, Button, Card, Input, Label, Select, Textarea } from "@/components/ui";
import { EmergencyMap } from "@/components/maps/emergency-map";
import { EMERGENCY_CATEGORIES, categoryMeta, type EmergencyCategory } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { RequirementRow } from "@/lib/data/intake";

type AddressHit = { label: string; short: string; lat: number; lon: number; type: string };

const STEPS = ["Category", "Location", "Patient", "Requirements", "Review"] as const;

const SYMPTOM_OPTIONS = [
  "Chest pain", "Radiating pain", "Shortness of breath", "Diaphoresis", "Facial droop",
  "Arm weakness", "Speech difficulty", "Loss of consciousness", "Bleeding", "Fracture",
  "Abdominal pain", "Contractions", "Postpartum bleeding", "Seizure", "Vomiting",
];

export function IntakeWizard({
  initialRequirements,
  demo,
}: {
  initialRequirements: Record<string, RequirementRow[]>;
  demo: { lat: number; lon: number; address: string; locality: string; category: EmergencyCategory; description: string; symptoms: string[] };
}) {
  const router = useRouter();
  const createEmergency = useMutation(api.lifecycle.createEmergency);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // form state
  const [category, setCategory] = useState<EmergencyCategory | null>(null);
  const [acuity, setAcuity] = useState<"critical" | "serious" | "stable" | "unknown">("unknown");
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [locality, setLocality] = useState<string | null>(null);
  const [ward, setWard] = useState<{ code: string; name: string } | null>(null);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AddressHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [ageYears, setAgeYears] = useState<string>("");
  const [ageGroup, setAgeGroup] = useState("unknown");
  const [sex, setSex] = useState("unknown");
  const [description, setDescription] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [observations, setObservations] = useState("");
  const [ambulanceRequirement, setAmbulanceRequirement] = useState("");
  const [callerName, setCallerName] = useState("");
  const [callerPhone, setCallerPhone] = useState("");
  const [patientName, setPatientName] = useState("");

  const [requirements, setRequirements] = useState<RequirementRow[]>([]);
  const [requirementsTouched, setRequirementsTouched] = useState(false);
  const [requirementsConfirmed, setRequirementsConfirmed] = useState(false);

  function chooseCategory(next: EmergencyCategory) {
    setCategory(next);
    setRequirements(initialRequirements[next] ?? []);
    setRequirementsTouched(false);
    setRequirementsConfirmed(false);
  }

  // Debounced address search (real Nominatim via our API route)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (query.trim().length < 3) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
        const json = (await res.json()) as { results: AddressHit[] };
        setHits(json.results ?? []);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 450);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query]);

  const resolvePoint = useCallback(async (la: number, lo: number) => {
    setLat(la);
    setLon(lo);
    setLocationConfirmed(false);
    try {
      const res = await fetch(`/api/locate?lat=${la}&lon=${lo}`);
      const json = (await res.json()) as {
        ward?: { code: string; name: string } | null;
        locality?: string | null;
        address?: string | null;
      };
      setWard(json.ward ?? null);
      setLocality(json.locality ?? null);
      const resolved = json.address;
      if (resolved) setAddress((prev) => (prev.trim() ? prev : resolved));
    } catch {
      setWard(null);
      setLocality(null);
    }
  }, []);

  function useDemoScenario() {
    chooseCategory(demo.category);
    setAcuity("critical");
    setAddress(demo.address);
    setLocality(demo.locality);
    setDescription(demo.description);
    setSymptoms(demo.symptoms);
    setAgeGroup("adult");
    setSex("male");
    setStep(3);
    // resolvePoint() clears confirmation, so confirm after it settles.
    void resolvePoint(demo.lat, demo.lon).then(() => setLocationConfirmed(true));
  }

  const canAdvance = useMemo(() => {
    switch (step) {
      case 0: return Boolean(category);
      case 1: return lat !== null && lon !== null;
      case 2: return true;
      case 3: return requirements.length > 0 && requirementsConfirmed;
      case 4: return true;
      default: return false;
    }
  }, [step, category, lat, lon, requirements, requirementsConfirmed]);

  async function submit() {
    if (!category || lat === null || lon === null) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await createEmergency({
        payload: {
          category,
          acuity,
          lat,
          lon,
          address,
          landmark,
          locality,
          location_source: "map_pick",
          location_confirmed: locationConfirmed,
          patient_age_years: ageYears ? Number(ageYears) : null,
          patient_age_group: ageGroup,
          patient_sex: sex,
          description,
          symptoms,
          observations,
          ambulance_requirement: ambulanceRequirement || null,
          caller_name: callerName || null,
          caller_phone: callerPhone || null,
          patient_name: patientName || null,
          requirements: requirements.map((r) => ({ key: r.key, level: r.level, min: r.min })),
          requirements_confirmed: requirementsConfirmed,
        },
      });
      router.push(`/emergencies/${result.case_id}?created=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the case.");
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
            Emergency intake
          </p>
          <h1 className="text-h1 text-[var(--color-plum)]">New emergency</h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-[var(--color-plum-600)]">
            Capture what the caller reports. Clinical classification is confirmed by authorised personnel —
            this form never diagnoses.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={useDemoScenario} type="button">
          Load demo scenario
        </Button>
      </div>

      {/* Stepper */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => i < step && setStep(i)}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
              i === step
                ? "bg-[var(--color-plum)] text-white"
                : i < step
                  ? "bg-[var(--color-lavender-soft)] text-[var(--color-plum)]"
                  : "bg-[var(--color-card-primary)] text-[var(--color-plum-400)] border border-[var(--color-hairline)]",
            )}
          >
            <span className="grid size-4 place-items-center rounded-full bg-[var(--color-card-primary)]/25 text-[10px]">
              {i < step ? <Check className="size-3" /> : i + 1}
            </span>
            {s}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card className="p-5">
          {step === 0 && (
            <div>
              <h2 className="text-h3 text-[var(--color-plum)]">What kind of emergency is this?</h2>
              <p className="mt-1 text-[13px] text-[var(--color-plum-600)]">
                The category selects the default hospital requirements. You can change them on the next steps.
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {EMERGENCY_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => chooseCategory(c.key)}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[var(--radius-tile)] border p-3 text-left transition-colors",
                      category === c.key
                        ? "border-[var(--color-plum)] bg-[var(--color-lavender-soft)]"
                        : "border-[var(--color-hairline)] bg-[var(--color-card-primary)] hover:bg-[var(--color-canvas)]",
                    )}
                  >
                    <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                    <span>
                      <span className="block text-[13.5px] font-semibold text-[var(--color-plum)]">{c.label}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-snug text-[var(--color-plum-600)]">
                        {c.description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-4">
                <Label htmlFor="acuity">Reported acuity</Label>
                <Select id="acuity" value={acuity} onChange={(e) => setAcuity(e.target.value as typeof acuity)}>
                  <option value="unknown">Not stated</option>
                  <option value="critical">Critical — immediate</option>
                  <option value="serious">Serious</option>
                  <option value="stable">Stable</option>
                </Select>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="text-h3 text-[var(--color-plum)]">Where is the patient?</h2>
              <p className="mt-1 text-[13px] text-[var(--color-plum-600)]">
                Search a real Mumbai address, or click the map. The ward is resolved from BMC boundaries.
              </p>

              <div className="mt-4">
                <Label htmlFor="addr" hint="OpenStreetMap">
                  Address search
                </Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-plum-400)]" />
                  <Input
                    id="addr"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (e.target.value.trim().length < 3) setHits([]);
                    }}
                    placeholder="e.g. Andheri Station Road, or Hindmata Cinema"
                    className="pl-9"
                  />
                  {searching && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-[var(--color-plum-400)]" />}
                </div>
                {hits.length > 0 && (
                  <ul className="mt-2 max-h-56 overflow-y-auto rounded-[var(--radius-tile)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)]">
                    {hits.map((h, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => {
                            setAddress(h.label);
                            setLocality(h.short);
                            setQuery("");
                            setHits([]);
                            void resolvePoint(h.lat, h.lon);
                          }}
                          className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-[var(--color-lavender-soft)]"
                        >
                          <MapPin className="mt-0.5 size-3.5 shrink-0 text-[var(--color-plum-400)]" />
                          <span className="min-w-0">
                            <span className="block text-[12.5px] font-medium text-[var(--color-plum)]">{h.short}</span>
                            <span className="block truncate text-[11px] text-[var(--color-plum-400)]">{h.label}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="landmark">Landmark / access notes</Label>
                  <Input id="landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Near the east footbridge" />
                </div>
                <div>
                  <Label>Coordinates</Label>
                  <Input
                    value={lat !== null && lon !== null ? `${lat.toFixed(5)}, ${lon.toFixed(5)}` : "Not set"}
                    readOnly
                    className="tnum bg-[var(--color-tile)]"
                  />
                </div>
              </div>

              {lat !== null && lon !== null && (
                <div className="mt-3 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge fg="var(--color-plum)" bg="var(--color-lavender-soft)">
                      {ward ? `Ward ${ward.code}` : "Ward unresolved"}
                    </Badge>
                    <span className="text-[12px] text-[var(--color-plum-600)]">{locality ?? "Locality unknown"}</span>
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--color-plum-800)]">
                    <input
                      type="checkbox"
                      checked={locationConfirmed}
                      onChange={(e) => setLocationConfirmed(e.target.checked)}
                      className="size-4 accent-[var(--color-plum)]"
                    />
                    I have confirmed this location with the caller
                  </label>
                  {!locationConfirmed && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-[var(--color-limited)]">
                      <AlertTriangle className="size-3.5" /> Unconfirmed locations are recorded as such and flagged for review.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="text-h3 text-[var(--color-plum)]">Patient &amp; report</h2>
              <p className="mt-1 text-[13px] text-[var(--color-plum-600)]">
                Only what the caller can tell you. Unknown is a valid answer — leave it blank.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor="age">Age (years)</Label>
                  <Input id="age" type="number" min={0} max={125} value={ageYears} onChange={(e) => setAgeYears(e.target.value)} placeholder="Unknown" />
                </div>
                <div>
                  <Label htmlFor="agegroup">Age group</Label>
                  <Select id="agegroup" value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)}>
                    <option value="unknown">Unknown</option>
                    <option value="neonate">Neonate</option>
                    <option value="infant">Infant</option>
                    <option value="child">Child</option>
                    <option value="adolescent">Adolescent</option>
                    <option value="adult">Adult</option>
                    <option value="older_adult">Older adult</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="sex">Sex</Label>
                  <Select id="sex" value={sex} onChange={(e) => setSex(e.target.value)}>
                    <option value="unknown">Unknown</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </Select>
                </div>
              </div>

              <div className="mt-3">
                <Label htmlFor="desc">What was reported</Label>
                <Textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Caller reports…" />
              </div>

              <div className="mt-3">
                <Label>Reported symptoms</Label>
                <div className="flex flex-wrap gap-1.5">
                  {SYMPTOM_OPTIONS.map((s) => {
                    const on = symptoms.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSymptoms((prev) => (on ? prev.filter((x) => x !== s) : [...prev, s]))}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                          on
                            ? "border-[var(--color-plum)] bg-[var(--color-plum)] text-white"
                            : "border-[var(--color-hairline-strong)] bg-[var(--color-card-primary)] text-[var(--color-plum-600)]",
                        )}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="obs">Additional observations</Label>
                  <Textarea id="obs" value={observations} onChange={(e) => setObservations(e.target.value)} className="min-h-[64px]" />
                </div>
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="amb">Ambulance requirement</Label>
                    <Select id="amb" value={ambulanceRequirement} onChange={(e) => setAmbulanceRequirement(e.target.value)}>
                      <option value="">No specific requirement</option>
                      <option value="bls">BLS</option>
                      <option value="als">ALS</option>
                      <option value="cardiac_als">Cardiac ALS</option>
                      <option value="neonatal">Neonatal</option>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="patient">Patient name (optional)</Label>
                    <Input id="patient" value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Stored separately from clinical data" />
                  </div>
                  <div>
                    <Label htmlFor="caller">Caller name</Label>
                    <Input id="caller" value={callerName} onChange={(e) => setCallerName(e.target.value)} placeholder="Optional" />
                  </div>
                  <div>
                    <Label htmlFor="phone">Caller phone</Label>
                    <Input id="phone" value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} placeholder="Optional" />
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
                Patient identity is stored separately and is visible only to dispatch, the assigned crew, and the
                receiving hospital after it accepts the patient.
              </p>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-h3 text-[var(--color-plum)]">Required hospital capabilities</h2>
              <p className="mt-1 text-[13px] text-[var(--color-plum-600)]">
                These defaults come from the {category ? categoryMeta(category).label.toLowerCase() : ""} template and
                are <strong>not clinically validated</strong>. Confirm or adjust them before matching.
              </p>

              <div className="mt-3 space-y-1.5">
                {requirements.map((r) => (
                  <div
                    key={r.key}
                    className="flex flex-wrap items-center gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold text-[var(--color-plum)]">{r.label}</span>
                      {r.rationale ? (
                        <span className="block text-[11px] text-[var(--color-plum-400)]">{r.rationale}</span>
                      ) : null}
                    </span>
                    <select
                      value={r.level}
                      onChange={(e) => {
                        setRequirementsTouched(true);
                        setRequirementsConfirmed(false);
                        setRequirements((prev) =>
                          prev.map((x) => (x.key === r.key ? { ...x, level: e.target.value as "essential" | "desirable" } : x)),
                        );
                      }}
                      className="rounded-full border border-[var(--color-hairline-strong)] bg-[var(--color-card-primary)] px-2.5 py-1 text-[11.5px] font-medium"
                    >
                      <option value="essential">Essential</option>
                      <option value="desirable">Desirable</option>
                    </select>
                    {r.kind === "bed" || r.kind === "equipment" ? (
                      <input
                        type="number"
                        min={1}
                        value={r.min}
                        onChange={(e) => {
                          setRequirementsTouched(true);
                          setRequirementsConfirmed(false);
                          setRequirements((prev) =>
                            prev.map((x) => (x.key === r.key ? { ...x, min: Math.max(1, Number(e.target.value)) } : x)),
                          );
                        }}
                        className="w-16 rounded-full border border-[var(--color-hairline-strong)] px-2 py-1 text-center text-[11.5px] tnum"
                        aria-label={`Minimum ${r.label}`}
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setRequirements((prev) => prev.filter((x) => x.key !== r.key));
                        setRequirementsTouched(true);
                        setRequirementsConfirmed(false);
                      }}
                      className="rounded-full p-1 text-[var(--color-plum-400)] hover:bg-[var(--color-unavailable-soft)] hover:text-[var(--color-unavailable)]"
                      aria-label={`Remove ${r.label}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {requirementsTouched && (
                <p className="mt-2 text-[11.5px] text-[var(--color-limited)]">
                  Requirements modified from the template — recorded as clinician-modified on the case.
                </p>
              )}

              <div className="mt-3">
                <label className="flex items-center gap-2 text-[12.5px] text-[var(--color-plum-800)]">
                  <input
                    type="checkbox"
                    checked={requirementsConfirmed}
                    onChange={(e) => setRequirementsConfirmed(e.target.checked)}
                    className="size-4 accent-[var(--color-plum)]"
                  />
                  I confirm these requirements reflect the reported condition
                </label>
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h2 className="text-h3 text-[var(--color-plum)]">Review and create</h2>
              <dl className="mt-3 divide-y divide-[var(--color-hairline)] rounded-[var(--radius-tile)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)]">
                <Row label="Category" value={category ? categoryMeta(category).label : "—"} />
                <Row label="Acuity" value={acuity} />
                <Row label="Location" value={address || (lat !== null ? `${lat.toFixed(4)}, ${lon?.toFixed(4)}` : "—")} />
                <Row label="Ward" value={ward ? `${ward.code} · ${ward.name}` : "Unresolved"} />
                <Row label="Locality" value={locality ?? "Unknown"} />
                <Row label="Patient" value={`${ageYears || "Age unknown"} · ${ageGroup} · ${sex}`} />
                <Row label="Symptoms" value={symptoms.length ? symptoms.join(", ") : "None recorded"} />
                <Row label="Ambulance" value={ambulanceRequirement || "No specific requirement"} />
                <Row
                  label="Requirements"
                  value={`${requirements.filter((r) => r.level === "essential").length} essential, ${
                    requirements.filter((r) => r.level === "desirable").length
                  } desirable`}
                />
              </dl>

              {!locationConfirmed && (
                <div className="mt-3 rounded-[var(--radius-tile)] bg-[var(--color-limited-soft)] px-3 py-2 text-[12px] text-[var(--color-limited)]">
                  <AlertTriangle className="mr-1.5 inline size-3.5" />
                  Location not confirmed with the caller. The case will be created and flagged for review.
                </div>
              )}
              {requirements.length === 0 && (
                <div className="mt-3 rounded-[var(--radius-tile)] bg-[var(--color-unavailable-soft)] px-3 py-2 text-[12px] text-[var(--color-unavailable)]">
                  <AlertTriangle className="mr-1.5 inline size-3.5" />
                  Select at least one hospital requirement before matching.
                </div>
              )}
              {requirements.length > 0 && !requirementsConfirmed && (
                <div className="mt-3 rounded-[var(--radius-tile)] bg-[var(--color-unavailable-soft)] px-3 py-2 text-[12px] text-[var(--color-unavailable)]">
                  <AlertTriangle className="mr-1.5 inline size-3.5" />
                  Confirm the hospital requirements on the previous step.
                </div>
              )}

              {error && (
                <div className="mt-3 rounded-[var(--radius-tile)] bg-[var(--color-unavailable-soft)] px-3 py-2 text-[12px] text-[var(--color-unavailable)]">
                  {error}
                </div>
              )}

              <Button
                className="mt-4 w-full"
                size="lg"
                onClick={submit}
                loading={submitting}
                disabled={requirements.length === 0 || !requirementsConfirmed}
              >
                <Siren className="size-4" /> Create emergency and match hospitals
              </Button>
            </div>
          )}

          {/* Nav */}
          <div className="mt-5 flex items-center justify-between border-t border-[var(--color-hairline)] pt-4">
            <Button variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              <ChevronLeft className="size-4" /> Back
            </Button>
            {step < STEPS.length - 1 && (
              <Button size="sm" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))} disabled={!canAdvance}>
                Continue <ChevronRight className="size-4" />
              </Button>
            )}
          </div>
        </Card>

        {/* Map */}
        <div className="space-y-3">
          <EmergencyMap
            className="h-[380px] w-full"
            center={lat !== null && lon !== null ? [lon, lat] : undefined}
            zoom={lat !== null ? 14.5 : 11.2}
            onMapClick={(la, lo) => {
              setAddress("");
              void resolvePoint(la, lo);
            }}
            markers={
              lat !== null && lon !== null
                ? [
                    {
                      id: "incident",
                      lat,
                      lon,
                      kind: "incident",
                      label: "Incident",
                      color: category ? categoryMeta(category).color : "#C65B5B",
                    },
                  ]
                : []
            }
          />
          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--color-plum)]">
              <Crosshair className="size-3.5" /> Click anywhere on the map to drop the incident pin
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
              Basemap © OpenStreetMap contributors. Address search uses Nominatim, rate-limited to one request per second.
              The pin is a manual confirmation, not a GPS fix.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-2">
      <dt className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</dt>
      <dd className="max-w-[62%] text-right text-[12.5px] text-[var(--color-plum)]">{value}</dd>
    </div>
  );
}
