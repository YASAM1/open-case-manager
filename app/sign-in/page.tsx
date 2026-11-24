import { redirect } from "next/navigation";
import SignInForm from "@/components/SignInForm";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

// Sign-in screen: v2 tokens (ground #F3F3F1, white card, 12px radius, #E7E6E3 border, ink primary button).
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = String((await searchParams).next ?? "");
  if (await getCurrentUser()) redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/matters");

  return (
    <main className="flex min-h-screen items-center justify-center bg-ground p-4">
      <div className="flex w-[380px] max-w-full flex-col gap-6 rounded-[12px] border border-line bg-panel p-8">
        <div className="flex items-center gap-2">
          <div className="flex size-[22px] shrink-0 items-center justify-center rounded-[6px] bg-ink">
            <span className="font-serif text-[13px] font-semibold leading-4 text-ground">M</span>
          </div>
          <span className="text-[14px] font-semibold leading-[18px] text-ink">Masai &amp; Masai</span>
        </div>
        <div className="flex flex-col gap-[6px]">
          <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Sign in</h1>
          <p className="text-[14px] leading-[18px] text-muted">Staff only. Use your firm email.</p>
        </div>
        <SignInForm next={next} />
      </div>
    </main>
  );
}
