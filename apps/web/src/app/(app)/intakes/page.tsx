import Link from "next/link";
import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { convertIntakeToClient, createIntake, setIntakeStatus } from "@/lib/desk-actions";
import { Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

const INTAKE_BADGE: Record<string, string> = {
  NEW: "bg-azure-50 text-azure-600",
  IN_REVIEW: "bg-amber-50 text-amber-600",
  CONVERTED: "bg-mint-100 text-mint-600",
  REJECTED: "bg-slate-100 text-slate-500",
};

export default async function IntakesPage() {
  await requireUser("intake.manage");

  const intakes = await prisma.intake.findMany({
    include: { createdBy: true, convertedClient: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const open = intakes.filter((i) => i.status === "NEW" || i.status === "IN_REVIEW");

  return (
    <>
      <PageHeader
        title="New Intakes"
        subtitle={`${open.length} open intake${open.length === 1 ? "" : "s"} — prospective clients awaiting review`}
      />

      <Card className="anim-fade-up d-2 mb-8 p-6">
        <h3 className="mb-4 text-[17px] font-extrabold tracking-tight text-navy-900">Register intake</h3>
        <form action={createIntake} className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Field label="Full name *">
            <input name="fullName" required className={inputCls} />
          </Field>
          <Field label="CNIC">
            <input name="cnic" placeholder="35202-1234567-1" className={inputCls} />
          </Field>
          <Field label="Phone">
            <input name="phone" placeholder="+92300…" className={inputCls} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" className={inputCls} />
          </Field>
          <Field label="Matter type">
            <input name="matterType" placeholder="Civil / Criminal / Family…" className={inputCls} />
          </Field>
          <div className="col-span-full">
            <Field label="Matter summary *">
              <textarea name="summary" rows={2} required placeholder="What does the visitor need help with?" className={inputCls} />
            </Field>
          </div>
          <div className="col-span-full">
            <SubmitButton>Save intake</SubmitButton>
          </div>
        </form>
      </Card>

      <Card>
        {intakes.length === 0 ? (
          <EmptyState>No intakes recorded yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {intakes.map((i) => (
              <li key={i.id} className="px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-extrabold text-navy-900">
                      {i.fullName}
                      {i.matterType && <span className="ml-2 text-xs font-bold text-mute-500">{i.matterType}</span>}
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-mute-500">{i.summary}</p>
                    <div className="mt-0.5 text-xs font-bold text-mute-400">
                      {i.phone ?? "—"} {i.cnic && `· ${i.cnic}`} · {fmtDateTime(i.createdAt)}
                      {i.createdBy && ` · by ${i.createdBy.firstName}`}
                      {i.convertedClient && (
                        <>
                          {" · "}
                          <Link href={`/clients/${i.convertedClientId}`} className="text-azure-600 hover:text-azure-700">
                            → {i.convertedClient.name}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-extrabold ${INTAKE_BADGE[i.status]}`}>
                      {i.status.replace("_", " ")}
                    </span>
                    {(i.status === "NEW" || i.status === "IN_REVIEW") && (
                      <>
                        <form action={convertIntakeToClient}>
                          <input type="hidden" name="id" value={i.id} />
                          <button className="rounded-xl border-2 border-mint-100 px-3 py-1.5 text-xs font-extrabold text-mint-600 transition-all hover:bg-mint-100 active:scale-95">
                            Convert to client
                          </button>
                        </form>
                        {i.status === "NEW" && (
                          <form action={setIntakeStatus}>
                            <input type="hidden" name="id" value={i.id} />
                            <input type="hidden" name="status" value="IN_REVIEW" />
                            <button className="rounded-xl border-2 border-slate-100 px-3 py-1.5 text-xs font-extrabold text-mute-500 transition-all hover:border-slate-200 hover:text-navy-700 active:scale-95">
                              Review
                            </button>
                          </form>
                        )}
                        <form action={setIntakeStatus}>
                          <input type="hidden" name="id" value={i.id} />
                          <input type="hidden" name="status" value="REJECTED" />
                          <button className="rounded-xl border-2 border-slate-100 px-3 py-1.5 text-xs font-extrabold text-mute-500 transition-all hover:border-red-100 hover:text-red-500 active:scale-95">
                            Reject
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
