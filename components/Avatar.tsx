// Round initials avatar. Colors per person come from Paper v2 (stored on the user row).
export function Avatar({ initials, color, size = 22 }: { initials: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, backgroundColor: color, fontSize: size <= 22 ? 9 : 10, lineHeight: "12px" }}
      aria-hidden
    >
      {initials}
    </span>
  );
}
