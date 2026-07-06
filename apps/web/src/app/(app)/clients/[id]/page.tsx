import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export default async function ClientDetailPage(props: { params: Promise<{ id: string }> }) {
  await requireUser("client.read");
  const { id } = await props.params;

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      cases: {
        include: {
          hearings: {
            where: { date: { gte: new Date() }, status: "SCHEDULED" },
            orderBy: { date: "asc" },
            take: 1,
          },
        },
        orderBy: { updatedAt: "desc" },
      },
    },
  });
  if (!client) notFound();

  return (
    <>
      <PageHeader title={client.name} subtitle={client.type} />

      <Card className="mb-6 grid grid-cols-2 gap-x-8 gap-y-3 p-5 text-sm lg:grid-cols-4">
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">CNIC / Reg.</div>
          <div className="font-bold text-navy-700">{client.cnic ?? "—"}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Phone</div>
          <div className="font-bold text-navy-700">{client.phone ?? "—"}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">WhatsApp</div>
          <div className="font-bold text-navy-700">{client.whatsapp ?? "—"}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Email</div>
          <div className="font-bold text-navy-700">{client.email ?? "—"}</div>
        </div>
        {client.address && (
          <div className="col-span-full">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-mute-400">Address</div>
            <div className="text-slate-600">{client.address}</div>
          </div>
        )}
      </Card>

      <Card>
        <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
          Cases ({client.cases.length})
        </div>
        {client.cases.length === 0 ? (
          <EmptyState>No cases for this client.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {client.cases.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <Link href={`/cases/${c.id}`} className="font-extrabold text-azure-600 transition-colors duration-200 hover:text-azure-700">
                    {c.title}
                  </Link>
                  <div className="text-xs text-slate-400">
                    {c.caseNumber} · {c.court ?? "—"}
                    {c.hearings[0] && ` · next hearing ${fmtDate(c.hearings[0].date)}`}
                  </div>
                </div>
                <Badge value={c.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
