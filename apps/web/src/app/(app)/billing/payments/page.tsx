import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Card, EmptyState, PageHeader, Tile } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

function pkr(n: number | string): string {
  return `Rs ${Number(n).toLocaleString("en-PK")}`;
}

export default async function PaymentsPage() {
  await requireUser("billing.read");

  const payments = await prisma.payment.findMany({
    include: { invoice: { include: { client: true } }, receivedBy: true },
    orderBy: { receivedAt: "desc" },
    take: 100,
  });

  const total = payments.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <>
      <PageHeader
        title="Payments"
        subtitle={`${payments.length} payment${payments.length === 1 ? "" : "s"} · ${pkr(total)} received`}
      />

      <Card>
        {payments.length === 0 ? (
          <EmptyState>No payments recorded yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {payments.map((p) => (
              <li key={p.id} className="group flex items-center gap-4 px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                <Tile color="teal">💰</Tile>
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-navy-900">
                    {pkr(Number(p.amount))}
                    <span className="ml-2 font-bold text-mute-500">{p.invoice.client.name}</span>
                  </div>
                  <div className="text-xs font-bold text-mute-400">
                    {p.invoice.number} · {p.method ?? "—"}
                    {p.reference && ` · ref ${p.reference}`} · {fmtDateTime(p.receivedAt)}
                    {p.receivedBy && ` · received by ${p.receivedBy.firstName} ${p.receivedBy.lastName}`}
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
