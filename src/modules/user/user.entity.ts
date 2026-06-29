import type { Role } from '../rbac/roles.config';

export interface UserEntity {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  isEmailVerified: boolean;
  fcmTokens: string[];
  avatarUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
}

export type UserUpdateData = Partial<
  Pick<UserEntity, 'firstName' | 'lastName' | 'avatarUrl' | 'isEmailVerified' | 'isActive' | 'role'>
>;
