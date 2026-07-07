import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

const PAGE_SIZE = 50;

export default async function AuditPage(props: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireUser("audit.read");
  const { page: pageParam } = await props.searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      include: { user: true },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.auditLog.count(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Audit Logs"
        subtitle={`${total.toLocaleString()} recorded action${total === 1 ? "" : "s"} — page ${page} of ${pages}`}
      />

      <Card>
        {logs.length === 0 ? (
          <EmptyState>No audit entries yet.</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.12em] text-mute-400">
                <th className="px-6 py-4 font-extrabold">When</th>
                <th className="px-6 py-4 font-extrabold">User</th>
                <th className="px-6 py-4 font-extrabold">Action</th>
                <th className="px-6 py-4 font-extrabold">Entity</th>
              </tr>
            </thead>
            <tbody className="stagger-list divide-y divide-slate-50">
              {logs.map((l) => (
                <tr key={l.id} className="transition-colors duration-200 hover:bg-slate-50/80">
                  <td className="px-6 py-3 font-bold text-mute-500">{fmtDateTime(l.createdAt)}</td>
                  <td className="px-6 py-3 font-extrabold text-navy-900">
                    {l.user ? `${l.user.firstName} ${l.user.lastName}` : "—"}
                  </td>
                  <td className="px-6 py-3">
                    <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-navy-700">
                      {l.action}
                    </span>
                  </td>
                  <td className="px-6 py-3 font-bold text-mute-500">
                    {l.entityType ?? "—"}
                    {l.entityId && <span className="ml-1 font-mono text-[11px] text-mute-300">{l.entityId.slice(0, 10)}…</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4">
            {page > 1 ? (
              <a href={`/audit?page=${page - 1}`} className="text-sm font-extrabold text-azure-600 hover:text-azure-700">← Newer</a>
            ) : <span />}
            {page < pages ? (
              <a href={`/audit?page=${page + 1}`} className="text-sm font-extrabold text-azure-600 hover:text-azure-700">Older →</a>
            ) : <span />}
          </div>
        )}
      </Card>
    </>
  );
}
