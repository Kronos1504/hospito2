"use client";

import type { AssistantState } from "./types";

export type SharedLocation = {
  label: string;
  lat: number;
  lon: number;
  accuracyM: number | null;
  locality: string | null;
  address: string | null;
  source: "gps" | "landmark";
  sharedAt: number;
};

export const MUMBAI_LANDMARKS: Array<{ label: string; lat: number; lon: number }> = [
  { label: "Kurla", lat: 19.0726, lon: 72.8845 },
  { label: "Andheri East", lat: 19.1136, lon: 72.8697 },
  { label: "Dadar", lat: 19.0178, lon: 72.8478 },
  { label: "Bandra West", lat: 19.0596, lon: 72.8295 },
  { label: "Colaba", lat: 18.9067, lon: 72.8147 },
  { label: "Borivali", lat: 19.2307, lon: 72.8567 },
  { label: "Chembur", lat: 19.0522, lon: 72.9005 },
  { label: "Ghatkopar", lat: 19.0864, lon: 72.9082 },
  { label: "Thane", lat: 19.2183, lon: 72.9781 },
  { label: "Vashi, Navi Mumbai", lat: 19.0771, lon: 72.9986 },
];

const KEYS = {
  client: "gh_patient_client_id",
  active: "gh_patient_active_request",
  conversation: "gh_patient_conversation",
} as const;

export function getClientId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(KEYS.client);
    if (existing && existing.length >= 6) return existing;
    const rand = Math.random().toString(36).slice(2, 10);
    const id = `pat_${Date.now().toString(36)}_${rand}`;
    window.localStorage.setItem(KEYS.client, id);
    return id;
  } catch {
    return "";
  }
}

export function getActiveRequestId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(KEYS.active);
  } catch {
    return null;
  }
}

export function setActiveRequestId(id: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(KEYS.active, id);
    else window.localStorage.removeItem(KEYS.active);
  } catch {
    // Storage unavailable (private mode): state stays in memory only.
  }
}

export function loadConversation(): AssistantState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEYS.conversation);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AssistantState;
    if (!parsed || !Array.isArray(parsed.messages) || !parsed.facts) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveConversation(state: AssistantState | null) {
  if (typeof window === "undefined") return;
  try {
    if (state && state.stage !== "greeting") {
      window.localStorage.setItem(KEYS.conversation, JSON.stringify(state));
    } else {
      window.localStorage.removeItem(KEYS.conversation);
    }
  } catch {
    // Storage unavailable: ignore.
  }
}

export async function resolveLocationLabel(
  lat: number,
  lon: number,
  fallbackLabel: string,
): Promise<{ locality: string | null; address: string | null; label: string }> {
  try {
    const res = await fetch(`/api/locate?lat=${lat}&lon=${lon}`, { cache: "no-store" });
    if (!res.ok) return { locality: null, address: null, label: fallbackLabel };
    const json = (await res.json()) as {
      locality?: string | null;
      address?: string | null;
      ward?: { name?: string } | null;
    };
    const locality = json.locality ?? json.ward?.name ?? null;
    const address = json.address ?? null;
    const label = [locality, "Mumbai"].filter(Boolean).join(", ") || fallbackLabel;
    return { locality, address, label };
  } catch {
    return { locality: null, address: null, label: fallbackLabel };
  }
}
