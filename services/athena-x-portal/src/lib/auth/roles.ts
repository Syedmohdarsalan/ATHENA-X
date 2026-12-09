/**
 * Role-based access control (RBAC). Every permission check in the app goes
 * through `can()`, so the rules live in exactly one place.
 */
export type Role = 'viewer' | 'operator' | 'admin';

export type Permission =
  | 'dashboard:view' // see every page
  | 'ai:chat' // copilot questions and shift briefings
  | 'ai:investigate' // run the agent swarm investigation
  | 'ai:postmortem'; // generate postmortems

const GRANTS: Record<Role, Permission[]> = {
  viewer: ['dashboard:view', 'ai:chat'],
  operator: ['dashboard:view', 'ai:chat', 'ai:investigate', 'ai:postmortem'],
  admin: ['dashboard:view', 'ai:chat', 'ai:investigate', 'ai:postmortem'],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  return !!role && GRANTS[role]?.includes(permission);
}

export const ROLE_LABEL: Record<Role, string> = { viewer: 'Viewer', operator: 'Operator', admin: 'Admin' };

export interface SessionUser {
  email: string;
  name: string;
  role: Role;
}
