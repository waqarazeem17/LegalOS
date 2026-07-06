import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { addDeadline, addHearing, addNote, completeDeadline, recordHearingOutcome } from "@/lib/actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDate, fmtDateTime, relativeDays } from "@/lib/format";

const EVENT_ICONS: Record<string, string> = {
  CASE_OPENED: "📂",
  FIR_REGISTERED: "🚨",
  PETITION_FILED: "📜",
  BAIL_APPLICATION: "🔓",
  HEARING: "⚖️",
  EVIDENCE_SUBMITTED: "📎",
  WITNESS_STATEMENT: "🗣",
  ORDER_PASSED: "📋",
  JUDGMENT: "🏛",
  APPEAL_FILED: "↗️",
  DOCUMENT_ADDED: "📄",
  NOTE_ADDED: "📝",
  STATUS_CHANGED: "🔄",
  OTHER: "•",
};

export default async function CaseDetailPage(props: { params: Promise<{ id: string }> }) {
  await requireUser("case.read");
  const { id } = await props.params;

  const c = await prisma.case.findUnique({
    where: { id },
    include: {
      client: true,
      assignments: { include: { user: true } },
      events: { orderBy: { date: "desc" }, include: { createdBy: true } },
      hearings: { orderBy: { date: "desc" }, include: { assignedTo: true } },
      deadlines: { orderBy: { dueAt: "asc" } },
      notes: { orderBy: { createdAt: "desc" }, include: { author: true } },
      tasks: { orderBy: { createdAt: "desc" }, include: { assignee: true } },
    },
  });
  if (!c) notFound();

  const lawyers = await prisma.user.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
  });

  const upcomingHearings = c.hearings.filter(
    (h) => h.status === "SCHEDULED" && new Date(h.date) >= new Date(new Date().setHours(0, 0, 0, 0))
  );
  const pastHearings = c.hearings.filter((h) => !upcomingHearings.includes(h));

  return (
    <>
      <PageHeader
        title={c.title}
        subtitle={`${c.caseNumber}${c.courtCaseNumber ? ` · ${c.courtCaseNumber}` : ""} · ${c.type}`}
        action={<Badge value={c.status} />}
      />

      {/* Case facts */}
      <Card className="anim-fade-up d-2 mb-6 grid grid-cols-2 gap-x-8 gap-y-4 p-7 text-sm lg:grid-cols-4">
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Client</div>
          <Link href={`/clients/${c.clientId}`} className="font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
            {c.client.name}
          </Link>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Court</div>
          <div className="font-bold text-navy-700">{c.court ?? "—"}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Judge</div>
          <div className="font-bold text-navy-700">{c.judge ?? "—"}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Filed</div>
          <div className="font-bold text-navy-700">{fmtDate(c.filedAt)}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Opposing party</div>
          <div className="font-bold text-navy-700">{c.opposingParty ?? "—"}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Opposing counsel</div>
          <div className="font-bold text-navy-700">{c.opposingCounsel ?? "—"}</div>
        </div>
        <div className="col-span-2">
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Team</div>
          <div className="font-bold text-navy-700">
            {c.assignments.map((a) => `${a.user.name}${a.lead ? " (lead)" : ""}`).join(", ") || "—"}
          </div>
        </div>
        {c.description && (
          <div className="col-span-full">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Description</div>
            <p className="text-slate-600">{c.description}</p>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── Timeline ── */}
        <Card>
          <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
            Case timeline
          </div>
          {c.events.length === 0 ? (
            <EmptyState>No events yet.</EmptyState>
          ) : (
            <ol className="stagger-list relative mx-6 my-5 space-y-5 border-l-2 border-slate-100 pl-6">
              {c.events.map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[36px] flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs shadow-sm ring-2 ring-slate-100">
                    {EVENT_ICONS[e.type] ?? "•"}
                  </span>
                  <div className="text-sm font-extrabold text-navy-900">{e.title}</div>
                  <div className="text-xs font-bold text-mute-400">
                    {fmtDate(e.date)}
                    {e.createdBy && ` · ${e.createdBy.name}`}
                  </div>
                  {e.description && <p className="mt-0.5 text-sm font-semibold text-mute-500">{e.description}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>

        <div className="space-y-6">
          {/* ── Hearings ── */}
          <Card>
            <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
              Hearings
            </div>
            {upcomingHearings.length === 0 && pastHearings.length === 0 ? (
              <EmptyState>No hearings recorded.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {[...upcomingHearings, ...pastHearings].map((h) => (
                  <li key={h.id} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium text-slate-800">
                        {fmtDateTime(h.date)}
                        {h.purpose && <span className="text-slate-500"> — {h.purpose}</span>}
                      </div>
                      <Badge value={h.status} />
                    </div>
                    <div className="text-xs text-slate-400">
                      {h.court ?? "—"}
                      {h.judge && ` · ${h.judge}`}
                      {h.assignedTo && ` · ${h.assignedTo.name}`}
                    </div>
                    {h.outcome && <p className="mt-1 text-sm text-slate-600">{h.outcome}</p>}

                    {h.status === "SCHEDULED" && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
                          Record outcome
                        </summary>
                        <form action={recordHearingOutcome} className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
                          <input type="hidden" name="hearingId" value={h.id} />
                          <input type="hidden" name="caseId" value={c.id} />
                          <div className="grid grid-cols-2 gap-2">
                            <select name="status" className={inputCls} required>
                              <option value="ATTENDED">Attended</option>
                              <option value="ADJOURNED">Adjourned</option>
                              <option value="CANCELLED">Cancelled</option>
                            </select>
                            <input type="datetime-local" name="nextHearingDate" className={inputCls} title="Next hearing date (optional — auto-schedules)" />
                          </div>
                          <input name="outcome" placeholder="Outcome / order of the day" className={inputCls} />
                          <SubmitButton>Save</SubmitButton>
                        </form>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <details className="border-t border-slate-100 px-5 py-3">
              <summary className="cursor-pointer text-sm font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
                + Schedule hearing
              </summary>
              <form action={addHearing} className="mt-3 space-y-3">
                <input type="hidden" name="caseId" value={c.id} />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Date & time *">
                    <input type="datetime-local" name="date" required className={inputCls} />
                  </Field>
                  <Field label="Purpose">
                    <input name="purpose" placeholder="Arguments / Evidence…" className={inputCls} />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Court">
                    <input name="court" defaultValue={c.court ?? ""} className={inputCls} />
                  </Field>
                  <Field label="Assigned lawyer">
                    <select name="assignedToId" className={inputCls} defaultValue="">
                      <option value="">—</option>
                      {lawyers.map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <SubmitButton>Add hearing</SubmitButton>
              </form>
            </details>
          </Card>

          {/* ── Deadlines ── */}
          <Card>
            <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
              Deadlines
            </div>
            {c.deadlines.length === 0 ? (
              <EmptyState>No deadlines.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {c.deadlines.map((d) => (
                  <li key={d.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <div className="text-sm font-medium text-slate-800">{d.title}</div>
                      <div className="text-xs text-slate-400">
                        {d.type.replace(/_/g, " ")} · due {fmtDate(d.dueAt)} ({relativeDays(d.dueAt)})
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge value={d.status} />
                      {d.status === "PENDING" && (
                        <form action={completeDeadline}>
                          <input type="hidden" name="id" value={d.id} />
                          <input type="hidden" name="caseId" value={c.id} />
                          <button className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">
                            ✓ Done
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <details className="border-t border-slate-100 px-5 py-3">
              <summary className="cursor-pointer text-sm font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
                + Add deadline
              </summary>
              <form action={addDeadline} className="mt-3 space-y-3">
                <input type="hidden" name="caseId" value={c.id} />
                <Field label="Title *">
                  <input name="title" required className={inputCls} placeholder="e.g. File written statement" />
                </Field>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Type">
                    <select name="type" className={inputCls} defaultValue="FILING">
                      {["FILING", "LIMITATION", "COURT_DIRECTION", "CLIENT_FOLLOW_UP", "PAYMENT", "OTHER"].map((t) => (
                        <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Due *">
                    <input type="datetime-local" name="dueAt" required className={inputCls} />
                  </Field>
                  <Field label="Remind (days before)">
                    <input type="number" name="remindDaysBefore" defaultValue={3} min={0} max={60} className={inputCls} />
                  </Field>
                </div>
                <SubmitButton>Add deadline</SubmitButton>
              </form>
            </details>
          </Card>

          {/* ── Notes ── */}
          <Card>
            <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
              Notes
            </div>
            {c.notes.length === 0 ? (
              <EmptyState>No notes yet.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {c.notes.map((n) => (
                  <li key={n.id} className="px-5 py-3">
                    <p className="text-sm text-slate-700">{n.body}</p>
                    <div className="mt-1 text-xs text-slate-400">
                      {n.author?.name ?? "—"} · {fmtDateTime(n.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <form action={addNote} className="flex gap-2 border-t border-slate-100 px-5 py-3">
              <input type="hidden" name="caseId" value={c.id} />
              <input name="body" required placeholder="Add a note…" className={inputCls} />
              <SubmitButton>Add</SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
