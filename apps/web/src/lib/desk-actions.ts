"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";

async function audit(userId: string, action: string, entityType: string, entityId: string) {
  await prisma.auditLog.create({ data: { userId, action, entityType, entityId } });
}

// ── appointments ─────────────────────────────────────────────────────

const appointmentSchema = z.object({
  contactName: z.string().min(2),
  contactPhone: z.string().optional(),
  clientId: z.string().optional(),
  withUserId: z.string().optional(),
  scheduledAt: z.string().min(1),
  purpose: z.string().optional(),
});

export async function createAppointment(formData: FormData) {
  const user = await requireUser("appointment.manage");
  const data = appointmentSchema.parse(Object.fromEntries(formData));

  const appt = await prisma.appointment.create({
    data: {
      contactName: data.contactName.trim(),
      contactPhone: data.contactPhone?.trim() || null,
      clientId: data.clientId || null,
      withUserId: data.withUserId || null,
      scheduledAt: new Date(data.scheduledAt),
      purpose: data.purpose?.trim() || null,
      createdById: user.id,
    },
  });
  await audit(user.id, "appointment.create", "Appointment", appt.id);
  revalidatePath("/appointments");
}

export async function setAppointmentStatus(formData: FormData) {
  const user = await requireUser("appointment.manage");
  const id = z.string().min(1).parse(formData.get("id"));
  const status = z
    .enum(["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"])
    .parse(formData.get("status"));

  await prisma.appointment.update({ where: { id }, data: { status } });
  await audit(user.id, "appointment.status", "Appointment", id);
  revalidatePath("/appointments");
}

// ── intakes ──────────────────────────────────────────────────────────

const intakeSchema = z.object({
  fullName: z.string().min(2),
  cnic: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  matterType: z.string().optional(),
  summary: z.string().min(5),
});

export async function createIntake(formData: FormData) {
  const user = await requireUser("intake.manage");
  const data = intakeSchema.parse(Object.fromEntries(formData));

  const intake = await prisma.intake.create({
    data: {
      fullName: data.fullName.trim(),
      cnic: data.cnic?.trim() || null,
      phone: data.phone?.trim() || null,
      email: data.email || null,
      matterType: data.matterType?.trim() || null,
      summary: data.summary.trim(),
      createdById: user.id,
    },
  });
  await audit(user.id, "intake.create", "Intake", intake.id);
  revalidatePath("/intakes");
}

export async function setIntakeStatus(formData: FormData) {
  const user = await requireUser("intake.manage");
  const id = z.string().min(1).parse(formData.get("id"));
  const status = z.enum(["NEW", "IN_REVIEW", "REJECTED"]).parse(formData.get("status"));

  await prisma.intake.update({ where: { id }, data: { status } });
  await audit(user.id, "intake.status", "Intake", id);
  revalidatePath("/intakes");
}

// Converts an intake into a registered client (spec: receptionist registers clients).
export async function convertIntakeToClient(formData: FormData) {
  const user = await requireUser("intake.manage");
  const id = z.string().min(1).parse(formData.get("id"));

  const intake = await prisma.intake.findUnique({ where: { id } });
  if (!intake) throw new Error("Intake not found.");
  if (intake.status === "CONVERTED") throw new Error("Already converted.");

  const client = await prisma.client.create({
    data: {
      name: intake.fullName,
      cnic: intake.cnic,
      phone: intake.phone,
      email: intake.email,
      notes: `From intake: ${intake.summary}`,
      createdById: user.id,
    },
  });
  await prisma.intake.update({
    where: { id },
    data: { status: "CONVERTED", convertedClientId: client.id },
  });

  await audit(user.id, "intake.convert", "Intake", id);
  await audit(user.id, "client.create", "Client", client.id);
  revalidatePath("/intakes");
  revalidatePath("/clients");
}
