"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma, CaseEventType } from "@legalos/db";
import { requireUser } from "@/lib/rbac";

async function audit(userId: string, action: string, entityType?: string, entityId?: string) {
  await prisma.auditLog.create({ data: { userId, action, entityType, entityId } });
}

// ─────────────────────────────────────────────────────────── clients ──

const clientSchema = z.object({
  name: z.string().min(2),
  type: z.enum(["INDIVIDUAL", "COMPANY"]),
  cnic: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  address: z.string().optional(),
});

export async function createClient(formData: FormData) {
  const user = await requireUser("client.write");
  const data = clientSchema.parse(Object.fromEntries(formData));
  const client = await prisma.client.create({
    data: { ...data, email: data.email || null },
  });
  await audit(user.id, "client.create", "Client", client.id);
  revalidatePath("/clients");
  redirect(`/clients/${client.id}`);
}

// ─────────────────────────────────────────────────────────── cases ──

const caseSchema = z.object({
  title: z.string().min(3),
  clientId: z.string().min(1),
  type: z.enum([
    "CIVIL", "CRIMINAL", "FAMILY", "CORPORATE", "TAX",
    "LABOUR", "CONSTITUTIONAL", "BANKING", "PROPERTY", "OTHER",
  ]),
  court: z.string().optional(),
  judge: z.string().optional(),
  city: z.string().optional(),
  courtCaseNumber: z.string().optional(),
  opposingParty: z.string().optional(),
  opposingCounsel: z.string().optional(),
  description: z.string().optional(),
  leadLawyerId: z.string().optional(),
});

export async function createCase(formData: FormData) {
  const user = await requireUser("case.write");
  const data = caseSchema.parse(Object.fromEntries(formData));

  // Firm-internal sequential number: DLA-YYYY-NNN
  const year = new Date().getFullYear();
  const count = await prisma.case.count({
    where: { caseNumber: { startsWith: `DLA-${year}-` } },
  });
  const caseNumber = `DLA-${year}-${String(count + 1).padStart(3, "0")}`;

  const { leadLawyerId, ...caseData } = data;
  const created = await prisma.case.create({
    data: {
      ...caseData,
      caseNumber,
      filedAt: new Date(),
      assignments: {
        create: [{ userId: leadLawyerId || user.id, lead: true }],
      },
      events: {
        create: [
          {
            type: CaseEventType.CASE_OPENED,
            title: "Case opened",
            createdById: user.id,
          },
        ],
      },
    },
  });
  await audit(user.id, "case.create", "Case", created.id);
  revalidatePath("/cases");
  redirect(`/cases/${created.id}`);
}

// ─────────────────────────────────────────────────────────── hearings ──

const hearingSchema = z.object({
  caseId: z.string().min(1),
  date: z.string().min(1),
  court: z.string().optional(),
  judge: z.string().optional(),
  purpose: z.string().optional(),
  assignedToId: z.string().optional(),
});

export async function addHearing(formData: FormData) {
  const user = await requireUser("hearing.write");
  const data = hearingSchema.parse(Object.fromEntries(formData));
  const hearing = await prisma.hearing.create({
    data: {
      caseId: data.caseId,
      date: new Date(data.date),
      court: data.court || null,
      judge: data.judge || null,
      purpose: data.purpose || null,
      assignedToId: data.assignedToId || null,
    },
  });
  await prisma.caseEvent.create({
    data: {
      caseId: data.caseId,
      type: CaseEventType.HEARING,
      title: `Hearing scheduled${data.purpose ? ` — ${data.purpose}` : ""}`,
      date: new Date(data.date),
      createdById: user.id,
    },
  });
  await audit(user.id, "hearing.create", "Hearing", hearing.id);
  revalidatePath(`/cases/${data.caseId}`);
  revalidatePath("/calendar");
  revalidatePath("/");
}

const hearingOutcomeSchema = z.object({
  hearingId: z.string().min(1),
  caseId: z.string().min(1),
  status: z.enum(["ATTENDED", "ADJOURNED", "CANCELLED"]),
  outcome: z.string().optional(),
  nextHearingDate: z.string().optional(),
});

export async function recordHearingOutcome(formData: FormData) {
  const user = await requireUser("hearing.write");
  const data = hearingOutcomeSchema.parse(Object.fromEntries(formData));

  const hearing = await prisma.hearing.update({
    where: { id: data.hearingId },
    data: {
      status: data.status,
      outcome: data.outcome || null,
      nextHearingDate: data.nextHearingDate ? new Date(data.nextHearingDate) : null,
    },
  });

  // Auto-schedule the next hearing when a date was given.
  if (data.nextHearingDate) {
    await prisma.hearing.create({
      data: {
        caseId: data.caseId,
        date: new Date(data.nextHearingDate),
        court: hearing.court,
        judge: hearing.judge,
        assignedToId: hearing.assignedToId,
      },
    });
  }

  await prisma.caseEvent.create({
    data: {
      caseId: data.caseId,
      type: CaseEventType.HEARING,
      title: `Hearing ${data.status.toLowerCase()}${data.outcome ? ` — ${data.outcome}` : ""}`,
      createdById: user.id,
    },
  });
  await audit(user.id, "hearing.outcome", "Hearing", data.hearingId);
  revalidatePath(`/cases/${data.caseId}`);
  revalidatePath("/calendar");
  revalidatePath("/");
}

// ─────────────────────────────────────────────────────────── deadlines ──

const deadlineSchema = z.object({
  caseId: z.string().min(1),
  title: z.string().min(2),
  type: z.enum(["FILING", "LIMITATION", "COURT_DIRECTION", "CLIENT_FOLLOW_UP", "PAYMENT", "OTHER"]),
  dueAt: z.string().min(1),
  remindDaysBefore: z.coerce.number().int().min(0).max(60).default(3),
});

export async function addDeadline(formData: FormData) {
  const user = await requireUser("deadline.write");
  const data = deadlineSchema.parse(Object.fromEntries(formData));
  const deadline = await prisma.deadline.create({
    data: { ...data, dueAt: new Date(data.dueAt) },
  });
  await audit(user.id, "deadline.create", "Deadline", deadline.id);
  revalidatePath(`/cases/${data.caseId}`);
  revalidatePath("/");
}

export async function completeDeadline(formData: FormData) {
  const user = await requireUser("deadline.write");
  const id = z.string().min(1).parse(formData.get("id"));
  const caseId = z.string().min(1).parse(formData.get("caseId"));
  await prisma.deadline.update({ where: { id }, data: { status: "DONE" } });
  await audit(user.id, "deadline.complete", "Deadline", id);
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/");
}

// ─────────────────────────────────────────────────────────── notes ──

export async function addNote(formData: FormData) {
  const user = await requireUser("case.write");
  const caseId = z.string().min(1).parse(formData.get("caseId"));
  const body = z.string().min(1).parse(formData.get("body"));
  await prisma.note.create({ data: { caseId, body, authorId: user.id } });
  await prisma.caseEvent.create({
    data: {
      caseId,
      type: CaseEventType.NOTE_ADDED,
      title: body.length > 80 ? body.slice(0, 77) + "…" : body,
      createdById: user.id,
    },
  });
  revalidatePath(`/cases/${caseId}`);
}

// ─────────────────────────────────────────────────────────── tasks ──

const taskSchema = z.object({
  title: z.string().min(2),
  caseId: z.string().optional(),
  assigneeId: z.string().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  dueAt: z.string().optional(),
});

export async function createTask(formData: FormData) {
  const user = await requireUser("task.write");
  const data = taskSchema.parse(Object.fromEntries(formData));
  await prisma.task.create({
    data: {
      title: data.title,
      caseId: data.caseId || null,
      assigneeId: data.assigneeId || null,
      priority: data.priority,
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      createdById: user.id,
    },
  });
  revalidatePath("/tasks");
  if (data.caseId) revalidatePath(`/cases/${data.caseId}`);
}

export async function setTaskStatus(formData: FormData) {
  const user = await requireUser("task.write");
  const id = z.string().min(1).parse(formData.get("id"));
  const status = z.enum(["TODO", "IN_PROGRESS", "DONE", "CANCELLED"]).parse(formData.get("status"));
  await prisma.task.update({ where: { id }, data: { status } });
  await audit(user.id, "task.status", "Task", id);
  revalidatePath("/tasks");
}
