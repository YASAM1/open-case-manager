// Small form and button primitives in the Paper v2 style.
import type { ComponentProps, ReactNode } from "react";

// Primary = ink (#1A1A19), secondary = outlined (#DCDBD7) — Paper v2 "+ Add spend" / "Upload CSV".
export const btnPrimary =
  "inline-flex h-8 items-center gap-2 rounded-[8px] bg-ink px-3 text-[13px] font-medium leading-4 text-white hover:bg-ink/90 disabled:opacity-50";
export const btnSecondary =
  "inline-flex h-8 items-center gap-2 rounded-[8px] border border-input bg-panel px-3 text-[13px] font-medium leading-4 text-ink hover:bg-ground disabled:opacity-50";
export const btnDanger =
  "inline-flex h-8 items-center gap-2 rounded-[8px] bg-danger px-3 text-[13px] font-medium leading-4 text-white hover:bg-danger/90 disabled:opacity-50";

export const inputCls =
  "h-9 w-full rounded-[8px] border border-input bg-panel px-3 text-[14px] leading-[18px] text-ink outline-none placeholder:text-faint focus:border-primary focus:ring-1 focus:ring-primary aria-[invalid=true]:border-danger";

export function Field({
  label, htmlFor, error, hint, children,
}: { label: string; htmlFor: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-[6px]">
      <label htmlFor={htmlFor} className="text-[12px] font-medium leading-4 text-body">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-[12px] leading-4 text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[12px] leading-4 text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ error, ...props }: ComponentProps<"input"> & { error?: string }) {
  return (
    <input
      {...props}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${props.id}-error` : undefined}
      className={inputCls}
    />
  );
}

export function Select({ error, children, ...props }: ComponentProps<"select"> & { error?: string }) {
  return (
    <select
      {...props}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${props.id}-error` : undefined}
      className={`${inputCls} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%2210%22 viewBox=%220 0 12 12%22><path d=%22M3 4.5l3 3 3-3%22 fill=%22none%22 stroke=%22%236F6E69%22 stroke-width=%221.4%22 stroke-linecap=%22round%22/></svg>')] bg-[length:10px] bg-[right_12px_center] bg-no-repeat pr-8`}
    >
      {children}
    </select>
  );
}

// Section title used on detail pages and forms (Paper v2: 14px / 600).
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-baseline pb-3">
      <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">{children}</h2>
      {action}
    </div>
  );
}
