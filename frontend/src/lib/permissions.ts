import type { UserRole } from "@/lib/types";

const ROLE_RANK: Record<UserRole, number> = {
  user: 0,
  moderator: 1,
  admin: 2,
  super_admin: 3,
};

export function hasRole(role: UserRole | undefined | null, minimum: UserRole): boolean {
  return ROLE_RANK[(role || "user") as UserRole] >= ROLE_RANK[minimum];
}

// Mirrors the backend Depends(...) guards on /api/v1/admin/* routes.
const ADMIN_ROUTE_ROLES: Array<{ prefix: string; minimum: UserRole; exact?: boolean }> = [
  { prefix: "/admin/ai", minimum: "admin" },
  { prefix: "/admin/rag", minimum: "admin" },
  { prefix: "/admin/system", minimum: "admin" },
  { prefix: "/admin/users", minimum: "moderator" },
  { prefix: "/admin/content", minimum: "moderator" },
  { prefix: "/admin/jobs", minimum: "moderator" },
  { prefix: "/admin/security", minimum: "moderator" },
  { prefix: "/admin", minimum: "moderator", exact: true },
];

export function canAccessAdminPath(role: UserRole | undefined | null, pathname: string): boolean {
  const rule = ADMIN_ROUTE_ROLES.find((item) =>
    item.exact ? pathname === item.prefix : pathname === item.prefix || pathname.startsWith(`${item.prefix}/`),
  );
  return rule ? hasRole(role, rule.minimum) : hasRole(role, "moderator");
}

export function canManageUsers(role: UserRole | undefined | null): boolean {
  return hasRole(role, "admin");
}

export function canManageTargetUser(
  actorRole: UserRole | undefined | null,
  actorId: string | undefined,
  target: { id: string; role: UserRole },
): boolean {
  if (!canManageUsers(actorRole)) return false;
  if (actorRole === "super_admin") return true;
  if (actorId && target.id === actorId) return true;
  return target.role !== "admin" && target.role !== "super_admin";
}

export function grantableRoles(actorRole: UserRole | undefined | null): UserRole[] {
  if (actorRole === "super_admin") return ["user", "moderator", "admin", "super_admin"];
  if (actorRole === "admin") return ["user", "moderator"];
  return [];
}

export function canRevokeAdminSessions(role: UserRole | undefined | null): boolean {
  return hasRole(role, "admin");
}

export function canImpersonateUsers(role: UserRole | undefined | null): boolean {
  return role === "super_admin";
}
