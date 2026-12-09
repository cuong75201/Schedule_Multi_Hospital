export type Doctor = {
  id: string;
  fullName: string;
  licenseNo: string | null;
  phone: string | null;
  email: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
};

export type DoctorHospital = {
  doctorId: string;
  hospitalId: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
};

export type DoctorService = {
  doctorId: string;
  serviceId: string;
  hospitalId: string;
};
