import Link from "next/link";
import { prisma } from "@legalos/db";
import { caseAccessWhere, noteVisibilityWhere, requireUser } from "@/lib/rbac";
import { Card, EmptyState, PageHeader, Tile } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

// Lawyer tab: notes across my assigned cases.
export default async function NotesPage() {
  const user = await requireUser("note.read");

  const notes = await prisma.note.findMany({
    where: { case: caseAccessWhere(user), ...noteVisibilityWhere(user) },
    include: { case: true, author: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <>
      <PageHeader
        title="Notes"
        subtitle={`${notes.length} note${notes.length === 1 ? "" : "s"} across your cases`}
      />

      <Card>
        {notes.length === 0 ? (
          <EmptyState>No notes yet — add them from a case page.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {notes.map((n) => (
              <li key={n.id} className="group flex gap-4 px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                <Tile color="purple">📝</Tile>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-navy-900">{n.body}</p>
                  <div className="mt-1 text-xs font-bold text-mute-400">
                    <Link href={`/cases/${n.caseId}`} className="text-azure-600 hover:text-azure-700">
                      {n.case.caseNumber} — {n.case.title}
                    </Link>
                    {" · "}
                    {n.author && `${n.author.firstName} ${n.author.lastName} · `}
                    {fmtDateTime(n.createdAt)}
                    {n.visibility === "CLIENT_SHARED" && " · shared with client"}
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
