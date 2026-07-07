"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";

const ROLES = ["ADMIN", "PARTNER", "LAWYER", "PARALEGAL", "RECEPTIONIST", "FINANCE", "CLIENT"] as const;

async function audit(userId: string, action: string, entityId?: string) {
  await prisma.auditLog.create({ data: { userId, action, entityType: "User", entityId } });
}

const createUserSchema = z.object({
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(ROLES),
  cnic: z.string().optional(),
  phone: z.string().optional(),
  clientId: z.string().optional(),
});

// Spec: only the Admin creates accounts; credentials handed to users by Admin.
export async function createUser(formData: FormData) {
  const admin = await requireUser("user.manage");
  const data = createUserSchema.parse(Object.fromEntries(formData));

  if (data.role === "CLIENT" && !data.clientId) {
    throw new Error("A CLIENT user must be linked to a client record.");
  }

  const created = await prisma.user.create({
    data: {
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      email: data.email.toLowerCase(),
      passwordHash: await bcrypt.hash(data.password, 12),
      role: data.role,
      cnic: data.cnic?.trim() || null,
      phone: data.phone?.trim() || null,
      clientId: data.role === "CLIENT" ? data.clientId : null,
    },
  });
  await audit(admin.id, "user.create", created.id);
  revalidatePath("/users");
}

const updateUserSchema = z.object({
  id: z.string().min(1),
  role: z.enum(ROLES),
  clientId: z.string().optional(),
});

export async function updateUserRole(formData: FormData) {
  const admin = await requireUser("user.manage");
  const data = updateUserSchema.parse(Object.fromEntries(formData));
  if (data.id === admin.id) throw new Error("You cannot change your own role.");
  if (data.role === "CLIENT" && !data.clientId) {
    throw new Error("A CLIENT user must be linked to a client record.");
  }

  await prisma.user.update({
    where: { id: data.id },
    data: {
      role: data.role,
      clientId: data.role === "CLIENT" ? data.clientId : null,
    },
  });
  await audit(admin.id, "user.role_change", data.id);
  revalidatePath("/users");
}

// Spec: deleting users is disabled — Active/Inactive only.
export async function setUserActive(formData: FormData) {
  const admin = await requireUser("user.manage");
  const id = z.string().min(1).parse(formData.get("id"));
  const active = formData.get("active") === "true";
  if (id === admin.id) throw new Error("You cannot deactivate your own account.");

  await prisma.user.update({ where: { id }, data: { active } });
  await audit(admin.id, active ? "user.activate" : "user.deactivate", id);
  revalidatePath("/users");
}

const resetPasswordSchema = z.object({
  id: z.string().min(1),
  password: z.string().min(8),
});

export async function resetUserPassword(formData: FormData) {
  const admin = await requireUser("user.manage");
  const data = resetPasswordSchema.parse(Object.fromEntries(formData));

  await prisma.user.update({
    where: { id: data.id },
    data: { passwordHash: await bcrypt.hash(data.password, 12), mustChangePassword: true },
  });
  await audit(admin.id, "user.password_reset", data.id);
  revalidatePath("/users");
}
