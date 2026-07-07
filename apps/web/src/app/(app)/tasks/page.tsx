import Link from "next/link";
import { prisma } from "@legalos/db";
import { caseAccessWhere, requireUser } from "@/lib/rbac";
import { createTask, setTaskStatus } from "@/lib/actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDate, relativeDays, userName } from "@/lib/format";

export default async function TasksPage() {
  const user = await requireUser("task.write");

  const [tasks, users, cases] = await Promise.all([
    prisma.task.findMany({
      where: {
        status: { not: "CANCELLED" },
        OR: [
          { case: caseAccessWhere(user) },
          { caseId: null, OR: [{ assigneeId: user.id }, { createdById: user.id }] },
        ],
      },
      include: { assignee: true, case: true },
      orderBy: [{ status: "asc" }, { priority: "desc" }, { dueAt: "asc" }],
    }),
    prisma.user.findMany({
      where: { active: true, role: { in: ["ADMIN", "PARTNER", "LAWYER", "PARALEGAL"] } },
      orderBy: { firstName: "asc" },
    }),
    prisma.case.findMany({
      where: { status: "ACTIVE", ...caseAccessWhere(user) },
      orderBy: { caseNumber: "asc" },
    }),
  ]);

  const open = tasks.filter((t) => t.status !== "DONE");
  const done = tasks.filter((t) => t.status === "DONE");

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={`${open.length} open · ${done.length} completed`}
      />

      <Card className="anim-fade-up d-2 mb-6 p-6">
        <form action={createTask} className="grid grid-cols-1 items-end gap-3 md:grid-cols-5">
          <div className="md:col-span-2">
            <Field label="New task *">
              <input name="title" required placeholder="e.g. Draft rejoinder…" className={inputCls} />
            </Field>
          </div>
          <Field label="Case">
            <select name="caseId" className={inputCls} defaultValue="">
              <option value="">—</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>{c.caseNumber} — {c.title.slice(0, 40)}</option>
              ))}
            </select>
          </Field>
          <Field label="Assign to">
            <select name="assigneeId" className={inputCls} defaultValue="">
              <option value="">—</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{userName(u)}</option>
              ))}
            </select>
          </Field>
          <div className="flex gap-2">
            <select name="priority" className={inputCls} defaultValue="MEDIUM" title="Priority">
              {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <SubmitButton>Add</SubmitButton>
          </div>
        </form>
      </Card>

      <Card>
        {open.length === 0 ? (
          <EmptyState>No open tasks. 🎉</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {open.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-4 px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                <div className="min-w-0">
                  <div className="font-extrabold text-navy-900">{t.title}</div>
                  <div className="mt-0.5 text-xs font-bold text-mute-400">
                    {t.assignee ? userName(t.assignee) : "Unassigned"}
                    {t.case && (
                      <>
                        {" · "}
                        <Link href={`/cases/${t.caseId}`} className="font-extrabold text-azure-600 hover:text-azure-700">
                          {t.case.caseNumber}
                        </Link>
                      </>
                    )}
                    {t.dueAt && ` · due ${fmtDate(t.dueAt)} (${relativeDays(t.dueAt)})`}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge value={t.priority} />
                  <Badge value={t.status} />
                  {t.status === "TODO" && (
                    <form action={setTaskStatus}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="status" value="IN_PROGRESS" />
                      <button className="rounded-xl border-2 border-slate-100 px-3 py-1.5 text-xs font-extrabold text-navy-700 transition-all duration-200 hover:border-azure-200 hover:text-azure-600 active:scale-95">
                        Start
                      </button>
                    </form>
                  )}
                  <form action={setTaskStatus}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="status" value="DONE" />
                    <button className="rounded-xl border-2 border-mint-100 px-3 py-1.5 text-xs font-extrabold text-mint-600 transition-all duration-200 hover:bg-mint-100 active:scale-95">
                      ✓ Done
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <details>
            <summary className="cursor-pointer border-t border-slate-100 px-5 py-3 text-sm font-medium text-slate-500">
              Completed ({done.length})
            </summary>
            <ul className="divide-y divide-slate-100">
              {done.map((t) => (
                <li key={t.id} className="px-5 py-3 text-sm text-slate-400 line-through">
                  {t.title}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>
    </>
  );
}
