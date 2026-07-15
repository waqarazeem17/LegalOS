"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { aiChat, aiPing, AiFriendlyError } from "@/lib/ai";
import { encryptSecret } from "@/lib/crypto";
import { requireCaseAccess, requireUser } from "@/lib/rbac";
import { fmtDate, fmtDateTime, userName } from "@/lib/format";

// ── AI settings (Admin only) ─────────────────────────────────────────

const aiSettingsSchema = z.object({
  aiProvider: z.enum(["NONE", "GROQ", "OLLAMA"]),
  aiApiKey: z.string().optional(),
  aiModel: z.string().optional(),
  aiBaseUrl: z.string().optional(),
});

export async function saveAiSettings(formData: FormData) {
  const user = await requireUser("settings.manage");
  const data = aiSettingsSchema.parse(Object.fromEntries(formData));

  const existing = await prisma.firmSettings.findUnique({ where: { id: 1 } });

  // Blank key field = keep the previously stored key (so admins don't have
  // to re-paste it every time they tweak the model name).
  const aiApiKey = data.aiApiKey?.trim()
    ? encryptSecret(data.aiApiKey.trim())
    : existing?.aiApiKey ?? null;

  if (data.aiProvider === "GROQ" && !aiApiKey) {
    redirect("/settings?aiError=Groq%20requires%20an%20API%20key");
  }

  await prisma.firmSettings.update({
    where: { id: 1 },
    data: {
      aiProvider: data.aiProvider,
      aiApiKey: data.aiProvider === "NONE" ? null : aiApiKey,
      aiModel: data.aiModel?.trim() || null,
      aiBaseUrl: data.aiBaseUrl?.trim() || null,
    },
  });
  await prisma.auditLog.create({
    data: { userId: user.id, action: "settings.ai_update", entityType: "FirmSettings", entityId: "1" },
  });

  revalidatePath("/settings");

  if (data.aiProvider === "NONE") redirect("/settings?aiSaved=1");
  const ping = await aiPing();
  redirect(
    ping.ok
      ? `/settings?aiSaved=1&aiTest=${encodeURIComponent(ping.detail)}`
      : `/settings?aiSaved=1&aiError=${encodeURIComponent(ping.detail)}`
  );
}

// ── Case summary ─────────────────────────────────────────────────────

export async function generateCaseSummary(formData: FormData) {
  const user = await requireUser("ai.use");
  const caseId = z.string().min(1).parse(formData.get("caseId"));
  await requireCaseAccess(user, caseId);

  const c = await prisma.case.findUnique({
    where: { id: caseId },
    include: {
      client: true,
      partner: true,
      assignments: { include: { user: true } },
      events: { orderBy: { date: "asc" }, take: 50 },
      hearings: { orderBy: { date: "asc" }, include: { assignedTo: true } },
      deadlines: { where: { status: "PENDING" }, orderBy: { dueAt: "asc" } },
      notes: { orderBy: { createdAt: "asc" }, take: 30, include: { author: true } },
      documents: { orderBy: { createdAt: "asc" }, select: { title: true, type: true, createdAt: true } },
    },
  });
  if (!c) throw new Error("Case not found.");

  const brief = [
    `CASE FILE`,
    `Number: ${c.caseNumber}${c.courtCaseNumber ? ` (court no. ${c.courtCaseNumber})` : ""}`,
    `Title: ${c.title}`,
    `Type: ${c.type} | Status: ${c.status}`,
    `Court: ${c.court ?? "—"}${c.judge ? ` | Judge: ${c.judge}` : ""}`,
    `Client: ${c.client.name}`,
    `Opposing party: ${c.opposingParty ?? "—"}${c.opposingCounsel ? ` (counsel: ${c.opposingCounsel})` : ""}`,
    `Filed: ${fmtDate(c.filedAt)}`,
    c.description ? `Background: ${c.description}` : "",
    ``,
    `TIMELINE:`,
    ...c.events.map((e) => `- ${fmtDate(e.date)}: [${e.type}] ${e.title}${e.description ? ` — ${e.description}` : ""}`),
    ``,
    `HEARINGS:`,
    ...c.hearings.map(
      (h) =>
        `- ${fmtDateTime(h.date)} (${h.status})${h.purpose ? ` purpose: ${h.purpose}` : ""}${h.outcome ? ` outcome: ${h.outcome}` : ""}`
    ),
    ``,
    `PENDING DEADLINES:`,
    ...(c.deadlines.length
      ? c.deadlines.map((d) => `- ${d.title} due ${fmtDate(d.dueAt)} (${d.type})`)
      : ["- none"]),
    ``,
    `INTERNAL NOTES:`,
    ...(c.notes.length
      ? c.notes.map((n) => `- ${fmtDate(n.createdAt)} ${n.author ? userName(n.author) : ""}: ${n.body}`)
      : ["- none"]),
    ``,
    `DOCUMENTS ON FILE:`,
    ...(c.documents.length
      ? c.documents.map((d) => `- ${d.title} (${d.type ?? "OTHER"}, ${fmtDate(d.createdAt)})`)
      : ["- none"]),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 24000); // keep well inside small-model context windows

  let result;
  try {
    result = await aiChat(
      [
        {
          role: "system",
          content:
            "You are a legal case analyst assisting a law firm in Pakistan. Write concise, factual case briefs " +
            "for busy lawyers. Use only the information provided — never invent facts, citations, or dates. " +
            "Structure the brief with these markdown sections: **Summary** (3-4 sentences), **Current Posture**, " +
            "**Key Dates & Deadlines**, **Action Items**, **Risks & Gaps** (missing documents, looming limitation " +
            "periods, unaddressed issues). Keep the whole brief under 400 words.",
        },
        { role: "user", content: `Prepare a case brief from this file:\n\n${brief}` },
      ],
      { userId: user.id, feature: "case.summary", caseId, maxTokens: 1200 }
    );
  } catch (err) {
    // Friendly failures (rate limit, daily cap, unconfigured) become a banner
    // on the case page instead of an error screen.
    const message =
      err instanceof AiFriendlyError ? err.message : "AI request failed — please try again.";
    redirect(`/cases/${caseId}?aiError=${encodeURIComponent(message)}`);
  }

  await prisma.case.update({
    where: { id: caseId },
    data: { aiSummary: result.content, aiSummaryAt: new Date() },
  });
  await prisma.auditLog.create({
    data: { userId: user.id, action: "ai.case_summary", entityType: "Case", entityId: caseId },
  });

  revalidatePath(`/cases/${caseId}`);
  redirect(`/cases/${caseId}`);
}
