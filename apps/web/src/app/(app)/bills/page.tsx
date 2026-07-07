import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";

function pkr(n: number | string): string {
  return `Rs ${Number(n).toLocaleString("en-PK")}`;
}

// Client portal: own invoices only.
export default async function BillsPage() {
  const user = await requireUser("billing.read");

  const invoices = await prisma.invoice.findMany({
    where:
      user.role === "CLIENT"
        ? { clientId: user.clientId ?? "__none__", status: { not: "DRAFT" } }
        : {},
    include: { case: true, payments: true },
    orderBy: { createdAt: "desc" },
  });

  const outstanding = invoices
    .filter((i) => !["PAID", "VOID"].includes(i.status))
    .reduce((s, i) => s + Number(i.total) - i.payments.reduce((p, x) => p + Number(x.amount), 0), 0);

  return (
    <>
      <PageHeader
        title="Bills"
        subtitle={outstanding > 0 ? `${pkr(outstanding)} outstanding` : "All settled — thank you!"}
      />

      <Card>
        {invoices.length === 0 ? (
          <EmptyState>No bills yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {invoices.map((inv) => {
              const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
              const balance = Number(inv.total) - paid;
              return (
                <li key={inv.id} className="flex items-center justify-between gap-4 px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                  <div className="min-w-0">
                    <div className="font-extrabold text-navy-900">{inv.number}</div>
                    <div className="text-xs font-bold text-mute-400">
                      {inv.case && `${inv.case.title} · `}
                      issued {fmtDate(inv.issuedAt)}
                      {inv.dueAt && ` · due ${fmtDate(inv.dueAt)}`}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="font-extrabold text-navy-900">{pkr(Number(inv.total))}</div>
                      {balance > 0 && inv.status !== "VOID" && (
                        <div className="text-[11px] font-bold text-amber-600">{pkr(balance)} due</div>
                      )}
                    </div>
                    <Badge value={inv.status} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
