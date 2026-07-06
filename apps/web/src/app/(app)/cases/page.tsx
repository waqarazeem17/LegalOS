import Link from "next/link";
import { prisma, type CaseStatus } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Badge, Card, EmptyState, PageHeader, PrimaryLink, inputCls } from "@/components/ui";
import { fmtDate } from "@/lib/format";

const STATUSES: CaseStatus[] = ["ACTIVE", "ON_HOLD", "DECIDED", "CLOSED", "APPEAL"];

export default async function CasesPage(props: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requireUser("case.read");
  const { q, status } = await props.searchParams;

  const cases = await prisma.case.findMany({
    where: {
      ...(status && STATUSES.includes(status as CaseStatus)
        ? { status: status as CaseStatus }
        : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { caseNumber: { contains: q, mode: "insensitive" } },
              { courtCaseNumber: { contains: q, mode: "insensitive" } },
              { opposingParty: { contains: q, mode: "insensitive" } },
              { client: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: {
      client: true,
      assignments: { include: { user: true }, where: { lead: true } },
      hearings: {
        where: { date: { gte: new Date() }, status: "SCHEDULED" },
        orderBy: { date: "asc" },
        take: 1,
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title="Cases"
        subtitle={`${cases.length} case${cases.length === 1 ? "" : "s"}`}
        action={<PrimaryLink href="/cases/new">+ New case</PrimaryLink>}
      />

      <form className="anim-fade-up d-2 mb-5 flex gap-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by title, number, client, opposing party…"
          className={`${inputCls} max-w-md`}
        />
        <select name="status" defaultValue={status ?? ""} className={`${inputCls} w-40`}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <button className="rounded-2xl border-2 border-slate-100 bg-white px-5 py-2 text-sm font-extrabold text-navy-700 transition-all duration-200 hover:border-azure-200 hover:text-azure-600 active:scale-[0.98]">
          Search
        </button>
      </form>

      <Card>
        {cases.length === 0 ? (
          <EmptyState>No cases found.</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.12em] text-mute-400">
                <th className="px-6 py-4 font-extrabold">Case</th>
                <th className="px-6 py-4 font-extrabold">Client</th>
                <th className="px-6 py-4 font-extrabold">Court</th>
                <th className="px-6 py-4 font-extrabold">Lead</th>
                <th className="px-6 py-4 font-extrabold">Next hearing</th>
                <th className="px-6 py-4 font-extrabold">Status</th>
              </tr>
            </thead>
            <tbody className="stagger-list divide-y divide-slate-50">
              {cases.map((c) => (
                <tr key={c.id} className="group transition-colors duration-200 hover:bg-slate-50/80">
                  <td className="px-6 py-4">
                    <Link href={`/cases/${c.id}`} className="font-extrabold text-navy-900 transition-colors duration-200 group-hover:text-azure-600">
                      {c.title}
                    </Link>
                    <div className="mt-0.5 text-xs font-bold text-mute-400">
                      {c.caseNumber}
                      {c.courtCaseNumber && ` · ${c.courtCaseNumber}`}
                    </div>
                  </td>
                  <td className="px-6 py-4 font-bold text-navy-700">{c.client.name}</td>
                  <td className="px-6 py-4 font-bold text-mute-500">{c.court ?? "—"}</td>
                  <td className="px-6 py-4 font-bold text-mute-500">
                    {c.assignments[0]?.user.name ?? "—"}
                  </td>
                  <td className="px-6 py-4 font-bold text-navy-700">
                    {c.hearings[0] ? fmtDate(c.hearings[0].date) : "—"}
                  </td>
                  <td className="px-6 py-4">
                    <Badge value={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
