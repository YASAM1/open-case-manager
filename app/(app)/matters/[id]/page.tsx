import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { addMatterPerson } from "@/lib/actions/people";
import AddPersonDialog from "@/components/AddPersonDialog";
import AddTaskDialog from "@/components/AddTaskDialog";
import { addKeyDate, addTask } from "@/lib/actions/tasks";
import SolBadge from "@/components/SolBadge";
import SolConfirmForm from "@/components/SolConfirmForm";
import { confirmSol } from "@/lib/actions/matters";
import { solBadge, solRuleText } from "@/lib/sol";
import { desc, eq } from "drizzle-orm";
import AddKeyDateDialog from "@/components/AddKeyDateDialog";
import { db, schema } from "@/db";
import { ArchiveMatterButton } from "@/components/ArchiveButtons";
import DeleteMatterButton from "@/components/DeleteMatterButton";
import PersonRowActions from "@/components/PersonRowActions";
import { Avatar } from "@/components/Avatar";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { SectionTitle, btnSecondary } from "@/components/ui";
import { CASE_TYPES, CLOSED_STAGE, OUTCOMES, PERSON_ROLES, isStatuteDate } from "@/lib/domain";
import { formatDate, formatDateTime, formatMoney, todayIso } from "@/lib/format";
import { requireUser } from "@/lib/current-user";
import { getMatterActivity } from "@/lib/activity";
import { listDrafts } from "@/lib/ai/drafts";
import { matterConflictRecord } from "@/lib/conflict-checks";
import ConflictRecord from "@/components/ConflictRecord";
import AddNegotiationDialog from "@/components/AddNegotiationDialog";
import { addNegotiationEntry } from "@/lib/actions/negotiations";
import { getNegotiations } from "@/lib/negotiations";
import DraftCard from "@/components/DraftCard";
import { getCompletedTasks, getMatterDetail, getMatterPeople, getMatterTasks, listPeopleOnFile, personName } from "@/lib/matters";
import TaskCheckbox from "@/components/TaskCheckbox";
import TaskDue from "@/components/TaskDue";
import NoteForm from "@/components/NoteForm";
import ActivityIcon from "@/components/ActivityIcon";
import { PREFERENCE_CHIP } from "@/lib/form-fields";
import RequestFormDialog from "@/components/RequestFormDialog";
import RequestList from "@/components/RequestList";
import { createMatterRequest } from "@/lib/actions/form-requests";
import { matterRequests } from "@/lib/form-requests";
import { listForms } from "@/lib/forms";
import AiReadout from "@/components/AiReadout";
import TimerButton from "@/components/TimerButton";
import Metric from "@/components/Metric";
import { billingSummary } from "@/lib/billing";
import { FEE_TYPES, SUIT_STAGE, billsHourly } from "@/lib/fees";
import PrepareInvoiceButton from "@/components/PrepareInvoiceButton";
import { InvoiceStatusPill } from "@/components/StatusPill";
import AddTimeDialog from "@/components/AddTimeDialog";
import { addManualTime } from "@/lib/actions/time";
import TimeDescription from "@/components/TimeDescription";
import { getRunningTimer, hours, listMatterTime } from "@/lib/time";
import EmailClientDialog from "@/components/EmailClientDialog";
import LogEmailDialog from "@/components/LogEmailDialog";
import { logEmail, sendMatterEmail } from "@/lib/actions/emails";
import { readGmailToken } from "@/lib/gmail/token";
import UploadDocumentDialog from "@/components/UploadDocumentDialog";
import { generateDocument, uploadDocument } from "@/lib/actions/documents";
import GenerateDocumentDialog from "@/components/GenerateDocumentDialog";
import { listMatterDocuments } from "@/lib/documents";
import { formatBytes } from "@/lib/document-rules";
import { addNote } from "@/lib/actions/notes";

export const dynamic = "force-dynamic";

// A label/value row (Paper v2 table rhythm: 12px muted label, 14px value, #F0EFEC rule).
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-4 border-b border-line-soft py-[10px]">
      <dt className="w-[150px] shrink-0 text-[12px] leading-4 text-muted">{label}</dt>
      <dd className="min-w-0 grow text-[14px] leading-[18px] text-ink">{children}</dd>
    </div>
  );
}

// Side card (Paper v2 "Import preview" card: #FAFAF8, #E7E6E3 border, 12px radius, 18px padding).
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px]">
      <h2 className="text-[14px] font-semibold leading-[18px] text-ink">{title}</h2>
      {children}
    </section>
  );
}

export default async function MatterPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const rawTab = (await searchParams).tab;
  const tab = rawTab === "activity" || rawTab === "time" || rawTab === "billing" ? rawTab : "overview";
  const me = await requireUser();
  const canSeeRate = me.role === "admin" || me.role === "attorney"; // paralegals never see rates (F021)
  const d = getMatterDetail(id);
  if (!d) notFound();
  const { matter: m, clients, attorney, paralegal, keyDates } = d;
  const today = todayIso();
  const people = getMatterPeople(m.id);
  const tasks = getMatterTasks(m.id);
  const completed = getCompletedTasks(m.id);
  const approvedDrafts = listDrafts(["approved"], m.id);
  const conflict = matterConflictRecord(m.id);
  const sol = solBadge(m, today);
  const solConfirmer = m.solConfirmedById ? db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, m.solConfirmedById)).get()?.name : null;
  const neg = m.caseType === "pi" ? getNegotiations(m.id) : null;
  const documents = listMatterDocuments(m.id);
  const requests = matterRequests(m.id);
  const gmail = await readGmailToken();
  const timer = getRunningTimer(me.id);

  return (
    <Panel
      title={
        <>
          <Link href="/matters" className="font-normal text-muted hover:text-ink">Matters</Link>
          <span className="font-normal text-muted">  /  </span>{m.name}
        </>
      }
    >
      <Content>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[12px] leading-4 text-muted">{m.number}</span>
            <SolBadge badge={sol} />
          </div>
          <PageHeader
            title={m.name}
            subtitle={[clients.map(personName).join(" & "), CASE_TYPES[m.caseType], m.stage].filter(Boolean).join(" · ")}
            actions={
              m.archivedAt ? (
                me.role === "admin" ? <DeleteMatterButton id={m.id} label={`${m.number} · ${m.name}`} /> : undefined
              ) : (
                <div className="flex gap-2">
                  <TimerButton matterId={m.id} running={timer && timer.matterId === m.id && timer.startedAt ? { id: timer.id, startedAt: timer.startedAt.getTime() } : null} />
                  <EmailClientDialog action={sendMatterEmail.bind(null, m.id)} defaultTo={clients[0]?.email ?? ""} connectedAs={gmail?.email ?? null} />
                  <LogEmailDialog action={logEmail.bind(null, m.id)} defaultOther={clients[0]?.email ?? ""} />
                  <Link href={`/matters/${m.id}/edit`} className={btnSecondary}>Edit</Link>
                  <ArchiveMatterButton id={m.id} label={`${m.number} · ${m.name}`} />
                </div>
              )
            }
          />
        </div>

        {m.archivedAt && (
          <div role="status" className="flex items-center gap-[10px] rounded-[10px] bg-note px-[14px] py-3 text-[13px] text-ink">
            <span className="size-[7px] shrink-0 rounded-full bg-warn" aria-hidden />
            <span><strong className="font-semibold">Archived</strong> on {formatDateTime(m.archivedAt)}. It is hidden from the matters list but nothing was deleted.</span>
          </div>
        )}

        {/* Paper v2 segmented tabs (Marketing): 1px #E7E6E3 border, 9px radius, 3px padding, #F3F3F1 selected. */}
        <nav aria-label="Matter sections" className="flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
          {(["overview", "activity", "time", "billing"] as const).map((t) => (
            <Link
              key={t}
              href={t === "overview" ? `/matters/${m.id}` : `/matters/${m.id}?tab=${t}`}
              aria-current={tab === t ? "page" : undefined}
              className={`flex h-7 items-center rounded-[6px] px-3 text-[13px] leading-4 ${tab === t ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}
            >
              {t === "overview" ? "Overview" : t === "activity" ? "Activity" : t === "time" ? "Time" : "Billing"}
            </Link>
          ))}
        </nav>

        {tab === "billing" ? (() => {
          const b = billingSummary(m.id)!;
          const invoices = db.select().from(schema.invoice).where(eq(schema.invoice.matterId, m.id)).orderBy(desc(schema.invoice.createdAt)).all();
          return (
            <section aria-label="Billing" className="flex flex-col gap-3">
              <section aria-label="Billing totals" className="flex border-y border-line">
                <Metric first grow={1.5} label="Fee arrangement" value={<span className="font-sans text-[20px] leading-7 tracking-[-0.01em]" data-fee-words>{canSeeRate ? b.feeWords : b.feeType ? FEE_TYPES[b.feeType] : "Not set"}</span>} sub={b.feeType ? "Change it on Edit matter" : "Set it on Edit matter"} />
                {b.feeType === "contingency" ? (
                  <Metric label="Current rate" value={b.contingency ? <span data-current-rate>{b.contingency.pct}%</span> : "—"} sub={!b.contingency ? "Percentage not set" : b.contingency.suit ? `Suit filed · matter is in ${SUIT_STAGE}` : b.contingencySuitPct != null ? `Before suit · ${b.contingencySuitPct}% once in ${SUIT_STAGE}` : "Of the recovery"} />
                ) : b.feeType === "flat" ? (
                  <Metric label="Flat fee" value={canSeeRate ? formatMoney(b.flatFeeCents) : "—"} sub={canSeeRate ? "For the whole matter" : "Visible to attorneys and admins"} />
                ) : (
                  <Metric label="Hourly rate" value={canSeeRate ? (b.rateCents != null ? formatMoney(b.rateCents) : "—") : "—"} sub={canSeeRate ? (b.rateCents != null ? (b.feeType === "flat_hourly" ? `per hour, plus ${formatMoney(b.flatFeeCents)} flat` : "per hour") : "No hourly rate") : "Visible to attorneys and admins"} />
                )}
                <Metric label="Unbilled time" value={`${hours(b.unbilledTenths)} h`} sub={canSeeRate ? (b.unbilledCents != null ? `${formatMoney(b.unbilledCents)} not yet invoiced` : "No rate to price it") : "Billable, not yet invoiced"} />
                <Metric last label="Billed" value={canSeeRate ? formatMoney(b.billedCents) : "—"} sub={canSeeRate ? (b.billedCents ? `${formatMoney(b.paidCents)} paid · ${formatMoney(b.billedCents - b.paidCents)} outstanding` : "On sent invoices") : "Visible to attorneys and admins"} />
              </section>
              <div className="flex items-center justify-between gap-4">
                <p className="text-[12px] leading-4 text-muted">
                  {b.draftTenths > 0 && <>{hours(b.draftTenths)} h on draft invoices{canSeeRate ? ` (${formatMoney(b.draftCents)})` : ""}. </>}
                  {b.nonBillableTenths > 0 && <>Plus {hours(b.nonBillableTenths)} h of non-billable time.</>}
                </p>
                {canSeeRate && !m.archivedAt && billsHourly(b.feeType) && b.rateCents != null && <PrepareInvoiceButton matterId={m.id} disabled={b.unbilledTenths === 0} />}
              </div>
              {canSeeRate && invoices.length > 0 && (
                <section aria-label="Invoices">
                  <SectionTitle>Invoices</SectionTitle>
                  <ul className="border-t border-line">
                    {invoices.map((inv) => (
                      <li key={inv.id} className="flex min-h-11 items-center gap-4 border-b border-line-soft py-2 text-[14px]">
                        <Link href={`/invoices/${inv.id}`} className="w-[130px] font-mono text-[13px] text-ink hover:underline">{inv.number}</Link>
                        <InvoiceStatusPill status={inv.status} />
                        <span className="grow text-[12px] text-muted">Issued {formatDate(inv.issuedOn)}</span>
                        <span className="font-mono text-[13px] text-ink">{formatMoney(inv.totalCents)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </section>
          );
        })() : tab === "time" ? (() => {
          const entries = listMatterTime(m.id);
          const total = entries.reduce((n, r) => n + r.e.tenths, 0);
          const billable = entries.filter((r) => r.e.billable).reduce((n, r) => n + r.e.tenths, 0);
          return (
            <section aria-label="Time" className="flex flex-col gap-3">
              <SectionTitle action={m.archivedAt ? undefined : <AddTimeDialog action={addManualTime.bind(null, m.id)} />}>Time · {hours(total)} h{total !== billable ? ` (${hours(billable)} h billable)` : ""}</SectionTitle>
              {entries.length === 0 ? (
                <p className="border-t border-line pt-3 text-[13px] text-faint">No time recorded yet. Use Start timer above or add time by hand.</p>
              ) : (
                <ul className="border-t border-line">
                  {entries.map(({ e, who, initials, color, invoiceNumber, invoiceStatus }, i) => (
                    <li key={e.id} data-time-entry={e.id} className="flex min-h-12 items-center gap-4 border-b border-line-soft py-2">
                      <span className="w-[96px] shrink-0 font-mono text-[12px] text-muted">{formatDate(e.date)}</span>
                      <span className="flex w-[150px] shrink-0 items-center gap-2 text-[13px] text-body"><Avatar initials={initials} color={color} /><span className="truncate">{who}</span></span>
                      <span className="w-[56px] shrink-0 text-right font-mono text-[13px] text-ink" data-hours>{hours(e.tenths)} h</span>
                      {e.userId === me.id && !m.archivedAt && !e.invoiceId
                        ? <TimeDescription entryId={e.id} initial={e.description} autoFocus={i === 0 && !e.description} />
                        : <span className="min-w-0 grow truncate text-[14px] text-ink">{e.description || <span className="text-faint">No description</span>}</span>}
                      {invoiceNumber && (
                        <span data-on-invoice={invoiceStatus} className={`shrink-0 rounded-[5px] px-[6px] py-px text-[11px] font-medium leading-[14px] ${invoiceStatus === "draft" ? "bg-note text-[#9A5B00]" : "bg-primary-soft text-primary"}`}>
                          {invoiceStatus === "draft" ? "On draft invoice" : invoiceStatus === "sent" ? "Billed" : "Paid"} · {invoiceNumber}
                        </span>
                      )}
                      <span className="w-[86px] shrink-0 text-right text-[12px] text-muted">{e.billable ? "Billable" : "Non-billable"}</span>
                      <span className="w-[60px] shrink-0 rounded-[5px] border border-line py-px text-center text-[11px] leading-[14px] text-muted">{e.source === "timer" ? "Timer" : "Manual"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })() : tab === "activity" ? (
          <section aria-label="Activity" className="flex flex-col gap-4">
            {!m.archivedAt && <NoteForm action={addNote.bind(null, m.id)} />}
            <ol className="border-t border-line">
              {getMatterActivity(m.id).map((a) => (
                <li key={a.id} data-kind={a.kind} className="flex items-start gap-4 border-b border-line-soft py-3">
                  <span className="w-[170px] shrink-0 whitespace-nowrap font-mono text-[12px] leading-[18px] text-muted">{formatDateTime(a.at)}</span>
                  <ActivityIcon kind={a.kind} />
                  <div className="flex min-w-0 flex-col gap-[2px]">
                    <span className={`text-[14px] leading-[18px] text-ink ${a.kind === "audit" ? "" : "font-medium"}`}>{a.title}</span>
                    {a.body && <p className="whitespace-pre-wrap text-[13px] leading-5 text-body">{a.body}</p>}
                    {a.detail && <span className="text-[12px] leading-4 text-muted">{a.detail}</span>}
                    {a.ai && <AiReadout {...a.ai} />}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : (
        <div className="flex items-start gap-12">
          <div className="flex min-w-0 grow flex-col gap-8">
            {m.stage === CLOSED_STAGE && m.outcome && (
              <section aria-label="Outcome" className="flex items-center gap-6 rounded-[12px] border border-line bg-card-soft px-[18px] py-4">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] leading-4 text-muted">Outcome</span>
                  <span className="text-[16px] font-semibold leading-5 text-ink" data-outcome={m.outcome}>{OUTCOMES[m.outcome]}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] leading-4 text-muted">Amount</span>
                  <span className="font-mono text-[15px] leading-5 text-ink">{formatMoney(m.outcomeAmountCents)}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] leading-4 text-muted">Closed</span>
                  <span className="font-mono text-[13px] leading-5 text-ink">{formatDate(m.closedOn)}</span>
                </div>
              </section>
            )}

            {/* F038: the next 3 open tasks by due date, with owners. */}
            <section aria-label="What needs to be done next" className="flex flex-col gap-2 rounded-[12px] border border-line bg-card-soft px-[18px] py-4">
              <div className="flex items-center gap-2">
                <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">What needs to be done next</h2>
                {tasks.length > 3 && <span className="text-[12px] leading-4 text-muted">{tasks.length - 3} more below</span>}
              </div>
              {tasks.length === 0 ? (
                <p className="text-[13px] leading-[19px] text-faint">Nothing open. Add a task or move the matter to its next stage.</p>
              ) : (
                <ol className="flex flex-col">
                  {tasks.slice(0, 3).map((t, i) => {
                    return (
                      <li key={t.id} data-next-task={t.title} className="flex min-h-10 items-center gap-3 border-b border-line-soft py-2 last:border-b-0">
                        <span className="w-5 shrink-0 font-mono text-[12px] leading-4 text-faint">{String(i + 1).padStart(2, "0")}</span>
                        <span className="min-w-0 grow text-[14px] font-medium leading-[18px] text-ink">{t.title}</span>
                        <span className="flex w-[150px] shrink-0 items-center gap-2 text-[13px] text-body">
                          {t.ownerInitials && <Avatar initials={t.ownerInitials} color={t.ownerColor ?? "#6F6E69"} />}
                          <span className="truncate">{t.ownerName ?? "Unassigned"}</span>
                        </span>
                        <TaskDue dueDate={t.dueDate} today={today} />
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            <section aria-label="Case">
              <SectionTitle>Case</SectionTitle>
              <dl className="border-t border-line">
                <Row label="Matter number"><span className="font-mono text-[13px]">{m.number}</span></Row>
                <Row label="Case type">{CASE_TYPES[m.caseType]}</Row>
                <Row label="Stage">{m.stage}</Row>
                <Row label="Opened"><span className="font-mono text-[13px]">{formatDate(m.openedOn)}</span></Row>
                {m.incidentDate && <Row label="Incident date"><span className="font-mono text-[13px]">{formatDate(m.incidentDate)}</span></Row>}
                <Row label="Referral source">
                  {m.referralSource ?? <span className="text-faint">Not recorded</span>}
                  {m.referredBy && <span className="text-muted"> · referred by {m.referredBy}</span>}
                </Row>
                {canSeeRate && (
                  <Row label="Hourly rate">
                    {m.hourlyRateCents == null
                      ? <span className="text-faint">Contingency / not set</span>
                      : <span className="font-mono text-[13px]">${(m.hourlyRateCents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}/h</span>}
                  </Row>
                )}
                {m.description && <Row label="Summary"><span className="text-body">{m.description}</span></Row>}
              </dl>
            </section>

            {m.caseType === "pi" && m.stage !== CLOSED_STAGE && (
              <section aria-label="Statute of limitations" className="flex flex-col gap-3 rounded-[12px] border border-line bg-card-soft px-[18px] py-4" data-sol-status={m.solStatus ?? "none"}>
                <div className="flex items-center gap-2">
                  <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">Statute of limitations</h2>
                  {m.solStatus === "suggested" && <span className="rounded-full bg-note px-2 py-[2px] text-[11px] font-semibold leading-[14px] text-warn">Needs attorney confirmation</span>}
                  {m.solStatus === "confirmed" && <span className="rounded-full bg-primary-soft px-2 py-[2px] text-[11px] font-semibold leading-[14px] text-primary">Confirmed</span>}
                </div>
                {!m.incidentDate && !m.solDate ? (
                  <p className="text-[13px] leading-[19px] text-body">Incident date missing. Add it on the edit form to get a suggested date.</p>
                ) : (
                  <p className="text-[13px] leading-[19px] text-body">
                    <span className="font-mono text-[15px] font-medium text-ink" data-sol-date={m.solDate ?? ""}>{m.solDate ? formatDate(m.solDate) : "—"}</span>
                    {m.solStatus === "suggested" && <> · suggested: {solRuleText(m.governmentDefendant)}. Check the rules for this claim before relying on it.</>}
                    {m.solStatus === "confirmed" && <> · confirmed by {solConfirmer ?? "an attorney"}{m.solConfirmedAt ? ` on ${formatDateTime(m.solConfirmedAt)}` : ""}</>}
                  </p>
                )}
                {m.solDate && (me.role === "attorney" || me.role === "admin") && (
                  <SolConfirmForm action={confirmSol.bind(null, m.id)} value={m.solDate} confirmed={m.solStatus === "confirmed"} />
                )}
                {m.solDate && me.role === "paralegal" && m.solStatus !== "confirmed" && (
                  <p className="text-[12px] text-muted">An attorney needs to confirm this date.</p>
                )}
              </section>
            )}

            {neg && (
              <section aria-label="Demands and offers">
                <SectionTitle action={m.archivedAt ? undefined : <AddNegotiationDialog action={addNegotiationEntry.bind(null, m.id)} />}>Demands &amp; offers</SectionTitle>
                <div className="grid grid-cols-2 gap-3 pb-3">
                  {([["Latest demand", neg.latestDemand], ["Latest offer", neg.latestOffer]] as const).map(([label, e]) => (
                    <div key={label} className="flex flex-col gap-1 rounded-[10px] border border-line bg-card-soft px-4 py-3" data-latest={label}>
                      <span className="text-[12px] leading-4 text-muted">{label}</span>
                      <span className="font-mono text-[18px] font-medium leading-6 text-ink">{e ? formatMoney(e.amountCents) : "—"}</span>
                      <span className="text-[12px] leading-4 text-muted">{e ? `${formatDate(e.date)}${e.party ? ` · ${e.party}` : ""}` : "None yet"}</span>
                    </div>
                  ))}
                </div>
                {neg.rows.length === 0 ? (
                  <p className="border-t border-line pt-3 text-[13px] text-faint">No demands or offers recorded.</p>
                ) : (
                  <ol className="border-t border-line">
                    {neg.rows.map((e) => (
                      <li key={e.id} data-negotiation={e.kind} className="flex min-h-11 items-center gap-4 border-b border-line-soft py-2">
                        <span className="w-[120px] shrink-0 font-mono text-[13px] text-ink">{formatDate(e.date)}</span>
                        <span className={`w-[70px] shrink-0 rounded-full px-2 py-[2px] text-center text-[11px] font-semibold leading-[14px] ${e.kind === "demand" ? "bg-primary-soft text-primary" : "bg-note text-warn"}`}>
                          {e.kind === "demand" ? "Demand" : "Offer"}
                        </span>
                        <span className="w-[110px] shrink-0 text-right font-mono text-[14px] text-ink">{formatMoney(e.amountCents)}</span>
                        <span className="min-w-0 grow truncate text-[13px] text-body">
                          {e.party ? `${e.kind === "demand" ? "To" : "From"} ${e.party}` : ""}{e.note ? `${e.party ? " · " : ""}${e.note}` : ""}
                        </span>
                        <span className="shrink-0 text-[12px] text-faint">{e.createdByName}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}

            <section aria-label="Conflict check">
              <SectionTitle>Conflict check</SectionTitle>
              {conflict ? <ConflictRecord c={conflict} /> : <p className="text-[13px] text-faint">No conflict check on file (opened before checks were recorded).</p>}
            </section>

            <section aria-label="Key dates">
              <SectionTitle action={m.archivedAt ? undefined : <AddKeyDateDialog action={addKeyDate.bind(null, m.id)} />}>Key dates</SectionTitle>
              {keyDates.length === 0 ? (
                <p className="border-t border-line pt-3 text-[13px] text-faint">No key dates yet.</p>
              ) : (
                <ul className="border-t border-line">
                  {keyDates.map((k) => {
                    const past = k.date < today;
                    const statute = isStatuteDate(k.label);
                    const closed = m.stage === CLOSED_STAGE;
                    const muted = past || (statute && closed);
                    const daysLeft = Math.round((Date.parse(k.date) - Date.parse(today)) / 86_400_000);
                    return (
                      <li key={k.id} data-key-date={k.label} className="flex h-11 items-center gap-4 border-b border-line-soft">
                        <span className={`w-[120px] shrink-0 font-mono text-[13px] ${muted ? "text-faint" : "text-ink"}`}>{formatDate(k.date)}</span>
                        <span className={`grow text-[14px] leading-[18px] ${muted ? "text-muted" : "text-ink"}`}>{k.label}</span>
                        {statute && closed ? (
                          <span className="text-[12px] text-faint">No longer tracked · matter closed</span>
                        ) : statute && !past ? (
                          <span data-sol-warning className="text-[12px] font-medium text-warn">{daysLeft} days left</span>
                        ) : past ? <span className="text-[12px] text-faint">Past</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            <section aria-label="Tasks">
              <SectionTitle action={m.archivedAt ? undefined : (
                <AddTaskDialog
                  action={addTask.bind(null, m.id)}
                  staff={db.select({ id: schema.user.id, name: schema.user.name, role: schema.user.role }).from(schema.user).orderBy(schema.user.name).all()}
                  defaultOwnerId={me.id}
                />
              )}>Tasks</SectionTitle>
              {tasks.length === 0 ? (
                <p className="border-t border-line pt-3 text-[13px] text-faint">No open tasks.</p>
              ) : (
                <ul className="border-t border-line">
                  {tasks.map((t) => {
                    return (
                      <li key={t.id} data-task={t.title} className="flex min-h-11 items-center gap-3 border-b border-line-soft py-2">
                        <TaskCheckbox taskId={t.id} title={t.title} done={false} />
                        <span className="min-w-0 grow text-[14px] leading-[18px] text-ink">{t.title}</span>
                        {(t.source === "automation" || t.source === "template") && (
                          <span className="shrink-0 rounded-[5px] border border-line px-[6px] py-px text-[11px] leading-[14px] text-muted">{t.source === "template" ? "Template" : "Automation"}</span>
                        )}
                        <span className="flex w-[140px] shrink-0 items-center gap-2 text-[13px] text-body">
                          {t.ownerInitials && <Avatar initials={t.ownerInitials} color={t.ownerColor ?? "#6F6E69"} />}
                          <span className="truncate">{t.ownerName ?? "Unassigned"}</span>
                        </span>
                        <TaskDue dueDate={t.dueDate} today={today} />
                      </li>
                    );
                  })}
                </ul>
              )}
              {completed.length > 0 && (
                <div className="flex flex-col pt-4" aria-label="Completed tasks">
                  <span className="pb-1 text-[12px] font-medium leading-4 text-muted">Completed · {completed.length}</span>
                  <ul className="border-t border-line">
                    {completed.map((t) => (
                      <li key={t.id} data-completed-task={t.title} className="flex min-h-10 items-center gap-3 border-b border-line-soft py-2">
                        <TaskCheckbox taskId={t.id} title={t.title} done />
                        <span className="min-w-0 grow text-[14px] leading-[18px] text-muted line-through">{t.title}</span>
                        <span className="shrink-0 text-[12px] text-faint">Done by {t.doneByName ?? "someone"} · {formatDateTime(t.completedAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section aria-label="Form requests">
              <SectionTitle action={m.archivedAt ? undefined : <RequestFormDialog create={createMatterRequest.bind(null, m.id)} forms={listForms().map((f) => ({ id: f.id, title: f.title }))} />}>Form requests</SectionTitle>
              <RequestList rows={requests} empty="No form links yet. Request a form to collect answers from the client." />
            </section>

            <section aria-label="Documents">
              <SectionTitle action={m.archivedAt ? undefined : (
                <div className="flex gap-2">
                  <GenerateDocumentDialog generate={generateDocument.bind(null, m.id)} templates={[{ key: "engagement_letter", label: "Engagement letter", hint: "Client, matter, attorney and fee arrangement filled in" }]} />
                  <UploadDocumentDialog action={uploadDocument.bind(null, m.id)} />
                </div>
              )}>Documents</SectionTitle>
              {documents.length === 0 ? (
                <p className="border-t border-line pt-3 text-[13px] text-faint">No documents yet.</p>
              ) : (
                <ul className="border-t border-line">
                  {documents.map((doc) => (
                    <li key={doc.id} data-document={doc.title} className="flex min-h-11 items-center gap-3 border-b border-line-soft py-2">
                      <span className="w-[42px] shrink-0 rounded-[5px] border border-line py-px text-center font-mono text-[10.5px] leading-[14px] text-muted">{doc.current.typeLabel === "Word" ? "DOCX" : doc.current.typeLabel}</span>
                      <Link href={`/documents/${doc.id}`} className="min-w-0 grow truncate text-[14px] leading-[18px] text-ink hover:underline">{doc.title}</Link>
                      {doc.archivedAt && <span className="shrink-0 rounded-[5px] bg-note px-[6px] py-px text-[11px] font-medium leading-[14px] text-[#9A5B00]">Archived · read-only</span>}
                      <span className="shrink-0 font-mono text-[12px] text-muted">v{doc.current.version}</span>
                      <span className="w-[64px] shrink-0 text-right text-[12px] text-muted">{formatBytes(doc.current.sizeBytes)}</span>
                      <span className="w-[200px] shrink-0 truncate text-right text-[12px] text-faint">{doc.current.uploadedBy} · {formatDate(doc.current.at.toLocaleDateString("en-CA"))}</span>
                      <a href={`/documents/${doc.id}/download`} className="shrink-0 text-[13px] text-primary hover:underline" aria-label={`Download ${doc.title}`}>Download</a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {approvedDrafts.length > 0 && (
              <section aria-label="AI drafts" className="flex flex-col gap-3">
                <SectionTitle>AI drafts</SectionTitle>
                {approvedDrafts.map((d) => <DraftCard key={d.id} d={{ ...d, inputsList: [] }} />)}
              </section>
            )}

            <section aria-label="People">
              <SectionTitle action={m.archivedAt ? undefined : <AddPersonDialog action={addMatterPerson.bind(null, m.id)} peopleOnFile={listPeopleOnFile()} />}>People</SectionTitle>
              {people.length === 0 ? (
                <p className="border-t border-line pt-3 text-[13px] text-faint">No related people yet.</p>
              ) : (
                <ul className="border-t border-line">
                  {people.map((p) => (
                    <li key={p.linkId} className="flex min-h-12 items-center gap-4 border-b border-line-soft py-2">
                      <div className="flex min-w-0 grow flex-col">
                        <span className="text-[14px] font-medium leading-[18px] text-ink">{personName(p)}</span>
                        {p.organization && p.organization !== personName(p) && (
                          <span className="text-[12px] leading-4 text-muted">{p.organization}</span>
                        )}
                      </div>
                      <span className="w-[150px] shrink-0 text-[13px] text-body">{PERSON_ROLES[p.role]}</span>
                      <span className="w-[230px] shrink-0 text-[13px] leading-[18px] text-body">
                        {p.email && <span className="block truncate">{p.email}</span>}
                        {p.phone && <span className="block font-mono text-[12px] text-muted">{p.phone}</span>}
                        {!p.email && !p.phone && <span className="text-faint">—</span>}
                      </span>
                      {!m.archivedAt && (
                        <PersonRowActions
                          linkId={p.linkId}
                          matterLabel={`${m.number} · ${m.name}`}
                          person={{ name: personName(p), role: p.role, organization: p.organization ?? "", email: p.email ?? "", phone: p.phone ?? "" }}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="flex w-[320px] shrink-0 flex-col gap-4">
            <Card title="Client">
              {clients.map((c) => (
                <div key={c.id} className="flex flex-col gap-[2px]">
                  <span className="text-[14px] font-medium leading-[18px] text-ink">
                    {personName(c)}
                    {clients.length > 1 && <span className="font-normal text-muted"> · {c.isPrimary ? "primary" : "additional"}</span>}
                  </span>
                  {c.email && <span className="text-[13px] leading-[18px] text-body">{c.email}</span>}
                  {c.phone && <span className="font-mono text-[12px] leading-[18px] text-body">{c.phone}</span>}
                  {c.contactPreference && <span data-preference={c.contactPreference} className="mt-1 self-start rounded-[5px] bg-primary-soft px-[7px] py-px text-[12px] font-medium text-primary">{PREFERENCE_CHIP[c.contactPreference]}</span>}
                  {!c.email && !c.phone && <span className="text-[13px] text-faint">No contact details yet</span>}
                </div>
              ))}
            </Card>

            <Card title="Team">
              {[{ role: "Attorney", p: attorney }, { role: "Paralegal", p: paralegal }].map(({ role, p }) => (
                <div key={role} className="flex items-center gap-[10px]">
                  {p ? <Avatar initials={p.initials} color={p.color} size={26} /> : <span className="size-[26px] shrink-0 rounded-full border border-dashed border-input" />}
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[13px] font-medium leading-4 text-ink">{p ? p.name : "Not assigned"}</span>
                    <span className="text-[12px] leading-4 text-muted">{p && p.title !== role ? `${role} · ${p.title}` : role}</span>
                  </div>
                </div>
              ))}
            </Card>
          </aside>
        </div>
        )}
      </Content>
    </Panel>
  );
}
