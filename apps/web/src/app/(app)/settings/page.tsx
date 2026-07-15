import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { saveAiSettings } from "@/lib/ai-actions";
import { AI_DEFAULTS } from "@/lib/ai";
import { Card, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";

export default async function SettingsPage(props: {
  searchParams: Promise<{ aiSaved?: string; aiError?: string; aiTest?: string }>;
}) {
  await requireUser("settings.manage");
  const { aiSaved, aiError, aiTest } = await props.searchParams;
  const firm = await prisma.firmSettings.findUnique({ where: { id: 1 } });

  async function saveSettings(formData: FormData) {
    "use server";
    const user = await requireUser("settings.manage");
    const schema = z.object({
      name: z.string().min(2),
      email: z.string().email().optional().or(z.literal("")),
      phone: z.string().optional(),
      address: z.string().optional(),
      casePrefix: z.string().min(1).max(10).regex(/^[A-Za-z]+$/, "Letters only"),
      timezone: z.string().min(1),
      currency: z.string().min(1).max(5),
    });
    const data = schema.parse(Object.fromEntries(formData));

    await prisma.firmSettings.upsert({
      where: { id: 1 },
      update: {
        name: data.name.trim(),
        email: data.email || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        casePrefix: data.casePrefix.toUpperCase(),
        timezone: data.timezone,
        currency: data.currency.toUpperCase(),
      },
      create: {
        id: 1,
        name: data.name.trim(),
        email: data.email || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        casePrefix: data.casePrefix.toUpperCase(),
        timezone: data.timezone,
        currency: data.currency.toUpperCase(),
      },
    });
    await prisma.auditLog.create({
      data: { userId: user.id, action: "settings.update", entityType: "FirmSettings", entityId: "1" },
    });
    revalidatePath("/settings");
    revalidatePath("/", "layout");
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Firm profile and system configuration." />

      <Card className="anim-fade-up d-2 max-w-2xl p-7">
        <form action={saveSettings} className="space-y-4">
          <Field label="Firm name *">
            <input name="name" required defaultValue={firm?.name ?? ""} className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Email">
              <input name="email" type="email" defaultValue={firm?.email ?? ""} className={inputCls} />
            </Field>
            <Field label="Phone">
              <input name="phone" defaultValue={firm?.phone ?? ""} className={inputCls} />
            </Field>
          </div>
          <Field label="Address">
            <textarea name="address" rows={2} defaultValue={firm?.address ?? ""} className={inputCls} />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Case number prefix *">
              <input name="casePrefix" required defaultValue={firm?.casePrefix ?? "CASE"} className={inputCls} />
            </Field>
            <Field label="Timezone *">
              <input name="timezone" required defaultValue={firm?.timezone ?? "Asia/Karachi"} className={inputCls} />
            </Field>
            <Field label="Currency *">
              <input name="currency" required defaultValue={firm?.currency ?? "PKR"} className={inputCls} />
            </Field>
          </div>
          <SubmitButton>Save settings</SubmitButton>
        </form>
      </Card>

      {/* ── AI configuration ── */}
      <Card className="anim-fade-up d-3 mt-8 max-w-2xl p-7">
        <h3 className="text-[17px] font-extrabold tracking-tight text-navy-900">AI assistant</h3>
        <p className="mt-1 text-[13.5px] font-semibold leading-relaxed text-mute-400">
          Powers case summaries and drafting help for your team. Pick a provider —{" "}
          <span className="font-extrabold text-navy-700">Groq</span> is a free cloud API
          (create a key at console.groq.com), or{" "}
          <span className="font-extrabold text-navy-700">Ollama</span> runs a model on your
          own server so case data never leaves your infrastructure.
        </p>

        {aiError && (
          <p className="anim-fade-up mt-4 flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-500">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500 text-[11px] text-white">!</span>
            {aiError}
          </p>
        )}
        {aiSaved && !aiError && (
          <p className="anim-fade-up mt-4 flex items-center gap-2 rounded-2xl bg-mint-100 px-4 py-3 text-sm font-bold text-mint-600">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-mint-500 text-[11px] text-white">✓</span>
            {aiTest ? `Saved. ${aiTest}` : "AI settings saved."}
          </p>
        )}

        <form action={saveAiSettings} className="mt-5 space-y-4">
          <Field label="Provider">
            <select name="aiProvider" className={inputCls} defaultValue={firm?.aiProvider ?? "NONE"}>
              <option value="NONE">Disabled</option>
              <option value="GROQ">Groq — free cloud API</option>
              <option value="OLLAMA">Ollama — self-hosted (private)</option>
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Groq API key">
              <input
                name="aiApiKey"
                type="password"
                placeholder={firm?.aiApiKey ? "•••••••• (saved — leave blank to keep)" : "gsk_…"}
                autoComplete="off"
                className={inputCls}
              />
            </Field>
            <Field label={`Model (blank = default)`}>
              <input
                name="aiModel"
                defaultValue={firm?.aiModel ?? ""}
                placeholder={`${AI_DEFAULTS.GROQ.model} / ${AI_DEFAULTS.OLLAMA.model}`}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="Ollama server URL (primary for Ollama; also used as automatic fallback when Groq is rate-limited)">
            <input
              name="aiBaseUrl"
              defaultValue={firm?.aiBaseUrl ?? ""}
              placeholder={AI_DEFAULTS.OLLAMA.baseUrl}
              className={inputCls}
            />
          </Field>

          <div className="flex items-center gap-4">
            <SubmitButton>Save & test connection</SubmitButton>
            <span className="text-[12px] font-bold leading-snug text-mute-400">
              Free cloud tiers may use data for training — for sensitive matters
              prefer Ollama or a paid API key.
            </span>
          </div>
        </form>
      </Card>
    </>
  );
}
