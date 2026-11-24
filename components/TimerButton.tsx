"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { startTimer, stopTimer } from "@/lib/actions/time";
import { btnPrimary, btnSecondary } from "./ui";

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

// F056: Start / Stop timer in the matter header. Stopping saves the entry and opens the Time tab.
export default function TimerButton({ matterId, running }: { matterId: string; running: { id: string; startedAt: number } | null }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  return (
    <div className="flex items-center gap-2">
      {error && <span role="alert" className="text-[12px] text-danger">{error}</span>}
      {running ? (
        <button
          type="button"
          className={`${btnPrimary} tabular-nums`}
          aria-label={`Stop timer (running ${clock(now - running.startedAt)})`}
          disabled={pending}
          onClick={() => start(async () => {
            const r = await stopTimer(running.id);
            if (!r.ok) { setError(r.error); return; }
            setError(null);
            router.push(`/matters/${matterId}?tab=time`);
            router.refresh();
          })}
        >
          <span className="size-[7px] animate-pulse rounded-full bg-[#F3B4A8]" aria-hidden />
          <span aria-live="off" data-timer-elapsed>{clock(now - running.startedAt)}</span> · Stop timer
        </button>
      ) : (
        <button
          type="button"
          className={btnSecondary}
          disabled={pending}
          onClick={() => start(async () => {
            const r = await startTimer(matterId);
            if (!r.ok) { setError(r.error); return; }
            setError(null);
            setNow(Date.now());
            router.refresh();
          })}
        >
          Start timer
        </button>
      )}
    </div>
  );
}
