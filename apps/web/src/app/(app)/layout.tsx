import { redirect } from "next/navigation";
import { prisma } from "@legalos/db";
import { auth, signOut } from "@/auth";
import { SidebarNav } from "@/components/sidebar-nav";

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as {
    id?: string;
    name?: string | null;
    email?: string | null;
    role?: string;
    clientId?: string | null;
    mustChangePassword?: boolean;
  };
  if (user.mustChangePassword) redirect("/change-password");

  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const soon = new Date(dayStart);
  soon.setDate(soon.getDate() + 3);

  // Scope the notification badge like everything else.
  const caseScope =
    user.role === "LAWYER" || user.role === "PARALEGAL"
      ? { case: { assignments: { some: { userId: user.id! } } } }
      : user.role === "CLIENT"
        ? { case: { clientId: user.clientId ?? "__none__" } }
        : {};

  const [firm, hearingsToday, deadlinesSoon] = await Promise.all([
    prisma.firmSettings.findUnique({ where: { id: 1 } }),
    prisma.hearing.count({
      where: { status: "SCHEDULED", date: { gte: dayStart, lt: dayEnd }, ...caseScope },
    }),
    user.role === "CLIENT" || user.role === "RECEPTIONIST" || user.role === "FINANCE"
      ? Promise.resolve(0)
      : prisma.deadline.count({
          where: { status: "PENDING", dueAt: { gte: dayStart, lt: soon }, ...caseScope },
        }),
  ]);
  const notifications = hearingsToday + deadlinesSoon;

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="flex min-h-screen bg-ink-900">
      {/* ── sidebar ── */}
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col text-white">
        <div className="px-8 pb-6 pt-8">
          <div className="anim-scale-in relative inline-block">
            <div className="flex h-[64px] w-[64px] items-center justify-center rounded-[20px] bg-gradient-to-br from-azure-500 to-azure-700 text-xl font-black shadow-lift">
              {initials(user.name ?? "U")}
            </div>
            {notifications > 0 && (
              <span
                className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-tile-red px-1.5 text-xs font-extrabold text-white shadow-md"
                style={{ animation: "pulse-badge 2.4s ease-in-out infinite" }}
                title={`${hearingsToday} hearing(s) today · ${deadlinesSoon} deadline(s) soon`}
              >
                {notifications}
              </span>
            )}
          </div>
          <h2 className="anim-fade-up d-1 mt-4 text-[22px] font-black leading-tight tracking-tight">
            {user.name}
          </h2>
          <p className="anim-fade-up d-2 mt-0.5 truncate text-[13px] font-semibold text-mute-500">
            {user.email}
          </p>
        </div>

        <SidebarNav role={user.role ?? ""} />

        <div className="mt-auto px-8 pb-6">
          <div className="anim-fade-up d-8 border-t border-ink-700 pt-4">
            <div className="truncate text-[11px] font-extrabold uppercase tracking-[0.14em] text-mute-500">
              {user.role?.replace("_", " ")} · {firm?.name ?? "LegalOS"}
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <a href="/change-password" className="text-sm font-bold text-mute-400 transition-colors duration-200 hover:text-white">
                Change password
              </a>
              <form action={logout}>
                <button className="text-sm font-bold text-mute-400 transition-colors duration-200 hover:text-white">
                  Sign out →
                </button>
              </form>
            </div>
          </div>
        </div>
      </aside>

      {/* ── white canvas floating on the dark background ── */}
      <main className="anim-fade-up ml-64 min-h-screen flex-1 py-5 pr-5">
        <div className="min-h-[calc(100vh-2.5rem)] rounded-[34px] bg-white px-10 py-9 shadow-panel">
          {children}
        </div>
      </main>
    </div>
  );
}
