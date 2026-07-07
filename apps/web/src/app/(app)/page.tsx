import Link from "next/link";
import { prisma } from "@legalos/db";
import { caseAccessWhere, requireUser, type SessionUser } from "@/lib/rbac";
import { Badge, Card, EmptyState, PageHeader, Tile } from "@/components/ui";
import { TYPE_TILE } from "@/lib/case-style";
import { fmtDate, fmtTime, relativeDays, userName } from "@/lib/format";

function startOfDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

function pkr(n: number | string): string {
  return `Rs ${Number(n).toLocaleString("en-PK")}`;
}

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "RECEPTIONIST") return <ReceptionistDashboard user={user} />;
  if (user.role === "FINANCE") return <FinanceDashboard user={user} />;
  if (user.role === "CLIENT") return <ClientDashboard user={user} />;
  return <StaffDashboard user={user} />;
}

// ══════════════════════════ staff (admin / partner / lawyer / paralegal) ══

async function StaffDashboard({ user }: { user: SessionUser }) {
  const scope = caseAccessWhere(user);
  const rangeEnd = startOfDay(28);

  const [hearings, deadlines, team, byType, activeCases] = await Promise.all([
    prisma.hearing.findMany({
      where: { status: "SCHEDULED", date: { gte: startOfDay(0), lt: rangeEnd }, case: scope },
      include: { case: { include: { client: true } }, assignedTo: true },
      orderBy: { date: "asc" },
    }),
    prisma.deadline.findMany({
      where: { status: "PENDING", dueAt: { lt: startOfDay(10) }, case: scope },
      include: { case: true },
      orderBy: { dueAt: "asc" },
      take: 6,
    }),
    prisma.user.findMany({
      where: { active: true, role: { in: ["ADMIN", "PARTNER", "LAWYER", "PARALEGAL"] } },
      orderBy: { firstName: "asc" },
      take: 5,
    }),
    prisma.case.groupBy({
      by: ["type"],
      where: { status: "ACTIVE", ...scope },
      _count: { _all: true },
    }),
    prisma.case.count({ where: { status: "ACTIVE", ...scope } }),
  ]);

  const counts = Array.from({ length: 28 }, (_, i) => {
    const from = startOfDay(i);
    const to = startOfDay(i + 1);
    return hearings.filter((h) => h.date >= from && h.date < to).length;
  });
  const maxCount = Math.max(...counts, 1);

  const todayHearings = hearings.filter((h) => h.date < startOfDay(1));
  const tomorrowHearings = hearings.filter((h) => h.date >= startOfDay(1) && h.date < startOfDay(2));

  const maxType = Math.max(...byType.map((t) => t._count._all), 1);
  const typeBars = [...byType].sort((a, b) => b._count._all - a._count._all);
  const rangeLabel = `${fmtDate(startOfDay(0))} – ${fmtDate(startOfDay(27))}`;
  const tileColors = ["bg-tile-blue", "bg-tile-purple", "bg-tile-orange", "bg-tile-teal", "bg-tile-red"];
  const canCreateCase = user.role === "ADMIN" || user.role === "PARTNER";

  return (
    <div className="grid gap-10 xl:grid-cols-[1.7fr_1fr]">
      <div>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="anim-fade-up text-[44px] font-black leading-tight tracking-tight text-navy-900">
              Hearings
            </h1>
            <p className="anim-fade-up d-1 mt-1 text-[15px] font-bold text-mute-400">{rangeLabel}</p>
          </div>
          <div className="anim-fade-up d-2 flex items-center pt-3">
            {team.map((m, i) => (
              <span
                key={m.id}
                title={userName(m)}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-extrabold text-white ring-[3px] ring-white transition-transform duration-200 hover:-translate-y-1 ${tileColors[i % tileColors.length]} ${i > 0 ? "-ml-2.5" : ""}`}
              >
                {`${m.firstName[0] ?? ""}${m.lastName[0] ?? ""}`.toUpperCase()}
              </span>
            ))}
            {canCreateCase && (
              <Link
                href="/cases/new"
                title="New case"
                className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-mute-300 bg-white text-lg font-bold text-mute-400 transition-all duration-200 hover:rotate-90 hover:border-azure-500 hover:text-azure-500"
              >
                +
              </Link>
            )}
          </div>
        </div>

        <div className="mt-8 flex h-24 items-end gap-[7px]">
          {counts.map((n, i) => {
            const isToday = i === 0;
            const h = n === 0 ? 14 : 28 + (n / maxCount) * 64;
            return (
              <div key={i} className="group relative flex-1">
                <div
                  className={`anim-bar w-full rounded-md transition-colors duration-200 ${
                    isToday
                      ? "bg-azure-500"
                      : n > 0
                        ? "bg-azure-200 group-hover:bg-azure-500"
                        : "bg-azure-100/70 group-hover:bg-azure-200"
                  }`}
                  style={{ height: `${h}px`, animationDelay: `${0.15 + i * 0.02}s` }}
                />
                <span className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-900 px-2 py-1 text-[10px] font-bold text-white opacity-0 transition-all duration-200 group-hover:-translate-y-1 group-hover:opacity-100">
                  {fmtDate(startOfDay(i))} · {n} hearing{n === 1 ? "" : "s"}
                </span>
              </div>
            );
          })}
        </div>

        <HearingGroup title="Today" hearings={todayHearings} empty="No hearings today — a good day for drafting." />
        <HearingGroup title="Tomorrow" hearings={tomorrowHearings} empty="Nothing scheduled tomorrow." />
      </div>

      <aside className="anim-fade-up d-3 h-fit rounded-[28px] bg-slate-50/80 p-7">
        <h3 className="text-[20px] font-extrabold tracking-tight text-navy-900">
          Where your caseload stands
        </h3>

        <div className="mt-6 space-y-5">
          {typeBars.length === 0 ? (
            <p className="text-sm font-bold text-mute-400">No active cases yet.</p>
          ) : (
            typeBars.map((t, i) => (
              <div key={t.type}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[14px] font-extrabold capitalize text-navy-700">
                    {t.type.toLowerCase()}
                  </span>
                  <span className="text-[14px] font-extrabold text-navy-900">
                    {t._count._all} case{t._count._all === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-2 h-[7px] overflow-hidden rounded-full bg-slate-200/70">
                  <div
                    className="anim-fill h-full rounded-full bg-mint-500"
                    style={{
                      width: `${Math.max((t._count._all / maxType) * 100, 8)}%`,
                      animationDelay: `${0.3 + i * 0.12}s`,
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-9 border-t border-slate-200/70 pt-6">
          <h4 className="text-[16px] font-extrabold tracking-tight text-navy-900">Deadlines closing in</h4>
          {deadlines.length === 0 ? (
            <p className="mt-3 text-sm font-bold text-mute-400">All clear for now. ✨</p>
          ) : (
            <ul className="stagger-list mt-3 space-y-3">
              {deadlines.map((d) => {
                const overdue = new Date(d.dueAt) < new Date();
                return (
                  <li key={d.id}>
                    <Link
                      href={`/cases/${d.caseId}`}
                      className="group flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-extrabold text-navy-900">{d.title}</div>
                        <div className="truncate text-[12px] font-bold text-mute-400">{d.case.caseNumber}</div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                          overdue ? "bg-red-50 text-red-500" : "bg-amber-50 text-amber-600"
                        }`}
                      >
                        {relativeDays(d.dueAt)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-9 rounded-[22px] bg-gradient-to-br from-azure-500 to-azure-700 p-6 text-white shadow-[0_18px_36px_-14px_var(--color-azure-500)]">
          <div className="text-[15px] font-extrabold leading-snug">
            {activeCases} active case{activeCases === 1 ? "" : "s"} in good hands, {user.name.split(" ")[0]}.
          </div>
          <Link
            href="/cases"
            className="mt-4 inline-block rounded-xl bg-white/15 px-4 py-2 text-[13px] font-extrabold backdrop-blur transition-all duration-200 hover:bg-white/25 active:scale-[0.97]"
          >
            Review caseload →
          </Link>
        </div>
      </aside>
    </div>
  );
}

function HearingGroup({
  title,
  hearings,
  empty,
}: {
  title: string;
  empty: string;
  hearings: Array<{
    id: string;
    caseId: string;
    date: Date;
    court: string | null;
    purpose: string | null;
    case: { title: string; type: string };
    assignedTo: { firstName: string; lastName: string } | null;
  }>;
}) {
  return (
    <>
      <div className="mt-10 border-b border-slate-100 pb-3">
        <h2 className="anim-fade-up d-3 text-[22px] font-extrabold tracking-tight text-navy-900">{title}</h2>
      </div>
      {hearings.length === 0 ? (
        <EmptyState>{empty}</EmptyState>
      ) : (
        <ul className="stagger-list mt-2 divide-y divide-slate-50">
          {hearings.map((h) => {
            const t = TYPE_TILE[h.case.type] ?? TYPE_TILE.OTHER;
            return (
              <li key={h.id}>
                <Link href={`/cases/${h.caseId}`} className="group flex items-center gap-4 rounded-2xl px-2 py-4 transition-colors duration-200 hover:bg-slate-50">
                  <Tile color={t.color}>{t.icon}</Tile>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[16px] font-extrabold text-navy-900">{h.case.title}</div>
                    <div className="mt-0.5 truncate text-[13px] font-bold text-mute-400">
                      {fmtTime(h.date)} &nbsp;•&nbsp; {h.court ?? "Court TBD"}
                      {h.purpose && <> &nbsp;•&nbsp; {h.purpose}</>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[15px] font-extrabold text-navy-900">{fmtTime(h.date)}</div>
                    <div className="text-[12px] font-bold text-mute-400">
                      {h.assignedTo ? h.assignedTo.firstName : "—"}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════ receptionist ══

async function ReceptionistDashboard({ user }: { user: SessionUser }) {
  const [appointmentsToday, openIntakes, clients] = await Promise.all([
    prisma.appointment.findMany({
      where: { scheduledAt: { gte: startOfDay(0), lt: startOfDay(1) }, status: "SCHEDULED" },
      include: { withUser: true, client: true },
      orderBy: { scheduledAt: "asc" },
    }),
    prisma.intake.count({ where: { status: { in: ["NEW", "IN_REVIEW"] } } }),
    prisma.client.count(),
  ]);

  return (
    <>
      <PageHeader
        title={`Front desk`}
        subtitle={`Welcome back, ${user.name.split(" ")[0]} — here's today at a glance.`}
      />
      <div className="mb-8 grid grid-cols-3 gap-4">
        {[
          { label: "Appointments today", value: appointmentsToday.length, href: "/appointments" },
          { label: "Open intakes", value: openIntakes, href: "/intakes" },
          { label: "Registered clients", value: clients, href: "/clients" },
        ].map((s, i) => (
          <Link key={s.label} href={s.href}>
            <Card className={`anim-fade-up d-${i + 1} px-6 py-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift`}>
              <div className="text-3xl font-black text-navy-900">{s.value}</div>
              <div className="mt-0.5 text-sm font-bold text-mute-400">{s.label}</div>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
          Today&apos;s appointments
        </div>
        {appointmentsToday.length === 0 ? (
          <EmptyState>No appointments booked for today.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {appointmentsToday.map((a) => (
              <li key={a.id} className="flex items-center gap-4 px-6 py-4">
                <Tile color="orange">🗓</Tile>
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-navy-900">{a.contactName}</div>
                  <div className="text-xs font-bold text-mute-400">
                    {fmtTime(a.scheduledAt)}
                    {a.withUser && ` · with ${userName(a.withUser)}`}
                    {a.purpose && ` · ${a.purpose}`}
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

// ═══════════════════════════════════════════════════════════ finance ══

async function FinanceDashboard({ user }: { user: SessionUser }) {
  const [invoices, recentPayments] = await Promise.all([
    prisma.invoice.findMany({ include: { payments: true } }),
    prisma.payment.findMany({
      include: { invoice: { include: { client: true } } },
      orderBy: { receivedAt: "desc" },
      take: 8,
    }),
  ]);

  const billed = invoices.filter((i) => i.status !== "VOID").reduce((s, i) => s + Number(i.total), 0);
  const collected = invoices.flatMap((i) => i.payments).reduce((s, p) => s + Number(p.amount), 0);
  const outstanding = billed - collected;

  return (
    <>
      <PageHeader
        title="Finance"
        subtitle={`Welcome back, ${user.name.split(" ")[0]} — the firm's money at a glance.`}
      />
      <div className="mb-8 grid grid-cols-3 gap-4">
        {[
          { label: "Total billed", value: pkr(billed), href: "/billing" },
          { label: "Collected", value: pkr(collected), href: "/billing/payments" },
          { label: "Outstanding", value: pkr(outstanding), href: "/billing" },
        ].map((s, i) => (
          <Link key={s.label} href={s.href}>
            <Card className={`anim-fade-up d-${i + 1} px-6 py-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift`}>
              <div className="text-2xl font-black text-navy-900">{s.value}</div>
              <div className="mt-0.5 text-sm font-bold text-mute-400">{s.label}</div>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
          Recent payments
        </div>
        {recentPayments.length === 0 ? (
          <EmptyState>No payments recorded yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {recentPayments.map((p) => (
              <li key={p.id} className="flex items-center gap-4 px-6 py-4">
                <Tile color="teal">💰</Tile>
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-navy-900">
                    {pkr(Number(p.amount))}
                    <span className="ml-2 font-bold text-mute-500">{p.invoice.client.name}</span>
                  </div>
                  <div className="text-xs font-bold text-mute-400">
                    {p.invoice.number} · {fmtDate(p.receivedAt)}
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

// ════════════════════════════════════════════════════════════ client ══

async function ClientDashboard({ user }: { user: SessionUser }) {
  const clientId = user.clientId ?? "__none__";
  const [cases, nextHearings, invoices] = await Promise.all([
    prisma.case.findMany({
      where: { clientId },
      include: {
        hearings: {
          where: { date: { gte: new Date() }, status: "SCHEDULED" },
          orderBy: { date: "asc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.hearing.findMany({
      where: { case: { clientId }, status: "SCHEDULED", date: { gte: new Date() } },
      include: { case: true },
      orderBy: { date: "asc" },
      take: 5,
    }),
    prisma.invoice.findMany({
      where: { clientId, status: { notIn: ["DRAFT", "VOID"] } },
      include: { payments: true },
    }),
  ]);

  const due = invoices.reduce(
    (s, i) => s + Number(i.total) - i.payments.reduce((p, x) => p + Number(x.amount), 0),
    0
  );

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        subtitle="Here's the latest on your matters."
      />

      <div className="mb-8 grid grid-cols-3 gap-4">
        {[
          { label: "Your cases", value: String(cases.length), href: "/cases" },
          { label: "Upcoming hearings", value: String(nextHearings.length), href: "/calendar" },
          { label: "Balance due", value: pkr(due), href: "/bills" },
        ].map((s, i) => (
          <Link key={s.label} href={s.href}>
            <Card className={`anim-fade-up d-${i + 1} px-6 py-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift`}>
              <div className="text-2xl font-black text-navy-900">{s.value}</div>
              <div className="mt-0.5 text-sm font-bold text-mute-400">{s.label}</div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
            Your cases
          </div>
          {cases.length === 0 ? (
            <EmptyState>No cases on record.</EmptyState>
          ) : (
            <ul className="stagger-list divide-y divide-slate-50">
              {cases.map((c) => (
                <li key={c.id} className="px-6 py-4">
                  <Link href={`/cases/${c.id}`} className="font-extrabold text-navy-900 transition-colors hover:text-azure-600">
                    {c.title}
                  </Link>
                  <div className="mt-1 flex items-center gap-2 text-xs font-bold text-mute-400">
                    <Badge value={c.status} />
                    {c.hearings[0] && <span>next hearing {fmtDate(c.hearings[0].date)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
            Upcoming hearings
          </div>
          {nextHearings.length === 0 ? (
            <EmptyState>No upcoming hearings.</EmptyState>
          ) : (
            <ul className="stagger-list divide-y divide-slate-50">
              {nextHearings.map((h) => (
                <li key={h.id} className="flex items-center gap-4 px-6 py-4">
                  <Tile color="blue">⚖️</Tile>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-navy-900">{h.case.title}</div>
                    <div className="text-xs font-bold text-mute-400">
                      {fmtDate(h.date)} · {fmtTime(h.date)} {h.court && `· ${h.court}`}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
