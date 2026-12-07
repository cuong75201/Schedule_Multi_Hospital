export type Hospital = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
  updatedAt: string;
};

export type HospitalDirectoryPage = {
  items: Hospital[];
  totalElements: number;
  totalPages: number;
  page: number;
};
