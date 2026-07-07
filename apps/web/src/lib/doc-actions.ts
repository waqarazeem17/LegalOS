"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, CaseEventType } from "@legalos/db";
import { requireCaseAccess, requireUser } from "@/lib/rbac";
import { putObject } from "@/lib/storage";

const MAX_SIZE = 25 * 1024 * 1024; // 25 MB

const DOC_TYPES = [
  "PETITION", "EVIDENCE", "ORDER", "AFFIDAVIT", "CONTRACT", "NOTICE", "CORRESPONDENCE", "OTHER",
] as const;

const metaSchema = z.object({
  caseId: z.string().min(1),
  type: z.enum(DOC_TYPES).default("OTHER"),
  visibility: z.enum(["INTERNAL", "CLIENT_SHARED"]).default("INTERNAL"),
});

export async function uploadDocument(formData: FormData) {
  const user = await requireUser("document.write");
  const meta = metaSchema.parse({
    caseId: formData.get("caseId"),
    type: formData.get("type") ?? "OTHER",
    visibility: formData.get("visibility") ?? "INTERNAL",
  });
  await requireCaseAccess(user, meta.caseId);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("No file provided.");
  if (file.size > MAX_SIZE) throw new Error("File exceeds the 25 MB limit.");

  const safeName = file.name.replace(/[^\w.\-() ]+/g, "_");
  const key = `cases/${meta.caseId}/${Date.now()}-${safeName}`;
  await putObject(key, Buffer.from(await file.arrayBuffer()), file.type || "application/octet-stream");

  const doc = await prisma.document.create({
    data: {
      title: safeName,
      fileKey: key,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      type: meta.type,
      visibility: meta.visibility,
      caseId: meta.caseId,
      uploadedById: user.id,
    },
  });

  await prisma.caseEvent.create({
    data: {
      caseId: meta.caseId,
      type: CaseEventType.DOCUMENT_ADDED,
      title: `Document added — ${safeName}`,
      createdById: user.id,
    },
  });
  await prisma.auditLog.create({
    data: { userId: user.id, action: "document.upload", entityType: "Document", entityId: doc.id },
  });

  revalidatePath(`/cases/${meta.caseId}`);
  revalidatePath("/documents");
}
