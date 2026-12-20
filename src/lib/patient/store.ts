import "server-only";

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { EmergencyRequestRecord } from "./types";

/**
 * Patient request store (server only).
 *
 * A small durable store for the demonstration dispatch simulation. Records
 * carry the same fields as the Convex emergency lifecycle so they can be
 * mirrored into `emergencyCases` by a real adapter later. Data lives in the OS
 * temp directory, never in the repository, and is pruned after 24 hours.
 */

type StoreShape = { seq: number; records: Record<string, EmergencyRequestRecord> };

const STORE_FILE = path.join(os.tmpdir(), "golden-hour-patient-requests.json");
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_RECORDS = 200;

const globalStore = globalThis as unknown as {
  __ghPatientStore?: StoreShape;
  __ghPatientStoreLoad?: Promise<StoreShape>;
};

async function readStore(): Promise<StoreShape> {
  if (globalStore.__ghPatientStore) return globalStore.__ghPatientStore;
  if (!globalStore.__ghPatientStoreLoad) {
    globalStore.__ghPatientStoreLoad = (async () => {
      try {
        const raw = await fs.readFile(STORE_FILE, "utf8");
        const parsed = JSON.parse(raw) as StoreShape;
        if (parsed && typeof parsed === "object" && parsed.records) return parsed;
      } catch {
        // First run or unreadable file: start empty.
      }
      return { seq: 1000, records: {} };
    })();
  }
  const loaded = await globalStore.__ghPatientStoreLoad;
  globalStore.__ghPatientStore = loaded;
  return loaded;
}

function prune(store: StoreShape, now: number) {
  const entries = Object.values(store.records);
  const fresh = entries.filter((r) => now - r.createdAt < MAX_AGE_MS);
  if (fresh.length !== entries.length) {
    store.records = Object.fromEntries(fresh.map((r) => [r.id, r]));
  }
  const sorted = Object.values(store.records).sort((a, b) => a.createdAt - b.createdAt);
  if (sorted.length > MAX_RECORDS) {
    for (const old of sorted.slice(0, sorted.length - MAX_RECORDS)) {
      delete store.records[old.id];
    }
  }
}

async function persist(store: StoreShape) {
  try {
    prune(store, Date.now());
    await fs.writeFile(STORE_FILE, JSON.stringify(store), "utf8");
  } catch {
    // Persistence is best-effort; the in-memory store keeps working.
  }
}

function randomSuffix() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export async function createRequestRecord(input: {
  clientId: string;
  createdAt: number;
  summary: EmergencyRequestRecord["summary"];
  location: EmergencyRequestRecord["location"];
  conversation: EmergencyRequestRecord["conversation"];
  dispatch: EmergencyRequestRecord["dispatch"];
}): Promise<EmergencyRequestRecord> {
  const store = await readStore();
  store.seq += 1;
  prune(store, input.createdAt);
  const id = `req_${input.createdAt.toString(36)}_${randomSuffix().toLowerCase()}`;
  const emergencyId = `GH-${new Date(input.createdAt).getUTCFullYear()}-${String(store.seq).padStart(4, "0")}`;
  const record: EmergencyRequestRecord = {
    id,
    emergencyId,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    clientId: input.clientId.slice(0, 80),
    isSimulated: true,
    serviceMode: "simulated_dispatch",
    summary: input.summary,
    location: input.location,
    conversation: input.conversation,
    dispatch: input.dispatch,
  };
  store.records[id] = record;
  await persist(store);
  return record;
}

export async function getRequestRecord(id: string): Promise<EmergencyRequestRecord | null> {
  if (!/^req_[a-z0-9_]+$/.test(id)) return null;
  const store = await readStore();
  const record = store.records[id];
  if (!record) return null;
  if (Date.now() - record.createdAt > MAX_AGE_MS) {
    delete store.records[id];
    await persist(store);
    return null;
  }
  return record;
}

export async function listRequestRecords(clientId: string): Promise<EmergencyRequestRecord[]> {
  if (!clientId) return [];
  const store = await readStore();
  return Object.values(store.records)
    .filter((r) => r.clientId === clientId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20);
}
