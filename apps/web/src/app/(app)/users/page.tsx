import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { createUser, resetUserPassword, setUserActive, updateUserRole } from "@/lib/user-actions";
import { Badge, Card, EmptyState, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDate } from "@/lib/format";

const ROLES = ["ADMIN", "PARTNER", "LAWYER", "PARALEGAL", "RECEPTIONIST", "FINANCE", "CLIENT"];

const ROLE_BADGE: Record<string, string> = {
  ADMIN: "bg-tile-purple/10 text-tile-purple",
  PARTNER: "bg-azure-50 text-azure-600",
  LAWYER: "bg-mint-100 text-mint-600",
  PARALEGAL: "bg-tile-teal/10 text-tile-teal",
  RECEPTIONIST: "bg-tile-orange/10 text-tile-orange",
  FINANCE: "bg-amber-50 text-amber-600",
  CLIENT: "bg-slate-100 text-slate-500",
};

export default async function UsersPage() {
  const me = await requireUser("user.manage");

  const [users, clients] = await Promise.all([
    prisma.user.findMany({
      include: { client: true },
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    }),
    prisma.client.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={`${users.filter((u) => u.active).length} active · ${users.filter((u) => !u.active).length} inactive — accounts are created here and credentials handed over by you`}
      />

      {/* ── create user ── */}
      <Card className="anim-fade-up d-2 mb-8 p-6">
        <h3 className="mb-4 text-[17px] font-extrabold tracking-tight text-navy-900">
          Create user account
        </h3>
        <form action={createUser} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Field label="First name *">
            <input name="firstName" required className={inputCls} />
          </Field>
          <Field label="Last name *">
            <input name="lastName" required className={inputCls} />
          </Field>
          <Field label="Email *">
            <input name="email" type="email" required className={inputCls} />
          </Field>
          <Field label="Temporary password *">
            <input name="password" type="text" required minLength={8} placeholder="min 8 characters" className={inputCls} />
          </Field>
          <Field label="Role *">
            <select name="role" required className={inputCls} defaultValue="LAWYER">
              {ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="CNIC">
            <input name="cnic" placeholder="35202-1234567-1" className={inputCls} />
          </Field>
          <Field label="Phone">
            <input name="phone" placeholder="+92300…" className={inputCls} />
          </Field>
          <Field label="Client record (CLIENT role only)">
            <select name="clientId" className={inputCls} defaultValue="">
              <option value="">—</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <div className="col-span-full">
            <SubmitButton>Create account</SubmitButton>
          </div>
        </form>
      </Card>

      {/* ── user list ── */}
      <Card>
        {users.length === 0 ? (
          <EmptyState>No users yet.</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.12em] text-mute-400">
                <th className="px-6 py-4 font-extrabold">User</th>
                <th className="px-6 py-4 font-extrabold">Role</th>
                <th className="px-6 py-4 font-extrabold">Contact</th>
                <th className="px-6 py-4 font-extrabold">Created</th>
                <th className="px-6 py-4 font-extrabold">Status</th>
                <th className="px-6 py-4 font-extrabold">Actions</th>
              </tr>
            </thead>
            <tbody className="stagger-list divide-y divide-slate-50">
              {users.map((u) => (
                <tr key={u.id} className={`transition-colors duration-200 hover:bg-slate-50/80 ${!u.active ? "opacity-50" : ""}`}>
                  <td className="px-6 py-4">
                    <div className="font-extrabold text-navy-900">
                      {u.firstName} {u.lastName}
                      {u.id === me.id && <span className="ml-2 text-[11px] font-bold text-mute-400">(you)</span>}
                    </div>
                    <div className="text-xs font-bold text-mute-400">{u.email}</div>
                    {u.client && (
                      <div className="text-[11px] font-bold text-azure-600">↳ {u.client.name}</div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-extrabold ${ROLE_BADGE[u.role]}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-bold text-mute-500">
                    {u.phone ?? "—"}
                    {u.cnic && <div className="text-[11px]">{u.cnic}</div>}
                  </td>
                  <td className="px-6 py-4 font-bold text-mute-500">{fmtDate(u.createdAt)}</td>
                  <td className="px-6 py-4">
                    <Badge value={u.active ? "ACTIVE" : "CLOSED"} />
                  </td>
                  <td className="px-6 py-4">
                    {u.id !== me.id && (
                      <details className="relative">
                        <summary className="cursor-pointer text-xs font-extrabold text-azure-600 transition-colors hover:text-azure-700">
                          Manage
                        </summary>
                        <div className="mt-3 space-y-3 rounded-2xl bg-slate-50 p-4">
                          <form action={updateUserRole} className="flex items-end gap-2">
                            <input type="hidden" name="id" value={u.id} />
                            <Field label="Role">
                              <select name="role" defaultValue={u.role} className={inputCls}>
                                {ROLES.map((r) => (
                                  <option key={r} value={r}>{r}</option>
                                ))}
                              </select>
                            </Field>
                            <Field label="Client (if CLIENT)">
                              <select name="clientId" defaultValue={u.clientId ?? ""} className={inputCls}>
                                <option value="">—</option>
                                {clients.map((c) => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </select>
                            </Field>
                            <button className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-xs font-extrabold text-navy-700 transition-all hover:border-azure-200 hover:text-azure-600">
                              Save
                            </button>
                          </form>
                          <form action={resetUserPassword} className="flex items-end gap-2">
                            <input type="hidden" name="id" value={u.id} />
                            <Field label="New password">
                              <input name="password" type="text" minLength={8} required className={inputCls} />
                            </Field>
                            <button className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-xs font-extrabold text-navy-700 transition-all hover:border-azure-200 hover:text-azure-600">
                              Reset
                            </button>
                          </form>
                          <form action={setUserActive}>
                            <input type="hidden" name="id" value={u.id} />
                            <input type="hidden" name="active" value={u.active ? "false" : "true"} />
                            <button
                              className={`rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-all ${
                                u.active
                                  ? "border-red-100 text-red-500 hover:bg-red-50"
                                  : "border-mint-100 text-mint-600 hover:bg-mint-100"
                              }`}
                            >
                              {u.active ? "Deactivate account" : "Reactivate account"}
                            </button>
                          </form>
                        </div>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
