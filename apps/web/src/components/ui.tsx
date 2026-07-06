import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex items-end justify-between">
      <div>
        <h1 className="anim-fade-up text-[40px] font-black leading-tight tracking-tight text-navy-900">
          {title}
        </h1>
        {subtitle && (
          <p className="anim-fade-up d-1 mt-1 text-[15px] font-semibold text-mute-400">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="anim-fade-up d-2">{action}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-slate-100 bg-white ${className}`}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
      <span className="text-[17px] font-extrabold tracking-tight text-navy-900">{children}</span>
      {right}
    </div>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-block rounded-2xl bg-azure-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_24px_-10px_var(--color-azure-500)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-azure-600 hover:shadow-[0_14px_28px_-10px_var(--color-azure-500)] active:translate-y-0 active:scale-[0.98]"
    >
      {children}
    </Link>
  );
}

export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <button
      type="submit"
      className="rounded-2xl bg-azure-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_24px_-10px_var(--color-azure-500)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-azure-600 active:translate-y-0 active:scale-[0.98]"
    >
      {children}
    </button>
  );
}

const BADGE_STYLES: Record<string, string> = {
  // case status
  ACTIVE: "bg-mint-100 text-mint-600",
  ON_HOLD: "bg-amber-50 text-amber-600",
  DECIDED: "bg-azure-50 text-azure-600",
  CLOSED: "bg-slate-100 text-slate-500",
  APPEAL: "bg-purple-50 text-purple-600",
  // hearing status
  SCHEDULED: "bg-azure-50 text-azure-600",
  ATTENDED: "bg-mint-100 text-mint-600",
  ADJOURNED: "bg-amber-50 text-amber-600",
  CANCELLED: "bg-slate-100 text-slate-500",
  // deadline / task
  PENDING: "bg-amber-50 text-amber-600",
  DONE: "bg-mint-100 text-mint-600",
  MISSED: "bg-red-50 text-red-500",
  TODO: "bg-slate-100 text-slate-500",
  IN_PROGRESS: "bg-azure-50 text-azure-600",
  // priority
  LOW: "bg-slate-100 text-slate-500",
  MEDIUM: "bg-azure-50 text-azure-600",
  HIGH: "bg-amber-50 text-amber-600",
  URGENT: "bg-red-50 text-red-500",
};

export function Badge({ value }: { value: string }) {
  const style = BADGE_STYLES[value] ?? "bg-slate-100 text-slate-500";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-extrabold tracking-wide ${style}`}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
}

// Colorful rounded-square icon tile (Figma transaction-list style).
const TILE_COLORS: Record<string, string> = {
  blue: "bg-tile-blue",
  purple: "bg-tile-purple",
  orange: "bg-tile-orange",
  red: "bg-tile-red",
  teal: "bg-tile-teal",
  azure: "bg-azure-500",
};

export function Tile({ color, children }: { color: keyof typeof TILE_COLORS; children: ReactNode }) {
  return (
    <span
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl text-white shadow-lift transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 ${TILE_COLORS[color]}`}
    >
      {children}
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-extrabold text-navy-700">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-2xl border-2 border-slate-100 bg-slate-50/60 px-4 py-2.5 text-sm font-semibold text-navy-900 outline-none transition-all duration-200 placeholder:font-semibold placeholder:text-mute-300 focus:border-azure-500 focus:bg-white focus:shadow-[0_0_0_4px_var(--color-azure-100)]";

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="anim-fade-in px-6 py-12 text-center text-sm font-semibold text-mute-300">
      {children}
    </div>
  );
}
