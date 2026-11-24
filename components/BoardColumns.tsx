"use client";

import {
  DndContext, KeyboardCode, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { moveMatterStage, type ClosingInput } from "@/lib/actions/matters";
import { CLOSED_STAGE } from "@/lib/domain";
import CloseMatterDialog from "./CloseMatterDialog";
import type { MatterRow } from "@/lib/matters";
import { Avatar } from "./Avatar";
import SolBadge from "./SolBadge";

// Card style = Paper v2 Home suggestion card (white, #E7E6E3 border, 12px radius, 14px padding).
function Card({ m }: { m: MatterRow }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: m.id });
  return (
    <article
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      aria-roledescription="Draggable matter card"
      aria-label={`${m.name}, ${m.stage}. Press space to pick up, arrow keys to move, space to drop.`}
      data-matter={m.id}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={`flex cursor-grab touch-none flex-col gap-2 rounded-[12px] border border-line bg-panel p-[14px] outline-none focus-visible:ring-2 focus-visible:ring-primary ${isDragging ? "relative z-10 cursor-grabbing shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D]" : ""}`}
    >
      <div className="flex items-center gap-2">
        <span className="grow font-mono text-[11px] leading-[14px] tracking-[0.04em] text-faint">{m.number}</span>
        {m.overdueTasks > 0 && (
          // Overdue red from Paper v2 (sidebar "My tasks" count, #C2410C).
          <span
            data-overdue={m.overdueTasks}
            title={`${m.overdueTasks} overdue ${m.overdueTasks === 1 ? "task" : "tasks"}`}
            className="inline-flex h-5 items-center gap-1 rounded-full bg-danger-soft px-[7px] font-mono text-[11px] font-semibold leading-[14px] text-danger"
          >
            {m.overdueTasks}<span className="font-sans font-medium">overdue</span>
          </span>
        )}
      </div>
      <Link href={`/matters/${m.id}`} className="text-[14px] font-medium leading-5 text-ink hover:underline">{m.name}</Link>
      {m.sol && <div><SolBadge badge={m.sol} /></div>}
      <div className="flex items-center gap-2">
        <span className="min-w-0 grow truncate text-[12px] leading-[17px] text-muted">
          {m.client}{m.extraClients > 0 ? ` +${m.extraClients}` : ""}
        </span>
        <span title={m.attorney.name}><Avatar initials={m.attorney.initials} color={m.attorney.color} /></span>
      </div>
    </article>
  );
}

function Column({ stage, cards }: { stage: string; cards: MatterRow[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${stage} column`}
      data-stage={stage}
      className={`flex w-[232px] min-w-[200px] shrink-0 grow basis-0 flex-col gap-2 rounded-[12px] border bg-card p-2 ${isOver ? "border-primary bg-primary-soft" : "border-line"}`}
    >
      <header className="flex h-7 items-center gap-2 px-[6px]">
        <h2 className="grow text-[13px] font-semibold leading-4 text-ink">{stage}</h2>
        <span className="font-mono text-[11px] leading-[14px] text-muted">{cards.length}</span>
      </header>
      {cards.map((m) => <Card key={m.id} m={m} />)}
      {cards.length === 0 && <p className="px-[6px] py-2 text-[12px] leading-4 text-faint">No matters</p>}
    </section>
  );
}

// Keyboard dragging: ← / → move the picked-up card exactly one column. Column positions are read from
// the page (dnd-kit hasn't measured them yet on the first key press after pick-up). ↑ / ↓ nudge within a column.
const columnKeys: KeyboardCoordinateGetter = (event, { currentCoordinates }) => {
  if (event.code === KeyboardCode.Down) return { ...currentCoordinates, y: currentCoordinates.y + 60 };
  if (event.code === KeyboardCode.Up) return { ...currentCoordinates, y: currentCoordinates.y - 60 };
  if (event.code !== KeyboardCode.Right && event.code !== KeyboardCode.Left) return undefined;
  const cols = [...document.querySelectorAll<HTMLElement>("section[data-stage]")].map((el) => el.getBoundingClientRect());
  const x = currentCoordinates.x;
  const i = cols.findIndex((r) => x >= r.left - 6 && x < r.right);
  const j = event.code === KeyboardCode.Right ? i + 1 : i - 1;
  if (i === -1 || j < 0 || j >= cols.length) return currentCoordinates;
  return { x: x + (cols[j].left - cols[i].left), y: currentCoordinates.y };
};

// Kanban columns with drag-and-drop between stages (F025/F026).
export default function BoardColumns({ stages, matters }: { stages: string[]; matters: MatterRow[] }) {
  const [items, setItems] = useState(matters);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<MatterRow | null>(null); // card waiting for its outcome (F123)
  const [, start] = useTransition();
  useEffect(() => setItems(matters), [matters]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // small move needed, so links still click
    useSensor(KeyboardSensor, { coordinateGetter: columnKeys }),
  );

  function onDragEnd(e: DragEndEvent) {
    const id = String(e.active.id);
    const to = e.over ? String(e.over.id) : null;
    const card = items.find((m) => m.id === id);
    if (!card || !to || card.stage === to) return;
    if (to === CLOSED_STAGE) return setClosing(card); // ask for the outcome first; the card stays put until saved
    move(card, to);
  }

  function move(card: MatterRow, to: string, closingInput?: ClosingInput) {
    const id = card.id;
    const before = items;
    setError(null);
    setItems((cur) => cur.map((m) => (m.id === id ? { ...m, stage: to } : m))); // optimistic
    start(async () => {
      const res = await moveMatterStage(id, to, closingInput);
      if (!res.ok) {
        setItems(before); // roll back
        setError(res.error);
      }
    });
  }

  async function saveClosing(input: ClosingInput): Promise<string | null> {
    if (!closing) return null;
    const res = await moveMatterStage(closing.id, CLOSED_STAGE, input); // validate on the server before moving the card
    if (!res.ok) return res.error;
    setItems((cur) => cur.map((m) => (m.id === closing.id ? { ...m, stage: CLOSED_STAGE } : m)));
    setClosing(null);
    return null;
  }

  return (
    <DndContext id="board-dnd" sensors={sensors} onDragEnd={onDragEnd}>
      {closing && <CloseMatterDialog matterName={closing.name} onSave={saveClosing} onCancel={() => setClosing(null)} />}
      {error && <p role="alert" className="rounded-[8px] bg-danger-soft px-3 py-2 text-[13px] text-danger">{error}</p>}
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        {stages.map((stage) => (
          <Column key={stage} stage={stage} cards={items.filter((m) => m.stage === stage)} />
        ))}
      </div>
    </DndContext>
  );
}
