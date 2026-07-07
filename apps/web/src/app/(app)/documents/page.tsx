import Link from "next/link";
import { prisma } from "@legalos/db";
import {
  caseAccessWhere,
  documentVisibilityWhere,
  requireUser,
  roleHas,
} from "@/lib/rbac";
import { uploadDocument } from "@/lib/doc-actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, Tile, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

const DOC_TYPES = ["PETITION", "EVIDENCE", "ORDER", "AFFIDAVIT", "CONTRACT", "NOTICE", "CORRESPONDENCE", "OTHER"];

function prettySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function DocumentsPage() {
  const user = await requireUser("document.read");
  const canUpload = roleHas(user.role, "document.write");

  const [documents, cases] = await Promise.all([
    prisma.document.findMany({
      where: {
        ...documentVisibilityWhere(user),
        OR: [{ caseId: null }, { case: caseAccessWhere(user) }],
      },
      include: { case: true, uploadedBy: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    canUpload
      ? prisma.case.findMany({
          where: { status: "ACTIVE", ...caseAccessWhere(user) },
          orderBy: { caseNumber: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle={`${documents.length} document${documents.length === 1 ? "" : "s"}${user.role === "CLIENT" ? " shared with you" : ""}`}
      />

      {canUpload && (
        <Card className="anim-fade-up d-2 mb-8 p-6">
          <h3 className="mb-4 text-[17px] font-extrabold tracking-tight text-navy-900">Upload document</h3>
          <form action={uploadDocument} className="grid grid-cols-2 items-end gap-4 lg:grid-cols-5">
            <div className="col-span-2">
              <Field label="File *">
                <input
                  name="file"
                  type="file"
                  required
                  className="w-full rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-semibold text-navy-700 outline-none transition-all duration-200 file:mr-3 file:rounded-xl file:border-0 file:bg-azure-500 file:px-3 file:py-1.5 file:text-xs file:font-extrabold file:text-white hover:border-azure-300"
                />
              </Field>
            </div>
            <Field label="Case *">
              <select name="caseId" required className={inputCls}>
                <option value="">Select case…</option>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>{c.caseNumber} — {c.title.slice(0, 40)}</option>
                ))}
              </select>
            </Field>
            <Field label="Type">
              <select name="type" className={inputCls} defaultValue="OTHER">
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
            <div className="flex items-end gap-2">
              <Field label="Visibility">
                <select name="visibility" className={inputCls} defaultValue="INTERNAL">
                  <option value="INTERNAL">Internal</option>
                  <option value="CLIENT_SHARED">Shared with client</option>
                </select>
              </Field>
              <SubmitButton>Upload</SubmitButton>
            </div>
          </form>
        </Card>
      )}

      <Card>
        {documents.length === 0 ? (
          <EmptyState>No documents yet.</EmptyState>
        ) : (
          <ul className="stagger-list divide-y divide-slate-50">
            {documents.map((d) => (
              <li key={d.id} className="group flex items-center gap-4 px-6 py-4 transition-colors duration-200 hover:bg-slate-50/80">
                <Tile color="azure">📄</Tile>
                <div className="min-w-0 flex-1">
                  <a
                    href={`/api/documents/${d.id}/download`}
                    className="truncate font-extrabold text-navy-900 transition-colors duration-200 hover:text-azure-600"
                  >
                    {d.title}
                  </a>
                  <div className="truncate text-xs font-bold text-mute-400">
                    {d.case && (
                      <>
                        <Link href={`/cases/${d.caseId}`} className="text-azure-600 hover:text-azure-700">
                          {d.case.caseNumber}
                        </Link>
                        {" · "}
                      </>
                    )}
                    {d.type ?? "OTHER"} · {prettySize(d.size)} · {fmtDateTime(d.createdAt)}
                    {d.uploadedBy && ` · ${d.uploadedBy.firstName} ${d.uploadedBy.lastName}`}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {d.visibility === "CLIENT_SHARED" && user.role !== "CLIENT" && (
                    <Badge value="ATTENDED" />
                  )}
                  <a
                    href={`/api/documents/${d.id}/download`}
                    className="rounded-xl border-2 border-slate-100 px-3 py-1.5 text-xs font-extrabold text-navy-700 transition-all duration-200 hover:border-azure-200 hover:text-azure-600 active:scale-95"
                  >
                    ↓ Download
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
