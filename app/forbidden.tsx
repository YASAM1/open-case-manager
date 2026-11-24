import Link from "next/link";
import { btnSecondary } from "@/components/ui";

// 403 page for signed-in staff whose role can't open a page (forbidden()).
export default function Forbidden() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ground p-4">
      <div className="flex w-[420px] max-w-full flex-col gap-4 rounded-[12px] border border-line bg-panel p-8">
        <span className="font-mono text-[12px] leading-4 text-muted">403</span>
        <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">You don&apos;t have access to this page</h1>
        <p className="text-[14px] leading-[20px] text-muted">Your role doesn&apos;t include this area. Ask an admin if you think you need it.</p>
        <Link href="/matters" className={`${btnSecondary} self-start`}>Back to matters</Link>
      </div>
    </main>
  );
}
