"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = { href: string; label: string };

// Dashboard tabs per role — from AI_LegalOS_Roles_and_Database_Spec.
const NAV_BY_ROLE: Record<string, NavItem[]> = {
  ADMIN: [
    { href: "/", label: "Dashboard" },
    { href: "/users", label: "Users" },
    { href: "/cases", label: "Cases" },
    { href: "/clients", label: "Clients" },
    { href: "/calendar", label: "Hearings" },
    { href: "/tasks", label: "Tasks" },
    { href: "/documents", label: "Documents" },
    { href: "/time", label: "Time" },
    { href: "/billing", label: "Billing" },
    { href: "/analytics", label: "Analytics" },
    { href: "/ai-usage", label: "AI Usage" },
    { href: "/settings", label: "Settings" },
    { href: "/audit", label: "Audit Logs" },
  ],
  PARTNER: [
    { href: "/", label: "Dashboard" },
    { href: "/cases?scope=mine", label: "My Cases" },
    { href: "/cases", label: "Team Cases" },
    { href: "/calendar", label: "Hearings" },
    { href: "/tasks", label: "Tasks" },
    { href: "/documents", label: "Documents" },
    { href: "/time", label: "Time" },
    { href: "/ai-assistant", label: "AI Assistant" },
    { href: "/billing", label: "Billing" },
    { href: "/reports", label: "Reports" },
  ],
  LAWYER: [
    { href: "/", label: "Dashboard" },
    { href: "/cases", label: "My Cases" },
    { href: "/calendar", label: "Hearings" },
    { href: "/tasks", label: "Tasks" },
    { href: "/documents", label: "Documents" },
    { href: "/time", label: "Time" },
    { href: "/ai-assistant", label: "AI Assistant" },
    { href: "/notes", label: "Notes" },
    { href: "/messages", label: "Messages" },
  ],
  PARALEGAL: [
    { href: "/", label: "Dashboard" },
    { href: "/cases", label: "Assigned Cases" },
    { href: "/documents", label: "Documents" },
    { href: "/calendar", label: "Hearings" },
    { href: "/tasks", label: "Tasks" },
    { href: "/time", label: "Time" },
    { href: "/checklists", label: "Checklists" },
  ],
  RECEPTIONIST: [
    { href: "/", label: "Dashboard" },
    { href: "/clients", label: "Clients" },
    { href: "/appointments", label: "Appointments" },
    { href: "/intakes", label: "New Intakes" },
    { href: "/lookup", label: "Case Lookup" },
  ],
  FINANCE: [
    { href: "/", label: "Dashboard" },
    { href: "/billing", label: "Invoices" },
    { href: "/billing/payments", label: "Payments" },
    { href: "/reports", label: "Reports" },
  ],
  CLIENT: [
    { href: "/", label: "Dashboard" },
    { href: "/cases", label: "My Cases" },
    { href: "/documents", label: "Documents" },
    { href: "/calendar", label: "Hearings" },
    { href: "/bills", label: "Bills" },
    { href: "/messages", label: "Messages" },
  ],
};

export function SidebarNav({ role }: { role: string }) {
  const pathname = usePathname();
  const items = NAV_BY_ROLE[role] ?? [];
  const compact = items.length > 9;

  return (
    <nav className="flex flex-col gap-0.5 overflow-y-auto px-8">
      {items.map((item, i) => {
        const base = item.href.split("?")[0];
        const active =
          base === "/"
            ? pathname === "/"
            : item.href.includes("?")
              ? false // query-variant links highlight via their base sibling
              : pathname === base ||
                (pathname.startsWith(base + "/") &&
                  !items.some((o) => o.href !== item.href && o.href === pathname));
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`anim-fade-up group relative transition-all duration-300 ease-out ${
              compact ? "py-1.5 text-[17px]" : "py-2.5 text-[22px]"
            } font-bold tracking-tight ${
              active
                ? "text-white"
                : "text-mute-500 hover:translate-x-1.5 hover:text-mute-300"
            }`}
            style={{ animationDelay: `${0.12 + i * 0.04}s` }}
          >
            <span
              className={`absolute -left-8 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-azure-500 transition-all duration-300 ${
                active ? "opacity-100 scale-y-100" : "opacity-0 scale-y-0"
              }`}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
