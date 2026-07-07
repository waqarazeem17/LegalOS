import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Badge, Card, EmptyState, PageHeader, inputCls } from "@/components/ui";
import { fmtDate } from "@/lib/format";

// Receptionist "Basic Case Lookup": case number, title, status, next hearing.
// No notes, no documents, no internal details. (Spec rule)
export default async function LookupPage(props: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireUser("case.read");
  const { q } = await props.searchParams;

  const cases = q
    ? await prisma.case.findMany({
        where: {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { caseNumber: { contains: q, mode: "insensitive" } },
            { courtCaseNumber: { contains: q, mode: "insensitive" } },
            { client: { name: { contains: q, mode: "insensitive" } } },
          ],
        },
        select: {
          id: true,
          caseNumber: true,
          courtCaseNumber: true,
          title: true,
          status: true,
          court: true,
          client: { select: { name: true } },
          hearings: {
            where: { date: { gte: new Date() }, status: "SCHEDULED" },
            orderBy: { date: "asc" },
            take: 1,
            select: { date: true, court: true },
          },
        },
        take: 25,
      })
    : [];

  return (
    <>
      <PageHeader
        title="Case Lookup"
        subtitle="Quick status check for callers and visitors — basic details only."
      />

      <form className="anim-fade-up d-2 mb-6 flex max-w-xl gap-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="Case number, title or client name…"
          className={inputCls}
          autoFocus
        />
        <button className="rounded-2xl bg-azure-500 px-5 py-2 text-sm font-extrabold text-white shadow-[0_10px_24px_-10px_var(--color-azure-500)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-azure-600 active:translate-y-0 active:scale-[0.98]">
          Search
        </button>
      </form>

      <Card>
        {!q ? (
          <EmptyState>Type a case number, title or client name to search.</EmptyState>
        ) : cases.length === 0 ? (
          <EmptyState>No cases match “{q}”.</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.12em] text-mute-400">
                <th className="px-6 py-4 font-extrabold">Case</th>
                <th className="px-6 py-4 font-extrabold">Client</th>
                <th className="px-6 py-4 font-extrabold">Court</th>
                <th className="px-6 py-4 font-extrabold">Next hearing</th>
                <th className="px-6 py-4 font-extrabold">Status</th>
              </tr>
            </thead>
            <tbody className="stagger-list divide-y divide-slate-50">
              {cases.map((c) => (
                <tr key={c.id} className="transition-colors duration-200 hover:bg-slate-50/80">
                  <td className="px-6 py-4">
                    <div className="font-extrabold text-navy-900">{c.title}</div>
                    <div className="text-xs font-bold text-mute-400">
                      {c.caseNumber}
                      {c.courtCaseNumber && ` · ${c.courtCaseNumber}`}
                    </div>
                  </td>
                  <td className="px-6 py-4 font-bold text-navy-700">{c.client.name}</td>
                  <td className="px-6 py-4 font-bold text-mute-500">{c.court ?? "—"}</td>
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
