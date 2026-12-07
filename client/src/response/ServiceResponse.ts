import type { Hospital } from './HospitalResponse';

export type Service = {
  id: string;
  hospitalId: string;
  hospital: Hospital;
  departmentId: string | null;
  code: string;
  name: string;
  durationMin: number | null;
  price: number | null;
  requiresDoctorSelection: boolean;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
};

export type ServiceDirectoryPage = {
  items: Service[];
  totalElements: number;
  totalPages: number;
  page: number;
};
