"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

export function TrackCase() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const token = value.trim().replace(/\/+$/, "").split("/").pop() ?? "";
    if (!token) {
      setError("Paste the tracking link or code from the emergency desk.");
      return;
    }
    setError(null);
    router.push(`/track/${encodeURIComponent(token)}`);
  }

  return (
    <form onSubmit={submit} className="mt-5">
      <label htmlFor="track-token" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--color-plum-600)]">
        Tracking link or code
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="track-token"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="https://…/track/… or the code you were given"
          className="h-12 w-full rounded-[14px] border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] px-4 text-[13.5px] text-[var(--color-plum)] placeholder:text-[var(--color-plum-400)] focus:border-[var(--color-plum)] focus:bg-[var(--color-card-primary)] focus:outline-none focus:ring-4 focus:ring-[rgba(37,43,53,0.12)]"
        />
        <button
          type="submit"
          className="group inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-[14px] bg-[var(--color-plum)] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[var(--color-plum-800)]"
        >
          Track
          <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
        </button>
      </div>
      {error && <p className="mt-2 text-[11.5px] text-[var(--color-unavailable)]">{error}</p>}
    </form>
  );
}
