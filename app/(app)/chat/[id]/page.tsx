import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import ChatDraftCard from "@/components/ChatDraftCard";
import ChatComposer from "@/components/ChatComposer";
import ChatsButton from "@/components/ChatsButton";
import { listChats } from "@/lib/chat/list";
import { Panel } from "@/components/Panel";
import { db, schema } from "@/db";
import type { DraftContent } from "@/lib/ai/steps";
import type { RunLog, Source } from "@/lib/chat/run";
import { requireUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

// A chat (F081-F084), laid out like Paper "Home · Chat (action running)".
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  const c = db.select().from(schema.chat).where(eq(schema.chat.id, id)).get();
  if (!c || c.userId !== me.id) notFound(); // chats are private to their owner
  const messages = db.select().from(schema.chatMessage).where(eq(schema.chatMessage.chatId, id)).orderBy(asc(schema.chatMessage.createdAt)).all();
  const [kind, ...rest] = c.title.split(" · ");

  return (
    <Panel
      title={<>{kind}{rest.length > 0 && <span className="font-normal text-muted"> · {rest.join(" · ")}</span>}</>}
      actions={<ChatsButton chats={listChats(me.id).map((x) => ({ id: x.id, title: x.title, when: x.updatedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) }))} />}
    >
      <div className="flex min-h-0 grow basis-0 flex-col items-center gap-[22px] overflow-y-auto px-14 pb-6 pt-8">
        {messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div key={msg.id} className="flex w-[720px] max-w-full justify-end">
                <div className="max-w-[440px] rounded-[14px] bg-ground px-[14px] py-[10px] text-[14px] leading-[21px] text-ink">{msg.text}</div>
              </div>
            );
          }
          const log = msg.log ? (JSON.parse(msg.log) as RunLog) : null;
          const sources = msg.sources ? (JSON.parse(msg.sources) as Source[]) : [];
          const next = msg.nextActions ? (JSON.parse(msg.nextActions) as string[]) : [];
          const draft = msg.draftId ? db.select().from(schema.aiDraft).where(eq(schema.aiDraft.id, msg.draftId)).get() : null;
          return (
            <div key={msg.id} className="flex w-[720px] max-w-full flex-col gap-[22px]">
              {log && log.steps.length === 0 && <p className="text-[13px] leading-4 text-muted">Answered in {Math.max(1, Math.round(log.durationMs / 1000))} sec · no records needed</p>}
              {log && log.steps.length > 0 && (
                <details open className="group flex flex-col gap-2" data-work-log>
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] leading-4 text-muted">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden className="transition-transform group-open:rotate-90"><path d="M4.5 3l3 3-3 3" stroke="#6F6E69" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    Worked for {Math.max(1, Math.round(log.durationMs / 1000))} sec · {log.steps.length} {log.steps.length === 1 ? "step" : "steps"}
                  </summary>
                  <ul className="mt-2 flex flex-col gap-[6px] border-l border-line py-[2px] pl-[14px]">
                    {log.steps.map((st, i) => (
                      <li key={i} className="flex items-center gap-2 text-[13px] leading-4 text-body">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M2.5 6.2l2.2 2.2 4.8-5" stroke="#1E5B47" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        {st}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="whitespace-pre-wrap font-serif text-[17px] leading-[27px] text-ink">
                {/* Only **bold** is rendered; everything else is plain text (never HTML). */}
                {msg.text.split(/(\*\*[^*]+\*\*)/).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : part))}
              </p>
              {draft && draft.content && <ChatDraftCard draftId={draft.id} title={draft.title} status={draft.status} matterId={draft.matterId} content={JSON.parse(draft.content) as DraftContent} sourcesCount={sources.length} />}
              {sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-4 text-muted" data-sources>
                  <span className="text-faint">Sources</span>
                  {sources.map((s, i) => <Link key={i} href={s.href} className="text-primary hover:underline">{s.label}</Link>)}
                </div>
              )}
              {next.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {next.map((n) => <span key={n} className="flex h-[30px] items-center rounded-full border border-line px-3 text-[13px] leading-4 text-body">{n}</span>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <ChatComposer chatId={c.id} />
    </Panel>
  );
}
