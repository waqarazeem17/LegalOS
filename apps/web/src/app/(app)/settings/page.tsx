import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Card, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";

export default async function SettingsPage() {
  await requireUser("settings.manage");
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
    </>
  );
}
