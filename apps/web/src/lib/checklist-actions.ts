"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireCaseAccess, requireUser } from "@/lib/rbac";

export async function addChecklistItem(formData: FormData) {
  const user = await requireUser("checklist.write");
  const caseId = z.string().min(1).parse(formData.get("caseId"));
  const title = z.string().min(2).parse(formData.get("title"));
  await requireCaseAccess(user, caseId);

  await prisma.checklistItem.create({
    data: { caseId, title: title.trim(), createdById: user.id },
  });
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/checklists");
}

export async function toggleChecklistItem(formData: FormData) {
  const user = await requireUser("checklist.write");
  const id = z.string().min(1).parse(formData.get("id"));

  const item = await prisma.checklistItem.findUnique({ where: { id } });
  if (!item) throw new Error("Not found.");
  await requireCaseAccess(user, item.caseId);

  await prisma.checklistItem.update({ where: { id }, data: { done: !item.done } });
  revalidatePath(`/cases/${item.caseId}`);
  revalidatePath("/checklists");
}
