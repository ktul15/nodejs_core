export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  USER: 'user',
} as const;

export type Role = typeof ROLES[keyof typeof ROLES];

export const PERMISSIONS = {
  READ_OWN_PROFILE: 'read:own_profile',
  UPDATE_OWN_PROFILE: 'update:own_profile',
  READ_ALL_USERS: 'read:all_users',
  UPDATE_ANY_USER: 'update:any_user',
  DELETE_ANY_USER: 'delete:any_user',
  MANAGE_ROLES: 'manage:roles',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  [ROLES.USER]: [
    PERMISSIONS.READ_OWN_PROFILE,
    PERMISSIONS.UPDATE_OWN_PROFILE,
  ],
  [ROLES.ADMIN]: [
    PERMISSIONS.READ_OWN_PROFILE,
    PERMISSIONS.UPDATE_OWN_PROFILE,
    PERMISSIONS.READ_ALL_USERS,
    PERMISSIONS.UPDATE_ANY_USER,
  ],
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS) as Permission[],
};
