"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";

async function audit(userId: string, action: string, entityType: string, entityId: string) {
  await prisma.auditLog.create({ data: { userId, action, entityType, entityId } });
}

const invoiceSchema = z.object({
  clientId: z.string().min(1),
  caseId: z.string().optional(),
  description: z.string().min(2),
  amount: z.coerce.number().positive(),
  dueAt: z.string().optional(),
});

export async function createInvoice(formData: FormData) {
  const user = await requireUser("billing.write");
  const data = invoiceSchema.parse(Object.fromEntries(formData));

  const year = new Date().getFullYear();
  const count = await prisma.invoice.count({
    where: { number: { startsWith: `INV-${year}-` } },
  });
  const number = `INV-${year}-${String(count + 1).padStart(4, "0")}`;

  const invoice = await prisma.invoice.create({
    data: {
      number,
      clientId: data.clientId,
      caseId: data.caseId || null,
      status: "SENT",
      issuedAt: new Date(),
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      total: data.amount,
      createdById: user.id,
      lines: {
        create: [{ description: data.description, quantity: 1, unitPrice: data.amount, amount: data.amount }],
      },
    },
  });
  await audit(user.id, "invoice.create", "Invoice", invoice.id);
  revalidatePath("/billing");
  revalidatePath("/bills");
}

const paymentSchema = z.object({
  invoiceId: z.string().min(1),
  amount: z.coerce.number().positive(),
  method: z.string().optional(),
  reference: z.string().optional(),
});

export async function recordPayment(formData: FormData) {
  const user = await requireUser("billing.write");
  const data = paymentSchema.parse(Object.fromEntries(formData));

  const invoice = await prisma.invoice.findUnique({
    where: { id: data.invoiceId },
    include: { payments: true },
  });
  if (!invoice) throw new Error("Invoice not found.");

  const payment = await prisma.payment.create({
    data: {
      invoiceId: data.invoiceId,
      amount: data.amount,
      method: data.method || null,
      reference: data.reference || null,
      receivedById: user.id,
    },
  });

  const paid = invoice.payments.reduce((s, p) => s + Number(p.amount), 0) + data.amount;
  await prisma.invoice.update({
    where: { id: data.invoiceId },
    data: { status: paid >= Number(invoice.total) ? "PAID" : "PARTIALLY_PAID" },
  });

  await audit(user.id, "payment.record", "Payment", payment.id);
  revalidatePath("/billing");
  revalidatePath("/billing/payments");
  revalidatePath("/bills");
}

// Rolls up unbilled billable time entries for a case into a new multi-line
// invoice, then marks those entries as billed (invoiceLineId set).
export async function generateInvoiceFromTime(formData: FormData) {
  const user = await requireUser("billing.write");
  const caseId = z.string().min(1).parse(formData.get("caseId"));

  const caseRecord = await prisma.case.findUnique({
    where: { id: caseId },
    select: { clientId: true, caseNumber: true },
  });
  if (!caseRecord) throw new Error("Case not found.");

  const entries = await prisma.timeEntry.findMany({
    where: { caseId, billable: true, invoiceLineId: null, rate: { not: null } },
    include: { user: true },
    orderBy: { date: "asc" },
  });
  if (entries.length === 0) {
    throw new Error("No unbilled, rated time entries found for this case.");
  }

  const year = new Date().getFullYear();
  const count = await prisma.invoice.count({ where: { number: { startsWith: `INV-${year}-` } } });
  const number = `INV-${year}-${String(count + 1).padStart(4, "0")}`;

  const lineForEntry = entries.map((e) => {
    const hours = e.minutes / 60;
    const amount = Math.round(hours * Number(e.rate) * 100) / 100;
    return {
      description: `${e.activity} — ${e.user.firstName} ${e.user.lastName} (${hours.toFixed(2)}h)`,
      quantity: Math.round(hours * 100) / 100,
      unitPrice: Number(e.rate),
      amount,
    };
  });
  const total = lineForEntry.reduce((s, l) => s + l.amount, 0);

  const invoice = await prisma.invoice.create({
    data: {
      number,
      clientId: caseRecord.clientId,
      caseId,
      status: "SENT",
      issuedAt: new Date(),
      total,
      createdById: user.id,
    },
  });

  // Create each line and link its source time entry directly by id — no
  // reliance on array-insertion order for the entry-to-line correlation.
  for (let i = 0; i < entries.length; i++) {
    const line = await prisma.invoiceLine.create({
      data: { invoiceId: invoice.id, ...lineForEntry[i] },
    });
    await prisma.timeEntry.update({ where: { id: entries[i].id }, data: { invoiceLineId: line.id } });
  }

  await audit(user.id, "invoice.generate_from_time", "Invoice", invoice.id);
  revalidatePath("/billing");
  revalidatePath("/bills");
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/time");
}

export async function voidInvoice(formData: FormData) {
  const user = await requireUser("billing.write");
  const id = z.string().min(1).parse(formData.get("id"));
  await prisma.invoice.update({ where: { id }, data: { status: "VOID" } });
  await audit(user.id, "invoice.void", "Invoice", id);
  revalidatePath("/billing");
}
