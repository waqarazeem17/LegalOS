import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { createAppointment, setAppointmentStatus } from "@/lib/desk-actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, Tile, inputCls } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";

function startOfDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

const APPT_BADGE: Record<string, string> = {
  SCHEDULED: "SCHEDULED",
  COMPLETED: "DONE",
  CANCELLED: "CANCELLED",
  NO_SHOW: "MISSED",
};

export default async function AppointmentsPage() {
  await requireUser("appointment.manage");

  const [appointments, clients, lawyers] = await Promise.all([
    prisma.appointment.findMany({
      where: { scheduledAt: { gte: startOfDay(0) } },
      include: { client: true, withUser: true },
      orderBy: { scheduledAt: "asc" },
      take: 100,
    }),
    prisma.client.findMany({ orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { active: true, role: { in: ["PARTNER", "LAWYER"] } },
      orderBy: { firstName: "asc" },
    }),
  ]);

  const groups = [
    { title: "Today", items: appointments.filter((a) => a.scheduledAt < startOfDay(1)) },
    { title: "Tomorrow", items: appointments.filter((a) => a.scheduledAt >= startOfDay(1) && a.scheduledAt < startOfDay(2)) },
    { title: "Upcoming", items: appointments.filter((a) => a.scheduledAt >= startOfDay(2)) },
  ];

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle={`${groups[0].items.length} today · ${appointments.length} upcoming in total`}
      />

      <Card className="anim-fade-up d-2 mb-8 p-6">
        <h3 className="mb-4 text-[17px] font-extrabold tracking-tight text-navy-900">Book appointment</h3>
        <form action={createAppointment} className="grid grid-cols-2 items-end gap-4 lg:grid-cols-6">
          <Field label="Visitor name *">
            <input name="contactName" required className={inputCls} />
          </Field>
          <Field label="Phone">
            <input name="contactPhone" placeholder="+92300…" className={inputCls} />
          </Field>
          <Field label="Registered client">
            <select name="clientId" className={inputCls} defaultValue="">
              <option value="">— walk-in —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="With">
            <select name="withUserId" className={inputCls} defaultValue="">
              <option value="">—</option>
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>{l.firstName} {l.lastName}</option>
              ))}
            </select>
          </Field>
          <Field label="Date & time *">
            <input name="scheduledAt" type="datetime-local" required className={inputCls} />
          </Field>
          <div className="flex items-end gap-2">
            <Field label="Purpose">
              <input name="purpose" placeholder="Consultation…" className={inputCls} />
            </Field>
            <SubmitButton>Book</SubmitButton>
          </div>
        </form>
      </Card>

      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.title}>
            <div className="anim-fade-up mb-2 flex items-baseline justify-between border-b border-slate-100 pb-3">
              <h2 className="text-[22px] font-extrabold tracking-tight text-navy-900">{g.title}</h2>
              <span className="text-[13px] font-extrabold text-mute-300">{g.items.length}</span>
            </div>
            {g.items.length === 0 ? (
              <EmptyState>No appointments.</EmptyState>
            ) : (
              <ul className="stagger-list divide-y divide-slate-50">
                {g.items.map((a) => (
                  <li key={a.id} className="group flex items-center gap-4 px-2 py-4 transition-colors duration-200 hover:bg-slate-50">
                    <Tile color="orange">🗓</Tile>
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-navy-900">
                        {a.contactName}
                        {a.client && <span className="ml-2 text-xs font-bold text-azure-600">registered: {a.client.name}</span>}
                      </div>
                      <div className="text-xs font-bold text-mute-400">
                        {fmtDate(a.scheduledAt)} · {fmtTime(a.scheduledAt)}
                        {a.withUser && ` · with ${a.withUser.firstName} ${a.withUser.lastName}`}
                        {a.purpose && ` · ${a.purpose}`}
                        {a.contactPhone && ` · ${a.contactPhone}`}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge value={APPT_BADGE[a.status]} />
                      {a.status === "SCHEDULED" && (
                        <>
                          {(["COMPLETED", "NO_SHOW", "CANCELLED"] as const).map((s) => (
                            <form key={s} action={setAppointmentStatus}>
                              <input type="hidden" name="id" value={a.id} />
                              <input type="hidden" name="status" value={s} />
                              <button
                                className={`rounded-xl border-2 px-2.5 py-1.5 text-[11px] font-extrabold transition-all active:scale-95 ${
                                  s === "COMPLETED"
                                    ? "border-mint-100 text-mint-600 hover:bg-mint-100"
                                    : "border-slate-100 text-mute-500 hover:border-slate-200 hover:text-navy-700"
                                }`}
                              >
                                {s === "COMPLETED" ? "✓ Done" : s === "NO_SHOW" ? "No-show" : "Cancel"}
                              </button>
                            </form>
                          ))}
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
