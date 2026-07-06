import Link from "next/link";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Card, EmptyState, PageHeader, PrimaryLink } from "@/components/ui";

export default async function ClientsPage() {
  await requireUser("client.read");
  const clients = await prisma.client.findMany({
    include: { _count: { select: { cases: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle={`${clients.length} client${clients.length === 1 ? "" : "s"}`}
        action={<PrimaryLink href="/clients/new">+ New client</PrimaryLink>}
      />
      <Card>
        {clients.length === 0 ? (
          <EmptyState>No clients yet.</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.12em] text-mute-400">
                <th className="px-6 py-4 font-extrabold">Name</th>
                <th className="px-6 py-4 font-extrabold">Type</th>
                <th className="px-6 py-4 font-extrabold">Phone</th>
                <th className="px-6 py-4 font-extrabold">Email</th>
                <th className="px-6 py-4 font-extrabold">Cases</th>
              </tr>
            </thead>
            <tbody className="stagger-list divide-y divide-slate-50">
              {clients.map((cl) => (
                <tr key={cl.id} className="group transition-colors duration-200 hover:bg-slate-50/80">
                  <td className="px-6 py-4">
                    <Link href={`/clients/${cl.id}`} className="font-extrabold text-navy-900 transition-colors duration-200 group-hover:text-azure-600">
                      {cl.name}
                    </Link>
                  </td>
                  <td className="px-6 py-4 font-bold text-mute-500">{cl.type}</td>
                  <td className="px-6 py-4 font-bold text-navy-700">{cl.phone ?? "—"}</td>
                  <td className="px-6 py-4 font-bold text-mute-500">{cl.email ?? "—"}</td>
                  <td className="px-6 py-4 font-extrabold text-navy-900">{cl._count.cases}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
