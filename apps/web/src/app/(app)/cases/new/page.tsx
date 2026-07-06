import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { createCase } from "@/lib/actions";
import { Card, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";

const CASE_TYPES = [
  "CIVIL", "CRIMINAL", "FAMILY", "CORPORATE", "TAX",
  "LABOUR", "CONSTITUTIONAL", "BANKING", "PROPERTY", "OTHER",
];

export default async function NewCasePage() {
  await requireUser("case.write");
  const [clients, lawyers] = await Promise.all([
    prisma.client.findMany({ orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { active: true, role: { in: ["PARTNER", "SENIOR_LAWYER", "ASSOCIATE"] } },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader title="New case" subtitle="Open a new matter for a client." />
      <Card className="max-w-2xl p-6">
        <form action={createCase} className="space-y-4">
          <Field label="Case title *">
            <input name="title" required className={inputCls} placeholder="e.g. ABC Textiles vs XYZ Traders — Recovery suit" />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Client *">
              <select name="clientId" required className={inputCls}>
                <option value="">Select client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Case type *">
              <select name="type" required className={inputCls} defaultValue="CIVIL">
                {CASE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Court">
              <input name="court" className={inputCls} placeholder="e.g. Lahore High Court" />
            </Field>
            <Field label="City">
              <input name="city" className={inputCls} placeholder="Lahore" />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Court case number">
              <input name="courtCaseNumber" className={inputCls} placeholder="e.g. CS-482/2026" />
            </Field>
            <Field label="Judge">
              <input name="judge" className={inputCls} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Opposing party">
              <input name="opposingParty" className={inputCls} />
            </Field>
            <Field label="Opposing counsel">
              <input name="opposingCounsel" className={inputCls} />
            </Field>
          </div>

          <Field label="Lead lawyer">
            <select name="leadLawyerId" className={inputCls} defaultValue="">
              <option value="">Assign to me</option>
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </Field>

          <Field label="Description">
            <textarea name="description" rows={3} className={inputCls} />
          </Field>

          <SubmitButton>Create case</SubmitButton>
        </form>
      </Card>
    </>
  );
}
