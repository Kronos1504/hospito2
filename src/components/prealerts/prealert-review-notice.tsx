"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { preAlertReviewDue } from "@/lib/prealert-review";

export function PreAlertReviewNotice({ createdAt, updatedAt, active }: {
  createdAt: string | null; updatedAt: string | null; active: boolean;
}) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(() => {
      tick();
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  if (!active) return null;
  const due = now !== null && preAlertReviewDue(createdAt, updatedAt, now);
  return (
    <p className={due
      ? "rounded-lg bg-[var(--color-limited-soft)] px-2.5 py-2 text-[11.5px] text-[var(--color-limited)]"
      : "text-[11.5px] text-[var(--color-plum-600)]"}>
      {due
        ? "ETA review due. Confirm the current journey estimate with the crew and update the pre-alert if it changes."
        : "Review the ETA every 5 minutes or when conditions change. This is a prototype reminder."}
    </p>
  );
}
