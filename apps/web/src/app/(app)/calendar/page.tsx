import Link from "next/link";
import { prisma } from "@legalos/db";
import { caseAccessWhere, requireUser } from "@/lib/rbac";
import { EmptyState, PageHeader, Tile } from "@/components/ui";
import { TYPE_TILE } from "@/lib/case-style";
import { fmtDate, fmtTime } from "@/lib/format";

function startOfDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function CalendarPage() {
  const user = await requireUser("case.read");

  const hearings = await prisma.hearing.findMany({
    where: {
      date: { gte: startOfDay(0), lt: startOfDay(31) },
      status: "SCHEDULED",
      case: caseAccessWhere(user),
    },
    include: { case: { include: { client: true } }, assignedTo: true },
    orderBy: { date: "asc" },
  });

  const groups = [
    { title: "Today", items: hearings.filter((h) => h.date >= startOfDay(0) && h.date < startOfDay(1)) },
    { title: "Tomorrow", items: hearings.filter((h) => h.date >= startOfDay(1) && h.date < startOfDay(2)) },
    { title: "This week", items: hearings.filter((h) => h.date >= startOfDay(2) && h.date < startOfDay(7)) },
    { title: "Next 30 days", items: hearings.filter((h) => h.date >= startOfDay(7)) },
  ];

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle={`${hearings.length} scheduled hearing${hearings.length === 1 ? "" : "s"} in the next 30 days`}
      />

      <div className="max-w-3xl space-y-10">
        {groups.map((g, gi) => (
          <section key={g.title}>
            <div className={`anim-fade-up d-${gi + 2} flex items-baseline justify-between border-b border-slate-100 pb-3`}>
              <h2 className="text-[22px] font-extrabold tracking-tight text-navy-900">{g.title}</h2>
              <span className="text-[13px] font-extrabold text-mute-300">
                {g.items.length} hearing{g.items.length === 1 ? "" : "s"}
              </span>
            </div>
            {g.items.length === 0 ? (
              <EmptyState>Nothing scheduled.</EmptyState>
            ) : (
              <ul className="stagger-list mt-2 divide-y divide-slate-50">
                {g.items.map((h) => {
                  const t = TYPE_TILE[h.case.type] ?? TYPE_TILE.OTHER;
                  return (
                    <li key={h.id}>
                      <Link
                        href={`/cases/${h.caseId}`}
                        className="group flex items-center gap-4 rounded-2xl px-2 py-4 transition-colors duration-200 hover:bg-slate-50"
                      >
                        <Tile color={t.color}>{t.icon}</Tile>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[16px] font-extrabold text-navy-900">
                            {h.case.title}
                          </div>
                          <div className="mt-0.5 truncate text-[13px] font-bold text-mute-400">
                            {h.case.caseNumber} &nbsp;•&nbsp; {h.case.client.name}
                            {h.purpose && <> &nbsp;•&nbsp; {h.purpose}</>}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[15px] font-extrabold text-navy-900">{fmtDate(h.date)}</div>
                          <div className="text-[12.5px] font-bold text-mute-400">
                            {fmtTime(h.date)} · {h.assignedTo?.firstName ?? "Unassigned"}
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
