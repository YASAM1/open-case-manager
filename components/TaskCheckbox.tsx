"use client";

import { useOptimistic, useTransition } from "react";
import { setTaskDone } from "@/lib/actions/tasks";

// F040: a real checkbox styled like the v2 task circle.
export default function TaskCheckbox({ taskId, title, done }: { taskId: string; title: string; done: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(done);
  const [pending, start] = useTransition();
  return (
    <label className="relative flex size-[14px] shrink-0 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        checked={optimistic}
        disabled={pending}
        aria-label={`${optimistic ? "Reopen" : "Complete"} task: ${title}`}
        onChange={(e) => {
          const next = e.target.checked;
          start(async () => { setOptimistic(next); await setTaskDone(taskId, next); });
        }}
        className="peer absolute inset-0 cursor-pointer appearance-none rounded-full border-[1.5px] border-input checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-primary"
      />
      <svg width="8" height="8" viewBox="0 0 12 12" aria-hidden className="pointer-events-none relative hidden peer-checked:block">
        <path d="M2.5 6.2l2.2 2.2 4.8-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
