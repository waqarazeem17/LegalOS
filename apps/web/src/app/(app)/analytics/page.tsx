import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Card, PageHeader } from "@/components/ui";
import { userName } from "@/lib/format";

function pkr(n: number | string): string {
  return `Rs ${Math.round(Number(n)).toLocaleString("en-PK")}`;
}

function monthLabel(d: Date): string {
  return d.toLocaleDateString("en-PK", { month: "short", year: "2-digit" });
}

function startOfMonth(offset: number): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  d.setMonth(d.getMonth() + offset);
  return d;
}

// Validated categorical set (scripts/validate_palette.js — all checks pass).
const STATUS_COLOR: Record<string, string> = {
  ACTIVE: "var(--color-mint-600)",
  ON_HOLD: "var(--color-chart-amber)",
  DECIDED: "var(--color-azure-600)",
  APPEAL: "var(--color-chart-purple)",
  CLOSED: "var(--color-chart-slate)",
};
const STATUS_ORDER = ["ACTIVE", "ON_HOLD", "DECIDED", "APPEAL", "CLOSED"];

const TYPE_COLOR: Record<string, string> = {
  CIVIL: "var(--color-chart-blue)",
  CRIMINAL: "var(--color-chart-red)",
  FAMILY: "var(--color-chart-purple)",
  CORPORATE: "var(--color-azure-600)",
  TAX: "var(--color-chart-teal)",
  LABOUR: "var(--color-chart-orange)",
  CONSTITUTIONAL: "var(--color-azure-700)",
  BANKING: "var(--color-chart-teal)",
  PROPERTY: "var(--color-chart-orange)",
  OTHER: "var(--color-chart-slate)",
};

const HEARING_COLOR: Record<string, string> = {
  ATTENDED: "var(--color-mint-600)",
  ADJOURNED: "var(--color-chart-amber)",
  CANCELLED: "var(--color-chart-slate)",
};

export default async function AnalyticsPage() {
  const user = await requireUser("settings.manage");

  const rangeStart = startOfMonth(-5);
  const [
    casesByStatus,
    casesByType,
    casesOpenedRaw,
    hearingOutcomesRaw,
    invoicesRaw,
    paymentsRaw,
    hoursByUser,
    totals,
  ] = await Promise.all([
    prisma.case.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.case.groupBy({ by: ["type"], where: { status: "ACTIVE" }, _count: { _all: true } }),
    prisma.case.findMany({ where: { filedAt: { gte: rangeStart } }, select: { filedAt: true } }),
    prisma.hearing.groupBy({
      by: ["status"],
      where: { status: { in: ["ATTENDED", "ADJOURNED", "CANCELLED"] } },
      _count: { _all: true },
    }),
    prisma.invoice.findMany({
      where: { issuedAt: { gte: rangeStart }, status: { not: "VOID" } },
      select: { issuedAt: true, total: true },
    }),
    prisma.payment.findMany({
      where: { receivedAt: { gte: rangeStart } },
      select: { receivedAt: true, amount: true },
    }),
    prisma.timeEntry.groupBy({
      by: ["userId"],
      where: { date: { gte: startOfMonth(0) } },
      _sum: { minutes: true },
      orderBy: { _sum: { minutes: "desc" } },
      take: 6,
    }),
    prisma.$transaction([
      prisma.case.count({ where: { status: "ACTIVE" } }),
      prisma.hearing.count({
        where: { status: "SCHEDULED", date: { gte: startOfMonth(0), lt: startOfMonth(1) } },
      }),
      prisma.invoice.aggregate({ where: { status: { not: "VOID" } }, _sum: { total: true } }),
      prisma.payment.aggregate({ _sum: { amount: true } }),
    ]),
  ]);

  const [activeCaseCount, hearingsThisMonth, invoicedAgg, paidAgg] = totals;
  const totalInvoiced = Number(invoicedAgg._sum.total ?? 0);
  const totalCollected = Number(paidAgg._sum.amount ?? 0);

  // ── monthly buckets (6 months) ──
  const months = Array.from({ length: 6 }, (_, i) => startOfMonth(-5 + i));
  const bucketOf = (d: Date) => months.findIndex((m, i) => {
    const next = i + 1 < months.length ? months[i + 1] : startOfMonth(1);
    return d >= m && d < next;
  });

  const casesOpenedByMonth = months.map(() => 0);
  for (const c of casesOpenedRaw) {
    if (!c.filedAt) continue;
    const i = bucketOf(c.filedAt);
    if (i >= 0) casesOpenedByMonth[i]++;
  }

  const invoicedByMonth = months.map(() => 0);
  for (const inv of invoicesRaw) {
    if (!inv.issuedAt) continue;
    const i = bucketOf(inv.issuedAt);
    if (i >= 0) invoicedByMonth[i] += Number(inv.total);
  }
  const collectedByMonth = months.map(() => 0);
  for (const p of paymentsRaw) {
    const i = bucketOf(p.receivedAt);
    if (i >= 0) collectedByMonth[i] += Number(p.amount);
  }

  const maxCasesOpened = Math.max(...casesOpenedByMonth, 1);
  const maxRevenue = Math.max(...invoicedByMonth, ...collectedByMonth, 1);

  const statusData = STATUS_ORDER.map((s) => ({
    status: s,
    count: casesByStatus.find((c) => c.status === s)?._count._all ?? 0,
  }));
  const maxStatus = Math.max(...statusData.map((s) => s.count), 1);
  const totalCases = statusData.reduce((s, d) => s + d.count, 0);

  const typeData = [...casesByType].sort((a, b) => b._count._all - a._count._all);
  const maxType = Math.max(...typeData.map((t) => t._count._all), 1);

  const hearingOutcomes = ["ATTENDED", "ADJOURNED", "CANCELLED"].map((s) => ({
    status: s,
    count: hearingOutcomesRaw.find((h) => h.status === s)?._count._all ?? 0,
  }));
  const totalOutcomes = hearingOutcomes.reduce((s, d) => s + d.count, 0);

  const userIds = hoursByUser.map((h) => h.userId).filter((x): x is string => Boolean(x));
  const users = await prisma.user.findMany({ where: { id: { in: userIds } } });
  const userById = new Map(users.map((u) => [u.id, u]));
  const maxHours = Math.max(...hoursByUser.map((h) => (h._sum.minutes ?? 0) / 60), 1);

  return (
    <>
      <PageHeader title="Analytics" subtitle={`Firm overview as of today, ${user.name.split(" ")[0]}`} />

      {/* ── stat tiles ── */}
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Active cases", value: activeCaseCount.toLocaleString() },
          { label: "Hearings this month", value: hearingsThisMonth.toLocaleString() },
          { label: "Invoiced (all time)", value: pkr(totalInvoiced) },
          { label: "Collected (all time)", value: pkr(totalCollected) },
        ].map((s, i) => (
          <Card key={s.label} className={`anim-fade-up d-${i + 1} px-6 py-5`}>
            <div className="text-2xl font-black text-navy-900">{s.value}</div>
            <div className="mt-0.5 text-sm font-bold text-mute-400">{s.label}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── caseload by status ── */}
        <Card className="anim-fade-up d-2 p-6">
          <h3 className="mb-1 text-[16px] font-extrabold tracking-tight text-navy-900">Caseload by status</h3>
          <p className="mb-5 text-[12.5px] font-bold text-mute-400">{totalCases} case{totalCases === 1 ? "" : "s"} total</p>
          <div className="space-y-4">
            {statusData.map((d) => (
              <div key={d.status}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[13.5px] font-extrabold text-navy-700">{d.status.replace("_", " ")}</span>
                  <span className="text-[13.5px] font-extrabold text-navy-900">{d.count}</span>
                </div>
                <div className="mt-1.5 h-[9px] overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="anim-fill h-full rounded-full"
                    style={{ width: `${Math.max((d.count / maxStatus) * 100, d.count ? 4 : 0)}%`, background: STATUS_COLOR[d.status] }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* ── active caseload by type ── */}
        <Card className="anim-fade-up d-3 p-6">
          <h3 className="mb-1 text-[16px] font-extrabold tracking-tight text-navy-900">Active cases by type</h3>
          <p className="mb-5 text-[12.5px] font-bold text-mute-400">{activeCaseCount} active</p>
          {typeData.length === 0 ? (
            <p className="text-sm font-bold text-mute-400">No active cases yet.</p>
          ) : (
            <div className="space-y-4">
              {typeData.map((t) => (
                <div key={t.type}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13.5px] font-extrabold capitalize text-navy-700">{t.type.toLowerCase()}</span>
                    <span className="text-[13.5px] font-extrabold text-navy-900">{t._count._all}</span>
                  </div>
                  <div className="mt-1.5 h-[9px] overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="anim-fill h-full rounded-full"
                      style={{ width: `${Math.max((t._count._all / maxType) * 100, 4)}%`, background: TYPE_COLOR[t.type] ?? TYPE_COLOR.OTHER }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* ── cases opened per month ── */}
        <Card className="anim-fade-up d-4 p-6">
          <h3 className="mb-5 text-[16px] font-extrabold tracking-tight text-navy-900">New cases (last 6 months)</h3>
          <div className="flex h-32 items-end gap-3">
            {months.map((m, i) => (
              <div key={i} className="group relative flex-1">
                <div
                  className="anim-bar w-full rounded-md bg-azure-500 transition-colors duration-200 group-hover:bg-azure-600"
                  style={{ height: `${14 + (casesOpenedByMonth[i] / maxCasesOpened) * 90}px`, animationDelay: `${0.1 + i * 0.05}s` }}
                />
                <span className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-900 px-2 py-1 text-[10px] font-bold text-white opacity-0 transition-all duration-200 group-hover:-translate-y-1 group-hover:opacity-100">
                  {monthLabel(m)} · {casesOpenedByMonth[i]} case{casesOpenedByMonth[i] === 1 ? "" : "s"}
                </span>
                <div className="mt-2 text-center text-[10.5px] font-bold text-mute-400">{monthLabel(m)}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* ── hearing outcomes ── */}
        <Card className="anim-fade-up d-5 p-6">
          <h3 className="mb-1 text-[16px] font-extrabold tracking-tight text-navy-900">Hearing outcomes</h3>
          <p className="mb-5 text-[12.5px] font-bold text-mute-400">{totalOutcomes} recorded outcome{totalOutcomes === 1 ? "" : "s"}</p>
          {totalOutcomes === 0 ? (
            <p className="text-sm font-bold text-mute-400">No hearing outcomes recorded yet.</p>
          ) : (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                {hearingOutcomes.map((d, i) =>
                  d.count > 0 ? (
                    <div
                      key={d.status}
                      className="h-full transition-opacity"
                      style={{
                        width: `${(d.count / totalOutcomes) * 100}%`,
                        background: HEARING_COLOR[d.status],
                        marginLeft: i > 0 ? "2px" : 0,
                      }}
                      title={`${d.status}: ${d.count}`}
                    />
                  ) : null
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                {hearingOutcomes.map((d) => (
                  <div key={d.status} className="flex items-center gap-2 text-[12.5px] font-extrabold text-navy-700">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: HEARING_COLOR[d.status] }} />
                    {d.status} <span className="text-mute-400">({d.count})</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>

        {/* ── revenue: invoiced vs collected ── */}
        <Card className="anim-fade-up d-6 p-6 lg:col-span-2">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold tracking-tight text-navy-900">Revenue (last 6 months)</h3>
            <div className="flex items-center gap-5">
              <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-navy-700">
                <span className="h-2.5 w-2.5 rounded-full bg-azure-500" /> Invoiced
              </div>
              <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-navy-700">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--color-mint-600)" }} /> Collected
              </div>
            </div>
          </div>
          <div className="flex h-36 items-end gap-4">
            {months.map((m, i) => (
              <div key={i} className="group relative flex flex-1 items-end justify-center gap-1.5">
                <div className="relative flex-1">
                  <div
                    className="anim-bar w-full rounded-md bg-azure-500 transition-colors duration-200 group-hover:bg-azure-600"
                    style={{ height: `${8 + (invoicedByMonth[i] / maxRevenue) * 110}px`, animationDelay: `${0.1 + i * 0.05}s` }}
                  />
                </div>
                <div className="relative flex-1">
                  <div
                    className="anim-bar w-full rounded-md transition-opacity"
                    style={{
                      height: `${8 + (collectedByMonth[i] / maxRevenue) * 110}px`,
                      background: "var(--color-mint-600)",
                      animationDelay: `${0.15 + i * 0.05}s`,
                    }}
                  />
                </div>
                <span className="pointer-events-none absolute -top-11 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-900 px-2.5 py-1.5 text-[10px] font-bold text-white opacity-0 transition-all duration-200 group-hover:-translate-y-1 group-hover:opacity-100">
                  {monthLabel(m)} · invoiced {pkr(invoicedByMonth[i])} · collected {pkr(collectedByMonth[i])}
                </span>
                <div className="absolute -bottom-6 left-0 right-0 text-center text-[10.5px] font-bold text-mute-400">
                  {monthLabel(m)}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8" />
        </Card>

        {/* ── team hours this month ── */}
        <Card className="anim-fade-up d-7 p-6 lg:col-span-2">
          <h3 className="mb-1 text-[16px] font-extrabold tracking-tight text-navy-900">Team hours logged this month</h3>
          <p className="mb-5 text-[12.5px] font-bold text-mute-400">Top contributors by recorded time</p>
          {hoursByUser.length === 0 ? (
            <p className="text-sm font-bold text-mute-400">No time logged yet this month.</p>
          ) : (
            <div className="space-y-4">
              {hoursByUser.map((h) => {
                const person = h.userId ? userById.get(h.userId) : null;
                const hours = (h._sum.minutes ?? 0) / 60;
                return (
                  <div key={h.userId ?? "unknown"}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-[13.5px] font-extrabold text-navy-700">{person ? userName(person) : "—"}</span>
                      <span className="text-[13.5px] font-extrabold text-navy-900">{hours.toFixed(1)}h</span>
                    </div>
                    <div className="mt-1.5 h-[9px] overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="anim-fill h-full rounded-full bg-azure-500"
                        style={{ width: `${Math.max((hours / maxHours) * 100, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
