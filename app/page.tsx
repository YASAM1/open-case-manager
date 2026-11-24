import { Panel } from "@/components/Panel";
import { PlusIcon, SendIcon } from "@/components/icons";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

// Home · Chat (start), from Paper "Screens v2 · AI-native".
export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <Panel title="New chat">
      <div className="flex grow basis-0 flex-col items-center justify-center gap-7 px-14 pb-[150px]">
        <div className="flex items-center gap-3">
          <div className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] bg-primary">
            <span className="font-serif text-[17px] font-semibold leading-[22px] text-white">M</span>
          </div>
          <h1 className="font-serif text-[36px] leading-[44px] tracking-[-0.015em] text-ink">
            {greeting()}, {user.firstName}
          </h1>
        </div>

        <form
          className="flex w-[720px] max-w-full flex-col gap-[14px] rounded-[16px] border border-input bg-panel pb-3 pl-[18px] pr-[14px] pt-4 shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D]"
          aria-label="Ask the assistant"
        >
          <textarea
            name="prompt"
            rows={1}
            placeholder="Ask about a matter, a client, or the firm…"
            className="resize-none bg-transparent text-[16px] leading-5 text-ink outline-none placeholder:text-faint"
          />
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Attach" className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-line">
              <PlusIcon />
            </button>
            <button type="button" className="flex h-7 items-center rounded-[8px] border border-line px-[10px] text-[12px] leading-4 text-body">
              @ Matter
            </button>
            <div className="grow" />
            <span className="text-[12px] leading-4 text-faint">Drafts need your approval · nothing is sent</span>
            {/* Sending a prompt is built in M10 (F079–F081). */}
            <button
              type="button"
              aria-label="Send"
              className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary"
            >
              <SendIcon />
            </button>
          </div>
        </form>
      </div>
    </Panel>
  );
}
