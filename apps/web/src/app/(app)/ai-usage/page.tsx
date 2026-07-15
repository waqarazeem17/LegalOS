import { prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime, userName } from "@/lib/format";

function startOfMonth(): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function AiUsagePage() {
  await requireUser("settings.manage");

  const [recent, monthAgg, byUser, firm] = await Promise.all([
    prisma.aiUsage.findMany({
      include: { user: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.aiUsage.aggregate({
      where: { createdAt: { gte: startOfMonth() } },
      _count: { _all: true },
      _sum: { promptTokens: true, completionTokens: true },
    }),
    prisma.aiUsage.groupBy({
      by: ["userId"],
      where: { createdAt: { gte: startOfMonth() } },
      _count: { _all: true },
      _sum: { completionTokens: true },
      orderBy: { _count: { userId: "desc" } },
      take: 8,
    }),
    prisma.firmSettings.findUnique({ where: { id: 1 } }),
  ]);

  const userIds = byUser.map((u) => u.userId).filter((x): x is string => Boolean(x));
  const users = await prisma.user.findMany({ where: { id: { in: userIds } } });
  const userById = new Map(users.map((u) => [u.id, u]));

  const requests = monthAgg._count._all;
  const tokens = (monthAgg._sum.promptTokens ?? 0) + (monthAgg._sum.completionTokens ?? 0);
  const failures = recent.filter((r) => !r.ok).length;
  const maxCount = Math.max(...byUser.map((u) => u._count._all), 1);

  return (
    <>
      <PageHeader
        title="AI Usage"
        subtitle={
          firm?.aiProvider === "NONE"
            ? "AI is currently disabled — configure a provider in Settings."
            : `Provider: ${firm?.aiProvider}${firm?.aiModel ? ` · ${firm.aiModel}` : ""}`
        }
      />

      <div className="mb-8 grid grid-cols-3 gap-4">
        {[
          { label: "Requests this month", value: requests.toLocaleString() },
          { label: "Tokens this month", value: tokens.toLocaleString() },
          { label: "Recent failures", value: String(failures) },
        ].map((s, i) => (
          <Card key={s.label} className={`anim-fade-up d-${i + 1} px-6 py-5`}>
            <div className="text-3xl font-black text-navy-900">{s.value}</div>
            <div className="mt-0.5 text-sm font-bold text-mute-400">{s.label}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {/* per-user breakdown */}
        <Card className="anim-fade-up d-2 h-fit p-6">
          <h3 className="mb-5 text-[16px] font-extrabold tracking-tight text-navy-900">
            By team member (this month)
          </h3>
          {byUser.length === 0 ? (
            <p className="text-sm font-bold text-mute-400">No usage yet.</p>
          ) : (
            <div className="space-y-4">
              {byUser.map((u, i) => {
                const person = u.userId ? userById.get(u.userId) : null;
                return (
                  <div key={u.userId ?? "unknown"}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-[14px] font-extrabold text-navy-700">
                        {person ? userName(person) : "—"}
                      </span>
                      <span className="text-[13px] font-extrabold text-navy-900">
                        {u._count._all} request{u._count._all === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="mt-1.5 h-[7px] overflow-hidden rounded-full bg-slate-200/70">
                      <div
                        className="anim-fill h-full rounded-full bg-azure-500"
                        style={{
                          width: `${Math.max((u._count._all / maxCount) * 100, 8)}%`,
                          animationDelay: `${0.2 + i * 0.1}s`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* recent calls */}
        <Card>
          <div className="border-b border-slate-100 px-6 py-4 text-[16px] font-extrabold tracking-tight text-navy-900">
            Recent requests
          </div>
          {recent.length === 0 ? (
            <EmptyState>No AI requests yet — generate a case brief to see usage here.</EmptyState>
          ) : (
            <ul className="stagger-list divide-y divide-slate-50">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 px-6 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-navy-900">
                      {r.feature}
                      <span className="ml-2 text-xs font-bold text-mute-400">{r.provider} · {r.model}</span>
                    </div>
                    <div className="text-xs font-bold text-mute-400">
                      {r.user ? userName(r.user) : "—"} · {fmtDateTime(r.createdAt)} ·{" "}
                      {r.promptTokens + r.completionTokens} tokens · {(r.durationMs / 1000).toFixed(1)}s
                      {!r.ok && r.error && <span className="text-red-500"> · {r.error.slice(0, 60)}</span>}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                      r.ok ? "bg-mint-100 text-mint-600" : "bg-red-50 text-red-500"
                    }`}
                  >
                    {r.ok ? "OK" : "FAILED"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
