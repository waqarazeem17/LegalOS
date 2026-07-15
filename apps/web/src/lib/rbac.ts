import type { Prisma, Role } from "@legalos/db";
import { prisma } from "@legalos/db";
import { auth } from "@/auth";

// ── Permissions ──────────────────────────────────────────────────────
// Enforced server-side in every action, page query, and route handler.
// (Spec: "Authorization must be enforced on the server, not only the UI.")

export type Permission =
  | "user.manage"
  | "case.read"
  | "case.write"
  | "case.assign"
  | "client.read"
  | "client.write"
  | "hearing.write"
  | "deadline.write"
  | "task.write"
  | "document.read"
  | "document.write"
  | "note.read"
  | "note.internal.read"
  | "note.write"
  | "billing.read"
  | "billing.write"
  | "time.read"
  | "time.write"
  | "message.use"
  | "ai.use"
  | "appointment.manage"
  | "intake.manage"
  | "checklist.write"
  | "audit.read"
  | "settings.manage";

const ALL: Permission[] = [
  "user.manage",
  "case.read", "case.write", "case.assign",
  "client.read", "client.write",
  "hearing.write", "deadline.write", "task.write",
  "document.read", "document.write",
  "note.read", "note.internal.read", "note.write",
  "billing.read", "billing.write",
  "time.read", "time.write",
  "message.use", "ai.use",
  "appointment.manage", "intake.manage",
  "checklist.write",
  "audit.read", "settings.manage",
];

// Role capabilities per the spec's "Strict Access Rules".
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  // Full system access; the only role that manages users and settings.
  ADMIN: ALL,

  // Creates cases, assigns team, supervises — but cannot manage system users.
  PARTNER: [
    "case.read", "case.write", "case.assign",
    "client.read", "client.write",
    "hearing.write", "deadline.write", "task.write",
    "document.read", "document.write",
    "note.read", "note.internal.read", "note.write",
    "billing.read",
    "time.read", "time.write",
    "message.use", "ai.use",
    "checklist.write",
  ],

  // Works only on assigned cases (scoping enforced via caseAccessWhere).
  LAWYER: [
    "case.read", "case.write",
    "client.read",
    "hearing.write", "deadline.write", "task.write",
    "document.read", "document.write",
    "note.read", "note.internal.read", "note.write",
    "time.read", "time.write",
    "message.use", "ai.use",
    "checklist.write",
  ],

  // Documents, hearings, timelines, checklists on assigned cases.
  PARALEGAL: [
    "case.read",
    "client.read",
    "hearing.write", "deadline.write", "task.write",
    "document.read", "document.write",
    "note.read", "note.internal.read", "note.write",
    "time.read", "time.write",
    "checklist.write",
    "message.use", "ai.use",
  ],

  // Front desk: clients, appointments, intakes, basic case lookup.
  // No internal notes, no documents. (Spec rules)
  RECEPTIONIST: [
    "case.read",
    "client.read", "client.write",
    "appointment.manage", "intake.manage",
  ],

  // Invoices & payments only. No confidential legal documents. (Spec rule)
  FINANCE: [
    "case.read",
    "client.read",
    "billing.read", "billing.write",
    "time.read",
  ],

  // Portal: own cases, shared documents, hearings, bills, messages.
  CLIENT: [
    "case.read",
    "document.read",
    "note.read", // client-shared notes only — internal filtered by visibility
    "billing.read",
    "message.use",
  ],
};

export function roleHas(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

// ── Session helpers ──────────────────────────────────────────────────

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  clientId: string | null;
};

/** Returns the logged-in user or throws. Use at the top of every server action / page query. */
export async function requireUser(permission?: Permission): Promise<SessionUser> {
  const session = await auth();
  const u = session?.user as
    | { id?: string; name?: string | null; email?: string | null; role?: Role; clientId?: string | null }
    | undefined;
  if (!u?.id || !u.role) throw new Error("UNAUTHORIZED");
  if (permission && !roleHas(u.role, permission)) throw new Error("FORBIDDEN");
  return {
    id: u.id,
    name: u.name ?? "",
    email: u.email ?? "",
    role: u.role,
    clientId: u.clientId ?? null,
  };
}

// ── Case scoping ─────────────────────────────────────────────────────
// Spec: lawyers & paralegals only reach assigned cases; clients only their own.

export function caseAccessWhere(user: SessionUser): Prisma.CaseWhereInput {
  switch (user.role) {
    case "LAWYER":
    case "PARALEGAL":
      return { assignments: { some: { userId: user.id } } };
    case "CLIENT":
      // A client user not linked to a Client record sees nothing.
      return { clientId: user.clientId ?? "__none__" };
    default:
      // ADMIN / PARTNER / RECEPTIONIST / FINANCE see all cases;
      // what they see *inside* a case is limited by permissions.
      return {};
  }
}

/** Throws unless the user can access this specific case. Use in case-scoped actions. */
export async function requireCaseAccess(user: SessionUser, caseId: string): Promise<void> {
  const found = await prisma.case.findFirst({
    where: { id: caseId, ...caseAccessWhere(user) },
    select: { id: true },
  });
  if (!found) throw new Error("FORBIDDEN");
}

/** Note visibility filter: clients see only CLIENT_SHARED notes. */
export function noteVisibilityWhere(user: SessionUser): Prisma.NoteWhereInput {
  return roleHas(user.role, "note.internal.read") ? {} : { visibility: "CLIENT_SHARED" };
}

/** Document visibility filter: clients see only CLIENT_SHARED documents. */
export function documentVisibilityWhere(user: SessionUser): Prisma.DocumentWhereInput {
  return user.role === "CLIENT" ? { visibility: "CLIENT_SHARED" } : {};
}
