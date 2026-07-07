import Link from "next/link";
import { prisma } from "@legalos/db";
import { requireUser, roleHas } from "@/lib/rbac";
import { createInvoice, generateInvoiceFromTime, recordPayment, voidInvoice } from "@/lib/billing-actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDate } from "@/lib/format";

function pkr(n: number | string): string {
  return `Rs ${Number(n).toLocaleString("en-PK")}`;
}

export default async function BillingPage() {
  const user = await requireUser("billing.read");
  const canWrite = roleHas(user.role, "billing.write");

  const [invoices, clients, cases, unbilledByCase] = await Promise.all([
    prisma.invoice.findMany({
      include: { client: true, case: true, payments: true, lines: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    canWrite ? prisma.client.findMany({ orderBy: { name: "asc" } }) : Promise.resolve([]),
    canWrite ? prisma.case.findMany({ where: { status: "ACTIVE" }, orderBy: { caseNumber: "asc" } }) : Promise.resolve([]),
    canWrite
      ? prisma.timeEntry.findMany({
          where: { billable: true, invoiceLineId: null, rate: { not: null } },
          include: { case: true },
        })
      : Promise.resolve([]),
  ]);

  const unbilledTotals = new Map<string, { caseNumber: string; title: string; hours: number; amount: number }>();
  for (const e of unbilledByCase) {
    const hours = e.minutes / 60;
    const amount = hours * Number(e.rate);
    const existing = unbilledTotals.get(e.caseId);
    if (existing) {
      existing.hours += hours;
      existing.amount += amount;
    } else {
      unbilledTotals.set(e.caseId, { caseNumber: e.case.caseNumber, title: e.case.title, hours, amount });
    }
  }

  const outstanding = invoices
    .filter((i) => !["PAID", "VOID"].includes(i.status))
    .reduce((s, i) => s + Number(i.total) - i.payments.reduce((p, x) => p + Number(x.amount), 0), 0);
  const collected = invoices.flatMap((i) => i.payments).reduce((s, p) => s + Number(p.amount), 0);

  return (
    <>
      <PageHeader
        title="Billing"
        subtitle={`${pkr(outstanding)} outstanding · ${pkr(collected)} collected`}
        action={
          canWrite ? undefined : (
            <span className="text-[13px] font-bold text-mute-400">Read-only view</span>
          )
        }
      />

      {canWrite && (
        <Card className="anim-fade-up d-2 mb-8 p-6">
          <h3 className="mb-4 text-[17px] font-extrabold tracking-tight text-navy-900">New invoice</h3>
          <form action={createInvoice} className="grid grid-cols-2 items-end gap-4 lg:grid-cols-5">
            <Field label="Client *">
              <select name="clientId" required className={inputCls}>
                <option value="">Select client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Case">
              <select name="caseId" className={inputCls} defaultValue="">
                <option value="">—</option>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>{c.caseNumber}</option>
                ))}
              </select>
            </Field>
            <Field label="Description *">
              <input name="description" required placeholder="Professional fees…" className={inputCls} />
            </Field>
            <Field label="Amount (PKR) *">
              <input name="amount" type="number" min="1" step="0.01" required className={inputCls} />
            </Field>
            <div className="flex items-end gap-2">
              <Field label="Due date">
                <input name="dueAt" type="date" className={inputCls} />
              </Field>
              <SubmitButton>Create</SubmitButton>
            </div>
          </form>
        </Card>
      )}

      {canWrite && unbilledTotals.size > 0 && (
        <Card className="anim-fade-up d-3 mb-8 p-6">
          <h3 className="mb-1 text-[17px] font-extrabold tracking-tight text-navy-900">Generate invoice from tracked time</h3>
          <p className="mb-4 text-[13px] font-bold text-mute-400">Unbilled, rated billable hours by case.</p>
          <ul className="divide-y divide-slate-50">
            {[...unbilledTotals.entries()].map(([caseId, t]) => (
              <li key={caseId} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <div className="font-extrabold text-navy-900">{t.caseNumber}</div>
                  <div className="truncate text-xs font-bold text-mute-400">{t.title}</div>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <div className="text-right text-sm">
                    <div className="font-extrabold text-navy-900">{pkr(t.amount)}</div>
                    <div className="text-[11px] font-bold text-mute-400">{t.hours.toFixed(1)}h unbilled</div>
                  </div>
                  <form action={generateInvoiceFromTime}>
                    <input type="hidden" name="caseId" value={caseId} />
                    <button className="rounded-xl border-2 border-azure-200 px-3 py-1.5 text-xs font-extrabold text-azure-600 transition-all hover:bg-azure-50 active:scale-95">
                      Generate invoice
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        {invoices.length === 0 ? (
          <EmptyState>No invoices yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {invoices.map((inv) => {
              const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
              const balance = Number(inv.total) - paid;
              return (
                <li key={inv.id} className="px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-extrabold text-navy-900">
                        {inv.number}
                        <span className="ml-2 font-bold text-mute-500">{inv.client.name}</span>
                      </div>
                      <div className="text-xs font-bold text-mute-400">
                        {inv.case && (
                          <>
                            <Link href={`/cases/${inv.caseId}`} className="text-azure-600 hover:text-azure-700">
                              {inv.case.caseNumber}
                            </Link>
                            {" · "}
                          </>
                        )}
                        issued {fmtDate(inv.issuedAt)} {inv.dueAt && `· due ${fmtDate(inv.dueAt)}`}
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
                  </div>

                  {inv.lines.length > 1 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-extrabold text-mute-400 transition-colors hover:text-navy-700">
                        {inv.lines.length} line items
                      </summary>
                      <ul className="mt-2 space-y-1 rounded-2xl bg-slate-50 p-3">
                        {inv.lines.map((l) => (
                          <li key={l.id} className="flex items-center justify-between text-xs font-bold text-mute-500">
                            <span>{l.description}</span>
                            <span className="text-navy-700">{pkr(Number(l.amount))}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {canWrite && !["PAID", "VOID"].includes(inv.status) && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-extrabold text-azure-600 transition-colors hover:text-azure-700">
                        Record payment
                      </summary>
                      <div className="mt-3 flex items-end gap-3 rounded-2xl bg-slate-50 p-4">
                        <form action={recordPayment} className="flex flex-1 items-end gap-3">
                          <input type="hidden" name="invoiceId" value={inv.id} />
                          <Field label="Amount *">
                            <input name="amount" type="number" min="1" step="0.01" defaultValue={balance} required className={inputCls} />
                          </Field>
                          <Field label="Method">
                            <select name="method" className={inputCls} defaultValue="Bank transfer">
                              {["Bank transfer", "Cash", "Cheque", "Other"].map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                          </Field>
                          <Field label="Reference">
                            <input name="reference" className={inputCls} />
                          </Field>
                          <SubmitButton>Save</SubmitButton>
                        </form>
                        <form action={voidInvoice}>
                          <input type="hidden" name="id" value={inv.id} />
                          <button className="rounded-xl border-2 border-red-100 px-3 py-2 text-xs font-extrabold text-red-500 transition-all hover:bg-red-50">
                            Void
                          </button>
                        </form>
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
