"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/rbac";

const schema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, "New password must be at least 8 characters"),
    confirmPassword: z.string().min(1),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: "Passwords do not match" });

// Used both for the forced first-login change and any later self-service change.
export async function changeOwnPassword(formData: FormData) {
  const user = await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(`/change-password?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Invalid input")}`);
  }

  const record = await prisma.user.findUnique({ where: { id: user.id } });
  if (!record) redirect("/change-password?error=Account%20not%20found");

  const valid = await bcrypt.compare(parsed.data.currentPassword, record!.passwordHash);
  if (!valid) redirect("/change-password?error=Current%20password%20is%20incorrect");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(parsed.data.newPassword, 12),
      mustChangePassword: false,
    },
  });
  await prisma.auditLog.create({
    data: { userId: user.id, action: "user.password_change", entityType: "User", entityId: user.id },
  });

  // The current session's JWT still carries the stale mustChangePassword=true
  // (JWT sessions aren't re-minted mid-request), so sign out and require a
  // fresh login — that mints a new token with the updated flag.
  await signOut({ redirectTo: "/login?passwordChanged=1" });
}
