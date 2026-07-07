import Link from "next/link";
import { prisma } from "@legalos/db";
import { caseAccessWhere, requireUser } from "@/lib/rbac";
import { addChecklistItem, toggleChecklistItem } from "@/lib/checklist-actions";
import { Card, EmptyState, PageHeader, SubmitButton, inputCls } from "@/components/ui";

export default async function ChecklistsPage() {
  const user = await requireUser("checklist.write");

  const cases = await prisma.case.findMany({
    where: { status: "ACTIVE", ...caseAccessWhere(user) },
    include: {
      checklist: { orderBy: [{ done: "asc" }, { createdAt: "asc" }] },
    },
    orderBy: { updatedAt: "desc" },
  });

  const openItems = cases.reduce((s, c) => s + c.checklist.filter((i) => !i.done).length, 0);

  return (
    <>
      <PageHeader
        title="Checklists"
        subtitle={`${openItems} open item${openItems === 1 ? "" : "s"} across ${cases.length} case${cases.length === 1 ? "" : "s"}`}
      />

      {cases.length === 0 ? (
        <Card>
          <EmptyState>No accessible active cases.</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {cases.map((c, ci) => (
            <Card key={c.id} className={`anim-fade-up d-${Math.min(ci + 1, 8)} h-fit`}>
              <div className="border-b border-slate-100 px-6 py-4">
                <Link href={`/cases/${c.id}`} className="text-[16px] font-extrabold tracking-tight text-navy-900 transition-colors hover:text-azure-600">
                  {c.title}
                </Link>
                <div className="text-xs font-bold text-mute-400">
                  {c.caseNumber} · {c.checklist.filter((i) => i.done).length}/{c.checklist.length} done
                </div>
              </div>

              {c.checklist.length > 0 && (
                <ul className="divide-y divide-slate-50">
                  {c.checklist.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-6 py-3">
                      <form action={toggleChecklistItem}>
                        <input type="hidden" name="id" value={item.id} />
                        <button
                          className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 text-xs font-black transition-all duration-200 active:scale-90 ${
                            item.done
                              ? "border-mint-500 bg-mint-500 text-white"
                              : "border-slate-200 bg-white text-transparent hover:border-azure-400"
                          }`}
                        >
                          ✓
                        </button>
                      </form>
                      <span className={`text-sm font-bold ${item.done ? "text-mute-300 line-through" : "text-navy-900"}`}>
                        {item.title}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <form action={addChecklistItem} className="flex gap-2 border-t border-slate-100 px-6 py-3">
                <input type="hidden" name="caseId" value={c.id} />
                <input name="title" required placeholder="Add checklist item…" className={inputCls} />
                <SubmitButton>Add</SubmitButton>
              </form>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
