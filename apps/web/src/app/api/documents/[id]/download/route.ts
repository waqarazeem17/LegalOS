import { NextResponse } from "next/server";
import { prisma } from "@legalos/db";
import {
  caseAccessWhere,
  documentVisibilityWhere,
  requireUser,
  roleHas,
} from "@/lib/rbac";
import { presignDownload } from "@/lib/storage";

// Access-checked download: verifies role + case scope + visibility, audits,
// then redirects to a short-lived presigned URL.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  let user;
  try {
    user = await requireUser("document.read");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  // Finance & receptionist hold no document.read — the guard above rejects them.
  if (!roleHas(user.role, "document.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const doc = await prisma.document.findFirst({
    where: {
      id,
      ...documentVisibilityWhere(user),
      OR: [{ caseId: null }, { case: caseAccessWhere(user) }],
    },
  });
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.auditLog.create({
    data: { userId: user.id, action: "document.download", entityType: "Document", entityId: doc.id },
  });

  return NextResponse.redirect(await presignDownload(doc.fileKey, doc.title));
}
