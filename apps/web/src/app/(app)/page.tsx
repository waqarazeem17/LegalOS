import Link from "next/link";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { EmptyState, Tile } from "@/components/ui";
import { TYPE_TILE } from "@/lib/case-style";
import { fmtDate, fmtTime, relativeDays } from "@/lib/format";

function startOfDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function DashboardPage() {
  const user = await requireUser("case.read");

  const rangeEnd = startOfDay(28);
  const [hearings, deadlines, team, byType, activeCases] = await Promise.all([
    prisma.hearing.findMany({
      where: { status: "SCHEDULED", date: { gte: startOfDay(0), lt: rangeEnd } },
      include: { case: { include: { client: true } }, assignedTo: true },
      orderBy: { date: "asc" },
    }),
    prisma.deadline.findMany({
      where: { status: "PENDING", dueAt: { lt: startOfDay(10) } },
      include: { case: true },
      orderBy: { dueAt: "asc" },
      take: 6,
    }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 5 }),
    prisma.case.groupBy({
      by: ["type"],
      where: { status: "ACTIVE" },
      _count: { _all: true },
    }),
    prisma.case.count({ where: { status: "ACTIVE" } }),
  ]);

  // ── bar chart: hearings per day, next 28 days ──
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

  return (
    <div className="grid gap-10 xl:grid-cols-[1.7fr_1fr]">
      {/* ══ main column ══ */}
      <div>
        {/* header row */}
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
                title={m.name}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-extrabold text-white ring-[3px] ring-white transition-transform duration-200 hover:-translate-y-1 ${tileColors[i % tileColors.length]} ${i > 0 ? "-ml-2.5" : ""}`}
              >
                {m.name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
              </span>
            ))}
            <Link
              href="/cases/new"
              title="New case"
              className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-mute-300 bg-white text-lg font-bold text-mute-400 transition-all duration-200 hover:rotate-90 hover:border-azure-500 hover:text-azure-500"
            >
              +
            </Link>
          </div>
        </div>

        {/* bar chart */}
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

        {/* today */}
        <div className="mt-10 flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="anim-fade-up d-3 text-[22px] font-extrabold tracking-tight text-navy-900">Today</h2>
          <Link href="/calendar" className="anim-fade-up d-3 text-[13px] font-extrabold text-mute-300 transition-colors hover:text-azure-500">
            •••
          </Link>
        </div>
        {todayHearings.length === 0 ? (
          <EmptyState>No hearings today — a good day for drafting.</EmptyState>
        ) : (
          <ul className="stagger-list mt-2 divide-y divide-slate-50">
            {todayHearings.map((h) => {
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
                      <div className="text-[12px] font-bold text-mute-400">{h.assignedTo?.name?.split(" ")[0] ?? "—"}</div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {/* tomorrow */}
        <div className="mt-8 border-b border-slate-100 pb-3">
          <h2 className="anim-fade-up d-4 text-[22px] font-extrabold tracking-tight text-navy-900">Tomorrow</h2>
        </div>
        {tomorrowHearings.length === 0 ? (
          <EmptyState>Nothing scheduled tomorrow.</EmptyState>
        ) : (
          <ul className="stagger-list mt-2 divide-y divide-slate-50">
            {tomorrowHearings.map((h) => {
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
                    <div className="shrink-0 text-[15px] font-extrabold text-navy-900">{fmtTime(h.date)}</div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ══ right rail ══ */}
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
