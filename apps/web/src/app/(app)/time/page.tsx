import { prisma } from "@legalos/db";
import { caseAccessWhere, requireUser } from "@/lib/rbac";
import { logTime } from "@/lib/time-actions";
import { Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDate } from "@/lib/format";

function pkr(n: number | string): string {
  return `Rs ${Number(n).toLocaleString("en-PK")}`;
}

function startOfMonth(): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function TimePage() {
  const user = await requireUser("time.write");

  const [entries, cases] = await Promise.all([
    prisma.timeEntry.findMany({
      where: { userId: user.id },
      include: { case: true },
      orderBy: { date: "desc" },
      take: 100,
    }),
    prisma.case.findMany({
      where: { status: "ACTIVE", ...caseAccessWhere(user) },
      orderBy: { caseNumber: "asc" },
    }),
  ]);

  const monthEntries = entries.filter((e) => e.date >= startOfMonth());
  const monthMinutes = monthEntries.reduce((s, e) => s + e.minutes, 0);
  const monthBillable = monthEntries
    .filter((e) => e.billable && e.rate)
    .reduce((s, e) => s + (e.minutes / 60) * Number(e.rate), 0);

  return (
    <>
      <PageHeader
        title="Time"
        subtitle={`${(monthMinutes / 60).toFixed(1)}h logged this month · ${pkr(monthBillable)} billable`}
      />

      <Card className="anim-fade-up d-2 mb-8 p-6">
        <h3 className="mb-4 text-[17px] font-extrabold tracking-tight text-navy-900">Log time</h3>
        <form action={logTime} className="grid grid-cols-2 items-end gap-4 lg:grid-cols-6">
          <Field label="Case *">
            <select name="caseId" required className={inputCls}>
              <option value="">Select case…</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>{c.caseNumber} — {c.title.slice(0, 30)}</option>
              ))}
            </select>
          </Field>
          <Field label="Activity *">
            <input name="activity" required placeholder="Drafting, Court appearance…" className={inputCls} />
          </Field>
          <Field label="Minutes *">
            <input name="minutes" type="number" min="1" max="1440" required className={inputCls} />
          </Field>
          <Field label="Rate (PKR/hr)">
            <input name="rate" type="number" min="0" step="0.01" placeholder="optional" className={inputCls} />
          </Field>
          <Field label="Date">
            <input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputCls} />
          </Field>
          <div className="flex items-end gap-3">
            <label className="flex items-center gap-2 pb-2.5 text-sm font-bold text-navy-700">
              <input name="billable" type="checkbox" defaultChecked className="h-4 w-4 rounded border-slate-300 text-azure-500" />
              Billable
            </label>
            <SubmitButton>Log</SubmitButton>
          </div>
          <div className="col-span-full">
            <Field label="Notes">
              <input name="notes" placeholder="Optional detail…" className={inputCls} />
            </Field>
          </div>
        </form>
      </Card>

      <Card>
        {entries.length === 0 ? (
          <EmptyState>No time logged yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-4 px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                <div className="min-w-0">
                  <div className="font-extrabold text-navy-900">
                    {e.activity}
                    <span className="ml-2 text-xs font-bold text-mute-500">{e.case.caseNumber}</span>
                  </div>
                  <div className="text-xs font-bold text-mute-400">
                    {fmtDate(e.date)} · {(e.minutes / 60).toFixed(2)}h
                    {e.rate && ` · ${pkr((e.minutes / 60) * Number(e.rate))}`}
                    {!e.billable && " · non-billable"}
                    {e.invoiceLineId && " · invoiced"}
                    {e.notes && ` · ${e.notes}`}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
