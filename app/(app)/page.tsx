import { Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { getSuggestions } from "@/lib/suggestions";
import SuggestionBubble from "@/components/SuggestionBubble";
import HomeAsk from "@/components/HomeAsk";
import ChatsButton from "@/components/ChatsButton";
import Link from "next/link";
import { listChats } from "@/lib/chat/list";

export const dynamic = "force-dynamic";

function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

// Home · Chat (start), from Paper "Screens v2 · AI-native".
export default async function HomePage() {
  const user = await requireUser();
  const suggestions = await getSuggestions(user); // F080
  const chats = listChats(user.id).map((c) => ({ id: c.id, title: c.title, when: c.updatedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) }));
  return (
    <Panel title="New chat" actions={<ChatsButton chats={chats} />}>
      <div className="flex grow basis-0 flex-col items-center justify-center gap-7 px-14 pb-[150px]">
        <div className="flex items-center gap-3">
          <div className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] bg-primary">
            <span className="font-serif text-[17px] font-semibold leading-[22px] text-white">M</span>
          </div>
          <h1 className="font-serif text-[36px] leading-[44px] tracking-[-0.015em] text-ink">
            {greeting()}, {user.firstName}
          </h1>
        </div>

        <HomeAsk />

        {/* F080: Paper "Suggested from your cases" — three bubbles, each naming a matter, an action and why. */}
        {suggestions.items.length > 0 && (
          <section aria-label="Suggested actions" className="flex w-[720px] max-w-full flex-col gap-[10px]">
            <p className="pl-1 text-[12px] leading-4 text-faint">
              Suggested from your cases · updated {suggestions.updatedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
              {suggestions.source === "rules" && " · rule-based (AI unavailable)"}
            </p>
            <div className="flex gap-[10px]">
              {suggestions.items.map((s) => (
                <SuggestionBubble key={s.id} id={s.id} tag={s.tag} title={s.title} reason={s.reason} tone={s.tone} action={s.action} />
              ))}
            </div>
          </section>
        )}
        {/* F084: Paper "Recent" row — the latest chats, each reopens with its messages. */}
        {chats.length > 0 && (
          <nav aria-label="Recent chats" className="flex w-[720px] max-w-full items-center gap-4 overflow-hidden px-1">
            <span className="shrink-0 text-[12px] leading-4 text-faint">Recent</span>
            {chats.slice(0, 3).map((c) => (
              <Link key={c.id} href={`/chat/${c.id}`} data-recent-chat className="truncate text-[12px] leading-4 text-body hover:text-ink hover:underline">{c.title}</Link>
            ))}
          </nav>
        )}
      </div>
    </Panel>
  );
}
