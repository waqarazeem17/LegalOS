import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@legalos/db";
import {
  caseAccessWhere,
  documentVisibilityWhere,
  noteVisibilityWhere,
  requireUser,
  roleHas,
} from "@/lib/rbac";
import {
  addDeadline,
  addHearing,
  addNote,
  assignToCase,
  completeDeadline,
  recordHearingOutcome,
  unassignFromCase,
} from "@/lib/actions";
import { uploadDocument } from "@/lib/doc-actions";
import { addChecklistItem, toggleChecklistItem } from "@/lib/checklist-actions";
import { logTime } from "@/lib/time-actions";
import { generateCaseSummary } from "@/lib/ai-actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDate, fmtDateTime, relativeDays, userName } from "@/lib/format";

function pkr(n: number | string): string {
  return `Rs ${Number(n).toLocaleString("en-PK")}`;
}

// Minimal markdown renderer for AI briefs (bold + paragraphs/bullets only).
function AiBrief({ text }: { text: string }) {
  const renderLine = (line: string, key: number) => {
    const parts = line.split(/\*\*(.+?)\*\*/g);
    return (
      <p key={key} className={`text-[13.5px] font-semibold leading-relaxed text-navy-700 ${line.startsWith("-") || line.startsWith("•") ? "pl-3" : ""}`}>
        {parts.map((p, i) => (i % 2 === 1 ? <strong key={i} className="font-extrabold text-navy-900">{p}</strong> : p))}
      </p>
    );
  };
  return (
    <div className="space-y-1.5">
      {text.split("\n").filter((l) => l.trim()).map(renderLine)}
    </div>
  );
}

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

const DOC_TYPES = ["PETITION", "EVIDENCE", "ORDER", "AFFIDAVIT", "CONTRACT", "NOTICE", "CORRESPONDENCE", "OTHER"];

function prettySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function CaseDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aiError?: string }>;
}) {
  const user = await requireUser("case.read");
  const { id } = await props.params;
  const { aiError } = await props.searchParams;

  const canNotes = roleHas(user.role, "note.read");
  const canDocs = roleHas(user.role, "document.read");
  // Timeline events echo note/document titles — internal-notes access required.
  const canTimeline = roleHas(user.role, "note.internal.read");
  const canWriteDocs = roleHas(user.role, "document.write");
  const canHearings = roleHas(user.role, "hearing.write");
  const canChecklist = roleHas(user.role, "checklist.write");
  const canAssign = roleHas(user.role, "case.assign");
  const canTimeRead = roleHas(user.role, "time.read");
  const canTimeWrite = roleHas(user.role, "time.write");
  const canAi = roleHas(user.role, "ai.use");
  const isClient = user.role === "CLIENT";

  // Access-scoped fetch: 404s when this user cannot reach the case.
  const caseRecord = await prisma.case.findFirst({
    where: { id, ...caseAccessWhere(user) },
    include: {
      client: true,
      partner: true,
      assignments: { include: { user: true } },
      events: { orderBy: { date: "desc" }, include: { createdBy: true } },
      hearings: { orderBy: { date: "desc" }, include: { assignedTo: true } },
      deadlines: { orderBy: { dueAt: "asc" } },
    },
  });
  if (!caseRecord) notFound();

  // Least-privilege side loads: only fetched when the role may see them.
  const [notes, documents, checklist, timeEntries] = await Promise.all([
    canNotes
      ? prisma.note.findMany({
          where: { caseId: id, ...noteVisibilityWhere(user) },
          orderBy: { createdAt: "desc" },
          include: { author: true },
        })
      : Promise.resolve([]),
    canDocs
      ? prisma.document.findMany({
          where: { caseId: id, ...documentVisibilityWhere(user) },
          orderBy: { createdAt: "desc" },
          include: { uploadedBy: true },
        })
      : Promise.resolve([]),
    canChecklist
      ? prisma.checklistItem.findMany({
          where: { caseId: id },
          orderBy: [{ done: "asc" }, { createdAt: "asc" }],
        })
      : Promise.resolve([]),
    canTimeRead
      ? prisma.timeEntry.findMany({
          where: { caseId: id },
          orderBy: { date: "desc" },
          include: { user: true },
        })
      : Promise.resolve([]),
  ]);

  const aiEnabled = canAi
    ? (await prisma.firmSettings.findUnique({ where: { id: 1 }, select: { aiProvider: true } }))
        ?.aiProvider !== "NONE"
    : false;

  const c = { ...caseRecord, notes, documents, checklist, timeEntries };

  const staff = canHearings || canAssign
    ? await prisma.user.findMany({
        where: { active: true, role: { in: ["PARTNER", "LAWYER", "PARALEGAL"] } },
        orderBy: { firstName: "asc" },
      })
    : [];

  const dayStart = new Date(new Date().setHours(0, 0, 0, 0));
  const upcomingHearings = c.hearings.filter((h) => h.status === "SCHEDULED" && h.date >= dayStart);
  const pastHearings = c.hearings.filter((h) => !upcomingHearings.includes(h));
  const assignedIds = new Set(c.assignments.map((a) => a.userId));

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
          {isClient ? (
            <div className="font-bold text-navy-700">{c.client.name}</div>
          ) : (
            <Link href={`/clients/${c.clientId}`} className="font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
              {c.client.name}
            </Link>
          )}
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
        {!isClient && (
          <>
            <div>
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Opposing party</div>
              <div className="font-bold text-navy-700">{c.opposingParty ?? "—"}</div>
            </div>
            <div>
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Opposing counsel</div>
              <div className="font-bold text-navy-700">{c.opposingCounsel ?? "—"}</div>
            </div>
            <div>
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Supervising partner</div>
              <div className="font-bold text-navy-700">{c.partner ? userName(c.partner) : "—"}</div>
            </div>
          </>
        )}
        <div className={isClient ? "col-span-2" : ""}>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Team</div>
          <div className="font-bold text-navy-700">
            {c.assignments.map((a) => `${userName(a.user)}${a.lead ? " (lead)" : ""}`).join(", ") || "—"}
          </div>
        </div>
        {c.description && !isClient && (
          <div className="col-span-full">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Description</div>
            <p className="text-slate-600">{c.description}</p>
          </div>
        )}
        {canAssign && (
          <div className="col-span-full border-t border-slate-100 pt-4">
            <div className="mb-2 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Manage team</div>
            <div className="flex flex-wrap items-center gap-2">
              {c.assignments.map((a) => (
                <form key={a.id} action={unassignFromCase} className="group/chip">
                  <input type="hidden" name="caseId" value={c.id} />
                  <input type="hidden" name="userId" value={a.userId} />
                  <button
                    title="Remove from case"
                    className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-navy-700 transition-all hover:bg-red-50 hover:text-red-500"
                  >
                    {userName(a.user)} ✕
                  </button>
                </form>
              ))}
              <form action={assignToCase} className="flex items-center gap-2">
                <input type="hidden" name="caseId" value={c.id} />
                <select name="userId" required className={`${inputCls} w-52 py-1.5`} defaultValue="">
                  <option value="">Add team member…</option>
                  {staff
                    .filter((s) => !assignedIds.has(s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>{userName(s)} ({s.role})</option>
                    ))}
                </select>
                <button className="rounded-xl border-2 border-slate-100 px-3 py-1.5 text-xs font-extrabold text-navy-700 transition-all hover:border-azure-200 hover:text-azure-600">
                  Assign
                </button>
              </form>
            </div>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          {/* ── AI case brief ── */}
          {canAi && (
            <Card className="border-azure-100 bg-gradient-to-br from-azure-50/60 to-white">
              <div className="flex items-center justify-between border-b border-azure-100/70 px-6 py-4">
                <span className="text-[17px] font-extrabold tracking-tight text-navy-900">
                  ✨ AI case brief
                </span>
                {c.aiSummaryAt && (
                  <span className="text-[11px] font-bold text-mute-400">
                    generated {fmtDateTime(c.aiSummaryAt)}
                  </span>
                )}
              </div>
              <div className="px-6 py-5">
                {aiError && (
                  <p className="anim-fade-up mb-4 flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-700">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[11px] text-white">!</span>
                    {aiError}
                  </p>
                )}
                {!aiEnabled ? (
                  <p className="text-sm font-semibold text-mute-400">
                    AI is not configured for this firm yet
                    {user.role === "ADMIN" ? (
                      <> — set it up in <Link href="/settings" className="font-extrabold text-azure-600 hover:text-azure-700">Settings</Link>.</>
                    ) : (
                      " — ask your administrator to enable it in Settings."
                    )}
                  </p>
                ) : c.aiSummary ? (
                  <AiBrief text={c.aiSummary} />
                ) : (
                  <p className="text-sm font-semibold text-mute-400">
                    Generate a structured brief of this case — summary, posture, key
                    dates, action items, and risks — from the file below.
                  </p>
                )}

                {aiEnabled && (
                  <form action={generateCaseSummary} className="mt-4 flex items-center gap-3">
                    <input type="hidden" name="caseId" value={c.id} />
                    <SubmitButton>{c.aiSummary ? "↻ Regenerate brief" : "✨ Generate brief"}</SubmitButton>
                    <span className="text-[11.5px] font-bold text-mute-400">
                      AI output is a draft — verify before relying on it.
                    </span>
                  </form>
                )}
              </div>
            </Card>
          )}

          {/* ── Timeline (internal staff only) ── */}
          {canTimeline && (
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
                        {e.createdBy && ` · ${userName(e.createdBy)}`}
                      </div>
                      {e.description && <p className="mt-0.5 text-sm font-semibold text-mute-500">{e.description}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}

          {/* ── Documents ── */}
          {canDocs && (
            <Card>
              <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
                Documents
              </div>
              {!c.documents || c.documents.length === 0 ? (
                <EmptyState>{isClient ? "No documents shared with you yet." : "No documents yet."}</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-50">
                  {c.documents.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 px-6 py-3">
                      <div className="min-w-0">
                        <a
                          href={`/api/documents/${d.id}/download`}
                          className="truncate text-sm font-extrabold text-navy-900 transition-colors hover:text-azure-600"
                        >
                          📄 {d.title}
                        </a>
                        <div className="text-xs font-bold text-mute-400">
                          {d.type ?? "OTHER"} · {prettySize(d.size)} · {fmtDate(d.createdAt)}
                          {d.uploadedBy && ` · ${userName(d.uploadedBy)}`}
                          {!isClient && d.visibility === "CLIENT_SHARED" && " · shared with client"}
                        </div>
                      </div>
                      <a
                        href={`/api/documents/${d.id}/download`}
                        className="shrink-0 rounded-xl border-2 border-slate-100 px-3 py-1.5 text-xs font-extrabold text-navy-700 transition-all duration-200 hover:border-azure-200 hover:text-azure-600 active:scale-95"
                      >
                        ↓
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {canWriteDocs && (
                <details className="border-t border-slate-100 px-6 py-4">
                  <summary className="cursor-pointer text-sm font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
                    + Upload document
                  </summary>
                  <form action={uploadDocument} className="mt-3 space-y-3">
                    <input type="hidden" name="caseId" value={c.id} />
                    <input
                      name="file"
                      type="file"
                      required
                      className="w-full rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-semibold text-navy-700 outline-none transition-all duration-200 file:mr-3 file:rounded-xl file:border-0 file:bg-azure-500 file:px-3 file:py-1.5 file:text-xs file:font-extrabold file:text-white hover:border-azure-300"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Type">
                        <select name="type" className={inputCls} defaultValue="OTHER">
                          {DOC_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Visibility">
                        <select name="visibility" className={inputCls} defaultValue="INTERNAL">
                          <option value="INTERNAL">Internal</option>
                          <option value="CLIENT_SHARED">Shared with client</option>
                        </select>
                      </Field>
                    </div>
                    <SubmitButton>Upload</SubmitButton>
                  </form>
                </details>
              )}
            </Card>
          )}

          {/* ── Checklist ── */}
          {canChecklist && c.checklist && (
            <Card>
              <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
                Checklist
                <span className="ml-2 text-xs font-bold text-mute-400">
                  {c.checklist.filter((i) => i.done).length}/{c.checklist.length}
                </span>
              </div>
              {c.checklist.length > 0 && (
                <ul className="divide-y divide-slate-50">
                  {c.checklist.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-6 py-3">
                      <form action={toggleChecklistItem}>
                        <input type="hidden" name="id" value={item.id} />
                        <button
                          className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 text-xs font-black transition-all duration-200 active:scale-90 ${
                            item.done
                              ? "border-mint-500 bg-mint-500 text-white"
                              : "border-slate-200 bg-white text-transparent hover:border-azure-400"
                          }`}
                        >
                          ✓
                        </button>
                      </form>
                      <span className={`text-sm font-bold ${item.done ? "text-mute-300 line-through" : "text-navy-900"}`}>
                        {item.title}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <form action={addChecklistItem} className="flex gap-2 border-t border-slate-100 px-6 py-3">
                <input type="hidden" name="caseId" value={c.id} />
                <input name="title" required placeholder="Add checklist item…" className={inputCls} />
                <SubmitButton>Add</SubmitButton>
              </form>
            </Card>
          )}

          {/* ── Time ── */}
          {canTimeRead && (
            <Card>
              <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
                Time logged
                <span className="ml-2 text-xs font-bold text-mute-400">
                  {(c.timeEntries.reduce((s, e) => s + e.minutes, 0) / 60).toFixed(1)}h total
                </span>
              </div>
              {c.timeEntries.length === 0 ? (
                <EmptyState>No time logged on this case yet.</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-50">
                  {c.timeEntries.map((e) => (
                    <li key={e.id} className="px-6 py-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-extrabold text-navy-900">{e.activity}</div>
                        <div className="text-sm font-extrabold text-navy-900">
                          {(e.minutes / 60).toFixed(2)}h
                          {e.rate && <span className="ml-1 font-bold text-mute-400">{pkr((e.minutes / 60) * Number(e.rate))}</span>}
                        </div>
                      </div>
                      <div className="text-xs font-bold text-mute-400">
                        {userName(e.user)} · {fmtDate(e.date)}
                        {!e.billable && " · non-billable"}
                        {e.invoiceLineId && " · invoiced"}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {canTimeWrite && (
                <form action={logTime} className="space-y-2 border-t border-slate-100 px-6 py-4">
                  <input type="hidden" name="caseId" value={c.id} />
                  <div className="grid grid-cols-3 gap-2">
                    <input name="activity" required placeholder="Activity" className={inputCls} />
                    <input name="minutes" type="number" min="1" max="1440" required placeholder="Minutes" className={inputCls} />
                    <input name="rate" type="number" min="0" step="0.01" placeholder="Rate (PKR/hr)" className={inputCls} />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-bold text-navy-700">
                      <input name="billable" type="checkbox" defaultChecked className="h-4 w-4 rounded border-slate-300 text-azure-500" />
                      Billable
                    </label>
                    <SubmitButton>Log time</SubmitButton>
                  </div>
                </form>
              )}
            </Card>
          )}
        </div>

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
                  <li key={h.id} className="px-6 py-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-extrabold text-navy-900">
                        {fmtDateTime(h.date)}
                        {h.purpose && <span className="font-bold text-mute-500"> — {h.purpose}</span>}
                      </div>
                      <Badge value={h.status} />
                    </div>
                    <div className="text-xs font-bold text-mute-400">
                      {h.court ?? "—"}
                      {h.judge && ` · ${h.judge}`}
                      {h.assignedTo && !isClient && ` · ${userName(h.assignedTo)}`}
                    </div>
                    {h.outcome && <p className="mt-1 text-sm font-semibold text-slate-600">{h.outcome}</p>}

                    {canHearings && h.status === "SCHEDULED" && (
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
            {canHearings && (
              <details className="border-t border-slate-100 px-6 py-4">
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
                        {staff.map((l) => (
                          <option key={l.id} value={l.id}>{userName(l)}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <SubmitButton>Add hearing</SubmitButton>
                </form>
              </details>
            )}
          </Card>

          {/* ── Deadlines (staff only) ── */}
          {!isClient && user.role !== "RECEPTIONIST" && user.role !== "FINANCE" && (
            <Card>
              <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
                Deadlines
              </div>
              {c.deadlines.length === 0 ? (
                <EmptyState>No deadlines.</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {c.deadlines.map((d) => (
                    <li key={d.id} className="flex items-center justify-between px-6 py-3">
                      <div>
                        <div className="text-sm font-extrabold text-navy-900">{d.title}</div>
                        <div className="text-xs font-bold text-mute-400">
                          {d.type.replace(/_/g, " ")} · due {fmtDate(d.dueAt)} ({relativeDays(d.dueAt)})
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge value={d.status} />
                        {d.status === "PENDING" && (
                          <form action={completeDeadline}>
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="caseId" value={c.id} />
                            <button className="rounded-xl border-2 border-mint-100 px-2.5 py-1 text-xs font-extrabold text-mint-600 transition-all hover:bg-mint-100 active:scale-95">
                              ✓ Done
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <details className="border-t border-slate-100 px-6 py-4">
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
          )}

          {/* ── Notes ── */}
          {canNotes && c.notes && (
            <Card>
              <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
                Notes
              </div>
              {c.notes.length === 0 ? (
                <EmptyState>{isClient ? "No notes shared with you yet." : "No notes yet."}</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {c.notes.map((n) => (
                    <li key={n.id} className="px-6 py-3">
                      <p className="text-sm font-semibold text-slate-700">{n.body}</p>
                      <div className="mt-1 text-xs font-bold text-mute-400">
                        {n.author ? userName(n.author) : "—"} · {fmtDateTime(n.createdAt)}
                        {!isClient && n.visibility === "CLIENT_SHARED" && " · shared with client"}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {roleHas(user.role, "note.write") && (
                <form action={addNote} className="flex gap-2 border-t border-slate-100 px-6 py-3">
                  <input type="hidden" name="caseId" value={c.id} />
                  <input name="body" required placeholder="Add a note…" className={inputCls} />
                  <select name="visibility" className={`${inputCls} w-40`} defaultValue="INTERNAL" title="Visibility">
                    <option value="INTERNAL">Internal</option>
                    <option value="CLIENT_SHARED">Client-visible</option>
                  </select>
                  <SubmitButton>Add</SubmitButton>
                </form>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
