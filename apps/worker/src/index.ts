// LegalOS reminder worker.
// A repeatable BullMQ job scans upcoming hearings and deadlines and sends
// reminders (WhatsApp/SMS/email) to the assigned lawyer and the client.
// Every send is recorded in MessageLog; reminderSentAt prevents duplicates.

import { Queue, Worker } from "bullmq";
import { prisma } from "@legalos/db";
import { sendMessage } from "./messaging";

const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  password: redisUrl.password || undefined,
  maxRetriesPerRequest: null,
};

const QUEUE_NAME = "reminders";
const queue = new Queue(QUEUE_NAME, { connection });

function fmt(d: Date): string {
  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: process.env.TZ || "Asia/Karachi",
  }).format(d);
}

async function deliver(
  channel: "WHATSAPP" | "SMS" | "EMAIL",
  recipient: string | null | undefined,
  body: string,
  caseId: string
) {
  if (!recipient) return;
  const result = await sendMessage(channel, recipient, body);
  await prisma.messageLog.create({
    data: {
      channel,
      recipient,
      body,
      caseId,
      status: result.ok ? "SENT" : "FAILED",
      providerId: result.providerId,
      error: result.error,
      sentAt: result.ok ? new Date() : null,
    },
  });
}

async function scanHearings() {
  // Remind 24h ahead: every SCHEDULED hearing within the next 24 hours
  // that hasn't been reminded yet.
  const soon = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const hearings = await prisma.hearing.findMany({
    where: { status: "SCHEDULED", reminderSentAt: null, date: { gte: new Date(), lte: soon } },
    include: { case: { include: { client: true } }, assignedTo: true },
  });

  const firm = await prisma.firmSettings.findUnique({ where: { id: 1 } });
  const firmName = firm?.name ?? "LegalOS";

  for (const h of hearings) {
    const when = fmt(h.date);
    const lawyerMsg = `Reminder: hearing for ${h.case.caseNumber} (${h.case.title}) on ${when} at ${h.court ?? "court"}.${h.purpose ? ` Purpose: ${h.purpose}.` : ""}`;
    const clientMsg = `Dear ${h.case.client.name}, the next hearing of your case (${h.case.title}) is scheduled on ${when} at ${h.court ?? "court"}. — ${firmName}`;

    await deliver("EMAIL", h.assignedTo?.email, lawyerMsg, h.caseId);
    await deliver("SMS", h.assignedTo?.phone, lawyerMsg, h.caseId);
    await deliver("WHATSAPP", h.case.client.whatsapp, clientMsg, h.caseId);

    await prisma.hearing.update({ where: { id: h.id }, data: { reminderSentAt: new Date() } });
    console.log(`Reminded hearing ${h.id} (${h.case.caseNumber})`);
  }
  return hearings.length;
}

async function scanDeadlines() {
  // Remind when now >= dueAt - remindDaysBefore, for pending, un-reminded deadlines.
  const pending = await prisma.deadline.findMany({
    where: { status: "PENDING", reminderSentAt: null, dueAt: { gte: new Date() } },
    include: { case: { include: { client: true, assignments: { where: { lead: true }, include: { user: true } } } } },
  });

  let sent = 0;
  for (const d of pending) {
    const remindAt = new Date(d.dueAt.getTime() - d.remindDaysBefore * 24 * 60 * 60 * 1000);
    if (remindAt > new Date()) continue;

    const lead = d.case.assignments[0]?.user;
    const msg = `Deadline approaching: "${d.title}" for ${d.case.caseNumber} (${d.case.title}) is due ${fmt(d.dueAt)}.`;
    await deliver("EMAIL", lead?.email, msg, d.caseId);
    await deliver("SMS", lead?.phone, msg, d.caseId);

    await prisma.deadline.update({ where: { id: d.id }, data: { reminderSentAt: new Date() } });
    console.log(`Reminded deadline ${d.id} (${d.case.caseNumber})`);
    sent++;
  }

  // Flag missed deadlines.
  await prisma.deadline.updateMany({
    where: { status: "PENDING", dueAt: { lt: new Date() } },
    data: { status: "MISSED" },
  });

  return sent;
}

const worker = new Worker(
  QUEUE_NAME,
  async () => {
    const h = await scanHearings();
    const d = await scanDeadlines();
    return { hearings: h, deadlines: d };
  },
  { connection }
);

worker.on("completed", (job, result) => {
  console.log(`[scan] hearings=${result.hearings} deadlines=${result.deadlines}`);
});
worker.on("failed", (job, err) => {
  console.error(`[scan] failed:`, err.message);
});

async function main() {
  // Repeat the scan every 15 minutes; also run once at startup.
  await queue.upsertJobScheduler("reminder-scan", { every: 15 * 60 * 1000 });
  await queue.add("scan-now", {});
  console.log("LegalOS worker started — scanning every 15 minutes.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
