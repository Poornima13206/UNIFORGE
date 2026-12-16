export type UserRole = 'student' | 'faculty' | 'admin';
export type UserStatus = 'active' | 'blocked';
export type ExtraPermission = 'placement_cell' | 'achievers_committee';

export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole;
  hodFlag: boolean;
  permissions: ExtraPermission[];
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  hodFlag: boolean;
}
