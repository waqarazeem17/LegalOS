"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireCaseAccess, requireUser } from "@/lib/rbac";

const timeEntrySchema = z.object({
  caseId: z.string().min(1),
  activity: z.string().min(2),
  minutes: z.coerce.number().int().positive().max(1440),
  billable: z.coerce.boolean().default(true),
  rate: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? Number(v) : null)),
  notes: z.string().optional(),
  date: z.string().optional(),
});

export async function logTime(formData: FormData) {
  const user = await requireUser("time.write");
  const raw = Object.fromEntries(formData);
  const data = timeEntrySchema.parse({ ...raw, billable: raw.billable === "on" || raw.billable === "true" });
  await requireCaseAccess(user, data.caseId);

  await prisma.timeEntry.create({
    data: {
      userId: user.id,
      caseId: data.caseId,
      activity: data.activity.trim(),
      minutes: data.minutes,
      billable: data.billable,
      rate: data.rate ?? null,
      notes: data.notes?.trim() || null,
      date: data.date ? new Date(data.date) : new Date(),
    },
  });

  revalidatePath(`/cases/${data.caseId}`);
  revalidatePath("/time");
}

export async function deleteTimeEntry(formData: FormData) {
  const user = await requireUser("time.write");
  const id = z.string().min(1).parse(formData.get("id"));

  const entry = await prisma.timeEntry.findUnique({ where: { id } });
  if (!entry) return;
  if (entry.userId !== user.id) throw new Error("FORBIDDEN"); // only the logger can delete their own entry
  if (entry.invoiceLineId) throw new Error("Already invoiced — cannot delete.");

  await prisma.timeEntry.delete({ where: { id } });
  revalidatePath(`/cases/${entry.caseId}`);
  revalidatePath("/time");
}
