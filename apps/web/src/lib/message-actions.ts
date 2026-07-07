"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireUser, type SessionUser } from "@/lib/rbac";

// Who a user may message, per spec:
// - CLIENT ↔ staff working on their cases (plus admins)
// - staff ↔ other staff with messaging, and client-users on cases they can reach
export async function allowedRecipients(user: SessionUser): Promise<string[]> {
  if (user.role === "CLIENT") {
    const assignments = await prisma.caseAssignment.findMany({
      where: { case: { clientId: user.clientId ?? "__none__" } },
      select: { userId: true },
    });
    const partners = await prisma.case.findMany({
      where: { clientId: user.clientId ?? "__none__", partnerId: { not: null } },
      select: { partnerId: true },
    });
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", active: true },
      select: { id: true },
    });
    return [
      ...new Set([
        ...assignments.map((a) => a.userId),
        ...partners.map((p) => p.partnerId!),
        ...admins.map((a) => a.id),
      ]),
    ];
  }

  // Staff with messaging: all active messaging-capable staff…
  const staff = await prisma.user.findMany({
    where: { active: true, role: { in: ["ADMIN", "PARTNER", "LAWYER", "PARALEGAL"] }, id: { not: user.id } },
    select: { id: true },
  });

  // …plus client users on cases this user can access.
  const caseScope =
    user.role === "LAWYER" || user.role === "PARALEGAL"
      ? { cases: { some: { assignments: { some: { userId: user.id } } } } }
      : { cases: { some: {} } };
  const clientUsers = await prisma.user.findMany({
    where: { active: true, role: "CLIENT", client: caseScope },
    select: { id: true },
  });

  return [...staff.map((s) => s.id), ...clientUsers.map((c) => c.id)];
}

const sendSchema = z.object({
  receiverId: z.string().min(1),
  body: z.string().min(1).max(4000),
});

export async function sendMessage(formData: FormData) {
  const user = await requireUser("message.use");
  const data = sendSchema.parse(Object.fromEntries(formData));

  const allowed = await allowedRecipients(user);
  if (!allowed.includes(data.receiverId)) throw new Error("FORBIDDEN");

  await prisma.message.create({
    data: { senderId: user.id, receiverId: data.receiverId, body: data.body.trim() },
  });
  revalidatePath("/messages");
}

export async function markThreadRead(userId: string, otherId: string) {
  await prisma.message.updateMany({
    where: { senderId: otherId, receiverId: userId, readAt: null },
    data: { readAt: new Date() },
  });
}
