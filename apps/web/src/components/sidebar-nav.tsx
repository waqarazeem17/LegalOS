"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/cases", label: "Cases" },
  { href: "/clients", label: "Clients" },
  { href: "/calendar", label: "Calendar" },
  { href: "/tasks", label: "Tasks" },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1 px-8">
      {NAV.map((item, i) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`anim-fade-up d-${i + 3} group relative py-2.5 text-[22px] font-bold tracking-tight transition-all duration-300 ease-out ${
              active
                ? "text-white"
                : "text-mute-500 hover:translate-x-1.5 hover:text-mute-300"
            }`}
          >
            <span
              className={`absolute -left-8 top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-full bg-azure-500 transition-all duration-300 ${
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
