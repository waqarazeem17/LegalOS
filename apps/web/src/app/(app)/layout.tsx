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
  const user = session.user as { id?: string; name?: string | null; email?: string | null; role?: string };

  // Notification count = hearings today + deadlines due in 3 days.
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const soon = new Date(dayStart);
  soon.setDate(soon.getDate() + 3);

  const [hearingsToday, deadlinesSoon] = await Promise.all([
    prisma.hearing.count({ where: { status: "SCHEDULED", date: { gte: dayStart, lt: dayEnd } } }),
    prisma.deadline.count({ where: { status: "PENDING", dueAt: { gte: dayStart, lt: soon } } }),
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
        <div className="px-8 pb-10 pt-10">
          <div className="anim-scale-in relative inline-block">
            <div className="flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-gradient-to-br from-azure-500 to-azure-700 text-2xl font-black shadow-lift">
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
          <h2 className="anim-fade-up d-1 mt-5 text-[26px] font-black leading-tight tracking-tight">
            {user.name?.split(" ").slice(0, 2).join(" ")}
          </h2>
          <p className="anim-fade-up d-2 mt-0.5 text-sm font-semibold text-mute-500">
            {user.email}
          </p>
        </div>

        <SidebarNav />

        <div className="mt-auto px-8 pb-8">
          <div className="anim-fade-up d-8 border-t border-ink-700 pt-5">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-mute-500">
              {user.role?.replace("_", " ")}
            </div>
            <form action={logout} className="mt-1.5">
              <button className="text-sm font-bold text-mute-400 transition-colors duration-200 hover:text-white">
                Sign out →
              </button>
            </form>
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
