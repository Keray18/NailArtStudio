export interface AdminProfileDTO {
  id: string;
  username: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminLoginResult {
  admin: AdminProfileDTO;
  sessionToken: string;
  csrfToken: string;
  expiresAt: Date;
}
