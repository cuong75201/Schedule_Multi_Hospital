export type HospitalStaff = {
  id: string;
  hospitalId: string;
  userAccountId: string | null;
  fullName: string;
  role: 'ADMIN' | 'STAFF';
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
};
