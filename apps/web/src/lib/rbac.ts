import type { Role } from "@legalos/db";
import { auth } from "@/auth";

// Permission map per role. Enforced server-side in every action/query.
export type Permission =
  | "case.read"
  | "case.write"
  | "case.delete"
  | "client.read"
  | "client.write"
  | "hearing.write"
  | "deadline.write"
  | "task.write"
  | "billing.read"
  | "billing.write"
  | "user.manage"
  | "settings.manage";

const ALL: Permission[] = [
  "case.read", "case.write", "case.delete",
  "client.read", "client.write",
  "hearing.write", "deadline.write", "task.write",
  "billing.read", "billing.write",
  "user.manage", "settings.manage",
];

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  PARTNER: ALL,
  ADMIN: ALL,
  SENIOR_LAWYER: [
    "case.read", "case.write",
    "client.read", "client.write",
    "hearing.write", "deadline.write", "task.write",
    "billing.read",
  ],
  ASSOCIATE: [
    "case.read", "case.write",
    "client.read", "client.write",
    "hearing.write", "deadline.write", "task.write",
  ],
  PARALEGAL: ["case.read", "client.read", "task.write", "hearing.write", "deadline.write"],
  ACCOUNTANT: ["case.read", "client.read", "billing.read", "billing.write"],
};

export function roleHas(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export type SessionUser = { id: string; name: string; email: string; role: Role };

/** Returns the logged-in user or throws. Use at the top of every server action / page query. */
export async function requireUser(permission?: Permission): Promise<SessionUser> {
  const session = await auth();
  const user = session?.user as (SessionUser & { role: Role }) | undefined;
  if (!user?.id) throw new Error("UNAUTHORIZED");
  if (permission && !roleHas(user.role, permission)) throw new Error("FORBIDDEN");
  return user;
}
