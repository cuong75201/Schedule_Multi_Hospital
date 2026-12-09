export type LoginResponse = {
  token: string;
  authenticated: boolean;
};

export type RegisterResponse = {
  accountId: string;
  username: string;
  verified: boolean;
};

export type HospitalRoleResponse = {
  hospitalId: string;
  hospitalName: string;
  role: 'ADMIN' | 'STAFF';
};

export type AboutMeResponse = {
  accountId: string;
  username: string;
  accountType: 'USER' | 'SUPERADMIN';
  hospitalRole: HospitalRoleResponse[];
  isVerified: boolean | null;
  authProvider?: 'LOCAL' | 'GOOGLE' | string;
};

export type UserAccount = {
  id: string;
  patientId: string;
  username: string;
  isVerified: boolean;
  verifiedAt: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
};
